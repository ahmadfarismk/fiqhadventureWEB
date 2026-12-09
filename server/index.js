'use strict';
// Fiqh Adventure relay server. Rooms of <= 10, room code = 4 picture ids (8 pictures => 4096 codes).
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
const FAIL_WAIT_MS = 3000;  // after a wrong code, that IP waits this long (x fails, max 60 s) before the next join
const EMPTY_TTL_MS = 10 * 60 * 1000;
const LONE_TTL_MS = 60 * 1000;          // a room nobody else ever joined is dropped after 1 min, so codes free up fast
const MAX_BYTES = 1024;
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
const COLOR_KEYS = new Set(['skin', 'baju', 'seluar', 'kain', 'kopiah', 'tudung', 'hair']);
const ID_KEYS = new Set(['hair_style', 'rambut', 'tudung_style', 'aksesori']);

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isNum = (v, lim) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;
const isId = (v) => typeof v === 'string' && /^[a-z0-9_]{1,24}$/.test(v);
const isHex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

// Per-event payload schema. rate = minimum ms between events of that kind per client (66 ms = 15 Hz).
// clean() returns a cleaned payload, or null when invalid. host:true = only the room host may send it.
const EVENTS = {
  pos: { rate: 66, clean: (d) => isNum(d.x, 2000) && isNum(d.y, 500) && isNum(d.z, 2000) && isNum(d.r, 10) && ANIMS.has(d.a) ? { x: d.x, y: d.y, z: d.z, r: d.r, a: d.a } : null },
  emote: { rate: 500, clean: (d) => EMOTES.has(d.e) ? { e: d.e } : null },
  chat: { rate: 2000, clean: (d) => PHRASES.has(d.id) ? { id: d.id } : null },
  saf_slot: { rate: 100, clean: (d) => isInt(d.slot, 0, 63) && typeof d.on === 'boolean' ? { slot: d.slot, on: d.on } : null },
  sapu_leaf: { rate: 50, clean: (d) => isInt(d.id, 0, 999) ? { id: d.id } : null },
  kelas_slide: { rate: 200, host: true, clean: (d) => isId(d.lesson) && isInt(d.slide, 0, 99) ? { lesson: d.lesson, slide: d.slide } : null },
  kelas_answered: { rate: 200, clean: (d) => isInt(d.slide, 0, 99) ? { slide: d.slide } : null },
  wuduk_anim: { rate: 100, clean: (d) => ANIMS.has(d.a) && d.a.startsWith('wuduk_') ? { a: d.a } : null },
  clock: { rate: 1000, host: true, clean: (d) => isNum(d.hour, 48) && isInt(d.day, 1, 9999) ? { hour: d.hour, day: d.day } : null },
};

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
const fails = new Map(); // ip -> { n, until } wrong-code throttle
let nextId = 1;
const newId = () => 'p' + (nextId++).toString(36);
const send = (ws, obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };

function randomCode() {
  for (let i = 0; i < 200; i++) {
    const c = Array.from({ length: CODE_LEN }, () => crypto.randomInt(PICTURES.length));
    if (!rooms.has(c.join('-'))) return c;
  }
  return null;
}

function broadcast(room, obj, except) {
  for (const m of room.members.values()) if (m.id !== except) send(m, obj);
}

function leave(ws) {
  const room = ws.room;
  if (!room) return;
  ws.room = null;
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
  const peers = {};
  for (const m of room.members.values()) peers[m.id] = m.profile;
  if (room.members.size === 0) room.host = ws.id;
  room.members.set(ws.id, ws);
  room.peak = Math.max(room.peak || 0, room.members.size);
  send(ws, { t: 'joined', id: ws.id, code: room.code, host: room.host, peers, clock: room.clock || null });
  broadcast(room, { t: 'peer_join', id: ws.id, p: profile }, ws.id);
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
      const f = fails.get(ws.ip);
      if (m.t === 'join' && f && now < f.until) return send(ws, { t: 'error', code: 'pelan' });
      let code = m.code;
      if (m.t === 'create') code = randomCode();
      else if (!Array.isArray(code) || code.length !== CODE_LEN || !code.every((c) => isInt(c, 0, PICTURES.length - 1))) code = null;
      if (!code) return send(ws, { t: 'error', code: m.t === 'create' ? 'pelayan_penuh' : 'tidak_sah' });
      const key = code.join('-');
      let room = rooms.get(key);
      if (m.t === 'create') {
        room = { key, code, members: new Map(), host: null, timer: null, clock: null };
        rooms.set(key, room);
      } else if (!room) {
        const n = (f ? f.n : 0) + 1;
        fails.set(ws.ip, { n, until: now + Math.min(60000, FAIL_WAIT_MS * n) });
        return send(ws, { t: 'error', code: 'tiada_bilik' });
      }
      if (room.members.size >= MAX_ROOM) return send(ws, { t: 'error', code: 'bilik_penuh' });
      return enter(ws, room, profile);
    }
    case 'leave': return leave(ws);
    case 'ev': {
      const room = ws.room;
      const spec = EVENTS[m.e];
      if (!room || !spec || !m.d || typeof m.d !== 'object') return send(ws, { t: 'error', code: 'tidak_sah' });
      if (spec.host && room.host !== ws.id) return send(ws, { t: 'error', code: 'bukan_hos' });
      if (now - (ws.last[m.e] || 0) < spec.rate) {
        if (m.e === 'chat') send(ws, { t: 'error', code: 'pelan' }); // chat: tell the kid to slow down
        return; // everything else: drop silently
      }
      const d = spec.clean(m.d);
      if (!d) return send(ws, { t: 'error', code: 'tidak_sah' });
      ws.last[m.e] = now;
      if (m.e === 'clock') room.clock = d;
      return broadcast(room, { t: 'ev', from: ws.id, e: m.e, d }, ws.id);
    }
    default: return send(ws, { t: 'error', code: 'tidak_sah' });
  }
}

// ---- per-IP bookkeeping ----
const perIp = new Map();     // ip -> open sockets
const creates = new Map();   // ip -> timestamps of recent room creations

// Behind Render, Fly or Railway the socket address is the proxy, so read the forwarded client IP.
// These headers can be faked when the server is exposed directly; the global MAX_CLIENTS cap still holds.
function clientIp(req) {
  const h = req.headers;
  const fwd = h['fly-client-ip'] || h['cf-connecting-ip'] || (h['x-forwarded-for'] || '').split(',')[0];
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
  ws.id = newId(); ws.room = null; ws.last = {}; ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (data, isBinary) => {
    if (isBinary) return ws.close(1003);
    let m; try { m = JSON.parse(data.toString()); } catch { return send(ws, { t: 'error', code: 'tidak_sah' }); }
    try { handle(ws, m); } catch (e) { console.error('handler error', e); }
  });
  ws.on('close', () => leave(ws));
  ws.on('error', () => {});
});
// Drop dead sockets (a closed laptop lid sends no close frame).
const beat = setInterval(() => {
  wss.clients.forEach((ws) => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); });
  const now = Date.now();
  for (const [ip, f] of fails) if (now > f.until + 600000) fails.delete(ip);  // forget old throttles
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
