// Test für «Siedlung: Duell», Etappe 2: Netzwerkschicht (mp-net.js) und Lobby (mp-lobby.js).
// Lokal:  PW_MODULES=/pfad/zu/node_modules node tests/siedlung-duell-netz.mjs
// Teil 1 prüft die Sitzung direkt in Node (Loopback, Uhr von Hand gestellt: Herzschlag, «nicht erreichbar», «verloren»).
// Teil 2 lässt zwei Browserseiten über den Loopback (?net=lokal) gegeneinander antreten: Raum, Beitreten, Bereit, Start, Nachrichten, Verlassen.
// Firestore wird hier NICHT getestet (alle Anfragen nach aussen sind gesperrt).
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";

const require = createRequire(process.env.PW_MODULES ? process.env.PW_MODULES.replace(/\/?$/, "/") : import.meta.url);
const { chromium } = require("playwright");
const root = path.resolve(import.meta.dirname, "..");
const failures = [];
const check = (ok, msg) => { console.log(ok ? "ok    " : "FEHLER", msg); if (!ok) failures.push(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Teil 1: Sitzung in Node ---------- */
const M = await import("data:text/javascript;base64," + fs.readFileSync(path.join(root, "mp-net.js")).toString("base64"));
{
  let clock = 1_000_000;
  const now = () => clock;
  const st = M.createLoopbackStore("test-" + Math.random());          // beide Sitzungen im selben Speicher
  const a = M.createNet({ store: st, name: "Alva", id: "a", version: "v1", now });
  const b = M.createNet({ store: st, name: "Bjarki", id: "b", version: "v1", now });
  const c = M.createNet({ store: st, name: "Cnut", id: "c", version: "v2", now });
  const d = M.createNet({ store: st, name: "Dag", id: "d", version: "v1", now });
  const stA = [], got = [];
  a.on("status", (s) => stA.push(s.state));
  b.on("msg:ping", (m) => got.push(m.d));
  let startA = null, startB = null;
  a.on("start", (x) => { startA = x; }); b.on("start", (x) => { startB = x; });

  const code = await a.host(12345);
  check(/^[A-Z2-9]{4}$/.test(code), "Raumcode mit 4 Zeichen: " + code);
  check(M.normCode(" ab-c d ") === "ABCD", "Code wird bereinigt (Gross, ohne Zeichen)");
  let e1 = null; try { await b.join("ZZZZ" === code ? "YYYY" : "ZZZZ"); } catch (e) { e1 = e.message; }
  check(/gibt es nicht/.test(e1 || ""), "Unbekannter Code wird abgelehnt");
  let e2 = null; try { await c.join(code); } catch (e) { e2 = e.message; }
  check(/andere Spielversion/.test(e2 || ""), "Andere Spielversion wird abgelehnt");
  await b.join(code.toLowerCase());
  await wait(10);
  check(a.status === "verbunden" && b.status === "verbunden", "Beide verbunden");
  let e3 = null; try { await d.join(code); } catch (e) { e3 = e.message; }
  check(/voll/.test(e3 || ""), "Dritter Spieler: Raum ist voll");

  await a.send("ping", { n: 1 }); await a.send("ping", { n: 2 }); await b.send("ping", { n: 99 });
  await wait(10);
  check(JSON.stringify(got) === '[{"n":1},{"n":2}]', "Nachrichten kommen in Reihenfolge an, eigene werden nicht zurückgemeldet");

  await a.ready(true); await wait(5);
  check(!startA && a.room.state === "lobby", "Nur einer bereit: noch kein Start");
  await b.ready(true); await wait(20);
  check(startA && startB && startA.seed === 12345 && startB.seed === 12345 && startA.role === "host" && startB.role === "guest", "Beide bereit: Start mit gleichem Startwert");
  check(startB && startB.peer.name === "Alva" && startA.peer.name === "Bjarki", "Gegnername beim Start bekannt");

  clock += M.STALE_MS + 1000; a.tick();
  check(a.status === "unerreichbar", "Ohne Herzschlag nach 15 s: «nicht erreichbar»");
  await st.patchRoom(code, { "guest.hb": clock }); await wait(5);
  check(a.status === "verbunden", "Herzschlag kommt wieder: verbunden");
  await st.patchRoom(code, { "guest.paused": true }); await wait(5);
  check(stA.length > 0 && a.room.guest.paused === true, "Pause-Meldung des Gegners kommt an");
  clock += M.LOST_MS + 1000; a.tick();
  check(a.status === "verloren", "Nach 60 s ohne Herzschlag: «verloren»");

  await b.leave(); await wait(5);
  check(a.status === "verlassen", "Gegner verlässt das Duell: «verlassen»");
  await a.leave(); await wait(5);
  check((await st.getRoom(code)) === null, "Wer zuletzt geht, räumt den Raum ab");
  for (const n of [c, d]) await n.leave();
  st.close();
}

/* ---------- Teil 2: zwei Browserseiten ---------- */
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
const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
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
check(await A.evaluate(() => !document.getElementById("duelLobby").hidden), "Lobby erscheint beim Laden");
await A.click("#dlHost");
await A.waitForSelector("#dlRoomCode");
const code = (await A.textContent("#dlRoomCode")).trim();
check(/^[A-Z2-9]{4}$/.test(code), "Gastgeber sieht den Raumcode " + code);
await B.fill("#dlCode", "QQQQ" === code ? "WWWW" : "QQQQ"); await B.click("#dlJoin");
await B.waitForFunction(() => /gibt es nicht/.test(document.getElementById("dlErr").textContent));
check(true, "Falscher Code: Fehlermeldung in der Lobby");
await B.fill("#dlCode", code.toLowerCase()); await B.click("#dlJoin");
await B.waitForSelector("#dlRoomCode");
await A.waitForFunction(() => /Bjarki/.test(document.getElementById("duelLobby").textContent) && /Verbunden/.test(document.getElementById("dlStat").textContent));
check(true, "Gastgeber sieht den Gegner und «Verbunden»");
await A.click("#dlReady"); await B.waitForFunction(() => /bereit/.test(document.getElementById("duelLobby").textContent));
await B.click("#dlReady");
await Promise.all([A, B].map((p) => p.waitForFunction(() => window.__duelLobby.ui === "game", null, { timeout: 15000 })));
check(true, "Beide bereit: Countdown und Start auf beiden Seiten");
const sA = await A.evaluate(() => ({ seed: window.__siedlung.state().seed, duel: window.__siedlung.state().duel, hud: document.getElementById("duelHud").textContent, lobby: document.getElementById("duelLobby").hidden }));
const sB = await B.evaluate(() => ({ seed: window.__siedlung.state().seed, duel: window.__siedlung.state().duel }));
check(sA.seed === sB.seed && sA.duel && sA.duel.peer === "Bjarki" && sB.duel.peer === "Alva" && sA.duel.role === "host" && sB.duel.role === "guest", "Gleiche Karte (Startwert " + sA.seed + "), Rollen und Gegnernamen stimmen");
check(sA.lobby && /Verbunden mit Bjarki/.test(sA.hud), "Lobby weg, Anzeige «Verbunden mit Bjarki»: " + sA.hud);
await B.evaluate(() => { window.__got = []; window.__duelLobby.net.on("msg:test", (m) => window.__got.push(m.d)); });
await A.evaluate(() => window.__duelLobby.net.send("test", { hallo: "Bjarki" }));
await B.waitForFunction(() => window.__got.length === 1);
check(JSON.stringify(await B.evaluate(() => window.__got)) === '[{"hallo":"Bjarki"}]', "Nachricht von Seite A kommt bei Seite B an");
await B.close({ runBeforeUnload: true });
await A.waitForFunction(() => /verlassen/.test(document.getElementById("duelHud").textContent), null, { timeout: 10000 });
check(true, "Seite B geschlossen: A zeigt «hat das Duell verlassen»");

/* Allein üben */
const C = await open("Cnut");
await C.click("#dlSolo");
check(await C.evaluate(() => document.getElementById("duelLobby").hidden && window.__duelLobby.ui === "solo"), "«Allein üben» schliesst die Lobby");

check(errs.length === 0, "Keine Skriptfehler" + (errs.length ? ": " + errs.join(" | ") : ""));
await browser.close();
server.close();
if (failures.length) { console.log(`\n${failures.length} Fehler.`); process.exit(1); }
console.log("\nAlles in Ordnung.");
process.exit(0);
