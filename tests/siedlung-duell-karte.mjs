// Test für «Siedlung: Duell», Etappe 3: Duell-Karte und Duell-Regeln (Playwright, Chromium).
// Lokal:  PW_MODULES=/pfad/zu/node_modules node tests/siedlung-duell-karte.mjs
// Prüft über mehrere Startwerte: zwei getrennte, ähnlich grosse Startinseln, beide Seiten erzeugen dieselbe Welt,
// Erz und Kohle auf beiden Startinseln, Bauverbot auf der Gegnerinsel, 1× ohne Pause, keine Computer-Plünderer.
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
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.route((u) => !u.href.startsWith(base) && !u.href.startsWith("data:") && !u.href.startsWith("blob:"), (r) => r.abort());
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base + "/spiel-mehrspieler-siedlung.html?net=lokal&name=Test");
await page.waitForFunction(() => window.__siedlung && window.__siedlung.state() && window.__siedlung.state().b[0], null, { timeout: 60000 });

/* ---------- Karten über mehrere Startwerte ---------- */
const seeds = [1, 77, 4242, 20261, 123456, 3353724939, 987654321, 55555];
const rows = await page.evaluate((seeds) => {
  const A = window.__siedlung, N = A.N, out = [];
  const fp = (S) => {   // Fingerabdruck der Welt (Höhen, Bäume, Felsen, Vorkommen, Höhlen)
    let h = 0; const mix = (v) => { h = (Math.imul(h ^ (v | 0), 16777619) + 0x9e3779b9) | 0; };
    for (let i = 0; i < S.hv.length; i += 7) mix(Math.round(S.hv[i] * 1000));
    S.trees.forEach((t) => t && (mix(t.x), mix(t.y))); S.rocks.forEach((r) => r && (mix(r.x), mix(r.y), mix(r.k.length)));
    for (let i = 0; i < S.depK.length; i++) if (S.depK[i]) { mix(i); mix(S.depK[i]); mix(S.depA[i]); }
    S.caves.forEach((c) => (mix(c.x), mix(c.y)));
    return h;
  };
  for (const seed of seeds) {
    const r = {};
    for (const side of [0, 1]) {
      A.genWorld(seed, side); const S = A.state();
      const hq = S.b[0], isl = S.isl[hq.y * N + hq.x];
      const ore = (L, k) => { let n = 0; for (let i = 0; i < N * N; i++) if (S.isl[i] === L && S.depK[i] && S.depK[i] === k) n++; return n; };
      const kinds = [...new Set(Array.from(S.depK).filter(Boolean))];
      r[side] = { seed: S.seed, fp: fp(S), homes: S.homes.slice(), sizes: S.homes.map((L) => S.islSize[L]), hqIsl: isl, homeIsl: S.homeIsl, enemyIsl: S.enemyIsl,
        hq: [hq.x, hq.y], dist: Math.hypot(S.homeC[0].x - S.homeC[1].x, S.homeC[0].y - S.homeC[1].y),
        ore: S.homes.map((L) => kinds.map((k) => ore(L, k))), stones: S.homes.map((L) => S.rocks.filter((x) => x && x.k === "stein" && S.isl[x.y * N + x.x] === L).length),
        raid: S.raid, seenEnemy: (() => { let n = 0; for (let i = 0; i < N * N; i++) if (S.isl[i] === S.enemyIsl && S.seen[i]) n++; return n; })() };
    }
    out.push(r);
  }
  return out;
}, seeds);
for (const r of rows) {
  const a = r[0], b = r[1], ratio = Math.min(...a.sizes) / Math.max(...a.sizes);
  console.log(`       Startwert ${seeds[rows.indexOf(r)]} → Karte ${a.seed}: Inseln ${a.sizes.join("/")} Felder (${Math.round(ratio * 100)} %), Abstand ${Math.round(a.dist)}, Steine ${a.stones.join("/")}, Vorkommen ${JSON.stringify(a.ore)}`);
  check(a.fp === b.fp && a.seed === b.seed, `Startwert ${a.seed}: beide Seiten erzeugen dieselbe Welt`);
  check(a.homes[0] >= 0 && a.homes[1] >= 0 && a.homes[0] !== a.homes[1] && ratio >= 0.82, `Startwert ${a.seed}: zwei getrennte Startinseln, Grössenverhältnis ${Math.round(ratio * 100)} %`);
  check(a.hqIsl === a.homes[0] && b.hqIsl === b.homes[1] && a.enemyIsl === a.homes[1] && b.enemyIsl === b.homes[0], `Startwert ${a.seed}: Langhaus auf der eigenen Insel (Gastgeber West, Gegner Ost)`);
  check(a.hq[0] < 100 && b.hq[0] > 100 && a.dist >= 70 && a.dist <= 100, `Startwert ${a.seed}: Abstand der Langhäuser ${Math.round(a.dist)} Felder`);
  check(a.ore.every((o) => o.filter((n) => n >= 4).length >= 2) && a.stones.every((n) => n >= 20), `Startwert ${a.seed}: Erz, Kohle und Steine auf beiden Startinseln`);
  check(a.seenEnemy === 0 && b.seenEnemy === 0, `Startwert ${a.seed}: Gegnerinsel liegt im Nebel`);
  check(a.raid === "aus", `Startwert ${a.seed}: keine Computer-Plünderer`);
}

/* ---------- Bauverbot auf der Gegnerinsel ---------- */
const ban = await page.evaluate(() => {
  const A = window.__siedlung; A.genWorld(4242, 0); const S = A.state(), N = A.N;
  S.seen.fill(1);
  let res = null;
  for (let i = 0; i < N * N && !res; i++) if (S.isl[i] === S.enemyIsl) { const x = i % N, y = (i / N) | 0; if (S.isl[(y + 3) * N + x + 3] === S.enemyIsl) res = A.check("woodcutter", x, y); }
  return res;
});
check(!!ban && !ban.ok && /Gegners/.test(ban.why), "Bauen auf der Gegnerinsel wird abgelehnt: " + (ban && ban.why));

/* ---------- Duell-Regeln: 1×, keine Pause, Zeit läuft bei offenem Fenster weiter ---------- */
const rules = await page.evaluate(async () => {
  const A = window.__siedlung;
  document.getElementById("duelLobby").hidden = true;
  window.__duel.begin({ seed: 77, role: "guest", code: "TEST", peer: { name: "Alva" } });
  const S = A.state();
  const vis = [...document.querySelectorAll("#speed [data-sp]")].filter((b) => b.style.display !== "none").map((b) => b.dataset.sp);
  document.getElementById("menuBtn").click();
  const t0 = S.t; await new Promise((r) => setTimeout(r, 1500)); const t1 = S.t;
  document.getElementById("mBack").click();
  return { vis, speed: S.speed, side: S.side, dt: t1 - t0, modalOpen: true };
});
check(JSON.stringify(rules.vis) === '["1"]' && rules.speed === 1, "Im Duell nur 1×, Pause und 2×/4× ausgeblendet");
check(rules.side === 1, "Gegner (guest) startet auf der Ostinsel");
check(rules.dt > 0.5, `Zeit läuft bei offenem Menü weiter (${rules.dt.toFixed(2)} s)`);

check(errs.length === 0, "Keine Skriptfehler" + (errs.length ? ": " + errs.join(" | ") : ""));
await browser.close();
server.close();
if (failures.length) { console.log(`\n${failures.length} Fehler.`); process.exit(1); }
console.log("\nAlles in Ordnung.");
