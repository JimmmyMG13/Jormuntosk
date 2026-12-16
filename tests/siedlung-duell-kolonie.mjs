// Test für «Siedlung: Duell»: Kolonie-Inseln. Wer zuerst eine Kolonie gründet, bekommt die Insel (zwei Browserseiten, Loopback).
// Lokal:  PW_MODULES=/pfad/zu/node_modules node tests/siedlung-duell-kolonie.mjs
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";

const require = createRequire(process.env.PW_MODULES ? process.env.PW_MODULES.replace(/\/?$/, "/") : import.meta.url);
const { chromium } = require("playwright");
const root = path.resolve(import.meta.dirname, "..");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json" };
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split("?")[0].split("#")[0]);
  const f = path.join(root, p.endsWith("/") ? p + "index.html" : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": mime[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
}).listen(0);
const base = `http://localhost:${server.address().port}`;
const failures = [];
const check = (ok, msg) => { console.log(ok ? "ok    " : "FEHLER", msg); if (!ok) failures.push(msg); };

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 900, height: 650 } });
await ctx.route((u) => !u.href.startsWith(base) && !u.href.startsWith("data:") && !u.href.startsWith("blob:"), (r) => r.abort());
const errs = [];
async function open(name){
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(name + ": " + e.message));
  await p.goto(`${base}/spiel-mehrspieler-siedlung.html?net=lokal&name=${name}`); await p.waitForSelector("#dlHost", { timeout: 60000 });
  return p;
}
const A = await open("Alva"), B = await open("Bjarki");
await A.click("#dlHost"); await A.waitForSelector("#dlRoomCode");
await B.fill("#dlCode", (await A.textContent("#dlRoomCode")).trim()); await B.click("#dlJoin"); await B.waitForSelector("#dlRoomCode");
await A.waitForFunction(() => /Bjarki/.test(document.getElementById("duelLobby").textContent));
await A.click("#dlReady"); await B.waitForFunction(() => /bereit/.test(document.getElementById("duelLobby").textContent)); await B.click("#dlReady");
await Promise.all([A, B].map((p) => p.waitForFunction(() => window.__duelLobby.ui === "game", null, { timeout: 15000 })));
check(true, "Duell gestartet");

/* Kolonie-Inseln suchen (gleiche Welt auf beiden Seiten), je eine Landzelle */
const isl = await A.evaluate(() => {
  const S = window.__siedlung.state(), N = Math.sqrt(S.isl.length), out = [];
  for (let L = 0; L < S.islSize.length && out.length < 3; L++) {
    if (L === S.homeIsl || L === S.enemyIsl || !(S.islSize[L] >= 25)) continue;
    const i = S.isl.findIndex((v) => v === L); out.push({ L, x: i % N, y: Math.floor(i / N) });
  }
  return out;
});
check(isl.length === 3, "Drei Kolonie-Inseln gefunden: " + isl.map((i) => i.L).join(", "));
const why = (p, c) => p.evaluate((c) => window.__siedlung.check("barracks", c.x, c.y).why || "", c);
check(!/zuerst besiedelt/.test(await why(B, isl[0])), "Vor der Gründung: Insel frei");

/* 1. Alva gründet zuerst */
await A.evaluate((L) => window.__siedlung.duelClaim(L), isl[0].L);
await B.waitForFunction((L) => { const c = window.__siedlung.state().claims; return c && c[L] && c[L].by === "peer"; }, isl[0].L, { timeout: 10000 });
const wB = await why(B, isl[0]);
check(/Alva hat diese Insel zuerst besiedelt/.test(wB), "Bjarki darf dort nicht mehr bauen: " + wB);
check(!/zuerst besiedelt/.test(await why(A, isl[0])), "Alva darf dort weiter bauen");
await B.evaluate((L) => window.__siedlung.duelClaim(L), isl[0].L);
check(await B.evaluate((L) => window.__siedlung.state().claims[L].by === "peer", isl[0].L), "Bjarki kann die Insel nicht nachträglich beanspruchen");

/* 2. Gleichzeitig mit gleicher Zeit: der Gastgeber (Alva) gewinnt */
await Promise.all([A.evaluate((L) => window.__siedlung.duelClaim(L, 1000), isl[1].L), B.evaluate((L) => window.__siedlung.duelClaim(L, 1000), isl[1].L)]);
await B.waitForFunction((L) => window.__siedlung.state().claims[L].by === "peer", isl[1].L, { timeout: 10000 });
await A.waitForTimeout(1000);
check(await A.evaluate((L) => window.__siedlung.state().claims[L].by === "me", isl[1].L), "Gleichstand: Gastgeber bekommt die Insel, beide sehen dasselbe");

/* 3. Fast gleichzeitig: die frühere Gründung gewinnt (hier Bjarki) */
await Promise.all([A.evaluate((L) => window.__siedlung.duelClaim(L, 2000), isl[2].L), B.evaluate((L) => window.__siedlung.duelClaim(L, 1500), isl[2].L)]);
await A.waitForFunction((L) => window.__siedlung.state().claims[L].by === "peer", isl[2].L, { timeout: 10000 });
await B.waitForTimeout(1000);
check(await B.evaluate((L) => window.__siedlung.state().claims[L].by === "me", isl[2].L), "Frühere Gründung gewinnt (Bjarki), beide sehen dasselbe");
check(/Bjarki hat diese Insel zuerst besiedelt/.test(await why(A, isl[2])), "Alva darf auf Bjarkis Insel nicht bauen");

check(errs.length === 0, "Keine Skriptfehler" + (errs.length ? ": " + errs.join(" | ") : ""));
await browser.close();
server.close();
if (failures.length) { console.log(`\n${failures.length} Fehler.`); process.exit(1); }
console.log("\nAlles in Ordnung.");
process.exit(0);
