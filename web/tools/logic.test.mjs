// node tools/logic.test.mjs : room clock, road finder and room ids
import assert from 'node:assert';
globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.window = globalThis;
const { advance, clock } = await import('../src/core/clock.js'), { createPather, near, along } = await import('../src/features/kompas.js'), { older } = await import('../src/net/client.js'), { createGrid } = await import('../src/core/collide.js');
const close = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
{ const [h, d] = advance(10, 1, 90); close(h, 11); assert.equal(d, 1); } { const [h, d] = advance(21.5, 1, 90); close(h, 0.5); assert.equal(d, 2); }       // one day hour = 90 s; at night 90 s = 3 h
{ let s = [10, 1]; for (let i = 0; i < 500; i++) s = advance(...s, 7.3); const t = advance(10, 1, 3650); close(s[0], t[0], 1e-4); assert.equal(s[1], t[1]); }  // small steps = one big step
{ const { bus } = await import('../src/core/bus.js'); let n = 0; bus.on('waktu:azan', () => n++);   // the story's opening: the azan passes silently, then or later nothing is open
  clock.quiet = () => true; clock.set(5.99, 2); clock.update(2); clock.quiet = null; clock.update(2); assert.equal(n, 0); assert.equal(clock.openWindow(), null);
  clock.set(12.99, 2); clock.update(2); assert.equal(n, 1); assert.equal(clock.openWindow().waktu.id, 'zohor'); }
clock.set(9, 3); clock.roomStart({ hour: 10, day: 1, ago: 90000 }); close(clock.hour, 11, 0.01); assert.equal(clock.day, 1);
const wall = createGrid([{ min: { x: -20, y: 0, z: -0.5 }, max: { x: 20, y: 3, z: 0.5 } }]), find = createPather(wall), p = find(0, -10, 0, 10);
assert.ok(p.length > 2 && p.some(([x]) => Math.abs(x) > 20), 'goes round the wall'); assert.deepEqual(p.at(-1), [0, 10]); close(near([[0, 0], [10, 0]], 4, 3)[0], 4); close(near([[0, 0], [10, 0]], 4, 3)[1], 3); close(along([[0, 0], [10, 0]], 4)[0], 4); assert.equal(along([[0, 0], [10, 0]], 14), null);
assert.ok(older('p9', 'p10') && older('pa', 'pb') && !older('pb', 'pa')); console.log('logic ok'); process.exit(0);
