import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

test("financial workspace keeps ledger values, numeric file order and role restrictions", async () => {
  const server = await createServer({ cacheDir: "node_modules/.vite-test-finance", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    const { FinancialManagementScreen } = await server.ssrLoadModule("/src/screens/FinancialManagementScreen.jsx");
    const shipments = [9, 100].map((id) => ({
      id: "SHP-2026-" + id, bookingNo: "BOOK-" + id, customer: "Client", cargoType: "FCL",
      financialInvoices: [
        { id: "sale", invoiceNo: "SI-PRIVATE", invoiceType: "Sale", category: "Freight Sale", party: "Client", amount: 2500.75, currency: "USD" },
        { id: "purchase", invoiceNo: "PI-VISIBLE", invoiceType: "Purchase", category: "Ocean Freight", party: "Carrier", amount: 1500.25, currency: "USD" },
      ], payments: [{ id: "paid", invoiceId: "sale", purchaseType: "Customer Receipt", amount: 500, currency: "USD" }],
    }));
    const base = { shipments, customers: [], suppliers: [], activeFxRate: 1 };
    const owner = renderToStaticMarkup(React.createElement(FinancialManagementScreen, { ...base, canManagePayments: true }));
    assert.ok(owner.indexOf("SHP-2026-100") < owner.indexOf("SHP-2026-9"));
    assert.ok(owner.includes("$2,000.75"));
    assert.ok(owner.includes("$1,000.50"));
    assert.ok(owner.includes("Add Purchase Invoice"));
    assert.ok(owner.includes("Collect Customer Account"));
    assert.ok(!owner.includes("<dialog"));
    assert.ok(!owner.includes('class="financeForm"'));
    const viewer = renderToStaticMarkup(React.createElement(FinancialManagementScreen, { ...base, canManagePayments: false }));
    assert.ok(!viewer.includes("Add Purchase Invoice"));
    assert.ok(!viewer.includes("Close File"));
    assert.ok(viewer.includes("Receipt"));
    const supplier = renderToStaticMarkup(React.createElement(FinancialManagementScreen, { ...base, hideSales: true, canManagePayments: false }));
    for (const restricted of ["SI-PRIVATE", "Expected Profit", "Cash Position", "Customer balance", "$2,000.75", "Customer Invoice PDF", "Profit Report PDF"]) assert.ok(!supplier.includes(restricted), restricted);
    assert.ok(supplier.includes("PI-VISIBLE"));
    assert.ok(supplier.includes("$1,500.25"));
    const years = [2026, 2027, 2027, 2028].map((year, index) => ({ ...shipments[0], id: `SHP-${year}-${index + 1}`, entryDate: `${year}-01-01` }));
    const scoped = renderToStaticMarkup(React.createElement(FinancialManagementScreen, { ...base, shipments: years, fiscal: { year: 2027, startMonth: 1 }, initialShipmentId: "SHP-2027-2" }));
    assert.ok(scoped.includes("SHP-2027-2 - Client"));
    assert.ok(scoped.includes("SHP-2027-3"));
    assert.ok(!scoped.includes("SHP-2026-1"));
    assert.ok(!scoped.includes("SHP-2028-4"));
  } finally { await server.close(); }
});
