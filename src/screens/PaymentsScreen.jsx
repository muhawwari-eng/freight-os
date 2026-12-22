import { t } from "../i18n/index.js";
import { useMemo, useState } from "react";
import { FormField } from "../components/freightComponents";
import { getPaymentSummary, getPayments, money, paymentAmountUsd } from "../utils/freight";

const paymentTypes = ["all", "Ocean Freight", "Local Transport", "Expense", "Other", "Customer Receipt"];

export function PaymentsScreen({ canManagePayments, addPaymentToShipment, paymentForm, updatePayment, shipments, suppliers, activeFxRate, deletePayment, openShipmentDetails, editingPayment, startEditPayment, cancelEditPayment }) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [flowFilter, setFlowFilter] = useState("payables");
  const companyOptions = suppliers.filter((supplier) => {
    if (paymentForm.purchaseType === "Ocean Freight") return supplier.type === "Shipping Line";
    if (paymentForm.purchaseType === "Local Transport") return supplier.type === "Local Transport";
    return true;
  });
  const selectableCompanyOptions = paymentForm.company && !companyOptions.some((company) => company.name === paymentForm.company)
    ? [{ id: `legacy-${paymentForm.company}`, name: paymentForm.company, type: "Existing" }, ...companyOptions]
    : companyOptions;

  function updatePurchaseType(value) {
    updatePayment("purchaseType", value);
    updatePayment("company", "");
  }

  const paymentRows = useMemo(() => shipments.flatMap((shipment) => getPayments(shipment).map((payment) => ({
    shipment,
    payment,
    amountUsd: paymentAmountUsd(payment, shipment, activeFxRate),
    flow: payment.purchaseType === "Customer Receipt" ? "in" : "out",
  }))), [shipments, activeFxRate]);

  const filteredRows = paymentRows.filter(({ shipment, payment, flow }) => {
    const text = query.trim().toLowerCase();
    const matchesText = !text || [shipment.id, shipment.bookingNo, shipment.customer, shipment.line, payment.purchaseType, payment.company, payment.note]
      .some((value) => String(value || "").toLowerCase().includes(text));
    const matchesType = typeFilter === "all" || payment.purchaseType === typeFilter;
    const matchesFlow = flowFilter === "all" || (flowFilter === "collections" ? flow === "in" : flow === "out");
    return matchesText && matchesType && matchesFlow;
  }).sort((a, b) => String(b.payment.paidDate || b.payment.createdAt || "").localeCompare(String(a.payment.paidDate || a.payment.createdAt || "")));

  const summary = shipments.reduce((acc, shipment) => {
    const paymentSummary = getPaymentSummary(shipment, activeFxRate);
    acc.payableDue += paymentSummary.payableDue;
    acc.payablePaid += paymentSummary.payablePaid;
    acc.payableRemaining += paymentSummary.payableRemaining;
    acc.receivablePaid += paymentSummary.receivablePaid;
    return acc;
  }, { payableDue: 0, payablePaid: 0, payableRemaining: 0, receivablePaid: 0 });

  const filteredSummary = filteredRows.reduce((acc, row) => {
    if (row.flow === "in") acc.in += row.amountUsd;
    else acc.out += row.amountUsd;
    acc.count += 1;
    return acc;
  }, { in: 0, out: 0, count: 0 });

  return (
    <section className="panel operationalPage">
      <div className="panelHead">
        <div>
          <h2>{t("Payments & Purchases")}</h2>
          <p className="smallText">{t("Supplier payments, carrier purchases, local costs, expenses, and customer receipts in one workspace.")}</p>
        </div>
      </div>

      <section className="opsMetrics">
        <div><small>{t("Payables Due")}</small><b>{money(summary.payableDue)}</b></div>
        <div><small>{t("Paid Out")}</small><b>{money(summary.payablePaid)}</b></div>
        <div><small>{t("Remaining")}</small><b>{money(summary.payableRemaining)}</b></div>
        <div><small>{t("Collected")}</small><b>{money(summary.receivablePaid)}</b></div>
      </section>

      <div className="opsLayout">
        <div className="opsFormPanel">
          <h3>{editingPayment ? t("Edit Payment") : t("Record Payment")}</h3>
          {canManagePayments ? (
            <form onSubmit={addPaymentToShipment}>
              <div className="formGrid one">
                <FormField label={t("Shipment")}><select value={paymentForm.shipmentId} onChange={(e) => updatePayment("shipmentId", e.target.value)} disabled={Boolean(editingPayment)}><option value="">{t("Select Shipment")}</option>{shipments.map((shipment) => <option key={shipment.id} value={shipment.id}>{shipment.id} - {shipment.customer}</option>)}</select></FormField>
                <FormField label={t("Payment / Purchase Type")}><select value={paymentForm.purchaseType} onChange={(e) => updatePurchaseType(e.target.value)}><option value="Ocean Freight">{t("Ocean Freight")}</option><option value="Local Transport">{t("Local Transport")}</option><option value="Expense">{t("Expense")}</option><option value="Other">{t("Other")}</option></select></FormField>
                <FormField label={t("Company / Party")}>
                  <select value={paymentForm.company} onChange={(e) => updatePayment("company", e.target.value)}>
                    <option value="">{t("Select Company")}</option>
                    {selectableCompanyOptions.map((company) => <option key={company.id} value={company.name}>{company.name} - {company.type}</option>)}
                  </select>
                </FormField>
                <FormField label={t("Amount")}><input type="number" step="0.01" value={paymentForm.amount} onChange={(e) => updatePayment("amount", e.target.value)} /></FormField>
                <FormField label={t("Currency")}><select value={paymentForm.currency} onChange={(e) => updatePayment("currency", e.target.value)}><option value="USD">{t("USD")}</option><option value="TRY">{t("TRY")}</option><option value="EUR">{t("EUR")}</option></select></FormField>
                <FormField label={t("FX Rate to USD")}><input type="number" step="0.0001" value={paymentForm.fxRate || activeFxRate} onChange={(e) => updatePayment("fxRate", e.target.value)} /></FormField>
                <FormField label={t("Payment Date")}><input type="date" value={paymentForm.paidDate} onChange={(e) => updatePayment("paidDate", e.target.value)} /></FormField>
                <FormField label={t("Note")}><input value={paymentForm.note} onChange={(e) => updatePayment("note", e.target.value)} /></FormField>
              </div>
              <div className="actions">
                <button className="saveBtn" type="submit">{editingPayment ? t("Save Payment Changes") : t("Add Payment Record")}</button>
                {editingPayment && <button className="ghostBtn" type="button" onClick={cancelEditPayment}>{t("Cancel Edit")}</button>}
              </div>
            </form>
          ) : (
            <div className="note"><p>{t("You can view payments, but only admin can add, edit, or delete payment records.")}</p></div>
          )}
        </div>

        <div className="opsListPanel">
          <div className="opsToolbar paymentsToolbar">
            <FormField label={t("Search")}><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Shipment, supplier, customer, note...")} /></FormField>
            <FormField label={t("Flow")}>
              <select value={flowFilter} onChange={(event) => setFlowFilter(event.target.value)}>
                <option value="payables">{t("Paid Out")}</option>
                <option value="collections">{t("Collected In")}</option>
                <option value="all">{t("All")}</option>
              </select>
            </FormField>
            <FormField label={t("Type")}>
              <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                {paymentTypes.map((type) => <option key={type} value={type}>{type === "all" ? t("All Types") : type}</option>)}
              </select>
            </FormField>
          </div>

          <section className="opsMetrics compactOpsMetrics">
            <div><small>{t("Filtered Records")}</small><b>{filteredSummary.count}</b></div>
            <div><small>{t("Paid Out")}</small><b>{money(filteredSummary.out)}</b></div>
            <div><small>{t("Collected In")}</small><b>{money(filteredSummary.in)}</b></div>
            <div><small>{t("Net Cash")}</small><b>{money(filteredSummary.in - filteredSummary.out)}</b></div>
          </section>

          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>{t("Date")}</th>
                  <th>{t("Shipment")}</th>
                  <th>{t("Customer")}</th>
                  <th>{t("Type")}</th>
                  <th>{t("Company / Party")}</th>
                  <th>{t("Amount")}</th>
                  <th>{t("USD Value")}</th>
                  <th>{t("Note")}</th>
                  <th>{t("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map(({ shipment, payment, amountUsd, flow }) => (
                  <tr key={payment.id}>
                    <td>{payment.paidDate || t("No date")}</td>
                    <td><button className="linkBtn" type="button" onClick={() => openShipmentDetails(shipment)}>{shipment.id}</button></td>
                    <td>{shipment.customer}</td>
                    <td><span className={flow === "in" ? "badge" : "paymentBadge"}>{t(payment.purchaseType)}</span></td>
                    <td>{payment.company || t("No company")}</td>
                    <td>{money(payment.amount, payment.currency || "USD")}</td>
                    <td><b>{money(amountUsd)}</b></td>
                    <td>{payment.note || ""}</td>
                    <td>
                      {canManagePayments && (
                        <div className="actions">
                          {payment.purchaseType !== "Customer Receipt" && <button className="ghostBtn" onClick={() => startEditPayment(shipment.id, payment)}>{t("Edit")}</button>}
                          <button className="dangerBtn" onClick={() => deletePayment(shipment.id, payment.id)}>{t("Delete")}</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredRows.length === 0 && <tr><td colSpan="9">{t("No payment records found.")}</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
