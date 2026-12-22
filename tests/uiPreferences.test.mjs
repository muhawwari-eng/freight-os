import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { effectiveTheme, isPublicShareRoute, normalizePreferences, preferencesKey, readPreferences } from "../src/utils/preferences.js";
import { ar, tr } from "../src/i18n/catalog.js";

test("preferences validate language/theme, tolerate blocked storage and resolve device mode", () => {
  assert.deepEqual(normalizePreferences({ language: "fr", theme: "wrong" }), { language: "en", theme: "system" });
  assert.deepEqual(readPreferences({ getItem(key) { assert.equal(key, preferencesKey); return '{"language":"ar","theme":"dark"}'; } }), { language: "ar", theme: "dark" });
  assert.deepEqual(readPreferences({ getItem() { throw new Error("Blocked"); } }), { language: "en", theme: "system" });
  assert.equal(effectiveTheme("system", true), "dark");
  assert.equal(effectiveTheme("system", false), "light");
  assert.equal(effectiveTheme("light", true), "light");
  assert.equal(effectiveTheme("dark", false), "dark");
});
test("public share routes remain accessible without entering a private workspace", () => {
  assert.ok(isPublicShareRoute("?shareToken=public-token"));
  assert.ok(isPublicShareRoute("?share=snapshot"));
  assert.equal(isPublicShareRoute("?language=ar"), false);
});
test("Arabic and Turkish catalogs cover static interface keys with no missing labels", () => {
  const check = JSON.parse(execFileSync(process.execPath, ["scripts/check-locales.mjs", "--check"], { encoding: "utf8" }));
  assert.deepEqual(check.missing, []);
  assert.ok(check.keys > 800);
  for (const key of ["Welcome to FSC", "Continue with current account", "Sign in with another account", "Financial Management", "Customer Statement", "Dark"]) {
    assert.ok(ar[key] && ar[key] !== key, key);
    assert.ok(tr[key] && tr[key] !== key, key);
  }
});
