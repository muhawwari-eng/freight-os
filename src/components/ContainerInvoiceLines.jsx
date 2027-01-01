import { t } from "../i18n";
import { FormField } from "./freightComponents";
import { containerLabel, invoiceSubtotal, shipmentContainers } from "../utils/containers";

export function ContainerInvoiceLines({ shipment, invoice, onChange, disabled }) {
  const containers = shipmentContainers(shipment);
  const lines = invoice.lines || [];
  if (!containers.length && !lines.length) return null;
  const updateLines = (next) => onChange({ ...invoice, lines: next, quantity: "1", amount: String(invoiceSubtotal({ ...invoice, lines: next })) });
  return <section className="containerInvoiceLines">
    <label className="reportCheck"><input type="checkbox" disabled={disabled} checked={lines.length > 0} onChange={(event) => {
      if (event.target.checked) updateLines(containers.map((container, index) => ({ id: container.id, containerId: container.id, description: containerLabel(container, index), quantity: 1, amount: "" })));
      else onChange({ ...invoice, lines: [], amount: String(invoiceSubtotal(invoice)), quantity: "1" });
    }} />{t("Separate Price Per Container")}</label>
    {lines.length > 0 && <><div className="containerPriceRows">{lines.map((line, index) => <div className="containerPriceRow" key={line.id}>
      <strong>{line.description}</strong>
      <FormField label={t("Unit Amount Before Tax")}><input aria-label={`${t("Container Price")} ${index + 1}`} required disabled={disabled} type="number" min="0" step="0.01" value={line.amount} onChange={(event) => updateLines(lines.map((row, position) => position === index ? { ...row, amount: event.target.value } : row))} /></FormField>
    </div>)}</div><p><b>{t("Subtotal")}:</b> {new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(invoiceSubtotal(invoice))} {invoice.currency || "USD"}</p></>}
  </section>;
}
