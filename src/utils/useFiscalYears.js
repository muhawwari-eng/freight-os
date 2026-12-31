import { useEffect, useState } from "react";
import { currentOperationalDate, fiscalClosePreview, fiscalRange, fiscalYearForDate, fiscalYearsAvailable, validMonth } from "./fiscalYears";

export function useFiscalYears({ shipments, rate, ownerId, canManage, backend }) {
  const [state, setState] = useState({ startMonth: 1, periods: [] });
  const [selection, setSelection] = useState(null);
  const [ready, setReady] = useState(!backend);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!backend || !ownerId) return;
    let active = true;
    backend.load().then((data) => { if (active) { setState(data); setReady(true); setError(""); } }).catch(() => { if (active) { setReady(false); setError("Financial-year locking needs database setup."); } });
    return () => { active = false; };
  }, [backend, ownerId]);
  const startMonth = validMonth(state.startMonth);
  const year = selection ?? fiscalYearForDate(currentOperationalDate(), startMonth);
  const periods = state.periods || [];
  const range = fiscalRange(year, startMonth);
  const available = fiscalYearsAvailable(shipments, startMonth, new Date(), periods);
  async function changeMonth(value) {
    if (!canManage) throw new Error("Only admin can manage financial years.");
    if (periods.length) throw new Error("The fiscal calendar cannot change after a year has been closed.");
    const month = validMonth(value);
    const next = backend ? await backend.setMonth(month) : { ...state, startMonth: month };
    setState(next); setSelection(null);
  }
  async function changeYearStatus(targetYear, reason, close) {
    if (!canManage || !ready) throw new Error("Only admin can manage financial years.");
    if (!reason.trim()) throw new Error("A reason is required.");
    const preview = fiscalClosePreview(shipments, rate, targetYear, startMonth, periods);
    if (close && preview.to > currentOperationalDate()) throw new Error("A future financial year cannot be closed.");
    if (close && (preview.undated || preview.missingDates)) throw new Error("Date all invoices and payments before closing the year.");
    if (close && preview.inferredPayments) throw new Error("Record legacy payments explicitly before closing the year.");
    setBusy(true);
    try {
      let next;
      if (backend) next = await backend.changeStatus(targetYear, reason, close, rate);
      else {
        const old = periods.find((period) => period.year === Number(targetYear));
        if (Boolean(old?.closed) === close) throw new Error("The financial-year status has changed. Refresh and review again.");
        const at = new Date().toISOString();
        const snapshot = close ? { createdAt: at, shipments: structuredClone(shipments), rate, summary: preview } : old?.snapshot;
        const period = { ...old, ...fiscalRange(targetYear, startMonth), year: Number(targetYear), closed: close, at, reason,
          snapshot, snapshots: close ? [...(old?.snapshots || []), snapshot] : old?.snapshots || [],
          history: [...(old?.history || []), { action: close ? "Closed" : "Reopened", at, reason, by: ownerId || "Local Preview", snapshotIndex: close ? (old?.snapshots || []).length : null }] };
        next = { ...state, periods: [...periods.filter((item) => item.year !== period.year), period] };
      }
      setState(next); return next;
    } finally { setBusy(false); }
  }
  return { ...state, year, startMonth, periods, range, available, ready, error, busy, canManage, setYear: (value) => setSelection(value === "all" ? "all" : Number(value)), changeMonth, changeYearStatus,
    closed: Boolean(periods.find((period) => period.year === Number(year))?.closed) };
}
