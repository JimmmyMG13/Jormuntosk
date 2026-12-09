// End-to-End-Test des Handwerker-Wikis (Playwright, Chromium).
// Lokal:  PW_MODULES=/pfad/zu/node_modules node tests/e2e.mjs      (oder: npm i --no-save playwright)
// Alle Anfragen ausserhalb von localhost werden blockiert: Das Wiki muss ohne Internet funktionieren.
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";

const require = createRequire(process.env.PW_MODULES ? process.env.PW_MODULES.replace(/\/?$/, "/") : import.meta.url);
const { chromium } = require("playwright");

const root = path.resolve(import.meta.dirname, "..");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2" };
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split("?")[0].split("#")[0]);
  const f = path.join(root, p.endsWith("/") ? p + "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const browser = await chromium.launch();
const failures = [];
const check = (ok, msg) => { if (!ok) { failures.push(msg); console.log("FEHLER:", msg); } };

async function newPage() {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1100, height: 800 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("requestfailed", (r) => { if (r.url().startsWith(base)) errs.push("Anfrage fehlgeschlagen: " + r.url()); });
  page.on("response", (r) => { if (r.url().startsWith(base) && r.status() >= 400) errs.push(`HTTP ${r.status()}: ${r.url()}`); });
  await page.route((u) => !u.href.startsWith(base) && !u.href.startsWith("data:") && !u.href.startsWith("blob:"), (r) => r.abort());
  return { ctx, page, errs };
}

// 1. Jede Wiki-Seite: lädt ohne Fehler, hat die Leiste, alle Wiki-Links zeigen auf vorhandene Dateien
const pages = fs.readdirSync(path.join(root, "wiki")).filter((f) => f.endsWith(".html")).sort();
for (const f of pages) {
  const { ctx, page, errs } = await newPage();
  await page.goto(`${base}/wiki/${f}`, { waitUntil: "load" });
  await page.waitForTimeout(500);
  check(await page.locator("#wikibar").count() === 1, `${f}: Leiste fehlt`);
  check(await page.locator("#wikiPrint").count() === 1, `${f}: Knopf Drucken fehlt`);
  const hrefs = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).filter((h) => /\.html/.test(h) && !/^https?:/.test(h)));
  for (const h of new Set(hrefs.map((x) => x.split("#")[0]))) check(fs.existsSync(path.join(root, "wiki", h)), `${f}: toter Link ${h}`);
  errs.forEach((e) => check(false, `${f}: ${e}`));
  await ctx.close();
}
console.log(`${pages.length} Seiten geprüft`);

// 2. Sprache und Hell-Modus bleiben beim Seitenwechsel erhalten, Glossar-Popup, Druck-Knopf
{
  const { ctx, page, errs } = await newPage();
  await page.goto(`${base}/wiki/index.html#en-hell`);
  await page.waitForTimeout(600);
  await page.locator('a[href^="zeitstrahl.html"]').first().click();
  await page.waitForTimeout(700);
  check(await page.evaluate(() => document.documentElement.lang) === "en", "Sprache geht beim Seitenwechsel verloren");
  check(await page.evaluate(() => document.documentElement.classList.contains("wk-light")), "Hell-Modus geht beim Seitenwechsel verloren");
  await page.goto(`${base}/wiki/runen.html`);
  await page.waitForTimeout(600);
  if (await page.locator(".wk-gl").count()) { await page.locator(".wk-gl").first().click(); check(await page.locator(".wk-pop").count() === 1, "Glossar-Popup erscheint nicht"); }
  await page.evaluate(() => { window.__p = 0; window.print = () => { window.__p++; }; });
  await page.click("#wikiPrint");
  check(await page.evaluate(() => window.__p) === 1, "Knopf Drucken löst den Druck nicht aus");
  errs.forEach((e) => check(false, `Sprache/Theme: ${e}`));
  await ctx.close();
}

// 3. Exporte: Download-Knöpfe liefern Dateien (ohne Internet, mit lokalen PDF-Bibliotheken)
const exportsTest = {
  schnittmuster: ["dlPdf", "dlSvg"], ruderkiste: ["exPdf", "exTpl"], rundschild: ["dlPdf"], runen: ["dlPdf", "dlSvg"], masse: ["dlRuler"],
  loeffel: ["dlPdf"], messer: ["dlPdf"], waffen: ["dlPdf"], namen: ["dlPdf"], zeitstrahl: ["dlPdf"], glossar: ["dlPdf"], banner: ["dlPdf"],
  lagerplaner: ["btnPdfA4", "btnPdfA3"], holzarten: ["btnPdf"], schiffe: ["dlPdfA3", "dlPdfA4"], fundorte: ["btnPdf"],
};
for (const [name, ids] of Object.entries(exportsTest)) {
  const { ctx, page, errs } = await newPage();
  await page.goto(`${base}/wiki/${name}.html`);
  await page.waitForTimeout(800);
  if (name === "lagerplaner") await page.click("#btnSample");
  for (const id of ids) {
    const loc = page.locator("#" + id);
    if (!(await loc.count()) || !(await loc.isVisible())) { check(false, `${name}: Knopf #${id} nicht sichtbar`); continue; }
    const dl = page.waitForEvent("download", { timeout: 45000 }).catch(() => null);
    await loc.click();
    const d = await dl;
    check(!!d, `${name}: #${id} liefert keinen Download`);
    if (d) { const size = fs.statSync(await d.path()).size; check(size > 1000, `${name}: #${id} Datei zu klein (${size} B)`); }
  }
  errs.forEach((e) => check(false, `${name}: ${e}`));
  await ctx.close();
}
console.log(`${Object.keys(exportsTest).length} Werkzeuge mit Exporten geprüft`);

// 4. Rundgang und Rückmeldung (ohne Internet)
{
  const { ctx, page, errs } = await newPage();
  await page.goto(`${base}/wiki/schnittmuster.html`);
  await page.waitForTimeout(800);
  await page.click("#wikiHelp");
  await page.waitForSelector(".wk-tour-card", { timeout: 5000 }).catch(() => {});
  check((await page.locator(".wk-tour-card").count()) === 1, "Rundgang startet nicht");
  for (let i = 0; i < 20 && (await page.locator(".wk-tour-card").count()); i++) await page.click(".wk-tour-next");
  check((await page.locator(".wk-tour-card").count()) === 0, "Rundgang endet nicht");
  await page.goto(`${base}/wiki/rueckmeldung.html#runen`);
  await page.waitForTimeout(500);
  await page.fill("#text", "Test");
  await page.click("button[type=submit]");
  await page.waitForTimeout(1500);
  check(await page.evaluate(() => !document.getElementById("out").hidden || !document.getElementById("done").hidden), "Rückmeldung zeigt weder Erfolg noch E-Mail-Ausweg");
  errs.forEach((e) => check(false, `Rundgang/Rückmeldung: ${e}`));
  await ctx.close();
}

// 5. Überraschungen: Konami-Code, Logo-Klicks, Wort-Eingabe
{
  const { ctx, page, errs } = await newPage();
  await page.goto(`${base}/wiki/masse.html`);
  await page.waitForTimeout(2000);
  for (const k of ["ArrowUp","ArrowUp","ArrowDown","ArrowDown","ArrowLeft","ArrowRight","ArrowLeft","ArrowRight","b","a"]) await page.keyboard.press(k);
  await page.waitForTimeout(500);
  check((await page.locator(".wk-raven").count()) > 0, "Konami-Code: keine Raben");
  await page.keyboard.type("thor");
  await page.waitForTimeout(200);
  check((await page.locator(".wk-flash").count()) === 1, "Wort «thor»: kein Blitz");
  errs.forEach((e) => check(false, `Überraschungen: ${e}`));
  await ctx.close();
}

// 6. Ragnarök-Theme: 10 schnelle Klicks auf Hell/Dunkel, danach zurück
{
  const { ctx, page, errs } = await newPage();
  await page.goto(`${base}/wiki/masse.html`);
  await page.waitForTimeout(1500);
  for (let i = 0; i < 10; i++) await page.click("#wikiTheme");
  check(await page.evaluate(() => document.documentElement.classList.contains("wk-rag")), "Ragnarök-Theme startet nicht");
  await page.reload();
  await page.waitForTimeout(1500);
  check(await page.evaluate(() => document.documentElement.classList.contains("wk-rag")), "Ragnarök-Theme bleibt nach Reload nicht erhalten");
  await page.click("#wikiTheme");
  check(await page.evaluate(() => !document.documentElement.classList.contains("wk-rag")), "Ragnarök-Theme lässt sich nicht beenden");
  errs.forEach((e) => check(false, `Ragnarök: ${e}`));
  await ctx.close();
}

await browser.close();
server.close();
if (failures.length) { console.error(`\n${failures.length} Fehler`); process.exit(1); }
console.log("Alles in Ordnung.");
