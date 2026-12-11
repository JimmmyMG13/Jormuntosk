// Siedlung: Duell – Lobby (Etappe 2): Mitglieder-Login, Raum eröffnen oder beitreten, Bereit, Start, Verbunden-Anzeige.
// Normal: Firestore mit Mitglieder-Login. Mit ?net=lokal: Loopback im selben Browser (zwei Tabs), ohne Login und ohne Internet;
// der Name kommt dann aus ?name=… (für Tests und zum Ausprobieren).
import { createNet, createLoopbackStore, createFirestoreStore, normCode } from "./mp-net.js";

const P = new URLSearchParams(location.search);
const LOCAL = P.get("net") === "lokal";
const game = window.__duel || { version: "?", begin(){} };
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const css = document.createElement("style");
css.textContent = `
#duelLobby{position:fixed;inset:0;z-index:3000;display:flex;align-items:center;justify-content:center;background:rgba(10,14,10,.72);padding:16px}
#duelLobby .box{width:100%;max-width:420px;background:rgba(24,20,14,.96);border:1px solid rgba(255,235,190,.25);border-radius:12px;padding:18px 20px;color:#eee6d2}
#duelLobby h2{margin:0 0 6px;font-size:20px}
#duelLobby p{margin:6px 0}
#duelLobby .muted{color:#a89a80;font-size:13px}
#duelLobby .row{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
#duelLobby input{flex:1;min-width:0;background:#2e261a;color:#f0e6cf;border:1px solid rgba(255,235,190,.25);border-radius:8px;padding:8px 10px;font:inherit;text-transform:uppercase;letter-spacing:.2em}
#duelLobby .code{font-size:34px;font-weight:700;letter-spacing:.25em;text-align:center;margin:8px 0;color:#ffd34a}
#duelLobby .err{color:#ff8a7a;min-height:1.3em;font-size:14px}
#duelLobby ul{list-style:none;padding:0;margin:8px 0}
#duelLobby li{padding:5px 0;border-bottom:1px solid rgba(255,235,190,.1)}
#duelLobby .count{font-size:48px;text-align:center;font-weight:700}
#duelHud{position:fixed;right:8px;top:var(--toph,60px);z-index:40;padding:5px 10px;font-size:13px;pointer-events:none}
#jtGateOverlay.jt-gate-overlay{background:#1b2a1e;z-index:4000}
#jtGateOverlay .jt-gate-box h1{color:#eee6d2}
#jtGateOverlay .jt-gate-box p.jt-gate-sub{color:#a89a80}
#jtGateOverlay .jt-gate-box input{background:#2e261a;color:#f0e6cf;border-color:rgba(255,235,190,.25)}
#jtGateOverlay .jt-gate-box button{background:#4d7a3a}`;
document.head.appendChild(css);

const ov = document.createElement("div"); ov.id = "duelLobby";
ov.innerHTML = `<div class="box"><h2>⚔️ Siedlung: Duell</h2><p class="muted">Verbindung wird vorbereitet …</p></div>`;
document.body.appendChild(ov);
const box = ov.firstElementChild;
const hud = document.createElement("div"); hud.id = "duelHud"; hud.className = "panel"; hud.hidden = true; document.body.appendChild(hud);

let net = null, member = null, store = null, lastStatus = { state: "aus" }, ui = "start", countT = null, rm = { mine: false, peer: false, busy: false };
window.__duelLobby = { get net(){ return net; }, get ui(){ return ui; }, get status(){ return lastStatus; }, rematch, toLobby };

/* Revanche: beide drücken «Revanche»; der Gastgeber eröffnet einen neuen Raum und schickt den Code über den alten Raum. */
function rematch(){ rm.mine = true; net.send("rematch_ask").catch(() => {}); tryRematch(); }
async function tryRematch(){
  if (!rm.mine || !rm.peer || rm.busy || net.role !== "host") return;
  rm.busy = true;
  const old = net, nn = makeNet();
  try {
    const code = await nn.host((Math.random() * 0xffffffff) >>> 0);
    await old.send("rematch_go", { code });
    await old.leave(); bindNet(nn); await nn.ready(true);
  } catch (e) { rm.busy = false; console.error(e); }
}
async function rematchJoin(code){
  if (rm.busy) return; rm.busy = true;
  const old = net, nn = makeNet();
  try { await old.leave(); await nn.join(code); bindNet(nn); await nn.ready(true); }
  catch (e) { rm.busy = false; console.error(e); }
}
async function toLobby(){ try { await net.leave(); } catch (e) {} location.reload(); }
function makeNet(){ return createNet({ store, name: member.name, id: member.id, version: game.version }); }
function bindNet(n){
  net = n; rm = { mine: false, peer: false, busy: false };
  n.on("room", (r) => { if (n !== net) return; if (ui === "room"){ if (!r) showStart("Der Gastgeber hat den Raum geschlossen."); else showRoom(); } });
  n.on("status", (s) => { if (n !== net) return; lastStatus = s; const el = document.getElementById("dlStat"); if (el) el.textContent = statusText(s); showHud(); });
  n.on("start", (info) => { if (n === net) startCountdown(info); });
  n.on("msg:rematch_ask", () => { if (n !== net) return; rm.peer = true; if (game.rematchState) game.rematchState({ peer: true }); tryRematch(); });
  n.on("msg:rematch_go", (m) => { if (n === net && n.role === "guest" && m.d && m.d.code) rematchJoin(m.d.code); });
}

async function setup(){
  if (LOCAL){
    member = { id: "lokal-" + Math.random().toString(36).slice(2, 8), name: (P.get("name") || "Spieler").slice(0, 40) };
    return createLoopbackStore();
  }
  const C = await import("./common.js");
  const F = await import("https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js");
  box.innerHTML = `<h2>⚔️ Siedlung: Duell</h2><p class="muted">Bitte mit deinem Jörmuntösk-Zugang anmelden.</p>`;
  member = await C.requireMemberLogin({ appRootId: "duelNoRoot" });
  return createFirestoreStore({ db: C.db, doc: F.doc, collection: F.collection, getDoc: F.getDoc, setDoc: F.setDoc, updateDoc: F.updateDoc, deleteDoc: F.deleteDoc, addDoc: F.addDoc, onSnapshot: F.onSnapshot, runTransaction: F.runTransaction });
}

function showStart(err){
  ui = "start";
  box.innerHTML = `<h2>⚔️ Siedlung: Duell</h2>
  <p>Angemeldet als <b>${esc(member.name)}</b>${LOCAL ? ' <span class="muted">(lokal, nur dieser Browser)</span>' : ""}.</p>
  <p class="muted">Zwei Spieler, jeder auf seiner eigenen Insel. Einer eröffnet ein Duell, der andere tritt mit dem Code bei.</p>
  <div class="row"><button class="btn primary" id="dlHost">Neues Duell eröffnen</button></div>
  <div class="row"><input id="dlCode" maxlength="4" placeholder="CODE" autocomplete="off"><button class="btn" id="dlJoin">Beitreten</button></div>
  <div class="err" id="dlErr">${esc(err || "")}</div>
  <div class="row"><button class="btn" id="dlSolo" title="Ohne Gegner spielen, zum Üben">Allein üben</button></div>`;
  const $ = (id) => document.getElementById(id);
  $("dlHost").onclick = async () => { $("dlErr").textContent = ""; try { await net.host((Math.random() * 0xffffffff) >>> 0); showRoom(); } catch (e) { $("dlErr").textContent = e.message || String(e); } };
  const join = async () => { $("dlErr").textContent = ""; try { await net.join($("dlCode").value); showRoom(); } catch (e) { $("dlErr").textContent = e.message || String(e); } };
  $("dlJoin").onclick = join;
  $("dlCode").onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") join(); };
  $("dlCode").oninput = () => { $("dlCode").value = normCode($("dlCode").value); };
  $("dlSolo").onclick = () => { ui = "solo"; ov.hidden = true; };
}

function showRoom(){
  ui = "room";
  const r = net.room || {}, mine = r[net.role] || {}, oth = r[net.role === "host" ? "guest" : "host"];
  const seatLi = (s, label) => s && !s.left ? `<li>${s.ready ? "✅" : "⏳"} <b>${esc(s.name)}</b> <span class="muted">${label}${s.ready ? " · bereit" : ""}</span></li>` : `<li class="muted">… wartet auf ${label}</li>`;
  box.innerHTML = `<h2>⚔️ Duell-Raum</h2>
  <div class="code" id="dlRoomCode">${esc(net.code)}</div>
  <p class="muted" style="text-align:center">${net.role === "host" ? "Gib diesen Code deinem Gegner." : "Du bist dem Raum beigetreten."}</p>
  <ul>${seatLi(r.host, "Gastgeber")}${seatLi(r.guest, "Gegner")}</ul>
  <p class="muted" id="dlStat">${esc(statusText(lastStatus))}</p>
  <div class="row"><button class="btn ${mine.ready ? "on" : "primary"}" id="dlReady" ${oth && !oth.left ? "" : "disabled"}>${mine.ready ? "Bereit ✓ (zurücknehmen)" : "Bereit"}</button><button class="btn" id="dlLeave">Raum verlassen</button></div>
  <div class="err" id="dlErr"></div>`;
  document.getElementById("dlReady").onclick = () => net.ready(!mine.ready).catch((e) => { document.getElementById("dlErr").textContent = e.message; });
  document.getElementById("dlLeave").onclick = async () => { await net.leave(); showStart(); };
}

function statusText(s){
  const st = s && s.state, n = s && s.peer ? s.peer.name : "Gegner";
  if (s && s.paused && st === "verbunden") return "⏸️ " + n + " hat das Spiel im Hintergrund.";
  return ({ aus: "", wartet: "Warte auf den Gegner …", verbunden: "🟢 Verbunden mit " + n, unerreichbar: "🟠 " + n + " ist nicht erreichbar …",
    verloren: "🔴 Verbindung zu " + n + " verloren.", verlassen: "🚪 " + n + " hat das Duell verlassen.", weg: "Der Raum wurde geschlossen." })[st] || "";
}
function showHud(){
  if (ui !== "game"){ hud.hidden = true; return; }
  hud.hidden = false; const x = game.hudExtra ? game.hudExtra() : "", t = "⚔️ " + statusText(lastStatus) + (x ? " · " + x : ""); if (hud.textContent !== t) hud.textContent = t;
}

function startCountdown(info){
  ui = "count"; clearInterval(countT); ov.hidden = false;
  const tick = () => {
    const left = Math.ceil((info.startAt - Date.now()) / 1000);
    if (left > 0 && left < 10){ box.innerHTML = `<h2>⚔️ Das Duell beginnt</h2><p>gegen <b>${esc(info.peer && info.peer.name)}</b></p><div class="count">${left}</div>`; return; }
    clearInterval(countT); ui = "game"; ov.hidden = true;
    try { game.begin({ seed: info.seed, role: info.role, me: info.me, peer: info.peer, code: net.code, net, startAt: info.startAt }); } catch (e) { console.error(e); }
    showHud();
  };
  tick(); countT = setInterval(tick, 250);
}

try {
  store = await setup();
  bindNet(makeNet());
  setInterval(showHud, 1000);
  document.addEventListener("visibilitychange", () => net.setPaused(document.hidden));
  window.addEventListener("pagehide", () => { net.leave(); });
  showStart();
} catch (e) {
  box.innerHTML = `<h2>⚔️ Siedlung: Duell</h2><p class="err">Keine Verbindung möglich: ${esc(e.message || e)}</p><div class="row"><button class="btn" id="dlSolo">Allein üben</button></div>`;
  document.getElementById("dlSolo").onclick = () => { ui = "solo"; ov.hidden = true; };
}
