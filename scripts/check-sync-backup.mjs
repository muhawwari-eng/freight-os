import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { createOwnedStorage, ownedTables } from "../src/services/ownedStorageCore.js";

const backup = JSON.parse(await readFile(".safety-backups.local/latest-before-dashboard-sync-fix.json", "utf8"));
const source = structuredClone(backup.shipments);
assert.ok(source.length > 0);
const owner = "00000000-0000-0000-0000-000000000001";
const db = new PGlite();
try {
  await db.exec(`create schema auth; create role anon; create role authenticated;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table public.profiles(id uuid primary key,role text);
    create table public.freight_shipments_owned(owner_id uuid,item_id text,data jsonb,updated_at timestamptz,primary key(owner_id,item_id));
    create table public.freight_customers_owned(owner_id uuid,item_id text,data jsonb);
    grant usage on schema public,auth to authenticated;
    grant all on public.freight_shipments_owned to authenticated;
    alter table public.freight_shipments_owned enable row level security;
    create policy own_files on public.freight_shipments_owned to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());`);
  await db.query("insert into auth.users values($1)", [owner]);
  await db.query("insert into public.profiles values($1,'admin')", [owner]);
  for (const file of source) await db.query("insert into public.freight_shipments_owned values($1,$2,$3::jsonb,now())", [owner, file.id, JSON.stringify(file)]);
  for (const name of ["202605060001_fiscal_years.sql", "202605060002_shipment_number_history.sql"]) await db.exec(await readFile("supabase/migrations/" + name, "utf8"));
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);
  await db.exec("set role authenticated");
  const calls = [];
  const storage = createOwnedStorage({ async rpc(name, args) {
    calls.push(args);
    try {
      await db.query("select public.fsc_save_shipments($1::jsonb,$2::jsonb,$3::jsonb)", [JSON.stringify(args.p_rows), JSON.stringify(args.p_deleted_ids), JSON.stringify(args.p_expected)]);
      return { error: null };
    } catch (error) { return { error }; }
  } });
  storage.rememberShipmentBaseline(owner, source.map((data) => ({ item_id: data.id, data })));
  const first = structuredClone(source); const latest = structuredClone(source);
  first[0].internalNotes = [...(source[0].internalNotes || []), { id: "local-rehearsal", text: "First local test" }];
  latest[0].internalNotes = [...(source[0].internalNotes || []), { id: "local-rehearsal", text: "Latest local test" }];
  await Promise.all([storage.saveOwnedRows(ownedTables.shipments, owner, first, "SHP"), storage.saveOwnedRows(ownedTables.shipments, owner, latest, "SHP")]);
  assert.equal(calls.length, 2); assert.equal(calls[0].p_rows.length, 1); assert.equal(calls[1].p_rows.length, 1);
  const stored = new Map((await db.query("select item_id,data from public.freight_shipments_owned")).rows.map((row) => [row.item_id, row.data]));
  assert.equal(stored.size, source.length);
  latest.forEach((file) => assert.deepEqual(stored.get(file.id), file));
  assert.deepEqual(backup.shipments, source);
  console.log(`Actual-data sync rehearsal passed: ${source.length} files, overlapping writes through the production SQL RPC, one changed row per request, all invoice/payment records unchanged.`);
} finally { await db.close(); }
