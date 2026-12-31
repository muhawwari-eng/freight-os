-- Set fsc.maintenance_owner to the reviewed owner UUID in the same transaction.
-- Run only after an independent backup, both migrations, and frontend deployment.
-- No issued invoice, payment, attachment path, token or historical snapshot changes.
do $$
declare
  owner uuid := current_setting('fsc.maintenance_owner')::uuid;
  target record; next_number integer; new_id text; original jsonb; stamp timestamptz := clock_timestamp();
begin
  perform pg_advisory_xact_lock(hashtext(owner::text));
  lock table public.freight_shipments_owned in share row exclusive mode;
  if (select count(*) from public.freight_shipment_number_history where owner_id=owner and previous_id in
    ('SHP-2026-072','SHP-2026-073','SHP-2026-074','SHP-2026-075')) = 4 then
    return; -- Idempotent: a reviewed correction must never consume another sequence.
  end if;
  if (select count(*) from public.freight_shipments_owned where owner_id=owner
    and item_id in ('SHP-2026-072','SHP-2026-073','SHP-2026-074','SHP-2026-075')
    and data->>'entryDate'='2027-01-01' and data->>'id'=item_id) <> 4 then
    raise exception 'Expected exactly the four reviewed January 2027 files; no changes applied.';
  end if;
  select coalesce(max(substring(item_id from '^SHP-2027-([0-9]+)$')::integer),0) into next_number
    from public.freight_shipments_owned where owner_id=owner;
  for target in select item_id,data from public.freight_shipments_owned where owner_id=owner
    and item_id in ('SHP-2026-072','SHP-2026-073','SHP-2026-074','SHP-2026-075') order by item_id loop
    original := target.data;
    next_number := next_number + 1;
    new_id := 'SHP-2027-' || lpad(next_number::text,greatest(3,length(next_number::text)),'0');
    insert into public.freight_shipment_number_history(owner_id,previous_id,shipment_id,corrected_at,reason)
      values(owner,target.item_id,new_id,stamp,'Entry date year correction approved by owner');
    update public.freight_shipments_owned set item_id=new_id,
      data = original || jsonb_build_object('id',new_id,'financialIdentity',coalesce(original->>'financialIdentity',target.item_id),
        'previousShipmentIds',coalesce(original->'previousShipmentIds','[]'::jsonb)||to_jsonb(target.item_id),
        'numberCorrectedAt',stamp), updated_at=stamp
      where owner_id=owner and item_id=target.item_id;
    if not exists(select 1 from public.freight_shipments_owned where owner_id=owner and item_id=new_id
      and (data - array['id','financialIdentity','previousShipmentIds','numberCorrectedAt'])
        = (original - array['id','financialIdentity','previousShipmentIds','numberCorrectedAt'])) then
      raise exception 'Source-data verification failed; rolling back all corrections.';
    end if;
  end loop;
end $$;
