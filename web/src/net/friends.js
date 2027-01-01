// What you see of the other players: one avatar per friend with a name, their walk, vehicle, work and quick-chat bubble, plus our own 10 Hz position.
// Friends are shown a little late (DELAY) and moved evenly between the two positions around that moment, so an uneven line never jerks.
import { Avatar } from '../avatar/avatar.js';
import { label } from '../world/npc.js';
import { buildVehicle, SEAT } from '../world/vehicles.js';
import { potret } from '../ui/thumb.js';

const SEND = 0.1, BEAT = 1, REST = 6, BUBBLE = 4, CHAT_EVERY = 2.1, DELAY = 0.15, DELAY_MAX = 0.8, JUMP = 8;
const now = () => performance.now() / 1000, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), r2 = (v) => Math.round(v * 100) / 100;
const ALIAS = { sapuan: 'sweep', bakul: 'carry', hulur: 'carry', kutip: 'carry', tuang: 'carry', ambil: 'carry', belai: 'carry', letak: 'carry', santai: 'sit', congkak: 'sit' }; // new work poses -> a pose every version knows
const KNOWN = new Set(['idle', 'walk', 'run', 'sit', 'talk', 'wave', 'point', 'clap', 'think', 'sweep', 'carry', 'read', 'write', 'wuduk_niat', 'wuduk_muka', 'wuduk_tangan_kanan', 'wuduk_tangan_kiri', 'wuduk_kepala', 'wuduk_kaki_kanan', 'wuduk_kaki_kiri']);

const STATUS = ['', 'Di kelas', 'Wuduk', 'Solat', 'Kuiz', 'Bekerja', 'Bermain'];   // pos field b; an old relay drops it, so it may be missing
// kept until reload and by name, not connection id: a friend who joins again (or a restarted relay) stays muted
const bisu = new Set(), siapa = (p) => p && p.n + ':' + p.a;

export function createFriends(ctx, net, phrases) {
  const { scene, player, bus, ui } = ctx, all = new Map(), muted = (id) => bisu.has(siapa(net.peers.get(id))), text = Object.fromEntries(phrases.map((p) => [p.id, p.text])), news = { masuk: [], keluar: [] };
  let acc = 0, since = 0, last = { x: 1e9 }, chatAt = -9, mine = null, mineT = 0; const offs = [];
  const tag = (t, o) => { const s = label(t, { size: 40, ...o }); s.material.sizeAttenuation = false; s.material.depthTest = false; s.scale.multiplyScalar(0.105); s.renderOrder = 6; return s; };  // readable from across the field
  const wipe = (s) => { if (s) { s.removeFromParent(); s.material.map.dispose(); s.material.dispose(); } };
  const dress = (l) => ctx.kedai.lookFor(l.gender === 'P' ? 'perempuan' : 'lelaki', l);
  const bubble = (t) => { const s = tag(t, { bg: '#e0a03c', fg: '#0e1a33' }); s.center.set(0.5, -1.1); return s; };

  function name(id) { const r = all.get(id), p = net.peers.get(id); if (!r || !p) return; const t = p.name + (r.rest ? ' (rehat)' : STATUS[p.b] ? ' · ' + STATUS[p.b] : ''); if (r.shown === t) return; r.shown = t; wipe(r.tag); r.tag = tag(t); r.tag.position.y = r.av.height + 0.35; r.root.add(r.tag); }
  function spawn(id) {
    const p = net.peers.get(id); if (!p || all.has(id)) return; const av = new Avatar(dress(p.look)); av.root.visible = false; scene.add(av.root);
    all.set(id, { av, root: av.root, path: p.x == null ? [] : [{ t: -1, x: p.x, y: p.y, z: p.z, yaw: p.yaw, a: p.anim, v: p.v }], at: 0, base: 0, delay: DELAY, a: '', v: '', speed: 0, wheels: [], rest: false }); name(id);
  }
  function remove(id) { const r = all.get(id); if (!r) return; all.delete(id); wipe(r.tag); wipe(r.bub); r.av.dispose(); }
  function tell(who, what) { // one notice for friends who come or go together
    news[what].push(who); if (news[what].length > 1) return; setTimeout(() => { const l = news[what]; news[what] = []; ui.toast(l.length === 1 ? `${l[0]} ${what} bilik.` : `${l[0]} dan ${l.length - 1} kawan lagi ${what} bilik.`, 'info'); }, 800);
  }
  const on = (e, f) => offs.push(bus.on(e, f) ?? (() => bus.off(e, f)));
  on('net:peer_join', ({ id, quiet }) => { spawn(id); if (!quiet) tell(net.peers.get(id).name, 'masuk'); }); on('net:peer_leave', ({ id, name: n, quiet }) => { remove(id); if (!quiet) tell(n, 'keluar'); }); on('net:peers', () => { for (const id of all.keys()) name(id); });
  on('net:look', ({ from, data }) => all.get(from)?.av.applyLook(dress(data)));
  on('net:chat', ({ from, data }) => { const r = all.get(from); if (!r || muted(from) || !text[data.id]) return; wipe(r.bub); r.bub = bubble(text[data.id]); r.bub.position.y = r.av.height + 0.35; r.root.add(r.bub); r.bubT = BUBBLE; });
  const stood = (p) => { const e = p.at(-1); return (!e.v && !['walk', 'run'].includes(e.a)) || (p.length > 1 && Math.hypot(e.x - p.at(-2).x, e.z - p.at(-2).z) < 0.03); };
  on('net:pos', ({ from, data: d }) => {
    const r = all.get(from); if (!r) return; const s = { t: (d.t ?? performance.now()) / 1000, x: d.x, y: d.y, z: d.z, yaw: d.r, a: muted(from) && ['wave', 'clap'].includes(d.a) ? 'idle' : d.a, v: d.v ?? '' }, took = now() - s.t, P = r.path, e = P.at(-1);
    r.base = Math.min(took, r.base + 0.0005); r.delay = Math.min(DELAY_MAX, Math.max(DELAY, took - r.base + SEND, r.delay - 0.002));
    if (!e || e.t < 0 || s.t < e.t || s.t - e.t > BEAT * 2) { P.length = 0; r.base = took; r.delay = DELAY; r.at = s.t; }  // the first one, or their timer restarted or slept
    else if (s.t - e.t > SEND * 2.5 && stood(P)) { P.push({ ...e, t: s.t - SEND }); r.at = now() - r.base - r.delay; }  // they stood still meanwhile: start the step now
    P.push(s); name(from);
  });

  function move(r, dt) {
    const P = r.path; if (!P.length) return; const target = now() - r.base - r.delay, behind = target - r.at;
    r.at = Math.min(P.at(-1).t, Math.abs(behind) > 1.5 ? target : r.at + dt * Math.min(1.3, Math.max(0.8, 1 + 2 * behind)));  // the speed is nudged, never jumped
    while (P.length > 2 && P[1].t <= r.at) P.shift();
    const a = P[0], b = P[1] ?? a; let f = b.t > a.t ? Math.min(1, Math.max(0, (r.at - a.t) / (b.t - a.t))) : 1; if (Math.hypot(a.x - b.x, a.z - b.z) > JUMP) f = 1;
    const q = r.root.position, ox = q.x, oz = q.z, was = r.root.visible; q.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f); r.root.visible = true; r.root.rotation.y = a.yaw + wrap(b.yaw - a.yaw) * f;
    const step = was ? Math.min(1, Math.hypot(q.x - ox, q.z - oz)) : 0; r.speed += (step / Math.max(dt, 1e-3) - r.speed) * (1 - Math.exp(-dt * 12));
    if (b.v !== r.v) { r.v = b.v; r.car?.group.removeFromParent(); r.car?.dispose(); r.car = b.v ? buildVehicle(b.v) : null; if (r.car) r.root.add(r.car.group); r.av.fig.position.y = b.v ? SEAT[b.v].y : 0; }
    r.car?.roll(step); const work = b.a === 'sweep' || b.a === 'carry', wet = b.a.startsWith('wuduk'); if (b.a !== r.a) { r.a = b.a; r.av.work(work ? b.a : ''); if (wet !== r.av.wudukReady) r.av.wudukReady = wet; }
    const anim = b.v ? SEAT[b.v].anim : ['walk', 'run'].includes(b.a) || (work && r.speed > 0.4) ? 'idle' : b.a; if (anim !== r.av.anim) r.av.play(anim); r.av.move(b.v ? 0 : r.speed, dt); r.av.update(dt);
  }
  // what keeps us from playing right now, as a number for the friends' name tags (text only: nobody is ever shown praying)
  const busy = () => { const k = ctx.clock; return k.pausedFor('solat') ? 3 : k.pausedFor('wuduk') ? 2 : k.pausedFor('kuiz') ? 4 : k.pausedFor('kelas') || k.pausedFor('latihan') ? 1 : ctx.kerja?.active ? 5 : k.pausedFor('mainan') || ctx.mainan?.active ? 6 : 0; };
  function send(dt) {
    acc = Math.min(acc + dt, SEND * 2); since += dt; if (acc < SEND) return; acc -= SEND; const p = player.position, v = Math.hypot(player.velocity.x, player.velocity.z), av = player.avatar, car = ctx.kenderaan?.riding || (av.anim === 'kayuh' ? 'basikal' : ''), b = busy();   // the race puts us on a bicycle without kenderaan
    let a = car ? (car === 'skuter' ? 'idle' : 'sit') : av.arms || (v > 0.3 ? (v > 5 ? 'run' : 'walk') : av.anim); a = ALIAS[a] ?? a; if (!KNOWN.has(a)) a = 'idle';
    const s = { x: r2(p.x), y: r2(p.y), z: r2(p.z), r: r2(wrap(player.root.rotation.y)), a, v: car, b }; if (Math.hypot(s.x - last.x, s.z - last.z, s.y - last.y) <= 0.02 && Math.abs(wrap(s.r - last.r)) <= 0.02 && s.a === last.a && s.v === last.v && s.b === last.b && since < BEAT) return;
    last = s; since = 0; net.broadcast('pos', { ...s, v: car || undefined, t: Math.round(performance.now()) });
  }
  return {
    muted, mute: (id) => { const k = siapa(net.peers.get(id)); if (k) bisu.delete(k) || bisu.add(k); }, face: (id) => potret(ctx.renderer, 'kawan' + JSON.stringify(net.peers.get(id).look), dress(net.peers.get(id).look))[0], avatars: () => [...all.values()].map((r) => r.root), chatWait: () => Math.max(0, chatAt + CHAT_EVERY - now()),
    chat(id) { if (!text[id] || this.chatWait() > 0 || !net.joined) return; chatAt = now(); net.broadcast('chat', { id }); wipe(mine); mine = bubble(text[id]); mine.position.y = player.avatar.height + 0.1; player.root.add(mine); mineT = BUBBLE; },
    emote(e) { if (!player.frozen && !ui.modalOpen) player.emote(e, 1.4); },
    standing(x, z, R) { const o = []; for (const [id, p] of net.peers) if (p.x != null && !['walk', 'run'].includes(p.anim) && Math.hypot(p.x - x, p.z - z) < R) o.push(id); return o; },
    update(dt) {
      if (mine && (mineT -= dt) < 0) { wipe(mine); mine = null; } if (net.joined) send(dt);
      for (const [id, r] of all) { if (r.bub && (r.bubT -= dt) < 0) { wipe(r.bub); r.bub = null; } const rest = net.joined && now() - (net.peers.get(id)?.seen ?? 0) > REST; if (rest !== r.rest) { r.rest = rest; name(id); } move(r, dt); }
    },
    spawnAll() { for (const id of net.peers.keys()) spawn(id); }, dispose() { offs.forEach((f) => f()); for (const id of [...all.keys()]) remove(id); wipe(mine); },
  };
}
