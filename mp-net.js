// Siedlung: Duell – Netzwerkschicht (Etappe 2).
// Net = Sitzung zwischen zwei Spielern: Raum mit Code, Bereit-Status, Herzschlag, Nachrichten.
// Speicher (store) gibt es in zwei Fassungen:
//   createLoopbackStore()  – im selben Browser über BroadcastChannel (Tests, Üben ohne Internet)
//   createFirestoreStore() – Firestore, Sammlung "siedlung_duelle" mit Untersammlung "nachrichten"
// Jeder Spieler ist für seine eigene Insel massgebend, über das Netz gehen nur kleine Ereignisse.

export const COL_DUELLE = "siedlung_duelle";
export const HB_MS = 5000;          // Herzschlag (Firestore-Kontingent: lieber selten)
export const STALE_MS = 15000;      // danach «Gegner nicht erreichbar»
export const LOST_MS = 60000;       // danach gilt der Gegner als ausgestiegen
export const ROOM_MAX_AGE = 3 * 3600 * 1000;
const CODE_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeCode(rnd = Math.random){ let s = ""; for (let i = 0; i < 4; i++) s += CODE_ABC[Math.floor(rnd() * CODE_ABC.length)]; return s; }
export function normCode(c){ return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4); }
const clone = (o) => o == null ? o : JSON.parse(JSON.stringify(o));
function applyPatch(obj, patch){
  for (const k in patch){
    const p = k.split("."); let o = obj;
    for (let i = 0; i < p.length - 1; i++){ if (o[p[i]] == null || typeof o[p[i]] !== "object") o[p[i]] = {}; o = o[p[i]]; }
    o[p[p.length - 1]] = clone(patch[k]);
  }
  return obj;
}

/* ---------- Loopback: alle Fenster desselben Browsers teilen sich die Räume ---------- */
export function createLoopbackStore(channel = "siedlung-duell-lokal"){
  const rooms = new Map(), msgs = new Map(), roomW = new Map(), msgW = new Map();
  const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(channel) : null;
  const fireRoom = (code) => { for (const cb of roomW.get(code) || []) cb(clone(rooms.get(code) || null)); };
  const fireMsg = (code, list) => { for (const cb of msgW.get(code) || []) cb(clone(list)); };
  const local = {
    set(code, data){ if (data == null) rooms.delete(code); else rooms.set(code, data); fireRoom(code); },
    msg(code, m){ const l = msgs.get(code) || []; if (l.some((x) => x.id === m.id)) return; l.push(m); msgs.set(code, l); fireMsg(code, [m]); }
  };
  let synced;
  const ready = new Promise((res) => { synced = res; });
  if (bc){
    bc.onmessage = (e) => {
      const m = e.data || {};
      if (m.op === "set") local.set(m.code, m.data);
      else if (m.op === "patch"){ const cur = rooms.get(m.code); if (cur) local.set(m.code, applyPatch(clone(cur), m.patch)); }
      else if (m.op === "msg") local.msg(m.code, m.msg);
      else if (m.op === "sync?") bc.postMessage({ op: "state", rooms: [...rooms], msgs: [...msgs] });
      else if (m.op === "state"){
        for (const [c, d] of m.rooms) if (!rooms.has(c)) local.set(c, d);
        for (const [c, l] of m.msgs) for (const x of l) local.msg(c, x);
        synced();
      }
    };
    bc.postMessage({ op: "sync?" });
    setTimeout(synced, 250);
  } else synced();
  const put = (code, data) => { local.set(code, clone(data)); if (bc) bc.postMessage({ op: "set", code, data: clone(data) }); };
  return {
    kind: "lokal",
    async getRoom(code){ await ready; return clone(rooms.get(code) || null); },
    async createRoom(code, data, canReplace){ await ready; const old = rooms.get(code); if (old && !canReplace(old)) return false; put(code, data); return true; },
    async updateRoom(code, fn){ await ready; const cur = clone(rooms.get(code) || null); const patch = fn(cur); if (!patch) return null; const nd = applyPatch(cur || {}, patch);
      local.set(code, nd); if (bc) bc.postMessage(cur ? { op: "patch", code, patch: clone(patch) } : { op: "set", code, data: clone(nd) }); return clone(nd); },
    // wie Firestore updateDoc: nur die genannten Felder ändern (sonst überschreibt eine veraltete Kopie fremde Änderungen)
    async patchRoom(code, patch){ await ready; const cur = rooms.get(code); if (!cur) return; local.set(code, applyPatch(clone(cur), patch)); if (bc) bc.postMessage({ op: "patch", code, patch: clone(patch) }); },
    async deleteRoom(code){ await ready; put(code, null); },
    watchRoom(code, cb){ const l = roomW.get(code) || []; l.push(cb); roomW.set(code, l); ready.then(() => cb(clone(rooms.get(code) || null))); return () => roomW.set(code, (roomW.get(code) || []).filter((f) => f !== cb)); },
    async addMsg(code, m){ await ready; const msg = Object.assign({ id: m.from + "-" + m.seq }, clone(m)); local.msg(code, msg); if (bc) bc.postMessage({ op: "msg", code, msg }); },
    watchMsgs(code, cb){ const l = msgW.get(code) || []; l.push(cb); msgW.set(code, l); ready.then(() => { const have = msgs.get(code); if (have && have.length) cb(clone(have)); }); return () => msgW.set(code, (msgW.get(code) || []).filter((f) => f !== cb)); },
    close(){ if (bc) bc.close(); }
  };
}

/* ---------- Firestore ---------- */
// fs: {db, doc, collection, getDoc, setDoc, updateDoc, deleteDoc, addDoc, onSnapshot, runTransaction}
export function createFirestoreStore(fs){
  const { db } = fs, rdoc = (code) => fs.doc(db, COL_DUELLE, code), mcol = (code) => fs.collection(db, COL_DUELLE, code, "nachrichten");
  return {
    kind: "firestore",
    async getRoom(code){ const s = await fs.getDoc(rdoc(code)); return s.exists() ? s.data() : null; },
    async createRoom(code, data, canReplace){
      return fs.runTransaction(db, async (tx) => { const s = await tx.get(rdoc(code)); if (s.exists() && !canReplace(s.data())) return false; tx.set(rdoc(code), data); return true; });
    },
    async updateRoom(code, fn){
      return fs.runTransaction(db, async (tx) => { const s = await tx.get(rdoc(code)); const cur = s.exists() ? s.data() : null; const patch = fn(clone(cur)); if (!patch) return null; tx.update(rdoc(code), patch); return applyPatch(cur || {}, patch); });
    },
    async patchRoom(code, patch){ await fs.updateDoc(rdoc(code), patch); },
    async deleteRoom(code){ await fs.deleteDoc(rdoc(code)); },
    watchRoom(code, cb){ return fs.onSnapshot(rdoc(code), (s) => cb(s.exists() ? s.data() : null), () => {}); },
    async addMsg(code, m){ await fs.addDoc(mcol(code), m); },
    watchMsgs(code, cb){ return fs.onSnapshot(mcol(code), (q) => { const add = q.docChanges().filter((c) => c.type === "added").map((c) => Object.assign({ id: c.doc.id }, c.doc.data())); if (add.length) cb(add); }, () => {}); },
    close(){}
  };
}

/* ---------- Sitzung ---------- */
// opts: {store, name, id, version, now?}
// Ereignisse (on): "room" (Raumdaten), "status" ({peer, state, paused}), "start" ({seed, startAt, role, me, peer}),
//                  "msg" (jede Nachricht), "msg:<typ>" (Nachrichten eines Typs), "error"
export function createNet(opts){
  const store = opts.store, me = { id: String(opts.id || Math.random().toString(36).slice(2)), name: String(opts.name || "Spieler").slice(0, 40) };
  const version = String(opts.version || "?"), now = opts.now || (() => Date.now());
  const ev = new Map(), seen = new Set();
  let code = null, role = null, room = null, unRoom = null, unMsg = null, hbT = null, tickT = null, seq = 0;
  let peerHb = null, peerSeenAt = 0, started = false, status = "aus", paused = false;
  const emit = (e, d) => { for (const f of ev.get(e) || []) { try { f(d); } catch (x) { console.error(x); } } };
  const other = () => role === "host" ? "guest" : "host";
  const alive = (r, t) => !!r && t - (r.created || 0) < ROOM_MAX_AGE && r.state !== "end" && t - Math.max(r.host && r.host.hb || 0, r.guest && r.guest.hb || 0) < LOST_MS * 2;

  function computeStatus(){
    const p = room && room[other()];
    let s;
    if (!room) s = code ? "weg" : "aus";
    else if (!p) s = "wartet";
    else if (p.left) s = "verlassen";
    else { const age = now() - peerSeenAt; s = age > LOST_MS ? "verloren" : age > STALE_MS ? "unerreichbar" : "verbunden"; }
    const pp = !!(p && p.paused);
    if (s !== status || pp !== paused){ status = s; paused = pp; emit("status", { state: s, paused: pp, peer: p ? { name: p.name, ready: !!p.ready } : null }); }
  }
  function onRoom(r){
    room = r;
    const p = r && r[other()];
    if (p && p.hb !== peerHb){ peerHb = p.hb; peerSeenAt = now(); }
    emit("room", clone(r));
    if (r && role === "host" && r.state === "lobby" && r.host && r.guest && r.host.ready && r.guest.ready && !r.guest.left)
      store.patchRoom(code, { state: "run", startAt: now() + 3000 }).catch((e) => emit("error", e));
    if (r && r.state === "run" && !started){ started = true; emit("start", { seed: r.seed, startAt: r.startAt, role, me: clone(r[role]), peer: clone(r[other()]) }); }
    computeStatus();
  }
  function onMsgs(list){
    list.sort((a, b) => (a.t || 0) - (b.t || 0) || (a.seq || 0) - (b.seq || 0));
    for (const m of list){ if (!m || m.from === me.id || seen.has(m.id)) continue; seen.add(m.id); emit("msg", m); emit("msg:" + m.type, m); }
  }
  function attach(c, r){
    code = c; role = r; peerSeenAt = now();
    unRoom = store.watchRoom(code, onRoom); unMsg = store.watchMsgs(code, onMsgs);
    hbT = setInterval(beat, HB_MS); tickT = setInterval(computeStatus, 1000);
  }
  let extraFn = null;
  function beat(){
    if (!code || !room) return;
    const p = { [role + ".hb"]: now(), [role + ".paused"]: paused_self };
    if (extraFn) { try { const x = extraFn() || {}; for (const k in x) p[role + "." + k] = x[k]; } catch (e) {} }
    store.patchRoom(code, p).catch(() => {});
  }
  let paused_self = false;
  const seat = () => ({ id: me.id, name: me.name, ready: false, hb: now(), paused: false });

  const api = {
    me, get code(){ return code; }, get role(){ return role; }, get room(){ return clone(room); }, get status(){ return status; }, store,
    on(e, f){ const l = ev.get(e) || []; l.push(f); ev.set(e, l); return () => ev.set(e, (ev.get(e) || []).filter((x) => x !== f)); },
    async host(seed, rnd){
      for (let i = 0; i < 8; i++){
        const c = makeCode(rnd), t = now();
        const data = { code: c, version, seed: seed >>> 0, state: "lobby", created: t, startAt: 0, host: seat(), guest: null };
        if (await store.createRoom(c, data, (old) => !alive(old, t))){ attach(c, "host"); return c; }
      }
      throw new Error("Kein freier Raumcode gefunden. Bitte nochmals versuchen.");
    },
    async join(c){
      c = normCode(c); if (c.length !== 4) throw new Error("Der Code hat 4 Zeichen.");
      let why = null;
      const t = now();
      const res = await store.updateRoom(c, (r) => {
        if (!r || !alive(r, t)) { why = "Diesen Raum gibt es nicht (mehr)."; return null; }
        if (r.version !== version) { why = "Der Gegner hat eine andere Spielversion (" + r.version + "). Bitte beide die Seite neu laden."; return null; }
        if (r.host && r.host.id === me.id) { why = "Das ist dein eigener Raum."; return null; }
        if (r.state !== "lobby") { why = "Das Duell in diesem Raum läuft schon."; return null; }
        if (r.guest && !r.guest.left && r.guest.id !== me.id) { why = "Der Raum ist schon voll."; return null; }
        return { guest: seat() };
      });
      if (!res) throw new Error(why || "Beitreten fehlgeschlagen.");
      attach(c, "guest"); return res;
    },
    async ready(on = true){ if (code) await store.patchRoom(code, { [role + ".ready"]: !!on }); },
    send(type, d){ if (!code) return Promise.resolve(); seq++; return store.addMsg(code, { from: me.id, type: String(type), d: d == null ? null : d, seq, t: now() }); },
    setBeatExtra(fn){ extraFn = typeof fn === "function" ? fn : null; },   // z. B. Punkte, gehen mit dem Herzschlag mit (keine zusätzlichen Schreibvorgänge)
    beat,
    setPaused(p){ if (paused_self === !!p) return; paused_self = !!p; beat(); },
    tick: computeStatus,
    async leave(){
      const c = code, r = role, wasRoom = room;
      clearInterval(hbT); clearInterval(tickT); if (unRoom) unRoom(); if (unMsg) unMsg();
      code = role = room = null; started = false; status = "aus";
      if (!c) return;
      try {
        const o = wasRoom && wasRoom[r === "host" ? "guest" : "host"];
        if ((r === "host" && wasRoom && wasRoom.state === "lobby") || !o || o.left) await store.deleteRoom(c);   // als Letzter raus: Raum abräumen
        else await store.patchRoom(c, r === "guest" && wasRoom && wasRoom.state === "lobby" ? { guest: null } : { [r + ".left"]: true });
      } catch (e) {}
    }
  };
  return api;
}
