// Prüft, ob der eingebettete Suchindex (wiki/index.html, SIDX) und der Netz-Graph (wiki/netz.html, G)
// zu den Daten in den Wiki-Seiten passen. Meldet fehlende oder veraltete Einträge.
// Aufruf: node scripts/wiki-data-check.mjs
import fs from "fs";
import path from "path";
import vm from "vm";

const dir = path.resolve(import.meta.dirname, "..", "wiki");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8").replace(/data:[a-z/+-]+;base64,[A-Za-z0-9+/=]+/g, "DATA");

// Wert einer Top-Level-Konstante (const NAME = [...] / {...}) aus einer Seite auslesen
function constant(html, name) {
  const m = new RegExp(`\\n(?:const|let|var) ${name}\\s*=\\s*`).exec(html);
  if (!m) throw new Error(`Konstante ${name} nicht gefunden`);
  let i = m.index + m[0].length;
  const start = i;
  let depth = 0;
  for (; i < html.length; i++) {
    const c = html[i];
    if (c === '"' || c === "'" || c === "`") { const q = c; for (i++; html[i] !== q; i++) if (html[i] === "\\") i++; }
    else if (c === "/" && html[i + 1] === "/") { while (html[i] !== "\n") i++; }
    else if (c === "/" && html[i + 1] === "*") { i = html.indexOf("*/", i) + 1; }
    else if ("[{(".includes(c)) depth++;
    else if ("]})".includes(c)) { depth--; if (depth === 0) { i++; break; } }
  }
  return vm.runInNewContext(`(${html.slice(start, i)})`, {});
}

const errors = [];
const warn = (m) => errors.push(m);

// ---- Suchindex ----
const idxHtml = read("index.html");
const sStart = idxHtml.indexOf("const SIDX = ") + "const SIDX = ".length;
const SIDX = JSON.parse(idxHtml.slice(sStart, idxHtml.indexOf("];", sStart) + 1));
const byKind = {};
for (const row of SIDX) (byKind[row[0]] ||= []).push(row);

// Quelle je Art: Seite, Konstante(n) und die Liste der erwarteten Kennungen
const kinds = {
  f: () => constant(read("fundorte.html"), "SITES").map((s) => s.id),
  s: () => constant(read("schiffe.html"), "SHIPS").map((s) => s.id),
  h: () => constant(read("holzarten.html"), "WOODS").map((s) => s.id),
  o: () => constant(read("ornamente.html"), "STYLES").map((s) => s.id),
  r: () => constant(read("fahrten.html"), "ROUTES").map((s) => s.id),
  z: () => constant(read("zeitstrahl.html"), "E").map((_, i) => "e" + i),
};
for (const [k, getIds] of Object.entries(kinds)) {
  let ids;
  try { ids = getIds(); } catch (e) { warn(`Suchindex ${k}: Quelle nicht lesbar (${e.message})`); continue; }
  const have = new Set((byKind[k] || []).map((r) => r[5]));
  const want = new Set(ids.map(String));
  const missing = [...want].filter((x) => !have.has(x)), stale = [...have].filter((x) => !want.has(x));
  if (missing.length) warn(`Suchindex ${k}: ${missing.length} Eintrag/Einträge fehlen: ${missing.slice(0, 6).join(", ")}`);
  if (stale.length) warn(`Suchindex ${k}: ${stale.length} veraltete Einträge: ${stale.slice(0, 6).join(", ")}`);
}

// ---- Werkzeug-Kacheln: jede Seite braucht eine Kachel, jede Kachel eine Seite ----
const toolUrls = [...idxHtml.matchAll(/\{id:"[^"]+", cat:"[^"]+", url:"([^"]+\.html)"/g)].map((m) => m[1]);
const pages = fs.readdirSync(dir).filter((f) => f.endsWith(".html") && !["index.html", "rueckmeldung.html", "anleitungen.html", "ueber.html"].includes(f));
for (const u of toolUrls) if (!fs.existsSync(path.join(dir, u))) warn(`Startseite: Kachel verweist auf fehlende Datei ${u}`);
for (const p of pages) if (!toolUrls.includes(p)) warn(`Startseite: keine Kachel für ${p}`);

// ---- Netz-Graph ----
const netHtml = read("netz.html");
const gStart = netHtml.indexOf("const G = ") + "const G = ".length;
const G = JSON.parse(netHtml.slice(gStart, netHtml.indexOf(";\n", gStart)));
const ids = new Set(G.nodes.map((n) => n.id));
for (const n of G.nodes) if (n.u && !fs.existsSync(path.join(dir, n.u.split("#")[0]))) warn(`Netz: Knoten ${n.id} verweist auf fehlende Datei ${n.u}`);
for (const [a, b] of G.edges) { if (!ids.has(a)) warn(`Netz: Kante mit unbekanntem Knoten ${a}`); if (!ids.has(b)) warn(`Netz: Kante mit unbekanntem Knoten ${b}`); }
const toolNodes = G.nodes.filter((n) => n.k === "tool").map((n) => n.u);
for (const p of pages) if (!toolNodes.includes(p) && p !== "netz.html") warn(`Netz: kein Werkzeug-Knoten für ${p}`);
const fundIds = new Set(G.nodes.filter((n) => n.k === "fund").map((n) => n.id.slice(2)));
try {
  const sites = constant(read("fundorte.html"), "SITES").map((s) => s.id);
  const miss = sites.filter((x) => !fundIds.has(x)), stale = [...fundIds].filter((x) => !sites.includes(x));
  if (miss.length) warn(`Netz: ${miss.length} Fundort(e) ohne Knoten: ${miss.slice(0, 6).join(", ")}`);
  if (stale.length) warn(`Netz: ${stale.length} veraltete Fundort-Knoten: ${stale.slice(0, 6).join(", ")}`);
} catch (e) { warn(`Netz: Fundorte nicht lesbar (${e.message})`); }

if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`OK: Suchindex (${SIDX.length} Einträge) und Netz-Graph (${G.nodes.length} Knoten, ${G.edges.length} Kanten) passen zu den Seiten`);
