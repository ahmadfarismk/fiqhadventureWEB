'use strict';
// Self-check for the public-host limits: `node test-limits.js`.
process.env.ALLOWED_ORIGINS = 'http://localhost:8060,.itch.zone';
process.env.MAX_PER_IP = '4';
process.env.CREATES_PER_MIN_PER_IP = '2';
process.env.FAIL_MAX = '2';
const assert = require('assert');
const WebSocket = require('ws');
const { server, rooms } = require('./index.js');
const look = { gender: 'P', age: 'kanak', skin: '#c68a62' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Resolves with the socket once open, or with {closed: code} when the server refuses it.
const open = (port, origin) => new Promise((r) => {
  const w = new WebSocket('ws://localhost:' + port, origin ? { origin } : {});
  w.msgs = [];
  w.on('message', (d) => w.msgs.push(JSON.parse(d)));
  w.on('close', (code) => r({ closed: code }));
  w.on('open', () => setTimeout(() => r(w.readyState === 1 ? w : { closed: -1 }), 50));
});

server.listen(0, async () => {
  const port = server.address().port;

  // Origins: listed origin and itch subdomain pass, others are refused with 1008; no Origin (native) passes.
  const ok1 = await open(port, 'http://localhost:8060');
  const ok2 = await open(port, 'https://html-classic.itch.zone');
  const ok3 = await open(port);
  const bad = await open(port, 'https://evil.example.com');
  assert(ok1.send && ok2.send && ok3.send, 'allowed origins connect');
  assert.strictEqual(bad.closed, 1008, 'foreign origin refused');

  // Per-IP cap: 3 open now, the 4th is allowed, the 5th is refused with 1013.
  const ok4 = await open(port);
  const over = await open(port);
  assert(ok4.send, '4th socket allowed');
  assert.strictEqual(over.closed, 1013, '5th socket from same IP refused');

  // Room creation limit: 2 per minute per IP, then "pelayan_penuh".
  ok1.send(JSON.stringify({ t: 'create', n: 0, a: 0, look })); await wait(80);
  ok2.send(JSON.stringify({ t: 'create', n: 1, a: 1, look })); await wait(80);
  ok3.send(JSON.stringify({ t: 'create', n: 2, a: 2, look })); await wait(80);
  assert(ok1.msgs.find((m) => m.t === 'joined') && ok2.msgs.find((m) => m.t === 'joined'), 'first two rooms created');
  assert(ok3.msgs.find((m) => m.t === 'error' && m.code === 'pelayan_penuh'), 'third create refused');
  assert.strictEqual(rooms.size, 2);

  // Joining is not limited by the create cap (after the 1 s per-socket create/join spacing).
  const code = ok1.msgs.find((m) => m.t === 'joined').code;
  ok3.send(JSON.stringify({ t: 'join', code, n: 2, a: 2, look })); await wait(80);
  assert(ok3.msgs.find((m) => m.code === 'pelan') && !ok3.msgs.find((m) => m.t === 'joined'), 'join right after a create is spaced');
  await wait(1000);
  ok3.send(JSON.stringify({ t: 'join', code, n: 2, a: 2, look })); await wait(80);
  assert(ok3.msgs.find((m) => m.t === 'joined'), 'join still works');

  // Closing frees per-IP slots.
  ok4.close(); await wait(80);
  const again = await open(port);
  assert(again.send, 'slot freed after close');

  // Trying codes: after FAIL_MAX wrong ones this address must wait, even with the right code.
  for (let i = 0; i < 2; i++) { await wait(1000); again.send(JSON.stringify({ t: 'join', code: [...code].reverse(), n: 2, a: 2, look })); await wait(80); }
  assert.strictEqual(again.msgs.filter((m) => m.code === 'tiada_bilik').length, 2);
  await wait(1000); again.send(JSON.stringify({ t: 'join', code, n: 2, a: 2, look })); await wait(80);
  assert.strictEqual(again.msgs.pop().code, 'pelan', 'guessing is stopped');

  console.log('limit tests OK'); process.exit(0);
});
