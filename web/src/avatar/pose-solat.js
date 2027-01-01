// Solat movements (see pose.js for the conventions) and the order of a solat. Red line 1 is lifted for the browser edition only
// (decisions.md 2027-01-01): used by features/solat.js in the saf and nowhere else. Source: docs-web/solat-movement-study.md, NOT yet signed by an ustaz.
// The avatar fills p.g ('L' | 'P'), p.k (head scale) and p.sx (half shoulder width) before a pose is called, so the forehead and palms land for every size.
import * as THREE from 'three';
import { registerPose, set, ik, grip, HIPX, HIPY, THIGH, SHIN, solve } from './pose.js';
const { sin, cos, asin, acos, atan2, min, max, abs, PI } = Math, D = PI / 180, clamp = (v, a, b) => max(a, min(b, v));

// ---- the choices the study leaves to the ustaz: one line each
export const TAKBIR_WRIST_Y = 0.875;   // fingertips at shoulder level (ear level would be about 0.99)
export const IKTIDAL_HANDS = 'sisi';   // arms hang at the sides ('sisi'), or 'lipat' to fold them again
export const GAZE_DOWN = [0.001, -0.8]; // eyes on the sujud spot, in qiyam, rukuk and sitting
export const TURUN = ['solat_lutut', 'solat_tangan', 'solat_sujud']; // knees, then hands, then forehead
export const DUDUK_AKHIR_2 = 'i';      // last sitting of a 2-rakaat solat: 'i' iftirasy, 't' tawarruk (3 and 4 rakaat: tawarruk)
export const RAPAT = true;             // girls keep feet and knees together (not verified by a mufti source)
export const QUNUT_LAGI = 2;           // Subuh rakaat 2: seconds added to iktidal; no hand gesture (position not verified)

const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), QH = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const girl = (p) => p.g === 'P', side = (s) => (s === 'r' ? -1 : 1), near = (p) => girl(p) && RAPAT;

/** hips: height of the hip joint and how far forward; body and chest pitch in degrees (they add up) */
function badan(p, y, z, hip, torso, head, yaw = 0) { p.y = y - HIPY; p.z = z; set(p.hip, hip, 0, 0); set(p.torso, torso, 0, 0); set(p.head, head, yaw, 0); p.br = 0.15; p.look[0] = GAZE_DOWN[0]; p.look[1] = GAZE_DOWN[1]; }
/** one leg by its world angles: thigh and shin pitch (negative = forward), outward spread, foot pitch (positive = toes down) */
function kaki(p, n, thigh, shin, foot, spread = 0, spread2 = spread, yaw = 0) {
  const k = side(n); set(p['leg_' + n], thigh - p.hip[0], 0, k * spread); set(p['shin_' + n], shin - thigh, 0, k * (spread2 - spread)); set(p['foot_' + n], foot - shin, yaw, -k * spread2); p.feet[n].on = false;
}
/** wrist target, elbow direction, and how the hand lies: f = way the fingers point, n = way the palm faces */
function tangan(p, s, w, pole, f, n, g = 4, thumb = 0) {
  ik(p, s, w[0], w[1], w[2], ...pole); grip(p, s, g, g, thumb);
  const k = side(s), unq = (d, q) => { q.setFromEuler(E.set(d[0] * D, d[1] * D, d[2] * D, 'YXZ')); return q; };
  Y.set(-f[0], -f[1], -f[2]).normalize(); X.set(n[0], n[1], n[2]).addScaledVector(Y, -(n[0] * Y.x + n[1] * Y.y + n[2] * Y.z)).normalize().multiplyScalar(-k); Z.crossVectors(X, Y);
  QH.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  // the same arm solve as the avatar does, to know how the forearm will sit
  unq(p.hip, Q); const t = new THREE.Vector3(w[0], w[1] - HIPY - p.y, w[2] - p.z).applyQuaternion(Q2.copy(Q).invert()), pl = new THREE.Vector3(...pole).applyQuaternion(Q2);
  unq(p.torso, Q2); Q.multiply(Q2); t.applyQuaternion(Q2.invert()); pl.applyQuaternion(Q2);
  const a = solve([k * p.sx, 0.31, 0], [t.x, t.y, t.z], [pl.x, pl.y, pl.z]);
  Q.multiply(Q2.setFromEuler(E.set(a.up[0], 0, a.up[2], 'YXZ'))).multiply(Q2.setFromEuler(E.set(a.fore[0], 0, a.fore[2], 'YXZ')));
  E.setFromQuaternion(Q.invert().multiply(QH), 'YXZ'); let x = E.x / D, y = E.y / D, z = E.z / D;
  if (abs(y) + abs(z) > 180) { x = 180 - x; y -= Math.sign(y) * 180; z -= Math.sign(z) * 180; } // the other way of writing the same turn, so that blending takes the short road
  set(p['hand_' + s], x, y, z);
}
const both = (fn) => { fn('r', -1); fn('l', 1); };

// ---- standing
const berdiri = (p, head = 12) => { badan(p, HIPY - 0.006, 0, 0, 0, head); const x = near(p) ? 0.05 : HIPX + 0.008; set(p.feet.r.t, -x, HIPY - THIGH - SHIN, 0); set(p.feet.l.t, x, HIPY - THIGH - SHIN, 0); };
const lipat = (p) => { const z = girl(p) ? 0.2 : 0.175, pole = (k) => (girl(p) ? [k * 0.25, -1, -0.35] : [k, -0.7, -0.2]);
  tangan(p, 'l', [0.04, 0.728, z], pole(1), [-1, -0.05, 0.05], [0, 0, -1], 6);
  tangan(p, 'r', [-0.04, 0.755, z + 0.034], pole(-1), [1, -0.12, -0.06], [0, -0.35, -1], 34, 20); };   // right over left, holding the left wrist
const sisi = (p) => both((n, k) => { set(p['arm_' + n], 2, 0, k * (girl(p) ? 5 : 8)); p['fore_' + n][0] = -6; });
registerPose('solat_takbir', (p) => { berdiri(p); both((n, k) => tangan(p, n, girl(p) ? [k * 0.225, TAKBIR_WRIST_Y - 0.01, 0.17] : [k * 0.285, TAKBIR_WRIST_Y, 0.12], girl(p) ? [k * 0.15, -1, 0] : [k, -0.6, -0.3], [0, 1, 0.04], [0, 0, 1], -4, -6)); });
registerPose('solat_qiyam', (p) => { berdiri(p); lipat(p); });
registerPose('solat_iktidal', (p) => { berdiri(p); IKTIDAL_HANDS === 'lipat' ? lipat(p) : sisi(p); });

// ---- rukuk: legs straight, back level, palms on the knees
registerPose('solat_rukuk', (p) => {
  const z = -0.06, a = -6; badan(p, HIPY - 0.005, z, 34, 57, -6); const out = near(p) ? -3.5 : 2;
  both((n, k) => { kaki(p, n, a, a, 0, out);
    const x = k * (HIPX + THIGH * sin(out * D)) * 1.1, kz = z - THIGH * sin(a * D) + (girl(p) ? 0.12 : 0.062);
    tangan(p, n, [x, 0.455, kz + 0.008], girl(p) ? [k * 0.1, 0, -1] : [k, 0.1, -0.35], [-k * 0.1, -1, -0.12], [0, -0.05, -1], girl(p) ? 10 : -9, -6); });
});

// ---- going down, sujud, rising
const LUTUT = 0.056, HUJUNG = 0.155, betis = (lutut) => acos((lutut - HUJUNG) / SHIN) / D, BETIS = betis(LUTUT); // knee height (a skirted knee sits lower), ankle height with the toe ends down
const lantai = (p, n, k, y, z) => tangan(p, n, [k * (girl(p) ? p.sx + 0.005 : p.sx + 0.045), y, z], girl(p) ? [k * 0.12, 0.35, -1] : [k, 0.8, -0.1], [-k * 0.06, -0.04, 1], [0, -1, 0], 0, -6);
const lut = (p) => (girl(p) ? 0.04 : LUTUT);
const berlutut = (p, thigh, hip, torso, head, z) => { const out = near(p) ? -8 : 3; badan(p, lut(p) + THIGH * cos(thigh * D) * cos(out * D), z, hip, torso, head); both((n) => kaki(p, n, thigh, betis(lut(p)), 80, out, near(p) ? -1 : 1)); };
registerPose('solat_lutut', (p) => { berlutut(p, 0, 0, 4, 10, 0.05); sisi(p); });
registerPose('solat_tangan', (p) => { berlutut(p, 0, 34, 42, -18, 0.05); both((n, k) => lantai(p, n, k, 0.028, 0.43)); });
registerPose('solat_sujud', (p) => {
  const thigh = girl(p) ? -28 : -3, z = girl(p) ? -0.06 : 0.05, y = lut(p) + THIGH * cos(thigh * D) * cos((near(p) ? 8 : 3) * D);
  const chest = acos(clamp((0.24 * p.k - y) / 0.38, -1, 1)) / D, hip = girl(p) ? 46 : 50;   // just enough for forehead and nose to rest on the floor
  berlutut(p, thigh, hip, chest - hip, 106.6 - chest, z); p.look[1] = -0.3;
  both((n, k) => lantai(p, n, k, 0.026, z + 0.33));
});

// ---- sitting. i = iftirasy (on the left foot, right foot upright), t = tawarruk (on the floor, left foot out to the right under the right leg)
function duduk(p, jenis, head = 13) {
  const t = jenis === 't', y = t ? 0.112 : 0.14, thigh = -acos((y - LUTUT) / THIGH) / D, z = -0.02, out = near(p) ? -9 : 5;
  badan(p, y, z, 0, 0, head);
  kaki(p, 'r', thigh, BETIS, 80, out, near(p) ? -2 : 3);
  if (t) kaki(p, 'l', thigh, 96, 90, out, -66, -60); else kaki(p, 'l', thigh, 88, 172, out, -14);
}
const paha = (p, n, k, o = {}) => {
  const x = near(p) ? 0.07 : 0.115, y = girl(p) ? 0.228 : 0.188, z = girl(p) ? 0.125 : 0.075;
  tangan(p, n, [k * x, y, z], girl(p) ? [k * 0.15, -0.2, -1] : [k * 0.9, -0.1, -0.6], o.f ?? [0, -0.32, 1], [0, -1, -0.25], o.g ?? 6, o.thumb ?? -4);
};
registerPose('solat_duduk', (p) => { duduk(p, 'i'); both((n, k) => paha(p, n, k)); });
for (const s of ['i', 't']) {
  const tahiyat = (p, curl, head = 14, yaw = 0) => {
    duduk(p, s, head); p.head[1] = yaw; paha(p, 'l', 1); paha(p, 'r', -1, { g: 84, thumb: 30 }); p.tunjuk = curl; // degrees the index finger is curled: the rest stay closed
  };
  registerPose('solat_akhir_' + s, (p) => tahiyat(p, 18));
  registerPose('solat_tunjuk_' + s, (p) => { tahiyat(p, -24, 16); p.look[0] = -0.25; });
  // salam: only the head turns; the chest stays to the kiblat. Negative yaw is the worshipper's right.
  registerPose('solat_salam_kanan_' + s, (p) => { tahiyat(p, -24, 4, -82); p.look[0] = -0.6; p.look[1] = -0.2; });
  registerPose('solat_salam_kiri_' + s, (p) => { tahiyat(p, -24, 4, 82); p.look[0] = 0.6; p.look[1] = -0.2; });
}

// ---- the order. Names of movements are the book's own words, passed in (data/ibadah/kelas.js); '' = the book has no line for it.
/** -> [{ anim, sec, blend, label, r }]. sec includes getting there (blend * 1.3), so every tuma'ninah is a still hold of at least 1 s. */
export function urutan(rakaat, { subuh = false, rukun = [], awal = '', qunut = '' } = {}) {
  const out = [], gerak = (r, anim, sec, blend = 0.35, label = '') => out.push({ r, anim: anim.startsWith('solat_') ? anim : 'solat_' + anim, sec, blend, label });
  const tetap = (r, anim, label, sec = 1.5) => gerak(r, anim, sec, 0.38, label);
  for (let r = 1; r <= rakaat; r++) {
    if (r === 1) { tetap(r, 'iktidal', rukun[1]); tetap(r, 'takbir', rukun[2]); } else if (r === 3) gerak(r, 'takbir', 0.9, 0.4);
    tetap(r, 'qiyam', rukun[3], 1.6);
    gerak(r, 'takbir', 0.45); tetap(r, 'rukuk', rukun[4]); gerak(r, 'takbir', 0.45);
    const q = subuh && r === 2; tetap(r, 'iktidal', q && qunut ? qunut : rukun[5], q ? 1.5 + QUNUT_LAGI : 1.5);
    gerak(r, TURUN[0], 0.5, 0.38); gerak(r, TURUN[1], 0.45);
    tetap(r, TURUN[2], rukun[6]); tetap(r, 'duduk', rukun[7]); tetap(r, TURUN[2], rukun[6]);
    if (r === rakaat) {
      const s = rakaat === 2 ? DUDUK_AKHIR_2 : 't';
      tetap(r, 'akhir_' + s, rukun[8], 1.8); tetap(r, 'tunjuk_' + s, rukun[9], 2); tetap(r, 'tunjuk_' + s, rukun[10], 1.6);
      tetap(r, 'salam_kanan_' + s, rukun[11]); tetap(r, 'salam_kiri_' + s, '');
    } else if (r === 2) {
      tetap(r, 'akhir_i', awal); tetap(r, 'tunjuk_i', awal, 2); gerak(r, TURUN[0], 0.8, 0.45);
    } else { gerak(r, TURUN[1], 0.55, 0.4); gerak(r, TURUN[0], 0.55, 0.4); }
  }
  return out;
}
