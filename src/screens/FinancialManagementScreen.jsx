import { t } from "../i18n/index.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSmallScreen } from "../utils/responsive";
import { SupplierSettlement } from "./SupplierSettlement";
import { FormField } from "../components/freightComponents";
import { ShipmentCancellation } from "../components/ShipmentCancellation";
import { isShipmentCancelled } from "../utils/shipmentStatus";
import { shipmentsInFiscalYear } from "../utils/fiscalYears";
import { invoicePricing } from "../utils/containers";
import { ContainerInvoiceLines } from "../components/ContainerInvoiceLines";
import { emptyFinancialInvoiceForm, emptyFinancialPaymentForm, getLocalTodayDateKey } from "../data/defaults";
import { generateInvoicePdf, generateProfitReportPdf, generateReceiptPdf } from "../services/pdf";
import { getNextFinancialInvoiceNumber, isAirShipment, getPayments, getPaymentPartySplits, getShipmentFinancialLedger, getShipmentPaymentStatus, paymentAmountUsd } from "../utils/freight";

const money = (value, currency = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);

const expenseCategories = ["Demurage", "Bill of Lading", "Storage", "Port Charges", "Lashing"];
const saleCategories = ["Freight Sale", ...expenseCategories, "Cancellation Fee", "Other Income"];
const purchaseCategories = ["Ocean Freight", "Air Freight", "Land Freight", "Local Transport", "Expense", ...expenseCategories, "Cancellation Fee", "Other"];

function FinanceDrawer({ title, children, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className="financeDrawer" aria-labelledby="finance-drawer-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header><h2 id="finance-drawer-title">{t(title)}</h2><button type="button" className="ghostBtn" title={t("Close")} aria-label={t("Close panel")} onClick={onClose}>×</button></header>
    <div className="financeDrawerBody">{children}</div>
  </dialog>;
}

function PaymentRecords({ fiscal, shipment, activeFxRate, canManagePayments, onSave, onDelete }) {
  const [draft, setDraft] = useState(null);
  const payments = getPayments(shipment);
  const yearLocked = (payment) => (fiscal?.periods || []).some((period) => period.closed && payment.paidDate >= period.from && payment.paidDate <= period.to);
  const update = (field, value) => setDraft((previous) => ({ ...previous, [field]: value }));
  return (
    <div className="financeLedger">
      <h3>{t("Payment Records")}</h3>
      <div className="tableWrap"><table className="mobileRecordTable">
        <thead><tr><th>{t("Date")}</th><th>{t("Party")}</th><th>{t("Type")}</th><th>{t("Amount")}</th><th>{t("USD")}</th><th>{t("Action")}</th></tr></thead>
        <tbody>{payments.map((payment) => <tr key={payment.id}>
          <td data-label={t("Date")} data-field="date">{payment.paidDate}</td><td data-label={t("Party")} data-field="party">{payment.company}</td><td data-label={t("Type")} data-field="type">{t(payment.purchaseType)}</td>
          <td data-label={t("Amount")} data-field="amount">{money(payment.amount, payment.currency || "USD")}</td><td data-label={t("USD")} data-field="usd">{money(paymentAmountUsd(payment, shipment, activeFxRate))}</td>
          <td data-label={t("Action")} data-field="action"><div className="actions">
            {payment.cancellationRefund && <span className="badge">{t("Refund")}</span>}
            {canManagePayments && <><button type="button" className="ghostBtn" disabled={shipment.financialClosed || isShipmentCancelled(shipment) || payment.cancellationRefund || yearLocked(payment)} onClick={() => setDraft({ ...payment, fxRate: payment.fxRate || activeFxRate })}>{t("Edit")}</button>
              <button type="button" className="dangerBtn" disabled={shipment.financialClosed || isShipmentCancelled(shipment) || payment.cancellationRefund || yearLocked(payment)} onClick={() => onDelete(shipment.id, payment.id)}>{t("Delete")}</button></>}
            {payment.purchaseType === "Customer Receipt" && !payment.cancellationRefund && <button type="button" className="ghostBtn" onClick={() => generateReceiptPdf(shipment, payment, activeFxRate)}>{t("Receipt")}</button>}
          </div></td>
        </tr>)}
        {!payments.length && <tr><td colSpan="6">{t("No payments recorded.")}</td></tr>}</tbody>
      </table></div>
      {draft && payments.some((payment) => payment.id === draft.id) && <form onSubmit={(event) => { event.preventDefault(); if (onSave(shipment.id, draft.id, draft)) setDraft(null); }}>
        <h4>{t("Edit Payment")}</h4>
        <div className="formGrid">
          <FormField label={t("Amount")}><input required type="number" min="0.01" step="0.01" value={draft.amount} onChange={(event) => update("amount", event.target.value)} /></FormField>
          <FormField label={t("Currency")}><select value={draft.currency || "USD"} onChange={(event) => update("currency", event.target.value)}>{["USD", "TRY", "EUR"].map((currency) => <option key={currency} value={currency}>{t(currency)}</option>)}</select></FormField>
          <FormField label={t("FX Rate to USD")}><input required type="number" min="0.0001" step="0.0001" value={draft.fxRate} onChange={(event) => update("fxRate", event.target.value)} /></FormField>
          <FormField label={t("Payment Date")}><input required type="date" value={draft.paidDate || ""} onChange={(event) => update("paidDate", event.target.value)} /></FormField>
          <FormField label={t("Note")}><input value={draft.note || ""} onChange={(event) => update("note", event.target.value)} /></FormField>
        </div>
        <div className="actions mt"><button className="saveBtn" disabled={shipment.financialClosed}>{t("Save Payment")}</button><button type="button" className="ghostBtn" onClick={() => setDraft(null)}>{t("Cancel")}</button></div>
      </form>}
    </div>
  );
}

function newInvoiceForm(activeFxRate) {
  return { ...emptyFinancialInvoiceForm, invoiceDate: getLocalTodayDateKey(), fxRate: String(activeFxRate) };
}

function newPaymentForm(activeFxRate) {
  return { ...emptyFinancialPaymentForm, paidDate: getLocalTodayDateKey(), fxRate: String(activeFxRate) };
}

function amountInCurrency(amountUsd, currency, fxRate) {
  const amount = Number(amountUsd || 0);
  if (currency !== "USD") return amount * (Number(fxRate || 1) || 1);
  return amount;
}

function shipmentMonth(shipment) {
  return String(shipment.entryDate || shipment.etd || shipment.eta || "").slice(0, 7);
}

function InvoiceTable({ title, rows, canManagePayments, onEdit, onDelete, onApprove, onReceipt, onPay, locked, dateLocked = () => false }) {
  const hasActions = canManagePayments || Boolean(onReceipt) || rows.some((row) => row.attachmentDataUrl);

  return (
    <div className="financeLedger">
      <h3>{t(title)}</h3>
      <div className="tableWrap">
        <table className="compactTable mobileRecordTable">
          <thead>
            <tr>
              <th>{t("Invoice")}</th>
              <th>{t("Date")}</th>
              <th>{t("Party")}</th>
              <th>{t("Category")}</th>
              <th>{t("Kind")}</th>
              <th>{t("Qty")}</th>
              <th>{t("Approval")}</th>
              <th>{t("Tax")}</th>
              <th>{t("Total USD")}</th>
              <th>{t("Paid USD")}</th>
              <th>{t("Balance USD")}</th>
              <th>{t("Status")}</th>
              {hasActions && <th>{t("Action")}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td data-label={t("Invoice")} data-field="invoice">
                  <b>{row.invoiceNo || t("Not set")}</b>
                  {row.lines?.map((line) => <small className="invoiceContainerPrice" key={line.id}>{line.description} / {money(line.amount, row.currency || "USD")}</small>)}
                  {row.autoGenerated && <small className="systemTag">{t("Calculated")}</small>}
                </td>
                <td data-label={t("Date")} data-field="date">{row.invoiceDate || t("Not set")}</td>
                <td data-label={t("Party")} data-field="party">{row.party || t("Not set")}</td>
                <td data-label={t("Category")} data-field="category">{t(row.category)}</td>
                <td data-label={t("Kind")} data-field="kind">{t(row.adjustmentKind || "Invoice")}</td>
                <td data-label={t("Qty")} data-field="qty">{row.lines?.length || Number(row.quantity || 1)}</td>
                <td data-label={t("Approval")} data-field="approval"><span className={row.approvalStatus === "Pending" ? "paymentBadge" : "badge"}>{t(row.approvalStatus || "Approved")}</span></td>
                <td data-label={t("Tax")} data-field="tax">{Number(row.taxRate || 0)}%</td>
                <td data-label={t("Total USD")} data-field="total-usd">{money(row.totalUsd)}</td>
                <td data-label={t("Paid USD")} data-field="paid-usd">{money(row.paidUsd)}</td>
                <td data-label={t("Balance USD")} data-field="balance-usd">{money(row.remainingUsd)}</td>
                <td data-label={t("Status")} data-field="status"><span className={`ledgerStatus ${row.status.replaceAll(" ", "").toLowerCase()}`}>{t(row.status)}</span></td>
                {hasActions && (
                  <td data-label={t("Action")} data-field="action">
                    <div className="actions">
                      {canManagePayments && <><button className="ghostBtn" type="button" disabled={locked || dateLocked(row)} onClick={() => onEdit(row)}>{t("Edit")}</button><button className="ghostBtn" type="button" disabled={locked || row.remainingUsd <= 0.01} onClick={() => onPay(row)}>{row.invoiceType === "Sale" ? t("Collect") : t("Pay")}</button></>}
                      {row.attachmentDataUrl && <a className="ghostBtn" href={row.attachmentDataUrl} download={row.attachmentName || "invoice-attachment"} onClick={(event) => event.stopPropagation()}>{t("File")}</a>}
                      {onReceipt && row.invoiceType === "Sale" && row.payments.filter((payment) => !payment.cancellationRefund).map((payment) => (
                        <button className="ghostBtn" type="button" key={payment.id} onClick={() => onReceipt?.(payment)}>{t("Receipt")}</button>
                      ))}
                      {canManagePayments && row.approvalStatus === "Pending" && <button className="saveBtn" type="button" disabled={locked || dateLocked(row)} onClick={() => onApprove(row.id)}>{t("Approve")}</button>}
                      {canManagePayments && !row.autoGenerated && (
                        <button className="dangerBtn" type="button" disabled={locked || dateLocked(row)} onClick={() => onDelete(row.id)}>{t("Delete")}</button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={hasActions ? 13 : 12}>{t("No invoices recorded.")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FinancialManagementScreen({ initialShipmentId = "", fiscal, onCancelShipment, onReactivateShipment, onRefund, hideSales = false, saveSupplierSettlement, cancelSupplierSettlement, updateFinancialPayment, deletePayment, shipments, customers, suppliers, activeFxRate, canManagePayments, saveFinancialInvoice, deleteFinancialInvoice, approveFinancialInvoice, toggleFinancialClosed, addInvoicePayment, addAllocatedInvoicePayment, assignInvoicePayment }) {
  const smallScreen = useSmallScreen();
  const filePicker = useRef(null);
  const [selectedShipmentId, setSelectedShipmentId] = useState(initialShipmentId);
  const [shipmentPickerFilters, setShipmentPickerFilters] = useState({ query: "", month: "", status: "all", customer: "all", paymentStatus: "all" });
  const [invoiceForm, setInvoiceForm] = useState(() => newInvoiceForm(activeFxRate));
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);
  const [replacingCalculatedInvoice, setReplacingCalculatedInvoice] = useState(false);
  const [calculatedInvoiceId, setCalculatedInvoiceId] = useState(null);
  const [paymentForm, setPaymentForm] = useState(() => newPaymentForm(activeFxRate));
  const [allocationTargets, setAllocationTargets] = useState({});
  const [closeReason, setCloseReason] = useState("");
  const [allocationForm, setAllocationForm] = useState(() => newPaymentForm(activeFxRate));
  const [allocationAmounts, setAllocationAmounts] = useState({});
  const attachmentReader = useRef(null);
  useEffect(() => () => attachmentReader.current?.abort(), []);
  const [drawer, setDrawer] = useState("");
  const [fileTab, setFileTab] = useState(hideSales ? "purchase" : "sale");
  const ledgers = useMemo(() => new Map(shipments.map((item) => [item.id, getShipmentFinancialLedger(item, activeFxRate)])), [shipments, activeFxRate]);

  const sortedShipmentOptions = useMemo(() => {
    return (fiscal ? shipmentsInFiscalYear(shipments, fiscal.year, fiscal.startMonth) : [...shipments]).sort((left, right) => {
      return String(right.id || "").localeCompare(String(left.id || ""), undefined, { numeric: true, sensitivity: "base" });
    });
  }, [shipments, fiscal]);
  const customerOptions = useMemo(() => {
    return [...new Set(shipments.map((item) => item.customer).filter(Boolean))].sort((left, right) => String(left).localeCompare(String(right), undefined, { sensitivity: "base" }));
  }, [shipments]);
  const statusOptions = useMemo(() => {
    return [...new Set(shipments.map((item) => item.status).filter(Boolean))].sort((left, right) => String(left).localeCompare(String(right), undefined, { sensitivity: "base" }));
  }, [shipments]);
  const filteredShipmentOptions = useMemo(() => {
    const text = shipmentPickerFilters.query.trim().toLowerCase();
    return sortedShipmentOptions.filter((item) => {
      const matchesText = !text || [item.id, item.customer, item.bookingNo, item.vessel, item.pol, item.pod, item.line, item.status, item.entryDate, ...ledgers.get(item.id).purchaseRows.map((row) => row.party)]
        .some((value) => String(value || "").toLowerCase().includes(text));
      const matchesMonth = !shipmentPickerFilters.month || shipmentMonth(item) === shipmentPickerFilters.month;
      const matchesStatus = shipmentPickerFilters.status === "all" || item.status === shipmentPickerFilters.status;
      const matchesCustomer = shipmentPickerFilters.customer === "all" || item.customer === shipmentPickerFilters.customer;
      const purchaseLedger = hideSales ? ledgers.get(item.id) : null;
      const paymentStatus = purchaseLedger
        ? purchaseLedger.purchasesRemaining <= 0.01 ? "Fully Paid" : purchaseLedger.purchasesPaid > 0 ? "Partially Paid" : "Unpaid"
        : getShipmentPaymentStatus(item, activeFxRate);
      const matchesPayment = shipmentPickerFilters.paymentStatus === "all" || paymentStatus === shipmentPickerFilters.paymentStatus;
      return matchesText && matchesMonth && matchesStatus && matchesCustomer && matchesPayment;
    });
  }, [activeFxRate, hideSales, ledgers, shipmentPickerFilters, sortedShipmentOptions]);
  const shipmentId = sortedShipmentOptions.some((item) => item.id === selectedShipmentId) ? selectedShipmentId : sortedShipmentOptions[0]?.id || "";
  const shipment = shipments.find((item) => item.id === shipmentId);
  const ledger = shipment ? ledgers.get(shipment.id) : null;
  const isClosed = Boolean(shipment?.financialClosed);
  const cancelled = isShipmentCancelled(shipment);
  const dateLocked = (row) => (fiscal?.periods || []).some((period) => period.closed && (row.invoiceDate || shipment?.entryDate) >= period.from && (row.invoiceDate || shipment?.entryDate) <= period.to);
  const invoiceNumber = editingInvoiceId
    ? invoiceForm.invoiceNo
    : shipment ? getNextFinancialInvoiceNumber(shipment, invoiceForm.invoiceType) : "";
  const partyOptions = invoiceForm.invoiceType === "Sale"
    ? customers.map((customer) => ({ id: customer.id, name: customer.name, type: "Customer" }))
    : suppliers.filter((supplier) => {
      if (invoiceForm.category === "Local Transport") return supplier.type === "Local Transport";
      if (invoiceForm.category === "Ocean Freight") return supplier.type === "Shipping Line";
      if (invoiceForm.category === "Air Freight") return supplier.type === "Airline";
      if (invoiceForm.category === "Land Freight") return supplier.type === "Road Transport";
      return true;
    });
  const selectableParties = invoiceForm.party && !partyOptions.some((party) => party.name === invoiceForm.party)
    ? [{ id: `legacy-${invoiceForm.party}`, name: invoiceForm.party, type: "Existing" }, ...partyOptions]
    : partyOptions;

  function updateInvoice(field, value) {
    setInvoiceForm((previous) => {
      if (field === "category") return { ...previous, category: value, party: "" };
      if (field !== "invoiceType") return { ...previous, [field]: value };
      return {
        ...previous,
        invoiceType: value,
        category: cancelled ? "Cancellation Fee" : value === "Sale" ? "Freight Sale" : isAirShipment(shipment) ? "Air Freight" : ["Road", "RoadFull"].includes(shipment?.cargoType) ? "Land Freight" : "Ocean Freight",
        party: value === "Sale" ? shipment?.customer || "" : "",
      };
    });
  }

  function selectPaymentInvoice(invoiceId) {
    const invoice = ledger?.rows.find((row) => row.id === invoiceId);
    setPaymentForm((previous) => {
      if (!invoice) return { ...previous, invoiceId, amount: "", taxRate: "0" };
      const currency = invoice.currency || previous.currency || "USD";
      const fxRate = String(invoice.fxRate || previous.fxRate || activeFxRate);
      return {
        ...previous,
        invoiceId,
        currency,
        fxRate,
        taxRate: String(invoice.taxRate || 0),
        amount: String(amountInCurrency(invoice.remainingUsd, currency, fxRate).toFixed(2)),
      };
    });
  }

  function updatePaymentCurrency(currency) {
    const invoice = ledger?.rows.find((row) => row.id === paymentForm.invoiceId);
    setPaymentForm((previous) => ({
      ...previous,
      currency,
      amount: invoice ? String(amountInCurrency(invoice.remainingUsd, currency, previous.fxRate || activeFxRate).toFixed(2)) : previous.amount,
    }));
  }

  function updateAllocationCurrency(currency) {
    setAllocationForm((previous) => ({ ...previous, currency }));
  }

  function updateAllocationAmount(invoiceId, amountUsd) {
    setAllocationAmounts((previous) => ({ ...previous, [invoiceId]: amountUsd }));
  }

  function submitAllocatedPayment(event) {
    event.preventDefault();
    if (!shipment) return;
    const allocations = Object.entries(allocationAmounts).map(([invoiceId, amountUsd]) => ({ invoiceId, amountUsd }));
    addAllocatedInvoicePayment(shipment.id, allocationForm, allocations);
    setAllocationForm(newPaymentForm(activeFxRate));
    setAllocationAmounts({});
    setDrawer("");
    setFileTab("payments");
  }

  function attachInvoiceFile(file) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      alert(t("Invoice attachment is too large. Please upload files up to 4 MB."));
      return;
    }
    attachmentReader.current?.abort();
    const reader = new FileReader();
    attachmentReader.current = reader;
    reader.onload = () => {
      setInvoiceForm((previous) => ({
        ...previous,
        attachmentName: file.name,
        attachmentDataUrl: reader.result,
      }));
    };
    reader.readAsDataURL(file);
  }

  function submitInvoice(event) {
    event.preventDefault();
    if (!shipment) return;
    if (!invoiceForm.party.trim() || !invoiceForm.amount) {
      alert(t("Please enter party and amount."));
      return;
    }
    let pricing;
    try { pricing = invoicePricing(invoiceForm); } catch (error) { alert(t(error.message)); return; }
    if (saveFinancialInvoice(shipment.id, { ...invoiceForm, ...pricing }, editingInvoiceId, calculatedInvoiceId) === false) return;
    setEditingInvoiceId(null);
    setReplacingCalculatedInvoice(false);
    setCalculatedInvoiceId(null);
    setInvoiceForm(newInvoiceForm(activeFxRate));
    setDrawer("");
    setFileTab(invoiceForm.invoiceType === "Sale" ? "sale" : "purchase");
  }

  function startEditInvoice(invoice) {
    attachmentReader.current?.abort();
    setDrawer("invoice");
    setEditingInvoiceId(invoice.autoGenerated ? null : invoice.id);
    setReplacingCalculatedInvoice(Boolean(invoice.autoGenerated));
    setCalculatedInvoiceId(invoice.autoGenerated ? invoice.id : null);
    setInvoiceForm({
      ...newInvoiceForm(activeFxRate),
      ...invoice,
      id: undefined,
      invoiceNo: invoice.autoGenerated ? "" : invoice.invoiceNo,
      autoGenerated: undefined,
      amount: String(invoice.amount || ""),
      quantity: String(invoice.quantity || 1),
      taxRate: String(invoice.taxRate || 0),
      fxRate: String(invoice.fxRate || activeFxRate),
    });
  }

  function cancelInvoiceEdit() {
    setEditingInvoiceId(null);
    setReplacingCalculatedInvoice(false);
    setCalculatedInvoiceId(null);
    setInvoiceForm(newInvoiceForm(activeFxRate));
  }

  function submitPayment(event) {
    event.preventDefault();
    if (!shipment || !paymentForm.invoiceId || !paymentForm.amount) {
      alert(t("Please select invoice and enter amount."));
      return;
    }
    const invoice = ledger.rows.find((row) => row.id === paymentForm.invoiceId);
    if (!invoice) return;
    addInvoicePayment(shipment.id, invoice, paymentForm);
    setPaymentForm(newPaymentForm(activeFxRate));
    setDrawer("");
    setFileTab("payments");
  }

  function selectShipment(id) {
    if (id === shipmentId) { if (smallScreen) filePicker.current.open = false; return; }
    if (drawer && !confirm(t("Switch files and discard the open form?"))) return;
    setSelectedShipmentId(id);
    if (smallScreen) filePicker.current.open = false;
    attachmentReader.current?.abort();
    setDrawer("");
    setEditingInvoiceId(null);
    setReplacingCalculatedInvoice(false);
    setCalculatedInvoiceId(null);
    setInvoiceForm(newInvoiceForm(activeFxRate));
    setPaymentForm(newPaymentForm(activeFxRate));
    setAllocationTargets({});
    setAllocationAmounts({});
    setAllocationForm(newPaymentForm(activeFxRate));
    setCloseReason("");
  }

  function startInvoice(type) {
    attachmentReader.current?.abort();
    cancelInvoiceEdit();
    setInvoiceForm({ ...newInvoiceForm(activeFxRate), invoiceType: type, category: cancelled ? "Cancellation Fee" : type === "Sale" ? "Freight Sale" : isAirShipment(shipment) ? "Air Freight" : ["Road", "RoadFull"].includes(shipment?.cargoType) ? "Land Freight" : "Ocean Freight", party: type === "Sale" ? shipment?.customer || "" : "" });
    setDrawer("invoice");
  }

  function updateShipmentPickerFilter(field, value) {
    setShipmentPickerFilters((previous) => ({ ...previous, [field]: value }));
  }

  function clearShipmentPickerFilters() {
    setShipmentPickerFilters({ query: "", month: "", status: "all", customer: "all", paymentStatus: "all" });
  }

  function getSuggestedInvoiceForPayment(payment) {
    if (!ledger) return null;
    const paymentParty = String(payment.company || "").trim().toLowerCase();
    return ledger.rows.find((row) => row.remainingUsd > 0.01 && String(row.party || "").trim().toLowerCase() === paymentParty)
      || ledger.rows.find((row) => row.remainingUsd > 0.01 && Math.abs(row.remainingUsd - Number(payment.unallocatedUsd || payment.amountUsd || 0)) <= 1)
      || null;
  }

  return (
    <section className="panel financeManagement">
      <div className="panelHead">
        <div>
          <h2>{t("Financial Management")}</h2>
          <p className="smallText">{t("Invoices, payments, and shipment profitability in one financial file.")}</p>
        </div>
        {shipment && !hideSales && (
          <details className="financeExportDisclosure" open={!smallScreen || undefined}><summary>{t("File Exports")}</summary><div className="actions">
            <button className="ghostBtn" type="button" onClick={() => generateProfitReportPdf(shipment, activeFxRate)}>{t("Profit Report PDF")}</button>
            <button className="saveBtn" type="button" disabled={cancelled} onClick={() => generateInvoicePdf(shipment, activeFxRate)}>{t("Customer Invoice PDF")}</button>
          </div></details>
        )}
      </div>

      <div className="financeGlobalActions">{canManagePayments && <><button type="button" className="ghostBtn" onClick={() => setDrawer("supplier")}>{t("Settle Supplier Account")}</button>{!hideSales && <button type="button" className="ghostBtn" onClick={() => setDrawer("customer")}>{t("Collect Customer Account")}</button>}</>}</div>
      {canManagePayments && ["supplier", "customer"].includes(drawer) && <FinanceDrawer title={drawer === "customer" ? t("Customer Account Collection") : t("Supplier Account Settlement")} onClose={() => setDrawer("")}><SupplierSettlement openInitially incoming={drawer === "customer"} shipments={shipments} activeFxRate={activeFxRate} onSave={saveSupplierSettlement} onCancel={cancelSupplierSettlement} /></FinanceDrawer>}
      <div className="financeWorkbench"><aside className="financeShipmentPicker">
        <details ref={filePicker} className="financeFileDisclosure" open={!smallScreen || undefined}><summary><b>{shipment?.id || t("Choose Shipment")}</b><span>{t("Change File / Search")}</span></summary>
        <div className="financePickerFilters">
          <FormField label={t("Search File")}><input value={shipmentPickerFilters.query} onChange={(event) => updateShipmentPickerFilter("query", event.target.value)} placeholder={t("Shipment, customer, booking, route...")} /></FormField>
          <FormField label={t("Entry Month")}><input type="month" value={shipmentPickerFilters.month} onChange={(event) => updateShipmentPickerFilter("month", event.target.value)} /></FormField>
          <FormField label={t("Customer")}>
            <select value={shipmentPickerFilters.customer} onChange={(event) => updateShipmentPickerFilter("customer", event.target.value)}>
              <option value="all">{t("All Customers")}</option>
              {customerOptions.map((customer) => <option key={customer} value={customer}>{customer}</option>)}
            </select>
          </FormField>
          <FormField label={t("Status")}>
            <select value={shipmentPickerFilters.status} onChange={(event) => updateShipmentPickerFilter("status", event.target.value)}>
              <option value="all">{t("All Statuses")}</option>
              {statusOptions.map((status) => <option key={status} value={status}>{t(status)}</option>)}
            </select>
          </FormField>
          <FormField label={t("Payment")}>
            <select value={shipmentPickerFilters.paymentStatus} onChange={(event) => updateShipmentPickerFilter("paymentStatus", event.target.value)}>
              <option value="all">{t("All Payments")}</option>
              <option value="Unpaid">{t("Unpaid")}</option>
              <option value="Partially Paid">{t("Partially Paid")}</option>
              <option value="Fully Paid">{t("Fully Paid")}</option>
            </select>
          </FormField>
        </div>
        <div className="financeFileListHead"><b>{t("Shipment Files")}</b><span>{filteredShipmentOptions.length} {t("found")}</span></div>
        <div className="financeFileList">
          {filteredShipmentOptions.map((item) => {
            const itemLedger = ledgers.get(item.id);
            return <button key={item.id} type="button" className={shipmentId === item.id ? "financeFileItem active" : "financeFileItem"} aria-pressed={shipmentId === item.id} onClick={() => selectShipment(item.id)}>
              <span><strong>{item.id}</strong><b>{money(hideSales ? itemLedger.purchasesRemaining : itemLedger.salesRemaining)}</b></span>
              <span>{item.bookingNo || t("No booking")} / {item.customer || t("No customer")}</span>
              <small>{item.pol} - {item.pod} / {item.entryDate || t("No date")}</small>
              <small>{hideSales ? t("Supplier payable") : t("Customer balance")}{item.financialClosed ? t(" / Closed") : ""}</small>
            </button>;
          })}
          {!filteredShipmentOptions.length && <p>{t("No matching files.")}</p>}
        </div>
        <div className="financePickerFooter">
          <span>{t("Newest file number first.")}</span>
          <button className="ghostBtn" type="button" onClick={clearShipmentPickerFilters}>{t("Clear Filters")}</button>
        </div>
        </details>
      </aside><main className="financeFileWorkspace">
      {!shipment && <div className="note"><p>{t("Select a shipment file to view its accounts.")}</p></div>}

      {shipment && ledger && (
        <>
          <div className="financeFileHead">
            <div>
              <h3>{shipment.id} - {shipment.customer}</h3>
              <p>{shipment.pol} {t("to")} {shipment.pod} {t("| Booking:")} {shipment.bookingNo || t("Not set")} {t("| Entry:")} {shipment.entryDate || t("Not set")}</p>
            </div>
            <span className="badge">{t(shipment.status)}</span>
            {isClosed && <span className="paymentBadge">{t("Financial Closed")}</span>}
          </div>

          <div className="financeMetrics">
            {!hideSales && <div className="financeMetric"><small>{t("Sales Invoices")}</small><b>{money(ledger.salesTotal)}</b><span>{t("Remaining")} {money(ledger.salesRemaining)}</span></div>}
            <div className="financeMetric"><small>{t("Purchase Invoices")}</small><b>{money(ledger.purchasesTotal)}</b><span>{t("Remaining")} {money(ledger.purchasesRemaining)}</span></div>
            {hideSales && <><div className="financeMetric"><small>{t("Paid to Suppliers")}</small><b>{money(ledger.purchasesPaid)}</b></div><div className="financeMetric"><small>{t("Remaining Payable")}</small><b>{money(ledger.purchasesRemaining)}</b></div></>}
            {!hideSales && <div className="financeMetric profit"><small>{t("Expected Profit")}</small><b>{money(ledger.expectedProfit)}</b><span>{t("Sales minus purchases")}</span></div>}
            {!hideSales && <div className="financeMetric cash"><small>{t("Cash Position")}</small><b>{money(ledger.cashPosition)}</b><span>{t("In")} {money(ledger.cashIn)} {t("/ Out")} {money(ledger.cashOut)}</span></div>}
            {!hideSales && <><div className="financeMetric"><small>{t("Customer Receivable")}</small><b>{money(ledger.salesRemaining)}</b></div><div className="financeMetric"><small>{t("Supplier Payable")}</small><b>{money(ledger.purchasesRemaining)}</b></div></>}
          </div>

          {(cancelled || onCancelShipment) && <ShipmentCancellation key={"cancellation-" + shipment.id} shipment={shipment} rate={activeFxRate} hideSales={hideSales} canManage={canManagePayments && Boolean(onCancelShipment)} onCancelShipment={onCancelShipment} onReactivateShipment={onReactivateShipment} onRefund={onRefund} />}
          {cancelled && ledger.voidedRows.some((row) => !hideSales || row.invoiceType === "Purchase") && <details className="voidedInvoices"><summary>{t("Voided Invoices")} ({ledger.voidedRows.filter((row) => !hideSales || row.invoiceType === "Purchase").length})</summary><InvoiceTable title={t("Voided Invoices")} rows={ledger.voidedRows.filter((row) => !hideSales || row.invoiceType === "Purchase")} canManagePayments={false} locked /></details>}

          {canManagePayments && drawer === "close" && <FinanceDrawer title={isClosed ? t("Reopen Financial File") : t("Close Financial File")} onClose={() => setDrawer("")}>
              <div className="financeForm">
                <h3>{isClosed ? t("Reopen Financial File") : t("Close Financial File")}</h3>
                <div className="formGrid one">
                  <FormField label={t("Reason")}><input value={closeReason} onChange={(event) => setCloseReason(event.target.value)} placeholder={isClosed ? t("Why reopen?") : t("Why close?")} /></FormField>
                </div>
                <button className={isClosed ? "ghostBtn mt" : "dangerBtn mt"} type="button" disabled={!closeReason.trim()} onClick={() => { toggleFinancialClosed(shipment.id, closeReason); setCloseReason(""); setDrawer(""); }}>{isClosed ? t("Reopen File") : t("Close File")}</button>
              </div>
          </FinanceDrawer>}

          {canManagePayments && <div className="financeFileCommands">
            {!hideSales && <button type="button" className="saveBtn" disabled={isClosed} onClick={() => startInvoice("Sale")}>{t("Add Sales Invoice")}</button>}
            <button type="button" className="ghostBtn" disabled={isClosed} onClick={() => startInvoice("Purchase")}>{t("Add Purchase Invoice")}</button>
            <button type="button" className="ghostBtn" disabled={isClosed} onClick={() => { setPaymentForm(newPaymentForm(activeFxRate)); setDrawer("payment"); }}>{t("Record Payment / Receipt")}</button>
            <button type="button" className="ghostBtn" disabled={isClosed} onClick={() => setDrawer("allocation")}>{t("Allocate Across Invoices")}</button>
            <button type="button" className="ghostBtn" onClick={() => setDrawer("close")}>{isClosed ? t("Reopen File") : t("Close File")}</button>
          </div>}
          <nav className="financeFileTabs" aria-label={t("Financial file views")}>
            {(!hideSales ? [["sale", "Sales Invoices", ledger.saleRows.length], ["purchase", "Purchase Invoices", ledger.purchaseRows.length], ["payments", "Payments", getPayments(shipment).length], ["history", "Activity", (shipment.timeline || []).length]] : [["purchase", "Purchase Invoices", ledger.purchaseRows.length], ["payments", "Supplier Payments", ledger.purchaseRows.reduce((sum, row) => sum + row.payments.length, 0)]]).map(([key, label, count]) => <button key={key} type="button" className={fileTab === key ? "active" : ""} aria-pressed={fileTab === key} onClick={() => setFileTab(key)}>{t(label)} <span>{count}</span></button>)}
          </nav>
          {!hideSales && fileTab === "history" && <section className="financeHistory"><h3>{t("File Activity")}</h3>{(shipment.timeline || []).map((event) => <div key={event.id}><b>{event.title}</b><p>{event.note}</p><small>{event.user} / {event.date ? new Date(event.date).toLocaleString() : ""}</small></div>)}{!(shipment.timeline || []).length && <p>{t("No activity recorded.")}</p>}</section>}

          {!hideSales && fileTab === "sale" && <InvoiceTable dateLocked={dateLocked} locked={isClosed} onPay={(invoice) => { selectPaymentInvoice(invoice.id); setDrawer("payment"); }} title={t("Sales Invoices")} rows={ledger.saleRows} canManagePayments={canManagePayments} onEdit={startEditInvoice} onDelete={(id) => deleteFinancialInvoice(shipment.id, id)} onApprove={(id) => approveFinancialInvoice(shipment.id, id)} onReceipt={(payment) => generateReceiptPdf(shipment, payment, activeFxRate)} />}
          {fileTab === "purchase" && <InvoiceTable dateLocked={dateLocked} locked={isClosed} onPay={(invoice) => { selectPaymentInvoice(invoice.id); setDrawer("payment"); }} title={t("Purchase Invoices")} rows={ledger.purchaseRows} canManagePayments={canManagePayments} onEdit={startEditInvoice} onDelete={(id) => deleteFinancialInvoice(shipment.id, id)} onApprove={(id) => approveFinancialInvoice(shipment.id, id)} />}
          {hideSales && fileTab === "payments" && <div className="financeLedger">
            <h3>{t("Supplier Payments")}</h3>
            <div className="tableWrap"><table>
              <thead><tr><th>{t("Invoice")}</th><th>{t("Party")}</th><th>{t("Date")}</th><th>{t("Applied USD")}</th></tr></thead>
              <tbody>{getPayments(shipment).flatMap((payment) => getPaymentPartySplits(shipment, payment, [...ledger.rows, ...ledger.voidedRows], activeFxRate).filter((split) => split.side === "Supplier").map((split) => <tr key={payment.id + "-" + split.party}>
                <td>{payment.cancellationRefund ? t("Refund") : payment.settlementId || payment.id}</td><td>{split.party}</td><td>{payment.paidDate}</td>
                <td>{money(split.amount)}</td>
              </tr>))}</tbody>
            </table></div>
          </div>}
          {!hideSales && fileTab === "payments" && <PaymentRecords fiscal={fiscal} key={shipment.id} shipment={shipment} activeFxRate={activeFxRate} canManagePayments={canManagePayments} onSave={updateFinancialPayment} onDelete={deletePayment} />}

          {!hideSales && fileTab === "payments" && ledger.unallocatedPayments.length > 0 && (
            <div className="financeLedger">
              <h3>{t("Unallocated Payments")}</h3>
              <div className="miniList">
                {ledger.unallocatedPayments.map((payment) => (
                  <div className="transportLine" key={payment.id}>
                    <span>{payment.paidDate || t("No date")} - {t(payment.purchaseType)} - {payment.company || t("Not set")}{getSuggestedInvoiceForPayment(payment) ? ` | Suggested: ${getSuggestedInvoiceForPayment(payment).invoiceNo}` : ""}</span>
                    <b>{money(payment.unallocatedUsd ?? paymentAmountUsd(payment, shipment, activeFxRate))}</b>
                    {payment.purchaseType === "Customer Receipt" && (
                      <button className="ghostBtn" type="button" onClick={() => generateReceiptPdf(shipment, payment, activeFxRate)}>{t("Receipt")}</button>
                    )}
                    {canManagePayments && (
                      <div className="allocationActions">
                        <select value={allocationTargets[payment.id] || ""} onChange={(event) => setAllocationTargets((previous) => ({ ...previous, [payment.id]: event.target.value }))}>
                          <option value="">{t("Select Invoice")}</option>
                          {ledger.rows.map((row) => <option key={row.id} value={row.id}>{row.invoiceNo} - {t(row.category)}</option>)}
                        </select>
                        <button className="ghostBtn" type="button" disabled={!allocationTargets[payment.id] || isClosed} onClick={() => assignInvoicePayment(shipment.id, payment.id, allocationTargets[payment.id])}>{t("Allocate")}</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {canManagePayments && (
            <div className="financeForms">
              {drawer === "invoice" && <FinanceDrawer title={editingInvoiceId || replacingCalculatedInvoice ? t("Edit Invoice") : t("Add Invoice")} onClose={() => setDrawer("")}><form className="financeForm" onSubmit={submitInvoice}>
                <h3>{editingInvoiceId || replacingCalculatedInvoice ? t("Edit Invoice") : t("Add Invoice")}</h3>
                {replacingCalculatedInvoice && <p className="smallText">{t("Saving replaces the calculated entry with a recorded invoice and assigns its automatic invoice number.")}</p>}
                <div className="formGrid">
                  <FormField label={t("Invoice Type")}><select value={invoiceForm.invoiceType} onChange={(event) => updateInvoice("invoiceType", event.target.value)} disabled={Boolean(editingInvoiceId) || replacingCalculatedInvoice || isClosed}><option value="Sale">{t("Sale")}</option><option value="Purchase">{t("Purchase")}</option></select></FormField>
                  <FormField label={t("Document Kind")}><select value={invoiceForm.adjustmentKind || "Invoice"} onChange={(event) => updateInvoice("adjustmentKind", event.target.value)} disabled={isClosed}><option value="Invoice">{t("Invoice")}</option><option value="Credit Note">{t("Credit Note")}</option><option value="Debit Note">{t("Debit Note")}</option></select></FormField>
                  <FormField label={t("Approval")}><select value={invoiceForm.approvalStatus || "Approved"} onChange={(event) => updateInvoice("approvalStatus", event.target.value)} disabled={isClosed}><option value="Approved">{t("Approved")}</option><option value="Pending">{t("Pending")}</option></select></FormField>
                  <FormField label={t("Category")}>
                    <select value={invoiceForm.category} onChange={(event) => updateInvoice("category", event.target.value)} disabled={Boolean(editingInvoiceId) || replacingCalculatedInvoice || isClosed}>
                      {invoiceForm.invoiceType === "Sale" ? (
                        saleCategories.filter((category) => !cancelled || category === "Cancellation Fee" || editingInvoiceId && category === invoiceForm.category).map((category) => <option key={category} value={category}>{t(category)}</option>)
                      ) : (
                        purchaseCategories.filter((category) => !cancelled || category === "Cancellation Fee" || editingInvoiceId && category === invoiceForm.category).map((category) => <option key={category} value={category}>{t(category)}</option>)
                      )}
                    </select>
                  </FormField>
                  <FormField label={t("Invoice Number")}><input value={invoiceNumber} readOnly /></FormField>
                  <FormField label={t("Invoice Date")}><input type="date" value={invoiceForm.invoiceDate} onChange={(event) => updateInvoice("invoiceDate", event.target.value)} /></FormField>
                  <FormField label={t("Due Date")}><input type="date" value={invoiceForm.dueDate} onChange={(event) => updateInvoice("dueDate", event.target.value)} /></FormField>
                  <FormField label={invoiceForm.invoiceType === "Sale" ? t("Customer") : t("Company / Supplier")}>
                    <select value={invoiceForm.party} onChange={(event) => updateInvoice("party", event.target.value)} disabled={isClosed}>
                      <option value="">{t("Select")} {invoiceForm.invoiceType === "Sale" ? t("Customer") : t("Company")}</option>
                      {selectableParties.map((party) => <option key={party.id} value={party.name}>{party.name}{party.type ? ` - ${party.type}` : ""}</option>)}
                    </select>
                  </FormField>
                  {!invoiceForm.lines?.length && <FormField label={t("Quantity")}><input type="number" min="1" step="1" value={invoiceForm.quantity || "1"} onChange={(event) => updateInvoice("quantity", event.target.value)} disabled={isClosed} /></FormField>}
                  {!invoiceForm.lines?.length && <FormField label={t("Unit Amount Before Tax")}><input type="number" step="0.01" value={invoiceForm.amount} onChange={(event) => updateInvoice("amount", event.target.value)} disabled={isClosed} /></FormField>}
                  <FormField label={t("Tax Rate %")}><input type="number" step="0.01" value={invoiceForm.taxRate} onChange={(event) => updateInvoice("taxRate", event.target.value)} disabled={isClosed} /></FormField>
                  <FormField label={t("Currency")}><select value={invoiceForm.currency} onChange={(event) => updateInvoice("currency", event.target.value)} disabled={isClosed}><option value="USD">{t("USD")}</option><option value="TRY">{t("TRY")}</option><option value="EUR">{t("EUR")}</option></select></FormField>
                  <FormField label={t("FX Rate to USD")}><input type="number" step="0.0001" value={invoiceForm.fxRate} onChange={(event) => updateInvoice("fxRate", event.target.value)} disabled={isClosed} /></FormField>
                  <FormField label={t("Attachment")}><input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(event) => { attachInvoiceFile(event.target.files?.[0]); event.target.value = ""; }} disabled={isClosed} /></FormField>
                  <FormField label={t("Note")}><input value={invoiceForm.note} onChange={(event) => updateInvoice("note", event.target.value)} disabled={isClosed} /></FormField>
                </div>
                <ContainerInvoiceLines shipment={shipment} invoice={invoiceForm} onChange={setInvoiceForm} disabled={isClosed} />
                {invoiceForm.attachmentName && <p className="smallText">{t("Attached:")} {invoiceForm.attachmentName}</p>}
                <div className="actions mt">
                  <button className="saveBtn" type="submit" disabled={isClosed}>{editingInvoiceId || replacingCalculatedInvoice ? t("Save Invoice") : t("Add Invoice")}</button>
                  {(editingInvoiceId || replacingCalculatedInvoice) && <button className="ghostBtn" type="button" onClick={cancelInvoiceEdit}>{t("Cancel")}</button>}
                </div>
              </form></FinanceDrawer>}

              {drawer === "payment" && <FinanceDrawer title={t("Record Payment / Receipt")} onClose={() => setDrawer("")}><form className="financeForm" onSubmit={submitPayment}>
                <h3>{t("Record Invoice Payment")}</h3>
                <div className="formGrid">
                  <FormField label={t("Invoice")}>
                    <select value={paymentForm.invoiceId} onChange={(event) => selectPaymentInvoice(event.target.value)} disabled={isClosed}>
                      <option value="">{t("Select Invoice")}</option>
                      {ledger.rows.map((row) => <option key={row.id} value={row.id}>{row.invoiceNo} - {t(row.invoiceType)} - {money(row.remainingUsd)}</option>)}
                    </select>
                  </FormField>
                  <FormField label={t("Amount")}><input type="number" step="0.01" value={paymentForm.amount} onChange={(event) => setPaymentForm((previous) => ({ ...previous, amount: event.target.value }))} disabled={isClosed} /></FormField>
                  <FormField label={t("Tax Rate %")}><input type="number" step="0.01" value={paymentForm.taxRate} onChange={(event) => setPaymentForm((previous) => ({ ...previous, taxRate: event.target.value }))} /></FormField>
                  <FormField label={t("Currency")}><select value={paymentForm.currency} onChange={(event) => updatePaymentCurrency(event.target.value)}><option value="USD">{t("USD")}</option><option value="TRY">{t("TRY")}</option><option value="EUR">{t("EUR")}</option></select></FormField>
                  <FormField label={t("FX Rate to USD")}><input type="number" step="0.0001" value={paymentForm.fxRate} onChange={(event) => setPaymentForm((previous) => ({ ...previous, fxRate: event.target.value }))} /></FormField>
                  <FormField label={t("Payment Date")}><input type="date" value={paymentForm.paidDate} onChange={(event) => setPaymentForm((previous) => ({ ...previous, paidDate: event.target.value }))} /></FormField>
                  <FormField label={t("Note")}><input value={paymentForm.note} onChange={(event) => setPaymentForm((previous) => ({ ...previous, note: event.target.value }))} /></FormField>
                </div>
                <button className="saveBtn mt" type="submit" disabled={isClosed}>{t("Record Payment")}</button>
              </form></FinanceDrawer>}

              {drawer === "allocation" && <FinanceDrawer title={t("Multi-Invoice Allocation")} onClose={() => setDrawer("")}><form className="financeForm" onSubmit={submitAllocatedPayment}>
                <h3>{t("Multi-Invoice Payment Allocation")}</h3>
                <div className="formGrid">
                  <FormField label={t("Currency")}><select value={allocationForm.currency} onChange={(event) => updateAllocationCurrency(event.target.value)} disabled={isClosed}><option value="USD">{t("USD")}</option><option value="TRY">{t("TRY")}</option><option value="EUR">{t("EUR")}</option></select></FormField>
                  <FormField label={t("FX Rate to USD")}><input type="number" step="0.0001" value={allocationForm.fxRate || activeFxRate} onChange={(event) => setAllocationForm((previous) => ({ ...previous, fxRate: event.target.value }))} disabled={isClosed} /></FormField>
                  <FormField label={t("Payment Date")}><input type="date" value={allocationForm.paidDate} onChange={(event) => setAllocationForm((previous) => ({ ...previous, paidDate: event.target.value }))} disabled={isClosed} /></FormField>
                  <FormField label={t("Note")}><input value={allocationForm.note} onChange={(event) => setAllocationForm((previous) => ({ ...previous, note: event.target.value }))} disabled={isClosed} /></FormField>
                </div>
                <div className="tableWrap compactTable mt">
                  <table>
                    <thead><tr><th>{t("Invoice")}</th><th>{t("Party")}</th><th>{t("Balance")}</th><th>{t("Allocate USD")}</th></tr></thead>
                    <tbody>
                      {ledger.rows.filter((row) => row.remainingUsd > 0.01).map((row) => (
                        <tr key={row.id}>
                          <td>{row.invoiceNo}</td>
                          <td>{row.party}</td>
                          <td>{money(row.remainingUsd)}</td>
                          <td><input type="number" step="0.01" value={allocationAmounts[row.id] || ""} onChange={(event) => updateAllocationAmount(row.id, event.target.value)} disabled={isClosed} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button className="saveBtn mt" type="submit" disabled={isClosed}>{t("Record Allocated Payment")}</button>
              </form></FinanceDrawer>}
            </div>
          )}
        </>
      )}
      </main></div>
    </section>
  );
}
