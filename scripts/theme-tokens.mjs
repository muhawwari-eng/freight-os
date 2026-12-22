import fs from "node:fs";
import postcss from "postcss";

const file = "src/styles/fsc-workspace.css";
const css = postcss.parse(fs.readFileSync(file, "utf8"));
const accent = new Set(["#166a53", "#11573f", "#16735a", "#237553"]);
css.walkDecls((declaration) => {
  if (declaration.parent.selector === ".fscBrand img") return;
  if (declaration.value.includes("var(--")) return;
  declaration.value = declaration.value.replace(/#[a-f\d]{3,8}\b/gi, (color) => {
    const original = color.toLowerCase();
    let hex = original.slice(1);
    if (hex.length === 3) hex = [...hex].map((part) => part + part).join("");
    if (hex.length === 8) return `var(--shadow-color, ${color})`;
    const [r, g, b] = [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16));
    const light = (r + g + b) / 3;
    const red = r - g > 20 && r - b > 15;
    const amber = r - b > 28 && g - b > 15;
    const blue = b - r > 12;
    let token;
    if (accent.has(original)) token = "accent";
    else if (/border|outline|scrollbar/.test(declaration.prop)) token = light > 160 ? "line" : "accent";
    else if (/background/.test(declaration.prop)) {
      if (original === "#fff") token = "surface";
      else if (red) token = "danger-soft";
      else if (amber) token = "warning-soft";
      else if (blue) token = "info-soft";
      else token = [".shell", "body", ".loginPage"].includes(declaration.parent.selector) ? "canvas" : "surface-muted";
    } else if (original === "#fff") token = "on-accent";
    else if (red) token = "danger";
    else if (amber) token = "warning";
    else if (blue) token = "info";
    else token = light < 80 ? "ink" : "muted";
    return `var(--${token}, ${color})`;
  });
});
fs.writeFileSync(file, css.toString());
