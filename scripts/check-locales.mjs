import fs from "node:fs";
import path from "node:path";
import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";
import { ar, tr } from "../src/i18n/catalog.js";
const traverse = traverseModule.default || traverseModule;
const keys = new Set();
function scan(folder) {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) { if (entry.name !== "i18n") scan(file); continue; }
    if (!/\.[jt]sx?$/.test(file)) continue;
    const ast = parse(fs.readFileSync(file, "utf8"), { sourceType: "module", plugins: ["jsx"] });
    traverse(ast, { CallExpression(p) { if (p.node.callee.type === "Identifier" && p.node.callee.name === "t" && p.node.arguments[0]?.type === "StringLiteral") keys.add(p.node.arguments[0].value); } });
  }
}
scan("src");
const technical = new Set(["FSC", "FSC Logistics", "LOGISTICS", "USD", "EUR", "TRY", "VAT", "UTC", "PDF", "Excel", "FCL", "CBM", "POL", "POD", "ETD", "ETA", "Europe/Istanbul", "TRY/USD", "shipment-documents", "PIN", "e.g. MSDU7696924"]);
const missing = [...keys].filter((key) => !technical.has(key) && (!ar[key] || !tr[key])).sort();
console.log(JSON.stringify({ keys: keys.size, missing }, null, 2));
if (process.argv.includes("--check") && missing.length) process.exitCode = 1;
