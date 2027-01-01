'use strict';
// Fiqh Adventure relay server. Rooms of <= 10, room code = 4 different picture ids (8 pictures => 1680 codes).
// Wrong join codes are throttled per IP so codes cannot be guessed by trying them all.
// The server only relays validated JSON; it stores nothing but live room state. There is NO free text:
// every string must be one of the enumerated ids below (red line 4). See README.md for the protocol.
const http = require('http');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const env = process.env;
const PORT = Number(env.PORT) || 9080;
const MAX_ROOM = 10;
const CODE_LEN = 4;
// Wrong codes allowed per address before it has to wait. A whole class shares one address, so one child's typo must not
// block the others; a room only exposes walking and fixed phrases, so this only has to stop trying every code.
const FAIL_MAX = Number(env.FAIL_MAX) || 30;
const FAIL_WINDOW_MS = 5 * 60 * 1000;
const EMPTY_TTL_MS = 10 * 60 * 1000;
const LONE_TTL_MS = 2 * 60 * 1000;      // a room nobody else ever joined is dropped sooner (longer than a client's 60 s of rejoin tries)
const GRACE_MS = Number(env.GRACE_MS) || 20 * 1000;
const BUNDLE_MS = 40;
const BOOT = Date.now();
const REOPEN_MS = 5 * 60 * 1000;
const MAX_BYTES = 1024;
const MAX_BACKLOG = 64 * 1024;          // a receiver this far behind skips position updates (its next sync catches up)
const LEAVES = 40;                      // roleplay_jobs SAPU.TOTAL_LEAVES: leaf id = round * 40 + leaf
// Public-host limits (D-01). Room creation is rate limited per IP so one source cannot fill the code space.
// Classrooms share one IP behind the school router, so the per-IP numbers are generous.
const MAX_CLIENTS = Number(env.MAX_CLIENTS) || 500;
const MAX_PER_IP = Number(env.MAX_PER_IP) || 60;
const CREATES_PER_MIN_PER_IP = Number(env.CREATES_PER_MIN_PER_IP) || 20;
// Optional comma list of allowed page origins, e.g. "https://html-classic.itch.zone,.itch.zone,http://localhost:8060".
// An entry starting with "." matches any subdomain. Empty = allow all. Native builds send no Origin and are allowed.
const ALLOWED_ORIGINS = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

// ---- enumerations (keep in sync with godot/net/names.json and godot/net/phrases.json) ----
const PICTURES = ['kucing', 'bulan', 'padi', 'bintang', 'layang', 'perahu', 'buku', 'lampu'];
const NAME_COUNT = 12;   // size of names.json "nama"
const ANIMAL_COUNT = 8;  // size of names.json "haiwan"
const PHRASES = new Set(['hai', 'jom', 'tunggu', 'terima_kasih', 'betul', 'tak_apa', 'jom_masjid', 'jom_belajar',
  'nak_sapu', 'bagus', 'maaf', 'tolong', 'jom_ulang_kaji', 'jumpa_lagi', 'salam']);
const ANIMS = new Set(['idle', 'walk', 'run', 'sit', 'talk', 'wave', 'point', 'clap', 'think', 'sweep', 'carry', 'read',
  'write', 'wuduk_niat', 'wuduk_tangan_pergelangan', 'wuduk_kumur', 'wuduk_hidung', 'wuduk_muka', 'wuduk_tangan_kanan',
  'wuduk_tangan_kiri', 'wuduk_kepala', 'wuduk_telinga', 'wuduk_kaki_kanan', 'wuduk_kaki_kiri', 'wuduk_doa']);
const EMOTES = new Set(['wave', 'clap']);
const VEHICLES = new Set(['basikal', 'skuter', 'skuter_klasik']);
const COLOR_KEYS = new Set(['skin', 'baju', 'seluar', 'kain', 'kopiah', 'tudung', 'hair']);
// kepala/atas/bawah/set = worn shop item ids; the game dresses the friend from them (features/roleplay/kedai.gd look_for)
const ID_KEYS = new Set(['kepala', 'atas', 'bawah', 'set', 'hair_style', 'rambut', 'tudung_style', 'aksesori']);

// Games with friends (web/src/games/bersama.js): which game, which step, a session number and a few numbers.
const MAIN_G = new Set(['lumba', 'congkak', 'penalti']);
const MAIN_K = new Set(['ajak', 'sertai', 'tolak', 'batal', 'mula', 'gerak', 'skor', 'habis', 'keluar']);

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isNum = (v, lim) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;
const isId = (v) => typeof v === 'string' && /^[a-z0-9_]{1,24}$/.test(v);
const isHex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

// Per-event payload schema. rate = minimum ms between events of that kind per client (66 ms = 15 Hz); burst = how many
// may come at once as long as the average stays under the rate.
// clean() returns a cleaned payload, or null when invalid. host:true = only the room host may send it.
const EVENTS = {
  pos: { rate: 66, burst: 20, clean: cleanPos },  // a phone's messages often arrive several at once after a short stall
  look: { rate: 500, clean: cleanLook },
  emote: { rate: 500, clean: (d) => EMOTES.has(d.e) ? { e: d.e } : null },
  chat: { rate: 2000, clean: (d) => PHRASES.has(d.id) ? { id: d.id } : null },
  foto: { rate: 5000, clean: cleanFoto },
  saf_slot: { rate: 100, clean: (d) => isInt(d.slot, 0, 63) && typeof d.on === 'boolean' ? { slot: d.slot, on: d.on } : null },
  sapu_leaf: { rate: 50, clean: (d) => Array.isArray(d.ids) && d.ids.length > 0 && d.ids.length <= LEAVES && d.ids.every((i) => isInt(i, 0, 99999)) ? { ids: d.ids } : null },
  kelas_slide: { rate: 200, host: true, clean: (d) => isId(d.lesson) && isInt(d.slide, 0, 99) ? { lesson: d.lesson, slide: d.slide } : null },
  kelas_answered: { rate: 200, clean: (d) => isInt(d.slide, 0, 99) ? { slide: d.slide } : null },
  wuduk_anim: { rate: 100, clean: (d) => ANIMS.has(d.a) && d.a.startsWith('wuduk_') ? { a: d.a } : null },
  main: { rate: 100, burst: 10, clean: cleanMain },
  clock: { rate: 1000, host: true, clean: (d) => isNum(d.hour, 48) && isInt(d.day, 1, 9999) ? { hour: d.hour, day: d.day } : null },
};

// A photo travels as numbers: where the child and the camera were, and which caption, stickers, colour, pose, face and lens were picked from
// web/src/data/foto.js (list sizes below). The friend's game draws it again. No picture and no text ever passes through here.
const FOTO = { c: 16, s: 10, w: 6, g: 4, m: 6, l: 6 };
function cleanFoto(d) {
  const r = { k: d.k ? 1 : 0 };
  for (const [key, lim] of [['x', 2000], ['y', 500], ['z', 2000], ['r', 10], ['f', 120], ['a', 4], ['cy', 1]]) { if (!isNum(d[key], lim)) return null; r[key] = d[key]; }
  if (r.f < 5 || r.a < 0.2) return null;
  if (!Array.isArray(d.u) || d.u.length !== 3 || !d.u.every((v) => isNum(v, 2000)) || !Array.isArray(d.q) || d.q.length !== 4 || !d.q.every((v) => isNum(v, 1.01))) return null;
  r.u = d.u; r.q = d.q;
  for (const key of ['w', 'g', 'm', 'l']) { if (!isInt(d[key], 0, FOTO[key] - 1)) return null; r[key] = d[key]; }
  if (!isInt(d.c, -1, FOTO.c - 1)) return null; r.c = d.c;
  if (!Array.isArray(d.s) || d.s.length > 4 || !d.s.every((s) => Array.isArray(s) && s.length === 3 && isInt(s[0], 0, FOTO.s - 1) && isNum(s[1], 1) && isNum(s[2], 1))) return null;
  r.s = d.s; return r;
}

// r: any finite angle is accepted and wrapped. A child who keeps turning one way passes 10 rad, and refusing that made
// them freeze and then vanish for everyone else.
function cleanPos(d) {
  if (!isNum(d.x, 2000) || !isNum(d.y, 500) || !isNum(d.z, 2000) || !isNum(d.r, 1e6) || !ANIMS.has(d.a)) return null;
  const out = { x: d.x, y: d.y, z: d.z, r: Math.round(Math.atan2(Math.sin(d.r), Math.cos(d.r)) * 100) / 100, a: d.a };
  if (VEHICLES.has(d.v)) out.v = d.v;
  if (isInt(d.t, 0, 1e12)) out.t = d.t;  // sender's own clock in ms: lets friends replay the walk evenly
  if (isInt(d.b, 0, 7)) out.b = d.b;  // what the child is busy with, as a number
  return out;
}

// `to` must be ids of others in the room. One that just left is dropped, not refused: games take "tidak_sah" to mean
// a relay too old for this event, so only a badly formed message may answer that.
function cleanMain(d, ws) {
  if (!MAIN_G.has(d.g) || !MAIN_K.has(d.k) || !isInt(d.s, 0, 999999)) return null;
  const out = { g: d.g, k: d.k, s: d.s };
  if (d.to !== undefined) {
    if (!Array.isArray(d.to) || d.to.length > MAX_ROOM || !d.to.every(isId)) return null;
    out.to = [...new Set(d.to)].filter((id) => id !== ws.id && ws.room.members.has(id));
  }
  if (d.n !== undefined) { if (!isInt(d.n, 0, 9999)) return null; out.n = d.n; }
  if (d.v !== undefined) { if (!Array.isArray(d.v) || d.v.length > 6 || !d.v.every((v) => isNum(v, 2000))) return null; out.v = d.v; }
  return out;
}

function cleanLook(l) {
  if (!l || typeof l !== 'object') return null;
  if (l.gender !== 'L' && l.gender !== 'P') return null;
  const out = { gender: l.gender, age: ['kanak', 'remaja', 'dewasa', 'warga'].includes(l.age) ? l.age : 'kanak' };
  let n = 0;
  for (const [k, v] of Object.entries(l)) {
    if (++n > 16) break;
    if (COLOR_KEYS.has(k)) { if (v === null || isHex(v)) out[k] = v; }
    else if (ID_KEYS.has(k)) { if (v === null || isId(v)) out[k] = v; }
  }
  return out;
}

// ---- state ----
const rooms = new Map(); // code string "a-b-c-d" -> room
const fails = new Map(); // ip -> { n, t0 } wrong codes in the current window
let nextId = Date.now();  // counts up and never repeats, also across a restart, so nobody is mistaken for a friend from before
const newId = () => 'p' + (nextId++).toString(36);
const send = (ws, obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };

function randomCode() {
  for (let i = 0; i < 200; i++) {
    const left = PICTURES.map((_, k) => k);  // no repeats: easier to say out loud
    const c = Array.from({ length: CODE_LEN }, () => left.splice(crypto.randomInt(left.length), 1)[0]);
    if (!rooms.has(c.join('-'))) return c;
  }
  return null;
}

function broadcast(room, obj, except, skippable, only) {
  const text = JSON.stringify(obj);
  for (const m of room.members.values()) {
    if (m.id === except || (only && !only.includes(m.id)) || m.readyState !== 1 || (skippable && m.bufferedAmount > MAX_BACKLOG)) continue;
    bundle(m);
    m.send(text);
  }
}

// Hold what goes to one player for a moment and write it in one go: in a full room that is most of the server's work.
// Still separate messages to the client.
function bundle(ws) {
  const s = ws._socket;
  if (!s || s.writableCorked) return;
  s.cork();
  setTimeout(() => s.uncork(), BUNDLE_MS);
}

// Everything a client needs to be right again, whatever it missed: sent on joining and on every "sync".
function snapshot(ws, t) {
  const room = ws.room;
  const peers = {};
  for (const m of room.members.values()) if (m !== ws) peers[m.id] = m.pos ? { ...m.profile, d: m.pos } : m.profile;
  return { t, id: ws.id, code: room.code, host: room.host, peers, start: { ...room.start, ago: Date.now() - room.t0 }, sapu: [...room.sapu] };
}

// Leaves swept this round. A leaf of a later round means everyone moved on, so the old round is forgotten.
function swept(room, ids) {
  const round = (i) => Math.floor(i / LEAVES);
  for (const i of ids) {
    const cur = room.sapu.size ? round(room.sapu.values().next().value) : -1;
    if (round(i) > cur) room.sapu.clear();
    if (round(i) >= cur) room.sapu.add(i);
  }
}

function leave(ws) {
  const room = ws.room;
  if (!room) return;
  ws.room = null;
  ws.pos = null;
  room.members.delete(ws.id);
  broadcast(room, { t: 'peer_leave', id: ws.id });
  if (room.members.size === 0) {
    const ttl = room.peak > 1 ? EMPTY_TTL_MS : LONE_TTL_MS;
    room.timer = setTimeout(() => { if (room.members.size === 0) rooms.delete(room.key); }, ttl);
  } else if (room.host === ws.id) {
    room.host = room.members.keys().next().value;
    broadcast(room, { t: 'host', id: room.host });
  }
}

function enter(ws, room, profile) {
  if (room.timer) { clearTimeout(room.timer); room.timer = null; }
  ws.room = room;
  ws.profile = profile;
  if (room.members.size === 0) room.host = ws.id;
  room.members.set(ws.id, ws);
  room.peak = Math.max(room.peak || 0, room.members.size);
  send(ws, { ...snapshot(ws, 'joined'), key: ws.key, clock: room.clock || null });
  broadcast(room, { t: 'peer_join', id: ws.id, p: profile }, ws.id);
}

// A dropped connection comes back before its old socket was noticed as dead: same player, so nobody sees a leave + join
// and a full room still has their place. key is a secret only that client was given.
function resume(ws, old, profile) {
  const room = old.room;
  ws.id = old.id; ws.key = old.key; ws.room = room; ws.profile = profile; ws.pos = old.pos;
  old.room = null;
  room.members.set(ws.id, ws);
  old.terminate();
  send(ws, { ...snapshot(ws, 'joined'), key: ws.key, clock: room.clock || null });
  broadcast(room, { t: 'ev', from: ws.id, e: 'look', d: profile.look }, ws.id);
}

function profileOf(m) {
  const look = cleanLook(m.look);
  if (!look || !isInt(m.n, 0, NAME_COUNT - 1) || !isInt(m.a, 0, ANIMAL_COUNT - 1)) return null;
  return { n: m.n, a: m.a, look };
}

function handle(ws, m) {
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return send(ws, { t: 'error', code: 'tidak_sah' });
  const now = Date.now();
  switch (m.t) {
    case 'create':
    case 'join': {
      if (ws.room) return send(ws, { t: 'error', code: 'sudah_dalam_bilik' });
      if (now - (ws.last._room || 0) < 1000) return send(ws, { t: 'error', code: 'pelan' });
      ws.last._room = now;
      if (m.t === 'create' && !allowCreate(ws.ip, now)) return send(ws, { t: 'error', code: 'pelayan_penuh' });
      const profile = profileOf(m);
      if (!profile) return send(ws, { t: 'error', code: 'tidak_sah' });
      let f = fails.get(ws.ip);
      if (f && now - f.t0 > FAIL_WINDOW_MS) { fails.delete(ws.ip); f = null; }
      if (m.t === 'join' && f && f.n >= FAIL_MAX) return send(ws, { t: 'error', code: 'pelan' });
      let code = m.code;
      if (m.t === 'create') code = randomCode();
      else if (!Array.isArray(code) || code.length !== CODE_LEN || !code.every((c) => isInt(c, 0, PICTURES.length - 1))) code = null;
      if (!code) return send(ws, { t: 'error', code: m.t === 'create' ? 'pelayan_penuh' : 'tidak_sah' });
      const key = code.join('-');
      let room = rooms.get(key);
      // again: they were in this room when the server restarted (a free host does that whenever it likes). The first one
      // back opens it again with the same pictures and time. Only just after a start, or it would help guessing codes.
      const reopen = m.t === 'join' && !room && m.again === true && now - BOOT < REOPEN_MS && allowCreate(ws.ip, now);
      if (m.t === 'create' || reopen) {
        // The room's own clock: every client works the time out from where it started and how long ago (clock.gd room_*).
        const start = { hour: isNum(m.hour, 24) && m.hour >= 0 ? m.hour % 24 : 10, day: isInt(m.day, 1, 99999) ? m.day : 1 };
        room = { key, code, members: new Map(), host: null, timer: null, clock: null, start, t0: now, sapu: new Set() };
        rooms.set(key, room);
      } else if (!room) {
        if (f) f.n++; else fails.set(ws.ip, { n: 1, t0: now });
        return send(ws, { t: 'error', code: 'tiada_bilik' });
      }
      const old = typeof m.key === 'string' ? [...room.members.values()].find((x) => x.key === m.key) : null;
      if (old) return resume(ws, old, profile);
      if (room.members.size >= MAX_ROOM) return send(ws, { t: 'error', code: 'bilik_penuh' });
      return enter(ws, room, profile);
    }
    case 'leave': return leave(ws);
    case 'sync': {
      if (!ws.room) return send(ws, { t: 'error', code: 'tiada_bilik' });
      if (now - (ws.last._sync || 0) < 300) return;
      ws.last._sync = now;
      return send(ws, snapshot(ws, 'sync'));
    }
    case 'ev': {
      const room = ws.room;
      const spec = EVENTS[m.e];
      if (!room || !spec || !m.d || typeof m.d !== 'object') return send(ws, { t: 'error', code: 'tidak_sah' });
      if (spec.host && room.host !== ws.id) return send(ws, { t: 'error', code: 'bukan_hos' });
      const due = Math.max(ws.last[m.e] || 0, now - spec.rate * (spec.burst || 1)) + spec.rate;
      if (due > now) {
        if (m.e === 'chat') send(ws, { t: 'error', code: 'pelan' }); // chat: tell the kid to slow down
        return; // everything else: drop silently
      }
      const d = spec.clean(m.d, ws);
      if (!d) return send(ws, { t: 'error', code: 'tidak_sah' });
      ws.last[m.e] = due;
      if (m.e === 'clock') room.clock = d;
      else if (m.e === 'pos') ws.pos = d;
      else if (m.e === 'look') ws.profile.look = d;
      else if (m.e === 'sapu_leaf') swept(room, d.ids);
      return broadcast(room, { t: 'ev', from: ws.id, e: m.e, d }, ws.id, m.e === 'pos', m.e === 'main' ? d.to : undefined);
    }
    default: return send(ws, { t: 'error', code: 'tidak_sah' });
  }
}

// ---- per-IP bookkeeping ----
const perIp = new Map();     // ip -> open sockets
const creates = new Map();   // ip -> timestamps of recent room creations

// Behind Render, Fly or Railway the socket address is the proxy, so read the forwarded client IP. Render sits behind
// Cloudflare, which always overwrites cf-connecting-ip, so that one is trusted first: a visitor can fake the others.
// All of them can be faked when the server is exposed directly; the global MAX_CLIENTS cap still holds.
function clientIp(req) {
  const h = req.headers;
  const fwd = h['cf-connecting-ip'] || h['fly-client-ip'] || (h['x-forwarded-for'] || '').split(',')[0];
  return (String(fwd).trim() || req.socket.remoteAddress || '?').slice(0, 64);
}

function allowCreate(ip, now) {
  const list = (creates.get(ip) || []).filter((t) => now - t < 60000);
  if (list.length >= CREATES_PER_MIN_PER_IP) { creates.set(ip, list); return false; }
  list.push(now);
  creates.set(ip, list);
  return true;
}
const sweep = setInterval(() => {
  const now = Date.now();
  for (const [ip, list] of creates) if (!list.some((t) => now - t < 60000)) creates.delete(ip);
}, 60000);
sweep.unref();

function originAllowed(origin) {
  if (!ALLOWED_ORIGINS.length || !origin) return true;
  let host;
  try { host = new URL(origin).hostname.toLowerCase(); } catch { return false; }
  origin = origin.toLowerCase();
  return ALLOWED_ORIGINS.some((a) => (a.startsWith('.') ? host.endsWith(a) || host === a.slice(1) : origin === a));
}

// ---- http (health) + ws ----
const server = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    const clients = [...rooms.values()].reduce((n, r) => n + r.members.size, 0);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    return res.end(JSON.stringify({ ok: true, rooms: rooms.size, clients }));
  }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ server, maxPayload: MAX_BYTES });
wss.on('connection', (ws, req) => {
  ws.ip = clientIp(req);
  if (!originAllowed(req.headers.origin)) return ws.close(1008, 'origin');
  if (wss.clients.size > MAX_CLIENTS) return ws.close(1013, 'penuh');
  const n = (perIp.get(ws.ip) || 0) + 1;
  if (n > MAX_PER_IP) return ws.close(1013, 'penuh');
  perIp.set(ws.ip, n);
  ws.on('close', () => { const c = (perIp.get(ws.ip) || 1) - 1; if (c > 0) perIp.set(ws.ip, c); else perIp.delete(ws.ip); });
  ws.id = newId(); ws.key = crypto.randomBytes(12).toString('hex'); ws.room = null; ws.last = {}; ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (data, isBinary) => {
    if (isBinary) return ws.close(1003);
    let m; try { m = JSON.parse(data.toString()); } catch { return send(ws, { t: 'error', code: 'tidak_sah' }); }
    try { handle(ws, m); } catch (e) { console.error('handler error', e); }
  });
  // 1006 = cut off without a goodbye (lost Wi-Fi): keep the place for a moment so a rejoin with the key is not a leave + join.
  ws.on('close', (code) => code === 1006 && ws.room ? setTimeout(() => leave(ws), GRACE_MS) : leave(ws));
  ws.on('error', () => {});
});
// Drop dead sockets (a closed laptop lid sends no close frame).
const beat = setInterval(() => {
  wss.clients.forEach((ws) => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); });
  const now = Date.now();
  for (const [ip, f] of fails) if (now - f.t0 > FAIL_WINDOW_MS) fails.delete(ip);
}, 15000);
wss.on('close', () => clearInterval(beat));

// Hosts send SIGTERM on redeploy: say goodbye so clients show "disconnected" at once instead of waiting.
function shutdown() {
  console.log('shutting down');
  for (const ws of wss.clients) ws.close(1001, 'restart');
  server.close();
  setTimeout(() => process.exit(0), 2000).unref();
}

if (require.main === module) {
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  server.listen(PORT, () => console.log(`relay on :${PORT} (max ${MAX_CLIENTS} clients, ${MAX_PER_IP}/ip, origins: ${ALLOWED_ORIGINS.join(' ') || 'any'})`));
}
module.exports = { server, wss, rooms };
