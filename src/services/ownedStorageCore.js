export const ownedTables = {
  shipments: "freight_shipments_owned", customers: "freight_customers_owned",
  suppliers: "freight_suppliers_owned", ports: "freight_ports_owned", backups: "freight_backups_owned",
};

export function getOwnedItemId(item, fallbackPrefix = "ITEM") {
  return String(item?.id || item?.code || `${fallbackPrefix}-${Date.now()}`);
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  return value;
}
const sameData = (left, right) => JSON.stringify(stable(left)) === JSON.stringify(stable(right));

export function createOwnedStorage(client) {
  const baselines = new Map();
  const queues = new Map();
  const keyFor = (table, owner) => `${table}:${owner}`;
  function rememberOwnedBaseline(table, owner, rows) {
    baselines.set(keyFor(table, owner), Object.fromEntries(rows.map((row) => [row.item_id, structuredClone(row.data)])));
  }
  const rememberShipmentBaseline = (owner, rows) => rememberOwnedBaseline(ownedTables.shipments, owner, rows);

  function saveOwnedRows(table, owner, rows, prefix, options = {}) {
    const key = keyFor(table, owner);
    const snapshot = structuredClone(rows);
    // Read the baseline only when this job starts, after preceding writes finish.
    const job = (queues.get(key) || Promise.resolve()).catch(() => {}).then(async () => {
      const byId = new Map();
      snapshot.forEach((row, index) => {
        const baseId = getOwnedItemId(row, prefix);
        const itemId = byId.has(baseId) ? `${baseId}-${index}-${Date.now()}` : baseId;
        byId.set(itemId, { owner_id: owner, item_id: itemId, data: { ...row, id: row.id || itemId }, updated_at: new Date().toISOString() });
      });
      const baseline = baselines.get(key) || {};
      const cleanRows = [...byId.values()];
      const changed = cleanRows.filter((row) => options.verifyAll || !Object.hasOwn(baseline, row.item_id) || !sameData(row.data, baseline[row.item_id]));
      const removed = Object.keys(baseline).filter((id) => !byId.has(id));
      if (!changed.length && !removed.length) return;
      if (!cleanRows.length && !options.allowEmptyReplace) throw new Error("Refusing empty replacement");

      if (table === ownedTables.shipments) {
        // The existing RPC requires one retained row for a deletion-only batch.
        const writes = changed.length ? changed : cleanRows.slice(0, 1);
        const expected = Object.fromEntries([...writes.map((row) => row.item_id), ...removed]
          .filter((id) => Object.hasOwn(baseline, id)).map((id) => [id, baseline[id]]));
        const { error } = await client.rpc("fsc_save_shipments", {
          p_rows: writes.map(({ item_id, data }) => ({ item_id, data })), p_deleted_ids: removed, p_expected: expected,
        });
        if (error && !["PGRST202", "42883"].includes(error.code)) throw error;
        if (!error) {
          const next = { ...baseline };
          changed.forEach((row) => { next[row.item_id] = structuredClone(row.data); });
          removed.forEach((id) => { delete next[id]; });
          baselines.set(key, next);
          return;
        }
      }

      // Compatibility path never deletes everything before a network write.
      if (changed.length) {
        const { error } = await client.from(table).upsert(changed, { onConflict: "owner_id,item_id" });
        if (error) throw error;
        const next = { ...baseline };
        changed.forEach((row) => { next[row.item_id] = structuredClone(row.data); });
        baselines.set(key, next);
      }
      if (removed.length) {
        const { error } = await client.from(table).delete().eq("owner_id", owner).in("item_id", removed);
        if (error) throw error;
        const next = { ...(baselines.get(key) || baseline) };
        removed.forEach((id) => { delete next[id]; });
        baselines.set(key, next);
      }
    });
    queues.set(key, job);
    const clear = () => { if (queues.get(key) === job) queues.delete(key); };
    job.then(clear, clear);
    return job;
  }
  return { rememberOwnedBaseline, rememberShipmentBaseline, saveOwnedRows };
}
