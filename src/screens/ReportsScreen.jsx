import { t } from "../i18n/index.js";
import { useMemo, useState } from "react";
import { periodFinancials } from "../utils/fiscalYears";
import { Card, CustomerSelect, FormField, SupplierSelect } from "../components/freightComponents";
import { getDateRangeLabel, getPayments, getShipmentFinancialLedger, getShipmentPaymentStatus, getShipmentReportDate, isDateInRange, money, paymentAmountUsd } from "../utils/freight";

function ReportTable({ columns, rows, emptyText, onRowClick }) {
  return (
    <div className="tableWrap reportTableWrap">
      <table>
        <thead>
          <tr>{columns.map((column) => <th key={column.key}>{t(column.label)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} onClick={() => onRowClick?.(row)}>
              {columns.map((column) => {
                const value = column.render ? column.render(row) : row[column.key];
                return <td key={column.key}>{["flow", "category", "type", "status"].includes(column.key) ? t(value) : value}</td>;
              })}
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={columns.length}>{t(emptyText)}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function ReportSection({ title, children, actions }) {
  return (
    <div className="reportSection">
      <div className="reportSectionHead">
        <h3>{t(title)}</h3>
        {actions && <div className="actions">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function ReportsScreen({ hideStatements = false, shipments, reportFromDate, setReportFromDate, reportToDate, setReportToDate, canSeeFinance, exportDetailedReportExcel, exportDetailedReportPdf, reportData, clientReportCustomer, customers, customerStatementOptions, setClientReportCustomer, customerStatement, supplierReportSupplier, suppliers, setSupplierReportSupplier, supplierStatement, agingReport, partnerStats, exportClientReportExcel, exportClientReportPdf, exportSupplierReportExcel, exportSupplierReportPdf, openShipmentDetails, activeFxRate }) {
  const [reportView, setReportView] = useState(canSeeFinance ? hideStatements ? "unpaid" : "customer" : "shipments");
  const [unpaidFilters, setUnpaidFilters] = useState({ type: "all", category: "all", party: "all" });
  const rangeLabel = getDateRangeLabel(reportFromDate, reportToDate);

  const invoiceRows = useMemo(() => {
    return shipments.flatMap((shipment) => {
      const ledger = getShipmentFinancialLedger(shipment, activeFxRate);
      return ledger.rows
        .filter((invoice) => isDateInRange(invoice.invoiceDate || getShipmentReportDate(shipment), reportFromDate, reportToDate))
        .map((invoice) => ({
          id: `${shipment.id}-${invoice.id}`,
          shipment,
          invoice,
          flow: invoice.invoiceType === "Sale" ? "Customer" : "Supplier",
          party: invoice.party || (invoice.invoiceType === "Sale" ? shipment.customer : shipment.line) || "Not set",
          date: invoice.invoiceDate || getShipmentReportDate(shipment) || "Not set",
          route: `${shipment.pol || ""} - ${shipment.pod || ""}`,
        }));
    });
  }, [shipments, activeFxRate, reportFromDate, reportToDate]);

  const unpaidRows = useMemo(() => invoiceRows
    .filter((row) => row.invoice.remainingUsd > 0.01)
    .sort((left, right) => right.invoice.remainingUsd - left.invoice.remainingUsd), [invoiceRows]);

  const unpaidFilterOptions = useMemo(() => {
    const categories = new Set();
    const parties = new Set();
    unpaidRows.forEach((row) => {
      if (row.invoice.category) categories.add(row.invoice.category);
      if (row.party) parties.add(row.party);
    });
    const sortByName = (left, right) => String(left).localeCompare(String(right), undefined, { sensitivity: "base" });
    return {
      categories: Array.from(categories).sort(sortByName),
      parties: Array.from(parties).sort(sortByName),
    };
  }, [unpaidRows]);

  const filteredUnpaidRows = useMemo(() => {
    return unpaidRows.filter((row) => {
      const matchesType = unpaidFilters.type === "all" || row.flow === unpaidFilters.type;
      const matchesCategory = unpaidFilters.category === "all" || row.invoice.category === unpaidFilters.category;
      const matchesParty = unpaidFilters.party === "all" || row.party === unpaidFilters.party;
      return matchesType && matchesCategory && matchesParty;
    });
  }, [unpaidFilters, unpaidRows]);

  const paymentRows = useMemo(() => {
    return shipments.flatMap((shipment) => getPayments(shipment)
      .filter((payment) => isDateInRange(payment.paidDate || getShipmentReportDate(shipment), reportFromDate, reportToDate))
      .map((payment) => {
        const amountUsd = paymentAmountUsd(payment, shipment, activeFxRate);
        const isCustomerReceipt = payment.purchaseType === "Customer Receipt";
        return {
          id: `${shipment.id}-${payment.id}`,
          shipment,
          payment,
          date: payment.paidDate || getShipmentReportDate(shipment) || "Not set",
          flow: isCustomerReceipt !== Boolean(payment.cancellationRefund) ? "In" : "Out",
          party: payment.company || (isCustomerReceipt ? shipment.customer : shipment.line) || "Not set",
          amountUsd: payment.cancellationRefund ? Math.abs(amountUsd) : amountUsd,
        };
      }));
  }, [shipments, activeFxRate, reportFromDate, reportToDate]);

  const paymentSummary = useMemo(() => paymentRows.reduce((summary, row) => {
    if (row.flow === "In") summary.in += row.amountUsd;
    else summary.out += row.amountUsd;
    return summary;
  }, { in: 0, out: 0 }), [paymentRows]);

  const tabs = [
    !hideStatements && canSeeFinance && { key: "customer", label: "Customer Statement", count: customerStatement.rows.length },
    !hideStatements && canSeeFinance && { key: "supplier", label: "Supplier Statement", count: supplierStatement.rows.length },
    canSeeFinance && { key: "unpaid", label: "Unpaid", count: unpaidRows.length },
    canSeeFinance && { key: "payments", label: "Payments", count: paymentRows.length },
    canSeeFinance && { key: "profit", label: "Shipment Profit", count: reportData.shipments.length },
    { key: "shipments", label: "Shipment Details", count: reportData.shipments.length },
  ].filter(Boolean);

  const shipmentColumns = [
    { key: "date", label: "Date", render: ({ shipment }) => getShipmentReportDate(shipment) || "Not set" },
    { key: "shipment", label: "Shipment", render: ({ shipment }) => shipment.id },
    { key: "customer", label: "Customer", render: ({ shipment }) => shipment.customer || "Not set" },
    { key: "route", label: "Route", render: ({ shipment }) => `${shipment.pol || ""} - ${shipment.pod || ""}` },
    { key: "status", label: "Status", render: ({ shipment }) => <span className="badge">{t(shipment.status)}</span> },
    { key: "payment", label: "Payment", render: ({ shipment }) => getShipmentPaymentStatus(shipment, activeFxRate) },
  ];

  const profitColumns = [
    ...shipmentColumns.slice(0, 5),
    { key: "revenue", label: "Sales", render: ({ shipment }) => money(periodFinancials([shipment], activeFxRate, reportFromDate, reportToDate).revenue) },
    { key: "costs", label: "Cost", render: ({ shipment }) => money(periodFinancials([shipment], activeFxRate, reportFromDate, reportToDate).costs) },
    { key: "net", label: "Net Profit", render: ({ shipment }) => <b>{money(periodFinancials([shipment], activeFxRate, reportFromDate, reportToDate).netProfit)}</b> },
  ];

  return (
    <section className="panel reportsWorkspace">
      <div className="reportsHeader">
        <div>
          <h2>{t("Reports Center")}</h2>
          <p>{rangeLabel}</p>
        </div>
        <div className="reportsFilters">
          <FormField label={t("From")}><input type="date" value={reportFromDate} onChange={(event) => setReportFromDate(event.target.value)} /></FormField>
          <FormField label={t("To")}><input type="date" value={reportToDate} onChange={(event) => setReportToDate(event.target.value)} /></FormField>
          <button className="ghostBtn" onClick={() => { setReportFromDate(""); setReportToDate(""); }}>{t("All Dates")}</button>
        </div>
      </div>

      {canSeeFinance && !hideStatements && (
        <section className="stats compactStats">
          <Card icon="$" title={t("Customer Balance")} value={money(customerStatement.remainingUsd)} />
          <Card icon="$" title={t("Supplier Payable")} value={money(supplierStatement.remainingUsd)} />
          <Card icon="!" title={t("Unpaid Invoices")} value={unpaidRows.length} />
          <Card icon="$" title={t("Net Profit")} value={money(reportData.summary.netProfit)} />
        </section>
      )}

      <div className="reportTabs">
        {tabs.map((tab) => (
          <button key={tab.key} className={reportView === tab.key ? "active" : ""} onClick={() => setReportView(tab.key)}>
            <span>{t(tab.label)}</span>
            <b>{tab.count}</b>
          </button>
        ))}
      </div>

      {reportView === "customer" && canSeeFinance && (
        <ReportSection
          title={t("Customer Statement")}
          actions={<>
            <FormField label={t("Customer")}><CustomerSelect value={clientReportCustomer} customers={[{ id: "all", name: "all" }, ...(customerStatementOptions || customers)]} onChange={setClientReportCustomer} /></FormField>
            <button className="saveBtn" onClick={exportClientReportExcel}>{t("Excel")}</button>
            <button className="ghostBtn" onClick={exportClientReportPdf}>{t("PDF")}</button>
          </>}
        >
          <section className="stats compactStats">
            <Card icon="#" title={t("Shipments")} value={customerStatement.shipments} />
            <Card icon="$" title={t("Invoice Total")} value={money(customerStatement.invoiceUsd)} />
            <Card icon="$" title={t("Collected")} value={money(customerStatement.collectedUsd)} />
            <Card icon="$" title={t("Remaining")} value={money(customerStatement.remainingUsd)} />
          </section>
          <ReportTable
            columns={[
              { key: "date", label: "Date", render: ({ shipment }) => getShipmentReportDate(shipment) || "Not set" },
              { key: "shipment", label: "Shipment", render: ({ shipment }) => shipment.id },
              { key: "customer", label: "Customer" },
              { key: "route", label: "Route", render: ({ shipment }) => `${shipment.pol || ""} - ${shipment.pod || ""}` },
              { key: "invoiceUsd", label: "Invoice", render: (row) => money(row.invoiceUsd) },
              { key: "collectedUsd", label: "Collected", render: (row) => money(row.collectedUsd) },
              { key: "remainingUsd", label: "Remaining", render: (row) => <b>{money(row.remainingUsd)}</b> },
              { key: "status", label: "Status", render: (row) => <span className="badge">{t(row.status)}</span> },
            ]}
            rows={customerStatement.rows}
            emptyText="No customer statement movement found."
            onRowClick={(row) => openShipmentDetails(row.shipment)}
          />
        </ReportSection>
      )}

      {reportView === "supplier" && canSeeFinance && (
        <ReportSection
          title={t("Supplier Statement")}
          actions={<>
            <FormField label={t("Supplier")}><SupplierSelect value={supplierReportSupplier} suppliers={[{ id: "all", name: "all" }, ...suppliers]} onChange={setSupplierReportSupplier} /></FormField>
            <button className="saveBtn" onClick={exportSupplierReportExcel}>{t("Excel")}</button>
            <button className="ghostBtn" onClick={exportSupplierReportPdf}>{t("PDF")}</button>
          </>}
        >
          <section className="stats compactStats">
            <Card icon="#" title={t("Shipments")} value={supplierStatement.shipments} />
            <Card icon="$" title={t("Purchase Total")} value={money(supplierStatement.invoiceUsd)} />
            <Card icon="$" title={t("Paid")} value={money(supplierStatement.paidUsd)} />
            <Card icon="$" title={t("Remaining")} value={money(supplierStatement.remainingUsd)} />
          </section>
          <ReportTable
            columns={[
              { key: "date", label: "Date", render: (row) => row.invoice.invoiceDate || getShipmentReportDate(row.shipment) || "Not set" },
              { key: "supplier", label: "Supplier" },
              { key: "shipment", label: "Shipment", render: (row) => row.shipment.id },
              { key: "category", label: "Category", render: (row) => row.invoice.category || "Purchase" },
              { key: "invoiceUsd", label: "Invoice", render: (row) => money(row.invoiceUsd) },
              { key: "paidUsd", label: "Paid", render: (row) => money(row.paidUsd) },
              { key: "remainingUsd", label: "Remaining", render: (row) => <b>{money(row.remainingUsd)}</b> },
              { key: "status", label: "Status", render: (row) => <span className="badge">{t(row.status)}</span> },
            ]}
            rows={supplierStatement.rows}
            emptyText="No supplier statement movement found."
            onRowClick={(row) => openShipmentDetails(row.shipment)}
          />
        </ReportSection>
      )}

      {reportView === "unpaid" && canSeeFinance && (
        <ReportSection title={t("Unpaid Invoices")}>
          <section className="stats compactStats">
            <Card icon="#" title={t("Open Invoices")} value={filteredUnpaidRows.length} />
            <Card icon="$" title={t("Receivable")} value={money(filteredUnpaidRows.filter((row) => row.invoice.invoiceType === "Sale").reduce((sum, row) => sum + row.invoice.remainingUsd, 0))} />
            <Card icon="$" title={t("Payable")} value={money(filteredUnpaidRows.filter((row) => row.invoice.invoiceType === "Purchase").reduce((sum, row) => sum + row.invoice.remainingUsd, 0))} />
            <Card icon="$" title={t("Net Exposure")} value={money(filteredUnpaidRows.reduce((sum, row) => sum + (row.invoice.invoiceType === "Sale" ? row.invoice.remainingUsd : -row.invoice.remainingUsd), 0))} />
          </section>
          <div className="reportsFilters unpaidFilters">
            <FormField label={t("Type")}>
              <select value={unpaidFilters.type} onChange={(event) => setUnpaidFilters((previous) => ({ ...previous, type: event.target.value, party: "all" }))}>
                <option value="all">{t("All Types")}</option>
                <option value="Customer">{t("Customer Receivable")}</option>
                <option value="Supplier">{t("Supplier Payable")}</option>
              </select>
            </FormField>
            <FormField label={t("Category")}>
              <select value={unpaidFilters.category} onChange={(event) => setUnpaidFilters((previous) => ({ ...previous, category: event.target.value }))}>
                <option value="all">{t("All Categories")}</option>
                {unpaidFilterOptions.categories.map((category) => <option key={category} value={category}>{t(category)}</option>)}
              </select>
            </FormField>
            <FormField label={t("Name")}>
              <select value={unpaidFilters.party} onChange={(event) => setUnpaidFilters((previous) => ({ ...previous, party: event.target.value }))}>
                <option value="all">{t("All Names")}</option>
                {unpaidFilterOptions.parties
                  .filter((party) => unpaidFilters.type === "all" || unpaidRows.some((row) => row.party === party && row.flow === unpaidFilters.type))
                  .map((party) => <option key={party} value={party}>{party}</option>)}
              </select>
            </FormField>
            <button className="ghostBtn" type="button" onClick={() => setUnpaidFilters({ type: "all", category: "all", party: "all" })}>{t("Clear")}</button>
          </div>
          <ReportTable
            columns={[
              { key: "date", label: "Invoice Date" },
              { key: "flow", label: "Type" },
              { key: "party", label: "Party" },
              { key: "shipment", label: "Shipment", render: (row) => row.shipment.id },
              { key: "invoiceNo", label: "Invoice No", render: (row) => row.invoice.invoiceNo || "Not set" },
              { key: "category", label: "Category", render: (row) => row.invoice.category || "-" },
              { key: "total", label: "Invoice", render: (row) => money(row.invoice.totalUsd) },
              { key: "paid", label: "Paid", render: (row) => money(row.invoice.paidUsd) },
              { key: "remaining", label: "Remaining", render: (row) => <b>{money(row.invoice.remainingUsd)}</b> },
            ]}
            rows={filteredUnpaidRows}
            emptyText="No unpaid invoices in this date range."
            onRowClick={(row) => openShipmentDetails(row.shipment)}
          />
        </ReportSection>
      )}

      {reportView === "payments" && canSeeFinance && (
        <ReportSection title={t("Payments")}>
          <section className="stats compactStats">
            <Card icon="$" title={t("Collected")} value={money(paymentSummary.in)} />
            <Card icon="$" title={t("Paid Out")} value={money(paymentSummary.out)} />
            <Card icon="$" title={t("Cash Net")} value={money(paymentSummary.in - paymentSummary.out)} />
            <Card icon="#" title={t("Payments")} value={paymentRows.length} />
          </section>
          <ReportTable
            columns={[
              { key: "date", label: "Date" },
              { key: "flow", label: "Flow", render: (row) => <span className={row.flow === "In" ? "badge" : "paymentBadge"}>{row.flow}</span> },
              { key: "party", label: "Party" },
              { key: "shipment", label: "Shipment", render: (row) => row.shipment.id },
              { key: "type", label: "Type", render: (row) => row.payment.purchaseType || "Payment" },
              { key: "amount", label: "Amount", render: (row) => money(Number(row.payment.amount || 0), row.payment.currency || "USD") },
              { key: "usd", label: "USD", render: (row) => <b>{money(row.amountUsd)}</b> },
              { key: "note", label: "Note", render: (row) => row.payment.note || "-" },
            ]}
            rows={paymentRows}
            emptyText="No payments in this date range."
            onRowClick={(row) => openShipmentDetails(row.shipment)}
          />
        </ReportSection>
      )}

      {reportView === "profit" && canSeeFinance && (
        <ReportSection
          title={t("Shipment Profit")}
          actions={<><button className="saveBtn" onClick={exportDetailedReportExcel}>{t("Excel")}</button><button className="ghostBtn" onClick={exportDetailedReportPdf}>{t("PDF")}</button></>}
        >
          <section className="stats compactStats">
            <Card icon="#" title={t("Shipments")} value={reportData.summary.shipments} />
            <Card icon="$" title={t("Sales")} value={money(reportData.summary.revenue)} />
            <Card icon="$" title={t("Costs")} value={money(reportData.summary.costs)} />
            <Card icon="$" title={t("Net Profit")} value={money(reportData.summary.netProfit)} />
          </section>
          <ReportTable
            columns={profitColumns}
            rows={reportData.shipments.map((shipment) => ({ id: shipment.id, shipment }))}
            emptyText="No shipments in this date range."
            onRowClick={(row) => openShipmentDetails(row.shipment)}
          />
        </ReportSection>
      )}

      {reportView === "shipments" && (
        <ReportSection title={t("Shipment Details")}>
          <ReportTable
            columns={shipmentColumns}
            rows={reportData.shipments.map((shipment) => ({ id: shipment.id, shipment }))}
            emptyText="No shipments in this date range."
            onRowClick={(row) => openShipmentDetails(row.shipment)}
          />
        </ReportSection>
      )}

      {canSeeFinance && reportView === "customer" && (
        <div className="reportInsights">
          {(partnerStats?.customers || []).slice(0, 5).map((row) => <span key={row.name}>{row.name}: {money(row.revenue)}</span>)}
        </div>
      )}

      {canSeeFinance && reportView === "supplier" && agingReport && (
        <div className="reportInsights">
          <span>{t("Receivables aging:")} {money(agingReport.receivables.total)}</span>
          <span>{t("Payables aging:")} {money(agingReport.payables.total)}</span>
        </div>
      )}

    </section>
  );
}
