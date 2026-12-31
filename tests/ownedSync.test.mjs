import test from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

test("sync status waits for the latest confirmed save and retries without discarding the draft", async () => {
  const dom = new JSDOM('<div id="root" data-preview="mobile"></div>');
  globalThis.window = dom.window; globalThis.document = dom.window.document; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const server = await createServer({ cacheDir: "node_modules/.vite-test-sync", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  const root = createRoot(document.getElementById("root"));
  try {
    const { useOwnedSync } = await server.ssrLoadModule("/src/utils/useOwnedSync.js");
    let status = ""; const onStatus = (value) => { status = value; };
    const requests = []; const customers = [];
    const saveRows = (table, owner, rows) => new Promise((resolve, reject) => requests.push({ table, rows: structuredClone(rows), resolve, reject }));
    function Harness({ rows }) {
      const { retrySync } = useOwnedSync({ ownerId: "owner", enabled: true, shipments: rows, customers, saveRows, onStatus });
      return React.createElement("button", { onClick: retrySync }, "Retry");
    }
    const initial = [{ id: "a", payments: [{ id: "paid", amount: 100 }] }];
    const latest = [{ id: "a", payments: [{ id: "paid", amount: 150 }] }];
    await act(async () => root.render(React.createElement(Harness, { rows: initial })));
    assert.equal(status, "Saved locally - waiting to sync");
    await act(async () => new Promise((resolve) => setTimeout(resolve, 730)));
    assert.equal(status, "Syncing online..."); assert.equal(requests.length, 2);
    await act(async () => root.render(React.createElement(Harness, { rows: latest })));
    await act(async () => { requests[0].resolve(); requests[1].resolve(); });
    assert.equal(status, "Saved locally - waiting to sync");
    await act(async () => new Promise((resolve) => setTimeout(resolve, 730)));
    await act(async () => { requests[2].reject(new Error("Offline")); requests[3].resolve(); });
    assert.equal(status, "Saved locally - online sync failed");
    await act(async () => document.querySelector("button").click());
    await act(async () => new Promise((resolve) => setTimeout(resolve, 730)));
    assert.deepEqual(requests[4].rows[0].payments, latest[0].payments);
    await act(async () => { requests[4].resolve(); requests[5].resolve(); });
    assert.equal(status, "Saved online"); assert.equal(latest[0].payments[0].amount, 150);
  } finally {
    await act(async () => root.unmount()); await server.close(); dom.window.close();
    delete globalThis.window; delete globalThis.document; delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});
