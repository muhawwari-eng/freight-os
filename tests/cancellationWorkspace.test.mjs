import test from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

test("workspace cancellation flows through finance, refunds, reports and read-only supplier views", async () => {
  const dom = new JSDOM('<div id="root" data-preview="mobile"></div>', { url: "http://localhost/" });
  globalThis.window = dom.window; globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.scrollTo = () => {};
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(document.getElementById("root"));
  const server = await createServer({ cacheDir: "node_modules/.vite-test-cancellation-workspace", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    const { WorkspacePreview } = await server.ssrLoadModule("/src/workspacePreview.jsx");
    const button = (name) => [...document.querySelectorAll("button")].find((element) => element.textContent.trim() === name);
    const click = async (name) => { assert.ok(button(name), name); await act(async () => button(name).click()); };
    const fill = async (element, value) => {
      const prototype = element.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      await act(async () => { Object.getOwnPropertyDescriptor(prototype, "value").set.call(element, value); element.dispatchEvent(new window.Event("input", { bubbles: true })); });
    };
    await act(async () => root.render(React.createElement(WorkspacePreview, { user: { email: "demo@fsc.local" } })));
    await click("Financial Management");
    await click("Cancel Booking");
    const form = document.querySelector(".cancellationForm");
    await fill(form.querySelector("textarea"), "Customer cancelled before loading");
    await act(async () => form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(document.querySelector(".cancellationDialog"), null);
    assert.ok(document.querySelector(".cancelledBadge"));
    assert.ok(document.querySelector(".cancellationBalances").textContent.includes("Refund due to customer"));
    assert.ok(document.querySelector(".cancellationBalances").textContent.includes("Recoverable from supplier"));
    assert.ok(document.querySelector(".cancellationBalances").textContent.includes("$500.00"));
    assert.ok(document.querySelector(".cancellationBalances").textContent.includes("$300.00"));
    assert.ok(document.querySelector(".voidedInvoices").textContent.includes("SI-103"));
    assert.equal(button("Customer Invoice PDF").disabled, true);
    await click("Return to Customer");
    const refundForm = document.querySelector(".cancellationForm");
    await fill(refundForm.querySelector('input[type="number"]'), "600");
    await act(async () => refundForm.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })));
    assert.ok(document.querySelector('[role="alert"]').textContent.includes("exceeds"));
    await fill(refundForm.querySelector('input[type="number"]'), "200");
    await act(async () => refundForm.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(document.querySelector(".cancellationDialog"), null);
    await click("Reports");
    const accountSelect = [...document.querySelectorAll("select")].find((select) => [...select.options].some((option) => option.value === "demo trading"));
    assert.ok(accountSelect);
    await act(async () => { accountSelect.value = "demo trading"; accountSelect.dispatchEvent(new window.Event("change", { bubbles: true })); });
    assert.ok(document.querySelector(".reportsWorkspace").textContent.includes("Cancellation"));
    assert.ok(document.querySelector(".reportsWorkspace").textContent.includes("Refund"));
    await click("Financial Management");
    const permissions = document.querySelector('[aria-label="Preview permissions"]');
    await act(async () => { permissions.value = "supplier"; permissions.dispatchEvent(new window.Event("change", { bubbles: true })); });
    assert.equal(button("Reactivate Shipment"), undefined);
    assert.ok(!document.querySelector(".financeManagement").textContent.includes("SI-103"));
    assert.ok(!document.querySelector(".financeManagement").textContent.includes("Expected Profit"));
    await act(async () => { permissions.value = "viewer"; permissions.dispatchEvent(new window.Event("change", { bubbles: true })); });
    assert.equal(button("Return to Customer"), undefined); assert.equal(button("Cancel Booking"), undefined);
  } finally {
    await act(async () => root.unmount()); await server.close(); dom.window.close();
    delete globalThis.window; delete globalThis.document; delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});
