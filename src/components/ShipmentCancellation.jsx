import { useEffect, useRef, useState } from "react";
import { Ban, RotateCcw, Undo2, X } from "lucide-react";
import { t, formatDateTime } from "../i18n/index.js";
import { cancellationBalances } from "../utils/cancellation.js";
import { getShipmentFinancialLedger } from "../utils/freight.js";
import { isShipmentCancelled } from "../utils/shipmentStatus.js";
import { getLocalTodayDateKey } from "../data/defaults.js";

const money = (amount) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);

function CancellationDialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog ref={ref} className="financeDrawer cancellationDialog" aria-labelledby="cancellation-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header><h2 id="cancellation-title">{t(title)}</h2><button type="button" className="ghostBtn" aria-label={t("Close panel")} onClick={onClose}><X size={18} /></button></header>
    <div className="financeDrawerBody">{children}</div>
  </dialog>;
}

function BalanceTable({ balances, onRefund }) {
  return <div className="tableWrap"><table className="mobileRecordTable cancellationBalances">
    <thead><tr><th>{t("Party")}</th><th>{t("Type")}</th><th>{t("Balance USD")}</th><th>{t("Action")}</th></tr></thead>
    <tbody>{balances.map((row) => <tr key={row.key}>
      <td data-label={t("Party")} data-field="party">{row.party}</td><td data-label={t("Type")}>{t(row.side)}</td>
      <td data-label={t("Balance USD")}><b>{money(Math.abs(row.balance))}</b><small>{Math.abs(row.balance) <= 0.005 ? t("Settled") : row.balance > 0 ? row.side === "Customer" ? t("Customer owes us") : t("We owe supplier") : row.side === "Customer" ? t("Refund due to customer") : t("Recoverable from supplier")}</small></td>
      <td data-label={t("Action")} data-field="action">{onRefund && row.balance < -0.005 && <button type="button" className="ghostBtn" onClick={() => onRefund(row)}><Undo2 size={15} />{row.side === "Customer" ? t("Return to Customer") : t("Receive Supplier Refund")}</button>}</td>
    </tr>)}{!balances.length && <tr><td colSpan="4">{t("No outstanding cancellation balances.")}</td></tr>}</tbody>
  </table></div>;
}

export function ShipmentCancellation({ shipment, rate, canManage, onCancelShipment, onReactivateShipment, onRefund, hideSales = false }) {
  const [mode, setMode] = useState("");
  const [reason, setReason] = useState("");
  const [retained, setRetained] = useState([]);
  const [error, setError] = useState("");
  const [refund, setRefund] = useState(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const cancelled = isShipmentCancelled(shipment);
  const ledger = getShipmentFinancialLedger(shipment, rate);
  const balances = cancelled ? cancellationBalances(shipment, rate).filter((row) => !hideSales || row.side === "Supplier") : [];
  const preview = { ...shipment, status: "Cancelled", cancellation: { retainedInvoiceIds: retained } };
  const close = () => { setMode(""); setError(""); setRefund(null); };
  const start = (next) => { setReason(""); setError(""); setRetained(ledger.rows.filter((row) => row.category === "Cancellation Fee").map((row) => row.id)); setMode(next); };
  const save = async (event) => {
    event.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setError("");
    try {
      const accepted = mode === "cancel" ? await onCancelShipment(shipment.id, { reason, retainedInvoiceIds: retained })
        : mode === "restore" ? await onReactivateShipment(shipment.id, reason) : await onRefund(shipment.id, refund);
      if (accepted !== false) close();
    } catch (failure) { setError(failure.message); }
    finally { savingRef.current = false; setSaving(false); }
  };
  return <section className={cancelled ? "cancellationSection isCancelled" : "cancellationSection"}>
    {cancelled && <>
      <header><strong className="cancelledBadge"><Ban size={16} />{t("Cancelled")}</strong><span>{shipment.cancellation?.at ? formatDateTime(shipment.cancellation.at) : ""}</span></header>
      <p>{shipment.cancellation?.reason}</p>
      <small>{shipment.cancellation?.by}</small>
      <BalanceTable balances={balances} onRefund={canManage && !shipment.financialClosed && onRefund ? (row) => { setRefund({ partyKey: row.key, party: row.party, side: row.side, amount: String((-row.balance).toFixed(2)), currency: "USD", fxRate: String(rate || 1), paidDate: getLocalTodayDateKey(), note: "" }); setError(""); setMode("refund"); } : null} />
    </>}
    {canManage && !hideSales && <div className="actions"><button type="button" className={cancelled ? "ghostBtn" : "dangerBtn"} disabled={shipment.financialClosed} onClick={() => start(cancelled ? "restore" : "cancel")}>{cancelled ? <RotateCcw size={16} /> : <Ban size={16} />}{cancelled ? t("Reactivate Shipment") : t("Cancel Booking")}</button></div>}
    {shipment.cancellationHistory?.length > 0 && <details className="cancellationHistory"><summary>{t("Cancellation History")}</summary>{shipment.cancellationHistory.map((event, index) => <p key={index}><b>{t(event.action === "Reactivated" ? "Reactivation" : "Cancellation")}</b> / {formatDateTime(event.at)} / {event.by}<small>{event.reason}</small></p>)}</details>}
    {mode && canManage && <CancellationDialog title={mode === "cancel" ? "Cancel Booking" : mode === "restore" ? "Reactivate Shipment" : "Cancellation Refund"} onClose={close}>
      <form onSubmit={save} className="formGrid one cancellationForm">
        <strong>{shipment.id} / {shipment.bookingNo}</strong>
        {error && <p role="alert" className="welcomeError">{t(error)}</p>}
        {mode !== "refund" ? <>
          <label>{t("Reason")}<textarea required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          {mode === "cancel" ? <>
            <h3>{t("Charges Remaining After Cancellation")}</h3>
            <div className="cancellationInvoiceChoices">{ledger.rows.map((invoice) => <label key={invoice.id}>
              <input type="checkbox" checked={retained.includes(invoice.id)} disabled={invoice.category === "Cancellation Fee"} onChange={(event) => setRetained((previous) => event.target.checked ? [...previous, invoice.id] : previous.filter((id) => id !== invoice.id))} />
              <span><b>{invoice.invoiceNo}</b><small>{invoice.party} / {t(invoice.invoiceType)} / {t(invoice.category)}</small></span><b>{money(invoice.totalUsd)}</b>
            </label>)}</div>
            <h3>{t("Balances After Cancellation")}</h3>
            <BalanceTable balances={cancellationBalances(preview, rate)} />
          </> : <><h3>{t("Invoices To Restore")}</h3><div className="cancellationInvoiceChoices">{ledger.voidedRows.map((row) => <p key={row.id}><b>{row.invoiceNo}</b> / {row.party} / {money(row.totalUsd)}</p>)}</div><strong>{t("Recorded refunds and cancellation charges will remain.")}</strong></>}
        </> : <>
          <b>{refund.party} / {t(refund.side)}</b>
          <label>{t("Amount")}<input required type="number" min="0.01" step="0.01" value={refund.amount} onChange={(event) => setRefund((previous) => ({ ...previous, amount: event.target.value }))} /></label>
          <label>{t("Currency")}<select value={refund.currency} onChange={(event) => setRefund((previous) => ({ ...previous, currency: event.target.value, amount: "" }))}>{["USD", "TRY", "EUR"].map((currency) => <option key={currency} value={currency}>{currency}</option>)}</select></label>
          <label>{t("FX Rate to USD")}<input required type="number" min="0.0001" step="0.0001" value={refund.fxRate} onChange={(event) => setRefund((previous) => ({ ...previous, fxRate: event.target.value }))} /></label>
          <label>{t("Payment Date")}<input required type="date" value={refund.paidDate} onChange={(event) => setRefund((previous) => ({ ...previous, paidDate: event.target.value }))} /></label>
          <label>{t("Note")}<input value={refund.note} onChange={(event) => setRefund((previous) => ({ ...previous, note: event.target.value }))} /></label>
        </>}
        <button className={mode === "cancel" ? "dangerBtn" : "saveBtn"} disabled={shipment.financialClosed || saving} type="submit">{mode === "cancel" ? t("Confirm Cancellation") : mode === "restore" ? t("Confirm Reactivation") : t("Record Refund")}</button>
      </form>
    </CancellationDialog>}
  </section>;
}
