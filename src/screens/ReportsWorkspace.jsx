import { t } from "../i18n/index.js";
import { useMemo, useState } from "react";
import { useSmallScreen } from "../utils/responsive";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { FormField } from "../components/freightComponents";
import { ReportsScreen } from "./ReportsScreen";
import { safeFileName } from "../utils/freight";
import { buildAccountReport, buildReportEvents } from "../utils/reporting";

const money = (value) => new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
const safeCell = (value) => typeof value === "string" && /^[=+@-]/.test(value) ? "'" + value : value;

export function ReportsWorkspace(props) {
  const smallScreen = useSmallScreen();
  const { shipments, customers, suppliers, activeFxRate, canSeeFinance, reportFromDate: from, reportToDate: to, setReportFromDate, setReportToDate, openShipmentDetails } = props;
  const [section, setSection] = useState("accounts");
  const [side, setSide] = useState("Customer");
  const [party, setParty] = useState("");
  const [query, setQuery] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const events = useMemo(() => canSeeFinance ? buildReportEvents(shipments, activeFxRate, customers, suppliers) : [], [shipments, activeFxRate, customers, suppliers, canSeeFinance]);
  const report = useMemo(() => buildAccountReport(events, { side, party, from, to, query, openOnly }), [events, side, party, from, to, query, openOnly]);
  const options = [...new Map(events.filter((event) => event.side === side).map((event) => [event.partyKey, event.party])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const name = options.find(([key]) => key === party)?.[1] || "";
  const invalid = Boolean(from && to && from > to);
  const columns = party
    ? [["date", "Date"], ["reference", "Reference"], ["kind", "Movement"], ["file", "Shipment"], ["booking", "Booking No."], ["category", "Category"], ["charge", "Invoice USD", true], ["paid", side === "Customer" ? "Collected USD" : "Paid USD", true], ["balance", "Balance USD", true]]
    : [["party", side], ["opening", "Opening USD", true], ["charges", "Invoices USD", true], ["paid", side === "Customer" ? "Collected USD" : "Paid USD", true], ["closing", "Closing USD", true], ["balanceType", "Balance Type"], ["files", "Files"]];
  const rows = invalid ? [] : party ? (report.rows.length ? [
    { id: "opening", date: from || "", reference: "Opening Balance", charge: 0, paid: 0, balance: report.totals.opening },
    ...report.movements.map((event) => ({ ...event, file: event.shipment.id, booking: event.shipment.bookingNo || "-" })),
  ] : []) : report.rows.map((row) => ({ ...row, balanceType: Math.abs(row.closing) < 0.005 ? "Settled" : row.closing < 0 ? side === "Customer" ? "Customer Credit" : "Supplier Advance" : side === "Customer" ? "Receivable" : "Payable" }));
  const metrics = [["Opening USD", report.totals.opening], ["Invoices USD", report.totals.charges], [side === "Customer" ? "Collected USD" : "Paid USD", report.totals.paid], ["Closing Balance USD", report.totals.closing]];
  const title = (side === "Customer" ? "Customer" : "Supplier") + (party ? " Statement / " + name : " Account Balances");
  const displayTitle = party ? t(side === "Customer" ? "Customer Statement" : "Supplier Statement") + " / " + name : t(side === "Customer" ? "Customer Account Balances" : "Supplier Account Balances");
  function exportReport(format) {
    const body = rows.map((row) => columns.map(([key, , numeric]) => numeric ? Number((row[key] || 0).toFixed(2)) : safeCell(row[key] ?? "")));
    const summary = [["Report", title], ["From", from || "All Dates"], ["To", to || "All Dates"], ...metrics.map(([label, value]) => [label, Number(value.toFixed(2))])];
    if (format === "xlsx") {
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(summary), "Summary");
      const balanceIndex = columns.findIndex(([key]) => key === (party ? "balance" : "closing"));
      const closingRow = columns.map(() => "");
      closingRow[0] = "Closing Balance USD";
      closingRow[balanceIndex] = Number(report.totals.closing.toFixed(2));
      const sheet = XLSX.utils.aoa_to_sheet([columns.map(([, label]) => label), ...body, [], closingRow]);
      const footerIndex = body.length + 2;
      sheet["!merges"] = [{ s: { r: footerIndex, c: 0 }, e: { r: footerIndex, c: balanceIndex - 1 } }];
      for (let row = 1; row <= footerIndex; row++) {
        columns.forEach(([, , numeric], col) => {
          const cell = sheet[XLSX.utils.encode_cell({ r: row, c: col })];
          if (numeric && cell?.t === "n") cell.z = "#,##0.00;[Red](#,##0.00)";
        });
      }
      sheet["!cols"] = columns.map(([, , numeric]) => ({ wch: numeric ? 18 : 26 }));
      XLSX.utils.book_append_sheet(book, sheet, "Statement");
      XLSX.writeFile(book, safeFileName(title) + ".xlsx");
    } else {
      const doc = new jsPDF({ orientation: "landscape" });
      doc.setFontSize(14); doc.text(doc.splitTextToSize(title, 260), 14, 16);
      autoTable(doc, { startY: 35, body: summary.slice(1), styles: { fontSize: 9 } });
      autoTable(doc, { startY: doc.lastAutoTable.finalY + 8, head: [columns.map(([, label]) => label)], body, styles: { fontSize: 8 } });
      doc.save(safeFileName(title) + ".pdf");
    }
  }
  if (!canSeeFinance) return <ReportsScreen {...props} />;
  return <section className="reportsWorkbench">
    <nav className="reportViewNav" aria-label={t("Reports")}>
      <button type="button" className={section === "accounts" ? "active" : ""} onClick={() => setSection("accounts")}>{t("Accounts & Balances")}</button>
      {!props.previewOnly && <button type="button" className={section === "other" ? "active" : ""} onClick={() => setSection("other")}>{t("Invoices, Cash & Profit")}</button>}
    </nav>
    {section === "other" ? <ReportsScreen {...props} hideStatements /> : <section className="panel reportsWorkspace">
      <div className="panelHead"><h2>{t("Accounts & Balances")}</h2><div className="actions"><button type="button" className="ghostBtn" disabled={!rows.length || invalid} onClick={() => exportReport("xlsx")}>{t("Export Excel")}</button><button type="button" className="ghostBtn" disabled={!rows.length || invalid} onClick={() => exportReport("pdf")}>{t("Export PDF")}</button></div></div>
      <details className="mobileFilterDisclosure" open={!smallScreen || undefined}><summary>{t("Filters /")} {from || t("All Dates")}{to ? " - " + to : ""}</summary><div className="reportControlBar">
        <FormField label={t("Account Type")}><select value={side} onChange={(event) => { setSide(event.target.value); setParty(""); setQuery(""); }}><option value="Customer">{t("Customers / Receivables")}</option><option value="Supplier">{t("Suppliers / Payables")}</option></select></FormField>
        <FormField label={t("Account")}><select value={party} onChange={(event) => { setParty(event.target.value); setQuery(""); }}><option value="">{t("All Accounts")}</option>{options.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></FormField>
        <FormField label={t("Account Search")}><input value={query} onChange={(event) => setQuery(event.target.value)} /></FormField>
        <FormField label={t("From")}><input type="date" value={from} onChange={(event) => setReportFromDate(event.target.value)} /></FormField>
        <FormField label={t("To")}><input type="date" value={to} onChange={(event) => setReportToDate(event.target.value)} /></FormField>
        <button type="button" className="ghostBtn" onClick={() => { setReportFromDate(""); setReportToDate(""); setQuery(""); setParty(""); setOpenOnly(false); }}>{t("Clear Filters")}</button>
        <label className="reportCheck"><input type="checkbox" checked={openOnly} onChange={(event) => setOpenOnly(event.target.checked)} /> {t("Non-zero Balances")}</label>
      </div></details>
      {invalid && <p role="alert">{t("From date must be before or equal to To date.")}</p>}
      <div className="reportSectionHead"><h3>{displayTitle}</h3><span>{rows.length} {t("entries / USD")}</span></div>
      {!invalid && <div className="reportBalanceStrip">{metrics.map(([label, value]) => <div key={label}><small>{t(label)}</small><strong>{money(value)}</strong></div>)}</div>}
      {report.undated > 0 && <p className="reportDateWarning">{report.undated} {t("undated movements")}{from || to ? t(" excluded from dated balances") : ""}.</p>}
      {party && <button type="button" className="linkBtn" onClick={() => { setParty(""); setQuery(""); }}>{t("Back to Account Balances")}</button>}
      <div className="tableWrap reportTableWrap"><table className="mobileRecordTable"><thead><tr>{columns.map(([key, label, numeric]) => <th className={numeric ? "reportNumber" : ""} key={key}>{t(label)}</th>)}</tr></thead><tbody>
        {rows.map((row) => <tr key={row.id}>{columns.map(([key, label, numeric], index) => <td data-label={t(label)} key={key} className={numeric ? "reportNumber" : ""}>
          {index === 0 && !party ? <button type="button" className="linkBtn" onClick={() => { setParty(row.id); setQuery(""); }}>{row.party}</button>
            : key === "file" && row.shipment ? <button type="button" className="linkBtn" onClick={() => openShipmentDetails(row.shipment)}>{row.file}</button>
            : numeric ? money(row[key]) : ["kind", "category", "balanceType"].includes(key) || row.id === "opening" && key === "reference" ? t(row[key]) || "-" : row[key] || "-"}
          {key === "reference" && row.calculated && <small>{t("Calculated")}</small>}
        </td>)}</tr>)}
        {!rows.length && <tr><td colSpan={columns.length}>{t("No matching movements or balances.")}</td></tr>}
      </tbody></table></div>
    </section>}
  </section>;
}
