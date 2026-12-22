import test from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { useTranslation } from "react-i18next";

test("language and theme changes preserve drafts, canonical invoice values and device preferences", async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost/" });
  globalThis.window = dom.window; globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let deviceListener;
  const media = { matches: false, addEventListener(_, listener) { deviceListener = listener; }, removeEventListener() {} };
  window.matchMedia = () => media;
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const server = await createServer({ cacheDir: "node_modules/.vite-test-localized", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  const root = createRoot(document.getElementById("root"));
  try {
    const { PreferencesProvider } = await server.ssrLoadModule("/src/components/PreferencesProvider.jsx");
    const { PreferenceControls } = await server.ssrLoadModule("/src/components/PreferenceControls.jsx");
    const { FinancialManagementScreen } = await server.ssrLoadModule("/src/screens/FinancialManagementScreen.jsx");
    const shipment = { id: "SHP-2026-100", customer: "Original Client", cargoType: "FCL", financialInvoices: [], payments: [] };
    function Workspace() {
      useTranslation();
      return React.createElement(React.Fragment, null,
        React.createElement(PreferenceControls),
        React.createElement(FinancialManagementScreen, { shipments: [shipment], customers: [], suppliers: [], activeFxRate: 1, canManagePayments: true }));
    }
    const view = () => React.createElement(PreferencesProvider, null, React.createElement(Workspace));
    const click = async (text) => {
      const element = [...document.querySelectorAll("button")].find((item) => item.textContent === text);
      assert.ok(element, text);
      await act(async () => element.click());
    };
    await act(async () => root.render(view()));
    await click("Add Purchase Invoice");
    const form = document.querySelector(".financeForm");
    assert.ok(form);
    const numberInput = [...form.querySelectorAll('input[type="text"], input:not([type])')].find((input) => input.value.includes("PI-"));
    assert.ok(numberInput);
    const draftNumber = numberInput.value;
    const originalValues = [...form.querySelectorAll("select")].map((select) => [...select.options].map((option) => option.value));
    await click("العربية");
    assert.equal(document.documentElement.dir, "rtl");
    assert.equal(document.documentElement.lang, "ar");
    assert.equal(numberInput.value, draftNumber);
    assert.equal(document.querySelector(".financeForm"), form);
    assert.deepEqual([...form.querySelectorAll("select")].map((select) => [...select.options].map((option) => option.value)), originalValues);
    assert.ok(form.textContent.includes("الشحن البري"));
    await click("Türkçe");
    assert.equal(document.documentElement.dir, "ltr");
    assert.equal(numberInput.value, draftNumber);
    await click("Koyu");
    assert.equal(document.documentElement.dataset.theme, "dark");
    assert.deepEqual(JSON.parse(window.localStorage.getItem("fsc_ui_preferences_v1")), { language: "tr", theme: "dark" });
    await click("Sistem");
    await act(async () => { media.matches = true; deviceListener(); });
    assert.equal(document.documentElement.dataset.theme, "dark");
    await act(async () => { media.matches = false; deviceListener(); });
    assert.equal(document.documentElement.dataset.theme, "light");
    await act(async () => root.render(null));
    await act(async () => root.render(view()));
    assert.equal(document.documentElement.lang, "tr");
    assert.equal(document.querySelector(".financeForm"), null);
  } finally {
    await act(async () => root.unmount());
    await server.close(); dom.window.close();
    delete globalThis.window; delete globalThis.document; delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});
