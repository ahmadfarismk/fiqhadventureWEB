// Procedural poses. pose(anim, t, out) fills `out` in place (no garbage per frame): joint -> [pitch, yaw, roll] in DEGREES.
// Limbs hang along -Y, facing +Z: negative x swings a limb forward, positive x on a shin bends the knee. Character right = -X.
// ik.r / ik.l = wrist target in avatar space, solved by two-bone IK so hands really reach the mouth, nose, forearm...
// RED LINE 1: nothing here is a prayer pose. Hands never fold on the chest, nothing bows or prostrates, and wuduk_doa keeps the
// palms low in front of the chest, away from the ears (not takbir). None may be added.
export const SX = 0.215, SHY = 0.93, HIPX = 0.085, HIPY = 0.62, UPPER = 0.2, FORE = 0.18, THIGH = 0.22, SHIN = 0.34;
export const JOINTS = ['torso', 'head', 'arm_r', 'fore_r', 'hand_r', 'arm_l', 'fore_l', 'hand_l', 'leg_r', 'shin_r', 'foot_r', 'leg_l', 'shin_l', 'foot_l'];
const { sin, cos, max, abs, PI } = Math, TAU = PI * 2, REP = TAU / 1.2, D = PI / 180;
const mix = (a, b, t) => a + (b - a) * t;
const sm = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

export function newPose() {
  const p = { y: 0, z: 0, br: 0, eyes: 0, mouth: 0, prop: '', propPos: [0, 0, 0], propRot: [0, 0, 0], ik: { r: { on: false, t: [0, 0, 0], pole: [0, 0, 0] }, l: { on: false, t: [0, 0, 0], pole: [0, 0, 0] } } };
  for (const j of JOINTS) p[j] = [0, 0, 0];
  return p;
}
const set = (a, x, y, z) => { a[0] = x; a[1] = y; a[2] = z; };
function rest(p) {
  for (const j of JOINTS) set(p[j], 0, 0, 0);
  set(p.arm_r, 3, 0, -6); set(p.arm_l, 3, 0, 6); p.fore_r[0] = p.fore_l[0] = -8;
  p.y = p.z = p.br = p.eyes = p.mouth = 0; p.prop = ''; p.ik.r.on = p.ik.l.on = false;
}
const ik = (p, side, x, y, z, px, py, pz) => { const k = p.ik[side]; k.on = true; set(k.t, x, y, z); set(k.pole, px, py, pz); };

/** walk/run cycle driven by distance travelled, so feet do not slide. run 0..1 blends walk into run. */
export function gait(p, phase, amount, run) {
  rest(p);
  const s = sin(phase), c = cos(phase), m = (a, b) => mix(a, b, run) * amount;
  p.leg_r[0] = -s * m(32, 50); p.leg_l[0] = s * m(32, 50);
  p.shin_r[0] = max(0, c) * m(40, 85); p.shin_l[0] = max(0, -c) * m(40, 85);
  p.foot_r[0] = -max(0, -s) * 12 * amount; p.foot_l[0] = -max(0, s) * 12 * amount;
  p.arm_r[0] = s * m(26, 40); p.arm_l[0] = -s * m(26, 40);
  p.fore_r[0] = -8 - m(6, 62) - max(0, -s) * 12 * amount; p.fore_l[0] = -8 - m(6, 62) - max(0, s) * 12 * amount;
  set(p.torso, m(3, 11), -s * m(5, 8), 0); set(p.head, -m(1, 5), s * m(3, 6), 0);
  p.y = (abs(c) * mix(0.03, 0.055, run) - 0.02) * amount; p.br = 0.3;
}

export function pose(anim, t, p) {
  rest(p);
  const ph = t * REP;
  switch (anim) {
    case 'jump': set(p.leg_r, -42, 0, 0); set(p.shin_r, 58, 0, 0); set(p.leg_l, 14, 0, 0); set(p.shin_l, 26, 0, 0); set(p.arm_r, -36, 0, -42); set(p.arm_l, -36, 0, 42); set(p.torso, 6, 0, 0); break;
    case 'sit':
      p.y = -0.215; p.z = -0.04; set(p.leg_r, -90, 0, -3); set(p.leg_l, -90, 0, 3); p.shin_r[0] = p.shin_l[0] = 88; p.foot_r[0] = p.foot_l[0] = 2;
      ik(p, 'r', -0.15, 0.52, 0.17, -1, -0.4, -0.3); ik(p, 'l', 0.15, 0.52, 0.17, 1, -0.4, -0.3); p.br = sin(t * 1.9); set(p.head, 2 + sin(t * 0.7), sin(t * 0.5) * 3, 0); break;
    case 'ride': // seated, hands on the handlebar
      p.y = -0.12; p.z = -0.04; set(p.leg_r, -68, 0, -4); set(p.leg_l, -68, 0, 4); p.shin_r[0] = p.shin_l[0] = 62;
      ik(p, 'r', -0.2, 0.8, 0.36, -1, -0.5, -0.2); ik(p, 'l', 0.2, 0.8, 0.36, 1, -0.5, -0.2); set(p.torso, 7, 0, 0); set(p.head, -5, 0, 0); break;
    case 'talk':
      ik(p, 'r', -0.2 + sin(t * 3.1) * 0.04, 0.92 + sin(t * 4.3) * 0.05, 0.36 + sin(t * 2.3) * 0.03, -1, -0.6, -0.2); p.arm_l[0] += sin(t * 2) * 3;
      set(p.head, 2 + sin(t * 3.6) * 4, sin(t * 1.3) * 5, sin(t * 1.9) * 2); set(p.torso, 0, sin(t * 1.3) * 3, 0); p.mouth = abs(sin(t * 9)) * (0.55 + 0.35 * sin(t * 2.3 + 1)); p.br = sin(t * 2.2); break;
    case 'wave': ik(p, 'r', -0.33 + sin(t * 9) * 0.07, 1.33, 0.08, -1, -0.2, -0.6); set(p.head, 0, 6, -5); set(p.torso, 0, 0, 2); p.br = sin(t * 2); break;
    case 'point': ik(p, 'r', -0.16, 1, 0.55, -0.6, -1, 0); set(p.torso, -2, -8, 0); set(p.head, 0, -6, 0); p.br = sin(t * 2); break;
    case 'clap': {
      const g = 0.5 + 0.5 * sin(t * TAU / 0.42); ik(p, 'r', -(0.025 + 0.085 * g), 0.98, 0.32, -1, -0.7, -0.1); ik(p, 'l', 0.025 + 0.085 * g, 0.98, 0.32, 1, -0.7, -0.1);
      set(p.head, -2, 0, sin(t * TAU / 0.84) * 2); p.y = -abs(sin(t * TAU / 0.42)) * 0.01; break;
    }
    case 'think': ik(p, 'r', -0.045, 1, 0.19, -0.8, -1, -0.3); set(p.head, 4, -8, 8); p.arm_l[2] = 10; p.br = sin(t * 1.9); break;
    case 'sweep': {
      const w = sin(t * 4.6), gx = w * 0.07, gz = 0.34 + w * 0.05; ik(p, 'r', -0.1 + gx, 0.92, gz, -1, -0.6, -0.3); ik(p, 'l', 0.11 + gx, 0.78, gz - 0.05, 1, -0.6, -0.3);
      set(p.torso, 11 + w * 2, w * 7, 0); set(p.head, 10, -w * 4, 0); p.leg_r[0] = -w * 6; p.leg_l[0] = w * 6; p.prop = 'broom'; set(p.propPos, gx, 0.86, gz + 0.02); set(p.propRot, -34 + w * 4, w * 8, 0); break;
    }
    case 'tendang0': p.leg_r[0] = 42; p.shin_r[0] = 60; p.leg_l[0] = -6; p.arm_l[0] = -40; p.arm_r[0] = 25; set(p.torso, 5, 12, 0); break;
    case 'tendang': p.leg_r[0] = -72; p.shin_r[0] = 8; p.leg_l[0] = 6; p.arm_l[0] = 30; p.arm_r[0] = -45; set(p.torso, -7, -14, 0); break;
    case 'sedia': p.y = -0.06 + sin(t * 5) * 0.012; set(p.leg_r, -22, 0, -10); set(p.leg_l, -22, 0, 10); p.shin_r[0] = p.shin_l[0] = 40; ik(p, 'r', -0.44, 0.82, 0.24, -1, -0.5, -0.3); ik(p, 'l', 0.44, 0.82, 0.24, 1, -0.5, -0.3); set(p.torso, 8, 0, 0); break; // goalkeeper, arms wide
    case 'sorak': { const h = abs(sin(t * 7)); p.y = h * 0.07; ik(p, 'r', -0.3, 1.22 + h * 0.1, 0.16, -1, -0.3, -0.5); p.arm_l[2] = 24; set(p.head, -8, 0, 0); p.mouth = 0.5; break; } // one fist up
    case 'pancing': { const b = sin(t * 2) * 0.012; ik(p, 'r', -0.08, 0.76 + b, 0.34, -1, -0.6, -0.2); ik(p, 'l', 0.08, 0.68 + b, 0.26, 1, -0.6, -0.2); set(p.torso, -3, 0, 0); p.prop = 'joran'; set(p.propPos, 0, 0.74, 0.34); set(p.propRot, 58, 0, 0); p.br = sin(t * 2); break; }
    // selfie arm reaches low towards the camera; the peace sign is ONE hand beside the cheek (two raised hands would look like takbir, red line 1)
    case 'selfie': ik(p, 'r', -0.3, 0.86, 0.46, -1, -0.8, 0); p.arm_l[2] = 12; set(p.head, -4, -6, -7); set(p.torso, 0, 8, 0); p.br = sin(t * 2); break;
    case 'aman': p.arm_r[2] = -10; ik(p, 'l', 0.3, 0.93, 0.27, 1, -0.7, -0.2); set(p.head, -4, -4, 8); set(p.torso, 0, 6, 0); p.br = sin(t * 2); break;
    case 'telefon': ik(p, 'r', -0.06, 0.94, 0.3, -1, -0.8, -0.2); set(p.head, 14, 4, 0); p.prop = 'telefon'; set(p.propPos, -0.05, 1.0, 0.33); set(p.propRot, -25, 0, 0); p.br = sin(t * 1.9); break;
    case 'carry': ik(p, 'r', -0.14, 0.74, 0.36, -1, -0.6, -0.2); ik(p, 'l', 0.14, 0.74, 0.36, 1, -0.6, -0.2); set(p.torso, -4, 0, 0); p.prop = 'box'; set(p.propPos, 0, 0.84, 0.46); set(p.propRot, 0, 0, 0); p.br = sin(t * 2); break;
    case 'read': ik(p, 'r', -0.14, 0.78, 0.3, -1, -0.7, -0.2); ik(p, 'l', 0.14, 0.78, 0.3, 1, -0.7, -0.2); set(p.head, 16 + sin(t * 0.8) * 1.5, 0, 0); p.prop = 'book'; set(p.propPos, 0, 0.84, 0.36); set(p.propRot, -32, 0, 0); p.br = sin(t * 1.9); break;
    case 'write': ik(p, 'r', -0.07 + sin(t * 3) * 0.02, 0.84, 0.36 + sin(t * 4.1) * 0.015, -1, -0.7, 0); ik(p, 'l', 0.14, 0.82, 0.32, 1, -0.7, -0.1); set(p.torso, 8, 0, 0); set(p.head, 20, -4 + sin(t * 1.1) * 2, 0); p.prop = 'paper'; set(p.propPos, 0.08, 0.84, 0.36); set(p.propRot, -8, 0, 0); break;
    default:
      if (anim.startsWith('wuduk_')) { wuduk(p, anim, ph, t); break; }
      p.br = sin(t * 1.9); p.arm_r[0] += sin(t * 1.1) * 2; p.arm_l[0] -= sin(t * 1.1) * 2;
      set(p.head, sin(t * 0.8) * 1.5, sin(t * 0.55) * 4, sin(t * 0.7) * 1.5); set(p.torso, 0, sin(t * 0.55) * 1.5, 0);
  }
}

// ---- wuduk: one 1.2 s repetition each
function wuduk(p, anim, ph, t) {
  p.br = sin(t * 1.9);
  switch (anim) {
    case 'wuduk_niat': // standing, hands relaxed low in front (NOT clasped, NOT on the chest), a small calm nod
      ik(p, 'r', -0.2, 0.64, 0.21, -1, -0.8, -0.3); ik(p, 'l', 0.2, 0.64, 0.21, 1, -0.8, -0.3); p.head[0] = 6 + 6 * (0.5 - 0.5 * cos(ph)); p.eyes = 0.15; break;
    case 'wuduk_tangan_pergelangan': { const r = sin(ph * 2) * 0.045; ik(p, 'r', -0.05, 0.76, 0.33 + r, -1, -0.7, -0.2); ik(p, 'l', 0.05, 0.76, 0.33 - r, 1, -0.7, -0.2); p.torso[0] = 5; p.head[0] = 10; break; }
    case 'wuduk_kumur': { const l = sm(sin(ph) * 1.6 + 0.2); ik(p, 'r', -0.05, mix(0.78, 1, l), mix(0.26, 0.21, l), -1, -0.7, -0.4); set(p.head, mix(8, -12, l), sin(ph * 5) * 3 * l, sin(ph * 6) * 3 * l); p.mouth = 0.25 * l; p.eyes = 0.1 * l; break; }
    case 'wuduk_hidung': { const r = sm(sin(ph) * 1.8), l = sm(-sin(ph) * 1.8); ik(p, 'r', -0.04, mix(0.78, 1.06, r), mix(0.26, 0.2, r), -1, -0.7, -0.4); ik(p, 'l', 0.04, mix(0.78, 1.06, l), mix(0.26, 0.2, l), 1, -0.7, -0.4); p.head[0] = -4 * r + 7 * l; p.eyes = 0.2 * max(r, l); break; }
    case 'wuduk_muka': { const u = sin(ph * 2) * 0.05; ik(p, 'r', -0.1, 1.03 + u, 0.2, -1, -0.2, -0.3); ik(p, 'l', 0.1, 1.03 + u, 0.2, 1, -0.2, -0.3); set(p.head, -3, sin(ph * 2) * 3, 0); p.eyes = 0.85; break; }
    case 'wuduk_tangan_kanan': forearm(p, ph, 1); break;
    case 'wuduk_tangan_kiri': forearm(p, ph, -1); break;
    case 'wuduk_kepala': { const m = 0.5 - 0.5 * cos(ph); ik(p, 'r', -0.05, mix(1.3, 1.37, m), mix(0.13, -0.04, m), -1, -0.4, -0.1); p.head[0] = -2; break; }
    case 'wuduk_telinga': { // one ear at a time, never both hands at the ears together, so it cannot be mistaken for takbir
      const r = sm(sin(ph) * 2), l = sm(-sin(ph) * 2), q = sin(ph * 6) * 0.012;
      ik(p, 'r', mix(-0.1, -0.225, r), mix(0.8, 1.08 + q, r), mix(0.28, -0.03, r), -0.5, -1, -0.5); ik(p, 'l', mix(0.1, 0.225, l), mix(0.8, 1.08 + q, l), mix(0.28, -0.03, l), 0.5, -1, -0.5);
      set(p.head, 0, 6 * (r - l), 5 * (r - l)); break;
    }
    case 'wuduk_kaki_kanan': foot(p, ph, 1); break;
    case 'wuduk_kaki_kiri': foot(p, ph, -1); break;
    case 'wuduk_doa': { // palms open, low in front of the chest, a hand-width apart. NOT takbir, NOT folded.
      const b = sin(ph) * 0.006; ik(p, 'r', -0.15, 0.82 + b, 0.29, -1, -0.8, -0.2); ik(p, 'l', 0.15, 0.82 + b, 0.29, 1, -0.8, -0.2); p.hand_r[0] = p.hand_l[0] = -35; p.head[0] = -7; p.eyes = 0.2; break;
    }
  }
}
function forearm(p, ph, k) {
  const main = k > 0 ? 'r' : 'l', off = k > 0 ? 'l' : 'r', wr = [-0.13 * k, 0.78, 0.46], pole = [-k, -0.7, -0.1];
  ik(p, main, ...wr, ...pole);
  const e = solve([-SX * k, SHY, 0], wr, pole).elbow, g = 0.5 - 0.5 * cos(ph);
  ik(p, off, mix(wr[0], e[0], g) + 0.07 * k, mix(wr[1], e[1], g) + 0.075, mix(wr[2], e[2], g), k, -0.5, -0.2 * k);
  set(p.torso, 4, -6 * k, 0); p.head[0] = 12;
}
function foot(p, ph, k) {
  const main = k > 0 ? 'r' : 'l', off = k > 0 ? 'l' : 'r', hx = -HIPX * k, drop = -0.17, th = -85, sn = 30;
  const knee = [hx, HIPY + drop - THIGH * cos(th * D), -THIGH * sin(th * D)], ank = [hx, knee[1] - SHIN * cos((th + sn) * D), knee[2] - SHIN * sin((th + sn) * D)];
  p.y = drop; p['leg_' + main][0] = th; p['shin_' + main][0] = sn; p['foot_' + main][0] = -20; p['leg_' + off][0] = -55; p['shin_' + off][0] = 95; p['foot_' + off][0] = -40;
  p.torso[0] = 38; p.head[0] = -14;
  const g = mix(0.3, 0.8, 0.5 - 0.5 * cos(ph));
  ik(p, off, hx + 0.02 * k, mix(knee[1], ank[1], g) + 0.045, mix(knee[2], ank[2], g) - 0.035, 0.8 * k, -0.2, 0.2);
  ik(p, main, knee[0], knee[1] + 0.07, knee[2] - 0.02, -k, -0.2, -0.1);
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
