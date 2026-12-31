import { useState } from "react";
import { Archive, Download, LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { t, formatDateTime } from "../i18n";
import { fiscalClosePreview } from "../utils/fiscalYears";

const money = (value) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value || 0);
function downloadSnapshot(period) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ app: "FSC Logistics", financialYear: period.year, ...period.snapshot }, null, 2)], { type: "application/json" }));
  const link = document.createElement("a"); link.href = url; link.download = `fsc-financial-year-${period.year}.json`; link.click(); URL.revokeObjectURL(url);
}
export function FiscalYearSettings({ fiscal, shipments, rate }) {
  const [yearChoice, setYear] = useState(String(fiscal.available[0]));
  const [review, setReview] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  if (!fiscal.canManage) return null;
  const year = fiscal.available.includes(Number(yearChoice)) ? yearChoice : String(fiscal.available[0]);
  const period = fiscal.periods.find((item) => item.year === Number(year));
  const preview = fiscalClosePreview(shipments, rate, year, fiscal.startMonth, fiscal.periods);
  const execute = async (event) => { event.preventDefault(); setError(""); try { await fiscal.changeYearStatus(year, reason, !period?.closed); setReview(false); setReason(""); } catch (failure) { setError(failure.message); } };
  return <section className="fiscalYearSettings">
    <div className="panelHead"><h3><Archive size={18} />{t("Financial Years & Archive")}</h3></div>
    <div className="fiscalSettingsControls">
      <label>{t("Year Starts In")}<select aria-label={t("Year Starts In")} disabled={!fiscal.ready || fiscal.periods.length > 0 || fiscal.busy} value={fiscal.startMonth} onChange={async (event) => { try { await fiscal.changeMonth(event.target.value); setError(""); } catch (failure) { setError(failure.message); } }}>
        {Array.from({ length: 12 }, (_, index) => <option key={index} value={index + 1}>{String(index + 1).padStart(2, "0")}</option>)}
      </select></label>
      <label>{t("Financial Year")}<select aria-label={t("Year To Review")} value={year} onChange={(event) => { setYear(event.target.value); setReview(false); setError(""); }}>{fiscal.available.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      <button type="button" className="ghostBtn" onClick={() => { setReview(true); setReason(""); setError(""); }}>{period?.closed ? <LockKeyholeOpen size={16} /> : <LockKeyhole size={16} />}{period?.closed ? t("Review Reopening") : t("Review Year Closing")}</button>
      {period?.snapshot && <button type="button" className="ghostBtn" onClick={() => downloadSnapshot(period)}><Download size={16} />{t("Download Closing Snapshot")}</button>}
    </div>
    {error && <p className="welcomeError" role="alert">{t(error)}</p>}
    {review && <form onSubmit={execute} className="fiscalCloseReview">
      <h4>{year} / {preview.from} / {preview.to}</h4>
      <div className="reportBalanceStrip">{[["Sales USD", preview.financials.revenue], ["Purchases USD", preview.financials.costs], ["Net Profit", preview.financials.netProfit], ["Open Files", preview.openFiles]].map(([label, value]) => <div key={label}><small>{t(label)}</small><strong>{label === "Open Files" ? value : money(value)}</strong></div>)}</div>
      <div className="tableWrap"><table><thead><tr><th>{t("Account Type")}</th><th>{t("Party")}</th><th>{t("Closing Balance USD")}</th></tr></thead><tbody>{[...preview.customers.map((row) => ({ ...row, side: "Customer" })), ...preview.suppliers.map((row) => ({ ...row, side: "Supplier" }))].map((row) => <tr key={row.side + row.id}><td>{t(row.side)}</td><td>{row.party}</td><td>{money(row.closing)}</td></tr>)}</tbody></table></div>
      {(preview.undated > 0 || preview.missingDates > 0) && <p role="alert" className="welcomeError">{t("Date all invoices and payments before closing the year.")} ({Math.max(preview.undated, preview.missingDates)})</p>}
      {preview.inferredPayments > 0 && <p role="alert" className="welcomeError">{t("Record legacy payments explicitly before closing the year.")} ({preview.inferredPayments})</p>}
      <label>{t("Reason")}<textarea required value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      <div className="actions"><button className={period?.closed ? "ghostBtn" : "saveBtn"} disabled={!fiscal.ready || fiscal.busy || !period?.closed && (preview.undated > 0 || preview.missingDates > 0 || preview.inferredPayments > 0)}>{period?.closed ? t("Reopen Financial Year") : t("Close Financial Year & Save Snapshot")}</button><button type="button" className="ghostBtn" onClick={() => setReview(false)}>{t("Cancel")}</button></div>
    </form>}
    {fiscal.periods.length > 0 && <details><summary>{t("Financial-Year History")}</summary>{fiscal.periods.flatMap((item) => (item.history || []).map((event, index) => <p key={item.year + "-" + index}><b>{item.year} / {t(event.action)}</b> / {formatDateTime(event.at)} / {event.by}<small>{event.reason}</small>{event.snapshotIndex !== null && item.snapshots?.[event.snapshotIndex] && <button type="button" className="ghostBtn" title={t("Download Closing Snapshot")} aria-label={t("Download Closing Snapshot") + " / " + event.at} onClick={() => downloadSnapshot({ year: item.year, snapshot: item.snapshots[event.snapshotIndex] })}><Download size={15} /></button>}</p>))}</details>}
  </section>;
}
