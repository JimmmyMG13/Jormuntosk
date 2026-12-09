// Prüft lokale Links (href/src) in allen HTML-Dateien und die Syntax der JS-Dateien.
// Aufruf: node scripts/linkcheck.mjs
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const root = path.resolve(import.meta.dirname, "..");
const skip = new Set([".git", "node_modules", ".github"]);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  skip.has(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(root);
const errors = [];

for (const f of files.filter((x) => x.endsWith(".html"))) {
  // base64-Daten ausblenden, damit die Suche schnell bleibt
  const src = fs.readFileSync(f, "utf8").replace(/data:[a-z/+.-]+;base64,[A-Za-z0-9+/=]+/g, "DATA");
  for (const m of src.matchAll(/\b(?:href|src)=["']([^"'#?]+)(?:[?#][^"']*)?["']/g)) {
    const link = m[1];
    if (/^(https?:|mailto:|tel:|javascript:|data:|blob:)/.test(link) || link === "DATA" || link.includes("${")) continue;
    const target = path.resolve(path.dirname(f), link);
    if (!fs.existsSync(target)) errors.push(`${path.relative(root, f)}: toter Link ${link}`);
  }
}
for (const f of files.filter((x) => /\.(js|mjs)$/.test(x))) {
  try { execFileSync("node", ["--check", f], { stdio: "pipe" }); }
  catch (e) { errors.push(`${path.relative(root, f)}: Syntaxfehler`); }
}
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`OK: ${files.filter((x) => x.endsWith(".html")).length} HTML-Dateien geprüft`);
