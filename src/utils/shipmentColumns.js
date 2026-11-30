export const shipmentColumns = [
  ["id", "Shipment"], ["bookingNo", "Booking No."], ["health", "Health"],
  ["entryDate", "Entry Date"], ["cargoType", "Type"], ["containers", "Load / Units"],
  ["vessel", "Vessel"], ["customer", "Customer"], ["route", "Route"],
  ["cutOff", "Cut-Off"], ["etd", "ETD"], ["eta", "ETA"], ["status", "Status"],
  ["buy", "Purchases"], ["sell", "Sales"], ["profit", "Profit"], ["paymentStatus", "Payment"],
].map(([key, label]) => ({ key, label, financial: ["buy", "sell", "profit"].includes(key) }));

export function normalizeShipmentColumns(saved) {
  const known = new Set(shipmentColumns.map((column) => column.key));
  const order = [...new Set(Array.isArray(saved?.order) ? saved.order.filter((key) => known.has(key)) : [])];
  shipmentColumns.forEach(({ key }) => { if (!order.includes(key)) order.push(key); });
  const hidden = [...new Set(Array.isArray(saved?.hidden) ? saved.hidden.filter((key) => known.has(key) && key !== "id") : [])];
  return { order, hidden };
}

export function moveShipmentColumn(settings, key, direction) {
  const order = [...settings.order];
  const index = order.indexOf(key);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= order.length) return settings;
  [order[index], order[target]] = [order[target], order[index]];
  return { ...settings, order };
}
