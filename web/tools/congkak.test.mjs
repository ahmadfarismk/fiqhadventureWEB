import assert from 'node:assert/strict';
import { baru, boleh, main, pilih, tamat } from '../src/games/congkak-logik.js';
const sum = (h) => h.reduce((a, b) => a + b, 0);
// last seed in own store -> again; the other store is never fed; an empty house of mine takes the opposite one
let h = Array(16).fill(0); h[4] = 3; assert.deepEqual([main(h, 4, 0).lagi, main(h, 4, 0).h[7]], [true, 1]);
h = Array(16).fill(0); h[2] = 1; h[11] = 5; let r = main(h, 2, 0); assert.equal(r.h[7], 6); assert.equal(sum(r.h), 6);
h = Array(16).fill(0); h[6] = 10; assert.equal(main(h, 6, 0).h[15], 0);
const wins = [0, 0];
for (let g = 0; g < 60; g++) { let s = 0, q = baru(5), n = 0; while (!tamat(q)) { if (!boleh(q, s).length) { s = 1 - s; continue; } const m = main(q, pilih(q, s, s ? 2 : 0), s); q = m.h; assert.equal(sum(q), 70); if (!m.lagi) s = 1 - s; assert.ok(++n < 3000); } if (q[7] !== q[15]) wins[q[7] > q[15] ? 0 : 1]++; }
assert.ok(wins[1] > wins[0] * 2, 'Sukar beats Mudah'); console.log('congkak ok', wins);
