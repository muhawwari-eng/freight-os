import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("number correction is atomic, owner-scoped, repeatable and preserves all financial and document data", async () => {
  const db = new PGlite();
  const owner = "00000000-0000-0000-0000-000000000001";
  const other = "00000000-0000-0000-0000-000000000002";
  try {
    await db.exec(`create schema auth; create role anon; create role authenticated;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table public.freight_shipments_owned(owner_id uuid references auth.users(id),item_id text,data jsonb,updated_at timestamptz,primary key(owner_id,item_id));`);
    await db.query("insert into auth.users values($1),($2)", [owner, other]);
    await db.exec(await readFile("supabase/migrations/202605060002_shipment_number_history.sql", "utf8"));
    await db.query("select set_config('fsc.maintenance_owner',$1,false)", [owner]);
    const originals = [];
    for (let n = 72; n <= 75; n++) {
      const file = { id: `SHP-2026-${String(n).padStart(3, "0")}`, entryDate: "2027-01-01",
        financialInvoices: [{ id: "inv", invoiceNo: "original-issued-number", amount: 600 }],
        payments: [{ id: "paid", invoiceId: "inv", allocations: [{ invoiceId: "inv", amountUsd: 100 }], amount: 100 }],
        documents: [{ shipmentId: "old-id", path: "original/private/path" }], shareLinks: [{ token: "keep-token" }] };
      originals.push(file);
      await db.query("insert into public.freight_shipments_owned values($1,$2,$3::jsonb,now())", [owner, file.id, JSON.stringify(file)]);
    }
    await db.query("insert into public.freight_shipments_owned values($1,'SHP-2026-072',$2::jsonb,now()),($3,'SHP-2027-009','{}',now())", [other, JSON.stringify(originals[0]), owner]);
    const repair = await readFile("supabase/maintenance/correct_2027_numbers.sql", "utf8");
    await db.exec(repair);
    const rows = (await db.query("select data from public.freight_shipments_owned where owner_id=$1 and item_id<>'SHP-2027-009' order by item_id", [owner])).rows;
    rows.forEach(({ data }, i) => {
      assert.equal(data.id, `SHP-2027-${String(10 + i).padStart(3, "0")}`);
      assert.equal(data.financialIdentity, originals[i].id);
      assert.deepEqual(data.previousShipmentIds, [originals[i].id]);
      const { id, financialIdentity, previousShipmentIds, numberCorrectedAt, ...unchanged } = data;
      assert.deepEqual(unchanged, Object.fromEntries(Object.entries(originals[i]).filter(([key]) => key !== "id")));
    });
    await db.exec(repair);
    assert.equal((await db.query("select count(*)::int n from public.freight_shipment_number_history")).rows[0].n, 4);
    assert.equal((await db.query("select data from public.freight_shipments_owned where owner_id=$1", [other])).rows[0].data.id, originals[0].id);
    await assert.rejects(() => db.query("insert into public.freight_shipments_owned values($1,$2,$3::jsonb,now())", [owner, originals[0].id, JSON.stringify(originals[0])]), /Reload before saving/);
    await assert.rejects(() => db.query("delete from public.freight_shipments_owned where owner_id=$1", [owner]), /Cancel or archive/);
    assert.equal((await db.query("select count(*)::int n from public.freight_shipments_owned where owner_id=$1", [owner])).rows[0].n, 5);
    await assert.rejects(() => db.query("update public.freight_shipments_owned set data=data-'financialIdentity' where owner_id=$1 and item_id='SHP-2027-010'", [owner]), /identity cannot change/);
    await db.query("select set_config('fsc.maintenance_owner',$1,false)", [other]);
    await assert.rejects(() => db.exec(repair), /exactly the four reviewed/);
  } finally { await db.close(); }
});
