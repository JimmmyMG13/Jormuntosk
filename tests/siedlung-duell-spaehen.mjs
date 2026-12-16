// Test für «Siedlung: Duell», Etappe 4: Spähen (Geisterschiffe, Gebäude-Umrisse). Zwei Browserseiten über Loopback (?net=lokal).
// Lokal:  PW_MODULES=/pfad/zu/node_modules node tests/siedlung-duell-spaehen.mjs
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
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(name + ": " + e.message));
  await p.goto(`${base}/spiel-mehrspieler-siedlung.html?net=lokal&name=${name}`);
  await p.waitForSelector("#dlHost", { timeout: 60000 });
  return p;
}
const A = await open("Alva"), B = await open("Bjarki");
await A.click("#dlHost"); await A.waitForSelector("#dlRoomCode");
await B.fill("#dlCode", (await A.textContent("#dlRoomCode")).trim()); await B.click("#dlJoin"); await B.waitForSelector("#dlRoomCode");
await A.waitForFunction(() => /Bjarki/.test(document.getElementById("duelLobby").textContent));
await A.click("#dlReady"); await B.waitForFunction(() => /bereit/.test(document.getElementById("duelLobby").textContent)); await B.click("#dlReady");
await Promise.all([A, B].map((p) => p.waitForFunction(() => window.__duelLobby.ui === "game", null, { timeout: 15000 })));
check(true, "Duell gestartet (Alva West, Bjarki Ost)");

/* ---------- Sichtkreise und Gebäudeliste kommen an ---------- */
await A.waitForFunction(() => { const g = window.__siedlung.duelGhosts(); return g.peerSight.length > 0 && g.blds.length > 0; }, null, { timeout: 15000 });
const g1 = await A.evaluate(() => ({ g: window.__siedlung.duelGhosts(), enemyHq: window.__siedlung.state().homeC[1] }));
const hqC = g1.g.peerSight.find((c) => c[2] === 30);
check(!!hqC && Math.hypot(hqC[0] - g1.enemyHq.x, hqC[1] - g1.enemyHq.y) < 4, "Sichtkreis des gegnerischen Langhauses kommt an: " + JSON.stringify(hqC));
const ghq = g1.g.blds.find((b) => b.type === "hq");
check(!!ghq && ghq.x > 100 && !ghq.visible, "Gegnerisches Langhaus als Umriss bekannt, aber im Nebel unsichtbar");

/* Bjarki baut: neue Gebäudeliste kommt an */
const placed = await B.evaluate(() => {
  const A = window.__siedlung, S = A.state(), hq = S.b[0];
  for (let r = 4; r < 14; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = hq.x + dx, y = hq.y + dy; if (A.check("barracks", x, y).ok) { A.place("barracks", x, y); return [x, y]; } }
  return null;
});
check(!!placed, "Bjarki setzt eine Kaserne " + JSON.stringify(placed));
await A.waitForFunction((p) => window.__siedlung.duelGhosts().blds.some((b) => b.type === "barracks" && b.x === p[0] && b.y === p[1]), placed, { timeout: 15000 });
check(true, "Alva kennt die neue Kaserne (Meldung höchstens alle 5 s)");
await A.evaluate(() => { const S = window.__siedlung.state(); S.seen.fill(1); S.fogDirty = true; });
await A.waitForFunction(() => window.__siedlung.duelGhosts().blds.filter((b) => b.visible).length >= 2, null, { timeout: 30000 });
check(true, "Nach dem Erkunden: Umrisse von Langhaus und Kaserne sichtbar");

/* ---------- Geisterschiff ---------- */
let msgs = 0;
await A.exposeFunction("__countShips", () => { msgs++; });
await A.evaluate(() => window.__duelLobby.net.on("msg:ships", () => window.__countShips()));
// Bjarki: Schiff weit weg von Alvas Sicht (Osten) – es darf nichts gesendet werden
const far = await B.evaluate(() => {
  const A = window.__siedlung, S = A.state(), N = A.N;
  for (let x = N - 4; x > 150; x--) { const i = 100 * N + x; if (S.ocean[i]) { const sh = A.spawnShip(i); sh.mode = "manual"; sh.q = []; return [x, 100]; } }
  return null;
});
await A.waitForTimeout(5000);
check(!!far && msgs === 0, `Schiff ausserhalb von Alvas Sicht ${JSON.stringify(far)}: keine Meldung (${msgs})`);
// Bjarki: Schiff in die Nähe von Alvas Langhaus
const near = await B.evaluate(() => {
  const A = window.__siedlung, S = A.state(), N = A.N, c = S.homeC[0];
  let best = -1, bd = 1e9;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if (!S.ocean[i]) continue; const d = Math.hypot(x - c.x, y - c.y); if (d < 24 && d > 12 && d < bd) { bd = d; best = i; } }
  const sh = S.ships[S.ships.length - 1]; sh.x = (best % N) + 0.5; sh.z = ((best / N) | 0) + 0.5; sh.cur = best; sh.path = []; sh.q = [];
  return [sh.x, sh.z, Math.round(bd)];
});
await A.waitForFunction(() => window.__siedlung.duelGhosts().ships.some((s) => s.visible), null, { timeout: 10000 });
const gs = await A.evaluate(() => window.__siedlung.duelGhosts().ships);
check(gs.length === 1 && Math.hypot(gs[0].x - near[0], gs[0].z - near[1]) < 3, `Geisterschiff erscheint bei Alva ${JSON.stringify(near)} → ${JSON.stringify(gs.map((s) => [Math.round(s.x), Math.round(s.z)]))}`);
const n1 = msgs; await A.waitForTimeout(4100);
check(msgs - n1 >= 1 && msgs - n1 <= 3, `Positionen höchstens alle 2 s (${msgs - n1} Meldungen in 4 s)`);
// Schiff fährt wieder weg: Geisterschiff verschwindet
await B.evaluate((f) => { const A = window.__siedlung, S = A.state(), N = A.N, sh = S.ships[S.ships.length - 1]; sh.x = f[0] + 0.5; sh.z = f[1] + 0.5; sh.cur = f[1] * N + f[0]; }, far);
await A.waitForFunction(() => window.__siedlung.duelGhosts().ships.length === 0, null, { timeout: 10000 });
check(true, "Schiff verlässt Alvas Sicht: Geisterschiff verschwindet");
const n2 = msgs; await A.waitForTimeout(4500);
check(msgs === n2, "Danach keine weiteren Meldungen");

/* Bild zur Kontrolle (nicht ausgewertet) */
if (process.env.SHOT) {
  await B.evaluate((n) => { const A = window.__siedlung, S = A.state(), N = A.N, sh = S.ships[S.ships.length - 1]; sh.x = n[0]; sh.z = n[1]; sh.cur = Math.floor(n[1]) * N + Math.floor(n[0]); }, near);
  await A.waitForFunction(() => window.__siedlung.duelGhosts().ships.some((s) => s.visible), null, { timeout: 10000 });
  await A.evaluate(() => { const A = window.__siedlung, g = A.duelGhosts().ships[0]; A.cam.tx = g.x - 4; A.cam.tz = g.z; A.cam.dist = 18; });
  await A.waitForTimeout(2500); await A.screenshot({ path: process.env.SHOT + "/geisterschiff.png" });
  await A.evaluate(() => { const A = window.__siedlung, S = A.state(), c = S.homeC[1]; A.cam.tx = c.x; A.cam.tz = c.y + 2; A.cam.dist = 20; });
  await A.waitForTimeout(2000); await A.screenshot({ path: process.env.SHOT + "/umrisse.png" });
}

check(errs.length === 0, "Keine Skriptfehler" + (errs.length ? ": " + errs.join(" | ") : ""));
await browser.close();
server.close();
if (failures.length) { console.log(`\n${failures.length} Fehler.`); process.exit(1); }
console.log("\nAlles in Ordnung.");
process.exit(0);
