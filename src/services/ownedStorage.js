import { supabase } from "../supabase";
import { createOwnedStorage } from "./ownedStorageCore.js";

export { ownedTables, getOwnedItemId } from "./ownedStorageCore.js";
export const { rememberShipmentBaseline, rememberOwnedBaseline, saveOwnedRows } = createOwnedStorage(supabase);

export function readOwnedRows(result, normalizer = (x) => x) {
  if (result.error) throw result.error;
  return (result.data || []).map((row) => normalizer({ ...row.data, id: row.data?.id || row.item_id }));
}
