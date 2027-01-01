export function shipmentContainers(shipment) {
  if (!["FCL", "CrossFCL"].includes(shipment?.cargoType || "FCL")) return [];
  if (Array.isArray(shipment.containers) && shipment.containers.length) return shipment.containers;
  const count = Math.max(0, Math.trunc(Number(shipment?.qty) || 0));
  return Array.from({ length: count }, (_, index) => ({
    id: `legacy-${index + 1}`, type: shipment.containerType || "", number: "", loadingDate: "",
  }));
}

export function containerLabel(container, index) {
  return `${index + 1} / ${container.type || "Container"}${container.number ? " / " + container.number : ""}`;
}

export function containerSummary(shipment) {
  if (!shipment.containers?.length) return `${Number(shipment.qty || 0)} x ${shipment.containerType || "Container"}`;
  const groups = new Map();
  shipmentContainers(shipment).forEach((container) => groups.set(container.type, (groups.get(container.type) || 0) + 1));
  return [...groups].map(([type, count]) => `${count} x ${type || "Container"}`).join(" + ");
}

export function containerFields(containers) {
  return { containers, qty: containers.length, containerType: containers[0]?.type || "" };
}

export function invoiceSubtotal(invoice) {
  if (Array.isArray(invoice.lines) && invoice.lines.length) {
    return invoice.lines.reduce((sum, line) => sum + Number(line.amount || 0) * Number(line.quantity ?? 1), 0);
  }
  return Number(invoice.amount || 0) * (Number(invoice.quantity || 1) || 1);
}

export function invoicePricing(invoice) {
  if (!invoice.lines?.length) return { amount: Number(invoice.amount || 0), quantity: Math.max(Number(invoice.quantity || 1) || 1, 1) };
  if (invoice.lines.some((line) => line.amount === "" || line.amount == null || !Number.isFinite(Number(line.amount)) || Number(line.amount) < 0
    || !Number.isFinite(Number(line.quantity ?? 1)) || Number(line.quantity ?? 1) <= 0)) {
    throw new Error("Enter a valid price for every invoice line.");
  }
  return { amount: invoiceSubtotal(invoice), quantity: 1 };
}
