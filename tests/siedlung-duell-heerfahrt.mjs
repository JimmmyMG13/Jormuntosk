// Test für «Siedlung: Duell», Etappe 5: Kriegswerft, Kriegsschiffe und eine ganze Heerfahrt mit zwei Browserseiten (Loopback).
// Lokal:  PW_MODULES=/pfad/zu/node_modules node tests/siedlung-duell-heerfahrt.mjs
// Alva (West) baut Kriegswerft und Kaserne, erkundet Bjarkis Insel und greift sein Langhaus an. Bjarki (Ost) rechnet Landung und Kampf,
// schickt das Ergebnis zurück; Alvas Überlebende bringen die Beute heim.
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
check(true, "Duell gestartet");

/* Hilfsfunktion im Spiel: Gebäude in der Nähe des Langhauses setzen und sofort fertig bauen */
const helper = () => {
  window.__build = (type, maxR) => {
    const A = window.__siedlung, S = A.state(), hq = S.b[0];
    S.seen.fill(1);
    for (let r = 3; r < (maxR || 40); r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = hq.x + dx, y = hq.y + dy; if (!A.check(type, x, y).ok) continue;
      A.place(type, x, y); const b = S.b[S.b.length - 1];
      for (const g of A.GOODS) b.got[g] = b.need[g] || 0;
      for (let i = 0; i < 60 && b.status !== "done"; i++) A.step(1);
      return b.status === "done" ? b.id : -1;
    }
    return -1;
  };
};
await A.evaluate(helper); await B.evaluate(helper);

/* ---------- Kriegswerft und Kriegsschiffe ---------- */
const yard = await A.evaluate(() => {
  const A = window.__siedlung, S = A.state(), id = window.__build("waryard");
  if (id < 0) return { id };
  const b = S.b[id], noShip = A.wships().length;
  for (const g in b.def.inn) b.inb[g] = b.def.inn[g];
  A.step(65);
  const one = A.wships().length;
  for (const g in b.def.inn) b.inb[g] = b.def.inn[g];
  A.step(65);
  const two = A.wships().length;
  for (const g in b.def.inn) b.inb[g] = b.def.inn[g];
  A.step(65);
  return { id, noShip, one, two, three: A.wships().length, sea: b.sea, inbLeft: Object.values(b.inb).reduce((a, c) => a + c, 0) };
});
check(yard.id >= 0 && yard.sea >= 0, "Kriegswerft an der Küste gebaut");
check(yard.noShip === 0 && yard.one === 1 && yard.two === 2, "Kriegswerft baut aus Holz, Brettern, Stoff und Eisen Kriegsschiffe");
check(yard.three === 2, "Höchstens 2 Kriegsschiffe pro Kriegswerft");

/* Kasernen: Alva 10 Krieger (4 gerüstet), Bjarki 3 Krieger */
const rakA = await A.evaluate(() => { const id = window.__build("barracks"); const r = window.__siedlung.state().b[id]; r.war = 10; r.arm = 4; return id; });
const rakB = await B.evaluate(() => { const id = window.__build("barracks"); const r = window.__siedlung.state().b[id]; r.war = 3; r.arm = 0; return id; });
check(rakA >= 0 && rakB >= 0, "Kasernen gebaut (Alva 10 Krieger, davon 4 gerüstet; Bjarki 3)");

/* ---------- Ohne Erkundung kein Ziel ---------- */
const noT = await A.evaluate(() => { const A = window.__siedlung, S = A.state(); S.seen.fill(0); S.fogDirty = true; return null; });
await A.waitForTimeout(1500);
const t0 = await A.evaluate(() => window.__siedlung.hfTargets().length);
check(t0 === 0, "Ohne Erkundung keine Ziele");
await A.evaluate(() => { const S = window.__siedlung.state(); S.seen.fill(1); S.fogDirty = true; });
await A.waitForFunction(() => { const t = window.__siedlung.hfTargets(); return t.some((x) => x.type === "hq") && t.some((x) => x.type === "barracks"); }, null, { timeout: 15000 });
const targets = await A.evaluate(() => window.__siedlung.hfTargets());
check(targets[0].type === "hq" && targets.some((t) => t.type === "barracks"), "Nach dem Erkunden: Langhaus und Kaserne als Ziele");

/* Schutzzeit (erste 10 Minuten), dann die Uhr vorstellen */
await A.evaluate(() => window.__siedlung.showHeerfahrt());
check(await A.evaluate(() => !document.getElementById("hfGo") && /Schutzzeit/.test(document.getElementById("modalBox").textContent)), "Schutzzeit: in den ersten 10 Minuten kein «Ablegen», Restzeit angezeigt");
await A.evaluate(() => { document.getElementById("hfClose").click(); window.__siedlung.state().duel.startAt -= 11 * 60000; });
/* Dialog öffnet sich */
await A.evaluate(() => window.__siedlung.showHeerfahrt());
check(await A.evaluate(() => !!document.getElementById("hfGo") && document.getElementById("hfT").options.length >= 2), "Heerfahrt-Fenster mit Zielauswahl");
await A.evaluate(() => document.getElementById("hfClose").click());

/* ---------- Heerfahrt: 8 Krieger auf 2 Schiffen gegen Bjarkis Kaserne (Langhaus-Fall: siehe siedlung-duell-ende.mjs) ---------- */
const beforeG = await B.evaluate(() => ({ ...window.__siedlung.state().b[0].stock })), before = Object.values(beforeG).reduce((a, c) => a + c, 0);
const launch = await A.evaluate(() => {
  const A = window.__siedlung, t = A.hfTargets().find((x) => x.type === "barracks");
  const rk = A.state().b.find((b) => b && b.def.barracks); rk.war = 20; const tooMany = A.hfWhy(13, t); rk.war = 10;
  const e = A.hfLaunch(8, t), H = A.hf(), r = A.state().b.find((b) => b && b.def.barracks);
  return { tooMany, e, n: H && H.n, armed: H && H.armed, ships: H && H.ships.length, away: r.away, state: H && H.state };
});
check(/Zu wenig Kriegsschiffe/.test(launch.tooMany || ""), "13 Krieger passen nicht auf 2 Schiffe: " + launch.tooMany);
check(!launch.e && launch.n === 8 && launch.ships === 2 && launch.away === 8 && launch.armed === 3, `Heerfahrt legt ab: 8 Krieger (${launch.armed} gerüstet) auf 2 Schiffen, Kaserne meldet 8 abwesend`);

/* Alva segelt (Simulation schneller), bis die Flotte vor Bjarkis Küste liegt */
let st = "out";
for (let i = 0; i < 60 && st === "out"; i++) st = await A.evaluate(() => { window.__siedlung.step(5); const H = window.__siedlung.hf(); return H ? H.state : "none"; });
check(st === "wait", "Flotte erreicht die Küste (Kampf wartet auf den Verteidiger)");

/* Bjarki: Landung kommt an, Kampf läuft auf seiner Insel */
await B.waitForFunction(() => { const S = window.__siedlung.state(); return S.rd && S.rd.ext; }, null, { timeout: 15000 });
const rdB = await B.evaluate(() => { const R = window.__siedlung.state().rd; return { n: R.n, armed: R.armed, tb: R.tb }; });
check(rdB.n === 8 && rdB.armed === 3 && rdB.tb === rakB, "Bei Bjarki landen 8 Plünderer (3 gerüstet), Ziel Kaserne");
let done = false;
for (let i = 0; i < 80 && !done; i++) done = await B.evaluate(() => { window.__siedlung.step(5); return !window.__siedlung.state().rd || window.__siedlung.state().rd.state === "out"; });
const resB = await B.evaluate(() => window.__siedlung.raidResult());
console.log("       Ergebnis bei Bjarki:", JSON.stringify(resB));
check(done && resB && resB.id && resB.n === 8, "Kampf bei Bjarki beendet, Ergebnis erstellt");

/* Alva: Ergebnis kommt an, Heimfahrt, Anlegen */
await A.waitForFunction(() => { const H = window.__siedlung.hf(); return H && H.state === "home"; }, null, { timeout: 15000 });
check(true, "Ergebnis kommt bei Alva an: Heimfahrt");
const stockBefore = await A.evaluate(() => ({ ...window.__siedlung.state().b[0].stock }));
let home = false;
for (let i = 0; i < 60 && !home; i++) home = await A.evaluate(() => { window.__siedlung.step(5); return !window.__siedlung.hf(); });
const after = await A.evaluate((sb) => {
  const A = window.__siedlung, S = A.state(), st = S.b[0].stock, r = S.b.find((b) => b && b.def.barracks), gain = {};
  for (const g in st) if (st[g] !== sb[g]) gain[g] = st[g] - sb[g];
  return { gain, war: r.war, arm: r.arm, away: r.away || 0, idle: A.idleWarships().length, dstat: S.dstat };
}, stockBefore);
console.log("       Bei Alva nach der Heimkehr:", JSON.stringify(after));
check(home, "Flotte legt wieder an");
const lost = 8 - resB.survivors;
check(after.war === 10 - lost && after.away === 0, `Krieger zurück in der Kaserne: ${after.war} (gefallen ${lost})`);
check(after.arm === 4 - (3 - resB.survivorsArmed), `Gerüstete: ${after.arm} (3 dabei, ${resB.survivorsArmed} zurück)`);
const lootOk = Object.entries(resB.loot).every(([g, k]) => (after.gain[g] || 0) >= k);
check(lootOk, "Beute wird bei der Heimkehr gutgeschrieben: " + JSON.stringify(resB.loot));
check(after.idle === 2, "Kriegsschiffe wieder bereit");
const capOk = Object.entries(resB.loot).every(([g, k]) => k <= Math.floor((beforeG[g] + 3) * 0.25));
check(capOk && resB.stolen > 0, "Beute höchstens ein Viertel je Gut: " + Object.entries(resB.loot).map(([g, k]) => g + " " + k + "/" + beforeG[g]).join(", "));
const cool = await A.evaluate(() => window.__siedlung.hfWhy(1, window.__siedlung.hfTargets()[0]));
check(/erholen/.test(cool || ""), "Nach der Heimkehr 3 Minuten Ruhe: " + cool);
await A.evaluate(() => window.__siedlung.step(181));
check(!(await A.evaluate(() => window.__siedlung.hfWait())), "Nach 3 Minuten wieder bereit");
const afterB = await B.evaluate(() => { const st = window.__siedlung.state().b[0].stock; return Object.values(st).reduce((a, c) => a + c, 0); });
console.log(`       Bjarkis Langhaus-Lager: vorher ${before}, nachher ${afterB} Güter (Produktion läuft mit)`);

check(errs.length === 0, "Keine Skriptfehler" + (errs.length ? ": " + errs.join(" | ") : ""));
await browser.close();
server.close();
if (failures.length) { console.log(`\n${failures.length} Fehler.`); process.exit(1); }
console.log("\nAlles in Ordnung.");
process.exit(0);
