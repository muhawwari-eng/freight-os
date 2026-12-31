import test from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { shipmentsInFiscalYear, fiscalShipmentView, periodFinancials } from "../src/utils/fiscalYears.js";
import { dashboardShipmentMetrics, dashboardTaskSummary } from "../src/utils/dashboard.js";

const task = { id: "task", status: "Pending", dueDate: "2027-02-01" };
const files = [
  ...Array.from({ length: 41 }, (_, n) => ({ id: `SHP-2026-${n + 1}`, entryDate: "2026-12-01", status: "Booked", cargoType: "FCL", qty: 2, tasks: [task] })),
  ...Array.from({ length: 4 }, (_, n) => ({ id: `SHP-2027-${n + 1}`, entryDate: "2027-01-01", status: n === 3 ? "Cancelled" : "Booked", cargoType: n === 0 ? "Air" : "FCL", qty: 2, tasks: [task] })),
  { id: "SHP-2028-001", entryDate: "2028-01-01", status: "Booked", cargoType: "FCL", qty: 90, tasks: [task] },
];

test("dashboard counts only selected-year files and separates cancellations from carried operations", () => {
  const copy = structuredClone(files);
  const current = shipmentsInFiscalYear(files, 2027);
  const workspace = fiscalShipmentView(files, 2027);
  assert.equal(workspace.length, 45);
  assert.equal(current.length, 4);
  const metrics = dashboardShipmentMetrics(current, 40);
  assert.equal(metrics.shipments, 4); assert.equal(metrics.nonCancelled, 3); assert.equal(metrics.cancelled, 1);
  assert.equal(metrics.fcl, 4); assert.equal(metrics.lcl, 1);
  assert.equal(workspace.length - current.length, 41);
  assert.equal(dashboardTaskSummary(current).pending, 3);
  assert.equal(dashboardTaskSummary(workspace).pending, 44);
  assert.deepEqual(files, copy);
});

test("year boundaries, All Years and fiscal calendars do not change historical financial movements", () => {
  assert.equal(shipmentsInFiscalYear(files, 2026).length, 41);
  assert.equal(shipmentsInFiscalYear(files, 2025).length, 0);
  assert.equal(shipmentsInFiscalYear(files, "all").length, files.length);
  assert.equal(shipmentsInFiscalYear(files, 2026, 4).length, 45);
  const historicFile = { ...files[0], financialInvoices: [{ id: "inv", invoiceType: "Sale", category: "Freight Sale", party: "Client", amount: 100, currency: "USD", invoiceDate: "2026-12-01" }],
    payments: [{ id: "pay", invoiceId: "inv", company: "Client", purchaseType: "Customer Receipt", amount: 100, currency: "USD", paidDate: "2027-01-05" }] };
  assert.equal(shipmentsInFiscalYear([historicFile], 2027).length, 0);
  const movements = periodFinancials([historicFile], 40, "2027-01-01", "2027-12-31");
  assert.equal(movements.revenue, 0); assert.equal(movements.cashIn, 100);
});

test("changing the dashboard year displays four files, one cancellation and separate carry-over", async () => {
  const dom = new JSDOM('<div id="root" data-preview="mobile"></div>', { url: "http://localhost/" });
  globalThis.window = dom.window; globalThis.document = dom.window.document; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} }); window.scrollTo = () => {};
  const { createRoot } = await import("react-dom/client"); const root = createRoot(document.getElementById("root"));
  const server = await createServer({ cacheDir: "node_modules/.vite-test-dashboard-year", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    const { WorkspacePreview } = await server.ssrLoadModule("/src/workspacePreview.jsx");
    await act(async () => root.render(React.createElement(WorkspacePreview, { user: { email: "demo@fsc.local" }, initialShipments: files })));
    const selectYear = async (value) => {
      const select = document.querySelector('.fiscalYearBar select'); assert.ok(select);
      await act(async () => { select.value = value; select.dispatchEvent(new window.Event("change", { bubbles: true })); });
    };
    const card = (title) => [...document.querySelectorAll(".stats .card")].find((element) => element.querySelector("p").textContent === title);
    await selectYear("2027");
    assert.equal(card("Total Shipments").querySelector("h2").textContent, "4");
    assert.equal(card("FCL Containers").querySelector("h2").textContent, "4");
    assert.equal(card("Partial Shipments").querySelector("h2").textContent, "1");
    assert.equal(card("Pending Tasks").querySelector("h2").textContent, "3");
    assert.match(card("Total Shipments").textContent, /Non-Cancelled Files: 3/);
    assert.match(card("Total Shipments").textContent, /Cancelled Files: 1/);
    assert.match(document.querySelector(".dashboardCarryover").textContent, /41/);
    assert.ok(!document.querySelector(".dashboardGrid").textContent.includes("SHP-2026-"));
    await selectYear("2026");
    assert.equal(card("Total Shipments").querySelector("h2").textContent, "41");
    assert.equal(document.querySelector(".dashboardCarryover"), null);
    await selectYear("all");
    assert.equal(card("Total Shipments").querySelector("h2").textContent, "46");
  } finally {
    await act(async () => root.unmount()); await server.close(); dom.window.close();
    delete globalThis.window; delete globalThis.document; delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});
