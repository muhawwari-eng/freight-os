import test from "node:test";
import assert from "node:assert/strict";
import { buildAccountReport, buildReportEvents, reportPartyKey } from "../src/utils/reporting.js";

const invoice = (id, party, amount, invoiceDate, invoiceType = "Sale") => ({ id, party, amount, invoiceDate, invoiceType, category: "Freight Sale", currency: "USD" });
test("opening and period movements use invoice and payment dates independently of shipment dates", () => {
  const shipment = { id: "S1", entryDate: "2025-01-01", customer: "Owner", financialInvoices: [
    invoice("a", "Alice", 100, "2026-01-01"), invoice("b", "Alice", 80, "2026-02-01"),
  ], payments: [{ id: "p", company: "Alice", amount: 30, currency: "USD", purchaseType: "Customer Receipt", paidDate: "2026-02-05" }] };
  const report = buildAccountReport(buildReportEvents([shipment], 1), { side: "Customer", from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(report.totals, { opening: 100, charges: 80, paid: 30, closing: 150 });
  assert.deepEqual(report.movements.map((event) => event.balance), [180, 150]);
});
test("one payment across several invoices is counted once per party", () => {
  const shipment = { id: "S", financialInvoices: [invoice("a", "Alice", 100, "2026-01-01"), invoice("b", "Alice", 100, "2026-01-01"), invoice("c", "Bob", 100, "2026-01-01")],
    payments: [{ id: "p", amount: 200, currency: "USD", purchaseType: "Customer Receipt", paidDate: "2026-01-02", allocations: [{ invoiceId: "a", amountUsd: 80 }, { invoiceId: "b", amountUsd: 70 }, { invoiceId: "c", amountUsd: 50 }] }] };
  const events = buildReportEvents([shipment], 1);
  assert.equal(events.filter((event) => event.kind === "Payment").length, 2);
  assert.equal(events.filter((event) => event.kind === "Payment").reduce((sum, event) => sum + event.paid, 0), 200);
  const report = buildAccountReport(events, { side: "Customer", party: reportPartyKey("Alice") });
  assert.equal(report.totals.closing, 50);
  assert.equal(report.totals.paid, 150);
});
test("supplier party is independent of shipment owner and names are canonical", () => {
  const shipments = [{ id: "S", entryDate: "2020-01-01", customer: "Owner", financialInvoices: [invoice("p", " SAR  Teknoloji ", 300, "2026-02-01", "Purchase")], payments: [{ id: "p", amount: 100, currency: "USD", company: "sar teknoloji", paidDate: "2026-02-05", purchaseType: "Supplier Settlement" }] }];
  const events = buildReportEvents(shipments, 1, [], [{ name: "Sar Teknoloji" }]);
  const report = buildAccountReport(events, { side: "Supplier", from: "2026-02-01" });
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].party, "Sar Teknoloji");
  assert.equal(report.rows[0].closing, 200);
});
test("advances, credit notes, unknown dates and zero balances stay explicit", () => {
  const events = buildReportEvents([{ id: "s", financialInvoices: [{ ...invoice("credit", "Alice", 20, "2026-01-01"), adjustmentKind: "Credit Note" }],
    payments: [{ id: "a", company: "Alice", amount: 50, currency: "USD", purchaseType: "Customer Receipt", paidDate: "2026-01-02" }, { id: "b", company: "Alice", amount: 5, currency: "USD", purchaseType: "Customer Receipt" }] }], 1);
  const all = buildAccountReport(events, { side: "Customer" });
  assert.equal(all.totals.closing, -75);
  assert.equal(all.undated, 1);
  const dated = buildAccountReport(events, { side: "Customer", to: "2026-01-31" });
  assert.equal(dated.totals.closing, -70);
  const period = buildAccountReport(events, { side: "Customer", from: "2026-02-01", to: "2026-02-28" });
  assert.equal(period.totals.opening, -70);
});
