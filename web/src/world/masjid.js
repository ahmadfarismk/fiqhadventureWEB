// Masjid Kampung Ilmu (enterable prayer hall: dome, minarets, arcade, mihrab, mimbar, carpet saf lines - no people)
// and Tempat Wuduk (open pavilion with 5 taps at POINTS.wudukPaip).
import * as THREE from 'three';
import { createShell, walls, band, win, winRow, addSign, archShape, archGlassGeo, archFrameGeo, archSlabGeo, prep } from './util.js';
import { lamp, fenceRun, bench } from './props.js';

const GREEN = 0x2f8f63, DGREEN = 0x1f6b4a, GOLD = 0xe3b84a, WHITE = 0xf6f1e4, CREAM = 0xeadfc3;

const ARCH_Y = { n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 };
/** arched window decal on a shell wall (glass both faces + exterior frame). */
export function archWin(W, S, rect, t, side, u, y0, w, h, trim = GOLD) {
  const horiz = side === 'n' || side === 's', out = side === 'n' || side === 'w' ? -1 : 1;
  const wc = side === 'n' ? rect.z0 + t / 2 : side === 's' ? rect.z1 - t / 2 : side === 'w' ? rect.x0 + t / 2 : rect.x1 - t / 2;
  const ry = ARCH_Y[side], g = archGlassGeo(w, h);
  for (const f of [1, -1]) { // exterior then interior face
    const o = out * f * (t / 2 + 0.02), x = horiz ? u : wc + o, z = horiz ? wc + o : u;
    S.G.geo(g, 0xffffff, x, y0, z, 1, 1, 1, f === 1 ? ry : ry + Math.PI, 0, 0, 0);
  }
  const o = out * (t / 2 + 0.06), x = horiz ? u : wc + o, z = horiz ? wc + o : u;
  S.B.geo(archFrameGeo(w, h, 0.18, 0.14), trim, x, y0, z, 1, 1, 1, ry, 0, 0, 0.03);
  // sill
  const so = out * (t / 2 + 0.12), sx = horiz ? u : wc + so, sz = horiz ? wc + so : u;
  S.B.box(trim, sx, y0 - 0.12, sz, horiz ? w + 0.6 : 0.3, 0.12, horiz ? 0.3 : w + 0.6);
}

const spandrelCache = new Map();
function spandrel(wBay, hBay, aw, ah, d) {
  const k = [wBay, hBay, aw, ah, d].join('_'); let g = spandrelCache.get(k); if (g) return g;
  const s = new THREE.Shape(); s.moveTo(-wBay / 2, 0); s.lineTo(wBay / 2, 0); s.lineTo(wBay / 2, hBay); s.lineTo(-wBay / 2, hBay); s.lineTo(-wBay / 2, 0);
  s.holes.push(archShape(aw, ah));
  g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -d / 2); g = prep(g); spandrelCache.set(k, g); return g;
}

export function buildMasjidComplex(W) {
  W.court = [[-18, -93.4, 18, -54.6]]; // paved: no grass
  buildMasjid(W);
  buildWuduk(W);
}

function buildMasjid(W) {
  const B = W.B, P = W.anchors.PLACES.masjid;
  const rect = { x0: -14, x1: 14, z0: -92.5, z1: -65 }, t = 0.5, H = 8.5;
  const S = createShell(W, 'masjid', rect); S.H = H; S.t = t;
  const door = { side: 's', u: 0, w: 3.2, h: 4.0 };
  walls(W, S, rect, t, H, WHITE, [door], { plinth: 0.9, plinthCol: DGREEN });
  // gold band + green cornice
  const cx = 0, cz = (rect.z0 + rect.z1) / 2, Lx = rect.x1 - rect.x0, Lz = rect.z1 - rect.z0;
  band(S.B, rect, H - 0.9, 0.18, 0.15, GOLD); band(S.B, rect, H - 0.5, 0.5, 0.25, GREEN);
  // arched windows: sides 4 each, back 3, front 2 either side of the door
  for (const side of ['w', 'e']) for (let i = 0; i < 4; i++) archWin(W, S, rect, t, side, rect.z0 + 5 + i * 6.2, 2.0, 2.0, 4.6);
  for (let i = 0; i < 3; i++) archWin(W, S, rect, t, 'n', -8 + i * 8, 2.0, 2.0, 4.6);
  for (const u of [-9, -5.5, 5.5, 9]) archWin(W, S, rect, t, 's', u, 1.8, 1.7, 4.0);
  // small rect windows high up for light
  winRow(W, S, rect, t, 's', 4, 6.0, 1.2, 1.0, GOLD, [{ u: 0, w: 4 }]);
  // ---- roof: slab, drum, great dome, corner domes
  const topY = H + 0.35;
  S.R.box(DGREEN, cx, H, cz, Lx + 0.6, 0.35, Lz + 0.6); S.R.box(0xf6f1e4, cx, H - 0.06, cz, Lx - 1, 0.06, Lz - 1);
  for (let i = 0; i < 14; i++) { const x = rect.x0 + 1 + i * 2, cr = i % 2 ? 0 : 0; void cr; S.R.box(WHITE, x, topY, rect.z1 + 0.1, 1.3, 0.5, 0.3); S.R.box(WHITE, x, topY, rect.z0 - 0.1, 1.3, 0.5, 0.3); }
  const dz = -79;
  S.R.cyl(WHITE, 0, topY, dz, 7.2, 7.4, 2.6, 16); S.R.cyl(GOLD, 0, topY + 2.6, dz, 7.5, 7.5, 0.25, 16);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; S.R.box(0x7ad0e8, Math.cos(a) * 7.28, topY + 0.9, dz + Math.sin(a) * 7.28, 1.2, 1.3, 0.12, -a + Math.PI / 2); }
  S.R.dome(GREEN, 0, topY + 2.85, dz, 7.3, 6.2, 7.3);
  S.R.cyl(GOLD, 0, topY + 9, dz, 0.12, 0.2, 1.6, 6); S.R.ball(GOLD, 0, topY + 9.0, dz, 0.5, 0.5, 0.5, 1);
  const cres = prep(new THREE.TorusGeometry(0.6, 0.11, 6, 14, Math.PI * 1.55)); S.R.geo(cres, GOLD, 0, topY + 10.5, dz, 1, 1, 1, 0, 0, Math.PI * 0.72);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = sx * 10.2, z = cz + sz * 9.5; S.R.cyl(WHITE, x, topY, z, 1.9, 2.0, 1.4, 12); S.R.dome(GREEN, x, topY + 1.4, z, 2.0, 2.0, 2.0); S.R.cyl(GOLD, x, topY + 3.3, z, 0.05, 0.08, 0.9, 5); S.R.ball(GOLD, x, topY + 4.2, z, 0.18, 0.18, 0.18, 0);
  }
  // ---- front arcade (serambi), outside the shell so it stays solid
  const bounds = [-14, -9.5, -5, 5, 9.5, 14], az = -63.6;
  for (let i = 0; i < 5; i++) {
    const w = bounds[i + 1] - bounds[i], mid = (bounds[i] + bounds[i + 1]) / 2, big = i === 2;
    const hB = big ? 6.6 : 5.4, aw = w - 0.9, ah = big ? 5.2 : 4.2;
    B.geo(spandrel(w, hB, aw, ah, 0.6), WHITE, mid, 0, az, 1, 1, 1, 0);
    B.box(GOLD, mid, hB, az, w, 0.18, 0.8); B.box(GREEN, mid, hB + 0.18, az, w, 0.3, 0.7);
    B.geo(archFrameGeo(aw, ah, 0.14, 0.7), GOLD, mid, 0, az, 1, 1, 1, 0, 0, 0, 0.02);
  }
  for (const x of bounds) { W.collide(x, 0, az, 0.95, 5.5, 0.7); B.cyl(GOLD, x, 0, az - 0.4, 0.25, 0.28, 0.5, 8); B.cyl(GOLD, x, 4.8, az - 0.4, 0.3, 0.25, 0.3, 8); }
  B.box(DGREEN, 0, 5.35, (az + rect.z1) / 2, 28, 0.3, rect.z1 - az + 0.2); // arcade roof slab (side bays height)
  B.box(0xb9d9c8, 0, 0, (az + rect.z1) / 2, 28, 0.04, rect.z1 - az + 0.3); // portico floor
  // entrance steps-free threshold & mat
  B.box(0x8a1f2d, 0, 0.04, -64.6, 3.0, 0.015, 3.2); B.box(GOLD, 0, 0.055, -64.6, 2.6, 0.01, 2.8);
  // shoe racks in the portico
  for (const sx of [-1, 1]) {
    const x = sx * 8, z = -64.8; W.solid(0x8a5f33, x, 0, z, 3.4, 0.28, 0.6);
    for (let k = 0; k < 3; k++) { W.B.box(0x8a5f33, x, 0.42 + k * 0.38, z, 3.4, 0.05, 0.6); for (let j = 0; j < 4; j++) W.B.box([0xd33b3b, 0x2c6bd6, 0xf2c200, 0x222222][(j + k) % 4], x - 1.3 + j * 0.85, 0.47 + k * 0.38, z, 0.3, 0.12, 0.2); }
    W.collide(x, 0, z, 3.4, 1.2, 0.6);
  }
  addSign(W, 'Masjid Kampung Ilmu', 0, 7.7, az - 0.45, 0, 6.2, 1.1, { bg: '#1f6b4a', fg: '#ffe9a8' });

  // ---- minarets
  for (const sx of [-1, 1]) {
    const x = sx * 17.2, z = -66.2;
    B.cyl(WHITE, x, 0, z, 1.6, 1.9, 12, 4, Math.PI / 4); W.collide(x, 0, z, 3.0, 12, 3.0);
    B.cyl(GREEN, x, 0, z, 1.95, 2.0, 0.9, 4, Math.PI / 4); B.cyl(GOLD, x, 11.9, z, 2.0, 1.75, 0.25, 8);
    for (const y of [4, 8]) B.cyl(GOLD, x, y, z, 1.75, 1.75, 0.15, 4, Math.PI / 4);
    B.cyl(WHITE, x, 12.1, z, 1.25, 1.35, 5.2, 8); B.cyl(GOLD, x, 17.3, z, 1.9, 1.7, 0.3, 8);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; B.box(WHITE, x + Math.cos(a) * 1.8, 17.6, z + Math.sin(a) * 1.8, 0.1, 0.9, 0.1); }
    B.cyl(GOLD, x, 18.5, z, 1.85, 1.85, 0.1, 8);
    B.cyl(WHITE, x, 17.6, z, 0.95, 1.1, 3.4, 8); B.dome(GREEN, x, 21.0, z, 1.3, 1.9, 1.3); B.cyl(GOLD, x, 22.8, z, 0.04, 0.07, 1.8, 5); B.ball(GOLD, x, 24.2, z, 0.14, 0.14, 0.14, 0);
    for (const y of [2.2, 6, 9.5]) { for (const f of [-1, 1]) W.G.box(0xffffff, x, y, z + f * 1.62, 0.5, 1.2, 0.06); }
    W.L.box(0xffffff, x, 17.7, z, 0.5, 0.8, 0.5);
  }
  // ---- plaza + compound wall
  B.box(CREAM, 0, 0, -58.9, 36, 0.04, 8.6, 0, 0.0); B.box(0xd8c89f, 0, 0.04, -59.4, 6, 0.012, 9.6, 0, 0);
  for (let i = -8; i <= 8; i += 2) for (let j = 0; j < 4; j++) B.box((i + j) % 4 === 0 ? 0xd9ccaa : 0xeee2c4, i * 2.1, 0.04, -57.5 - j * 2.1, 2.0, 0.008, 2.0, 0, 0);
  for (const sx of [-1, 1]) {
    fenceRun(W, sx * 18, -93.4, sx * 18, -56, { h: 1.1, col: WHITE, post: GREEN, pickets: false });
    for (let z = -93; z < -56; z += 3) B.cyl(GOLD, sx * 18, 1.1, z, 0.1, 0.1, 0.35, 6);
  }
  fenceRun(W, -18, -93.4, 18, -93.4, { h: 1.1, col: WHITE, post: GREEN });
  for (const sx of [-1, 1]) { W.B.box(0x3f9a46, sx * 16.5, 0, -57.2, 3.6, 0.7, 1.0); W.B.ball(0x3f9a46, sx * 16.5, 0.8, -57.2, 1.0, 0.5, 0.5, 0); W.collide(sx * 16.5, 0, -57.2, 3.6, 0.8, 1.0); }
  for (const x of [-12, -6, 6, 12]) lamp(W, x, -57.4, 0, -1, 3.8);
  bench(W, -9.5, -57.0, 0); bench(W, 9.5, -57.0, 0);

  // ---- interior (global batch so they cast/receive normally)
  const ix0 = rect.x0 + t, ix1 = rect.x1 - t, iz0 = rect.z0 + t, iz1 = rect.z1 - t;
  B.box(0xece4d0, 0, 0, (iz0 + iz1) / 2, ix1 - ix0, 0.035, iz1 - iz0, 0, 0);
  B.box(GREEN, 0, 0.035, -78.2, 24.6, 0.02, 21.4, 0, 0.0); // carpet
  B.box(GOLD, 0, 0.055, -78.2, 24.6, 0.012, 0.18); // border
  for (const sx of [-1, 1]) B.box(GOLD, sx * 12.3, 0.055, -78.2, 0.18, 0.012, 21.4);
  B.box(GOLD, 0, 0.055, -88.9, 24.6, 0.012, 0.18); B.box(GOLD, 0, 0.055, -67.5, 24.6, 0.012, 0.18);
  for (let z = -88; z <= -69; z += 1.05) B.box(0xf5e6a8, 0, 0.057, z, 23.6, 0.01, 0.1, 0, 0.0); // saf lines
  for (let x = -9; x <= 9; x += 6) B.box(0x3da877, x, 0.056, -78.2, 0.7, 0.008, 20, 0, 0);
  for (const [px, pz] of [[-7, -72], [7, -72], [-7, -85], [7, -85]]) {
    B.cyl(WHITE, px, 0, pz, 0.55, 0.6, 7.6, 10); B.cyl(GOLD, px, 0, pz, 0.7, 0.7, 0.35, 10); B.cyl(GOLD, px, 7.2, pz, 0.75, 0.6, 0.5, 10); B.cyl(GREEN, px, 3.4, pz, 0.6, 0.6, 0.2, 10);
    W.collide(px, 0, pz, 1.2, 8, 1.2);
    W.L.box(0xffffff, px + 0.7, 2.7, pz, 0.16, 0.3, 0.16); W.L.box(0xffffff, px - 0.7, 2.7, pz, 0.16, 0.3, 0.16);
  }
  // mihrab (decorative arch on the back wall, no text) + mimbar to its right
  const mz = iz0 + 0.12;
  B.geo(archSlabGeo(3.2, 5.6, 0.12), 0x1f6b4a, 0, 0, mz, 1, 1, 1, 0);
  B.geo(archFrameGeo(3.2, 5.6, 0.32, 0.3), GOLD, 0, 0, mz + 0.05, 1, 1, 1, 0);
  B.geo(archSlabGeo(2.4, 4.4, 0.06), 0x2fa070, 0, 0, mz + 0.1, 1, 1, 1, 0);
  for (const sx of [-1, 1]) { B.box(GOLD, sx * 2.6, 0, mz + 0.05, 0.3, 6.2, 0.3); B.box(0x2f8f63, sx * 4.2, 0.6, mz + 0.03, 1.6, 4.2, 0.1); B.box(GOLD, sx * 4.2, 3.0, mz + 0.1, 1.2, 1.2, 0.04, 0, 0); }
  W.L.box(0xffffff, 0, 5.0, mz + 0.3, 0.3, 0.3, 0.3);
  const mxm = 6.2, mzm = -89.6;
  for (let i = 0; i < 6; i++) B.box(0x7a4a2a, mxm, i * 0.32, mzm + 1.5 - i * 0.5, 1.4, 0.32, 0.5 + 0.0, 0, 0.03);
  B.box(0x7a4a2a, mxm, 0, mzm - 1.4, 1.6, 1.9, 1.2); B.box(GOLD, mxm, 1.9, mzm - 1.4, 1.8, 0.1, 1.3);
  for (const sx of [-0.8, 0.8]) B.cyl(GOLD, mxm + sx, 1.9, mzm - 1.4, 0.06, 0.06, 1.6, 6);
  B.pyr(GOLD, mxm, 3.5, mzm - 1.4, 2.0, 0.9, 1.5); B.box(0x8a1f2d, mxm, 2.0, mzm - 1.4, 1.1, 0.2, 0.7);
  W.collide(mxm, 0, mzm - 0.4, 1.8, 3.5, 3.2);
  // Quran shelf on the east wall
  W.solid(0x7a4a2a, 13.2, 0, -87, 0.9, 2.4, 4.0);
  for (let r = 0; r < 5; r++) for (let k = 0; k < 8; k++) B.box([0x2f8f63, 0x8a1f2d, 0x1f3a8f, 0xe3b84a][(r + k) % 4], 12.74, 0.35 + r * 0.45, -88.6 + k * 0.42, 0.04, 0.35, 0.3);
  // wall clock (round, no numerals) and gold wall sconces
  for (const [x, z] of [[-13.4, -72], [13.4, -72], [-13.4, -84], [13.4, -84]]) W.L.box(0xffffff, x, 3.0, z, 0.2, 0.3, 0.3);
  for (const [x, z, r] of [[0, -75, 9], [0, -85, 8], [-8, -70, 5], [8, -70, 5]]) W.pool(x, z, r, 0.07, 0.8);
  W.reserve(0, -78, 40, 36, 1);
  W.masjid = { rect, S };
}

function buildWuduk(W) {
  const B = W.B, taps = W.anchors.POINTS.wudukPaip;
  const x0 = 18.6, x1 = 33.4, z0 = -57.6, z1 = -49.4, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, TILE1 = 0xcfe8ee, TILE2 = 0x8cc7d6;
  W.reserve(cx, cz, x1 - x0, z1 - z0, 1.5);
  const S = createShell(W, 'wuduk', { x0, x1, z0, z1 }); S.open = true; // roof ghosts out while you stand under it
  for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) B.box((i + j) % 2 ? TILE1 : TILE2, x0 + 1 + i * 2, 0, z0 + 1 + j * 2, 2.0, 0.05, 2.0, 0, 0.0);
  B.box(0xa9a39a, cx, 0, cz, x1 - x0 + 0.5, 0.025, z1 - z0 + 0.5, 0, 0);
  // posts, roof
  const posts = [[x0 + 0.3, z0 + 0.3], [x1 - 0.3, z0 + 0.3], [x0 + 0.3, z1 - 0.3], [x1 - 0.3, z1 - 0.3], [21.5, z1 - 0.3], [30.5, z1 - 0.3], [cx, z0 + 0.3]];
  for (const [x, z] of posts) { B.box(0xf1e6c8, x, 0, z, 0.4, 3.2, 0.4); B.box(GREEN, x, 0, z, 0.5, 0.35, 0.5); W.collide(x, 0, z, 0.4, 3.2, 0.4); }
  S.R.box(GREEN, cx, 3.2, cz, x1 - x0 + 1.2, 0.25, z1 - z0 + 1.2);
  S.R.pyr(0x2f8a5a, cx, 3.45, cz, x1 - x0 + 1.8, 2.4, z1 - z0 + 1.8, 0);
  S.R.ball(GOLD, cx, 5.95, cz, 0.2, 0.2, 0.2, 0);
  // back low wall with taps + trough in front
  const wz = -54.4;
  W.solid(0xe9f3f4, cx, 0, wz, x1 - x0 - 0.6, 1.25, 0.5); B.box(DGREEN, cx, 1.25, wz, x1 - x0 - 0.5, 0.1, 0.62);
  W.solid(0xb6d4dc, cx, 0, wz + 0.62, x1 - x0 - 1.4, 0.7, 0.62); B.box(0x4aa7c8, cx, 0.62, wz + 0.62, x1 - x0 - 1.7, 0.04, 0.46);
  // tall back panel + water tank
  B.box(0xdfeee9, cx, 1.35, wz - 0.1, x1 - x0 - 0.6, 1.6, 0.18); B.cyl(0x3a7bd5, cx, 3.0, z0 + 1.0, 0.9, 0.9, 0.9, 12); W.collide(cx, 0, z0 + 1.0, 1.8, 3.9, 1.8);
  taps.forEach(([x], i) => {
    B.cyl(0xb0b6bd, x, 1.28, wz + 0.1, 0.05, 0.05, 0.35, 6); B.box(0xb0b6bd, x, 1.52, wz + 0.35, 0.1, 0.1, 0.7); B.box(0xb0b6bd, x, 1.44, wz + 0.66, 0.08, 0.1, 0.08); B.box(i % 2 ? 0xd33b3b : 0x2c6bd6, x, 1.62, wz + 0.1, 0.18, 0.06, 0.06);
    B.box(0xf6f1e4, x, 0.8, wz + 0.93, 0.5, 0.02, 0.01); // basin rim marker
  });
  // lamps hanging in the pavilion
  for (const x of [22, 30]) { B.box(0x444444, x, 3.0, -52.5, 0.02, 0.2, 0.02); W.L.box(0xffffff, x, 2.7, -52.5, 0.3, 0.3, 0.3); W.pool(x, -52.5, 5, 0.06, 0.9); }
  // stepping stones + shoe bench + sign
  bench(W, 21, -50.1, 0, 0xc9a66b); bench(W, 31, -50.1, 0, 0xc9a66b);
  addSign(W, 'Tempat Wuduk', cx, 2.7, z1 + 0.63, 0, 4.2, 0.8, { bg: '#2c7fa0', fg: '#ffffff', shell: S });
}
