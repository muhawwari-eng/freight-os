begin;

create table if not exists public.freight_shipment_number_history (
  owner_id uuid not null references auth.users(id),
  previous_id text not null,
  shipment_id text not null,
  corrected_at timestamptz not null default now(),
  reason text not null,
  primary key(owner_id, previous_id),
  unique(owner_id, shipment_id),
  check(previous_id <> shipment_id)
);
alter table public.freight_shipment_number_history enable row level security;
revoke all on public.freight_shipment_number_history from public, anon, authenticated;
grant select on public.freight_shipment_number_history to authenticated;
create policy fsc_number_history_read on public.freight_shipment_number_history
  for select to authenticated using(owner_id = auth.uid());

create or replace function public.fsc_guard_shipment_number() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare owner uuid;
begin
  owner := case when tg_op = 'DELETE' then old.owner_id else new.owner_id end;
  perform pg_advisory_xact_lock(hashtext(owner::text));
  if tg_op = 'DELETE' then
    if exists(select 1 from public.freight_shipment_number_history where owner_id=owner and shipment_id=old.item_id) then
      raise exception 'A renumbered file must be retained. Cancel or archive it instead.';
    end if;
    return old;
  end if;
  if exists(select 1 from public.freight_shipment_number_history where owner_id=owner and previous_id=new.item_id) then
    raise exception 'This shipment number was corrected. Reload before saving.';
  end if;
  if tg_op = 'UPDATE' and exists(select 1 from public.freight_shipment_number_history where owner_id=owner and shipment_id=old.item_id)
    and (new.item_id is distinct from old.item_id or new.data->'financialIdentity' is distinct from old.data->'financialIdentity'
      or new.data->'previousShipmentIds' is distinct from old.data->'previousShipmentIds') then
    raise exception 'Historical shipment identity cannot change.';
  end if;
  if exists(select 1 from public.freight_shipment_number_history where owner_id=owner and shipment_id=new.item_id)
    and new.data->>'id' is distinct from new.item_id then
    raise exception 'Shipment identity mismatch.';
  end if;
  return new;
end $$;
revoke all on function public.fsc_guard_shipment_number() from public, anon, authenticated;
create trigger fsc_shipment_number_guard before insert or update or delete
on public.freight_shipments_owned for each row execute function public.fsc_guard_shipment_number();

commit;
