import test from "node:test";
import assert from "node:assert/strict";
import { assertFiscalMutation, fiscalClosePreview, fiscalFinancialShipments, fiscalRange, fiscalShipmentView, fiscalYearForDate, financialFilesForYear, periodFinancials } from "../src/utils/fiscalYears.js";
import { getNextFinancialInvoiceNumber, getNextShipmentId, getShipmentFinancialLedger } from "../src/utils/freight.js";
import { buildAccountReport, buildReportEvents } from "../src/utils/reporting.js";

const file = () => ({ id: "SHP-2025-015", status: "Booked", entryDate: "2025-12-10", customer: "Client", fx: 40,
  financialInvoices: [{ id: "sale", invoiceNo: "SI-1", invoiceType: "Sale", party: "Client", category: "Freight Sale", amount: 1000, currency: "USD", invoiceDate: "2025-12-15" }],
  payments: [{ id: "first", invoiceId: "sale", company: "Client", purchaseType: "Customer Receipt", amount: 600, currency: "USD", paidDate: "2025-12-20" },
    { id: "second", invoiceId: "sale", company: "Client", purchaseType: "Customer Receipt", amount: 400, currency: "USD", paidDate: "2026-01-05" }] });

test("cross-year receipts consume opening balances without repeating old revenue or duplicating records", () => {
  const source = file(); const copy = structuredClone(source);
  const current = periodFinancials([source], 40, "2026-01-01", "2026-12-31");
  assert.equal(current.revenue, 0); assert.equal(current.netProfit, 0); assert.equal(current.cashIn, 400);
  assert.equal(current.openingCash, 600); assert.equal(current.closingCash, 1000);
  const account = buildAccountReport(buildReportEvents([source], 40), { side: "Customer", from: "2026-01-01", to: "2026-12-31" });
  assert.equal(account.totals.opening, 400); assert.equal(account.totals.closing, 0);
  assert.deepEqual(source, copy);
});
test("calendar years, non-January fiscal calendars, leap years and annual numbering stay independent", () => {
  assert.deepEqual(fiscalRange(2025, 4), { from: "2025-04-01", to: "2026-03-31" });
  assert.deepEqual(fiscalRange(2023, 3), { from: "2023-03-01", to: "2024-02-29" });
  assert.equal(fiscalYearForDate("2026-03-31", 4), 2025); assert.equal(fiscalYearForDate("2026-04-01", 4), 2026);
  assert.equal(getNextShipmentId([{ id: "SHP-2025-999" }], "2026-01-01"), "SHP-2026-001");
  assert.equal(getNextShipmentId([{ id: "SHP-2026-004", status: "Cancelled" }, { id: "SHP-2025-999" }], "2026-01-01"), "SHP-2026-005");
});

test("corrected shipment numbers retain invoice identities, allocations and old reserved numbers", () => {
  const original = { id: "SHP-2026-072", entryDate: "2027-01-01", customer: "Client", line: "Carrier", qty: 1,
    buyUsd: 300, sellUsd: 500, fx: 40, financialInvoices: [],
    payments: [{ id: "paid", invoiceId: "AUTO-SALE-SHP-2026-072", purchaseType: "Customer Receipt", company: "Client", amount: 125, currency: "USD", paidDate: "2027-01-02" }] };
  const corrected = { ...original, id: "SHP-2027-001", financialIdentity: original.id, previousShipmentIds: [original.id] };
  assert.deepEqual(getShipmentFinancialLedger(corrected, 40), getShipmentFinancialLedger(original, 40));
  assert.equal(getNextShipmentId([corrected], "2026-12-31"), "SHP-2026-073");
  assert.equal(getNextShipmentId([corrected], "2027-01-02"), "SHP-2027-002");
  assert.equal(getNextFinancialInvoiceNumber(corrected, "Sale"), "SHP-2027-001-SI-001");
  assert.equal(fiscalYearForDate(corrected.entryDate), 2027);
});
test("operational carry-over and financial carry-over do not hide settled archives or unpaid old invoices", () => {
  const open = file(); const settled = { ...file(), id: "settled", status: "Completed" }; const owing = { ...settled, id: "owing", payments: [] };
  const current = { ...file(), id: "new", entryDate: "2026-01-01" };
  assert.deepEqual(fiscalShipmentView([open, settled, owing, current], 2026).map((row) => row.id), [open.id, "new"]);
  assert.deepEqual(fiscalShipmentView([open, settled, owing, current], 2026, 1, "archive").map((row) => row.id), ["settled", "owing"]);
  assert.deepEqual(financialFilesForYear([open, settled, owing, current], 40, 2026).map((row) => row.id), [open.id, "owing", "new"]);
});
test("frontend locks match source-record protection while allowing operational updates and fresh-year payments", () => {
  const source = file(); source.payments = source.payments.slice(0, 1);
  const periods = [{ year: 2025, closed: true, from: "2025-01-01", to: "2025-12-31" }];
  assert.doesNotThrow(() => assertFiscalMutation([source], [{ ...source, status: "Arrived", tasks: [{ id: "new-task" }] }], periods));
  assert.doesNotThrow(() => assertFiscalMutation([source], [file()], periods));
  const changed = structuredClone(source); changed.financialInvoices[0].amount = 900;
  assert.throws(() => assertFiscalMutation([source], [changed], periods), /closed financial year/);
  assert.throws(() => assertFiscalMutation([source], [], periods), /closed financial year/);
  assert.throws(() => assertFiscalMutation([], [source], periods), /closed financial year/);
  assert.doesNotThrow(() => assertFiscalMutation([source], [changed], [{ ...periods[0], closed: false }]));
});
test("closing previews flag unknown dates and reuse closed-year fallback FX without altering raw records", () => {
  const source = file(); delete source.fx; source.financialInvoices[0].currency = "TRY"; source.financialInvoices[0].amount = 40000;
  const periods = [{ year: 2025, closed: true, from: "2025-01-01", to: "2025-12-31", snapshot: { rate: 40 } }];
  const read = fiscalFinancialShipments([source], periods, 50);
  assert.equal(periodFinancials(read, 50, "2025-01-01", "2025-12-31").revenue, 1000);
  assert.equal(source.financialInvoices[0].fxRate, undefined); assert.equal(source.fx, undefined);
  const undated = structuredClone(source); delete undated.payments[0].paidDate;
  assert.ok(fiscalClosePreview([undated], 40, 2025).missingDates > 0);
});
