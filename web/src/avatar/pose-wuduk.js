// Wuduk poses (see pose.js for the conventions). RED LINE 1: these are washing actions only, never a prayer pose; hands never go up to both ears together,
// nothing folds on the chest and nothing bows. One body model: standing or on the low stool, a foot on the foot block, and hands that are placed by palm.
//   live.set(avatar.P, state)  features/wuduk.js moves the state of the child who is washing; everybody else (friends in a room) loops by anim name.
import * as THREE from 'three';
import { HIPX, HIPY, THIGH, SHIN, solve, set, ik, grip, mix } from './pose.js';
const { sin, cos, min, max, sqrt, PI } = Math, D = PI / 180, clamp = (v, a, b) => max(a, min(b, v));

export const live = new WeakMap();
/** sit 0..1 (stool), lift = how far each foot is up on the block, r / l = palm target, `n` = where the palm faces, `on` false = the arm hangs */
export const newState = () => ({ sx: 0.215, sit: 0, dy: 0, lift_r: 0, lift_l: 0, r: { on: false, p: [-0.2, 0.7, 0.15], n: [0, -1, 0] }, l: { on: false, p: [0.2, 0.7, 0.15], n: [0, -1, 0] }, torso: [0, 0, 0], head: [0, 0, 0], eyes: 0, mouth: 0 });
export const SEAT = { y: -0.205, z: -0.185 }, FOOT = { x: 0.014, y: 0.342, z: 0.245 };  // how far the hips go down and back; the ankle on the block

const QT = new THREE.Quaternion(), QF = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), T = new THREE.Vector3(), N = new THREE.Vector3(), W = new THREE.Vector3(), O = new THREE.Vector3(), PO = new THREE.Vector3(), A3 = [0, 0, 0], B3 = [0, 0, 0];
const rot = (q, x, y, z) => q.setFromEuler(E.set(x, y, z, 'YXZ'));
/** put a palm on a point: finds the wrist, then turns the hand so the palm faces `n`. At rest the palm faces the thigh; the forearm turns it (yaw), the wrist bends it. */
function palm(p, side, h, s) {
  const k = side === 'r' ? -1 : 1, by = HIPY + p.y, pole = h.pole ?? [k, -0.75, -0.35]; rot(QT, p.torso[0] * D, p.torso[1] * D, p.torso[2] * D); Q1.copy(QT).invert();
  T.set(h.p[0], h.p[1] - by, h.p[2] - p.z).applyQuaternion(Q1); N.set(...h.n).normalize().applyQuaternion(Q1); PO.set(...pole).applyQuaternion(Q1); set(A3, k * s.sx, 0.31, 0); set(B3, PO.x, PO.y, PO.z); W.copy(T);
  let yaw = 0, bend = 0;
  for (let i = 0; i < 4; i++) {
    const a = solve(A3, [W.x, W.y, W.z], B3); rot(QF, a.up[0], 0, a.up[2]).multiply(rot(Q1, a.fore[0], 0, a.fore[2])); O.copy(N).applyQuaternion(Q1.copy(QF).invert());
    yaw = Math.atan2(k * O.z, -k * O.x) / D; bend = clamp(Math.asin(clamp(-k * O.y, -1, 1)) / D, -65, 65);
    O.set(0, -0.064, 0).applyQuaternion(rot(Q1, 0, yaw * D, bend * D)).applyQuaternion(QF); W.copy(T).sub(O);
  }
  W.applyQuaternion(QT); ik(p, side, W.x, W.y + by, W.z + p.z, ...pole); set(p['hand_' + side], 0, yaw, bend);
  const c = h.g ?? 14 + 22 * max(0, h.n[1]); h.c = h.c == null ? c : h.c + (c - h.c) * 0.2; grip(p, side, h.c, h.c * 1.1, h.c * 0.5);   // open hand, cupped when it holds water
}
/** two-bone leg to an ankle target in avatar space, sole kept level */
function leg(p, side, x, y, z, px, py, pz, toe) {
  const k = side === 'r' ? -1 : 1, hx = HIPX * k, hy = HIPY + p.y; T.set(x - hx, y - hy, z - p.z); const d = clamp(T.length(), 0.14, THIGH + SHIN - 0.002); T.normalize(); PO.set(px, py, pz); PO.addScaledVector(T, -PO.dot(T)).normalize();
  const ca = clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1); N.copy(T).multiplyScalar(ca).addScaledVector(PO, sqrt(1 - ca * ca)); W.copy(T).multiplyScalar(d).addScaledVector(N, -THIGH).normalize();
  const a = Math.atan2(-N.z, -N.y), b = Math.asin(clamp(N.x, -1, 1)); rot(QF, a, 0, b); O.copy(W).applyQuaternion(Q1.copy(QF).invert()); const c = Math.atan2(-O.z, -O.y), e = Math.asin(clamp(O.x, -1, 1)); set(p['leg_' + side], a / D, 0, b / D); set(p['shin_' + side], c / D, 0, e / D);
  QF.multiply(rot(Q1, c, 0, e)).invert().multiply(rot(Q1, 0, toe * D, 0)); E.setFromQuaternion(QF, 'YXZ'); set(p['foot_' + side], E.x / D, E.y / D, E.z / D);
}
export function drive(p, s, t) {
  p.br = sin(t * 1.9); p.y = SEAT.y * s.sit + s.dy; p.z = SEAT.z * s.sit; for (const j of ['torso', 'head']) set(p[j], ...s[j]); p.eyes = s.eyes; p.mouth = s.mouth;
  if (s.sit > 0.004 || s.dy < -0.004) for (const side of ['r', 'l']) {
    const k = side === 'r' ? -1 : 1, f = s['lift_' + side], up = sin(f * PI) * 0.05, q = s.sit;
    leg(p, side, mix(mix(HIPX, 0.13, q), FOOT.x, f) * k, mix(0.06, FOOT.y, f) + up, mix(mix(0, 0.1, q), FOOT.z, f), k * mix(0.1, 1.1, max(f, q * 0.35)), 0.35, 1, k * mix(0, 7, q));
  }
  for (const side of ['r', 'l']) if (s[side].on) palm(p, side, s[side], s);
}

// ---- loops for friends: one 1.2 s repetition each
const L = newState();
export function wuduk(p, anim, ph, t) {
  const s = live.get(p); if (s) return drive(p, s, t);
  Object.assign(L, { sit: 0, dy: 0, lift_r: 0, lift_l: 0, eyes: 0, mouth: 0 }); L.r.on = L.l.on = false; set(L.torso, 0, 0, 0); set(L.head, 0, 0, 0);
  const c = cos(ph), g = 0.5 - 0.5 * c, main = anim.endsWith('kiri') ? 'l' : 'r', off = main === 'r' ? 'l' : 'r', k = main === 'r' ? -1 : 1;
  const to = (side, x, y, z, nx, ny, nz) => { const h = L[side]; h.on = true; set(h.p, x, y, z); set(h.n, nx, ny, nz); h.pole = undefined; };
  switch (anim) {
    case 'wuduk_niat': L.head[0] = 6 + 5 * g; L.eyes = 0.15; break;   // arms at the sides
    case 'wuduk_muka': set(L.torso, 5, 0, 0); set(L.head, 4, 0, 0); to('r', -0.03 + 0.07 * c, 1.14 + 0.08 * sin(ph), 0.255, 0, 0, -1); L.eyes = 0.9; break;
    case 'wuduk_tangan_kanan': case 'wuduk_tangan_kiri': armOut(L, main); { const q = armAt(main, mix(0.05, 0.95, g)); to(off, q[0], q[1] + 0.06, q[2], 0, -1, 0); } break;
    case 'wuduk_kepala': set(L.torso, 5, 6, 0); set(L.head, 24, -4, -5); to('r', -0.04, mix(1.27, 1.33, g), mix(0.27, 0.19, g), 0, -0.7, -0.8); L.r.pole = [-0.7, 0.1, 1]; break;
    case 'wuduk_kaki_kanan': case 'wuduk_kaki_kiri': footUp(L, main); to(off, FOOT.x * k, FOOT.y + 0.045, mix(FOOT.z - 0.02, FOOT.z + 0.1, g), 0, -1, 0); break;
  }
  drive(p, L, t);
}
/** the arm being washed: held out under the tap, palm up, elbow near the side */
export function armOut(s, side) { const k = side === 'r' ? -1 : 1, h = s[side]; h.on = true; set(h.p, 0.008 * k, 0.8, 0.325); set(h.n, 0, 1, 0.1); h.g = 12; h.pole = [k * 0.35, -1, -0.2]; set(s.torso, 9, 13 * k, 0); set(s.head, 14, -3 * k, 0); }
/** a point on that arm: 0 = fingers, 1 = elbow */
export const armAt = (side, u) => { const k = side === 'r' ? -1 : 1; return [mix(0.01, 0.2, u) * k, mix(0.8, 0.77, u), mix(0.35, 0.09, u)]; };
/** on the stool with one foot on the block, the other hand resting on the knee */
export function footUp(s, side) { const k = side === 'r' ? -1 : 1, h = s[side]; s.sit = 1; s['lift_' + side] = 1; s['lift_' + (side === 'r' ? 'l' : 'r')] = 0; h.on = true; set(h.p, 0.2 * k, 0.545, -0.03); set(h.n, 0, -1, 0); h.pole = [k, -0.2, -0.4]; set(s.torso, 40, 16 * k, 0); set(s.head, -4, 0, 0); }
