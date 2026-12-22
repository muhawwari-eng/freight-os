import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { MobileNavigation } from "./components/MobileNavigation";
import { ShipmentsScreen } from "./screens/ShipmentsScreen";
import { FinancePreview } from "./financePreview";
import { ReportsPreview } from "./reportsPreview";
import { Preview as OperationPreview } from "./operationPreview";
import "./styles/fsc-workspace.css";

const files = ["FCL", "Air", "RoadFull"].map((cargoType, index) => ({
  id: "SHP-2026-" + (103 - index), bookingNo: "BOOK-" + (500 + index), customer: "Demo Trading " + (index + 1),
  line: "Demo Carrier", cargoType, status: "Booked", pol: "Istanbul", pod: "Jeddah", entryDate: "2026-12-01",
  financialInvoices: [], payments: [], tasks: [], documents: [],
}));
const filters = { customer: "all", line: "all", pol: "all", pod: "all", status: "all", cargoType: "all", paymentStatus: "all", entryMonth: "" };

export function MobilePreview() {
  const [tab, setTab] = useState("shipments");
  const [query, setQuery] = useState("");
  const [shipmentFilters, setFilters] = useState(filters);
  const [file, setFile] = useState(null);
  const shown = files.filter((shipment) => (!query || JSON.stringify(shipment).toLowerCase().includes(query.toLowerCase()))
    && Object.entries(shipmentFilters).every(([key, value]) => !value || value === "all" || (key === "entryMonth" ? shipment.entryDate.startsWith(value) : shipment[key] === value)));
  const navigate = (key) => { setFile(null); setTab(key); };
  return <div className="shell">
    <MobileNavigation tab={tab} onNavigate={navigate} canSeeFinance canEditCore role="admin" saveStatus="Local demo / No live data" onSignOut={() => navigate("shipments")} />
    <aside className="sidebar"><h2>Freight OS</h2>{[["shipments", "Files"], ["operationCenter", "Operations"], ["financialManagement", "Finance"], ["reports", "Reports"]].map(([key, label]) => <button key={key} onClick={() => navigate(key)}>{label}</button>)}</aside>
    <main className="main">
      <div className="badge">Local demo / No live data</div>
      {tab === "financialManagement" ? <FinancePreview /> : tab === "operationCenter" ? <OperationPreview /> : tab === "reports" ? <ReportsPreview /> : <>
        <ShipmentsScreen userId="mobile-preview" query={query} setQuery={setQuery} shipmentFilters={shipmentFilters}
          resetShipmentFilters={() => { setQuery(""); setFilters(filters); }} updateShipmentFilter={(key, value) => setFilters((previous) => ({ ...previous, [key]: value }))}
          customers={files.map((shipment) => ({ id: shipment.id, name: shipment.customer }))} suppliers={[{ id: "demo", name: "Demo Carrier" }]} ports={[]} setLineFilter={() => {}}
          canSeeFinance role="viewer" filtered={shown} activeFxRate={1} openShipmentDetails={setFile} />
        {file && <dialog open className="mobileDemoFile"><h2>{file.id}</h2><p>{file.bookingNo} / {file.customer}</p><button onClick={() => setFile(null)}>Close</button></dialog>}
      </>}
    </main>
  </div>;
}

if (import.meta.env.DEV) createRoot(document.getElementById("root")).render(<React.StrictMode><MobilePreview /></React.StrictMode>);
