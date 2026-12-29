// The three vehicles: a body, a front end that steers, wheels that roll at the true speed and (bicycle) cranks that turn with the feet.
// Used for the child's own ride, friends in a room, villagers and the race. SEAT = where the rider sits and the pose in avatar/pose-kerja.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { lit } from './mats.js';
import { lain } from '../avatar/pose-kerja.js';
export const SEAT = { basikal: { y: 0.16, anim: 'kayuh' }, skuter: { y: 0.13, anim: 'skuter_diri' }, skuter_klasik: { y: 0.12, anim: 'skuter_duduk' } };
const col = new THREE.Color(), made = {}, { PI } = Math; let mat;
export const paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(c); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const box = (w, h, l, c, x, y, z, rx = 0) => paint(new THREE.BoxGeometry(w, h, l).rotateX(rx).translate(x, y, z), c);
export const rbox = (w, h, l, r, c, x, y, z, rx = 0, rz = 0) => paint(new RoundedBoxGeometry(w, h, l, 2, r).rotateX(rx).rotateZ(rz).translate(x, y, z), c);
export const tube = (a, b, r, c, n = 7) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(...A.add(B).multiplyScalar(0.5)); return paint(g, c); };
const ball = (r, c, x, y, z, sx = 1, sy = 1, sz = 1) => paint(new THREE.SphereGeometry(r, 12, 8).scale(sx, sy, sz).translate(x, y, z), c);
const disc = (r, w, c, x, y, z, n = 14) => paint(new THREE.CylinderGeometry(r, r, w, n).rotateZ(PI / 2).translate(x, y, z), c);
/** mudguard: part of a hoop over a wheel, from angle a0 (0 = front, PI/2 = top) */
const guard = (r, c, y, z, a0, len, w = 0.035) => paint(new THREE.CylinderGeometry(r, r, w * 2, 10, 1, true, a0, len).rotateZ(PI / 2).translate(0, y, z), c);
const TYRE = 0x23262c, STEEL = 0xd3dae2, DARK = 0x2b2f36;
const spoked = (r, t) => mergeGeometries([paint(new THREE.TorusGeometry(r - t, t, 7, 22).rotateY(PI / 2), TYRE), paint(new THREE.TorusGeometry(r - t * 2.1, 0.011, 5, 22).rotateY(PI / 2), STEEL), disc(0.026, 0.07, STEEL, 0, 0, 0, 8), ...[0, 1, 2, 3, 4].map((i) => paint(new THREE.BoxGeometry(0.007, (r - t * 2) * 2, 0.007).rotateX(i * PI / 5), STEEL)), box(0.012, 0.03, 0.05, 0xf0932b, 0, r * 0.62, 0)]);
const solid = (r, t, rim = STEEL) => mergeGeometries([paint(new THREE.TorusGeometry(r - t, t, 8, 18).rotateY(PI / 2), TYRE), disc(r - t * 1.5, t * 1.1, rim, 0, 0, 0), disc(r * 0.26, t * 1.6, DARK, 0, 0, 0, 8), ...[0, 1, 2, 3, 4].map((i) => box(t * 1.25, r * 0.2, r * 0.16, DARK, 0, r * 0.46, 0).rotateX(i * PI * 0.4))]);
// head: the steering axis [y, z, tilt]; everything in `fork` turns about it
const SPEC = {
  basikal: () => {
    const c = 0x2f78c8, k = DARK, r = 0.3, M = [0, 0.29, 0.02], H = [0, 0.72, 0.31], S = [0, 0.6, -0.15];
    return { r, front: [r, 0.5], rear: [r, -0.47], head: [0.72, 0.31, 0.3], wheel: () => spoked(r, 0.026), crank: [0.29, 0.02],
      body: [...[-0.045, 0.045].flatMap((x) => [tube([x, r, -0.47], [x * 0.6, 0.29, 0], 0.014, c), tube([x, r, -0.47], [x * 0.6, 0.56, -0.14], 0.012, c)]), tube(M, [0, 0.66, 0.33], 0.027, c), tube([0, 0.52, -0.12], [0, 0.71, 0.3], 0.022, c), tube(M, S, 0.023, c), tube([0, 0.64, 0.335], [0, 0.78, 0.293], 0.032, 0xf4f1ea), tube(S, [0, 0.63, -0.16], 0.014, STEEL),
        rbox(0.17, 0.05, 0.2, 0.024, k, 0, 0.65, -0.2), rbox(0.07, 0.045, 0.14, 0.02, k, 0, 0.65, -0.07), guard(r + 0.035, c, r, -0.47, PI * 0.42, PI * 0.72), rbox(0.13, 0.02, 0.26, 0.008, k, 0, r + 0.065, -0.52), tube([0.05, r, -0.47], [0.05, r + 0.06, -0.56], 0.007, k), tube([-0.05, r, -0.47], [-0.05, r + 0.06, -0.56], 0.007, k), box(0.06, 0.04, 0.02, 0xd8433b, 0, r + 0.03, -0.81),
        rbox(0.018, 0.09, 0.36, 0.008, 0xf4f1ea, -0.062, 0.3, -0.18), tube([0.06, 0.28, -0.12], [0.075, 0.13, -0.26], 0.009, STEEL)],
      fork: [...[-0.045, 0.045].map((x) => tube([x, r, 0.5], [x * 0.7, 0.67, 0.33], 0.014, STEEL)), tube([0, 0.67, 0.335], [0, 0.88, 0.265], 0.018, STEEL), tube([-0.13, 0.9, 0.27], [0.13, 0.9, 0.27], 0.015, STEEL), ...[-1, 1].flatMap((s) => [tube([s * 0.13, 0.9, 0.27], [s * 0.21, 0.915, 0.235], 0.015, STEEL), tube([s * 0.2, 0.915, 0.24], [s * 0.225, 0.915, 0.14], 0.021, k, 8), tube([s * 0.17, 0.89, 0.27], [s * 0.2, 0.885, 0.19], 0.007, STEEL)]), ball(0.024, 0xe0a03c, 0.1, 0.93, 0.265),
        guard(r + 0.03, c, r, 0.5, PI * 0.1, PI * 0.55), ...basket(0.67, 0.47), disc(0.035, 0.05, k, 0, 0.62, 0.43), ball(0.03, 0xfff2c0, 0, 0.62, 0.455, 1, 1, 0.6)],
      cranks: [disc(0.062, 0.012, STEEL, -0.045, 0, 0, 16), disc(0.03, 0.02, k, -0.045, 0, 0, 10), box(0.018, 0.1, 0.022, STEEL, -0.062, 0.045, 0), box(0.018, 0.1, 0.022, STEEL, 0.062, -0.045, 0), tube([-0.07, 0, 0], [0.07, 0, 0], 0.014, STEEL)], pedal: [0.115, 0.09] };
  },
  skuter: () => {
    const g = 0x37b487, k = DARK, r = 0.095;
    return { r, front: [r, 0.44], rear: [r, -0.42], head: [0.2, 0.4, 0.13], wheel: () => solid(r, 0.026),
      body: [rbox(0.21, 0.05, 0.72, 0.02, k, 0, 0.1, -0.05), rbox(0.17, 0.012, 0.56, 0.005, g, 0, 0.126, -0.06), ...[-0.16, 0, 0.16].map((z) => box(0.13, 0.004, 0.03, k, 0, 0.134, z - 0.06)), tube([0, 0.12, 0.28], [0, 0.25, 0.39], 0.034, k, 8), ...[-0.05, 0.05].map((x) => box(0.014, 0.05, 0.16, k, x, 0.1, -0.41)), guard(r + 0.022, g, r, -0.42, PI * 0.3, PI * 0.6, 0.034), box(0.05, 0.022, 0.012, 0xd8433b, 0, 0.17, -0.5), tube([0.09, 0.08, 0.02], [0.13, 0.02, -0.05], 0.008, STEEL)],
      fork: [...[-0.045, 0.045].map((x) => tube([x, r, 0.44], [x * 0.6, 0.22, 0.415], 0.013, STEEL)), guard(r + 0.02, g, r, 0.44, PI * 0.12, PI * 0.6, 0.034), tube([0, 0.2, 0.41], [0, 0.95, 0.31], 0.024, k, 8), tube([0, 0.4, 0.383], [0, 0.55, 0.363], 0.027, g, 8), tube([-0.15, 0.95, 0.305], [0.15, 0.95, 0.305], 0.017, k), ...[-1, 1].flatMap((s) => [tube([s * 0.15, 0.95, 0.305], [s * 0.26, 0.955, 0.28], 0.022, 0x3a3f49, 8), box(0.012, 0.02, 0.012, g, s * 0.265, 0.955, 0.279)]), rbox(0.09, 0.05, 0.05, 0.015, k, 0, 0.965, 0.32), box(0.06, 0.004, 0.034, 0x9fe8ff, 0, 0.992, 0.318), ball(0.026, 0xfff2c0, 0, 0.9, 0.345, 1, 1, 0.6)] };
  },
  skuter_klasik: () => {
    const o = 0xef6a3a, w = 0xfaf4e6, k = DARK, r = 0.17, s = 0x6a4028;
    return { r, front: [r, 0.52], rear: [r, -0.46], head: [0.62, 0.35, 0.22], wheel: () => solid(r, 0.05, w),
      body: [rbox(0.3, 0.07, 0.5, 0.03, o, 0, 0.2, 0.07), rbox(0.24, 0.014, 0.36, 0.006, k, 0, 0.238, 0.1), rbox(0.36, 0.5, 0.06, 0.028, o, 0, 0.47, 0.3, -0.24), rbox(0.09, 0.4, 0.05, 0.02, w, 0, 0.47, 0.327, -0.24), tube([-0.18, 0.66, 0.255], [0.18, 0.66, 0.255], 0.013, STEEL),
        rbox(0.3, 0.3, 0.56, 0.1, o, 0, 0.39, -0.38), ...[-1, 1].flatMap((x) => [ball(0.17, o, x * 0.13, 0.34, -0.42, 0.55, 0.88, 1.5), ball(0.12, w, x * 0.165, 0.35, -0.42, 0.5, 0.6, 1.4), box(0.012, 0.018, 0.2, STEEL, x * 0.228, 0.35, -0.42)]), rbox(0.24, 0.09, 0.46, 0.04, s, 0, 0.575, -0.27), rbox(0.2, 0.012, 0.38, 0.005, w, 0, 0.535, -0.27), rbox(0.11, 0.06, 0.03, 0.014, 0xd8433b, 0, 0.45, -0.66), box(0.13, 0.08, 0.01, w, 0, 0.33, -0.665, 0.12),
        tube([0.12, 0.17, -0.3], [0.15, 0.15, -0.6], 0.026, STEEL, 8), rbox(0.2, 0.014, 0.18, 0.006, STEEL, 0, 0.56, -0.6), tube([0.1, 0.18, -0.05], [0.14, 0.03, -0.12], 0.01, STEEL)],
      fork: [tube([0, r, 0.5], [0, 0.42, 0.42], 0.03, STEEL, 8), rbox(0.15, 0.1, 0.36, 0.045, o, 0, 0.36, 0.52, 0.1), ball(0.05, w, 0, 0.36, 0.7, 1, 0.5, 0.8), tube([0, 0.6, 0.355], [0, 0.88, 0.293], 0.028, o, 8), rbox(0.2, 0.12, 0.13, 0.05, o, 0, 0.9, 0.31), disc(0.06, 0.03, STEEL, 0, 0, 0, 16).rotateY(PI / 2).translate(0, 0.91, 0.375), disc(0.05, 0.03, 0xfff2c0, 0, 0, 0, 16).rotateY(PI / 2).translate(0, 0.91, 0.386), box(0.08, 0.004, 0.05, 0x9fe8ff, 0, 0.963, 0.3, 0.2),
        tube([-0.16, 0.92, 0.27], [0.16, 0.92, 0.27], 0.02, o, 8), ...[-1, 1].flatMap((x) => [tube([x * 0.15, 0.92, 0.27], [x * 0.27, 0.915, 0.215], 0.024, k, 8), tube([x * 0.13, 0.95, 0.28], [x * 0.22, 1.07, 0.29], 0.007, STEEL), disc(0.042, 0.012, STEEL, 0, 0, 0, 12).rotateY(PI / 2).translate(x * 0.23, 1.09, 0.29)])] };
  },
};
/** rattan basket: a slatted tub on the handlebar */
function basket(y, z) { const c = 0xc99a5c, d = 0xa87a40, out = [rbox(0.2, 0.02, 0.15, 0.008, d, 0, y, z)]; for (const h of [0.05, 0.1, 0.15]) { const w = 0.21 + h * 0.3, l = 0.16 + h * 0.3; for (const s of [-1, 1]) out.push(box(w, 0.026, 0.012, h === 0.15 ? d : c, 0, y + h, z + s * l / 2), box(0.012, 0.026, l, h === 0.15 ? d : c, s * w / 2, y + h, z)); } for (const [x, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]]) out.push(tube([x * 0.1, y, z + q * 0.075], [x * 0.125, y + 0.16, z + q * 0.1], 0.007, d, 5)); return out; }

/** { group, state, roll(metres, pedalling, dt), set(steer, dt), dispose() } facing +Z. state = { phase, steer, push, work } is read by the rider's pose. */
export function buildVehicle(id) {
  mat ??= lit(); const m = (made[id] ??= (() => {
    const s = SPEC[id](), [hy, hz, tilt] = s.head, inv = new THREE.Matrix4().compose(new THREE.Vector3(0, hy, hz), new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, 0, 0)), new THREE.Vector3(1, 1, 1)).invert();
    return { ...s, bodyG: mergeGeometries(s.body), forkG: mergeGeometries(s.fork).applyMatrix4(inv), at: new THREE.Vector3(0, ...s.front).applyMatrix4(inv), wheelG: s.wheel(), crankG: s.cranks && mergeGeometries(s.cranks), pedalG: s.pedal && rbox(0.085, 0.022, 0.075, 0.008, DARK, 0, 0, 0) };
  })());
  const group = new THREE.Group(), add = (g, to = group) => { const x = new THREE.Mesh(g, mat); to.add(x); return x; }, state = { phase: 0, steer: 0, push: 0, work: 0 };
  add(m.bodyG).castShadow = true; const stem = new THREE.Group(); stem.position.set(0, m.head[0], m.head[1]); stem.rotation.x = -m.head[2]; group.add(stem); const fork = add(m.forkG, stem); fork.castShadow = true;
  const fw = add(m.wheelG, fork); fw.position.copy(m.at); fw.rotation.x = 0; const rw = add(m.wheelG); rw.position.set(0, ...m.rear); let cr = null, pd = [];
  if (m.crankG) { cr = add(m.crankG); cr.position.set(0, ...m.crank); pd = [-1, 1].map((s) => { const q = add(m.pedalG, cr); q.position.set(s * m.pedal[0], -s * m.pedal[1], 0); return q; }); }
  let turn = 0;
  return { group, state,
    roll(d, pedal = d > 0, dt = 1 / 60) { turn += d / m.r; fw.rotation.x = rw.rotation.x = turn; if (pedal) state.phase += d / m.r / 2.4; state.work += ((pedal && d > 0.002 ? 1 : 0) - state.work) * Math.min(1, dt * 7); if (cr) { cr.rotation.x = state.phase; for (const q of pd) q.rotation.x = -state.phase; } Object.assign(lain, state); },
    set(a, dt = 1 / 60) { state.steer += (a - state.steer) * Math.min(1, dt * 12); fork.rotation.y = state.steer; }, dispose() { group.removeFromParent(); } }; // geometry is shared
}
