// Test für «Siedlung: Duell», Etappe 7: Chat und Gesten, Handel mit Händlerschiff, Befehle im Kampf (zwei Browserseiten, Loopback).
// Lokal:  PW_MODULES=/pfad/zu/node_modules node tests/siedlung-duell-ausbau.mjs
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
for (const p of [A, B]) await p.evaluate(() => {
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

/* ---------- 1. Chat und Gesten ---------- */
await A.click("#dhChat");
await A.fill("#dcIn", "Hallo <b>Bjarki</b>!"); await A.press("#dcIn", "Enter");
await B.waitForFunction(() => !document.getElementById("duelBubble").hidden, null, { timeout: 10000 });
const bub = await B.evaluate(() => ({ t: document.getElementById("duelBubble").textContent, html: document.getElementById("duelBubble").innerHTML, dot: !!document.querySelector("#dhChat .dot") }));
check(bub.t === "Alva: Hallo <b>Bjarki</b>!" && !/<b>Bjarki/.test(bub.html), "Nachricht kommt an und wird als Text gezeigt (kein HTML): " + bub.t);
check(bub.dot, "Ungelesen-Punkt am 💬-Knopf");
const fast = await A.evaluate(() => window.__duelChat.send({ g: 0 }));
check(fast === false && /schnell/.test(await A.textContent("#dcErr")), "Zu schnelle Nachrichten werden gebremst");
await A.waitForTimeout(1600);
await A.click('#dcG button[data-g="4"]');
await B.waitForFunction(() => /⚔️/.test(document.getElementById("duelBubble").textContent), null, { timeout: 10000 });
check(true, "Geste ⚔️ kommt an");
await B.click("#dhChat");
const logB = await B.evaluate(() => ({ log: window.__duelChat.log.map((e) => e.who + ":" + (e.g || e.x)), dot: !!document.querySelector("#dhChat .dot") }));
check(logB.log.length === 2 && logB.log[1] === "Alva:⚔️" && !logB.dot, "Verlauf bei Bjarki: " + logB.log.join(" | "));
await A.click("#dhChat"); await B.click("#dhChat");

/* ---------- 2. Handel ---------- */
const noDock = await A.evaluate(() => window.__siedlung.tradeWhy());
check(/Hafen/.test(noDock || ""), "Ohne Hafen kein Handel: " + noDock);
for (const p of [A, B]) {
  const ok = await p.evaluate(() => { const id = window.__build("harbor"); if (id < 0) return false; const S = window.__siedlung.state(), h = S.b[id]; h.root = 0; const st = S.b[0].stock; st.holz = 40; st.stein = 40; st.eisen = 0; return !window.__siedlung.tradeWhy(); });
  check(ok, "Hafen gebaut, Handel möglich");
}
const bad = await A.evaluate(() => [window.__siedlung.tradeOffer({ g: "holz", n: 31 }, { g: "stein", n: 5 }), window.__siedlung.tradeOffer({ g: "holz", n: 5 }, { g: "holz", n: 5 }), window.__siedlung.tradeOffer({ g: "eisen", n: 5 }, { g: "holz", n: 5 })]);
check(/30/.test(bad[0]) && /verschiedene/.test(bad[1]) && /nur/.test(bad[2]), "Ungültige Angebote abgelehnt: " + bad.join(" / "));
/* Angebot über das Fenster */
await A.evaluate(() => document.getElementById("dhTrade").click());
await A.fill("#trGn", "10"); await A.selectOption("#trGg", "holz"); await A.fill("#trWn", "5"); await A.selectOption("#trWg", "stein"); await A.click("#trGo");
const aOut = await A.evaluate(() => ({ o: window.__siedlung.trade().out, holz: window.__siedlung.state().b[0].stock.holz, second: window.__siedlung.tradeOffer({ g: "stein", n: 1 }, { g: "holz", n: 1 }) }));
check(aOut.o && aOut.holz === 30 && /offenes/.test(aOut.second), "Angebot 10 Holz gegen 5 Steine: Holz zurückgelegt, kein zweites Angebot");
await A.evaluate(() => document.getElementById("trClose").click());
await B.waitForFunction(() => !document.getElementById("tradeIn").hidden, null, { timeout: 10000 });
check(/Alva.*10× 🪵 Holz.*5× 🪨 Steine/.test(await B.textContent("#tradeIn")), "Bjarki sieht das Angebot: " + (await B.textContent("#tradeIn")).replace(/\s+/g, " ").slice(0, 80));
await B.click("#tiYes");
const bAcc = await B.evaluate(() => ({ stein: window.__siedlung.state().b[0].stock.stein, ships: window.__siedlung.tships().length, hidden: document.getElementById("tradeIn").hidden }));
check(bAcc.stein === 35 && bAcc.ships === 1 && bAcc.hidden, "Bjarki nimmt an: 5 Steine abgezogen, Händlerschiff legt ab");
await A.waitForFunction(() => window.__siedlung.tships().length === 1, null, { timeout: 10000 });
check(await A.evaluate(() => !window.__siedlung.trade().out), "Alvas Händlerschiff legt ab");
/* beide segeln */
let tA = 0, tB = 0, secs = 0;
for (let i = 0; i < 60; i++) {
  [tA, tB] = await Promise.all([A, B].map((p) => p.evaluate(() => { window.__siedlung.step(5); return window.__siedlung.tships().length; })));
  secs += 5;
  const got = await Promise.all([A.evaluate(() => window.__siedlung.state().b[0].stock.stein), B.evaluate(() => window.__siedlung.state().b[0].stock.holz)]);
  if (got[0] >= 45 && got[1] >= 50 && !tA && !tB) break;
}
const fin = await Promise.all([A.evaluate(() => window.__siedlung.state().b[0].stock), B.evaluate(() => window.__siedlung.state().b[0].stock)]);
check(fin[0].stein === 45 && fin[1].holz === 50, `Ware geliefert: Alva hat 45 Steine (+5), Bjarki 50 Holz (+10), nach rund ${secs} s Spielzeit`);
check(!tA && !tB, "Händlerschiffe sind wieder daheim");
/* Ablehnen */
await A.evaluate(() => window.__siedlung.tradeOffer({ g: "holz", n: 3 }, { g: "stein", n: 3 }));
await B.waitForFunction(() => !document.getElementById("tradeIn").hidden, null, { timeout: 10000 });
await B.click("#tiNo");
await A.waitForFunction(() => !window.__siedlung.trade().out, null, { timeout: 10000 });
check(await A.evaluate(() => window.__siedlung.state().b[0].stock.holz) === 30, "Abgelehnt: Holz liegt wieder bei Alva im Lager");
/* Verfall */
await A.evaluate(() => window.__siedlung.tradeOffer({ g: "holz", n: 4 }, { g: "stein", n: 4 }));
await B.waitForFunction(() => !document.getElementById("tradeIn").hidden, null, { timeout: 10000 });
await A.evaluate(() => window.__siedlung.tradeTTL(200)); await B.evaluate(() => window.__siedlung.tradeTTL(200));
await A.waitForFunction(() => !window.__siedlung.trade().out, null, { timeout: 10000 });
await B.waitForFunction(() => document.getElementById("tradeIn").hidden, null, { timeout: 10000 });
check(await A.evaluate(() => window.__siedlung.state().b[0].stock.holz) === 30, "Verfallen nach 2 Minuten: Holz zurück, Angebot bei Bjarki verschwunden");

/* ---------- 3. Befehle im Kampf ---------- */
check(/nur, solange/.test(await A.evaluate(() => window.__siedlung.hfCommand("retreat"))), "Ohne Kampf keine Befehle");
await A.evaluate(() => { const S = window.__siedlung.state(), k = S.b[window.__build("waryard")]; window.__siedlung.spawnWarship(k); const r = S.b[window.__build("barracks")]; r.war = 6; r.arm = 0; });
const farB = await B.evaluate(() => { const id = window.__build("barracks"); const S = window.__siedlung.state(); return { id, x: S.b[id].x, y: S.b[id].y }; });
await A.waitForFunction((fb) => window.__siedlung.hfTargets().some((t) => t.type === "barracks" && t.x === fb.x && t.y === fb.y), farB, { timeout: 40000 });
await A.evaluate(() => { window.__siedlung.state().duel.startAt -= 11 * 60000; });
const e = await A.evaluate((fb) => window.__siedlung.hfLaunch(6, window.__siedlung.hfTargets().find((t) => t.type === "barracks" && t.x === fb.x && t.y === fb.y)), farB);
check(!e, "Heerfahrt mit 6 Kriegern gegen Bjarkis Kaserne");
for (let i = 0; i < 60; i++) if ((await A.evaluate(() => { window.__siedlung.step(5); return window.__siedlung.hf().state; })) === "wait") break;
await B.waitForFunction(() => { const R = window.__siedlung.state().rd; return R && R.ext; }, null, { timeout: 15000 });
for (let i = 0; i < 40; i++) if (await B.evaluate(() => { window.__siedlung.step(0.5); return window.__siedlung.state().rd.units.length > 0; })) break;
check(await B.evaluate((id) => window.__siedlung.state().rd.tb === id, farB.id), "Bei Bjarki: Angreifer gelandet, Ziel Kaserne");
await A.evaluate(() => window.__siedlung.showHeerfahrt());
check(await A.evaluate(() => !!document.getElementById("hfRet") && !!document.getElementById("hfTgo")), "Heerfahrt-Fenster zeigt «Rückzug» und «Ziel wechseln»");
await A.selectOption("#hfT2", { index: 0 }); await A.click("#hfTgo");
check(await A.evaluate(() => window.__siedlung.hf().target.type === "hq"), "Neues Ziel: Langhaus");
await B.waitForFunction(() => window.__siedlung.state().rd.tb === 0, null, { timeout: 10000 });
check(await B.evaluate(() => window.__siedlung.state().rd.units.filter((u) => u.hp > 0).every((u) => u.st === "walk" || u.st === "flee")), "Bei Bjarki ziehen die Angreifer jetzt aufs Langhaus");
const again = await A.evaluate(() => window.__siedlung.hfCommand("target", window.__siedlung.hfTargets()[1]));
check(/Warte kurz/.test(again || ""), "Zielwechsel nicht im Sekundentakt");
await B.evaluate(() => window.__siedlung.step(3));
await A.evaluate(() => window.__siedlung.hfCommand("retreat"));
check(await A.waitForFunction(() => window.__siedlung.hf().retreat && document.getElementById("rHf").textContent === "Rückzug", null, { timeout: 5000 }).then(() => true, () => false), "Alva befiehlt den Rückzug (Anzeige «Rückzug»)");
await B.waitForFunction(() => window.__siedlung.state().rd.retreat, null, { timeout: 10000 });
check(await B.evaluate(() => window.__siedlung.state().rd.units.filter((u) => u.hp > 0 && u.st !== "gone").every((u) => u.st === "flee")), "Bei Bjarki laufen alle Angreifer zum Schiff");
let done = false;
for (let i = 0; i < 80 && !done; i++) done = await B.evaluate(() => { window.__siedlung.step(2); const R = window.__siedlung.state().rd; return !R || R.state === "out"; });
const res = await B.evaluate(() => window.__siedlung.raidResult());
check(done && res && res.survivors === 6 && !(await B.evaluate(() => window.__siedlung.state().duel.over)), `Rückzug ohne Verluste, kein Langhaus-Fall (${res && res.survivors} von 6 zurück)`);
await A.waitForFunction(() => window.__siedlung.hf() && window.__siedlung.hf().state === "home", null, { timeout: 15000 });
check(true, "Ergebnis bei Alva angekommen: Heimfahrt");

check(errs.length === 0, "Keine Skriptfehler" + (errs.length ? ": " + errs.join(" | ") : ""));
await browser.close();
server.close();
if (failures.length) { console.log(`\n${failures.length} Fehler.`); process.exit(1); }
console.log("\nAlles in Ordnung.");
process.exit(0);
