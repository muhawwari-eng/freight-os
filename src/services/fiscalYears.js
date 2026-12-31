import { supabase } from "../supabase";
import { ownedTables, saveOwnedRows } from "./ownedStorage";

export async function loadFiscalState() {
  const { data, error } = await supabase.rpc("fsc_get_fiscal_state");
  if (error) throw error;
  return data;
}
export async function setFiscalStartMonth(month) {
  const { data, error } = await supabase.rpc("fsc_set_fiscal_start_month", { p_month: month });
  if (error) throw error;
  return data;
}
export async function changeFiscalYearStatus(ownerId, shipments, year, reason, close, rate) {
  if (close) await saveOwnedRows(ownedTables.shipments, ownerId, shipments, "SHP", { verifyAll: true });
  const { data, error } = await supabase.rpc("fsc_change_fiscal_year", { p_year: Number(year), p_reason: reason, p_close: close, p_rate: rate, p_expected_ids: shipments.map((shipment) => shipment.id) });
  if (error) throw error;
  return data;
}
