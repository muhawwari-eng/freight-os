import { buildAccountReport, buildReportEvents, inReportPeriod } from "./reporting.js";
import { isShipmentCancelled } from "./shipmentStatus.js";
import { getEffectivePayments } from "./freight.js";

export const currentOperationalDate = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
export const validMonth = (value) => Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 12 ? Number(value) : 1;
export function fiscalYearForDate(date, startMonth = 1) {
  const match = String(date || "").match(/^(\d{4})-(\d{2})-\d{2}/);
  if (!match) return null;
  const year = Number(match[1]); const month = Number(match[2]);
  return month >= validMonth(startMonth) ? year : year - 1;
}
export function fiscalRange(year, startMonth = 1) {
  if (year === "all" || !Number.isInteger(Number(year))) return { from: "", to: "" };
  const value = Number(year); const month = validMonth(startMonth);
  return { from: `${value}-${String(month).padStart(2, "0")}-01`, to: new Date(Date.UTC(value + 1, month - 1, 0)).toISOString().slice(0, 10) };
}
export function fiscalYearsAvailable(shipments, startMonth = 1, now = new Date(), periods = []) {
  const years = new Set([fiscalYearForDate(currentOperationalDate(now), startMonth), ...periods.map((period) => Number(period.year))]);
  shipments.forEach((shipment) => {
    [shipment.entryDate || shipment.createdAt, ...(shipment.financialInvoices || []).map((invoice) => invoice.invoiceDate), ...(shipment.payments || []).map((payment) => payment.paidDate), ...(shipment.cancellationHistory || []).map((event) => event.date || event.at)]
      .forEach((date) => { const year = fiscalYearForDate(date, startMonth); if (year) years.add(year); });
  });
  return [...years].filter(Number.isInteger).sort((a, b) => b - a);
}
export function isOperationallyOpen(shipment) {
  return !isShipmentCancelled(shipment) && shipment.status !== "Completed" && !shipment.operationClosed;
}
export function shipmentFiscalGroup(shipment, year, startMonth = 1) {
  if (year === "all") return "current";
  const fileYear = fiscalYearForDate(shipment.entryDate || shipment.createdAt, startMonth);
  if (fileYear === Number(year)) return "current";
  if (fileYear !== null && fileYear < Number(year)) return isOperationallyOpen(shipment) ? "carried" : "archive";
  return "other";
}
export function shipmentsInFiscalYear(shipments, year, startMonth = 1) {
  return shipments.filter((shipment) => shipmentFiscalGroup(shipment, year, startMonth) === "current");
}
export function fiscalShipmentView(shipments, year, startMonth = 1, view = "workspace") {
  return shipments.filter((shipment) => {
    const group = shipmentFiscalGroup(shipment, year, startMonth);
    if (year === "all") return view !== "archive" || !isOperationallyOpen(shipment);
    return view === "archive" ? group === "archive" : view === "carried" ? group === "carried" : group === "current" || group === "carried";
  });
}
export function financialFilesForYear(shipments, rate, year, startMonth = 1, view = "workspace") {
  if (view !== "workspace" || year === "all") return fiscalShipmentView(shipments, year, startMonth, view);
  return shipments.filter((shipment) => {
    const group = shipmentFiscalGroup(shipment, year, startMonth);
    if (["current", "carried"].includes(group)) return true;
    if (group !== "archive") return false;
    const events = buildReportEvents([shipment], rate);
    return ["Customer", "Supplier"].some((side) => buildAccountReport(events, { side }).rows.some((row) => Math.abs(row.closing) > 0.005));
  });
}
export function fiscalFinancialShipments(shipments, periods, activeRate) {
  const rateFor = (date) => periods.find((period) => period.closed && date && date >= period.from && date <= period.to)?.snapshot?.rate || activeRate;
  return shipments.map((shipment) => {
    if (shipment.fx) return shipment;
    const fileRate = rateFor(String(shipment.entryDate || shipment.createdAt || "").slice(0, 10));
    return { ...shipment, fx: fileRate,
      financialInvoices: (shipment.financialInvoices || []).map((invoice) => ({ ...invoice, fxRate: invoice.fxRate || rateFor(String(invoice.invoiceDate || shipment.entryDate || "").slice(0, 10)) })),
      payments: (shipment.payments || []).map((payment) => ({ ...payment, fxRate: payment.fxRate || rateFor(String(payment.paidDate || "").slice(0, 10)) })) };
  });
}
export function periodFinancials(shipments, rate, from = "", to = "") {
  const events = buildReportEvents(shipments, rate);
  const period = events.filter((event) => inReportPeriod(event.date, from, to));
  const summary = { revenue: 0, costs: 0, netProfit: 0, cashIn: 0, cashOut: 0, expenses: 0, grossProfit: 0 };
  period.forEach((event) => {
    if (event.side === "Customer") { summary.revenue += event.charge; summary.cashIn += event.paid; }
    else { summary.costs += event.charge; summary.cashOut += event.paid; if (event.category === "Expense") summary.expenses += event.charge; }
  });
  summary.netProfit = summary.revenue - summary.costs;
  summary.openingCash = from ? events.filter((event) => event.date && event.date < from).reduce((sum, event) => sum + (event.side === "Customer" ? event.paid : -event.paid), 0) : 0;
  summary.closingCash = summary.openingCash + summary.cashIn - summary.cashOut;
  summary.grossProfit = summary.revenue - period.filter((event) => event.side === "Supplier" && ["Ocean Freight", "Air Freight", "Land Freight", "Local Transport"].includes(event.category)).reduce((sum, event) => sum + event.charge, 0);
  return { ...summary, events: period, undated: events.filter((event) => !event.date).length };
}
export function fiscalClosePreview(shipments, rate, year, startMonth = 1, periods = []) {
  const effective = fiscalFinancialShipments(shipments, periods, rate);
  const range = fiscalRange(year, startMonth); const events = buildReportEvents(effective, rate);
  const customer = buildAccountReport(events, { side: "Customer", ...range });
  const supplier = buildAccountReport(events, { side: "Supplier", ...range });
  const undated = events.filter((event) => !event.date).length;
  const missingDates = shipments.reduce((count, shipment) => count + (shipment.financialInvoices || []).filter((invoice) => !invoice.invoiceDate).length + (shipment.payments || []).filter((payment) => !payment.paidDate).length, 0);
  const inferredPayments = shipments.filter((shipment) => getEffectivePayments(shipment).some((payment) => payment.autoGenerated)).length;
  return { ...range, year: Number(year), financials: periodFinancials(effective, rate, range.from, range.to), customers: customer.rows, suppliers: supplier.rows, undated, missingDates, inferredPayments,
    openFiles: shipments.filter((shipment) => isOperationallyOpen(shipment) && String(shipment.entryDate || "") <= range.to).length };
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  return value;
}
// Match database protection of original financial records, not their derived paid status.
export function closedFinancialProjection(shipment, period) {
  if (!shipment) return {};
  const dated = (rows, field, fallback = "") => (rows || []).filter((row) => inReportPeriod(String(row[field] || fallback).slice(0, 10), period.from, period.to)).map(stable).sort((a, b) => String(a.id || JSON.stringify(a)).localeCompare(String(b.id || JSON.stringify(b))));
  const entry = String(shipment.entryDate || shipment.createdAt || "").slice(0, 10);
  const invoices = dated(shipment.financialInvoices, "invoiceDate", entry);
  const payments = dated(shipment.payments, "paidDate");
  const history = (shipment.cancellationHistory || []).filter((event) => inReportPeriod(String(event.date || event.at || "").slice(0, 10), period.from, period.to)).map(stable);
  const legacy = inReportPeriod(entry, period.from, period.to) && (Number(shipment.buyUsd) || Number(shipment.sellUsd) || Number(shipment.localTry) || shipment.transports?.length || shipment.expenses?.length);
  if (!invoices.length && !payments.length && !history.length && !legacy) return {};
  const dependencies = Object.fromEntries(["customer", "line", "fx", "cargoType", "qty", "cbm", "actualWeightKg", "volumetricWeightKg", "entryDate", "createdAt", "buyUsd", "sellUsd", "paymentStatus", "localTry", "transports", "expenses"].map((key) => [key, shipment[key] ?? null]));
  return stable({ dependencies, invoices, payments, history, legacyCancellation: !shipment.cancellationHistory?.length && isShipmentCancelled(shipment) ? shipment.cancellation || { status: "Cancelled" } : null });
}
export function assertFiscalMutation(previous, next, periods = []) {
  const nextById = new Map(next.map((shipment) => [shipment.id, shipment]));
  const previousById = new Map(previous.map((shipment) => [shipment.id, shipment]));
  for (const period of periods.filter((item) => item.closed)) {
    for (const id of new Set([...previousById.keys(), ...nextById.keys()])) {
      if (JSON.stringify(closedFinancialProjection(previousById.get(id), period)) !== JSON.stringify(closedFinancialProjection(nextById.get(id), period))) throw new Error("This movement belongs to a closed financial year. Reopen the year first.");
    }
  }
}
