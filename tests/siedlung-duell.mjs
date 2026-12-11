// Test für «Siedlung: Duell» (spiel-mehrspieler-siedlung.html), Etappe 0 und 1 (Playwright, Chromium).
// Lokal:  PW_MODULES=/pfad/zu/node_modules node tests/siedlung-duell.mjs      (oder: npm i --no-save playwright)
// Prüft: eigener Titel, kein Speichern, Einzelspiel-Speicherstand bleibt unberührt,
// Überfall aus einer Beschreibung (spawnRaid(desc)), Ergebnis-Objekt raid_result, Beute-Gutschrift bei Heimkehr.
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

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const failures = [];
const check = (ok, msg) => { console.log(ok ? "ok    " : "FEHLER", msg); if (!ok) failures.push(msg); };

const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
await page.route((u) => !u.href.startsWith(base) && !u.href.startsWith("data:") && !u.href.startsWith("blob:"), (r) => r.abort());
// Ein Speicherstand des Einzelspiels liegt schon im Browser: Er darf weder gelesen noch verändert werden.
const SINGLE = '{"v":4,"marker":"einzelspiel"}';
await page.addInitScript((v) => { if (!sessionStorage.getItem("init")) { sessionStorage.setItem("init", "1"); localStorage.setItem("siedlung-save-v4", v); } }, SINGLE);
await page.goto(base + "/spiel-mehrspieler-siedlung.html?net=lokal&name=Test");
await page.waitForFunction(() => window.__siedlung && window.__siedlung.state() && window.__siedlung.state().b[0], null, { timeout: 60000 });

/* ---------- Etappe 0 ---------- */
check((await page.title()).startsWith("Siedlung: Duell"), "Titel «Siedlung: Duell»");
check(await page.evaluate(() => window.__siedlung.duel === true), "Duell-Kennung in window.__siedlung");
await page.evaluate(() => { window.__siedlung.step(5); window.__siedlung.saveGame(); window.dispatchEvent(new Event("pagehide")); });
check(await page.evaluate(() => localStorage.getItem("siedlung-save-v4")) === SINGLE, "Speicherstand des Einzelspiels (siedlung-save-v4) unverändert");
check(await page.evaluate(() => localStorage.getItem("siedlung-duell-v1")) === null, "Im Duell wird nicht gespeichert (siedlung-duell-v1 leer)");
check(await page.evaluate(() => window.__siedlung.loadGame()) === false, "loadGame lädt nichts");
await page.evaluate(() => document.getElementById("menuBtn").click());
check(await page.evaluate(() => !document.getElementById("mRaid") && !!document.getElementById("mBack")), "Menü ohne Plünderer-Knopf");
await page.evaluate(() => document.getElementById("mBack").click());

/* ---------- Etappe 1: Beschreibung erzeugen ---------- */
const desc = await page.evaluate(() => { const S = window.__siedlung.state(); S.raid = "mittel"; const d = window.__siedlung.makeRaidDesc(); S.raid = "aus"; return d; });
check(!!desc && desc.n > 0 && desc.armed === 0 && desc.from >= 0 && desc.target && desc.target.b >= 0 && desc.target.sea >= 0, "makeRaidDesc liefert {n, armed, from, target}: " + JSON.stringify(desc));
check(await page.evaluate(() => window.__siedlung.spawnRaid({ n: 3, armed: 0, target: { b: 99999, sea: 0 } })) === false, "spawnRaid mit ungültigem Ziel startet nichts");

/* ---------- Überfall aus einer Beschreibung (von aussen, 4 Plünderer, 2 gerüstet) ---------- */
const res = await page.evaluate((d) => {
  const A = window.__siedlung, S = A.state();
  const seen = []; A.onRaidResult((r) => seen.push(r));
  const ok = A.spawnRaid(Object.assign({}, d, { n: 4, armed: 2, id: "gegner-1", ext: true }));
  const R = S.rd, info = { ok, id: R && R.id, n: R && R.n, armed: R && R.armed, ext: R && R.ext };
  let hp = null;
  for (let s = 0; s < 1000 && S.rd; s += 2) {
    A.step(2);
    if (hp === null && S.rd && S.rd.units.length) hp = S.rd.units.map((u) => ({ hp: u.hp, armor: !!u.armor }));
  }
  return { info, hp, ended: !S.rd, result: A.raidResult(), hooks: seen.length };
}, desc);
check(res.info.ok && res.info.id === "gegner-1" && res.info.n === 4 && res.info.armed === 2 && res.info.ext, "spawnRaid(desc) übernimmt n, armed, id, ext: " + JSON.stringify(res.info));
check(!!res.hp && res.hp.length === 4 && res.hp.filter((u) => u.armor).length === 2, "Bei der Landung 4 Plünderer, davon 2 gerüstet");
check(!!res.hp && res.hp.filter((u) => u.armor).every((u) => u.hp > 3) && res.hp.filter((u) => !u.armor).every((u) => u.hp <= 3), "Gerüstete Plünderer haben mehr Lebenspunkte");
check(res.ended, "Überfall ist zu Ende");
const r = res.result || {};
console.log("       raid_result:", JSON.stringify(r));
check(r.type === "raid_result" && r.id === "gegner-1" && r.n === 4 && r.armed === 2, "raid_result mit Kennung, Anzahl und Rüstung");
check(r.survivors >= 0 && r.survivors <= 4 && r.survivorsArmed <= Math.min(2, r.survivors), "Überlebende plausibel");
check(r.loot && typeof r.loot === "object" && Object.values(r.loot).reduce((a, c) => a + c, 0) === r.stolen, "Beute je Gut ergibt die Summe «stolen»");
check(Array.isArray(r.damaged) && typeof r.fallen === "number" && typeof r.killed === "number", "Schäden, Gefallene, Getötete im Ergebnis");
check(res.hooks === 1, "onRaidResult wird genau einmal aufgerufen");

/* ---------- Überfall gegen eine Kaserne mit Kriegern: Kampf, Ergebnis mit Gefallenen/Getöteten ---------- */
const fight = await page.evaluate((d) => {
  const A = window.__siedlung, S = A.state(), hq = S.b[0];
  let spot = null;
  for (let r = 4; r < 14 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
    const x = hq.x + dx, y = hq.y + dy; if (A.check("barracks", x, y).ok) spot = [x, y];
  }
  if (!spot) return { spot: null };
  A.place("barracks", spot[0], spot[1]);
  const k = S.b[S.b.length - 1];
  for (const g of A.GOODS) k.got[g] = k.need[g] || 0;
  for (let i = 0; i < 40 && k.status !== "done"; i++) A.step(1);
  if (k.status !== "done") return { spot, done: false };
  k.war = 8; k.arm = 0;
  const ok = A.spawnRaid(Object.assign({}, d, { n: 3, armed: 0, id: "gegner-2", ext: true }));
  let defs = 0;
  for (let s = 0; s < 1000 && S.rd; s += 2) { A.step(2); if (S.rd) defs = Math.max(defs, S.rd.defs.length); }
  return { spot, done: true, ok, defs, ended: !S.rd, result: A.raidResult(), war: k.war };
}, desc);
if (!fight.spot || !fight.done) check(false, "Kaserne für den Kampftest konnte nicht gebaut werden: " + JSON.stringify(fight));
else {
  const f = fight.result || {};
  console.log("       raid_result (Kampf):", JSON.stringify(f));
  check(fight.ok && fight.defs > 0, "Krieger rücken gegen den Überfall aus (" + fight.defs + ")");
  check(fight.ended && f.id === "gegner-2", "Kampf-Überfall endet mit Ergebnis");
  check(f.killed + f.survivors === 3, "Getötete + Überlebende = 3 Plünderer");
  check(f.survivors > 0 || f.stolen === 0, "Ohne Überlebende keine Beute");
  check(fight.war === 8 - f.fallen, "Gefallene Krieger werden von der Kaserne abgezogen");
}

/* ---------- Computer-Plünderer: spawnRaid() ohne Beschreibung, Abbruch liefert Ergebnis ---------- */
const cpu = await page.evaluate(() => {
  const A = window.__siedlung, S = A.state();
  const off = A.spawnRaid() === false && A.makeRaidDesc() === null; S.raid = "mittel";
  const ok = off && A.spawnRaid(); const id = S.rd && S.rd.id, ext = S.rd && S.rd.ext; S.raid = "aus";
  A.raidEnd(true);
  return { ok, id, ext, res: A.raidResult(), rd: S.rd };
});
check(cpu.ok && cpu.ext === false && cpu.rd === null, "Computer-Plünderer im Duell aus; zum Testen eingeschaltet starten sie über makeRaidDesc()");
check(cpu.res && cpu.res.id === cpu.id && cpu.res.why === "abort" && cpu.res.landed === false && cpu.res.survivors === cpu.res.n, "Abbruch vor der Landung: alle überleben, keine Beute");

/* ---------- Beute-Gutschrift bei Heimkehr ---------- */
const loot = await page.evaluate(() => {
  const A = window.__siedlung, st = A.state().b[0].stock, h0 = st.holz, e0 = st.eisen;
  A.expectLoot("schiff-7", { holz: 5, eisen: 2, quatsch: 9 });
  const n1 = A.shipHome("schiff-7"), h1 = st.holz, e1 = st.eisen, n2 = A.shipHome("schiff-7");
  return { n1, n2, dh: h1 - h0, de: e1 - e0 };
});
check(loot.n1 === 7 && loot.dh === 5 && loot.de === 2, "Beute wird bei Heimkehr gutgeschrieben (unbekannte Güter ignoriert)");
check(loot.n2 === 0, "Beute wird nur einmal gutgeschrieben");

check(errs.length === 0, "Keine Skriptfehler" + (errs.length ? ": " + errs.join(" | ") : ""));

await browser.close();
server.close();
if (failures.length) { console.log(`\n${failures.length} Fehler.`); process.exit(1); }
console.log("\nAlles in Ordnung.");
