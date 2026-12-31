import { CalendarRange, LockKeyhole, Settings2 } from "lucide-react";
import { t } from "../i18n";

export function FiscalYearBar({ fiscal, onSettings }) {
  return <div className="fiscalYearBar">
    <label><CalendarRange size={16} /><span>{t("Financial Year")}</span><select aria-label={t("Financial Year")} value={fiscal.year} onChange={(event) => fiscal.setYear(event.target.value)}>
      {fiscal.available.map((year) => <option key={year} value={year}>{fiscal.startMonth === 1 ? year : `${year} / ${year + 1}`}</option>)}
      <option value="all">{t("All Years")}</option>
    </select></label>
    {fiscal.year !== "all" && <span className="fiscalDates">{fiscal.range.from} / {fiscal.range.to}</span>}
    {fiscal.closed && <span className="fiscalClosedBadge"><LockKeyhole size={14} />{t("Year Closed")}</span>}
    {fiscal.canManage && onSettings && <button type="button" className="ghostBtn" aria-label={t("Financial Years & Archive")} title={t("Financial Years & Archive")} onClick={onSettings}><Settings2 size={17} /></button>}
    {!fiscal.ready && fiscal.canManage && <span className="fiscalSetupWarning">{t(fiscal.error || "Financial-year locking needs database setup.")}</span>}
  </div>;
}
