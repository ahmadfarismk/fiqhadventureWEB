// node tools/quality.test.mjs : the resolution must drop on a slow GPU, and stay sharp when the browser itself is held at 30 fps
import assert from 'node:assert'; globalThis.document = { hidden: false }; globalThis.devicePixelRatio = 1; const { createQuality } = await import('../src/core/quality.js');
const run = (time, sec = 60) => { let pr = 1; const q = createQuality({ setPixelRatio: (v) => { pr = v; }, getPixelRatio: () => pr }, () => {}); for (let t = 0; t < sec;) { const dt = time(pr); t += dt; q.frame(dt); } return pr; };
assert.equal(run(() => 1 / 60), 1); assert.equal(run(() => 1 / 30), 1, 'capped browser stays sharp'); assert.ok(run((pr) => Math.max(1 / 60, 0.03 * pr * pr)) < 0.86, 'slow GPU drops'); console.log('quality ok');
