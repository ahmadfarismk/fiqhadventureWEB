// The three vehicles, one mesh each plus two wheel meshes that roll. Used for the child's own ride and for friends in a room.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lit } from './mats.js';
export const SEAT = { basikal: { y: 0.22, anim: 'ride' }, skuter: { y: 0.24, anim: 'idle' }, skuter_klasik: { y: 0.16, anim: 'ride' } };
const col = new THREE.Color(), made = {}; let mat;
export const paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(c); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const box = (w, h, l, c, x, y, z, rx = 0) => paint(new THREE.BoxGeometry(w, h, l).rotateX(rx).translate(x, y, z), c);
export const tube = (a, b, r, c) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), 6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(...A.add(B).multiplyScalar(0.5)); return paint(g, c); };
const wheel = (r, t, tyre, spokes) => mergeGeometries([paint(new THREE.TorusGeometry(r - t, t, 6, 18).rotateY(Math.PI / 2), tyre), ...(spokes ? [0, 1, 2].map((i) => paint(new THREE.BoxGeometry(0.02, (r - t) * 2, 0.02).rotateX(i * Math.PI / 3), 0xc9d1d9)) : [paint(new THREE.CylinderGeometry(r * 0.55, r * 0.55, t * 1.2, 10).rotateZ(Math.PI / 2), 0xc9d1d9)])]);
const SPEC = {
  basikal: () => { const c = 0x2f6fb5, k = 0x222222, P = [0, 0.34, -0.5], M = [0, 0.32, 0], H = [0, 0.82, 0.36], S = [0, 0.74, -0.16]; return { r: 0.33, z: [0.52, -0.5], wheel: [0.33, 0.035, k, true], parts: [tube(P, M, 0.022, c), tube(M, H, 0.028, c), tube(S, H, 0.026, c), tube(M, S, 0.026, c), tube(P, S, 0.02, c), tube([0, 0.33, 0.52], [0, 0.98, 0.32], 0.024, 0xc9d1d9), tube([-0.24, 1.0, 0.3], [0.24, 1.0, 0.3], 0.02, k), box(0.2, 0.07, 0.3, k, 0, 0.78, -0.18), box(0.34, 0.2, 0.24, 0xb98a55, 0, 0.8, 0.56), tube([-0.12, 0.3, 0.02], [0.12, 0.3, 0.02], 0.018, k), box(0.1, 0.03, 0.36, c, 0, 0.7, -0.5)] }; },
  skuter: () => { const k = 0x2b2f36, g = 0x3fae7d; return { r: 0.13, z: [0.5, -0.5], wheel: [0.13, 0.04, 0x222222, false], parts: [box(0.26, 0.07, 0.95, k, 0, 0.19, -0.02), box(0.2, 0.015, 0.7, g, 0, 0.235, -0.06), tube([0, 0.16, 0.5], [0, 1.12, 0.38], 0.03, k), tube([-0.24, 1.12, 0.37], [0.24, 1.12, 0.37], 0.022, k), box(0.1, 0.08, 0.05, 0xfff2c0, 0, 1.02, 0.43)] }; },
  skuter_klasik: () => { const o = 0xe8541e, w = 0xf4efe4, k = 0x222222; return { r: 0.21, z: [0.58, -0.52], wheel: [0.21, 0.065, 0x1a1a1a, false], parts: [box(0.4, 0.34, 0.68, o, 0, 0.44, -0.38), box(0.42, 0.08, 0.5, w, 0, 0.3, -0.38), box(0.34, 0.1, 0.62, 0x5a3422, 0, 0.66, -0.3), box(0.32, 0.06, 0.5, o, 0, 0.24, 0.12), box(0.44, 0.58, 0.07, o, 0, 0.52, 0.38, -0.2), box(0.14, 0.5, 0.02, w, 0, 0.54, 0.43, -0.2), tube([0, 0.3, 0.55], [0, 0.98, 0.36], 0.035, k), tube([-0.26, 0.98, 0.35], [0.26, 0.98, 0.35], 0.022, k), paint(new THREE.SphereGeometry(0.09, 8, 6).translate(0, 0.94, 0.42), 0xfff2c0), box(0.24, 0.14, 0.3, o, 0, 0.36, 0.58), box(0.1, 0.06, 0.03, 0xd33b3b, 0, 0.52, -0.73)] }; },
};
/** { group, roll(metres), dispose() } facing +Z */
export function buildVehicle(id) {
  mat ??= lit(); const m = (made[id] ??= (() => { const s = SPEC[id](); return { ...s, body: mergeGeometries(s.parts), wg: wheel(...s.wheel) }; })()), group = new THREE.Group(), body = new THREE.Mesh(m.body, mat); body.castShadow = true; group.add(body);
  const wheels = m.z.map((z) => { const w = new THREE.Mesh(m.wg, mat); w.position.set(0, m.r, z); group.add(w); return w; }); return { group, roll(d) { for (const w of wheels) w.rotation.x += d / m.r; }, dispose() { group.removeFromParent(); } }; // geometry is shared
}
