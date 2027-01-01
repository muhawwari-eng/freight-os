import test from "node:test";
import assert from "node:assert/strict";
import { cancelShipment, cancellationBalances, reactivateShipment, recordCancellationRefund } from "../src/utils/cancellation.js";
import { calcNetProfit, getAgingReport, getNextFinancialInvoiceNumber, getNextShipmentId, getPaymentSummary, getReminderEventsForShipment, getShipmentCalendarEvents, getShipmentFinancialLedger, normalizeShipment } from "../src/utils/freight.js";
import { buildAccountReport, buildReportEvents } from "../src/utils/reporting.js";
import { supplierOpenInvoices } from "../src/utils/supplierSettlement.js";
import { generateOperationChecklist, operationReminderCandidates, taskIndicators } from "../src/utils/operations.js";

const now = "2026-05-10T12:00:00Z";
const actor = "owner@fsc.test";
function fixture() {
  return { id: "SHP-2026-029", status: "Booked", customer: "Owner Client", line: "Carrier", entryDate: "2026-05-01", cargoType: "FCL", qty: 1,
    financialInvoices: [
      { id: "s1", invoiceType: "Sale", invoiceNo: "SHP-2026-029-SI-001", category: "Freight Sale", amount: 1000, currency: "USD", party: "Other Client", invoiceDate: "2026-05-01" },
      { id: "p1", invoiceType: "Purchase", invoiceNo: "SHP-2026-029-PI-001", category: "Ocean Freight", amount: 700, currency: "USD", party: "Carrier", invoiceDate: "2026-05-01" },
      { id: "p2", invoiceType: "Purchase", invoiceNo: "SHP-2026-029-PI-002", category: "Expense", amount: 50, currency: "USD", party: "Broker", invoiceDate: "2026-05-01" },
    ], payments: [], documents: [{ id: "doc", name: "Original.pdf" }], tasks: [{ id: "task", title: "Loading", status: "Pending", dueDate: "2026-05-01", deadlineRequired: true }],
    eta: "2026-05-01", etd: "2026-05-01", cutOff: "2026-05-01", timeline: [] };
}
const cancel = (shipment, retainedInvoiceIds = []) => cancelShipment(shipment, { reason: "Customer cancelled before loading", retainedInvoiceIds }, actor, 40, now);
const account = (shipment, side, filters = {}) => buildAccountReport(buildReportEvents([shipment], 40), { side, ...filters });

test("cancellation preserves identifiers, invoices, documents and task history while removing ordinary financial effect", () => {
  const original = fixture(); const before = structuredClone(original); const file = cancel(original);
  assert.deepEqual(original, before);
  for (const key of ["id", "financialInvoices", "payments", "documents", "tasks"]) assert.deepEqual(file[key], original[key]);
  const ledger = getShipmentFinancialLedger(file, 40);
  assert.equal(file.status, "Cancelled"); assert.equal(ledger.rows.length, 0); assert.equal(ledger.voidedRows.length, 3);
  assert.equal(calcNetProfit(file, 40), 0);
  assert.equal(getPaymentSummary(file, 40).receivableRemaining, 0); assert.equal(getPaymentSummary(file, 40).payableRemaining, 0);
  assert.equal(account(file, "Customer").totals.closing, 0); assert.equal(account(file, "Supplier").totals.closing, 0);
  assert.equal(supplierOpenInvoices([file], 40).length, 0); assert.equal(getAgingReport([file], 40).payables.total, 0);
  assert.equal(getNextFinancialInvoiceNumber(file, "Sale"), "SHP-2026-029-SI-002");
  assert.equal(getNextShipmentId([file], "2026-05-01"), "SHP-2026-030");
  assert.deepEqual(normalizeShipment(JSON.parse(JSON.stringify(file))).cancellation, file.cancellation);
});

test("statements preserve prior periods and show dated cancellation reversals, including after reactivation", () => {
  const file = cancel(fixture());
  assert.equal(account(file, "Customer", { to: "2026-05-09" }).totals.closing, 1000);
  const period = account(file, "Customer", { from: "2026-05-10", to: "2026-05-10" });
  assert.equal(period.totals.opening, 1000); assert.equal(period.totals.charges, -1000); assert.equal(period.totals.closing, 0);
  const restored = reactivateShipment(file, "Customer reconfirmed", actor, "2026-05-12T12:00:00Z");
  assert.equal(restored.status, "Booked"); assert.equal(calcNetProfit(restored, 40), 250);
  assert.equal(account(restored, "Customer", { to: "2026-05-11" }).totals.closing, 0);
  assert.equal(account(restored, "Customer").totals.closing, 1000);
  const secondCancellation = cancelShipment(restored, { reason: "Second cancellation", retainedInvoiceIds: [] }, actor, 40, "2026-05-14T12:00:00Z");
  assert.equal(account(secondCancellation, "Customer").totals.closing, 0);
  assert.equal(secondCancellation.cancellationHistory.length, 3);
});

test("real collections and supplier payments remain party-specific credits and can be partially or fully refunded", () => {
  const source = fixture();
  source.payments = [
    { id: "cash-in", invoiceId: "s1", purchaseType: "Customer Receipt", company: "Owner Client", amount: 500, currency: "USD", paidDate: "2026-05-02" },
    { id: "cash-out", invoiceId: "p1", purchaseType: "Ocean Freight", company: "Carrier", amount: 12000, currency: "TRY", fxRate: 40, paidDate: "2026-05-02" },
  ];
  let file = cancel(source);
  assert.equal(account(file, "Customer").rows[0].party, "Other Client");
  assert.equal(account(file, "Customer").totals.closing, -500); assert.equal(account(file, "Supplier").totals.closing, -300);
  assert.equal(getShipmentFinancialLedger(file, 40).cashPosition, 200);
  const refund = (side, amount, currency = "USD", fxRate = 40) => ({ partyKey: cancellationBalances(file, 40).find((row) => row.side === side).key, amount, currency, fxRate, paidDate: "2026-05-11" });
  assert.throws(() => recordCancellationRefund(file, refund("Customer", 501), actor, 40), /exceeds/);
  file = recordCancellationRefund(file, refund("Customer", 200), actor, 40);
  assert.equal(account(file, "Customer").totals.closing, -300);
  file = recordCancellationRefund(file, refund("Customer", 12000, "TRY"), actor, 40);
  file = recordCancellationRefund(file, refund("Supplier", 300), actor, 40);
  assert.equal(account(file, "Customer").totals.closing, 0); assert.equal(account(file, "Supplier").totals.closing, 0);
  assert.equal(getShipmentFinancialLedger(file, 40).cashPosition, 0);
  assert.equal(file.payments.length, 5); assert.deepEqual(file.payments.slice(0, 2), source.payments);
  const restored = reactivateShipment(file, "Rebooked", actor);
  assert.equal(restored.payments.length, 5);
  const ledger = getShipmentFinancialLedger(restored, 40);
  assert.equal(ledger.salesRemaining, 1000); assert.equal(ledger.purchasesRemaining, 750);
});

test("retained charges and explicit cancellation fees affect profit and consume only the same party's advances", () => {
  const source = fixture();
  source.financialInvoices.push({ id: "fee", invoiceType: "Sale", invoiceNo: "FEE-1", category: "Cancellation Fee", amount: 100, taxRate: 20, currency: "USD", party: "Other Client", invoiceDate: "2026-05-10" });
  source.payments.push({ id: "pay", invoiceId: "s1", purchaseType: "Customer Receipt", company: "Owner Client", amount: 500, currency: "USD", paidDate: "2026-05-02" });
  const file = cancel(source, ["p2"]); const ledger = getShipmentFinancialLedger(file, 40);
  assert.equal(ledger.salesTotal, 120); assert.equal(ledger.purchasesTotal, 50); assert.equal(ledger.expectedProfit, 70);
  assert.equal(ledger.saleRows[0].remainingUsd, 0); assert.equal(ledger.saleRows[0].paidUsd, 120);
  assert.equal(cancellationBalances(file, 40).find((row) => row.side === "Customer").balance, -380);
  assert.equal(account(file, "Customer").totals.closing, -380);
  assert.equal(supplierOpenInvoices([file], 40)[0].invoice.party, "Broker");
  assert.equal(getAgingReport([file], 40).payables.total, 50);
});

test("mixed allocations retain their actual customer and supplier parties, without cross-party credits", () => {
  const source = fixture();
  source.financialInvoices.push({ id: "fee", invoiceType: "Sale", category: "Cancellation Fee", amount: 100, currency: "USD", party: "Different Client", invoiceDate: "2026-05-10" });
  source.payments = [{ id: "mixed", purchaseType: "Mixed Allocation", amount: 500, currency: "USD", paidDate: "2026-05-02", allocations: [{ invoiceId: "s1", amountUsd: 200 }, { invoiceId: "p1", amountUsd: 300 }] }];
  const file = cancel(source); const ledger = getShipmentFinancialLedger(file, 40);
  assert.equal(ledger.cashIn, 200); assert.equal(ledger.cashOut, 300);
  assert.equal(ledger.salesRemaining, 100);
  const rows = cancellationBalances(file, 40);
  assert.equal(rows.find((row) => row.party === "Other Client").balance, -200);
  assert.equal(rows.find((row) => row.party === "Carrier").balance, -300);
  assert.equal(rows.find((row) => row.party === "Different Client").balance, 100);
});

test("cancellation suppresses operation and email reminders without deleting historical tasks", () => {
  const file = cancel(fixture());
  assert.deepEqual(getReminderEventsForShipment(file), []); assert.deepEqual(operationReminderCandidates(file, Date.parse(now)), []);
  assert.deepEqual(getShipmentCalendarEvents([file]), []);
  assert.equal(taskIndicators(file, file.tasks[0], Date.parse(now)).open, false);
  assert.equal(generateOperationChecklist(file, actor), file);
  assert.ok(operationReminderCandidates(fixture(), Date.parse(now)).length > 0);
});

test("validation rejects missing reasons, closed files, stale retained IDs, repeat cancellation and legacy inferred cash", () => {
  assert.throws(() => cancelShipment(fixture(), { reason: " " }, actor, 40), /reason/);
  assert.throws(() => cancel({ ...fixture(), financialClosed: true }), /Reopen/);
  assert.throws(() => cancel(fixture(), ["missing"]), /changed/);
  assert.throws(() => cancel(cancel(fixture())), /already/);
  assert.throws(() => reactivateShipment(cancel(fixture()), " ", actor), /reason/);
  assert.throws(() => cancel({ ...fixture(), paymentStatus: "Fully Paid", sellUsd: 1000 }), /legacy/);
  const file = cancel(fixture());
  assert.throws(() => recordCancellationRefund(file, { partyKey: "bad", amount: 20, currency: "USD", fxRate: 1, paidDate: "2026-05-11" }, actor, 40), /valid/);
});

test("future-dated invoices do not create phantom credits before their posting date", () => {
  const source = fixture(); source.financialInvoices.forEach((invoice) => { invoice.invoiceDate = "2026-05-20"; });
  const file = cancel(source);
  assert.equal(account(file, "Customer", { to: "2026-05-15" }).totals.closing, 0);
  assert.equal(account(file, "Customer").totals.closing, 0);
});

test("cancellation captures fallback FX without changing historical invoice amounts", () => {
  const source = fixture(); source.financialInvoices[0].amount = 4000; source.financialInvoices[0].currency = "TRY";
  const file = cancel(source);
  assert.equal(file.fx, 40); assert.equal(file.financialInvoices[0].amount, 4000);
  assert.equal(buildAccountReport(buildReportEvents([file], 50), { side: "Customer" }).totals.closing, 0);
});
