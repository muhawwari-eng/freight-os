import { t } from "../i18n/index.js";
import { useMemo, useState } from "react";
import { FormField, SupplierSelect } from "../components/freightComponents";
import { calcExpensesUsd, getExpenses, money } from "../utils/freight";

const expenseTypes = ["all", "Operation", "Commission", "Demurage", "Bill of Lading", "Storage", "Port Charges", "Lashing", "Other"];

export function ExpensesScreen({ addExpenseToShipment, expenseForm, updateExpense, shipments, suppliers, deleteExpense, canEditCore }) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const expenseRows = useMemo(() => shipments.flatMap((shipment) => getExpenses(shipment).map((expense, index) => ({ shipment, expense, index }))), [shipments]);
  const filteredRows = expenseRows.filter(({ shipment, expense }) => {
    const text = query.trim().toLowerCase();
    const matchesText = !text || [shipment.id, shipment.customer, shipment.bookingNo, expense.company, expense.type, expense.description]
      .some((value) => String(value || "").toLowerCase().includes(text));
    const matchesType = typeFilter === "all" || expense.type === typeFilter;
    return matchesText && matchesType;
  });
  const summary = filteredRows.reduce((acc, row) => {
    acc.records += 1;
    acc.total += Number(row.expense.amountUsd || 0);
    acc.shipments.add(row.shipment.id);
    acc.companies.add(row.expense.company || "No company");
    return acc;
  }, { records: 0, total: 0, shipments: new Set(), companies: new Set() });

  return (
    <section className="panel operationalPage">
      <div className="panelHead">
        <div>
          <h2>{t("Extra Expenses")}</h2>
          <p className="smallText">{t("Operational costs deducted from net profit, with cleaner filters and totals.")}</p>
        </div>
      </div>

      <section className="opsMetrics">
        <div><small>{t("Records")}</small><b>{summary.records}</b></div>
        <div><small>{t("Total Expenses")}</small><b>{money(summary.total)}</b></div>
        <div><small>{t("Shipments")}</small><b>{summary.shipments.size}</b></div>
        <div><small>{t("Companies")}</small><b>{summary.companies.size}</b></div>
      </section>

      <div className="opsLayout">
        <div className="opsFormPanel">
          <h3>{t("Add Expense")}</h3>
          <form onSubmit={addExpenseToShipment}>
            <div className="formGrid one">
              <FormField label={t("Shipment")}><select value={expenseForm.shipmentId} onChange={(e) => updateExpense("shipmentId", e.target.value)}><option value="">{t("Select Shipment")}</option>{shipments.map((shipment) => <option key={shipment.id} value={shipment.id}>{shipment.id} - {shipment.customer}</option>)}</select></FormField>
              <FormField label={t("Expense Company")}><SupplierSelect value={expenseForm.company} suppliers={suppliers} onChange={(value) => updateExpense("company", value)} /></FormField>
              <FormField label={t("Expense Type")}>
                <select value={expenseForm.type} onChange={(e) => updateExpense("type", e.target.value)}>
                  {expenseTypes.filter((type) => type !== "all").map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </FormField>
              <FormField label={t("Description")}><input value={expenseForm.description} onChange={(e) => updateExpense("description", e.target.value)} /></FormField>
              <FormField label={t("Amount USD")}><input type="number" value={expenseForm.amountUsd} onChange={(e) => updateExpense("amountUsd", e.target.value)} /></FormField>
            </div>
            <button className="saveBtn" type="submit">{t("Add Expense")}</button>
          </form>
        </div>

        <div className="opsListPanel">
          <div className="opsToolbar">
            <FormField label={t("Search")}><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Shipment, company, type...")} /></FormField>
            <FormField label={t("Type")}>
              <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                {expenseTypes.map((type) => <option key={type} value={type}>{type === "all" ? t("All Types") : type}</option>)}
              </select>
            </FormField>
          </div>

          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>{t("Shipment")}</th>
                  <th>{t("Customer")}</th>
                  <th>{t("Company")}</th>
                  <th>{t("Type")}</th>
                  <th>{t("Description")}</th>
                  <th>{t("Amount")}</th>
                  <th>{t("Shipment Total")}</th>
                  <th>{t("Action")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map(({ shipment, expense, index }) => (
                  <tr key={`${shipment.id}-${index}`}>
                    <td><b>{shipment.id}</b></td>
                    <td>{shipment.customer}</td>
                    <td>{expense.company || t("No company")}</td>
                    <td><span className="badge">{expense.type || t("Other")}</span></td>
                    <td>{expense.description || t("No description")}</td>
                    <td>{money(expense.amountUsd)}</td>
                    <td>{money(calcExpensesUsd(shipment))}</td>
                    <td>{canEditCore && <button className="dangerBtn" onClick={() => deleteExpense(shipment.id, index)}>{t("Delete")}</button>}</td>
                  </tr>
                ))}
                {filteredRows.length === 0 && <tr><td colSpan="8">{t("No expense records found.")}</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
