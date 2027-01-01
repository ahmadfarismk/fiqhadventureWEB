// Shared-room client: one WebSocket (JSON) to the relay in server/index.js. A dropped connection is retried for REJOIN seconds and takes the
// same place back; a "sync" every few seconds brings the full truth, so whatever a hidden tab missed heals itself.
// Free text is impossible: the server only passes numbers and ids it knows (red line 4).
export const PICTURES = ['kucing', 'bulan', 'padi', 'bintang', 'layang', 'perahu', 'buku', 'lampu'], CODE_LEN = 4;
const CONNECT = 60, REJOIN = 60, RETRY = 2, ATTEMPT = 25, REATTEMPT = 8, SYNC = 10, SYNC_WAIT = 8;   // seconds; a sleeping free server needs up to a minute
const now = () => performance.now() / 1000, r3 = (v) => Math.round(v * 1000) / 1000;
/** ids are "p" + a base-36 counter, so shorter or smaller = joined earlier */
export const older = (a, b) => a.length < b.length || (a.length === b.length && a < b);

/** again = { hour, day }: going back to a room we lost, so a restarted relay may open it again.
 *  hooks: emit(event, payload), clock, onJoined(), onEnd(code) ('' = left on purpose). Resolves `ready` with '' or an error code. */
export function createClient({ url, mode, code, profile, names, clock, emit, onJoined, onEnd, again }) {
  let ws = null, state = 'opening', key = '', first, tState = now(), tTry = 0, tRetry = 0, tSync = 0, asked = 0, last = now(), skipUntil = 0, settle; const peers = new Map(); const ready = new Promise((r) => { settle = r; });
  const say = (o) => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };
  const c = {
    id: '', code: [], host: '', peers, ready, older, get joined() { return state === 'joined'; }, get lost() { return state === 'lost'; }, get waited() { return now() - tState; },
    broadcast(e, d) { if (state !== 'joined') return; if (e === 'look') profile.look = d; say({ t: 'ev', e, d }); },
    leave() { say({ t: 'leave' }); finish(''); }, cancel() { if (state === 'opening') finish('batal'); },
    label: (n, a) => `${names.nama[n] ?? 'Kawan'} ${names.haiwan[a] ?? ''}`, get myName() { return numbered(c.id, profile.n, profile.a); },
  };
  /** "Aiman Kancil", or "Aiman Kancil 2" for the second one in the room */
  function numbered(id, n, a) { let k = 1; for (const [o, p] of peers) if (o !== id && p.n === n && p.a === a && older(o, id)) k++; if (id !== c.id && c.id && profile.n === n && profile.a === a && older(c.id, id)) k++; return c.label(n, a) + (k > 1 ? ' ' + k : ''); }
  const changed = () => { for (const [id, p] of peers) p.name = numbered(id, p.n, p.a); emit('net:peers'); };
  const place = (p, d) => { Object.assign(p, { x: d.x, y: d.y, z: d.z, yaw: d.r, anim: d.a, v: d.v ?? '', b: d.b ?? 0, seen: now() }); };
  const add = (id, p) => { const f = { n: p.n, a: p.a, look: p.look ?? {}, name: '', x: null, seen: now() }; if (p.d) place(f, p.d); peers.set(id, f); };
  const drop = (id, quiet) => { const p = peers.get(id); if (p) { peers.delete(id); emit('net:peer_leave', { id, name: p.name, quiet }); } };

  function connect() {
    if (ws) { ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch {} }
    tTry = now(); try { ws = new WebSocket(url); } catch { ws = null; return; }
    const me = ws; ws.onopen = () => me === ws && say(first); ws.onmessage = (e) => { if (me !== ws) return; let m; try { m = JSON.parse(e.data); } catch { return; } message(m); }; ws.onclose = () => { if (me === ws && state === 'joined') lose(); };
  }
  function lose() { // again + time: if the server restarted and forgot the room, the first one back opens it again
    state = 'lost'; tState = now(); asked = 0; first = { t: 'join', ...profile, code: c.code, key, again: true, hour: r3(clock.hour), day: clock.day }; connect(); emit('net:lost');
  }
  function apply(m, isFirst) {
    c.host = m.host; for (const id of [...peers.keys()]) if (!m.peers[id] || id === c.id) drop(id, true);
    for (const [id, p] of Object.entries(m.peers)) {
      const f = peers.get(id); if (!f) { add(id, p); changed(); emit('net:peer_join', { id, quiet: true }); } else if (JSON.stringify(f.look) !== JSON.stringify(p.look)) { f.look = p.look; emit('net:look', { from: id, data: p.look }); }
    }
    if (m.start) clock.roomStart(m.start); else if (isFirst) clock.roomStart({ hour: clock.hour, day: clock.day, ago: 0 });
    emit('net:sapu_all', { ids: m.sapu ?? [] }); changed();
  }
  function message(m) {
    asked = 0; if (m.t !== 'sync' && m.t !== 'joined' && now() < skipUntil) return;
    if (m.t === 'joined') { const back = state === 'lost'; c.id = m.id; key = m.key ?? ''; c.code = m.code; state = 'joined'; tSync = now() + SYNC; if (!back) onJoined(); apply(m, !back); emit(back ? 'net:back' : 'net:joined'); if (!back) settle(''); }
    else if (m.t === 'sync') { skipUntil = 0; apply(m, false); }
    else if (m.t === 'peer_join') { add(m.id, m.p); changed(); emit('net:peer_join', { id: m.id, quiet: false }); }
    else if (m.t === 'peer_leave') { drop(m.id, false); changed(); }
    else if (m.t === 'host') { c.host = m.id; changed(); }
    else if (m.t === 'ev') { const p = peers.get(m.from); if (p) { if (m.e === 'pos') place(p, m.d); else if (m.e === 'look') p.look = m.d; } emit('net:' + m.e, { from: m.from, data: m.d }); }
    else if (m.t === 'error') {
      if (state === 'opening') finish(m.code); else if (state === 'lost') { if (['pelan', 'bilik_penuh'].includes(m.code)) { tRetry = now() + 5; ws.close(); } else finish(m.code); } // bilik_penuh: the server still holds our dead socket
      else { emit('net:error', { code: m.code }); if (!['pelan', 'tidak_sah'].includes(m.code)) console.error('relay refused a message:', m.code); } // tidak_sah: an older relay not knowing a newer event
    }
  }
  function finish(why) {
    const was = state; if (was === 'off') return; state = 'off'; clearInterval(timer); if (ws) { ws.onmessage = ws.onclose = null; const w = ws; setTimeout(() => { try { w.close(); } catch {} }, 100); }
    if (was === 'opening') settle(why || 'batal'); else { peers.clear(); onEnd(why); }
  }
  const timer = setInterval(() => {
    const t = now(), gap = t - last; last = t; if (gap > 2 && state !== 'joined') tState += gap;   // hidden time does not use up the waiting time
    if (state === 'joined') {
      if (ws.readyState === 1 && (gap > 2 || t >= tSync)) { if (gap > 2) skipUntil = t + 3; tSync = t + SYNC; asked = t; say({ t: 'sync' }); }   // back from a hidden tab: ignore the stale pile until the sync arrives
      if (ws.readyState === 3 || (asked && t - asked > SYNC_WAIT)) lose(); return;
    }
    if (t - tState > (state === 'opening' ? CONNECT : REJOIN)) finish('tiada_sambungan');
    else if (((!ws || ws.readyState === 3) && t >= tTry + RETRY && t >= tRetry) || t - tTry > (state === 'opening' ? ATTEMPT : REATTEMPT)) connect();
  }, 250);
  first = { t: mode, ...profile, ...(mode === 'join' ? { code, ...(again && { again: true, ...again }) } : { hour: r3(clock.hour), day: clock.day }) }; connect(); return c;
}
