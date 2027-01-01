// Procedural poses. pose(anim, t, out) fills `out` in place (no garbage per frame): joint -> [pitch, yaw, roll] in DEGREES.
// Limbs hang along -Y, facing +Z: negative x swings a limb forward, positive x on a shin bends the knee. Character right = -X.
// ik.r / ik.l = wrist target in avatar space, solved by two-bone IK so hands really reach the mouth, nose, forearm... (grab: the palm reaches it)
// feet.r / feet.l = ankle targets: legs left at zero stay planted while the hips move; a pose that sets leg angles itself is used as it is.
// Hands: at rest the palm faces the thigh, thumb forward. palm(p, side, 90) turns it down, -90 up. grip = finger curl [first two, last two, thumb]; first two below 0 = spread open.
// Nothing in THIS file is a prayer pose: these are used all over the village. The solat movements live in pose-solat.js and are
// played only in the saf (red line 1 is lifted for the browser edition, decisions.md 2027-01-01). wuduk_doa keeps the palms low (not takbir).
import { wuduk } from './pose-wuduk.js';
export const SX = 0.215, SHY = 0.93, HIPX = 0.085, HIPY = 0.62, UPPER = 0.2, FORE = 0.18, THIGH = 0.22, SHIN = 0.34;
export const JOINTS = ['torso', 'head', 'arm_r', 'fore_r', 'hand_r', 'arm_l', 'fore_l', 'hand_l', 'leg_r', 'shin_r', 'foot_r', 'leg_l', 'shin_l', 'foot_l'];
const { sin, cos, max, min, abs, PI } = Math, TAU = PI * 2, REP = TAU / 1.2, D = PI / 180, ANK = HIPY - THIGH - SHIN; // ankle height
export const mix = (a, b, t) => a + (b - a) * t;
export const sm = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

/** add a pose from another file: registerPose('cangkul', (p, t) => { ... }) fills p like the cases in pose() below */
const extra = {}; export const registerPose = (name, fn) => { extra[name] = fn; };

export function newPose() {
  const hand = () => ({ on: false, palm: false, w: 1, t: [0, 0, 0], pole: [0, 0, 0] }), foot = () => ({ on: true, t: [0, 0, 0], pitch: 0 });
  const p = { x: 0, y: 0, z: 0, br: 0, eyes: 0, mouth: 0, hip: [0, 0, 0], look: [0, 0], grip: { r: [0, 0, 0], l: [0, 0, 0] }, prop: '', propPos: [0, 0, 0], propRot: [0, 0, 0], ik: { r: hand(), l: hand() }, feet: { r: foot(), l: foot() } };
  for (const j of JOINTS) p[j] = [0, 0, 0];
  return p;
}
export const set = (a, x, y, z) => { a[0] = x; a[1] = y; a[2] = z; };
function rest(p) {
  for (const j of JOINTS) set(p[j], 0, 0, 0);
  set(p.arm_r, 3, 0, -7); set(p.arm_l, 3, 0, 7); p.fore_r[0] = p.fore_l[0] = -9; palm(p, 'r', 18); palm(p, 'l', 18); grip(p, 'r', 16, 22); grip(p, 'l', 16, 22);
  p.x = p.y = p.z = p.br = p.eyes = p.mouth = p.tunjuk = p.look[0] = p.look[1] = 0; set(p.hip, 0, 0, 0); p.prop = '';
  for (const n of ['r', 'l']) { p.ik[n].on = p.ik[n].palm = false; p.ik[n].w = 1; const f = p.feet[n]; f.on = true; f.pitch = 0; set(f.t, n === 'r' ? -HIPX : HIPX, ANK, 0); }
}
export const ik = (p, side, x, y, z, px, py, pz) => { const k = p.ik[side]; k.on = true; k.palm = false; set(k.t, x, y, z); set(k.pole, px, py, pz); };
/** like ik, but the middle of the palm (not the wrist) ends up on the point */
export const grab = (p, side, x, y, z, px, py, pz) => { ik(p, side, x, y, z, px, py, pz); p.ik[side].palm = true; };
export const palm = (p, side, deg) => { p['hand_' + side][1] = side === 'r' ? deg : -deg; };
export const grip = (p, side, a, b = a, thumb = 0) => set(p.grip[side], a, b, thumb);
const fist = (p, side, k = 1) => grip(p, side, 78 * k, 82 * k, 40 * k);

const jog = (v) => sm((v - 1.4) / 2.4), fast = (v) => sm((v - 4.4) / 2.4);
const duty = (v) => mix(mix(0.6, 0.36, jog(v)), 0.25, fast(v)), reach = (v) => mix(mix(0.3 + 0.11 * min(v, 1.7), 0.62, jog(v)), 0.7, fast(v)) * min(1, v / 0.9);
/** ground covered by one full cycle (two steps) at speed v, so a planted foot moves back exactly as fast as the body moves on */
export const cycle = (v) => max(0.12, reach(v) / duty(v));

/** walk / jog / run. phase: radians, the right foot lands at 0. step 0..1 lifts the feet on the spot (turning). Ankles are targets: the knees follow from the hip height. */
export function gait(p, phase, v, step = 0, soft = 1) {
  rest(p);
  const j = jog(v), r = fast(v), amt = min(1, v / 0.9), S = reach(v), du = duty(v), lift = max(mix(mix(0.045, 0.13, j), 0.19, r) * amt * soft, step * 0.05), bias = -mix(mix(0.015, 0.075, j), 0.12, r) * amt;
  const off = mix(40, 52, j) * amt, strike = mix(-20, -4, j) * amt, ur = ((phase / TAU) % 1 + 1) % 1;
  for (const [n, u] of [['r', ur], ['l', (ur + 0.5) % 1]]) {
    const f = p.feet[n], zs = bias + S / 2, ze = bias - S / 2, B = 0.085, H = ANK; // ball of the foot ahead of the ankle
    const ro = off * D, zo = ze + B - B * cos(ro) + H * sin(ro), yo = B * sin(ro) + H * cos(ro), ys = H + 0.05 * sin(-strike * D);
    if (u < du) { const w = u / du, up = sm((w - 0.5) / 0.5) * ro; f.pitch = w < 0.22 ? strike * (1 - sm(w / 0.22)) : up / D; f.t[2] = zs - S * w + B - B * cos(up) + H * sin(up); f.t[1] = w < 0.22 ? H + 0.05 * sin(-f.pitch * D) : B * sin(up) + H * cos(up); }
    else { const w = (u - du) / (1 - du); f.t[2] = mix(zo, zs, sm(w)); f.t[1] = mix(yo, ys, sm(w)) + lift * sin(PI * w ** 0.85); f.pitch = mix(off, strike, sm(w * 1.15)); }
    f.t[0] *= 1 - 0.3 * j * amt; // feet land closer to the middle line when faster
  }
  const c = cos(phase), mid = cos(2 * (phase - PI * du)), side = cos(phase - PI * du), lag = cos(phase - 0.35); // mid: +1 at mid-stance; side: +1 over the right foot
  p.y = (-mix(mix(0.022, 0.05, j), 0.06, r) + mid * mix(mix(0.012, -0.022, j), -0.034, r)) * amt - step * 0.012; p.x = -side * mix(0.014, 0.006, j) * max(amt, step * 0.7);
  set(p.hip, mix(0, 3, r) * amt, c * mix(5, 8, j) * amt, -side * mix(3, 2.2, j) * max(amt, step * 0.6));                          // the free side of the hips drops
  set(p.torso, mix(mix(1.5, 7, j), 13, r) * amt, -c * mix(9, 17, j) * amt - p.hip[1] * 0.2, side * mix(3.6, 2.6, j) * amt); // shoulders turn against the hips
  set(p.head, -mix(mix(0.5, 4, j), 8, r) * amt + mid * 1.2 * j, c * mix(4, 9, j) * amt, -side * 1.2 * amt);
  const A = mix(mix(22, 34, j), 46, r) * amt, el = mix(mix(9, 46, j), 78, r) * amt, fw = mix(8, 22, j) * amt;
  set(p.arm_r, 3 + lag * A + 6 * r, 0, -7 - 3 * j * amt); set(p.arm_l, 3 - lag * A + 6 * r, 0, 7 + 3 * j * amt);
  p.fore_r[0] = -9 - el + lag * fw; p.fore_l[0] = -9 - el - lag * fw; p.fore_r[2] = 8 * j * amt; p.fore_l[2] = -8 * j * amt;
  for (const n of ['r', 'l']) grip(p, n, mix(18, 52, j * amt), mix(24, 58, j * amt), 20 * j * amt);
  p.br = 0.3;
}

/** one ankle target -> hip, knee and foot angles (degrees) */
export function solveLeg(p, n) {
  const f = p.feet[n], dx = f.t[0] - (n === 'r' ? -HIPX : HIPX) - p.x, dz = f.t[2] - p.z, dy = f.t[1] - HIPY - p.y, d0 = Math.hypot(dx, dy, dz), d = min(THIGH + SHIN - 0.0006, max(SHIN - THIGH + 0.03, d0));
  const hip = Math.acos(max(-1, min(1, (THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d)))), knee = PI - Math.acos(max(-1, min(1, (THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN)))), a = Math.atan2(dz, Math.hypot(dx, dy));
  set(p['leg_' + n], -(a + hip) / D, 0, Math.asin(max(-1, min(1, dx / d0))) / D); set(p['shin_' + n], knee / D, 0, 0); set(p['foot_' + n], f.pitch - (p['leg_' + n][0] + p['shin_' + n][0]), 0, -p['leg_' + n][2]);
}

export function pose(anim, t, p, vy = 0) {
  rest(p);
  const ph = t * REP;
  switch (anim) {
    case 'jump': { // stretched on the way up, knees tucked at the top, legs reaching for the ground on the way down. Arms low and wide.
      const up = sm(vy / 6), dn = sm(-vy / 6), mid = 1 - max(up, dn);
      p.leg_r[0] = -58 * mid - 8 * up - 24 * dn; p.shin_r[0] = 84 * mid + 14 * up + 30 * dn; p.leg_l[0] = -26 * mid + 14 * up - 12 * dn; p.shin_l[0] = 74 * mid + 26 * up + 22 * dn; p.foot_r[0] = 34 * up + 16 * mid - 6 * dn; p.foot_l[0] = 38 * up + 20 * mid - 6 * dn;
      const a = -52 * up - 18 * mid + 12 * dn, r = 22 * up + 44 * mid + 62 * dn; set(p.arm_r, a, 0, -r); set(p.arm_l, a, 0, r); p.fore_r[0] = p.fore_l[0] = -34 + 14 * dn; set(p.torso, 2 * up + 10 * mid + 5 * dn, 0, 0); set(p.head, -8 * up + 4 * dn, 0, 0); p.look[1] = 0.5 * up - 0.6 * dn; grip(p, 'r', 6, 8); grip(p, 'l', 6, 8); break;
    }
    case 'sit':
      p.y = -0.215; p.z = -0.04; set(p.leg_r, -90, 0, -3); set(p.leg_l, -90, 0, 3); p.shin_r[0] = p.shin_l[0] = 88; p.foot_r[0] = p.foot_l[0] = 2;
      ik(p, 'r', -0.13, 0.51, 0.1, -1, -0.3, -0.4); ik(p, 'l', 0.13, 0.51, 0.1, 1, -0.3, -0.4); for (const n of ['r', 'l']) { palm(p, n, 80); grip(p, n, 10, 12); p['hand_' + n][0] = 14; }
      p.br = sin(t * 1.9); set(p.torso, 1 + sin(t * 0.45) * 1.2, sin(t * 0.31) * 2, 0); set(p.head, 2 + sin(t * 0.7), sin(t * 0.5) * 4, 0); break;
    case 'ride': // seated, hands round the handlebar
      p.y = -0.12; p.z = -0.04; set(p.leg_r, -68, 0, -4); set(p.leg_l, -68, 0, 4); p.shin_r[0] = p.shin_l[0] = 62; p.foot_r[0] = p.foot_l[0] = 6;
      grab(p, 'r', -0.2, 0.805, 0.325, -1, -0.6, -0.2); grab(p, 'l', 0.2, 0.805, 0.325, 1, -0.6, -0.2); for (const n of ['r', 'l']) { palm(p, n, 80); fist(p, n); } set(p.torso, 8, 0, 0); set(p.head, -6, 0, 0); p.br = sin(t * 2); break;
    case 'skuter': // standing on the board, one foot ahead, hands on the bar
      set(p.feet.r.t, -0.05, ANK, -0.16); set(p.feet.l.t, 0.05, ANK, 0.12); p.y = -0.025 + sin(t * 3) * 0.004;
      grab(p, 'r', -0.18, 0.885, 0.37, -1, -0.7, -0.2); grab(p, 'l', 0.18, 0.885, 0.37, 1, -0.7, -0.2); for (const n of ['r', 'l']) { palm(p, n, 80); fist(p, n); } set(p.torso, 6, 0, 0); set(p.head, -5, 0, 0); p.br = sin(t * 2); break;
    case 'talk': {
      const g = sm(sin(t * 0.9) * 1.6 + 0.5), h = sm(sin(t * 0.9 + 2.2) * 1.8 - 0.3); // one hand explains, then the other joins
      ik(p, 'r', -0.21 + sin(t * 3.1) * 0.035, 0.86 + sin(t * 4.3) * 0.045, 0.3 + sin(t * 2.3) * 0.03, -1, -0.7, -0.2); p.ik.r.w = g; ik(p, 'l', 0.22, 0.82 + sin(t * 3.7) * 0.04, 0.27, 1, -0.7, -0.2); p.ik.l.w = h;
      palm(p, 'r', mix(18, -48, g)); palm(p, 'l', mix(18, -48, h)); grip(p, 'r', 12, 24, -10); grip(p, 'l', 12, 24, -10); p.x = sin(t * 0.6) * 0.012;
      set(p.head, 2 + sin(t * 3.6) * 4, sin(t * 1.3) * 5, sin(t * 1.9) * 3); set(p.torso, 1, sin(t * 1.3) * 3, sin(t * 0.6) * -1.5); p.mouth = abs(sin(t * 9)) * (0.55 + 0.35 * sin(t * 2.3 + 1)); p.br = sin(t * 2.2); break;
    }
    case 'wave': { const w = sin(t * 9); ik(p, 'r', -0.36 + w * 0.045, 1.2, 0.1, -1, -0.5, -0.4); set(p.hand_r, 0, 88, w * -20); grip(p, 'r', -7, 2, -16); set(p.head, 0, 6, -6 + w); set(p.torso, 0, 2, 3); p.x = 0.012; p.arm_l[2] = 10; p.br = sin(t * 2); break; }
    case 'point': ik(p, 'r', -0.16, 0.97, 0.36, -0.7, -1, 0); palm(p, 'r', 70); set(p.grip.r, 3, 86, 34); set(p.torso, -1, 7, 0); set(p.head, 0, -8, 0); p.arm_l[2] = 9; p.x = -0.012; p.br = sin(t * 2); break;
    case 'clap': { // the palms meet at the bottom of the swing
      const g = sm(0.5 + 0.5 * sin(t * TAU / 0.42)) * 0.1; for (const [n, k] of [['r', -1], ['l', 1]]) { grab(p, n, k * (0.02 + g), 0.93, 0.31, k, -0.8, -0.1); palm(p, n, 0); grip(p, n, 3, 4, -6); }
      set(p.head, -2, 0, sin(t * TAU / 0.84) * 3); set(p.torso, 0, 0, sin(t * TAU / 0.84) * 1.5); p.y = -abs(sin(t * TAU / 0.84)) * 0.014; p.mouth = 0.15; break;
    }
    case 'think': ik(p, 'r', -0.075, 0.925, 0.195, -0.8, -1, -0.2); palm(p, 'r', -30); p.hand_r[0] = 4; set(p.grip.r, 12, 84, 26); p.arm_l[2] = 11; set(p.head, 3 + sin(t * 0.8) * 2, -8 + sin(t * 0.5) * 5, 7); set(p.torso, 0, -3, -1.5); p.x = 0.014; set(p.look, 0.4, 0.7, 0); p.br = sin(t * 1.9); break;
    case 'sweep': { // the whole body pushes the broom: hips shift, shoulders turn, a pause at the end of each stroke
      const w = sin(t * 4.6 - 0.35 * sin(t * 9.2)), gx = w * 0.07, gz = 0.33 + w * 0.05; p.prop = 'broom'; set(p.propPos, gx - 0.02, 0.84, gz); set(p.propRot, -32 + w * 5, w * 8, 0);
      for (const [n, s] of [['r', 0.12], ['l', -0.13]]) { const a = p.propRot[0] * D; grab(p, n, p.propPos[0], p.propPos[1] + s * cos(a), p.propPos[2] + s * sin(a), n === 'r' ? -1 : 1, -0.7, -0.3); fist(p, n, 0.9); palm(p, n, n === 'r' ? 25 : 10); }
      set(p.torso, 12 + w * 3, w * 9, w * -2); set(p.head, 10, -w * 5, 0); p.x = w * 0.022; p.y = -0.022 - 0.01 * w; p.feet.r.t[2] = -0.05; p.feet.l.t[2] = 0.07; set(p.look, 0, -0.7); p.br = w; break;
    }
    case 'tendang0': p.leg_r[0] = 40; p.shin_r[0] = 64; p.foot_r[0] = 26; p.leg_l[0] = -14; p.shin_l[0] = 22; p.foot_l[0] = -8; p.arm_l[0] = -46; p.arm_l[2] = 26; p.arm_r[0] = 30; p.arm_r[2] = -20; set(p.torso, 9, 14, 0); set(p.head, 8, -8, 0); set(p.look, 0, -0.8); break;
    case 'tendang': p.leg_r[0] = -72; p.shin_r[0] = 8; p.foot_r[0] = 26; p.leg_l[0] = 6; p.shin_l[0] = 4; p.foot_l[0] = -10; p.arm_l[0] = 34; p.arm_l[2] = 24; p.arm_r[0] = -48; p.arm_r[2] = -22; set(p.torso, -9, -16, 0); set(p.head, 6, 8, 0); break;
    case 'sedia': p.y = -0.07 + sin(t * 5) * 0.014; p.feet.r.t[0] = -0.15; p.feet.l.t[0] = 0.15; p.x = sin(t * 2.5) * 0.02; for (const [n, k] of [['r', -1], ['l', 1]]) { ik(p, n, k * 0.41, 0.78, 0.2, k, -0.5, -0.3); palm(p, n, 30); p['hand_' + n][0] = -20; grip(p, n, 6, 8, -16); } set(p.torso, 13, 0, 0); set(p.head, -9, 0, 0); break; // goalkeeper, arms low and wide
    case 'sorak': { const h = abs(sin(t * 7)); p.y = -0.03 + h * 0.03; ik(p, 'r', -0.32, 1.12 + h * 0.1, 0.14, -1, -0.3, -0.5); fist(p, 'r'); palm(p, 'r', 60); p.arm_l[2] = 26; p.fore_l[0] = -60; fist(p, 'l'); set(p.head, -8, 0, 0); set(p.torso, -3, 0, 2); p.mouth = 0.6; break; } // one fist up
    case 'pancing': { const b = sin(t * 2) * 0.012; p.prop = 'joran'; set(p.propPos, 0, 0.74, 0.32); set(p.propRot, 58 + sin(t * 1.1) * 1.5, 0, 0); const a = p.propRot[0] * D; for (const [n, s] of [['r', 0.09], ['l', -0.07]]) { grab(p, n, 0, 0.74 + b + s * cos(a), 0.32 + s * sin(a), n === 'r' ? -1 : 1, -0.6, -0.2); fist(p, n, 0.9); palm(p, n, 20); } p.propPos[1] += b; set(p.torso, -3, 0, 0); set(p.head, 5, 0, 0); p.br = sin(t * 2); break; }
    // selfie arm reaches low towards the camera; the peace sign is ONE hand beside the cheek (two raised hands would look like takbir, red line 1)
    case 'selfie': ik(p, 'r', -0.3, 0.86, 0.46, -1, -0.8, 0); palm(p, 'r', 40); grip(p, 'r', 30, 40, 20); p.arm_l[2] = 12; set(p.head, -4, -6, -7); set(p.torso, 0, 8, 0); p.x = 0.012; p.br = sin(t * 2); break;
    case 'aman': p.arm_r[2] = -10; ik(p, 'l', 0.215, 0.98, 0.26, 1, -0.9, -0.1); set(p.hand_l, 40, -90, 0); set(p.grip.l, -15, 92, 50); set(p.head, -4, -4, 8); set(p.torso, 0, 6, 0); p.x = -0.012; p.br = sin(t * 2); break;
    case 'telefon': { grab(p, 'r', -0.075, 0.9, 0.3, -1, -0.8, -0.2); palm(p, 'r', -28); grip(p, 'r', 44, 46, 26); const tap = max(0, sin(t * 5)) ** 6 * sm(sin(t * 0.8) * 3); ik(p, 'l', 0.05, 0.85 + tap * 0.012, 0.21 + tap * 0.02, 1, -0.7, -0.2); palm(p, 'l', 40); set(p.grip.l, 14, 80, 20); set(p.head, 15, 5, 0); set(p.look, 0, -0.7); p.prop = 'telefon'; set(p.propPos, -0.052, 0.955, 0.315); set(p.propRot, -25, 0, 0); p.br = sin(t * 1.9); break; }
    case 'carry': for (const [n, k] of [['r', -1], ['l', 1]]) { grab(p, n, k * 0.135, 0.775, 0.37, k, -0.6, -0.2); palm(p, n, -78); grip(p, n, 6, 8, -20); } set(p.torso, -4, 0, 0); p.prop = 'box'; set(p.propPos, 0, 0.84, 0.44); set(p.propRot, 0, 0, 0); p.br = sin(t * 2); break;
    case 'read': for (const [n, k] of [['r', -1], ['l', 1]]) { grab(p, n, k * 0.15, 0.815, 0.3, k, -0.8, -0.2); palm(p, n, -40); grip(p, n, 26, 30, 30); } set(p.head, 16 + sin(t * 0.8) * 1.5, sin(t * 0.6) * 4, 0); set(p.look, sin(t * 0.6) * 0.6, -0.7); p.prop = 'book'; set(p.propPos, 0, 0.85, 0.35); set(p.propRot, -32, 0, 0); p.br = sin(t * 1.9); break;
    case 'write': ik(p, 'r', -0.09 + sin(t * 3) * 0.02, 0.82, 0.27 + sin(t * 4.1) * 0.015, -1, -0.7, 0); palm(p, 'r', 50); set(p.grip.r, 48, 70, 34); ik(p, 'l', 0.13, 0.8, 0.25, 1, -0.7, -0.1); palm(p, 'l', 70); grip(p, 'l', 8, 10); set(p.torso, 8, 0, 0); set(p.head, 20, -4 + sin(t * 1.1) * 2, 0); set(p.look, -0.3, -0.7); p.prop = 'paper'; set(p.propPos, 0.08, 0.84, 0.36); set(p.propRot, -8, 0, 0); break;
    default:
      if (extra[anim]) { extra[anim](p, t); break; }
      if (anim.startsWith('wuduk_')) { wuduk(p, anim, ph, t); break; }
      idle(p, t);
  }
}

/** standing: breath, weight moving from leg to leg, and now and then a look around, a scratch or a look at the feet. Each character starts at its own t. */
function idle(p, t) {
  const cyc = 13, c = ((t % cyc) + cyc) % cyc, k = Math.floor(t / cyc) % 3, w = sm((((t % 11) + 11) % 11) / 1.1) - sm(((((t % 11) + 11) % 11) - 5.5) / 1.1), s = 2 * w - 1; // s: -1 right leg, +1 left leg
  const beat = (a, b) => sm((c - a) / 0.55) * (1 - sm((c - b) / 0.55));
  p.br = sin(t * 1.9); p.x = s * 0.021; p.y = -0.006; set(p.hip, 0, s * -2, s * 2.6); set(p.torso, 0.5, s * 1.5 + sin(t * 0.55) * 1.2, s * -3.4); p.feet[s < 0 ? 'l' : 'r'].t[2] = 0.018 * abs(s);
  p.arm_r[0] += sin(t * 1.1) * 2; p.arm_l[0] -= sin(t * 1.1) * 2; p.arm_r[2] -= p.br * 0.8; p.arm_l[2] += p.br * 0.8;
  set(p.head, sin(t * 0.8) * 1.5, sin(t * 0.55) * 4, s * 1.2 + sin(t * 0.7) * 1.2);
  const l = beat(4, 5.6), r = beat(6.2, 7.6); p.head[1] += 24 * l - 22 * r; p.torso[1] += 5 * l - 5 * r; p.look[0] = 0.8 * l - 0.8 * r;
  const g = beat(9.2, 10.8);
  if (g > 0 && k === 1) { ik(p, 'r', -0.18, 1.17 + sin(t * 17) * 0.012, -0.02, -1, 0.1, -0.4); p.ik.r.w = g; palm(p, 'r', mix(18, 20, g)); p.hand_r[0] = -30 * g; grip(p, 'r', 34, 38); p.head[2] += 7 * g; p.head[0] += 4 * g; p.look[1] = 0.5 * g; } // scratch the head, one hand only
  else if (g > 0 && k === 2) { p.head[0] += 17 * g; p.look[1] = -0.8 * g; p.feet.l.pitch = max(0, sin(t * 11)) * -16 * g; } // tap a foot and look at it
}

const S = { up: [0, 0, 0], fore: [0, 0, 0], elbow: [0, 0, 0] };
/** Two-bone IK in the arm parent's space. Angles in radians for a YXZ euler with y = 0. Returns a shared object. */
export function solve(sh, tgt, pole) {
  let dx = tgt[0] - sh[0], dy = tgt[1] - sh[1], dz = tgt[2] - sh[2];
  const len = Math.hypot(dx, dy, dz) || 1e-6, d = Math.min(UPPER + FORE - 0.004, Math.max(abs(UPPER - FORE) + 0.01, len)); dx /= len; dy /= len; dz /= len;
  const ca = Math.min(1, Math.max(-1, (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d))), sa = Math.sqrt(1 - ca * ca);
  const dt = pole[0] * dx + pole[1] * dy + pole[2] * dz; let qx = pole[0] - dx * dt, qy = pole[1] - dy * dt, qz = pole[2] - dz * dt; const ql = Math.hypot(qx, qy, qz);
  if (ql > 1e-4) { qx /= ql; qy /= ql; qz /= ql; } else { qx = 0; qy = -1; qz = 0; }
  const ux = dx * ca + qx * sa, uy = dy * ca + qy * sa, uz = dz * ca + qz * sa;
  set(S.elbow, sh[0] + ux * UPPER, sh[1] + uy * UPPER, sh[2] + uz * UPPER);
  let fx = sh[0] + dx * d - S.elbow[0], fy = sh[1] + dy * d - S.elbow[1], fz = sh[2] + dz * d - S.elbow[2]; const fl = Math.hypot(fx, fy, fz) || 1e-6; fx /= fl; fy /= fl; fz /= fl;
  const phi = Math.asin(Math.max(-1, Math.min(1, ux))), th = Math.atan2(-uz, -uy);
  // inverse of Rx(th) * Rz(phi) applied to the forearm direction
  const y1 = fy * cos(th) + fz * sin(th), z1 = -fy * sin(th) + fz * cos(th), x2 = fx * cos(phi) + y1 * sin(phi), y2 = -fx * sin(phi) + y1 * cos(phi);
  set(S.up, th, 0, phi); set(S.fore, Math.atan2(-z1, -y2), 0, Math.asin(Math.max(-1, Math.min(1, x2))));
  return S;
}
