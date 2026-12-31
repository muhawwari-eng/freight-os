import test from "node:test";
import assert from "node:assert/strict";
import { createOwnedStorage, ownedTables } from "../src/services/ownedStorageCore.js";

const clone = (v) => structuredClone(v);
const deferred = () => { let resolve; const promise = new Promise((done) => { resolve = done; }); return { promise, resolve }; };
const file = (id, amount) => ({ id, entryDate: "2027-01-01", financialInvoices: [{ id: "inv", amount }], payments: [{ id: "paid", invoiceId: "inv", amount: 20 }] });
function database(rows) {
  const saved = new Map(rows.map((row) => [row.id, clone(row)]));
  const calls = [];
  const client = { from() { throw new Error("Unexpected fallback"); }, async rpc(name, args) {
    calls.push(clone(args));
    if (client.beforeWrite) await client.beforeWrite(calls.length);
    if (client.failure) return { error: client.failure };
    const touched = [...args.p_rows.map((r) => r.item_id), ...args.p_deleted_ids];
    for (const id of touched) {
      if (saved.has(id)) {
        try { assert.deepEqual(saved.get(id), args.p_expected[id]); }
        catch { return { error: { code: "P0001", message: "Shipment data changed in another session. Reload before saving." } }; }
      }
    }
    args.p_rows.forEach((r) => saved.set(r.item_id, clone(r.data)));
    args.p_deleted_ids.forEach((id) => { if (!args.p_rows.some((r) => r.item_id === id)) saved.delete(id); });
    return { error: null };
  } };
  const storage = createOwnedStorage(client);
  storage.rememberShipmentBaseline("owner", rows.map((data) => ({ item_id: data.id, data })));
  return { saved, calls, client, storage };
}

test("overlapping saves serialize with the latest confirmed baseline and preserve payment links", async () => {
  const original = file("SHP-2027-001", 100);
  const { saved, calls, client, storage } = database([original]);
  const gate = deferred(); const started = deferred();
  client.beforeWrite = async (n) => { if (n === 1) { started.resolve(); await gate.promise; } };
  const first = storage.saveOwnedRows(ownedTables.shipments, "owner", [file(original.id, 200)], "SHP");
  await started.promise;
  const latest = file(original.id, 300);
  const second = storage.saveOwnedRows(ownedTables.shipments, "owner", [latest], "SHP");
  await new Promise(setImmediate); assert.equal(calls.length, 1);
  gate.resolve(); await Promise.all([first, second]);
  assert.equal(calls[1].p_expected[original.id].financialInvoices[0].amount, 200);
  assert.deepEqual(saved.get(original.id), latest);
  assert.deepEqual(latest.payments, original.payments);
  assert.equal(original.financialInvoices[0].amount, 100);
});

test("unchanged remote files are not resubmitted; real conflicts reject without overwriting", async () => {
  const a = file("a", 100); const b = file("b", 100);
  const { saved, calls, storage } = database([a, b]);
  saved.set("b", file("b", 500)); saved.set("remote-new", file("remote-new", 700));
  await storage.saveOwnedRows(ownedTables.shipments, "owner", [file("a", 200), b], "SHP");
  assert.deepEqual(calls[0].p_rows.map((row) => row.item_id), ["a"]);
  assert.equal(saved.get("b").financialInvoices[0].amount, 500);
  await assert.rejects(() => storage.saveOwnedRows(ownedTables.shipments, "owner", [file("a", 200), file("b", 150)], "SHP"), /./);
  assert.equal(saved.get("b").financialInvoices[0].amount, 500);
  assert.ok(saved.has("remote-new"));
  await assert.rejects(() => storage.saveOwnedRows(ownedTables.shipments, "owner", [file("a", 200), b], "SHP", { verifyAll: true }));
  assert.equal(saved.get("b").financialInvoices[0].amount, 500);
});

test("a failed request does not poison the queue or advance its baseline", async () => {
  const original = file("a", 100);
  const { saved, calls, client, storage } = database([original]);
  client.failure = { code: "NETWORK", message: "Connection lost" };
  await assert.rejects(() => storage.saveOwnedRows(ownedTables.shipments, "owner", [file("a", 200)], "SHP"));
  client.failure = null;
  await storage.saveOwnedRows(ownedTables.shipments, "owner", [file("a", 300)], "SHP");
  assert.equal(calls[1].p_expected.a.financialInvoices[0].amount, 100);
  assert.equal(saved.get("a").financialInvoices[0].amount, 300);
});

test("no-op saves do not write and deletion-only batches retain an anchor for the existing RPC", async () => {
  const a = file("a", 100); const b = file("b", 200);
  const { saved, calls, storage } = database([a, b]);
  await storage.saveOwnedRows(ownedTables.shipments, "owner", [{ ...a, financialInvoices: clone(a.financialInvoices) }, b], "SHP");
  assert.equal(calls.length, 0);
  await storage.saveOwnedRows(ownedTables.shipments, "owner", [a], "SHP");
  assert.deepEqual(calls[0].p_deleted_ids, ["b"]);
  assert.deepEqual(calls[0].p_rows.map((row) => row.item_id), ["a"]);
  assert.equal(saved.size, 1); assert.deepEqual(saved.get("a"), a);
  await assert.rejects(() => storage.saveOwnedRows(ownedTables.shipments, "owner", [], "SHP"), /Refusing empty/);
});

test("customer writes save first and only remove loaded IDs, leaving unseen records intact", async () => {
  const saved = new Map([["known", { id: "known", name: "Client" }], ["unseen", { id: "unseen", name: "Other" }]]);
  let fail = true; const operations = [];
  const client = { from() { return {
    async upsert(rows) { operations.push("upsert"); if (fail) return { error: new Error("Offline") }; rows.forEach((r) => saved.set(r.item_id, r.data)); return { error: null }; },
    delete() { operations.push("delete"); return { eq() { return { async in(field, ids) { ids.forEach((id) => saved.delete(id)); return { error: null }; } }; } }; },
  }; } };
  const storage = createOwnedStorage(client);
  storage.rememberOwnedBaseline(ownedTables.customers, "owner", [{ item_id: "known", data: saved.get("known") }]);
  await assert.rejects(() => storage.saveOwnedRows(ownedTables.customers, "owner", [{ id: "new", name: "New client" }], "CUS"), /Offline/);
  assert.ok(saved.has("known")); assert.deepEqual(operations, ["upsert"]);
  fail = false;
  await storage.saveOwnedRows(ownedTables.customers, "owner", [{ id: "new", name: "New client" }], "CUS");
  assert.ok(saved.has("unseen")); assert.ok(saved.has("new")); assert.ok(!saved.has("known"));
  assert.deepEqual(operations, ["upsert", "upsert", "delete"]);
});
