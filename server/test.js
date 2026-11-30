'use strict';
// Self-check: `node test.js` starts the relay on a free port and runs two fake clients.
const assert = require('assert');
const WebSocket = require('ws');
const { server } = require('./index.js');
const look = { gender: 'L', age: 'kanak', skin: '#d9a07a' };
const open = (port) => new Promise((r) => { const w = new WebSocket('ws://localhost:' + port); w.msgs = []; w.on('message', (d) => w.msgs.push(JSON.parse(d))); w.on('open', () => r(w)); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
server.listen(0, async () => {
  const port = server.address().port;
  const a = await open(port), b = await open(port);
  a.send(JSON.stringify({ t: 'create', n: 1, a: 2, look })); await wait(100);
  const joined = a.msgs.find((m) => m.t === 'joined'); assert(joined && joined.code.length === 3);
  b.send(JSON.stringify({ t: 'join', code: joined.code, n: 3, a: 4, look })); await wait(100);
  assert(b.msgs.find((m) => m.t === 'joined').peers[joined.id], 'b sees a');
  assert(a.msgs.find((m) => m.t === 'peer_join'), 'a sees b');
  b.send(JSON.stringify({ t: 'ev', e: 'chat', d: { id: 'hai' } })); await wait(100);
  assert(a.msgs.find((m) => m.t === 'ev' && m.e === 'chat'), 'chat relayed');
  b.send(JSON.stringify({ t: 'ev', e: 'chat', d: { id: 'free text here' } })); await wait(100);
  assert(b.msgs.find((m) => m.t === 'error'), 'free text rejected');
  b.send(JSON.stringify({ t: 'ev', e: 'clock', d: { hour: 7, day: 1 } })); await wait(100);
  assert(b.msgs.filter((m) => m.t === 'error').length >= 2, 'non-host clock rejected');
  b.close(); await wait(100);
  assert(a.msgs.find((m) => m.t === 'peer_leave'), 'leave relayed');
  console.log('server tests OK'); process.exit(0);
});
