import React, { useState } from "react";
import { t } from "./i18n";
import { createRoot } from "react-dom/client";
import { FinancialManagementScreen } from "./screens/FinancialManagementScreen";
import { allocateSupplierSettlement, supplierOpenInvoices } from "./utils/supplierSettlement";
import { getNextFinancialInvoiceNumber, getInvoicePaymentType } from "./utils/freight";
import { cancelShipment, reactivateShipment, recordCancellationRefund } from "./utils/cancellation";
import "./styles/fsc-workspace.css";

const customers = [{ id: "a", name: "Demo Trading" }, { id: "b", name: "Demo Industries" }];
const suppliers = [{ id: "s", name: "Demo Sea Carrier", type: "Shipping Line" }, { id: "a", name: "Demo Airline", type: "Airline" }, { id: "r", name: "Demo Road Carrier", type: "Road Transport" }, { id: "t", name: "Demo Trucking", type: "Local Transport" }];
function initialFiles() {
  return ["FCL", "Air", "RoadFull"].map((cargoType, index) => ({
    id: "SHP-2026-" + (103 - index), bookingNo: "BOOK-" + (500 + index), customer: customers[index % 2].name,
    line: suppliers[index].name, cargoType, status: "Booked", pol: "Istanbul", pod: "Jeddah", entryDate: "2026-12-01",
    financialInvoices: [
      { id: "sale-" + index, invoiceNo: "SI-" + index, invoiceType: "Sale", category: "Freight Sale", party: customers[index % 2].name, amount: 2500.75, quantity: 1, invoiceDate: "2026-12-01", dueDate: "2026-12-25", currency: "USD", approvalStatus: "Approved" },
      { id: "buy-" + index, invoiceNo: "PI-" + index, invoiceType: "Purchase", category: ["Ocean Freight", "Air Freight", "Land Freight"][index], party: suppliers[index].name, amount: 1500.25, quantity: 1, invoiceDate: "2026-12-01", currency: "USD", approvalStatus: index === 1 ? "Pending" : "Approved" },
    ], payments: [{ id: "payment-" + index, invoiceId: "sale-" + index, purchaseType: "Customer Receipt", company: customers[index % 2].name, amount: 500, currency: "USD", fxRate: 1, paidDate: "2026-12-02" }], timeline: [], tasks: [],
  }));
}
export function FinancePreview({ initialShipmentId, fiscal, shipments: providedFiles, onChange }) {
  const [localFiles, setLocalFiles] = useState(initialFiles);
  const shipments = providedFiles || localFiles;
  const setShipments = onChange || setLocalFiles;
  const [mode, setMode] = useState("owner");
  const change = (id, fn) => setShipments((previous) => previous.map((shipment) => shipment.id === id ? fn(shipment) : shipment));
  const appendPayment = (shipment, payment) => ({ ...shipment, payments: [...shipment.payments, { ...payment, id: crypto.randomUUID() }] });
  const lifecycle = (id, transform) => { const updated = transform(shipments.find((shipment) => shipment.id === id)); change(id, () => updated); return true; };
  return <main className="financePreviewShell">
    <div className="financePreviewBar"><span className="badge">{t("Local demo / No live data")}</span><select aria-label="Preview permissions" value={mode} onChange={(event) => setMode(event.target.value)}><option value="owner">{t("Owner")}</option><option value="viewer">{t("Read-only")}</option><option value="supplier">{t("Supplier Presentation")}</option></select></div>
    <FinancialManagementScreen initialShipmentId={initialShipmentId} fiscal={fiscal} key={`${mode}:${fiscal?.year}:${initialShipmentId}`} shipments={shipments} customers={customers} suppliers={suppliers} activeFxRate={40} canManagePayments={mode === "owner"} hideSales={mode === "supplier"}
      onCancelShipment={(id, draft) => lifecycle(id, (shipment) => cancelShipment(shipment, draft, "demo@fsc.local", 40))}
      onReactivateShipment={(id, reason) => lifecycle(id, (shipment) => reactivateShipment(shipment, reason, "demo@fsc.local"))}
      onRefund={(id, draft) => lifecycle(id, (shipment) => recordCancellationRefund(shipment, draft, "demo@fsc.local", 40))}
      saveFinancialInvoice={(id, form, editingId, calculatedId) => change(id, (shipment) => {
        const invoice = { ...form, id: editingId || crypto.randomUUID(), invoiceNo: editingId ? form.invoiceNo : getNextFinancialInvoiceNumber(shipment, form.invoiceType), amount: Number(form.amount), quantity: Number(form.quantity || 1), taxRate: Number(form.taxRate || 0) };
        return { ...shipment, financialInvoices: editingId ? shipment.financialInvoices.map((row) => row.id === editingId ? invoice : row) : [...shipment.financialInvoices, invoice], payments: shipment.payments.map((payment) => payment.invoiceId === calculatedId ? { ...payment, invoiceId: invoice.id } : payment) };
      })}
      deleteFinancialInvoice={(id, invoiceId) => { if (confirm("Delete demo invoice?")) change(id, (shipment) => ({ ...shipment, financialInvoices: shipment.financialInvoices.filter((invoice) => invoice.id !== invoiceId) })); }}
      approveFinancialInvoice={(id, invoiceId) => change(id, (shipment) => ({ ...shipment, financialInvoices: shipment.financialInvoices.map((invoice) => invoice.id === invoiceId ? { ...invoice, approvalStatus: "Approved" } : invoice) }))}
      toggleFinancialClosed={(id) => change(id, (shipment) => ({ ...shipment, financialClosed: !shipment.financialClosed }))}
      addInvoicePayment={(id, invoice, form) => change(id, (shipment) => appendPayment(shipment, { ...form, amount: Number(form.amount), invoiceId: invoice.id, purchaseType: getInvoicePaymentType(invoice), company: invoice.party }))}
      updateFinancialPayment={(id, paymentId, form) => { change(id, (shipment) => ({ ...shipment, payments: shipment.payments.map((payment) => payment.id === paymentId ? { ...payment, ...form, amount: Number(form.amount) } : payment) })); return true; }}
      deletePayment={(id, paymentId) => { if (confirm("Delete demo payment?")) change(id, (shipment) => ({ ...shipment, payments: shipment.payments.filter((payment) => payment.id !== paymentId) })); }}
      assignInvoicePayment={(id, paymentId, invoiceId) => change(id, (shipment) => ({ ...shipment, payments: shipment.payments.map((payment) => payment.id === paymentId ? { ...payment, invoiceId } : payment) }))}
      addAllocatedInvoicePayment={(id, form, allocations) => change(id, (shipment) => appendPayment(shipment, { ...form, amount: allocations.reduce((sum, row) => sum + Number(row.amountUsd), 0), currency: "USD", purchaseType: "Mixed Allocation", allocations }))}
      saveSupplierSettlement={(party, form, plan, incoming) => {
        const batch = crypto.randomUUID();
        const expected = allocateSupplierSettlement(supplierOpenInvoices(shipments, 40, party, incoming), Number(form.amount));
        if (!expected.length || !plan.length) return false;
        setShipments((previous) => previous.map((shipment) => {
          const parts = plan.filter((row) => row.shipment.id === shipment.id);
          if (!parts.length) return shipment;
          const amountUsd = parts.reduce((sum, row) => sum + row.amountUsd, 0);
          return appendPayment(shipment, { ...form, amount: form.currency === "USD" ? amountUsd : amountUsd * Number(form.fxRate), company: party, settlementId: batch, settlementKind: incoming ? "customer" : "supplier", settlementAmountUsd: amountUsd, settlementInvoices: parts.map((row) => ({ invoiceNo: row.invoice.invoiceNo, amountUsd: row.amountUsd })), allocations: parts.map((row) => ({ invoiceId: row.invoice.id, amountUsd: row.amountUsd })), purchaseType: incoming ? "Customer Receipt" : "Supplier Settlement" });
        })); return true;
      }}
      cancelSupplierSettlement={(batch) => setShipments((previous) => previous.map((shipment) => ({ ...shipment, payments: shipment.payments.filter((payment) => payment.settlementId !== batch) })))}
    />
  </main>;
}
if (import.meta.env.DEV && document.getElementById("root")?.dataset.preview !== "mobile") createRoot(document.getElementById("root")).render(<React.StrictMode><FinancePreview /></React.StrictMode>);
