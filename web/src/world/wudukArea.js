// Tempat Wuduk: an open tiled pavilion. Ten taps over one trough (five at POINTS.wudukPaip, five between them for a full room), each with a
// foot block and a low stool; hooks and a shoe rack at the front, a planted back wall. features/wuduk.js plays the washing here and draws the tap handles.
import * as THREE from 'three';
import { createShell, addSign, prep } from './util.js';

const GREEN = 0x2f8f63, DGREEN = 0x1f6b4a, GOLD = 0xe3b84a, CREAM = 0xf1e6c8, CHROME = 0xc3ccd4, TEAL = 0x5fb3c4, PALE = 0xe6f4f5, AQUA = 0xa9dbe3, WOOD = 0xb98349, DWOOD = 0x8a5a33;
/** where things are. A child stands at [x, STAND] facing -z; `d` = metres in front of the child */
export const LAY = { STAND: -53.1, RACK: -50.55, spout: { d: 0.33, y: 0.925 }, lever: { d: 0.385, y: 1.035 }, block: { d: 0.29, y: 0.28 }, stool: { d: -0.2, y: 0.3 }, trough: { d: 0.4, y: 0.105 }, hook: { d: 0.42, y: 1.08 }, shelf: { d: 0.42, y: 0.375 }, floor: 0.05 };
export const tapsX = (anchors) => { const m = anchors.POINTS.wudukPaip.map(([x]) => x); return [...m, ...m.slice(0, -1).map((x) => x + 1.5), m.at(-1) + 1]; };
/** the lever: turns about y at its stem, points at the child when shut */
export function leverGeo() {
  const g = new THREE.CapsuleGeometry(0.012, 0.075, 3, 8).rotateX(Math.PI / 2).translate(0, 0.018, 0.045), s = new THREE.CylinderGeometry(0.014, 0.018, 0.03, 10), k = new THREE.SphereGeometry(0.018, 10, 8).translate(0, 0.018, 0.09);
  return [g, s, k];
}

export function buildWuduk(W) {
  const B = W.B, x0 = 18.6, x1 = 33.4, z0 = -57.6, z1 = -49.4, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, S0 = LAY.STAND, taps = tapsX(W.anchors);
  W.reserve(cx, cz, w, z1 - z0, 1.5);
  const S = createShell(W, 'wuduk', { x0, x1, z0, z1 }); S.open = true; // only the roof ghosts out while you stand under it: posts, beams and lamps stay
  const R = S.R;

  // ---- floor: slab, border, one-metre tiles
  B.box(0xa9a39a, cx, 0, cz, w + 0.5, 0.025, z1 - z0 + 0.5, 0, 0); B.box(0x3f8f9f, cx, 0, cz, w - 0.2, 0.042, z1 - z0 - 0.1, 0, 0);
  for (let i = 0; i < 14; i++) for (let j = 0; j < 8; j++) B.box((i + j) % 2 ? PALE : AQUA, x0 + 0.9 + i, 0, z0 + 0.6 + j, 0.97, LAY.floor, 0.97, 0, 0.03);

  // ---- posts with base and capital, ring beams, tie beams that carry the lamps
  for (const [x, z] of [[x0 + 0.3, z0 + 0.3], [x1 - 0.3, z0 + 0.3], [x0 + 0.3, z1 - 0.3], [x1 - 0.3, z1 - 0.3], [21.6, z1 - 0.3], [30.4, z1 - 0.3]]) {
    B.box(CREAM, x, 0, z, 0.34, 3.18, 0.34); B.box(DGREEN, x, 0, z, 0.46, 0.3, 0.46); B.box(GOLD, x, 0.3, z, 0.4, 0.05, 0.4); B.box(DGREEN, x, 2.78, z, 0.44, 0.1, 0.44); W.collide(x, 0, z, 0.4, 3.2, 0.4);
  }
  for (const z of [z0 + 0.3, z1 - 0.3]) B.box(DWOOD, cx, 2.95, z, w - 0.94, 0.2, 0.2);
  for (const x of [x0 + 0.3, x1 - 0.3]) B.box(DWOOD, x, 2.95, cz, 0.2, 0.2, z1 - z0 - 0.94);
  for (const x of [21.6, cx, 30.4]) { B.box(DWOOD, x, 2.98, cz, 0.15, 0.16, z1 - z0 - 0.8); for (const z of [z0 + 0.42, z1 - 0.42]) B.box(WOOD, x, 2.86, z + (z < cz ? 0.16 : -0.16), 0.11, 0.12, 0.3); }
  for (const [x, z] of [[21.6, -51.9], [30.4, -51.9], [cx, -51.9]]) {
    B.cyl(0x3b4552, x, 2.72, z, 0.012, 0.012, 0.27, 6); B.cyl(0x3b4552, x, 2.68, z, 0.05, 0.15, 0.06, 10); W.L.cyl(0xffffff, x, 2.5, z, 0.11, 0.09, 0.18, 10); B.cyl(0x3b4552, x, 2.47, z, 0.1, 0.07, 0.03, 10);
    W.lamps.push([x, 2.58, z]); W.pool(x, z, 4.4, 0.066, 0.4);
  }

  // ---- roof (ghosts): ceiling slab, eaves, hip roof in two tiers, finial
  R.box(GREEN, cx, 3.2, cz, w + 1.2, 0.2, z1 - z0 + 1.2); R.box(0xf6f1e4, cx, 3.24, cz, w + 1.32, 0.08, z1 - z0 + 1.32);
  R.pyr(0x2f8a5a, cx, 3.38, cz, w + 1.7, 1.5, z1 - z0 + 1.7, 0); R.box(DGREEN, cx, 4.02, cz, 8.6, 0.34, 4.9); R.pyr(0x2f8a5a, cx, 4.34, cz, 9.6, 1.5, 5.7, 0); R.cyl(GOLD, cx, 5.7, cz, 0.05, 0.12, 0.35, 8); R.ball(GOLD, cx, 6.12, cz, 0.17, 0.17, 0.17, 1);
  addSign(W, 'Tempat Wuduk', cx, 2.66, z1 + 0.5, 0, 4.16, 0.72, { bg: '#2c7fa0', fg: '#ffffff', shell: S });   // hangs from the eaves and fades with the roof

  // ---- tap wall: tiled both sides, capped, with the supply pipe
  const wf = S0 - 0.62, wz = wf - 0.13, len = 14.4, ww = x1 - x0 - 0.36;
  B.box(0xcfe3e6, cx, 0, wz, ww, 1.08, 0.26, 0, 0.02); B.box(DGREEN, cx, 1.08, wz, ww + 0.08, 0.06, 0.34); B.box(GOLD, cx, 1.045, wz, ww + 0.03, 0.035, 0.3, 0, 0);
  for (let i = 0; i < 24; i++) for (let r = 0; r < 3; r++) {
    const x = cx - len / 2 + 0.3 + i * 0.6, y = 0.14 + r * 0.3, c = r === 2 ? ((i % 2) ? TEAL : 0x3f98ab) : (i + r) % 2 ? PALE : 0xf7fbfa;
    B.box(c, x, y, wf + 0.005, 0.58, 0.28, 0.03, 0, 0.03); B.box(c, x, y, wf - 0.265, 0.58, 0.28, 0.03, 0, 0.03);
  }
  W.collide(cx, 0, S0 - 0.61, ww, 1.14, 0.54); // from just behind the foot blocks to the back of the wall
  B.link(CHROME, [cx - ww / 2 + 0.1, 0.98, wf + 0.05], [cx + ww / 2 - 0.1, 0.98, wf + 0.05], 0.02, 0.02, 8); B.link(CHROME, [cx - ww / 2 + 0.1, 0.05, wf + 0.05], [cx - ww / 2 + 0.1, 0.995, wf + 0.05], 0.02, 0.02, 8);

  // ---- trough: curb, bed, grates; the water in it moves only under a running tap (features/wuduk.js)
  const tz = S0 - 0.4; B.box(0x7fb6c2, cx, 0, tz, ww, 0.085, 0.42, 0, 0.02); B.box(0xf0f6f6, cx, 0, S0 - 0.185, ww + 0.02, 0.17, 0.05, 0, 0.02); for (const k of [-1, 1]) B.box(0xf0f6f6, cx + k * (ww / 2 - 0.035), 0, tz, 0.05, 0.155, 0.4, 0, 0.02);
  W.WT.box(0x8fdcf5, cx, 0.086, tz - 0.01, ww - 0.1, 0.018, 0.4, 0, 0);
  for (const x of [cx - 6.75, cx - 0.75, cx + 5.75]) { B.box(0x4b565e, x, 0.08, tz - 0.05, 0.34, 0.034, 0.2, 0, 0); for (let i = 0; i < 5; i++) B.box(0x9aa6ad, x - 0.13 + i * 0.065, 0.1, tz - 0.05, 0.025, 0.022, 0.2, 0, 0); }

  // ---- taps, foot blocks, stools
  taps.forEach((x) => {
    const sp = S0 - LAY.spout.d, z = S0 - LAY.lever.d;
    B.geo(plate(), CHROME, x, 0.98, wf + 0.03, 1, 1, 1); B.link(CHROME, [x, 0.98, wf + 0.02], [x, 0.98, z], 0.018, 0.018, 8); B.ball(CHROME, x, 0.985, z, 0.032, 0.036, 0.032, 2); B.cyl(CHROME, x, 1.0, z, 0.013, 0.02, 0.035, 10);
    B.geo(bend(), CHROME, x, 0.98, z, 1, 1, 1); B.cyl(0x98a3ac, x, LAY.spout.y, sp, 0.0175, 0.0165, 0.018, 10);
    B.box(0xf3f8f8, x, 0.08, S0 - LAY.block.d, 0.32, LAY.block.y - 0.09, 0.225, 0, 0.02); B.box(TEAL, x, LAY.block.y - 0.012, S0 - LAY.block.d, 0.29, 0.012, 0.2, 0, 0.02);
    const st = S0 - LAY.stool.d; B.cyl(0xe9ded0, x, 0.05, st, 0.1, 0.125, 0.2, 14); B.cyl(TEAL, x, 0.24, st, 0.125, 0.115, 0.02, 14); B.cyl(0xf7f1e6, x, 0.258, st, 0.128, 0.128, 0.042, 18);
    W.collide(x, 0, st + 0.115, 0.2, 0.5, 0.03); // only its back edge, so a child can stand right in front of it
  });

  // ---- hooks and shoe rack at the front, either side of the way in
  for (const [a, b] of [[19.35, 24.35], [27.65, 32.65]]) {
    const m = (a + b) / 2, L = b - a, bz = S0 + (LAY.RACK - S0) + 0.55;
    B.box(WOOD, m, 0.72, bz, L - 0.03, 0.5, 0.04); B.box(DWOOD, m, 1.215, bz, L + 0.06, 0.05, 0.08); for (const y of [0.13, 0.35]) B.box(WOOD, m, y, bz - 0.115, L - 0.08, 0.025, 0.23);
    for (const x of [a + 0.03, m, b - 0.03]) B.box(DWOOD, x, 0, bz - 0.09, 0.06, 1.215, 0.17);
    for (let x = a + 0.35; x < b - 0.2; x += 0.3) if (Math.abs(x - m) > 0.1) { B.link(CHROME, [x, LAY.hook.y, bz - 0.01], [x, LAY.hook.y, bz - 0.14], 0.009, 0.009, 6); B.ball(CHROME, x, LAY.hook.y + 0.012, bz - 0.145, 0.017, 0.017, 0.017, 1); }
    W.collide(m, 0, bz - 0.1, L, 1.25, 0.26);
  }
  for (const [x, y, c] of [[19.72, 0.155, 0x2c6bd6], [20.62, 0.155, 0xd98c3a], [22.05, 0.155, 0x8e6fb0], [23.55, 0.155, 0x3b4552], [28.3, 0.155, 0xd6455a], [29.8, 0.155, 0x2f8f63], [31.3, 0.155, 0x24324a]]) for (const k of [-0.055, 0.055]) { // slippers of the people praying
    B.box(c, x + k, y, LAY.RACK + 0.43, 0.075, 0.022, 0.19, 0, 0.03); B.box(0xf4efe4, x + k, y + 0.022, LAY.RACK + 0.46, 0.08, 0.022, 0.05, 0, 0.03);
  }

  // ---- back wall: tiled dado, cream wall, open lattice, planter
  const bz = z0 + 0.3, bw = w - 0.94;
  W.solid(CREAM, cx, 0, bz, bw, 1.95, 0.2); B.box(DGREEN, cx, 1.22, bz, bw - 0.01, 0.07, 0.27); B.box(CREAM, cx, 2.5, bz, bw - 0.01, 0.12, 0.2); B.box(DWOOD, cx, 1.95, bz, bw - 0.01, 0.05, 0.26); W.collide(cx, 1.9, bz, bw, 0.8, 0.2);
  for (let i = 0; i < 20; i++) for (const k of [0, 1]) B.box((i + k) % 2 ? PALE : 0x9fd3dc, cx - bw / 2 + bw / 40 + i * bw / 20, 0.62 + k * 0.3, bz + 0.105, bw / 20 - 0.02, 0.28, 0.03, 0, 0.03);
  for (let i = 0; i <= 46; i++) B.box(0xf6eed6, cx - bw / 2 + 0.05 + i * (bw - 0.1) / 46, 2.0, bz, 0.07, 0.5, 0.12, 0, 0.02);
  B.box(0xb7683f, cx, 0, bz + 0.36, bw - 1.2, 0.42, 0.44); B.box(0xc87a4c, cx, 0.42, bz + 0.36, bw - 1.14, 0.05, 0.5); B.box(0x4a3423, cx, 0.44, bz + 0.36, bw - 1.32, 0.04, 0.34, 0, 0); W.collide(cx, 0, bz + 0.36, bw - 1.2, 0.8, 0.46);
  for (let i = 0; i < 17; i++) { const x = cx - 5.9 + i * 0.74, h = 0.17 + W.rand() * 0.1, c = [0x3f9a4a, 0x57ad4f, 0x2f7d45][i % 3]; B.ball(c, x, 0.5 + h * 0.6, bz + 0.36, 0.25, h, 0.19, 1); if (i % 2) for (const k of [-0.1, 0.02, 0.13]) B.ball([0xf3a6c0, 0xffe08a, 0xffffff][i % 3], x + k, 0.5 + h * 1.45, bz + 0.42 + k * 0.3, 0.035, 0.035, 0.035, 1); }
  for (const x of [x0 + 0.75, x1 - 0.75]) { B.cyl(0xc87a4c, x, 0.04, -55.2, 0.24, 0.16, 0.42, 12); B.cyl(0xb7683f, x, 0.42, -55.2, 0.27, 0.27, 0.06, 12); B.cyl(0x4a3423, x, 0.43, -55.2, 0.22, 0.22, 0.055, 12); for (let i = 0; i < 9; i++) { const a = i * 0.7, l = 0.3 + (i % 3) * 0.07; B.slab([0x3f9a4a, 0x57ad4f][i % 2], [x + Math.cos(a) * 0.04, 0.47, -55.2 + Math.sin(a) * 0.04], [x + Math.cos(a) * l * 0.7, 0.55 + l * 1.4 - (i % 3) * 0.12, -55.2 + Math.sin(a) * l * 0.7], 0.11, 0.015); } W.collide(x, 0, -55.2, 0.5, 0.9, 0.5); }
}
let _p, _b;
const plate = () => (_p ??= prep(new THREE.CylinderGeometry(0.045, 0.05, 0.022, 14).rotateX(Math.PI / 2)));
/** quarter bend from the tap body forward and down to the spout */
const bend = () => (_b ??= prep(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.012, LAY.lever.d - LAY.spout.d), new THREE.Vector3(0, LAY.spout.y - 0.98, LAY.lever.d - LAY.spout.d)), 8, 0.0165, 10)));
