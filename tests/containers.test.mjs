import test from "node:test";
import assert from "node:assert/strict";
import { containerFields, containerSummary, invoicePricing, invoiceSubtotal, shipmentContainers } from "../src/utils/containers.js";
import { getShipmentBillableQty, getShipmentFinancialLedger, getShipmentLoadDescription, getShipmentCalendarEvents, normalizeShipment } from "../src/utils/freight.js";
import { generateOperationChecklist, withContainerLoadingTasks, taskDeadline } from "../src/utils/operations.js";
import { assertFiscalMutation, shipmentsInFiscalYear, periodFinancials } from "../src/utils/fiscalYears.js";
import { buildReportEvents, buildAccountReport } from "../src/utils/reporting.js";

const containers = [
  { id: "first", type: "20GP", number: "A", loadingDate: "2027-01-03" },
  { id: "second", type: "40HC", number: "B", loadingDate: "2027-01-06" },
];
const file = () => ({ id: "SHP-2027-001", entryDate: "2027-01-01", cargoType: "FCL", customer: "Client", line: "Carrier", fx: 40, ...containerFields(structuredClone(containers)), financialInvoices: [], payments: [], tasks: [] });
const invoice = () => ({ id: "invoice", invoiceType: "Sale", category: "Freight Sale", invoiceDate: "2027-01-01", party: "Client", currency: "USD", taxRate: 10,
  lines: [{ id: "first", containerId: "first", description: "20GP", amount: 1000, quantity: 1 }, { id: "second", containerId: "second", description: "40HC", amount: 1500, quantity: 1 }], amount: 2500, quantity: 1 });

test("mixed container types retain independent schedules and total quantities", () => {
  const source = file();
  assert.equal(containerSummary(source), "1 x 20GP + 1 x 40HC");
  assert.equal(getShipmentLoadDescription(source), "1 x 20GP + 1 x 40HC");
  assert.equal(getShipmentBillableQty(source), 2);
  assert.equal(shipmentContainers(source)[1].loadingDate, "2027-01-06");
  const cross = { ...source, cargoType: "CrossFCL" };
  assert.equal(getShipmentBillableQty(cross), 2);
  assert.equal(shipmentContainers({ ...source, cargoType: "Air" }).length, 0);
});
test("legacy records and closed-year projections are not rewritten by viewing or normalization", () => {
  const old = { id: "SHP-2026-001", cargoType: "FCL", qty: 2, containerType: "40HC", entryDate: "2026-12-01", createdAt: "2026-12-01T00:00:00Z", buyUsd: 100, sellUsd: 200 };
  const before = structuredClone(old);
  assert.equal(shipmentContainers(old).length, 2);
  assert.equal(containerSummary(old), "2 x 40HC");
  assert.equal(normalizeShipment(old).containers, undefined);
  assert.deepEqual(old, before);
  assert.equal(containerSummary({ ...old, containerType: "" }), "2 x Container");
  assert.equal(shipmentContainers({ ...old, containerType: "" })[0].type, "");
  assert.equal(getShipmentBillableQty({ ...old, qty: 2.5 }), 2.5);
  assert.doesNotThrow(() => assertFiscalMutation([old], [{ ...old, containers: shipmentContainers(old).map((row) => ({ ...row, loadingDate: "2027-01-05" })) }], [{ closed: true, from: "2026-01-01", to: "2026-12-31" }]));
});
test("each container has an idempotent loading task with a live deadline and manual override", () => {
  const source = generateOperationChecklist(file(), "operator");
  const tasks = source.tasks.filter((task) => task.containerId);
  assert.equal(tasks.length, 2);
  assert.equal(taskDeadline(source, tasks[1]).value, "2027-01-06");
  const changed = { ...source, containers: source.containers.map((row) => row.id === "second" ? { ...row, loadingDate: "2027-01-08" } : row) };
  assert.equal(taskDeadline(changed, tasks[1]).value, "2027-01-08");
  assert.equal(taskDeadline(changed, { ...tasks[1], manualDeadline: true, dueDate: "2027-01-10" }).value, "2027-01-10");
  assert.equal(generateOperationChecklist(source, "operator").tasks.length, source.tasks.length);
  const removed = withContainerLoadingTasks({ ...source, containers: source.containers.slice(0, 1) }, "operator");
  assert.equal(removed.tasks.find((task) => task.containerId === "second").status, "Not Applicable");
  assert.equal(removed.tasks.filter((task) => !task.containerId).length, source.tasks.filter((task) => !task.containerId).length);
  assert.deepEqual(getShipmentCalendarEvents([changed]).filter((event) => event.type === "Loading").map((event) => event.date), ["2027-01-03", "2027-01-08"]);
});
test("different container prices feed taxes, payments and reports without multiplication", () => {
  const source = file(); source.financialInvoices = [invoice()];
  source.payments = [{ id: "paid", invoiceId: "invoice", purchaseType: "Customer Receipt", company: "Client", amount: 1000, currency: "USD", paidDate: "2027-01-04" }];
  const ledger = getShipmentFinancialLedger(source, 40);
  assert.equal(invoiceSubtotal(invoice()), 2500);
  assert.deepEqual(invoicePricing(invoice()), { amount: 2500, quantity: 1 });
  assert.equal(ledger.saleRows[0].taxUsd, 250);
  assert.equal(ledger.salesTotal, 2750);
  assert.equal(ledger.salesPaid, 1000);
  assert.equal(ledger.salesRemaining, 1750);
  assert.equal(periodFinancials([source], 40, "2027-01-01", "2027-12-31").revenue, 2750);
  const account = buildAccountReport(buildReportEvents([source], 40), { side: "Customer" });
  assert.equal(account.totals.closing, 1750);
  const currency = { ...invoice(), currency: "TRY", fxRate: 40, invoiceType: "Purchase", category: "Ocean Freight", party: "Carrier", adjustmentKind: "Credit Note" };
  const credit = getShipmentFinancialLedger({ ...file(), financialInvoices: [currency] }, 40).purchaseRows[0];
  assert.equal(credit.totalUsd, -68.75);
  assert.equal(credit.taxUsd, -6.25);
});
test("line validation and legacy invoices preserve their original pricing rules", () => {
  assert.equal(invoiceSubtotal({ amount: 700, quantity: 3 }), 2100);
  for (const bad of ["", -1, "invalid", Infinity]) assert.throws(() => invoicePricing({ lines: [{ amount: bad }] }), /valid price/);
  assert.deepEqual(invoicePricing({ lines: [{ amount: 0, quantity: 1 }] }), { amount: 0, quantity: 1 });
});
test("strict file-year selection does not change cross-year opening balances", () => {
  const old = { ...file(), id: "SHP-2026-099", entryDate: "2026-12-01", status: "Booked", financialInvoices: [{ ...invoice(), invoiceDate: "2026-12-01" }] };
  const future = { ...file(), id: "SHP-2028-001", entryDate: "2028-01-01" };
  assert.deepEqual(shipmentsInFiscalYear([old, file(), future], 2027).map((row) => row.id), [file().id]);
  assert.equal(shipmentsInFiscalYear([old, file(), future], "all").length, 3);
  const account = buildAccountReport(buildReportEvents([old], 40), { side: "Customer", from: "2027-01-01", to: "2027-12-31" });
  assert.equal(account.totals.opening, 2750);
});
