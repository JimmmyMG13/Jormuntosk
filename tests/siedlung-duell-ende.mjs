// Test für «Siedlung: Duell», Etappe 6: Ruhm, Langhaus-Fall, Aufgabe, Zeitende und Revanche (zwei Browserseiten, Loopback).
// Lokal:  PW_MODULES=/pfad/zu/node_modules node tests/siedlung-duell-ende.mjs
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
const errs = [];
async function pair(n1, n2){
  const ctx = await browser.newContext({ viewport: { width: 900, height: 650 } });
  await ctx.route((u) => !u.href.startsWith(base) && !u.href.startsWith("data:") && !u.href.startsWith("blob:"), (r) => r.abort());
  const open = async (name) => {
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(name + ": " + e.message));
    p.on("dialog", (d) => d.accept());
    await p.goto(`${base}/spiel-mehrspieler-siedlung.html?net=lokal&name=${name}`); await p.waitForSelector("#dlHost", { timeout: 60000 });
    await p.evaluate(() => {
      window.__build = (type) => {
        const A = window.__siedlung, S = A.state(), hq = S.b[0]; S.seen.fill(1);
        for (let r = 3; r < 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = hq.x + dx, y = hq.y + dy; if (!A.check(type, x, y).ok) continue;
          A.place(type, x, y); const b = S.b[S.b.length - 1]; for (const g of A.GOODS) b.got[g] = b.need[g] || 0;
          for (let i = 0; i < 60 && b.status !== "done"; i++) A.step(1);
          return b.status === "done" ? b.id : -1;
        }
        return -1;
      };
    });
    return p;
  };
  const A = await open(n1), B = await open(n2);
  await A.click("#dlHost"); await A.waitForSelector("#dlRoomCode");
  await B.fill("#dlCode", (await A.textContent("#dlRoomCode")).trim()); await B.click("#dlJoin"); await B.waitForSelector("#dlRoomCode");
  await A.waitForFunction((n) => new RegExp(n).test(document.getElementById("duelLobby").textContent), n2);
  await A.click("#dlReady"); await B.waitForFunction(() => /bereit/.test(document.getElementById("duelLobby").textContent)); await B.click("#dlReady");
  await Promise.all([A, B].map((p) => p.waitForFunction(() => window.__duelLobby.ui === "game", null, { timeout: 15000 })));
  return [A, B];
}

/* ---------- 1. Uhr, Ruhm, Punkte des Gegners ---------- */
const [A, B] = await pair("Alva", "Bjarki");
const hud = await A.evaluate(() => document.getElementById("dhTxt").textContent);
check(/⏳ (60:00|59:5\d)/.test(hud) && /Ruhm \d+ : \d+/.test(hud), "Anzeige mit Restzeit und Ruhm: " + hud);
const scA = await A.evaluate(() => { const S = window.__siedlung.state(); S.dstat.lootIn = 7; S.dstat.killed = 2; return window.__siedlung.duelScore(); });
check(scA.total === 7 + 10 + scA.goals * 10, `Ruhm = Beute 7 + 5×2 Getötete + 10×${scA.goals} Aufträge = ${scA.total}`);
await B.waitForFunction((t) => new RegExp(" : " + t + "$").test(document.getElementById("dhTxt").textContent), scA.total, { timeout: 15000 });
check(true, "Bjarki sieht Alvas Ruhm (über den Herzschlag)");
check(await A.evaluate(() => { document.getElementById("menuBtn").click(); const ok = !!document.getElementById("mGiveUp") && document.getElementById("mCode").style.display === "none"; document.getElementById("mBack").click(); return ok; }), "Menü im Duell: «Aufgeben» da, Codes ausgeblendet");

/* ---------- 2. Langhaus-Fall ---------- */
await A.evaluate(() => { const S = window.__siedlung.state(), k = S.b[window.__build("waryard")]; window.__siedlung.spawnWarship(k); const r = S.b[window.__build("barracks")]; r.war = 6; r.arm = 0; });
await A.waitForFunction(() => window.__siedlung.hfTargets().some((t) => t.type === "hq"), null, { timeout: 40000 });
check(/Schutzzeit/.test(await A.evaluate(() => window.__siedlung.hfWhy(6, window.__siedlung.hfTargets()[0])) || ""), "Schutzzeit: in den ersten 10 Minuten keine Heerfahrt");
await A.evaluate(() => { window.__siedlung.state().duel.startAt -= 11 * 60000; });
const e = await A.evaluate(() => window.__siedlung.hfLaunch(6, window.__siedlung.hfTargets().find((t) => t.type === "hq")));
check(!e, "Heerfahrt mit 6 Kriegern gegen Bjarkis Langhaus (Bjarki hat keine Krieger)");
for (let i = 0; i < 60; i++) if ((await A.evaluate(() => { window.__siedlung.step(5); return window.__siedlung.hf().state; })) === "wait") break;
await B.waitForFunction(() => window.__siedlung.state().rd, null, { timeout: 15000 });
let holdSeen = false;
for (let i = 0; i < 120; i++) {
  const r = await B.evaluate(() => { window.__siedlung.step(1); const S = window.__siedlung.state(); return { hold: S.rd ? S.rd.hold || 0 : 0, over: !!S.duel.over, hud: document.getElementById("rRaid").textContent }; });
  if (r.hold > 0 && /Langhaus/.test(r.hud)) holdSeen = true;
  if (r.over) break;
}
check(holdSeen, "Angreifer halten das Langhaus, Anzeige «Langhaus! … s»");
const endB = await B.evaluate(() => ({ o: window.__siedlung.state().duel.over, h: document.getElementById("modalBox").textContent }));
check(endB.o && endB.o.why === "langhaus" && endB.o.winner === "peer" && /Niederlage/.test(endB.h), "Bjarki: Niederlage durch Langhaus-Fall");
await A.waitForFunction(() => window.__siedlung.state().duel.over, null, { timeout: 10000 });
const endA = await A.evaluate(() => ({ o: window.__siedlung.state().duel.over, h: document.getElementById("modalBox").textContent, sp: window.__siedlung.state().speed }));
check(endA.o.why === "langhaus" && endA.o.winner === "me" && /Sieg/.test(endA.h) && endA.sp === 0, "Alva: Sieg durch Langhaus-Fall, Spiel angehalten");

/* ---------- 3. Revanche ---------- */
const seed1 = await A.evaluate(() => window.__siedlung.state().seed), code1 = await A.evaluate(() => window.__duelLobby.net.code);
await A.click("#dRe");
await B.waitForFunction(() => /möchte eine Revanche/.test(document.getElementById("modalBox").textContent), null, { timeout: 10000 });
check(true, "Bjarki sieht «Alva möchte eine Revanche!»");
await B.click("#dRe");
try { await Promise.all([A, B].map((p) => p.waitForFunction((c) => window.__duelLobby.ui === "game" && window.__duelLobby.net.code !== c && !window.__siedlung.state().duel.over, code1, { timeout: 20000 }))); } catch (e) { for (const p of [A, B]) console.log("DEBUG", JSON.stringify(await p.evaluate(() => ({ ui: window.__duelLobby.ui, code: window.__duelLobby.net.code, role: window.__duelLobby.net.role, st: window.__duelLobby.net.status, room: window.__duelLobby.net.room, over: !!window.__siedlung.state().duel.over, rm: window.__siedlung.state().duel.over && window.__siedlung.state().duel.over.rm })))); throw e; }
const re = await Promise.all([A, B].map((p) => p.evaluate(() => ({ seed: window.__siedlung.state().seed, code: window.__duelLobby.net.code, role: window.__duelLobby.net.role, peer: window.__siedlung.state().duel.peer }))));
check(re[0].code === re[1].code && re[0].code !== code1 && re[0].peer === "Bjarki" && re[1].peer === "Alva", `Revanche in neuem Raum ${re[0].code}, gleiche Gegner`);
check(re[0].seed === re[1].seed, "Neue Karte für beide gleich (Startwert " + re[0].seed + (re[0].seed === seed1 ? ", zufällig gleich wie vorher" : "") + ")");

/* ---------- 4. Aufgabe ---------- */
await B.evaluate(() => { document.getElementById("menuBtn").click(); document.getElementById("mGiveUp").click(); });
const gB = await B.evaluate(() => window.__siedlung.state().duel.over);
await A.waitForFunction(() => window.__siedlung.state().duel.over, null, { timeout: 10000 });
const gA = await A.evaluate(() => window.__siedlung.state().duel.over);
check(gB.why === "aufgabe" && gB.winner === "peer" && gA.why === "aufgabe" && gA.winner === "me", "Bjarki gibt auf: Alva gewinnt");

await A.context().close();

/* ---------- 5. Zeitende: der Gastgeber entscheidet nach Ruhm ---------- */
const [C, D] = await pair("Cnut", "Dag");
await D.evaluate(() => { window.__siedlung.state().dstat.lootIn = 25; });
const dTot = await D.evaluate(() => window.__siedlung.duelScore().total);
await C.waitForFunction((t) => new RegExp(" : " + t + "$").test(document.getElementById("dhTxt").textContent), dTot, { timeout: 15000 });
const cTot = await C.evaluate(() => window.__siedlung.duelScore().total);
await Promise.all([C, D].map((p) => p.evaluate(() => { window.__siedlung.state().duel.startAt -= 60 * 60000 + 1000; })));
await Promise.all([C, D].map((p) => p.waitForFunction(() => window.__siedlung.state().duel.over, null, { timeout: 10000 })));
const tC = await C.evaluate(() => window.__siedlung.state().duel.over), tD = await D.evaluate(() => window.__siedlung.state().duel.over);
const expC = cTot > dTot ? "me" : cTot < dTot ? "peer" : "draw", expD = expC === "me" ? "peer" : expC === "peer" ? "me" : "draw";
check(tC.why === "zeit" && tD.why === "zeit" && tC.winner === expC && tD.winner === expD, `Zeitende: Cnut ${cTot} : Dag ${dTot} → Cnut ${tC.winner}, Dag ${tD.winner}`);

await C.context().close();

/* ---------- 6. Gegner verlässt das Spiel: Sieg ---------- */
const [E, F] = await pair("Eir", "Frode");
await F.close({ runBeforeUnload: true });
await E.waitForFunction(() => window.__siedlung.state().duel.over, null, { timeout: 10000 });
const vE = await E.evaluate(() => ({ o: window.__siedlung.state().duel.over, h: document.getElementById("modalBox").textContent }));
check(vE.o.why === "verlassen" && vE.o.winner === "me" && /Sieg/.test(vE.h) && !/Revanche/.test(vE.h.replace(/möchte eine Revanche/, "")), "Gegner verlässt das Duell: Sieg, keine Revanche angeboten");

check(errs.length === 0, "Keine Skriptfehler" + (errs.length ? ": " + errs.join(" | ") : ""));
await browser.close();
server.close();
if (failures.length) { console.log(`\n${failures.length} Fehler.`); process.exit(1); }
console.log("\nAlles in Ordnung.");
process.exit(0);
