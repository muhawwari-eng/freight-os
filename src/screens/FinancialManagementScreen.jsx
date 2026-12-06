import { useMemo, useState } from "react";
import { SupplierSettlement } from "./SupplierSettlement";
import { FormField } from "../components/freightComponents";
import { emptyFinancialInvoiceForm, emptyFinancialPaymentForm, getLocalTodayDateKey } from "../data/defaults";
import { generateInvoicePdf, generateProfitReportPdf, generateReceiptPdf } from "../services/pdf";
import { getNextFinancialInvoiceNumber, isAirShipment, getPayments, getShipmentFinancialLedger, getShipmentPaymentStatus, money, paymentAmountUsd } from "../utils/freight";

const expenseCategories = ["Demurage", "Bill of Lading", "Storage", "Port Charges", "Lashing"];
const saleCategories = ["Freight Sale", ...expenseCategories, "Other Income"];
const purchaseCategories = ["Ocean Freight", "Air Freight", "Land Freight", "Local Transport", "Expense", ...expenseCategories, "Other"];

function PaymentRecords({ shipment, activeFxRate, canManagePayments, onSave, onDelete }) {
  const [draft, setDraft] = useState(null);
  const payments = getPayments(shipment);
  const update = (field, value) => setDraft((previous) => ({ ...previous, [field]: value }));
  return (
    <div className="financeLedger">
      <h3>Payment Records</h3>
      <div className="tableWrap"><table>
        <thead><tr><th>Date</th><th>Party</th><th>Type</th><th>Amount</th><th>USD</th><th>Action</th></tr></thead>
        <tbody>{payments.map((payment) => <tr key={payment.id}>
          <td>{payment.paidDate}</td><td>{payment.company}</td><td>{payment.purchaseType}</td>
          <td>{money(payment.amount, payment.currency || "USD")}</td><td>{money(paymentAmountUsd(payment, shipment, activeFxRate))}</td>
          <td><div className="actions">
            {canManagePayments && <><button type="button" className="ghostBtn" disabled={shipment.financialClosed} onClick={() => setDraft({ ...payment, fxRate: payment.fxRate || activeFxRate })}>Edit</button>
              <button type="button" className="dangerBtn" disabled={shipment.financialClosed} onClick={() => onDelete(shipment.id, payment.id)}>Delete</button></>}
            {payment.purchaseType === "Customer Receipt" && <button type="button" className="ghostBtn" onClick={() => generateReceiptPdf(shipment, payment, activeFxRate)}>Receipt</button>}
          </div></td>
        </tr>)}
        {!payments.length && <tr><td colSpan="6">No payments recorded.</td></tr>}</tbody>
      </table></div>
      {draft && payments.some((payment) => payment.id === draft.id) && <form onSubmit={(event) => { event.preventDefault(); if (onSave(shipment.id, draft.id, draft)) setDraft(null); }}>
        <h4>Edit Payment</h4>
        <div className="formGrid">
          <FormField label="Amount"><input required type="number" min="0.01" step="0.01" value={draft.amount} onChange={(event) => update("amount", event.target.value)} /></FormField>
          <FormField label="Currency"><select value={draft.currency || "USD"} onChange={(event) => update("currency", event.target.value)}>{["USD", "TRY", "EUR"].map((currency) => <option key={currency}>{currency}</option>)}</select></FormField>
          <FormField label="FX Rate to USD"><input required type="number" min="0.0001" step="0.0001" value={draft.fxRate} onChange={(event) => update("fxRate", event.target.value)} /></FormField>
          <FormField label="Payment Date"><input required type="date" value={draft.paidDate || ""} onChange={(event) => update("paidDate", event.target.value)} /></FormField>
          <FormField label="Note"><input value={draft.note || ""} onChange={(event) => update("note", event.target.value)} /></FormField>
        </div>
        <div className="actions mt"><button className="saveBtn" disabled={shipment.financialClosed}>Save Payment</button><button type="button" className="ghostBtn" onClick={() => setDraft(null)}>Cancel</button></div>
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

function InvoiceTable({ title, rows, canManagePayments, onEdit, onDelete, onApprove, onReceipt }) {
  const hasActions = canManagePayments || Boolean(onReceipt);

  return (
    <div className="financeLedger">
      <h3>{title}</h3>
      <div className="tableWrap">
        <table className="compactTable">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Date</th>
              <th>Party</th>
              <th>Category</th>
              <th>Kind</th>
              <th>Qty</th>
              <th>Approval</th>
              <th>Tax</th>
              <th>Total USD</th>
              <th>Paid USD</th>
              <th>Balance USD</th>
              <th>Status</th>
              {hasActions && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <b>{row.invoiceNo || "Not set"}</b>
                  {row.autoGenerated && <small className="systemTag">Calculated</small>}
                </td>
                <td>{row.invoiceDate || "Not set"}</td>
                <td>{row.party || "Not set"}</td>
                <td>{row.category}</td>
                <td>{row.adjustmentKind || "Invoice"}</td>
                <td>{Number(row.quantity || 1)}</td>
                <td><span className={row.approvalStatus === "Pending" ? "paymentBadge" : "badge"}>{row.approvalStatus || "Approved"}</span></td>
                <td>{Number(row.taxRate || 0)}%</td>
                <td>{money(row.totalUsd)}</td>
                <td>{money(row.paidUsd)}</td>
                <td>{money(row.remainingUsd)}</td>
                <td><span className={`ledgerStatus ${row.status.replaceAll(" ", "").toLowerCase()}`}>{row.status}</span></td>
                {hasActions && (
                  <td>
                    <div className="actions">
                      {canManagePayments && <button className="ghostBtn" type="button" onClick={() => onEdit(row)}>Edit</button>}
                      {row.attachmentDataUrl && <a className="ghostBtn" href={row.attachmentDataUrl} download={row.attachmentName || "invoice-attachment"} onClick={(event) => event.stopPropagation()}>File</a>}
                      {row.invoiceType === "Sale" && row.payments.map((payment) => (
                        <button className="ghostBtn" type="button" key={payment.id} onClick={() => onReceipt?.(payment)}>Receipt</button>
                      ))}
                      {canManagePayments && row.approvalStatus === "Pending" && <button className="saveBtn" type="button" onClick={() => onApprove(row.id)}>Approve</button>}
                      {canManagePayments && !row.autoGenerated && (
                        <button className="dangerBtn" type="button" onClick={() => onDelete(row.id)}>Delete</button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={hasActions ? 13 : 12}>No invoices recorded.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FinancialManagementScreen({ hideSales = false, saveSupplierSettlement, cancelSupplierSettlement, updateFinancialPayment, deletePayment, shipments, customers, suppliers, activeFxRate, canManagePayments, saveFinancialInvoice, deleteFinancialInvoice, approveFinancialInvoice, toggleFinancialClosed, addInvoicePayment, addAllocatedInvoicePayment, assignInvoicePayment }) {
  const [selectedShipmentId, setSelectedShipmentId] = useState("");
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

  const sortedShipmentOptions = useMemo(() => {
    return [...shipments].sort((left, right) => {
      const leftDate = left.entryDate || left.etd || left.eta || "";
      const rightDate = right.entryDate || right.etd || right.eta || "";
      if (leftDate !== rightDate) return String(rightDate).localeCompare(String(leftDate));
      return String(right.id || "").localeCompare(String(left.id || ""), undefined, { numeric: true, sensitivity: "base" });
    });
  }, [shipments]);
  const customerOptions = useMemo(() => {
    return [...new Set(shipments.map((item) => item.customer).filter(Boolean))].sort((left, right) => String(left).localeCompare(String(right), undefined, { sensitivity: "base" }));
  }, [shipments]);
  const statusOptions = useMemo(() => {
    return [...new Set(shipments.map((item) => item.status).filter(Boolean))].sort((left, right) => String(left).localeCompare(String(right), undefined, { sensitivity: "base" }));
  }, [shipments]);
  const filteredShipmentOptions = useMemo(() => {
    const text = shipmentPickerFilters.query.trim().toLowerCase();
    return sortedShipmentOptions.filter((item) => {
      const matchesText = !text || [item.id, item.customer, item.bookingNo, item.vessel, item.pol, item.pod, item.line, item.status, item.entryDate]
        .some((value) => String(value || "").toLowerCase().includes(text));
      const matchesMonth = !shipmentPickerFilters.month || shipmentMonth(item) === shipmentPickerFilters.month;
      const matchesStatus = shipmentPickerFilters.status === "all" || item.status === shipmentPickerFilters.status;
      const matchesCustomer = shipmentPickerFilters.customer === "all" || item.customer === shipmentPickerFilters.customer;
      const purchaseLedger = hideSales ? getShipmentFinancialLedger(item, activeFxRate) : null;
      const paymentStatus = purchaseLedger
        ? purchaseLedger.purchasesRemaining <= 0.01 ? "Fully Paid" : purchaseLedger.purchasesPaid > 0 ? "Partially Paid" : "Unpaid"
        : getShipmentPaymentStatus(item, activeFxRate);
      const matchesPayment = shipmentPickerFilters.paymentStatus === "all" || paymentStatus === shipmentPickerFilters.paymentStatus;
      return matchesText && matchesMonth && matchesStatus && matchesCustomer && matchesPayment;
    });
  }, [activeFxRate, hideSales, shipmentPickerFilters, sortedShipmentOptions]);
  const selectedShipmentVisible = filteredShipmentOptions.some((item) => item.id === selectedShipmentId);
  const shipmentId = selectedShipmentVisible ? selectedShipmentId : filteredShipmentOptions[0]?.id || "";
  const shipment = shipments.find((item) => item.id === shipmentId);
  const ledger = shipment ? getShipmentFinancialLedger(shipment, activeFxRate) : null;
  const isClosed = Boolean(shipment?.financialClosed);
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
        category: value === "Sale" ? "Freight Sale" : isAirShipment(shipment) ? "Air Freight" : ["Road", "RoadFull"].includes(shipment?.cargoType) ? "Land Freight" : "Ocean Freight",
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
  }

  function attachInvoiceFile(file) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      alert("Invoice attachment is too large. Please upload files up to 4 MB.");
      return;
    }
    const reader = new FileReader();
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
      alert("Please enter party and amount.");
      return;
    }
    saveFinancialInvoice(shipment.id, invoiceForm, editingInvoiceId, calculatedInvoiceId);
    setEditingInvoiceId(null);
    setReplacingCalculatedInvoice(false);
    setCalculatedInvoiceId(null);
    setInvoiceForm(newInvoiceForm(activeFxRate));
  }

  function startEditInvoice(invoice) {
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
      alert("Please select invoice and enter amount.");
      return;
    }
    const invoice = ledger.rows.find((row) => row.id === paymentForm.invoiceId);
    if (!invoice) return;
    addInvoicePayment(shipment.id, invoice, paymentForm);
    setPaymentForm(newPaymentForm(activeFxRate));
  }

  function selectShipment(event) {
    setSelectedShipmentId(event.target.value);
    setEditingInvoiceId(null);
    setReplacingCalculatedInvoice(false);
    setCalculatedInvoiceId(null);
    setInvoiceForm(newInvoiceForm(activeFxRate));
    setPaymentForm(newPaymentForm(activeFxRate));
    setAllocationTargets({});
    setAllocationAmounts({});
    setCloseReason("");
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
          <h2>Financial Management</h2>
          <p className="smallText">Invoices, payments, and shipment profitability in one financial file.</p>
        </div>
        {shipment && !hideSales && (
          <div className="actions">
            <button className="ghostBtn" type="button" onClick={() => generateProfitReportPdf(shipment, activeFxRate)}>Profit Report PDF</button>
            <button className="saveBtn" type="button" onClick={() => generateInvoicePdf(shipment, activeFxRate)}>Customer Invoice PDF</button>
          </div>
        )}
      </div>

      {canManagePayments && <SupplierSettlement shipments={shipments} activeFxRate={activeFxRate} onSave={saveSupplierSettlement} onCancel={cancelSupplierSettlement} />}
      {canManagePayments && !hideSales && <SupplierSettlement incoming shipments={shipments} activeFxRate={activeFxRate} onSave={saveSupplierSettlement} onCancel={cancelSupplierSettlement} />}
      <div className="financeShipmentPicker">
        <div className="financePickerFilters">
          <FormField label="Search File"><input value={shipmentPickerFilters.query} onChange={(event) => updateShipmentPickerFilter("query", event.target.value)} placeholder="Shipment, customer, booking, route..." /></FormField>
          <FormField label="Entry Month"><input type="month" value={shipmentPickerFilters.month} onChange={(event) => updateShipmentPickerFilter("month", event.target.value)} /></FormField>
          <FormField label="Customer">
            <select value={shipmentPickerFilters.customer} onChange={(event) => updateShipmentPickerFilter("customer", event.target.value)}>
              <option value="all">All Customers</option>
              {customerOptions.map((customer) => <option key={customer} value={customer}>{customer}</option>)}
            </select>
          </FormField>
          <FormField label="Status">
            <select value={shipmentPickerFilters.status} onChange={(event) => updateShipmentPickerFilter("status", event.target.value)}>
              <option value="all">All Statuses</option>
              {statusOptions.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </FormField>
          <FormField label="Payment">
            <select value={shipmentPickerFilters.paymentStatus} onChange={(event) => updateShipmentPickerFilter("paymentStatus", event.target.value)}>
              <option value="all">All Payments</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Fully Paid">Fully Paid</option>
            </select>
          </FormField>
        </div>
        <FormField label={`Shipment File (${filteredShipmentOptions.length} found)`}>
          <select value={shipmentId} onChange={selectShipment}>
            {filteredShipmentOptions.map((item) => (
              <option key={item.id} value={item.id}>{item.id} - {item.customer} - {item.bookingNo || "Not set"} - {item.entryDate || "No date"}</option>
            ))}
          </select>
        </FormField>
        <div className="financePickerFooter">
          <span>Sorted by newest entry date.</span>
          <button className="ghostBtn" type="button" onClick={clearShipmentPickerFilters}>Clear Filters</button>
        </div>
      </div>

      {!shipment && <div className="note"><p>No shipments available.</p></div>}

      {shipment && ledger && (
        <>
          <div className="financeFileHead">
            <div>
              <h3>{shipment.id} - {shipment.customer}</h3>
              <p>{shipment.pol} to {shipment.pod} | Booking: {shipment.bookingNo || "Not set"} | Entry: {shipment.entryDate || "Not set"}</p>
            </div>
            <span className="badge">{shipment.status}</span>
            {isClosed && <span className="paymentBadge">Financial Closed</span>}
          </div>

          <div className="financeMetrics">
            {!hideSales && <div className="financeMetric"><small>Sales Invoices</small><b>{money(ledger.salesTotal)}</b><span>Remaining {money(ledger.salesRemaining)}</span></div>}
            <div className="financeMetric"><small>Purchase Invoices</small><b>{money(ledger.purchasesTotal)}</b><span>Remaining {money(ledger.purchasesRemaining)}</span></div>
            {hideSales && <><div className="financeMetric"><small>Paid to Suppliers</small><b>{money(ledger.purchasesPaid)}</b></div><div className="financeMetric"><small>Remaining Payable</small><b>{money(ledger.purchasesRemaining)}</b></div></>}
            {!hideSales && <div className="financeMetric profit"><small>Expected Profit</small><b>{money(ledger.expectedProfit)}</b><span>Sales minus purchases</span></div>}
            {!hideSales && <div className="financeMetric cash"><small>Cash Position</small><b>{money(ledger.cashPosition)}</b><span>In {money(ledger.cashIn)} / Out {money(ledger.cashOut)}</span></div>}
          </div>

          <div className="financeForms">
            {canManagePayments && (
              <div className="financeForm">
                <h3>{isClosed ? "Reopen Financial File" : "Close Financial File"}</h3>
                <div className="formGrid one">
                  <FormField label="Reason"><input value={closeReason} onChange={(event) => setCloseReason(event.target.value)} placeholder={isClosed ? "Why reopen?" : "Why close?"} /></FormField>
                </div>
                <button className={isClosed ? "ghostBtn mt" : "dangerBtn mt"} type="button" onClick={() => { toggleFinancialClosed(shipment.id, closeReason); setCloseReason(""); }}>{isClosed ? "Reopen File" : "Close File"}</button>
              </div>
            )}
          </div>

          {!hideSales && <InvoiceTable title="Sales Invoices" rows={ledger.saleRows} canManagePayments={canManagePayments} onEdit={startEditInvoice} onDelete={(id) => deleteFinancialInvoice(shipment.id, id)} onApprove={(id) => approveFinancialInvoice(shipment.id, id)} onReceipt={(payment) => generateReceiptPdf(shipment, payment, activeFxRate)} />}
          <InvoiceTable title="Purchase Invoices" rows={ledger.purchaseRows} canManagePayments={canManagePayments} onEdit={startEditInvoice} onDelete={(id) => deleteFinancialInvoice(shipment.id, id)} onApprove={(id) => approveFinancialInvoice(shipment.id, id)} />
          {hideSales && <div className="financeLedger">
            <h3>Supplier Payments</h3>
            <div className="tableWrap"><table>
              <thead><tr><th>Invoice</th><th>Party</th><th>Date</th><th>Applied USD</th></tr></thead>
              <tbody>{ledger.purchaseRows.flatMap((invoice) => invoice.payments.map((payment) => <tr key={invoice.id + "-" + payment.id}>
                <td>{invoice.invoiceNo}</td><td>{invoice.party}</td><td>{payment.paidDate}</td>
                <td>{money(payment.appliedAmountUsd ?? paymentAmountUsd(payment, shipment, activeFxRate))}</td>
              </tr>))}</tbody>
            </table></div>
          </div>}
          {!hideSales && <PaymentRecords key={shipment.id} shipment={shipment} activeFxRate={activeFxRate} canManagePayments={canManagePayments} onSave={updateFinancialPayment} onDelete={deletePayment} />}

          {!hideSales && ledger.unallocatedPayments.length > 0 && (
            <div className="financeLedger">
              <h3>Unallocated Payments</h3>
              <div className="miniList">
                {ledger.unallocatedPayments.map((payment) => (
                  <div className="transportLine" key={payment.id}>
                    <span>{payment.paidDate || "No date"} - {payment.purchaseType} - {payment.company || "Not set"}{getSuggestedInvoiceForPayment(payment) ? ` | Suggested: ${getSuggestedInvoiceForPayment(payment).invoiceNo}` : ""}</span>
                    <b>{money(payment.unallocatedUsd ?? paymentAmountUsd(payment, shipment, activeFxRate))}</b>
                    {payment.purchaseType === "Customer Receipt" && (
                      <button className="ghostBtn" type="button" onClick={() => generateReceiptPdf(shipment, payment, activeFxRate)}>Receipt</button>
                    )}
                    {canManagePayments && (
                      <div className="allocationActions">
                        <select value={allocationTargets[payment.id] || ""} onChange={(event) => setAllocationTargets((previous) => ({ ...previous, [payment.id]: event.target.value }))}>
                          <option value="">Select Invoice</option>
                          {ledger.rows.map((row) => <option key={row.id} value={row.id}>{row.invoiceNo} - {row.category}</option>)}
                        </select>
                        <button className="ghostBtn" type="button" disabled={!allocationTargets[payment.id] || isClosed} onClick={() => assignInvoicePayment(shipment.id, payment.id, allocationTargets[payment.id])}>Allocate</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {canManagePayments && (
            <div className="financeForms">
              <form className="financeForm" onSubmit={submitInvoice}>
                <h3>{editingInvoiceId || replacingCalculatedInvoice ? "Edit Invoice" : "Add Invoice"}</h3>
                {replacingCalculatedInvoice && <p className="smallText">Saving replaces the calculated entry with a recorded invoice and assigns its automatic invoice number.</p>}
                <div className="formGrid">
                  <FormField label="Invoice Type"><select value={invoiceForm.invoiceType} onChange={(event) => updateInvoice("invoiceType", event.target.value)} disabled={Boolean(editingInvoiceId) || replacingCalculatedInvoice || isClosed}><option value="Sale">Sale</option><option value="Purchase">Purchase</option></select></FormField>
                  <FormField label="Document Kind"><select value={invoiceForm.adjustmentKind || "Invoice"} onChange={(event) => updateInvoice("adjustmentKind", event.target.value)} disabled={isClosed}><option value="Invoice">Invoice</option><option value="Credit Note">Credit Note</option><option value="Debit Note">Debit Note</option></select></FormField>
                  <FormField label="Approval"><select value={invoiceForm.approvalStatus || "Approved"} onChange={(event) => updateInvoice("approvalStatus", event.target.value)} disabled={isClosed}><option value="Approved">Approved</option><option value="Pending">Pending</option></select></FormField>
                  <FormField label="Category">
                    <select value={invoiceForm.category} onChange={(event) => updateInvoice("category", event.target.value)} disabled={Boolean(editingInvoiceId) || replacingCalculatedInvoice || isClosed}>
                      {invoiceForm.invoiceType === "Sale" ? (
                        saleCategories.map((category) => <option key={category} value={category}>{category}</option>)
                      ) : (
                        purchaseCategories.map((category) => <option key={category} value={category}>{category}</option>)
                      )}
                    </select>
                  </FormField>
                  <FormField label="Invoice Number"><input value={invoiceNumber} readOnly /></FormField>
                  <FormField label="Invoice Date"><input type="date" value={invoiceForm.invoiceDate} onChange={(event) => updateInvoice("invoiceDate", event.target.value)} /></FormField>
                  <FormField label="Due Date"><input type="date" value={invoiceForm.dueDate} onChange={(event) => updateInvoice("dueDate", event.target.value)} /></FormField>
                  <FormField label={invoiceForm.invoiceType === "Sale" ? "Customer" : "Company / Supplier"}>
                    <select value={invoiceForm.party} onChange={(event) => updateInvoice("party", event.target.value)} disabled={isClosed}>
                      <option value="">Select {invoiceForm.invoiceType === "Sale" ? "Customer" : "Company"}</option>
                      {selectableParties.map((party) => <option key={party.id} value={party.name}>{party.name}{party.type ? ` - ${party.type}` : ""}</option>)}
                    </select>
                  </FormField>
                  <FormField label="Quantity"><input type="number" min="1" step="1" value={invoiceForm.quantity || "1"} onChange={(event) => updateInvoice("quantity", event.target.value)} disabled={isClosed} /></FormField>
                  <FormField label="Unit Amount Before Tax"><input type="number" step="0.01" value={invoiceForm.amount} onChange={(event) => updateInvoice("amount", event.target.value)} disabled={isClosed} /></FormField>
                  <FormField label="Tax Rate %"><input type="number" step="0.01" value={invoiceForm.taxRate} onChange={(event) => updateInvoice("taxRate", event.target.value)} disabled={isClosed} /></FormField>
                  <FormField label="Currency"><select value={invoiceForm.currency} onChange={(event) => updateInvoice("currency", event.target.value)} disabled={isClosed}><option value="USD">USD</option><option value="TRY">TRY</option><option value="EUR">EUR</option></select></FormField>
                  <FormField label="FX Rate to USD"><input type="number" step="0.0001" value={invoiceForm.fxRate} onChange={(event) => updateInvoice("fxRate", event.target.value)} disabled={isClosed} /></FormField>
                  <FormField label="Attachment"><input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(event) => { attachInvoiceFile(event.target.files?.[0]); event.target.value = ""; }} disabled={isClosed} /></FormField>
                  <FormField label="Note"><input value={invoiceForm.note} onChange={(event) => updateInvoice("note", event.target.value)} disabled={isClosed} /></FormField>
                </div>
                {invoiceForm.attachmentName && <p className="smallText">Attached: {invoiceForm.attachmentName}</p>}
                <div className="actions mt">
                  <button className="saveBtn" type="submit" disabled={isClosed}>{editingInvoiceId || replacingCalculatedInvoice ? "Save Invoice" : "Add Invoice"}</button>
                  {(editingInvoiceId || replacingCalculatedInvoice) && <button className="ghostBtn" type="button" onClick={cancelInvoiceEdit}>Cancel</button>}
                </div>
              </form>

              <form className="financeForm" onSubmit={submitPayment}>
                <h3>Record Invoice Payment</h3>
                <div className="formGrid">
                  <FormField label="Invoice">
                    <select value={paymentForm.invoiceId} onChange={(event) => selectPaymentInvoice(event.target.value)} disabled={isClosed}>
                      <option value="">Select Invoice</option>
                      {ledger.rows.map((row) => <option key={row.id} value={row.id}>{row.invoiceNo} - {row.invoiceType} - {money(row.remainingUsd)}</option>)}
                    </select>
                  </FormField>
                  <FormField label="Amount"><input type="number" step="0.01" value={paymentForm.amount} onChange={(event) => setPaymentForm((previous) => ({ ...previous, amount: event.target.value }))} disabled={isClosed} /></FormField>
                  <FormField label="Tax Rate %"><input type="number" step="0.01" value={paymentForm.taxRate} onChange={(event) => setPaymentForm((previous) => ({ ...previous, taxRate: event.target.value }))} /></FormField>
                  <FormField label="Currency"><select value={paymentForm.currency} onChange={(event) => updatePaymentCurrency(event.target.value)}><option value="USD">USD</option><option value="TRY">TRY</option><option value="EUR">EUR</option></select></FormField>
                  <FormField label="FX Rate to USD"><input type="number" step="0.0001" value={paymentForm.fxRate} onChange={(event) => setPaymentForm((previous) => ({ ...previous, fxRate: event.target.value }))} /></FormField>
                  <FormField label="Payment Date"><input type="date" value={paymentForm.paidDate} onChange={(event) => setPaymentForm((previous) => ({ ...previous, paidDate: event.target.value }))} /></FormField>
                  <FormField label="Note"><input value={paymentForm.note} onChange={(event) => setPaymentForm((previous) => ({ ...previous, note: event.target.value }))} /></FormField>
                </div>
                <button className="saveBtn mt" type="submit" disabled={isClosed}>Record Payment</button>
              </form>

              <form className="financeForm" onSubmit={submitAllocatedPayment}>
                <h3>Multi-Invoice Payment Allocation</h3>
                <div className="formGrid">
                  <FormField label="Currency"><select value={allocationForm.currency} onChange={(event) => updateAllocationCurrency(event.target.value)} disabled={isClosed}><option value="USD">USD</option><option value="TRY">TRY</option><option value="EUR">EUR</option></select></FormField>
                  <FormField label="FX Rate to USD"><input type="number" step="0.0001" value={allocationForm.fxRate || activeFxRate} onChange={(event) => setAllocationForm((previous) => ({ ...previous, fxRate: event.target.value }))} disabled={isClosed} /></FormField>
                  <FormField label="Payment Date"><input type="date" value={allocationForm.paidDate} onChange={(event) => setAllocationForm((previous) => ({ ...previous, paidDate: event.target.value }))} disabled={isClosed} /></FormField>
                  <FormField label="Note"><input value={allocationForm.note} onChange={(event) => setAllocationForm((previous) => ({ ...previous, note: event.target.value }))} disabled={isClosed} /></FormField>
                </div>
                <div className="tableWrap compactTable mt">
                  <table>
                    <thead><tr><th>Invoice</th><th>Party</th><th>Balance</th><th>Allocate USD</th></tr></thead>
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
                <button className="saveBtn mt" type="submit" disabled={isClosed}>Record Allocated Payment</button>
              </form>
            </div>
          )}
        </>
      )}
    </section>
  );
}
