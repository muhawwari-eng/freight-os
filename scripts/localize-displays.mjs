import fs from "node:fs";
import path from "node:path";
import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";
const traverse = traverseModule.default || traverseModule;
const files = ["src/App.jsx", ...["src/screens", "src/components"].flatMap((folder) => fs.readdirSync(folder).filter((file) => file.endsWith(".jsx")).map((file) => path.join(folder, file)))];
const properties = new Set(["status", "category", "priority", "invoiceType", "approvalStatus", "adjustmentKind", "purchaseType", "waitingFor"]);
const enumArrays = new Set(["operationStatuses", "operationPriorities", "waitingParties", "expenseCategories", "saleCategories", "purchaseCategories", "statusOptions", "kanbanStatuses", "containerTypes"]);
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
  const edits = [];
  traverse(ast, { JSXExpressionContainer(p) {
    if (p.parentPath.isJSXAttribute()) return;
    const n = p.node.expression;
    let translate = n.type === "MemberExpression" && properties.has(n.property.name);
    if (n.type === "LogicalExpression" && n.left.type === "MemberExpression" && properties.has(n.left.property.name)) translate = true;
    if (n.type === "MemberExpression" && n.property.name === "label" && ["column", "tab", "activeTab", "row"].includes(n.object.name)) translate = true;
    if (n.type === "CallExpression" && ["getShipmentPaymentStatus", "operationStatus", "getTaskStatus", "getPaymentStatusLabel"].includes(n.callee.name)) translate = true;
    if (p.parentPath.isJSXElement() && p.parentPath.node.openingElement.name.name === "option" && n.type === "Identifier") {
      const map = p.findParent((parent) => parent.isCallExpression() && parent.node.callee.type === "MemberExpression" && parent.node.callee.property.name === "map");
      translate = enumArrays.has(map?.node.callee.object.name) || map?.node.callee.object.type === "ArrayExpression" || ["status", "priority", "category", "method", "currency", "kind"].includes(n.name);
      if (translate && !p.parentPath.node.openingElement.attributes.some((a) => a.name?.name === "value")) {
        const end = p.parentPath.node.openingElement.end - 1;
        edits.push({ start: end, end, replacement: " value={" + n.name + "}" });
      }
    }
    if (translate) edits.push({ start: n.start, end: n.end, replacement: "t(" + source.slice(n.start, n.end) + ")" });
  }, JSXAttribute(p) {
    if (p.node.name.name !== "data-label" || p.node.value?.type !== "JSXExpressionContainer") return;
    const expression = p.node.value.expression;
    if (expression.type !== "CallExpression" || expression.callee.name !== "t" || expression.arguments[0]?.type !== "StringLiteral") return;
    const opening = p.parentPath.node;
    if (opening.attributes.some((a) => a.name?.name === "data-field")) return;
    const field = expression.arguments[0].value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    edits.push({ start: opening.end - 1, end: opening.end - 1, replacement: " data-field=" + JSON.stringify(field) });
  } });
  if (!edits.length) continue;
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) result = result.slice(0, edit.start) + edit.replacement + result.slice(edit.end);
  const relative = path.relative(path.dirname(file), "src/i18n/index.js").replaceAll("\\", "/");
  if (!/import \{ t \}/.test(source)) result = "import { t } from " + JSON.stringify(relative.startsWith(".") ? relative : "./" + relative) + ";\n" + result;
  fs.writeFileSync(file, result);
}
