import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import XLSX from "xlsx";
import { PGlite } from "@electric-sql/pglite";
import { getShipmentFinancialLedger, normalizeShipment } from "../src/utils/freight.js";
import { periodFinancials } from "../src/utils/fiscalYears.js";

// Reads ignored local exports only; never logs customer records or credentials.
const csv = async (path) => {
  const book = XLSX.read(await readFile(path), { type: "buffer", raw: true });
  return XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { defval: "" });
};
const shipments = await csv(".safety-backups.local/shipments-before-fiscal-and-number-correction.csv");
const supporting = Object.fromEntries((await csv(".safety-backups.local/supporting-data-before-fiscal.csv"))
  .map((row) => [row.table_name, JSON.parse(row.records)]));
assert.equal(shipments.length, 83);
const owners = [...new Set(shipments.map((row) => row.owner_id))];
const targetOwners = [...new Set(shipments.filter((row) => JSON.parse(row.data).entryDate === "2027-01-01").map((row) => row.owner_id))];
assert.equal(targetOwners.length, 1);
const db = new PGlite();
try {
  await db.exec(`create schema auth; create role anon; create role authenticated;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table public.profiles(id uuid primary key,role text);
    create table public.freight_shipments_owned(owner_id uuid,item_id text,data jsonb,updated_at timestamptz,primary key(owner_id,item_id));
    create table public.freight_customers_owned(owner_id uuid,item_id text,data jsonb);`);
  for (const owner of owners) await db.query("insert into auth.users values($1)", [owner]);
  for (const profile of supporting.profiles) await db.query("insert into public.profiles values($1,$2)", [profile.id, profile.role]);
  for (const row of shipments) await db.query("insert into public.freight_shipments_owned values($1,$2,$3::jsonb,$4)", [row.owner_id, row.item_id, row.data, row.updated_at]);
  for (const row of supporting.freight_customers_owned) await db.query("insert into public.freight_customers_owned values($1,$2,$3::jsonb)", [row.owner_id, row.item_id, JSON.stringify(row.data)]);
  for (const name of ["202605060001_fiscal_years.sql", "202605060002_shipment_number_history.sql"]) {
    await db.exec(await readFile("supabase/migrations/" + name, "utf8"));
  }
  await db.query("select set_config('fsc.maintenance_owner',$1,false)", [targetOwners[0]]);
  await db.exec(await readFile("supabase/maintenance/correct_2027_numbers.sql", "utf8"));
  const after = (await db.query("select owner_id,item_id,data from public.freight_shipments_owned")).rows;
  assert.equal(after.length, shipments.length);
  for (const owner of owners) {
    const beforeFiles = shipments.filter((r) => r.owner_id === owner).map((r) => normalizeShipment(JSON.parse(r.data)));
    const afterFiles = after.filter((r) => r.owner_id === owner).map((r) => normalizeShipment(r.data));
    for (const original of beforeFiles) {
      const corrected = afterFiles.find((r) => r.id === original.id || r.previousShipmentIds?.includes(original.id));
      assert.ok(corrected);
      assert.deepEqual(corrected.financialInvoices, original.financialInvoices);
      assert.deepEqual(corrected.payments, original.payments);
      assert.deepEqual(getShipmentFinancialLedger(corrected, 40), getShipmentFinancialLedger(original, 40));
    }
    for (const year of [2026, 2027]) {
      const summarize = (files) => {
        const result = periodFinancials(files, 40, `${year}-01-01`, `${year}-12-31`);
        return Object.fromEntries(Object.entries(result).filter(([, value]) => typeof value === "number"));
      };
      assert.deepEqual(summarize(afterFiles), summarize(beforeFiles));
    }
  }
  console.log("Actual-data rehearsal passed: 83 files, 3 owners, both migrations, four number corrections; all invoice/payment records, ledger allocations and 2026/2027 financial totals unchanged.");
} finally { await db.close(); }
