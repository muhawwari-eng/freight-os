export function isShipmentCancelled(shipment) {
  return ["cancelled", "canceled"].includes(String(shipment?.status || "").toLowerCase());
}

export function financialPartyKey(name) {
  return String(name || "Unknown").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i").trim().replace(/\s+/g, " ").toLowerCase();
}

export function isCancellationCharge(shipment, invoice) {
  return invoice.category === "Cancellation Fee" || (shipment.cancellation?.retainedInvoiceIds || []).includes(invoice.id);
}
