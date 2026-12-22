import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

test("FSC identity and sidebar keep all sections behind their existing permission gates", async () => {
  const server = await createServer({ cacheDir: "node_modules/.vite-test-identity", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    const { AppSidebar } = await server.ssrLoadModule("/src/components/AppSidebar.jsx");
    const { WorkspaceHeader } = await server.ssrLoadModule("/src/components/WorkspaceHeader.jsx");
    const render = (props) => renderToStaticMarkup(React.createElement(AppSidebar, { tab: "details", ...props }));
    const viewer = render({ role: "viewer", canSeeFinance: false, canEditCore: false });
    assert.ok(viewer.includes('src="/fsc-logistics.png"'));
    assert.ok(viewer.includes('alt="FSC Lojistik"'));
    assert.ok(viewer.includes('aria-current="page"'));
    for (const hidden of ["Financial Management", "Financial Summary", "Exchange Rate", "New Booking", "Audit Log", "Settings"]) assert.ok(!viewer.includes(hidden), hidden);
    const admin = render({ role: "admin", canSeeFinance: true, canEditCore: true });
    for (const section of ["Dashboard", "Shipments", "Operation Center", "Tasks / Reminders", "New Booking", "Financial Management", "Reports", "Customers", "Companies", "Exchange Rate", "Ports", "API Center", "Audit Log", "Settings"]) assert.ok(admin.includes(section), section);
    const header = renderToStaticMarkup(React.createElement(WorkspaceHeader, { tab: "financialManagement", email: "local@example.com", role: "admin", saveStatus: "Saved" }, React.createElement("button", null, "New Shipment")));
    assert.ok(header.includes("Financial Management"));
    assert.ok(header.includes("Saved"));
    assert.ok(header.includes("New Shipment"));
  } finally { await server.close(); }
});
