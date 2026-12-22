import fs from "node:fs";
import path from "node:path";
import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";
const traverse = traverseModule.default || traverseModule;
for (const file of ["src/App.jsx", ...fs.readdirSync("src/screens").filter((file) => file.endsWith(".jsx")).map((file) => path.join("src/screens", file))]) {
  const source = fs.readFileSync(file, "utf8");
  const edits = [];
  traverse(parse(source, { sourceType: "module", plugins: ["jsx"] }), { CallExpression(p) {
    if (!["alert", "confirm"].includes(p.node.callee.name) || p.node.arguments[0]?.type !== "StringLiteral") return;
    const node = p.node.arguments[0];
    edits.push({ start: node.start, end: node.end, replacement: "t(" + JSON.stringify(node.value) + ")" });
  } });
  if (!edits.length) continue;
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) result = result.slice(0, edit.start) + edit.replacement + result.slice(edit.end);
  fs.writeFileSync(file, result);
}
