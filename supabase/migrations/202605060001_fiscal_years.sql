begin;

create table if not exists public.freight_fiscal_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{"startMonth":1,"periods":[]}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.freight_fiscal_state enable row level security;
revoke all on public.freight_fiscal_state from public, anon, authenticated;
grant select on public.freight_fiscal_state to authenticated;
drop policy if exists fsc_fiscal_read on public.freight_fiscal_state;
create policy fsc_fiscal_read on public.freight_fiscal_state for select to authenticated
using (owner_id = auth.uid() and exists (select 1 from public.profiles where id = auth.uid() and role::text in ('admin','partner')));

create or replace function public.fsc_assert_fiscal_admin() returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role::text = 'admin') then
    raise exception 'Only admin can manage financial years.';
  end if;
end $$;

create or replace function public.fsc_get_fiscal_state() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare result jsonb; finance boolean;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select data into result from public.freight_fiscal_state where owner_id = auth.uid();
  result := coalesce(result, '{"startMonth":1,"periods":[]}'::jsonb);
  select exists (select 1 from public.profiles where id = auth.uid() and role::text in ('admin','partner')) into finance;
  if not finance then
    result := jsonb_set(result, '{periods}', coalesce((select jsonb_agg(value - 'snapshot' - 'snapshots') from jsonb_array_elements(result->'periods')), '[]'::jsonb));
  end if;
  return result;
end $$;

create or replace function public.fsc_set_fiscal_start_month(p_month integer) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare result jsonb;
begin
  perform public.fsc_assert_fiscal_admin();
  if p_month not between 1 and 12 then raise exception 'Invalid start month'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  insert into public.freight_fiscal_state(owner_id) values(auth.uid()) on conflict do nothing;
  select data into result from public.freight_fiscal_state where owner_id = auth.uid() for update;
  if jsonb_array_length(result->'periods') > 0 then raise exception 'The fiscal calendar cannot change after a year has been closed.'; end if;
  result := jsonb_set(result, '{startMonth}', to_jsonb(p_month));
  update public.freight_fiscal_state set data = result, updated_at = now() where owner_id = auth.uid();
  return result;
end $$;

create or replace function public.fsc_closed_projection(s jsonb, d_from date, d_to date) returns jsonb
language plpgsql immutable set search_path = pg_catalog, public as $$
declare inv jsonb; pay jsonb; hist jsonb; entry_day text; legacy boolean; deps jsonb;
begin
  if s is null then return '{}'::jsonb; end if;
  entry_day := left(coalesce(nullif(s->>'entryDate',''), s->>'createdAt', ''), 10);
  select coalesce(jsonb_agg(value order by value->>'id'), '[]'::jsonb) into inv from jsonb_array_elements(coalesce(s->'financialInvoices','[]'::jsonb))
    where left(coalesce(nullif(value->>'invoiceDate',''), entry_day),10) between d_from::text and d_to::text;
  select coalesce(jsonb_agg(value order by value->>'id'), '[]'::jsonb) into pay from jsonb_array_elements(coalesce(s->'payments','[]'::jsonb))
    where left(coalesce(value->>'paidDate',''),10) between d_from::text and d_to::text;
  select coalesce(jsonb_agg(value order by ord), '[]'::jsonb) into hist from jsonb_array_elements(coalesce(s->'cancellationHistory','[]'::jsonb)) with ordinality as h(value,ord)
    where left(coalesce(nullif(value->>'date',''),value->>'at',''),10) between d_from::text and d_to::text;
  legacy := entry_day between d_from::text and d_to::text and (
    coalesce(nullif(s->>'buyUsd',''),'0')::numeric <> 0 or coalesce(nullif(s->>'sellUsd',''),'0')::numeric <> 0
    or coalesce(nullif(s->>'localTry',''),'0')::numeric <> 0
    or jsonb_array_length(coalesce(s->'transports','[]'::jsonb)) > 0 or jsonb_array_length(coalesce(s->'expenses','[]'::jsonb)) > 0);
  if inv = '[]'::jsonb and pay = '[]'::jsonb and hist = '[]'::jsonb and not coalesce(legacy,false) then return '{}'::jsonb; end if;
  select jsonb_object_agg(key,coalesce(s->key,'null'::jsonb)) into deps from unnest(array['customer','line','fx','cargoType','qty','cbm','actualWeightKg','volumetricWeightKg','entryDate','createdAt','buyUsd','sellUsd','paymentStatus','localTry','transports','expenses']) as key;
  return jsonb_build_object('dependencies',deps,'invoices',inv,'payments',pay,'history',hist,
    'legacyCancellation',case when jsonb_array_length(coalesce(s->'cancellationHistory','[]'::jsonb)) = 0 and lower(s->>'status') in ('cancelled','canceled') then coalesce(nullif(s->'cancellation','null'::jsonb),'{"status":"Cancelled"}'::jsonb) else 'null'::jsonb end);
end $$;

create or replace function public.fsc_guard_closed_year() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare owner uuid; config jsonb; period jsonb; before_data jsonb; after_data jsonb;
begin
  owner := case when tg_op = 'DELETE' then old.owner_id else new.owner_id end;
  if tg_op = 'UPDATE' and new.owner_id <> old.owner_id then raise exception 'Owner cannot change'; end if;
  perform pg_advisory_xact_lock(hashtext(owner::text));
  select data into config from public.freight_fiscal_state where owner_id = owner;
  if tg_op = 'INSERT' then
    select data into before_data from public.freight_shipments_owned where owner_id = owner and item_id = new.item_id;
  else before_data := old.data; end if;
  after_data := case when tg_op = 'DELETE' then null else new.data end;
  for period in select value from jsonb_array_elements(coalesce(config->'periods','[]'::jsonb)) where (value->>'closed')::boolean loop
    if public.fsc_closed_projection(before_data,(period->>'from')::date,(period->>'to')::date)
      is distinct from public.fsc_closed_projection(after_data,(period->>'from')::date,(period->>'to')::date) then
      raise exception 'This movement belongs to a closed financial year. Reopen the year first.';
    end if;
  end loop;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists fsc_closed_year_guard on public.freight_shipments_owned;
create trigger fsc_closed_year_guard before insert or update or delete on public.freight_shipments_owned
for each row execute function public.fsc_guard_closed_year();

-- Atomic replacement keeps a failed edit from deleting the owner's existing rows.
create or replace function public.fsc_save_shipments(p_rows jsonb, p_deleted_ids jsonb default '[]'::jsonb, p_expected jsonb default '{}'::jsonb) returns void
language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'Expected shipment rows'; end if;
  if exists(select 1 from jsonb_array_elements(p_rows) where coalesce(value->>'item_id','') = '' or jsonb_typeof(value->'data') <> 'object') then raise exception 'Invalid shipment rows'; end if;
  if (select count(*) from jsonb_array_elements(p_rows)) <> (select count(distinct value->>'item_id') from jsonb_array_elements(p_rows)) then raise exception 'Duplicate shipment IDs'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if exists(select 1 from public.freight_shipments_owned s where s.owner_id = auth.uid()
    and (exists(select 1 from jsonb_array_elements(p_rows) r where r->>'item_id' = s.item_id) or p_deleted_ids ? s.item_id)
    and (not (p_expected ? s.item_id) or s.data is distinct from p_expected->s.item_id)) then
    raise exception 'Shipment data changed in another session. Reload before saving.';
  end if;
  if jsonb_array_length(p_rows) = 0 and exists(select 1 from public.freight_shipments_owned where owner_id = auth.uid()) then raise exception 'Refusing empty replacement'; end if;
  insert into public.freight_shipments_owned(owner_id,item_id,data,updated_at)
    select auth.uid(),value->>'item_id',value->'data',now() from jsonb_array_elements(p_rows)
    on conflict(owner_id,item_id) do update set data = excluded.data, updated_at = excluded.updated_at
    where freight_shipments_owned.data is distinct from excluded.data;
  delete from public.freight_shipments_owned where owner_id = auth.uid() and p_deleted_ids ? item_id
    and item_id not in (select value->>'item_id' from jsonb_array_elements(p_rows));
end $$;

create or replace function public.fsc_change_fiscal_year(p_year integer, p_reason text, p_close boolean, p_rate numeric, p_expected_ids jsonb default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare config jsonb; period jsonb; snapshot jsonb; snapshots jsonb; all_rows jsonb; d_from date; d_to date; month integer; stamp timestamptz := clock_timestamp();
begin
  perform public.fsc_assert_fiscal_admin();
  if p_year not between 1900 and 9998 or length(trim(coalesce(p_reason,''))) = 0 or p_rate is null or p_rate <= 0 then raise exception 'Invalid year closing request'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  insert into public.freight_fiscal_state(owner_id) values(auth.uid()) on conflict do nothing;
  select data into config from public.freight_fiscal_state where owner_id = auth.uid() for update;
  month := (config->>'startMonth')::integer;
  d_from := make_date(p_year,month,1); d_to := (d_from + interval '1 year' - interval '1 day')::date;
  select value into period from jsonb_array_elements(config->'periods') where (value->>'year')::integer = p_year;
  if coalesce((period->>'closed')::boolean,false) = p_close then raise exception 'The financial-year status has changed. Refresh and review again.'; end if;
  if p_close and d_to > (now() at time zone 'Europe/Istanbul')::date then raise exception 'A future financial year cannot be closed.'; end if;
  select coalesce(jsonb_agg(data order by item_id),'[]'::jsonb) into all_rows from public.freight_shipments_owned where owner_id = auth.uid();
  if p_close then
    if exists(select 1 from jsonb_array_elements(all_rows) s where s->>'paymentStatus' = 'Fully Paid'
      and coalesce(nullif(s->>'sellUsd',''),'0')::numeric <> 0
      and not exists(select 1 from jsonb_array_elements(coalesce(s->'payments','[]'::jsonb)) p where p->>'purchaseType' = 'Customer Receipt')) then
      raise exception 'Record legacy payments explicitly before closing the year.';
    end if;
    if p_expected_ids is not null and (select coalesce(jsonb_agg(value order by value),'[]'::jsonb) from jsonb_array_elements(p_expected_ids))
      is distinct from (select coalesce(jsonb_agg(to_jsonb(item_id) order by item_id),'[]'::jsonb) from public.freight_shipments_owned where owner_id = auth.uid()) then
      raise exception 'Shipment data changed in another session. Reload before saving.';
    end if;
    if exists(select 1 from jsonb_array_elements(all_rows) s cross join lateral jsonb_array_elements(coalesce(s->'financialInvoices','[]'::jsonb)) i where coalesce(i->>'invoiceDate','') = '')
      or exists(select 1 from jsonb_array_elements(all_rows) s cross join lateral jsonb_array_elements(coalesce(s->'payments','[]'::jsonb)) p where coalesce(p->>'paidDate','') = '') then
      raise exception 'Date all invoices and payments before closing the year.';
    end if;
    snapshot := jsonb_build_object('createdAt',stamp,'rate',p_rate,'shipments',all_rows,
      'customers',coalesce((select jsonb_agg(data order by item_id) from public.freight_customers_owned where owner_id = auth.uid()),'[]'::jsonb));
  else snapshot := period->'snapshot'; end if;
  snapshots := coalesce(period->'snapshots','[]'::jsonb);
  period := jsonb_build_object('year',p_year,'from',d_from,'to',d_to,'closed',p_close,'at',stamp,'reason',trim(p_reason),'snapshot',snapshot,
    'snapshots',case when p_close then snapshots || jsonb_build_array(snapshot) else snapshots end,
    'history',coalesce(period->'history','[]'::jsonb) || jsonb_build_array(jsonb_build_object('action',case when p_close then 'Closed' else 'Reopened' end,'at',stamp,'reason',trim(p_reason),'by',auth.uid(),'snapshotIndex',case when p_close then jsonb_array_length(snapshots) else null end)));
  config := jsonb_set(config,'{periods}',coalesce((select jsonb_agg(value) from jsonb_array_elements(config->'periods') where (value->>'year')::integer <> p_year),'[]'::jsonb) || jsonb_build_array(period));
  update public.freight_fiscal_state set data = config, updated_at = stamp where owner_id = auth.uid();
  return config;
end $$;

revoke all on function public.fsc_assert_fiscal_admin(), public.fsc_closed_projection(jsonb,date,date), public.fsc_guard_closed_year(), public.fsc_get_fiscal_state(), public.fsc_set_fiscal_start_month(integer), public.fsc_save_shipments(jsonb,jsonb,jsonb), public.fsc_change_fiscal_year(integer,text,boolean,numeric,jsonb) from public, anon, authenticated;
grant execute on function public.fsc_get_fiscal_state(), public.fsc_set_fiscal_start_month(integer), public.fsc_save_shipments(jsonb,jsonb,jsonb), public.fsc_change_fiscal_year(integer,text,boolean,numeric,jsonb) to authenticated;
commit;
