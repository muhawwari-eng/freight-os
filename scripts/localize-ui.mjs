import fs from "node:fs";
import path from "node:path";
import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";

const traverse = traverseModule.default || traverseModule;
const folders = ["src/screens", "src/components"];
const files = ["src/App.jsx", "src/Login.jsx", ...folders.flatMap((folder) => fs.readdirSync(folder).filter((file) => file.endsWith(".jsx")).map((file) => path.join(folder, file)))];
const phrases = new Set();
const apply = process.argv.includes("--apply");
const meaningful = (value) => /[a-zA-Z]{2}/.test(value) && !/^https?:|^[\w.+-]+@/.test(value);
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
  const edits = [];
  const put = (node, replacement) => edits.push({ start: node.start, end: node.end, replacement });
  traverse(ast, {
    JSXText(p) {
      const value = p.node.value.replace(/\s+/g, " ").trim();
      if (!meaningful(value)) return;
      phrases.add(value);
      const sameLine = !/[\r\n]/.test(p.node.value);
      const before = sameLine && /^\s/.test(p.node.value) ? " " : "";
      const after = sameLine && /\s$/.test(p.node.value) ? " " : "";
      put(p.node, before + "{t(" + JSON.stringify(value) + ")}" + after);
    },
    JSXAttribute(p) {
      if (!["label", "placeholder", "title", "aria-label", "data-label"].includes(p.node.name.name) || p.node.value?.type !== "StringLiteral") return;
      const value = p.node.value.value;
      if (!meaningful(value)) return;
      phrases.add(value);
      put(p.node.value, "{t(" + JSON.stringify(value) + ")}");
    },
    JSXExpressionContainer(p) {
      const expression = p.node.expression;
      if (expression.type !== "Identifier" || !["label", "title", "status", "mode"].includes(expression.name)) return;
      if (p.parentPath.isJSXAttribute() && p.parentPath.node.name.name !== "data-label") return;
      if (file.endsWith("PreferenceControls.jsx") || p.parentPath.node.openingElement?.name?.name === "option") return;
      put(expression, "t(" + expression.name + ")");
    },
    StringLiteral(p) {
      let branch = p;
      while (branch.parentPath?.isConditionalExpression() && ["consequent", "alternate"].includes(branch.key) || branch.parentPath?.isLogicalExpression() && branch.key === "right") branch = branch.parentPath;
      if (!branch.parentPath?.isJSXExpressionContainer()) return;
      if (branch.parentPath.parentPath?.isJSXAttribute() && !["label", "placeholder", "title", "aria-label"].includes(branch.parentPath.parentPath.node.name.name)) return;
      if (!meaningful(p.node.value)) return;
      phrases.add(p.node.value);
      put(p.node, "t(" + JSON.stringify(p.node.value) + ")");
    },
    JSXElement(p) {
      if (p.node.openingElement.name.name !== "option" || p.node.openingElement.attributes.some((a) => a.name?.name === "value")) return;
      const children = p.node.children.filter((n) => n.type !== "JSXText" || n.value.trim());
      if (children.length !== 1 || children[0].type !== "JSXText" || !meaningful(children[0].value)) return;
      const value = children[0].value.trim();
      // Option labels may change language; their persisted values must not.
      edits.push({ start: p.node.openingElement.end - 1, end: p.node.openingElement.end - 1, replacement: " value=" + JSON.stringify(value) });
    },
  });
  if (apply && edits.length) {
    let result = source;
    for (const edit of edits.sort((a, b) => b.start - a.start)) result = result.slice(0, edit.start) + edit.replacement + result.slice(edit.end);
    const relative = path.relative(path.dirname(file), "src/i18n/index.js").replaceAll("\\", "/");
    const importPath = relative.startsWith(".") ? relative : "./" + relative;
    if (!source.includes("import { t } from")) result = "import { t } from " + JSON.stringify(importPath) + ";\n" + result;
    fs.writeFileSync(file, result);
  }
}
console.log(JSON.stringify([...phrases].sort(), null, 2));
