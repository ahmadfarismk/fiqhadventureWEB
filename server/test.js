'use strict';
// Self-check: `node test.js` starts the relay on a free port and runs two fake clients.
process.env.GRACE_MS = '400';
const assert = require('assert');
const WebSocket = require('ws');
const { server } = require('./index.js');
const look = { gender: 'L', age: 'kanak', skin: '#d9a07a' };
const open = (port) => new Promise((r) => { const w = new WebSocket('ws://localhost:' + port); w.msgs = []; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('open', () => r(w)); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
server.listen(0, async () => {
  const port = server.address().port;
  const a = await open(port), b = await open(port);
  a.send(JSON.stringify({ t: 'create', n: 1, a: 2, look, hour: 13.5, day: 10 })); await wait(100);
  const joined = a.msgs.find((m) => m.t === 'joined'); assert(joined && joined.code.length === 4);
  b.send(JSON.stringify({ t: 'join', code: joined.code, n: 3, a: 4, look })); await wait(100);
  assert(b.msgs.find((m) => m.t === 'joined').peers[joined.id], 'b sees a');
  assert(a.msgs.find((m) => m.t === 'peer_join'), 'a sees b');
  b.send(JSON.stringify({ t: 'ev', e: 'chat', d: { id: 'hai' } })); await wait(100);
  assert(a.msgs.find((m) => m.t === 'ev' && m.e === 'chat'), 'chat relayed');
  b.send(JSON.stringify({ t: 'ev', e: 'chat', d: { id: 'free text here' } })); await wait(100);
  assert(b.msgs.find((m) => m.t === 'error'), 'free text rejected');
  b.send(JSON.stringify({ t: 'ev', e: 'clock', d: { hour: 7, day: 1 } })); await wait(100);
  assert(b.msgs.filter((m) => m.t === 'error').length >= 2, 'non-host clock rejected');
  // Photos: only numbers from the lists pass; extras are dropped.
  const foto = { k: 1, x: 1, y: 0, z: 2, r: 0.5, u: [1, 1, 1], q: [0, 0, 0, 1], f: 40, a: 0.5, g: 1, m: 0, l: 2, w: 1, c: 3, cy: 0.6, s: [[1, 0.5, 0.5]], src: 'data:image/png' };
  b.send(JSON.stringify({ t: 'ev', e: 'foto', d: { ...foto, c: 'hello' } })); await wait(60); assert(!a.msgs.find((m) => m.e === 'foto'), 'typed caption refused');
  b.send(JSON.stringify({ t: 'ev', e: 'foto', d: foto })); await wait(100); const fg = a.msgs.find((m) => m.e === 'foto'); assert(fg && fg.d.c === 3 && !('src' in fg.d), 'photo relayed as numbers only');

  // The room's clock starts where the creator said and only ever moves forward.
  assert.strictEqual(joined.start.hour, 13.5); assert.strictEqual(joined.start.day, 10);
  assert(b.msgs.find((m) => m.t === 'joined').start.ago >= 90, 'later joiner is told how long ago the room opened');
  assert.strictEqual(new Set(joined.code).size, 4, 'no repeated picture');

  // Positions: a child who turned many times the same way is still accepted; extras are cleaned.
  const last = (w, e) => w.msgs.filter((m) => m.t === 'ev' && m.e === e).pop();
  b.send(JSON.stringify({ t: 'ev', e: 'pos', d: { x: 1, y: 0, z: 2, r: 33.6, a: 'sit', v: 'basikal', t: 5000, junk: 'x' } })); await wait(100);
  const pos = last(a, 'pos').d;
  assert(Math.abs(pos.r - 2.18) < 0.02, 'angle wrapped'); assert.strictEqual(pos.v, 'basikal'); assert.strictEqual(pos.t, 5000); assert(!('junk' in pos));

  // Changing clothes reaches friends now and later joiners too; several leaves travel in one message.
  b.send(JSON.stringify({ t: 'ev', e: 'look', d: { gender: 'P', age: 'kanak', set: 'jubah_hitam' } }));
  b.send(JSON.stringify({ t: 'ev', e: 'sapu_leaf', d: { ids: [3, 4, 9] } })); await wait(100);
  assert.strictEqual(last(a, 'look').d.set, 'jubah_hitam'); assert.deepStrictEqual(last(a, 'sapu_leaf').d.ids, [3, 4, 9]);
  const c = await open(port);
  c.send(JSON.stringify({ t: 'join', code: [...joined.code].reverse(), n: 1, a: 1, look })); await wait(100);
  assert(c.msgs.find((m) => m.code === 'tiada_bilik'), 'wrong code rejected');
  const c2 = await open(port);  // same address, right code: one typo must not block the class
  c2.send(JSON.stringify({ t: 'join', code: joined.code, n: 1, a: 1, look })); await wait(100);
  const j2 = c2.msgs.find((m) => m.t === 'joined'); assert(j2, 'right code works straight after a wrong one');
  const bid = b.msgs.find((m) => m.t === 'joined').id;
  assert.strictEqual(j2.peers[bid].look.set, 'jubah_hitam'); assert.strictEqual(j2.peers[bid].d.x, 1); assert.deepStrictEqual(j2.sapu, [3, 4, 9]);
  b.send(JSON.stringify({ t: 'ev', e: 'sapu_leaf', d: { ids: [41] } })); await wait(100);
  c2.send(JSON.stringify({ t: 'sync' })); await wait(100);
  const sync = c2.msgs.find((m) => m.t === 'sync');
  assert.strictEqual(Object.keys(sync.peers).length, 2); assert.deepStrictEqual(sync.sapu, [41], 'a new round forgets the old leaves');

  // Lost connection: the same player takes their own place back and nobody sees a leave or a join.
  const before = a.msgs.filter((m) => m.t === 'peer_join' || m.t === 'peer_leave').length;
  const b2 = await open(port);
  b2.send(JSON.stringify({ t: 'join', code: joined.code, key: b.msgs.find((m) => m.t === 'joined').key, n: 3, a: 4, look })); await wait(150);
  assert.strictEqual(b2.msgs.find((m) => m.t === 'joined').id, bid, 'same id after resuming');
  assert.strictEqual(a.msgs.filter((m) => m.t === 'peer_join' || m.t === 'peer_leave').length, before);

  b2.terminate(); await wait(150);  // cut off: the place is kept for GRACE_MS
  assert.strictEqual(a.msgs.filter((m) => m.t === 'peer_join' || m.t === 'peer_leave').length, before, 'no leave yet');
  await wait(400);
  assert(a.msgs.find((m) => m.t === 'peer_leave' && m.id === bid), 'leave relayed');

  // Games with friends: numbers and known ids only, sent to the named players or to everyone.
  const s1 = await open(port); s1.send(JSON.stringify({ t: 'join', code: joined.code, n: 3, a: 4, look })); await wait(150);
  const sid = s1.msgs.find((m) => m.t === 'joined').id;
  const mains = (w) => w.msgs.filter((m) => m.e === 'main'), errs = (w) => w.msgs.filter((m) => m.t === 'error').length;
  const main = async (w, d) => { w.send(JSON.stringify({ t: 'ev', e: 'main', d })); await wait(130); };
  await main(s1, { g: 'congkak', k: 'ajak', s: 5, to: [joined.id, 'pzzz', sid], n: 3, v: [1, -2.5], text: 'hello' });
  assert.deepStrictEqual(mains(a)[0].d, { g: 'congkak', k: 'ajak', s: 5, to: [joined.id], n: 3, v: [1, -2.5] }, 'main relayed clean, strangers and self dropped');
  assert.strictEqual(mains(c2).length, 0, 'only the named player gets it');
  await main(s1, { g: 'lumba', k: 'skor', s: 0 }); assert(mains(a).length === 2 && mains(c2).length === 1, 'no "to": everyone');
  await main(s1, { g: 'lumba', k: 'ajak', s: 1, to: ['pzzz'] }); assert(mains(a).length === 2 && mains(c2).length === 1 && !errs(s1), 'only non-members: nobody, and no error');
  const good = { g: 'penalti', k: 'gerak', s: 1 };
  const bad = [{ g: 'catur' }, { k: 'hello there' }, { s: 1000000 }, { s: 1.5 }, { n: 10000 }, { n: 'x' }, { v: [1, 2, 3, 4, 5, 6, 7] }, { v: [2001] }, { v: ['a'] }, { to: 'p1' }, { to: ['free text'] }, { to: Array(11).fill('p1') }];
  for (const x of bad) await main(s1, { ...good, ...x });
  assert.strictEqual(errs(s1), bad.length, 'bad main refused'); assert.strictEqual(mains(a).length, 2);
  s1.send(JSON.stringify({ t: 'ev', e: 'main', d: { ...good, junk: 'x'.repeat(2000) } }));  // over MAX_BYTES closes the socket
  await wait(100); assert.strictEqual(s1.readyState, 3, 'oversized refused'); assert.strictEqual(mains(a).length, 2);
  const b3 = await open(port); b3.send(JSON.stringify({ t: 'join', code: joined.code, n: 3, a: 4, look })); await wait(150);
  b3.send(JSON.stringify({ t: 'ev', e: 'pos', d: { x: 1, y: 0, z: 2, r: 0, a: 'idle', b: 7 } })); await wait(100); assert.strictEqual(last(a, 'pos').d.b, 7);
  await wait(80); b3.send(JSON.stringify({ t: 'ev', e: 'pos', d: { x: 1, y: 0, z: 2, r: 0, a: 'idle', b: 8 } })); await wait(100); assert(!('b' in last(a, 'pos').d), 'bad status dropped');
  b3.close(); await wait(100);


  // The server restarted and forgot the room: the first child back opens it again, same pictures and time.
  const gone = [0, 1, 2, 3].every((v, i) => v === joined.code[i]) ? [4, 5, 6, 7] : [0, 1, 2, 3];
  const r1 = await open(port), r2 = await open(port);
  r1.send(JSON.stringify({ t: 'join', code: gone, key: 'x', again: true, hour: 15.5, day: 3, n: 1, a: 1, look })); await wait(100);
  r2.send(JSON.stringify({ t: 'join', code: gone, key: 'y', again: true, hour: 15.6, day: 3, n: 2, a: 1, look })); await wait(100);
  const back = r2.msgs.find((m) => m.t === 'joined');
  assert.deepStrictEqual(back.code, gone); assert.strictEqual(Object.keys(back.peers).length, 1); assert.strictEqual(back.start.hour, 15.5);
  // A phone's moves often arrive in one burst after a stall: they all count, but not without end.
  const got = () => r2.msgs.filter((m) => m.e === 'pos').length;
  for (let i = 0; i < 60; i++) r1.send(JSON.stringify({ t: 'ev', e: 'pos', d: { x: i, y: 0, z: 0, r: 0, a: 'walk' } }));
  await wait(150); assert(got() >= 20 && got() <= 25, 'burst: ' + got());
  console.log('server tests OK'); process.exit(0);
});
