import { t } from "../i18n/index.js";
import { useState } from "react";
import { FormField } from "../components/freightComponents";
import { getShipmentFinancialLedger, money } from "../utils/freight";

export function CustomersScreen({ canEditCore, addCustomer, customerForm, updateCustomer, editingCustomerId, cancelEditCustomer, customers, startEditCustomer, role, deleteCustomer, shipments = [], activeFxRate, openShipmentDetails }) {
  const [query, setQuery] = useState("");
  const [viewFilter, setViewFilter] = useState("all");

  function getCustomerProfile(customerName) {
    const activity = shipments.flatMap((shipment) => {
      const ledger = getShipmentFinancialLedger(shipment, activeFxRate);
      const rows = ledger.saleRows.filter((invoice) => (invoice.party || shipment.customer) === customerName);
      if (!rows.length && shipment.customer === customerName) return [{ shipment, invoices: [], sales: 0, remaining: 0, collected: 0, profit: ledger.expectedProfit }];
      return rows.map((invoice) => ({
        shipment,
        invoices: [invoice],
        sales: invoice.totalUsd,
        remaining: invoice.remainingUsd,
        collected: invoice.paidUsd,
        profit: ledger.expectedProfit,
      }));
    });
    const customerShipments = Array.from(new Map(activity.map((row) => [row.shipment.id, row.shipment])).values());
    const totals = activity.reduce((summary, row) => ({
      sales: summary.sales + row.sales,
      remaining: summary.remaining + row.remaining,
      collected: summary.collected + row.collected,
      profit: summary.profit + row.profit,
      invoices: summary.invoices + row.invoices.length,
    }), { sales: 0, remaining: 0, collected: 0, profit: 0, invoices: 0 });
    const latestShipment = [...customerShipments].sort((a, b) => String(b.entryDate || b.createdAt || "").localeCompare(String(a.entryDate || a.createdAt || "")))[0];
    return { shipments: customerShipments, latestShipment, ...totals };
  }

  const customerRows = customers.map((customer) => ({ customer, profile: getCustomerProfile(customer.name) }))
    .filter(({ customer, profile }) => {
      const text = query.trim().toLowerCase();
      const matchesText = !text || [customer.name, customer.contact, customer.secondaryContact, customer.phone, customer.email, customer.secondaryEmail, customer.country, customer.note]
        .some((value) => String(value || "").toLowerCase().includes(text));
      if (!matchesText) return false;
      if (viewFilter === "active") return profile.shipments.length > 0;
      if (viewFilter === "balance") return profile.remaining > 0.01;
      if (viewFilter === "missingEmail") return !customer.email;
      if (viewFilter === "top") return profile.sales > 0;
      return true;
    })
    .sort((a, b) => {
      if (viewFilter === "top") return b.profile.sales - a.profile.sales;
      return String(a.customer.name).localeCompare(String(b.customer.name));
    });

  const summary = customerRows.reduce((acc, row) => {
    acc.customers += 1;
    acc.active += row.profile.shipments.length > 0 ? 1 : 0;
    acc.open += row.profile.remaining;
    acc.sales += row.profile.sales;
    return acc;
  }, { customers: 0, active: 0, open: 0, sales: 0 });

  return (
    <section className="panel operationalPage">
      <div className="panelHead">
        <div>
          <h2>{t("Customers")}</h2>
          <p className="smallText">{t("Client profiles, balances, activity, and quick shipment access.")}</p>
        </div>
      </div>

      <section className="opsMetrics">
        <div><small>{t("Customers")}</small><b>{summary.customers}</b></div>
        <div><small>{t("Active")}</small><b>{summary.active}</b></div>
        <div><small>{t("Open Balance")}</small><b>{money(summary.open)}</b></div>
        <div><small>{t("Total Sales")}</small><b>{money(summary.sales)}</b></div>
      </section>

      <div className="opsLayout">
        <div className="opsFormPanel">
          <h3>{editingCustomerId ? t("Edit Customer") : t("Add Customer")}</h3>
          {canEditCore ? (
            <form onSubmit={addCustomer}>
              <div className="formGrid one">
                <FormField label={t("Customer Name")}><input value={customerForm.name} onChange={(e) => updateCustomer("name", e.target.value)} /></FormField>
                <FormField label={t("Contact Person")}><input value={customerForm.contact} onChange={(e) => updateCustomer("contact", e.target.value)} /></FormField>
                <FormField label={t("Phone")}><input value={customerForm.phone} onChange={(e) => updateCustomer("phone", e.target.value)} /></FormField>
                <FormField label={t("Email")}><input type="email" value={customerForm.email} onChange={(e) => updateCustomer("email", e.target.value)} /></FormField>
                <FormField label={t("Secondary Contact")}><input value={customerForm.secondaryContact || ""} onChange={(e) => updateCustomer("secondaryContact", e.target.value)} /></FormField>
                <FormField label={t("Secondary Email")}><input type="email" value={customerForm.secondaryEmail || ""} onChange={(e) => updateCustomer("secondaryEmail", e.target.value)} /></FormField>
                <FormField label={t("Country")}><input value={customerForm.country} onChange={(e) => updateCustomer("country", e.target.value)} /></FormField>
                <FormField label={t("Credit Limit USD")}><input type="number" step="0.01" value={customerForm.creditLimitUsd || ""} onChange={(e) => updateCustomer("creditLimitUsd", e.target.value)} /></FormField>
                <FormField label={t("Note")}><input value={customerForm.note} onChange={(e) => updateCustomer("note", e.target.value)} /></FormField>
              </div>
              <div className="actions mt">
                <button className="saveBtn" type="submit">{editingCustomerId ? t("Save Customer") : t("Add Customer")}</button>
                {editingCustomerId && <button className="ghostBtn" type="button" onClick={cancelEditCustomer}>{t("Cancel")}</button>}
              </div>
            </form>
          ) : (
            <p className="smallText">{t("You can view customers, but cannot edit them.")}</p>
          )}
        </div>

        <div className="opsListPanel">
          <div className="opsToolbar">
            <FormField label={t("Search")}><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Name, email, phone...")} /></FormField>
            <FormField label={t("View")}>
              <select value={viewFilter} onChange={(event) => setViewFilter(event.target.value)}>
                <option value="all">{t("All Customers")}</option>
                <option value="active">{t("Active")}</option>
                <option value="balance">{t("Has Balance")}</option>
                <option value="missingEmail">{t("Missing Email")}</option>
                <option value="top">{t("Top Sales")}</option>
              </select>
            </FormField>
          </div>

          <div className="opsCardGrid">
            {customerRows.map(({ customer, profile }) => (
              <div className="opsCard" key={customer.id}>
                <div className="opsCardHead">
                  <div>
                    <b>{customer.name}</b>
                    <p>{customer.contact || t("No contact")} {customer.phone ? `| ${customer.phone}` : ""}</p>
                  </div>
                  <span className={profile.remaining > Number(customer.creditLimitUsd || 0) && Number(customer.creditLimitUsd || 0) > 0 ? "dangerBtn" : profile.remaining > 0.01 ? "paymentBadge" : "badge"}>{profile.remaining > Number(customer.creditLimitUsd || 0) && Number(customer.creditLimitUsd || 0) > 0 ? t("Over Limit") : profile.remaining > 0.01 ? t("Balance") : t("Clear")}</span>
                </div>
                <p>{customer.email || t("No email")} {customer.secondaryEmail ? `| Alt: ${customer.secondaryEmail}` : ""} {customer.country ? `| ${customer.country}` : ""}</p>
                {customer.note && <p>{customer.note}</p>}
                <div className="customer360Metrics">
                  <span><small>{t("Files")}</small><b>{profile.shipments.length}</b></span>
                  <span><small>{t("Invoices")}</small><b>{profile.invoices}</b></span>
                  <span><small>{t("Sales")}</small><b>{money(profile.sales)}</b></span>
                  <span><small>{t("Open")}</small><b>{money(profile.remaining)}</b></span>
                  <span><small>{t("Profit")}</small><b>{money(profile.profit)}</b></span>
                </div>
                <p className="smallText">{t("Credit limit:")} {Number(customer.creditLimitUsd || 0) ? money(customer.creditLimitUsd) : t("Not set")} {t("| Available:")} {Number(customer.creditLimitUsd || 0) ? money(Number(customer.creditLimitUsd || 0) - profile.remaining) : "-"}</p>
                {profile.latestShipment && <p className="smallText">{t("Last file:")} {profile.latestShipment.id} {t("| ETA")} {profile.latestShipment.eta || t("Not set")}</p>}
                <div className="customerShipments">
                  {profile.shipments.slice(0, 3).map((shipment) => (
                    <button key={shipment.id} type="button" onClick={() => openShipmentDetails(shipment)}>
                      {shipment.id} | {t(shipment.status)} | {shipment.pol} - {shipment.pod}
                    </button>
                  ))}
                </div>
                {canEditCore && (
                  <div className="actions mt">
                    <button className="ghostBtn" onClick={() => startEditCustomer(customer)}>{t("Edit")}</button>
                    {role === "admin" && <button className="dangerBtn" onClick={() => deleteCustomer(customer.id)}>{t("Delete")}</button>}
                  </div>
                )}
              </div>
            ))}
            {customerRows.length === 0 && <div className="emptyState"><b>{t("No customers found.")}</b><p>{t("Try a different search or view filter.")}</p></div>}
          </div>
        </div>
      </div>
    </section>
  );
}
