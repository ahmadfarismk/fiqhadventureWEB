// Poses for riding, working and the mini-games (conventions: pose.js). Feet use a two-bone leg IK, so they stay on the pedals, the deck or the ground.
// RED LINE 1: everyday actions only. Picking things up is a knee-bend with the back up, a dive throws both arms to ONE side, and a cheer is one fist.
import { registerPose, set, ik, grab, palm, grip, mix, sm, HIPY, THIGH, SHIN } from './pose.js';
import { Mesh, MeshLambertMaterial } from 'three';
const { sin, cos, max, min, PI, acos, atan2, hypot } = Math, D = PI / 180;

/** ankle of one leg to (y, z) in avatar space; tilt points the toes down (+), out spreads the legs */
export function kaki(p, side, y, z, tilt = 0, out = 0) {
  const dy = y - HIPY - p.y, dz = z - p.z, d = min(THIGH + SHIN - 0.004, max(SHIN - THIGH + 0.01, hypot(dy, dz))), f = atan2(-dz, -dy);
  const a = acos((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d)), b = acos((SHIN * SHIN + d * d - THIGH * THIGH) / (2 * SHIN * d));
  set(p['leg_' + side], (f - a) / D, 0, side === 'r' ? -out : out); p['shin_' + side][0] = (a + b) / D; p['foot_' + side][0] = -(f + b) / D + tilt;
}

/** palm on the point (x, y, z), turned by deg, fingers curled by k: 1 = fist round a bar, 0 = flat */
const pegang = (p, q, x, y, z, px, py, pz, deg, k = 1) => { grab(p, q, x, y, z, px, py, pz); palm(p, q, deg); grip(p, q, 78 * k, 82 * k, 40 * k); };

/** put one painted mesh in the hands (the pose's propPos / propRot move it) and use pose `arms` on the upper body while walking; null = let go */
export function genggam(av, arms, geo) { av.work(''); av.arms = arms ?? ''; if (!geo) return null; const m = new Mesh(geo, new MeshLambertMaterial({ vertexColors: true, flatShading: true })); m.castShadow = true; av.prop.add(m); return m; }

// ---- vehicles. A rider's own vehicle state is avatar.P.kend; avatars without one (friends in a room) read the vehicle that rolled last, which is theirs.
export const lain = { phase: 0, steer: 0, push: 0, work: 0 };
const of = (p) => p.kend ?? lain;
/** hands on the grips; the bar turns about its stem at z0 */
function setang(p, s, x, y, z, z0) { const c = cos(s.steer), n = sin(s.steer), gz = z - z0; for (const [q, k] of [['r', -1], ['l', 1]]) pegang(p, q, k * x * c + gz * n, y, z0 - k * x * n + gz * c, k, -0.55, -0.35, 80); }
const CRANK = [0.13, 0.02, 0.09];
registerPose('kayuh', (p, t) => {
  const s = of(p); p.z = -0.195; p.y = -0.045 + sin(s.phase * 2) * 0.006 * s.work; set(p.torso, 11 + s.work * 3, sin(s.phase) * 2.5 * s.work, sin(s.phase) * 1.5 * s.work); set(p.head, -9, s.steer * 25, 0);
  for (const [q, k] of [['r', 0], ['l', PI]]) { const a = s.phase + k; kaki(p, q, CRANK[0] + cos(a) * CRANK[2] + 0.06, CRANK[1] + sin(a) * CRANK[2] - 0.045, 8 + sin(a) * 12, 1); }
  setang(p, s, 0.21, 0.755, 0.19, 0.3); p.br = sin(t * 3) * 0.6;
});
registerPose('skuter_diri', (p, t) => { // standing on the deck; the left foot pushes off the road when setting off
  const s = of(p), k = s.push, w = sin(t * 7.5); p.y = -0.045 - 0.02 * k; set(p.torso, 5 + 5 * k, 0, 0); set(p.head, -4, s.steer * 25, 0);
  kaki(p, 'r', 0.06, 0.09, 0, 1); kaki(p, 'l', mix(0.06, -0.07 + max(0, w) * 0.09, k), mix(-0.15, w * -0.2 - 0.04, k), 10 * k, mix(1, 9, k));
  setang(p, s, 0.205, 0.825, 0.292, 0.33); p.br = sin(t * 2);
});
registerPose('skuter_duduk', (p, t) => {
  const s = of(p); p.z = -0.17; p.y = -0.055; set(p.torso, 4, 0, 0); set(p.head, -3, s.steer * 22, 0); kaki(p, 'r', 0.18, 0.13, 0, 2); kaki(p, 'l', 0.18, 0.13, 0, 2); setang(p, s, 0.21, 0.795, 0.24, 0.34); p.br = sin(t * 2);
});

// ---- work. `t` runs with the avatar, so timed actions read their own progress from kerja.k (0..1), set by the feature that plays them.
export const kerja = { k: 0, y: 0.6, z: 0.45, x: 0, s: 0, side: 1 };
/** crouch with the back up and reach one hand to the thing at (kerja.x, kerja.y, kerja.z), the other hand steadies on the knee */
registerPose('ambil', (p) => {
  const g = sm(sin(min(1, kerja.k) * PI) * 1.25), low = max(0, min(1, (0.75 - kerja.y) / 0.55)); p.y = -0.24 * g * low; p.z = -0.05 * g * low;
  kaki(p, 'r', 0.06, mix(0, -0.12, g * low), 0, 3); kaki(p, 'l', 0.06, mix(0, 0.1, g * low), 0, 3); set(p.torso, mix(2, 6 + 14 * low, g), 0, 0); set(p.head, 12 * g, 0, 0);
  ik(p, 'r', mix(-0.2, kerja.x - 0.03, g), mix(0.66, kerja.y, g), mix(0.12, kerja.z, g), -1, -0.5, -0.3); if (low > 0.2) ik(p, 'l', 0.15, mix(0.62, 0.46, g), mix(0.1, 0.24, g), 1, -0.4, -0.2); else p.arm_l[2] = 9;
});
/** crouch beside a cat (kerja.z away) and stroke along its back; the hand lifts on the way back */
registerPose('belai', (p, t) => {
  const c = t * 3.4, x = cos(c) * 0.13, up = max(0, -sin(c)) * 0.05; p.y = -0.25; p.z = -0.05; kaki(p, 'r', 0.06, -0.12, 0, 5); kaki(p, 'l', 0.06, 0.1, 0, 5); set(p.torso, 20, 0, 0); set(p.head, 8, x * 40, 5);
  pegang(p, 'r', x - 0.02, 0.36 + up, kerja.z, -1, -0.4, -0.2, 0, 0.12); ik(p, 'l', 0.15, 0.46, 0.24, 1, -0.4, -0.2); p.mouth = 0.2;
});
/** put a thing on a shelf: both hands out to the spot, then back */
registerPose('letak', (p) => {
  const k = kerja.k, out = sm(k * 2.4), back = sm((k - 0.62) / 0.38), g = out * (1 - back), hi = max(0, kerja.y - 1); p.y = -0.02 * (1 - g) + 0.02 * hi * g; kaki(p, 'r', 0.06, 0.05 * g, 0, 1); kaki(p, 'l', 0.06, -0.07 * g, 0, 1);
  set(p.torso, 7 * g, -4 * g, 0); set(p.head, mix(4, -16 * hi, g), 0, 0); ik(p, 'r', mix(-0.14, kerja.x - 0.1, g), mix(0.74, kerja.y, g), mix(0.34, kerja.z, g), -1, -0.6, -0.2); ik(p, 'l', mix(0.14, kerja.x + 0.1, g * 0.8), mix(0.74, kerja.y - 0.06, g), mix(0.34, kerja.z - 0.05, g), 1, -0.6, -0.2);
});
/** tip a basket: lift, turn the wrists, shake twice */
registerPose('tuang', (p) => {
  const k = kerja.k, up = sm(k * 3) * (1 - sm((k - 0.8) / 0.2)), sh = k > 0.4 && k < 0.8 ? sin(k * 60) * 0.02 : 0; set(p.torso, 5 * up, 0, 0); set(p.head, 12 * up, 0, 0);
  pegang(p, 'r', -0.17, mix(0.7, 0.86, up) + sh, mix(0.3, 0.36, up), -1, -0.6, -0.2, 10, 0.25); pegang(p, 'l', 0.17, mix(0.7, 0.92, up) + sh, mix(0.3, 0.32, up), 1, -0.6, -0.2, 10, 0.25); p.prop = 'bakul'; set(p.propPos, 0, mix(0.72, 0.9, up) + sh, mix(0.38, 0.42, up)); set(p.propRot, 105 * up, 0, 0);
});
/** the basket on the way to the heaps */
registerPose('bakul', (p, t) => { pegang(p, 'r', -0.17, 0.7, 0.3, -1, -0.6, -0.2, 10, 0.25); pegang(p, 'l', 0.17, 0.7, 0.3, 1, -0.6, -0.2, 10, 0.25); set(p.torso, -3, 0, 0); p.prop = 'bakul'; set(p.propPos, 0, 0.72, 0.38); set(p.propRot, 0, 0, 0); p.br = sin(t * 2); });
/** hold out a garment to a customer with both hands */
registerPose('hulur', (p, t) => { const b = sin(t * 2.4) * 0.008; pegang(p, 'r', -0.11, 0.84 + b, 0.38, -1, -0.7, -0.1, -78, 0.12); pegang(p, 'l', 0.11, 0.84 + b, 0.38, 1, -0.7, -0.1, -78, 0.12); set(p.torso, 4, 0, 0); set(p.head, -3, 0, 0); });
/** looking at the clothes you are wearing: a small twist, one hand on the hem, then the sleeve */
registerPose('gaya', (p, t) => { const w = sin(t * 1.3), h = sm(w * 2 * 0.5 + 0.5); set(p.torso, 0, w * 14, w * 2); set(p.head, 10 - 8 * h, -w * 10, 4 * w); ik(p, 'r', mix(-0.3, -0.24, h), mix(0.74, 0.6, h), 0.12, -1, -0.4, -0.6); p.arm_l[2] = 20; p.leg_r[2] = -4; p.leg_l[2] = 4; });
/** lying on the back in bed: arms at the sides, eyes shut (the feature lays the whole figure down) */
registerPose('baring', (p, t) => { p.br = sin(t * 1.2) * 1.6; set(p.arm_r, 0, 0, -12); set(p.arm_l, 0, 0, 12); p.fore_r[0] = p.fore_l[0] = -6; p.eyes = 1; set(p.head, 4, sin(t * 0.25) * 6, 0); });
/** sitting up on the edge of the bed and stretching one arm */
registerPose('bangun', (p, t) => { p.y = -0.215; p.z = -0.04; set(p.leg_r, -90, 0, -3); set(p.leg_l, -90, 0, 3); p.shin_r[0] = p.shin_l[0] = 88; const k = 0.5 - 0.5 * cos(t * 2.2); ik(p, 'r', -0.3, mix(0.6, 1.24, k), 0.06, -1, -0.2, -0.5); ik(p, 'l', 0.15, 0.52, 0.17, 1, -0.4, -0.3); set(p.head, -8 * k, 0, 6 * k); p.mouth = 0.5 * k; p.eyes = 0.6 * k; });

/** sitting on a floor cushion, legs stretched out in front, leaning back on both hands */
registerPose('santai', (p, t) => { p.y = -0.44; set(p.leg_r, -94, 0, -9); set(p.leg_l, -90, 0, 9); p.shin_r[0] = 14; p.shin_l[0] = 6; set(p.torso, -14, 0, 0); set(p.head, 8, sin(t * 0.7) * 14, 0); set(p.arm_r, 34, 0, -20); set(p.arm_l, 34, 0, 20); p.fore_r[0] = p.fore_l[0] = -4; p.foot_l[0] = sin(t * 2.6) * 9; for (const q of ['r', 'l']) { palm(p, q, 80); grip(p, q, 4, 6, -10); } p.br = sin(t * 2); });

// ---- mini-games
export const main = { k: 0, side: 1, up: 0, tarik: 0, x: 0, y: 0.6, z: 0.4 };
const M = (p) => p.main ?? main;
/** strike a ball: wind-up (k 0..0.45), contact at 0.6, follow-through and settle */
registerPose('rembat', (p) => {
  const k = M(p).k, w = sm(k / 0.42), s = sm((k - 0.42) / 0.24), e = sm((k - 0.74) / 0.26); p.y = -0.03 * w * (1 - e); kaki(p, 'l', 0.06, 0.03 * w, 0, 2);
  p.leg_r[0] = mix(mix(mix(0, 46, w), -78, s), 0, e); p.shin_r[0] = mix(mix(mix(4, 82, w), 4, s), 4, e); p.foot_r[0] = 24 * s * (1 - e); p.leg_r[2] = -5; const a = w * (1 - e);
  p.arm_l[0] = mix(-52, 26, s) * a; p.arm_l[2] = 6 + 34 * a; p.arm_r[0] = mix(34, -46, s) * a; p.arm_r[2] = -6 - 20 * a; set(p.torso, mix(9, -9, s) * a, mix(15, -17, s) * a, 0); set(p.head, mix(9, 2, s) * a, 0, 0);
});
/** goalkeeper: ready -> load the near leg -> fly to ONE side -> land. side +1 = to the keeper's left */
registerPose('terjun', (p, t) => {
  const s = M(p), k = s.k, b = k <= 0 ? sin(t * 6) * 0.012 : 0, load = sm(k / 0.3), fly = sm((k - 0.25) / 0.4), n = s.side; p.y = -0.08 - 0.09 * load * (1 - fly) + b; kaki(p, 'r', 0.06, 0.02, 0, 9); kaki(p, 'l', 0.06, 0.02, 0, 9);
  for (const q of ['r', 'l']) { palm(p, q, 30); grip(p, q, -6, 4, -18); p['hand_' + q][0] = -14; } // open gloves
  if (fly > 0) { const near = n > 0 ? 'l' : 'r', far = n > 0 ? 'r' : 'l'; p['leg_' + near][0] = mix(p['leg_' + near][0], -48, fly); p['shin_' + near][0] = mix(p['shin_' + near][0], 72, fly); p['leg_' + far][0] = mix(p['leg_' + far][0], 6, fly); p['shin_' + far][0] = mix(p['shin_' + far][0], 12, fly); }
  set(p.torso, 9 * (1 - fly), 0, -n * 10 * fly); set(p.head, 0, n * 18 * fly, -n * 8 * fly); const y = 0.86 + 0.22 * fly + s.up * 0.1;
  ik(p, 'r', mix(-0.38, n * (n > 0 ? 0.24 : 0.52), fly), mix(0.76, y + (n > 0 ? 0.1 : 0), fly), mix(0.26, 0.24, fly), -1, -0.4, -0.3); ik(p, 'l', mix(0.38, n * (n > 0 ? 0.52 : 0.24), fly), mix(0.76, y + (n > 0 ? 0 : 0.1), fly), mix(0.26, 0.24, fly), 1, -0.4, -0.3);
});
/** hold the ball at the belly after a catch */
registerPose('dakap', (p, t) => { pegang(p, 'r', -0.09, 0.7, 0.24, -1, -0.5, -0.2, 5, 0.3); pegang(p, 'l', 0.09, 0.7, 0.24, 1, -0.5, -0.2, 5, 0.3); set(p.torso, 5, 0, 0); set(p.head, 6, 0, 0); p.br = sin(t * 2); });
/** fishing: main.k 0..1 casts (back, then whip forward), main.tarik 0..1 leans back against the fish while the right hand winds the reel */
export const joran = { rx: 0, y: 0.78, z: 0.34 };
registerPose('joran', (p, t) => {
  const s = M(p), back = sm(s.k / 0.45) * (1 - sm((s.k - 0.5) / 0.2)), q = s.tarik, w = s.gulung ?? 0; set(p.torso, mix(2, -9, max(back, q)), 0, 0); set(p.head, mix(-2, 4, q), 0, 0); kaki(p, 'r', 0.06, -0.1, 0, 4); kaki(p, 'l', 0.06, 0.1, 0, 4);
  const y = joran.y = 0.74 + back * 0.16 + q * 0.03 + sin(t * 2) * 0.004, z = joran.z = mix(0.33, 0.2, back); grab(p, 'l', 0, y + 0.05, z + 0.04, 1, -0.6, -0.2); const a = w * 9; palm(p, 'l', 20); grip(p, 'l', 74, 78, 38); palm(p, 'r', 30); grip(p, 'r', 62, 70, 34); grab(p, 'r', -0.06, y - 0.03 + (q > 0 ? sin(a) * 0.035 : 0), z - 0.03 + (q > 0 ? cos(a) * 0.035 : 0), -1, -0.6, -0.2);
});
/** show the caught fish on both palms */
registerPose('tunjuk_ikan', (p, t) => { const b = sin(t * 5) * 0.01; pegang(p, 'r', -0.13, 0.8 + b, 0.36, -1, -0.7, -0.1, -78, 0.12); pegang(p, 'l', 0.13, 0.8 + b, 0.36, 1, -0.7, -0.1, -78, 0.12); set(p.torso, -5, 0, 0); set(p.head, 6, 0, 0); p.mouth = 0.35; });
/** seated on a stool, one hand over the congkak board */
registerPose('congkak', (p, t) => {
  const s = M(p); p.y = -0.215; p.z = -0.04; set(p.leg_r, -90, 0, -4); set(p.leg_l, -90, 0, 4); p.shin_r[0] = p.shin_l[0] = 88; set(p.torso, 8 + s.k * 7, s.k * s.x * -22, 0); set(p.head, 10, s.x * 18, 0);
  ik(p, 'r', mix(-0.15, s.x, s.k), mix(0.52, s.y, s.k), mix(0.17, s.z, s.k), -1, -0.5, -0.3); ik(p, 'l', 0.15, 0.52, 0.17, 1, -0.4, -0.3); p.br = sin(t * 2); palm(p, 'r', 70); grip(p, 'r', mix(12, 44, s.k), mix(14, 60, s.k), 30 * s.k); palm(p, 'l', 80); grip(p, 'l', 10, 12);
});

// ---- the broom: kerja.s 0..1 is one stroke, kerja.side the way it goes. The bristles touch the ground from s = 0.3 to 0.75.
registerPose('sapuan', (p, t) => {
  const s = kerja.s, n = kerja.side, wind = sm(s / 0.28), hit = sm((s - 0.28) / 0.4), back = sm((s - 0.75) / 0.25), swing = n * mix(mix(0, 34, wind), -34, hit) * (1 - back), lift = 0.05 * (1 - sm((s - 0.12) / 0.18)) + 0.06 * sm((s - 0.75) / 0.12) * (1 - back);
  const push = 0.12 * hit * (1 - back) - 0.05 * wind * (1 - hit), rx = -36 - 5 * hit * (1 - back), y = 0.8 + lift, z = 0.42 + push, a = rx * D, b = swing * D, at = (k) => [sin(a) * sin(b) * k, y + cos(a) * k, z + sin(a) * cos(b) * k];
  const [x1, y1, z1] = at(0.1), [x2, y2, z2] = at(-0.24); pegang(p, 'r', x1, y1, z1, -1, -0.4, -0.3, 25, 0.95); pegang(p, 'l', x2, y2, z2, 1, -0.6, -0.3, 10, 0.95);
  set(p.torso, 9 + 5 * hit * (1 - back), swing * 0.42, 0); set(p.head, 10, -swing * 0.25, 0); kaki(p, 'r', 0.06, -0.09 * hit * (1 - back), 0, 3); kaki(p, 'l', 0.06, 0.1 * hit * (1 - back), 0, 3); p.y = -0.02 * hit * (1 - back); p.prop = 'broom'; set(p.propPos, 0, y, z); set(p.propRot, rx, swing, 0); p.br = sin(t * 2) * (1 - wind);
});
/** crouch and scoop a heap with the basket, then up again */
registerPose('kutip', (p) => {
  const k = kerja.k, g = sm(k / 0.35) * (1 - sm((k - 0.68) / 0.32)), dig = sm((k - 0.3) / 0.2) * (1 - sm((k - 0.6) / 0.15)); p.y = -0.25 * g; p.z = -0.06 * g; kaki(p, 'r', 0.06, -0.12 * g, 0, 6); kaki(p, 'l', 0.06, 0.1 * g, 0, 6); set(p.torso, 16 * g, 0, 0); set(p.head, 8 * g, 0, 0);
  const y = mix(0.7, 0.3, g), z = mix(0.3, 0.4, g) + dig * 0.06; pegang(p, 'r', -0.17, y, z, -1, -0.5, -0.2, 10, 0.25); pegang(p, 'l', 0.17, y, z, 1, -0.5, -0.2, 10, 0.25); p.prop = 'bakul'; set(p.propPos, 0, y - 0.04, z + 0.1); set(p.propRot, 62 * g - dig * 24, 0, 0);
});
