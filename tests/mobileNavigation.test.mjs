import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

test("mobile navigation respects finance access and marks the current file section", async () => {
  const server = await createServer({ cacheDir: "node_modules/.vite-test-mobile", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    const { MobileNavigation } = await server.ssrLoadModule("/src/components/MobileNavigation.jsx");
    const markup = (props) => renderToStaticMarkup(React.createElement(MobileNavigation, { tab: "details", role: "viewer", ...props }));
    const viewer = markup({ canSeeFinance: false, canEditCore: false });
    assert.ok(!viewer.includes("Finance"));
    assert.ok(viewer.includes('aria-current="page"'));
    assert.ok(viewer.includes("Files"));
    assert.ok(viewer.includes("Operations"));
    const owner = markup({ canSeeFinance: true, canEditCore: true, role: "admin" });
    assert.ok(owner.includes("Finance"));
    assert.ok(!owner.includes("<dialog"));
  } finally { await server.close(); }
});
