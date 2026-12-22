import { t } from "../i18n/index.js";
import { useState } from "react";
import { FinancialManagementScreen } from "./FinancialManagementScreen";
import { FormField } from "../components/freightComponents";
import { getShipmentFinancialLedger, money } from "../utils/freight";
import { buildPresentationRows, presentationPinHash, presentationStorageKey } from "../utils/presentation";

export function PresentationSetup({ ownerId, customers, suppliers, shipments, rate, onActivate }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("customer");
  const [customer, setCustomer] = useState("");
  const [supplier, setSupplier] = useState("");
  const [pin, setPin] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const supplierNames = [...new Set([...(suppliers || []).map((item) => item.name), ...shipments.flatMap((shipment) => getShipmentFinancialLedger(shipment, rate).purchaseRows.map((invoice) => invoice.party))])].filter(Boolean).sort();
  const names = [...new Set([...customers.map((item) => item.name), ...buildPresentationRows(shipments, rate, { mode: "partner", ownerId }).flatMap((row) => [row.customer]), ...shipments.flatMap((shipment) => (shipment.financialInvoices || []).filter((invoice) => invoice.invoiceType === "Sale").map((invoice) => invoice.party))])].filter(Boolean).sort();
  return <>
    <button type="button" className="ghostBtn" onClick={() => setOpen(true)}>{t("Presentation Mode")}</button>
    {open && <div className="presentationOverlay"><form className="presentationDialog" onSubmit={async (event) => {
      event.preventDefault();
      if (!/^\d{4,12}$/.test(pin) || pin !== repeat || (mode === "customer" && !customer) || (mode === "supplier" && !supplier)) { setError("Choose an audience and enter matching PINs (4-12 digits)."); return; }
      setBusy(true);
      try {
        const salt = crypto.randomUUID();
        const config = { enabled: true, mode, customer: mode === "customer" ? customer : "", supplier: mode === "supplier" ? supplier : "", ownerId, salt, pinHash: await presentationPinHash(pin, salt) };
        localStorage.setItem(presentationStorageKey, JSON.stringify(config));
        setPin(""); setRepeat(""); onActivate(config);
      } catch { setError("Could not enable presentation mode. Please try again."); }
      finally { setBusy(false); }
    }}>
      <h2>{t("Presentation Mode")}</h2>
      <div className="formGrid one">
        <FormField label={t("Audience")}><select value={mode} onChange={(event) => setMode(event.target.value)}><option value="customer">{t("Customer")}</option><option value="partner">{t("Partner")}</option><option value="supplier">{t("Supplier")}</option></select></FormField>
        {mode === "supplier" && <FormField label={t("Supplier")}><select required value={supplier} onChange={(event) => setSupplier(event.target.value)}><option value="">{t("Select Supplier")}</option>{supplierNames.map((name) => <option key={name}>{name}</option>)}</select></FormField>}
        {mode === "customer" && <FormField label={t("Customer")}><select required value={customer} onChange={(event) => setCustomer(event.target.value)}><option value="">{t("Select Customer")}</option>{names.map((name) => <option key={name}>{name}</option>)}</select></FormField>}
        <FormField label={t("Exit PIN")}><input required type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(event) => setPin(event.target.value)} /></FormField>
        <FormField label={t("Confirm PIN")}><input required type="password" inputMode="numeric" autoComplete="new-password" value={repeat} onChange={(event) => setRepeat(event.target.value)} /></FormField>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="actions mt"><button className="saveBtn" disabled={busy}>{t("Start Presentation")}</button><button type="button" className="ghostBtn" onClick={() => { setOpen(false); setPin(""); setRepeat(""); }}>{t("Cancel")}</button></div>
    </form></div>}
  </>;
}

export function PresentationScreen({ config, shipments, ownerId, rate, onExit }) {
  const isSupplier = config.mode === "supplier";
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [unlock, setUnlock] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = config.ownerId === ownerId ? buildPresentationRows(shipments, rate, config) : [];
  const filtered = rows.filter((row) => [row.id, row.customer, row.booking, row.origin, row.destination].some((value) => String(value || "").toLowerCase().includes(query.toLowerCase())));
  const current = filtered.find((row) => row.id === selected);
  const invoices = (current ? [current] : filtered).flatMap((row) => row.invoices);
  function exportCsv() {
    const lines = [["Shipment", isSupplier ? "Supplier" : "Customer", "Booking", "Origin", "Destination", "Status", "ETD", "ETA"], ...filtered.map((row) => [row.id, row.customer, row.booking, row.origin, row.destination, row.status, row.etd, row.eta])];
    const csv = lines.map((line) => line.map((value) => '"' + String(value || "").replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "shipment-presentation.csv"; link.click(); URL.revokeObjectURL(url);
  }
  return <main className="presentationWorkspace">
    <header className="presentationBanner"><div><strong>{t("Presentation Mode Active")}</strong><p>{isSupplier ? config.supplier : config.mode === "customer" ? config.customer : t("Partner")}</p></div><button type="button" className="ghostBtn" onClick={() => setUnlock(true)}>{t("Exit Presentation")}</button></header>
    {isSupplier && <section className="presentationBody">
      <FinancialManagementScreen hideSales shipments={config.ownerId === ownerId ? shipments : []} activeFxRate={rate} customers={[]} suppliers={[]} canManagePayments={false} />
    </section>}
    {!isSupplier && <section className="presentationBody">
      <div className="panelHead"><h2>{t("Shipment Overview")}</h2><button type="button" className="ghostBtn" onClick={exportCsv}>{t("Export CSV")}</button></div>
      <FormField label={t("Search")}><input value={query} onChange={(event) => setQuery(event.target.value)} /></FormField>
      <div className="opsMetrics mt"><div><small>{t("Shipments")}</small><b>{filtered.length}</b></div><div><small>{isSupplier ? t("Purchases USD") : t("Sales USD")}</small><b>{money(invoices.reduce((sum, item) => sum + item.total, 0))}</b></div><div><small>{isSupplier ? t("Paid USD") : t("Collected USD")}</small><b>{money(invoices.reduce((sum, item) => sum + item.paid, 0))}</b></div><div><small>{t("Remaining USD")}</small><b>{money(invoices.reduce((sum, item) => sum + item.remaining, 0))}</b></div></div>
      <div className="tableWrap"><table><thead><tr>{["Shipment", isSupplier ? "Supplier" : "Customer", "Booking", "Route", "Status", "ETD", "ETA"].map((title) => <th key={title}>{t(title)}</th>)}</tr></thead><tbody>{filtered.map((row) => <tr key={row.id}><td><button type="button" className="linkBtn" onClick={() => setSelected(row.id)}>{row.id}</button></td><td>{row.customer}</td><td>{row.booking}</td><td>{row.origin} - {row.destination}</td><td>{t(row.status)}</td><td>{row.etd}</td><td>{row.eta}</td></tr>)}{!filtered.length && <tr><td colSpan="7">{t("No shipments found.")}</td></tr>}</tbody></table></div>
      {current && <section className="mt"><div className="panelHead"><h3>{current.id} / {isSupplier ? t("Purchase Invoices") : t("Sales Invoices")}</h3><button type="button" className="ghostBtn" onClick={() => setSelected("")}>{t("Close")}</button></div><div className="tableWrap"><table><thead><tr>{["Invoice", "Date", "Category", "Total USD", isSupplier ? "Paid USD" : "Collected USD", "Remaining USD"].map((title) => <th key={title}>{t(title)}</th>)}</tr></thead><tbody>{current.invoices.map((invoice) => <tr key={invoice.id}><td>{invoice.number}</td><td>{invoice.date}</td><td>{t(invoice.category)}</td><td>{money(invoice.total)}</td><td>{money(invoice.paid)}</td><td>{money(invoice.remaining)}</td></tr>)}</tbody></table></div></section>}
    </section>}
    {unlock && <div className="presentationOverlay"><form className="presentationDialog" onSubmit={async (event) => {
      event.preventDefault(); setBusy(true);
      try {
        if (!config.pinHash || await presentationPinHash(pin, config.salt) !== config.pinHash) { setError("Incorrect PIN."); return; }
        localStorage.removeItem(presentationStorageKey); onExit();
      } catch { setError("Could not unlock presentation mode."); }
      finally { setBusy(false); setPin(""); }
    }}><h2>{t("Exit Presentation")}</h2><FormField label={t("PIN")}><input required type="password" autoComplete="off" inputMode="numeric" value={pin} onChange={(event) => setPin(event.target.value)} /></FormField>{error && <p role="alert">{error}</p>}<div className="actions mt"><button className="saveBtn" disabled={busy}>{t("Unlock")}</button><button type="button" className="ghostBtn" onClick={() => { setUnlock(false); setPin(""); setError(""); }}>{t("Cancel")}</button></div></form></div>}
  </main>;
}
