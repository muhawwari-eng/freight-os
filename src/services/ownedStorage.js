import { supabase } from "../supabase";

const shipmentBaselines = new Map();
export function rememberShipmentBaseline(ownerId, rows) {
  shipmentBaselines.set(ownerId, Object.fromEntries(rows.map((row) => [row.item_id, structuredClone(row.data)])));
}

export const ownedTables = {
  shipments: "freight_shipments_owned",
  customers: "freight_customers_owned",
  suppliers: "freight_suppliers_owned",
  ports: "freight_ports_owned",
  backups: "freight_backups_owned",
};

export function getOwnedItemId(item, fallbackPrefix = "ITEM") {
  return String(item?.id || item?.code || `${fallbackPrefix}-${Date.now()}`);
}

export async function saveOwnedRows(tableName, ownerId, rows, fallbackPrefix, options = {}) {
  const byId = new Map();

  rows.forEach((row, index) => {
    const baseId = getOwnedItemId(row, fallbackPrefix);
    let itemId = baseId;

    if (byId.has(itemId)) {
      itemId = `${baseId}-${index}-${Date.now()}`;
    }

    byId.set(itemId, {
      owner_id: ownerId,
      item_id: itemId,
      data: { ...row, id: row.id || itemId },
      updated_at: new Date().toISOString(),
    });
  });

  const cleanRows = Array.from(byId.values());

  if (tableName === ownedTables.shipments) {
    const baseline = shipmentBaselines.get(ownerId) || {};
    const keep = new Set(cleanRows.map((row) => row.item_id));
    const removed = Object.keys(baseline).filter((id) => !keep.has(id));
    const { error } = await supabase.rpc("fsc_save_shipments", { p_rows: cleanRows.map(({ item_id, data }) => ({ item_id, data })), p_deleted_ids: removed, p_expected: baseline });
    if (!error) { rememberShipmentBaseline(ownerId, cleanRows); return; }
    if (!["PGRST202", "42883"].includes(error.code)) throw error;
    // Before the optional fiscal migration, save first and only then remove omitted IDs.
    if (!cleanRows.length && !options.allowEmptyReplace) return;
    if (cleanRows.length) {
      const { error: writeError } = await supabase.from(tableName).upsert(cleanRows, { onConflict: "owner_id,item_id" });
      if (writeError) throw writeError;
    }
    if (removed.length) {
      const { error: removeError } = await supabase.from(tableName).delete().eq("owner_id", ownerId).in("item_id", removed);
      if (removeError) throw removeError;
    }
    rememberShipmentBaseline(ownerId, cleanRows);
    return;
  }

  if (cleanRows.length === 0 && !options.allowEmptyReplace) {
    const { count, error: countError } = await supabase
      .from(tableName)
      .select("item_id", { count: "exact", head: true })
      .eq("owner_id", ownerId);

    if (countError) throw countError;
    if ((count || 0) > 0) {
      throw new Error(`Refusing to replace ${tableName} with an empty list.`);
    }
    return;
  }

  // Replace current user rows safely.
  // Upsert prevents duplicate key errors when default rows already exist online.
  const { error: deleteError } = await supabase
    .from(tableName)
    .delete()
    .eq("owner_id", ownerId);

  if (deleteError) throw deleteError;
  if (cleanRows.length === 0) return;

  const { error: upsertError } = await supabase
    .from(tableName)
    .upsert(cleanRows, { onConflict: "owner_id,item_id" });

  if (upsertError) throw upsertError;
}

export function readOwnedRows(result, normalizer = (x) => x) {
  if (result.error) throw result.error;
  return (result.data || []).map((row) => normalizer({ ...row.data, id: row.data?.id || row.item_id }));
}
