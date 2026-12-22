import test from "node:test";
import assert from "node:assert/strict";
import React, { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { createPreviewAuth } from "../src/previewAuth.js";

test("welcome gates private data, validates continuation, remounts accounts and handles auth failures", async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost/" });
  globalThis.window = dom.window; globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const server = await createServer({ cacheDir: "node_modules/.vite-test-session", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  const root = createRoot(document.getElementById("root"));
  try {
    const { SessionGate } = await server.ssrLoadModule("/src/components/SessionGate.jsx");
    const auth = createPreviewAuth();
    let mounted = 0;
    function PrivateWorkspace({ user }) { const [draft] = useState(() => { mounted++; return "private:" + user.id; }); return React.createElement("div", { "data-private": user.id }, draft); }
    const render = () => React.createElement(SessionGate, { auth }, (user) => React.createElement(PrivateWorkspace, { key: user.id, user }));
    const button = (text) => [...document.querySelectorAll("button")].find((element) => element.textContent === text);
    await act(async () => root.render(render()));
    assert.equal(mounted, 0);
    assert.ok(document.body.textContent.includes("demo@fsc.local"));
    await act(async () => button("Continue with current account").click());
    assert.equal(document.querySelector("[data-private]").dataset.private, "preview-owner");
    await act(async () => auth.signOut());
    assert.equal(document.querySelector("[data-private]"), null);
    await act(async () => auth.signInWithPassword({ email: "second@fsc.local" }));
    assert.equal(document.querySelector("[data-private]"), null);
    await act(async () => button("Continue with current account").click());
    assert.equal(document.querySelector("[data-private]").dataset.private, "preview-second@fsc.local");
    assert.equal(mounted, 2);
    await act(async () => { await auth.signOut(); await auth.signInWithPassword({ email: "third@fsc.local" }); });
    const signOut = auth.signOut;
    auth.signOut = async () => ({ error: new Error("offline") });
    await act(async () => button("Sign in with another account").click());
    assert.ok(document.body.textContent.includes("Your current account is still active"));
    assert.ok(document.body.textContent.includes("third@fsc.local"));
    assert.equal(document.querySelector('input[type="password"]'), null);
    auth.signOut = signOut;
    auth.getUser = async () => ({ data: { user: null }, error: new Error("expired") });
    await act(async () => button("Continue with current account").click());
    assert.equal(document.querySelector("[data-private]"), null);
    assert.ok(document.body.textContent.includes("Your session has expired"));
    await act(async () => button("Sign in with another account").click());
    assert.ok(document.querySelector('input[type="password"]'));
  } finally {
    await act(async () => root.unmount());
    await server.close(); dom.window.close(); delete globalThis.window; delete globalThis.document; delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});
