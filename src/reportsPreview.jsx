import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { ReportsWorkspace } from "./screens/ReportsWorkspace";
import "./styles/fsc-workspace.css";

const shipments = [
  { id: "DEMO-001", customer: "Demo Customer A", line: "Demo Supplier", bookingNo: "BOOK-1001", entryDate: "2026-01-01",
    financialInvoices: [
      { id: "s1", invoiceNo: "SI-001", invoiceType: "Sale", category: "Freight Sale", party: "Demo Customer A", amount: 1500, currency: "USD", invoiceDate: "2026-11-01" },
      { id: "p1", invoiceNo: "PI-001", invoiceType: "Purchase", category: "Ocean Freight", party: "Demo Supplier", amount: 900, currency: "USD", invoiceDate: "2026-11-01" },
    ], payments: [
      { id: "c1", purchaseType: "Customer Receipt", company: "Demo Customer A", amount: 500, currency: "USD", paidDate: "2026-12-05", invoiceId: "s1" },
      { id: "p1", purchaseType: "Supplier Settlement", company: "Demo Supplier", amount: 300, currency: "USD", paidDate: "2026-12-07", invoiceId: "p1" },
    ] },
  { id: "DEMO-002", customer: "Demo Customer A", bookingNo: "BOOK-1002", financialInvoices: [
    { id: "s2", invoiceNo: "SI-002", invoiceType: "Sale", category: "Air Freight", party: "Demo Customer A", amount: 750, currency: "USD", invoiceDate: "2026-12-10" },
  ], payments: [] },
  { id: "DEMO-003", customer: "Demo Customer B", bookingNo: "BOOK-1003", financialInvoices: [], payments: [
    { id: "c3", purchaseType: "Customer Receipt", company: "Demo Customer B", amount: 200, currency: "USD", paidDate: "2026-12-12" },
  ] },
];

export function ReportsPreview({ fiscal, shipments: providedFiles, openShipmentDetails }) {
  const [fromValue, setFrom] = useState(providedFiles ? null : "2026-12-01");
  const [toValue, setTo] = useState(providedFiles ? null : "2026-12-31");
  const from = fromValue ?? fiscal?.range.from ?? "";
  const to = toValue ?? fiscal?.range.to ?? "";
  const [file, setFile] = useState(null);
  return <main style={{ maxWidth: 1500, padding: 20, margin: "auto" }}>
    <p className="badge">Local Demo / No live data</p>
    <ReportsWorkspace previewOnly shipments={providedFiles || shipments} customers={[]} suppliers={[]} activeFxRate={40} canSeeFinance
      reportFromDate={from} reportToDate={to} setReportFromDate={setFrom} setReportToDate={setTo} openShipmentDetails={openShipmentDetails || setFile} />
    {file && <section className="mt"><h3>{file.id} / {file.bookingNo}</h3><button type="button" onClick={() => setFile(null)}>Close</button></section>}
  </main>;
}
if (import.meta.env.DEV && document.getElementById("root")?.dataset.preview !== "mobile") createRoot(document.getElementById("root")).render(<React.StrictMode><ReportsPreview /></React.StrictMode>);
