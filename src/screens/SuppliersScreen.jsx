import { t } from "../i18n/index.js";
import { useState } from "react";
import { FormField } from "../components/freightComponents";
import { getReportExpenses, getShipmentFinancialLedger, getTransports, money } from "../utils/freight";

const companyTabs = [
  { key: "Shipping Line", label: "Shipping Lines", types: ["Shipping Line"] },
  { key: "Airline", label: "Airlines", types: ["Airline"] },
  { key: "Road Transport", label: "Road Carriers", types: ["Road Transport"] },
  { key: "Local Transport", label: "Local Transport", types: ["Local Transport"] },
  { key: "Agent", label: "Agents", types: ["Agent"] },
  { key: "Operation Supplier", label: "Suppliers", types: ["Operation Supplier", "Supplier", "Other"] },
];

export function SuppliersScreen({ canEditCore, addSupplier, supplierForm, updateSupplier, suppliers, role, deleteSupplier, shipments = [], activeFxRate, openShipmentDetails }) {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("Shipping Line");
  const activeTab = companyTabs.find((tab) => tab.key === activeCategory) || companyTabs[0];

  function getSupplierProfile(supplier) {
    const name = supplier.name || "";
    const normalizedName = name.trim().toLowerCase();
    const carrierShipments = shipments.filter((shipment) => String(shipment.line || "").trim().toLowerCase() === normalizedName);
    const expenseRows = shipments.flatMap((shipment) => getReportExpenses(shipment, activeFxRate)
      .filter((expense) => String(expense.company || "").trim().toLowerCase() === normalizedName)
      .map((expense) => ({ shipment, expense })));
    const transportRows = shipments.flatMap((shipment) => getTransports(shipment)
      .filter((transport) => String(transport.company || "").trim().toLowerCase() === normalizedName)
      .map((transport) => ({ shipment, transport })));
    const invoiceRows = shipments.flatMap((shipment) => getShipmentFinancialLedger(shipment, activeFxRate).purchaseRows
      .filter((invoice) => String(invoice.party || "").trim().toLowerCase() === normalizedName)
      .map((invoice) => ({ shipment, invoice })));
    const activityShipments = Array.from(new Map([
      ...carrierShipments.map((shipment) => [shipment.id, shipment]),
      ...transportRows.map((row) => [row.shipment.id, row.shipment]),
      ...invoiceRows.map((row) => [row.shipment.id, row.shipment]),
    ]).values());
    const carrierCost = invoiceRows.reduce((sum, row) => sum + row.invoice.totalUsd, 0);
    const expenseCost = expenseRows.reduce((sum, row) => sum + Number(row.expense.amountUsd || 0), 0);
    return { carrierShipments, expenseRows, transportRows, invoiceRows, activityShipments, carrierCost, expenseCost, totalActivity: carrierShipments.length + expenseRows.length + transportRows.length + invoiceRows.length };
  }

  const categoryCompanies = suppliers.filter((supplier) => activeTab.types.includes(supplier.type || "Other"));
  const rows = categoryCompanies.map((supplier) => ({ supplier, profile: getSupplierProfile(supplier) }))
    .filter(({ supplier }) => {
      const text = query.trim().toLowerCase();
      return !text || [supplier.name, supplier.contact, supplier.phone, supplier.email, supplier.note].some((value) => String(value || "").toLowerCase().includes(text));
    })
    .sort((a, b) => b.profile.totalActivity - a.profile.totalActivity || String(a.supplier.name).localeCompare(String(b.supplier.name)));

  const summary = rows.reduce((acc, row) => {
    acc.active += row.profile.totalActivity > 0 ? 1 : 0;
    acc.cost += row.profile.carrierCost + row.profile.expenseCost;
    return acc;
  }, { active: 0, cost: 0 });

  function selectCategory(key) {
    const category = companyTabs.find((tab) => tab.types.includes(key));
    setActiveCategory(category?.key || "Operation Supplier");
    updateSupplier("type", key);
  }

  return (
    <section className="panel operationalPage">
      <div className="panelHead">
        <div>
          <h2>{t("Companies")}</h2>
          <p className="smallText">{t("Carrier, agent, and supplier directory organized by business type.")}</p>
        </div>
      </div>

      <div className="directoryTabs companyTabs" role="tablist" aria-label={t("Company type")}>
        {companyTabs.map((tab) => (
          <button key={tab.key} type="button" className={activeCategory === tab.key ? "active" : ""} onClick={() => selectCategory(tab.key)}>
            <span>{t(tab.label)}</span>
            <b>{suppliers.filter((supplier) => tab.types.includes(supplier.type || "Other")).length}</b>
          </button>
        ))}
      </div>

      <section className="opsMetrics compactMetrics">
        <div><small>{t(activeTab.label)}</small><b>{rows.length}</b></div>
        <div><small>{t("Active")}</small><b>{summary.active}</b></div>
        <div><small>{t("Recorded Cost")}</small><b>{money(summary.cost)}</b></div>
      </section>

      <div className="opsLayout">
        <div className="opsFormPanel">
          <h3>{t("Add Company")}</h3>
          {canEditCore ? (
            <form onSubmit={addSupplier}>
              <div className="formGrid one">
                <FormField label={t("Company Name")}><input value={supplierForm.name} onChange={(event) => updateSupplier("name", event.target.value)} /></FormField>
                <FormField label={t("Company Type")}>
                  <select value={supplierForm.type} onChange={(event) => selectCategory(event.target.value)}>
                    <option value="Shipping Line">{t("Shipping Line")}</option>
                    <option value="Airline">{t("Airline")}</option>
                    <option value="Road Transport">{t("Road Transport")}</option>
                    <option value="Local Transport">{t("Local Transport")}</option>
                    <option value="Agent">{t("Agent")}</option>
                    <option value="Operation Supplier">{t("Supplier")}</option>
                    <option value="Other">{t("Other")}</option>
                  </select>
                </FormField>
                <FormField label={t("Contact Person")}><input value={supplierForm.contact} onChange={(event) => updateSupplier("contact", event.target.value)} /></FormField>
                <FormField label={t("Phone")}><input value={supplierForm.phone} onChange={(event) => updateSupplier("phone", event.target.value)} /></FormField>
                <FormField label={t("Email")}><input type="email" value={supplierForm.email} onChange={(event) => updateSupplier("email", event.target.value)} /></FormField>
                <FormField label={t("Note")}><input value={supplierForm.note} onChange={(event) => updateSupplier("note", event.target.value)} /></FormField>
              </div>
              <button className="saveBtn mt" type="submit">{t("Add Company")}</button>
            </form>
          ) : <p className="smallText">{t("You have read-only access to this directory.")}</p>}
        </div>

        <div className="opsListPanel">
          <div className="opsToolbar singleSearch">
            <FormField label={t("Search") + " / " + t(activeTab.label)}><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Company, contact, email...")} /></FormField>
          </div>
          <div className="opsCardGrid">
            {rows.map(({ supplier, profile }) => (
              <div className="opsCard" key={supplier.id}>
                <div className="opsCardHead">
                  <div><b>{supplier.name}</b><p>{supplier.type || t("Other")}{supplier.contact ? ` | ${supplier.contact}` : ""}</p></div>
                  <span className="badge">{profile.totalActivity} {t("activity")}</span>
                </div>
                <p>{supplier.email || t("No email")}{supplier.phone ? ` | ${supplier.phone}` : ""}</p>
                {supplier.note && <p>{supplier.note}</p>}
                <div className="customer360Metrics">
                  <span><small>{t("Files")}</small><b>{profile.activityShipments.length}</b></span>
                  <span><small>{t("Transport")}</small><b>{profile.transportRows.length}</b></span>
                  <span><small>{t("Cost")}</small><b>{money(profile.carrierCost + profile.expenseCost)}</b></span>
                </div>
                <div className="customerShipments">
                  {profile.activityShipments.slice(0, 3).map((shipment) => <button key={shipment.id} type="button" onClick={() => openShipmentDetails?.(shipment)}>{shipment.id} | {shipment.customer} | {t(shipment.status)}</button>)}
                </div>
                {role === "admin" && <button className="dangerBtn mt" onClick={() => deleteSupplier(supplier.id)}>{t("Delete")}</button>}
              </div>
            ))}
            {rows.length === 0 && <div className="emptyState"><b>{t("No companies found.")}</b><p>{t("Add a company or try another search.")}</p></div>}
          </div>
        </div>
      </div>
    </section>
  );
}
