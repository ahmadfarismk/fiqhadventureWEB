// Masjid Kampung Ilmu (enterable prayer hall: dome, minarets, arcade, mihrab, mimbar, carpet saf lines - no people)
// and Tempat Wuduk (open pavilion with 5 taps at POINTS.wudukPaip).
import * as THREE from 'three';
import { createShell, walls, band, winRow, wallBox, addSign, archShape, archGlassGeo, archFrameGeo, archSlabGeo, prep } from './util.js';
import { lamp, fenceRun, bench } from './props.js';
import { ceiling, column, doorLeaves, onion, pot } from './detail.js';
import { buildWuduk } from './wudukArea.js';

const GREEN = 0x2f8f63, LGREEN = 0x3aa574, DGREEN = 0x1f6b4a, GOLD = 0xe3b84a, WHITE = 0xf6f1e4, CREAM = 0xeadfc3, WOODD = 0x7a4a2a;

const ARCH_Y = { n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 };
/** a point on a wall: u along it, o = metres out from the outer face (minus = inwards) */
const onWall = (rect, side, u, o) => (side === 'n' ? [u, rect.z0 - o] : side === 's' ? [u, rect.z1 + o] : side === 'e' ? [rect.x1 + o, u] : [rect.x0 - o, u]);
/** arched window on a shell wall: glass, frame and sill on both faces, bars outside. */
export function archWin(W, S, rect, t, side, u, y0, w, h, trim = GOLD, { inner = true } = {}) {
  const ry = ARCH_Y[side], B = S.B;
  for (const f of inner ? [1, -1] : [1]) {
    const o = (d) => (f > 0 ? d : -t - d), r = f > 0 ? ry : ry + Math.PI, at = (d) => onWall(rect, side, u, o(d));
    let [x, z] = at(0.025); S.G.geo(archGlassGeo(w, h), 0xffffff, x, y0, z, 1, 1, 1, r, 0, 0, 0);
    [x, z] = at(0.06); B.geo(archFrameGeo(w - 0.04, h - 0.02, 0.17, 0.14), trim, x, y0 + 0.01, z, 1, 1, 1, r, 0, 0, 0.03);
    wallBox(B, rect, side, trim, u, y0 - 0.19, o(0.1), w + 0.56, 0.16, 0.26);
    wallBox(B, rect, side, trim, u, y0, o(0.045), 0.06, h, 0.05, 0); wallBox(B, rect, side, trim, u, y0 + h - w / 2 - 0.03, o(0.05), w, 0.07, 0.05, 0);
  }
}

const gem = prep(new THREE.CircleGeometry(1, 4));
/** band of diamond tiles round the walls (plain geometry, no lettering). inner = wall thickness for a band inside the room; gaps = [{side, u, w}] stay free */
export function tileBand(B, rect, y, h, o, base, [ca, cb], step, gaps = [], inner = 0) {
  for (const s of ['n', 's', 'e', 'w']) {
    const X = s === 'n' || s === 's', e = inner ? inner : 0, k = inner && !X ? 0.02 : 0, a = (X ? rect.x0 : rect.z0) + e + k, b = (X ? rect.x1 : rect.z1) - e - k, at = (d) => (inner ? -inner - d : d); let c = a;
    for (const g of [...gaps.filter((q) => q.side === s).sort((p, q) => p.u - q.u), { u: b + 5, w: 10 }]) {
      const f = Math.min(b, g.u - g.w / 2), l = f - c; if (l > step * 0.6) {
        wallBox(B, rect, s, base, (c + f) / 2, y, at(o / 2 - 0.02), l, h, o + 0.04, 0);
        for (let i = 0, n = Math.max(1, Math.round(l / step)); i < n; i++) { const u = c + l * (i + 0.5) / n, r = ARCH_Y[s] + (inner ? Math.PI : 0), w = Math.min(step * 0.48, l / n * 0.48); let [x, z] = onWall(rect, s, u, at(o + 0.012)); B.geo(gem, i % 2 ? ca : cb, x, y + h / 2, z, w, h * 0.42, 1, r, 0, 0, 0); [x, z] = onWall(rect, s, u, at(o + 0.022)); B.geo(gem, base, x, y + h / 2, z, w * 0.45, h * 0.19, 1, r, 0, 0, 0); }
      }
      c = g.u + g.w / 2;
    }
  }
}

const spandrelCache = new Map();
function spandrel(wBay, hBay, aw, ah, d) {
  const k = [wBay, hBay, aw, ah, d].join('_'); let g = spandrelCache.get(k); if (g) return g;
  const s = new THREE.Shape(), r = aw / 2; s.moveTo(-wBay / 2, 0); s.lineTo(-r, 0); s.lineTo(-r, ah - r); s.absarc(0, ah - r, r, Math.PI, 0, true); s.lineTo(r, 0); s.lineTo(wBay / 2, 0); s.lineTo(wBay / 2, hBay); s.lineTo(-wBay / 2, hBay); s.lineTo(-wBay / 2, 0);
  g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, -d / 2); g = prep(g); spandrelCache.set(k, g); return g;
}

export function buildMasjidComplex(W) {
  W.court = [[-18, -93.4, 18, -54.6]]; // paved: no grass
  buildMasjid(W);
  buildWuduk(W);
}

function buildMasjid(W) {
  const B = W.B;
  const rect = { x0: -14, x1: 14, z0: -92.5, z1: -65 }, t = 0.5, H = 8.5;
  const S = createShell(W, 'masjid', rect); S.H = H; S.t = t;
  const door = { side: 's', u: 0, w: 3.2, h: 4.0 };
  walls(W, S, rect, t, H, WHITE, [door], { plinth: 0.9, plinthCol: DGREEN, corner: 0xe9dcb8, frame: WOODD });
  doorLeaves(S, rect, door, 0x8a5530, { glass: 0xbfe0d2 });
  const cz = (rect.z0 + rect.z1) / 2, Lx = rect.x1 - rect.x0, Lz = rect.z1 - rect.z0;
  tileBand(S.B, rect, 1.02, 0.5, 0.05, WHITE, [GREEN, GOLD], 0.72, [{ side: 's', u: 0, w: 7.4 }]);
  band(S.B, rect, H - 1.0, 0.18, 0.12, GOLD); tileBand(S.B, rect, H - 0.78, 0.4, 0.06, CREAM, [LGREEN, GREEN], 0.8); band(S.B, rect, H - 0.34, 0.34, 0.25, GREEN);
  for (const side of ['w', 'e']) for (let i = 0; i < 4; i++) archWin(W, S, rect, t, side, rect.z0 + 5 + i * 6.2, 2.0, 2.0, 4.6);
  for (let i = 0; i < 3; i++) if (i !== 1) archWin(W, S, rect, t, 'n', -8 + i * 8, 2.0, 2.0, 4.6);
  for (const u of [-9, -5.5, 5.5, 9]) archWin(W, S, rect, t, 's', u, 1.8, 1.7, 3.2);
  winRow(W, S, rect, t, 's', 4, 6.0, 1.2, 1.0, GOLD, [{ u: 0, w: 9 }]);
  // ---- roof: slab, parapet with battlements, drum, great dome, corner domes
  const topY = H + 0.35, R = S.R;
  R.box(DGREEN, 0, H, cz, Lx + 0.7, 0.35, Lz + 0.7); R.box(0xfaf5e8, 0, H - 0.06, cz, Lx - 1, 0.06, Lz - 1, 0, 0); ceiling(S, rect, t, H - 0.01, 0xe9dcb8, 4);
  for (const s of [-1, 1]) { R.box(WHITE, 0, topY, cz + s * (Lz / 2 + 0.12), Lx + 0.5, 0.3, 0.3); R.box(WHITE, s * (Lx / 2 + 0.12), topY, cz, 0.3, 0.3, Lz - 0.1); for (let i = 0; i < 14; i++) { R.prism(WHITE, -13 + i * 2, topY + 0.3, cz + s * (Lz / 2 + 0.12), 0.28, 0.62, 1.1, Math.PI / 2); R.prism(WHITE, s * (Lx / 2 + 0.12), topY + 0.3, cz - 13 + i * 2, 0.28, 0.62, 1.1, 0); } }
  const dz = -79;
  R.cyl(WHITE, 0, topY, dz, 7.1, 7.3, 2.6, 24); R.cyl(GREEN, 0, topY, dz, 7.42, 7.5, 0.4, 24); R.cyl(GOLD, 0, topY + 2.45, dz, 7.45, 7.25, 0.3, 24);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.131, c = Math.cos(a), s = Math.sin(a), ry = Math.PI / 2 - a, p = 7.2; R.geo(archSlabGeo(1.1, 1.5, 0.3), 0x8fd0e4, c * p, topY + 0.65, dz + s * p, 1, 1, 1, ry, 0, 0, 0); R.geo(archFrameGeo(1.06, 1.48, 0.15, 0.42), GOLD, c * p, topY + 0.66, dz + s * p, 1, 1, 1, ry, 0, 0, 0); }
  onion(R, 0, topY + 2.75, dz, 7.1, 7.2, GREEN, LGREEN, GOLD, 32);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = sx * 10.6, z = cz + sz * 10.2; R.cyl(WHITE, x, topY, z, 1.75, 1.85, 1.3, 12); R.cyl(GREEN, x, topY, z, 1.98, 2.0, 0.25, 12); onion(R, x, topY + 1.36, z, 1.75, 2.3, GREEN, LGREEN, GOLD, 16); }

  // ---- front arcade (serambi), outside the shell so it stays solid
  const bounds = [-14, -9.5, -5, 5, 9.5, 14], az = -63.6, mzP = (az + rect.z1) / 2;
  for (let i = 0; i < 5; i++) {
    const w = bounds[i + 1] - bounds[i], mid = (bounds[i] + bounds[i + 1]) / 2, big = i === 2, hB = big ? 6.6 : 5.4, aw = w - 0.9, ah = big ? 5.2 : 4.2;
    B.geo(spandrel(w, hB, aw, ah, 0.6), WHITE, mid, 0, az, 1, 1, 1, 0, 0, 0, 0); B.geo(archFrameGeo(aw - 0.05, ah - 0.025, 0.2, 0.72), GOLD, mid, 0, az, 1, 1, 1, 0, 0, 0, 0.02);
    B.box(GOLD, mid, hB, az, w + (big ? 0.2 : 0), 0.16, 0.82); B.box(GREEN, mid, hB + 0.16, az, w + (big ? 0.12 : 0), 0.3, 0.72);
    if (!big) for (const s of [-1, 1]) { B.geo(gem, GREEN, mid + s * (w / 2 - 0.75), hB - 0.7, az + 0.315, 0.34, 0.42, 1, 0, 0, 0, 0); B.geo(gem, GOLD, mid + s * (w / 2 - 0.75), hB - 0.7, az + 0.328, 0.15, 0.19, 1, 0, 0, 0, 0); }
  }
  // name board on a raised gable over the middle bay
  B.box(WHITE, 0, 7.06, az, 7.6, 1.5, 0.5); B.box(GOLD, 0, 8.56, az, 7.9, 0.14, 0.7); B.prism(GREEN, 0, 8.7, az, 7.7, 0.55, 0.6); for (const s of [-1, 1]) { B.box(WHITE, s * 4.3, 7.06, az, 1.0, 1.8, 0.8); B.box(GOLD, s * 4.3, 8.86, az, 1.16, 0.12, 0.96); onion(B, s * 4.3, 8.98, az, 0.46, 0.75, GREEN, LGREEN, GOLD, 12); }
  addSign(W, 'Masjid Kampung Ilmu', 0, 7.82, az + 0.39, 0, 6.2, 1.1, { bg: '#1f6b4a', fg: '#ffe9a8', hold: '' });
  for (const x of bounds) { W.collide(x, 0, az, 0.95, 5.5, 0.7); for (const f of [-1, 1]) { B.box(DGREEN, x, 0, az + f * 0.33, 0.8, 0.7, 0.14); B.box(GOLD, x, 0.7, az + f * 0.33, 0.86, 0.07, 0.16); } }
  B.box(DGREEN, 0, 5.36, mzP, 27.9, 0.24, 1.36); B.box(0xb9d9c8, 0, 0, mzP, 27.96, 0.05, 1.5, 0, 0); B.box(0xfaf5e8, 0, 5.3, mzP, 27.8, 0.06, 0.78, 0, 0); // arcade ceiling and floor
  B.box(0xb9b0a0, 0, 0, rect.z1 - 0.25, 3.1, 0.055, 0.55, 0, 0); B.box(0x8a1f2d, 0, 0.05, -64.25, 2.9, 0.018, 1.0, 0, 0); B.box(GOLD, 0, 0.068, -64.25, 2.6, 0.006, 0.74, 0, 0); B.box(0x8a1f2d, 0, 0.074, -64.25, 2.44, 0.006, 0.6, 0, 0); // threshold and mat
  for (const sx of [-1, 1]) { // shoe racks against the wall
    const x = sx * 11.4, z = -64.72; for (let k = 0; k < 4; k++) { B.box(0x9a6a3f, x, 0.12 + k * 0.34, z, 3.3, 0.05, 0.42); if (k < 3) for (let j = 0; j < 6; j++) if ((j * 5 + k * 3) % 7 > 1) for (const q of [-1, 1]) B.rbox([0xd33b3b, 0x2c6bd6, 0xf2c200, 0x3a3f4a, 0xf4efe2][(j + k * 2) % 5], x - 1.35 + j * 0.54 + q * 0.075, 0.17 + k * 0.34, z + 0.02, 0.11, 0.09, 0.27, 0.025); } for (const q of [-1, 1]) B.box(0x6b4a2f, x + q * 1.68, 0, z, 0.07, 1.24, 0.44);
    W.collide(x, 0, z, 3.4, 1.2, 0.5);
  }

  // ---- minarets
  for (const sx of [-1, 1]) {
    const x = sx * 17.2, z = -66.2, half = (y) => (1.9 - 0.3 * y / 12) * Math.SQRT1_2;
    B.cyl(WHITE, x, 0, z, 1.6, 1.9, 12, 4, Math.PI / 4); W.collide(x, 0, z, 3.0, 12, 3.0);
    B.cyl(DGREEN, x, 0, z, 2.02, 2.08, 0.9, 4, Math.PI / 4); B.cyl(GOLD, x, 0.9, z, 2.06, 2.06, 0.1, 4, Math.PI / 4); B.cyl(GOLD, x, 11.9, z, 2.05, 1.7, 0.3, 8, Math.PI / 8);
    for (const y of [4.2, 8.1]) { B.cyl(GREEN, x, y, z, 1.9, 1.9, 0.34, 4, Math.PI / 4); for (const d of [-0.08, 0.34]) B.cyl(GOLD, x, y + d, z, 1.96, 1.96, 0.08, 4, Math.PI / 4); }
    for (const y of [1.7, 5.4, 9.3]) for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, d = half(y + 0.8), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; W.G.geo(archGlassGeo(0.6, 1.5), 0xffffff, px + Math.sin(a) * 0.05, y, pz + Math.cos(a) * 0.05, 1, 1, 1, a, 0, 0, 0); B.geo(archFrameGeo(0.56, 1.48, 0.12, 0.26), GOLD, px, y + 0.01, pz, 1, 1, 1, a, 0, 0, 0.02); }
    B.cyl(WHITE, x, 12.2, z, 1.2, 1.32, 5.1, 8, Math.PI / 8); B.cyl(GREEN, x, 14.4, z, 1.36, 1.36, 0.3, 8, Math.PI / 8); B.cyl(GOLD, x, 17.2, z, 1.95, 1.3, 0.4, 8, Math.PI / 8);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; B.box(WHITE, x + Math.cos(a) * 1.72, 17.6, z + Math.sin(a) * 1.72, 0.09, 0.75, 0.09, -a); } B.cyl(GOLD, x, 18.35, z, 1.9, 1.9, 0.09, 8, Math.PI / 8);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; B.cyl(WHITE, x + Math.cos(a) * 1.0, 18.44, z + Math.sin(a) * 1.0, 0.1, 0.12, 2.4, 6); } B.cyl(0xb9d9c8, x, 18.44, z, 1.6, 1.6, 0.05, 8, Math.PI / 8); B.cyl(GREEN, x, 20.84, z, 1.42, 1.25, 0.24, 8, Math.PI / 8);
    onion(B, x, 21.1, z, 1.22, 2.0, GREEN, LGREEN, GOLD, 16); W.L.cyl(0xffffff, x, 18.49, z, 0.35, 0.3, 0.8, 8);
  }
  // ---- plaza: tiles with a green centre path, compound wall, hedges
  B.box(0xd8ccae, 0, 0, -58.95, 36, 0.04, 8.7, 0, 0);
  for (let i = -8; i <= 8; i++) for (let j = 0; j < 4; j++) { if (Math.abs(i) < 2) continue; B.box((i + j) % 2 ? 0xe6d9b8 : 0xf1e6ca, i * 2.08, 0.04, -55.75 - j * 2.13, 1.98, 0.012, 2.03, 0, 0); }
  B.box(0xb9d9c8, 0, 0.04, -58.95, 5.9, 0.014, 8.6, 0, 0); for (const s of [-1, 1]) B.box(GOLD, s * 2.72, 0.054, -58.95, 0.12, 0.008, 8.5, 0, 0); for (let j = 0; j < 4; j++) { B.box(GREEN, 0, 0.054, -55.8 - j * 2.1, 1.05, 0.008, 1.05, Math.PI / 4, 0); B.box(CREAM, 0, 0.062, -55.8 - j * 2.1, 0.55, 0.008, 0.55, Math.PI / 4, 0); }
  const wall = { h: 1.1, col: WHITE, post: GREEN, pickets: true, knob: GOLD };
  for (const sx of [-1, 1]) { fenceRun(W, sx * 18, -93.4, sx * 18, -68, wall); fenceRun(W, sx * 18, -64.4, sx * 18, -54.6, wall); } fenceRun(W, -18, -93.4, 18, -93.4, wall);
  for (const sx of [-1, 1]) { B.box(0x8a6a4a, sx * 15.4, 0, -57.2, 3.7, 0.22, 1.1); B.rbox(0x3f9a46, sx * 15.4, 0.2, -57.2, 3.5, 0.6, 0.9, 0.12); for (let k = 0; k < 9; k++) B.ball(k % 3 ? 0xfff3e0 : 0xff8fb8, sx * 15.4 - 1.5 + k * 0.38, 0.8, -57.2 + (k % 2 ? 0.2 : -0.18), 0.09, 0.07, 0.09, 0, 0); W.collide(sx * 15.4, 0, -57.2, 3.7, 0.8, 1.1); }
  for (const x of [-12, -6, 6, 12]) lamp(W, x, -57.4, 0, -1, 3.8);
  bench(W, -9.5, -57.0, 0); bench(W, 9.5, -57.0, 0); for (const s of [-1, 1]) { pot(W, s * 4.0, -62.4, 0x3f9a46, 1.3, 1); pot(W, s * 12.6, -62.5, 0xff8fb8, 1.1); }

  // ---- interior
  const ix0 = rect.x0 + t, ix1 = rect.x1 - t, iz0 = rect.z0 + t, iz1 = rect.z1 - t;
  B.box(0xece4d0, 0, 0, (iz0 + iz1) / 2, ix1 - ix0, 0.035, iz1 - iz0, 0, 0);
  B.box(GREEN, 0, 0.035, -78.2, 24.6, 0.02, 21.4, 0, 0); // carpet with a double border
  for (const [m, c, y] of [[0.12, GOLD, 0.055], [0.5, 0x246f4e, 0.055]]) { const w = m < 0.3 ? 0.18 : 0.34; for (const s of [-1, 1]) { B.box(c, 0, y, -78.2 + s * (10.7 - m - w / 2), 24.6 - 2 * m, 0.01, w, 0, 0); B.box(c, s * (12.3 - m - w / 2), y, -78.2, w, 0.01, 21.4 - 2 * m - 2 * w, 0, 0); } }
  for (let i = 0, z = -87.4; z <= -69; z += 1.05, i++) { B.box(0xf5e6a8, 0, 0.055, z, 22.8, 0.01, 0.09, 0, 0); if (i % 2) for (let x = -10.5; x <= 10.5; x += 3) B.geo(gem, LGREEN, x, 0.062, z + 0.525, 0.3, 0.3, 1, 0, -Math.PI / 2, 0, 0); } // saf lines
  for (const [px, pz] of [[-7, -70.1], [7, -70.1], [-7, -86.7], [7, -86.7]]) {
    column(W, B, px, pz, H - 0.05, 0.5, WHITE, GOLD); B.cyl(GREEN, px, 3.4, pz, 0.53, 0.53, 0.3, 10); for (const y of [3.32, 3.7]) B.cyl(GOLD, px, y, pz, 0.55, 0.55, 0.07, 10);
    for (const s of [-1, 1]) { B.link(GOLD, [px + s * 0.42, 2.72, pz], [px + s * 0.74, 2.72, pz], 0.03, 0.03, 6); B.cyl(GOLD, px + s * 0.74, 2.7, pz, 0.11, 0.05, 0.1, 8); W.L.cyl(0xffffff, px + s * 0.74, 2.8, pz, 0.1, 0.08, 0.26, 8); }
  }
  tileBand(B, rect, 0.9, 0.42, 0.04, WHITE, [GREEN, GOLD], 0.72, [{ side: 's', u: 0, w: 3.7 }, { side: 'n', u: 0, w: 6 }, { side: 'n', u: 6.2, w: 2.2 }, { side: 'e', u: -87, w: 4.2 }], t); for (const s of ['n', 's', 'e', 'w']) { const X = s === 'n' || s === 's'; if (s === 's') for (const q of [-1, 1]) wallBox(B, rect, s, GREEN, q * 7.65, 0.035, -t - 0.03, 11.6, 0.18, 0.06, 0); else wallBox(B, rect, s, GREEN, X ? 0 : cz, 0.035, -t - 0.03, X ? Lx - 1 : Lz - 1.12, 0.18, 0.06, 0); }
  // mihrab (decorative arch on the back wall, no text) + mimbar to its right
  const mz = iz0 + 0.06;
  B.geo(archSlabGeo(3.2, 5.6, 0.16), DGREEN, 0, 0, mz + 0.02, 1, 1, 1, 0); B.geo(archFrameGeo(3.16, 5.58, 0.32, 0.34), GOLD, 0, 0.02, mz + 0.1); B.geo(archSlabGeo(2.3, 4.5, 0.12), 0x2fa070, 0, 0, mz + 0.1); B.geo(archFrameGeo(2.26, 4.48, 0.12, 0.2), GOLD, 0, 0.02, mz + 0.12);
  for (let k = 0; k < 6; k++) B.geo(gem, k % 2 ? LGREEN : GOLD, 0, 0.75 + k * 0.58, mz + 0.18, 0.42, 0.26, 1, 0, 0, 0, 0);
  for (const sx of [-1, 1]) { B.box(GOLD, sx * 2.6, 0, mz + 0.1, 0.32, 6.3, 0.34); B.box(WHITE, sx * 2.6, 0.5, mz + 0.14, 0.2, 5.4, 0.34); } B.box(GOLD, 0, 6.3, mz + 0.1, 5.6, 0.24, 0.42); B.prism(GREEN, 0, 6.54, mz + 0.06, 5.3, 0.6, 0.26);
  for (const s of [-1, 1]) W.collide(s * 2.6, 0, mz + 0.1, 0.32, 6, 0.36);
  const mxm = 6.2, mzm = -89.6; // mimbar: steps, rails, canopy
  for (let i = 0; i < 6; i++) { const z = mzm + 1.2 - i * 0.4; B.box(i % 2 ? WOODD : 0x8a5a33, mxm, 0, z, 1.36, 0.3 * (i + 1), 0.4, 0, 0.02); B.box(0x8a1f2d, mxm, 0.3 * (i + 1), z, 0.8, 0.012, 0.36, 0, 0); }
  B.box(WOODD, mxm, 0, mzm - 1.7, 1.5, 1.9, 1.1); B.box(GOLD, mxm, 1.9, mzm - 1.67, 1.62, 0.085, 1.22); B.rbox(0x8a1f2d, mxm, 1.97, mzm - 1.9, 1.0, 0.28, 0.6, 0.05);
  for (const s of [-1, 1]) { B.link(GOLD, [mxm + s * 0.72, 1.15, mzm + 1.3], [mxm + s * 0.72, 2.85, mzm - 1.2], 0.04, 0.04, 6); B.box(GOLD, mxm + s * 0.72, 0, mzm + 1.37, 0.12, 1.3, 0.12); for (const q of [-1.27, -2.2]) B.cyl(GOLD, mxm + s * 0.68, 1.97, mzm + q, 0.05, 0.05, 1.75, 6); }
  B.box(GOLD, mxm, 3.7, mzm - 1.74, 1.7, 0.14, 1.24); onion(B, mxm, 3.86, mzm - 1.74, 0.56, 0.9, GREEN, LGREEN, GOLD, 12);
  W.collide(mxm, 0, mzm - 0.4, 1.8, 3.5, 3.2);
  // Quran shelf on the east wall (plain covers)
  const qx = 13.08; W.collide(13.2, 0, -87, 0.9, 2.4, 4.0); B.box(0x5e3820, 13.44, 0, -87, 0.1, 2.3, 3.9); for (const s of [-1, 0, 1]) B.box(WOODD, qx, 0, -87 + s * 1.96, 0.8, 2.36, 0.08); B.rbox(0x8a5a33, qx, 2.36, -87, 0.92, 0.09, 4.16, 0.02);
  for (let r = 0; r < 5; r++) { B.box(WOODD, qx, 0.06 + r * 0.46, -87, 0.76, 0.05, 3.84); for (let k = 0; k < 24; k++) if ((k * 7 + r * 5) % 11 && Math.abs(k - 11.5) > 0.6) B.box([GREEN, 0x8a1f2d, 0x1f3a8f, GOLD, DGREEN][(r * 2 + (k >> 2)) % 5], qx - 0.08, 0.11 + r * 0.46, -88.78 + k * 0.155, 0.5, 0.3 + ((k * 3) % 4) * 0.015, 0.13, 0, 0.03); }
  for (const x of [11.9, 11.1]) { W.collide(x, 0, -90.4, 0.36, 0.42, 0.34); B.slab(0xa8774a, [x - 0.16, 0.04, -90.4], [x + 0.16, 0.42, -90.4], 0.34, 0.03); B.slab(0xa8774a, [x + 0.16, 0.04, -90.4], [x - 0.16, 0.42, -90.4], 0.34, 0.03); } // folding book rests
  for (const z of [-68.5, -72.6, -80.4, -84.2]) for (const s of [-1, 1]) { const x = s * 13.5; B.box(GOLD, x - s * 0.04, 2.7, z, 0.1, 0.42, 0.2); B.link(GOLD, [x, 2.84, z], [x - s * 0.24, 2.84, z], 0.025, 0.025, 5); B.cyl(GOLD, x - s * 0.24, 2.8, z, 0.12, 0.05, 0.1, 8); W.L.cyl(0xffffff, x - s * 0.24, 2.9, z, 0.11, 0.08, 0.26, 8); }
  // chandelier under the dome, fans on long rods
  const hz = -78, hy = 5.9; B.cyl(GOLD, 0, H - 0.14, hz, 0.3, 0.2, 0.12, 10); B.cyl(GOLD, 0, hy + 0.2, hz, 0.035, 0.035, H - hy - 0.3, 6); B.ball(GOLD, 0, hy + 0.24, hz, 0.2, 0.26, 0.2, 1);
  for (const [r, y, n] of [[1.9, hy, 12], [1.05, hy + 0.45, 8]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, p = [Math.cos(a) * r, y, hz + Math.sin(a) * r]; B.link(GOLD, p, [Math.cos(b) * r, y, hz + Math.sin(b) * r], 0.045, 0.045, 5); if (i % 2 === 0) B.link(GOLD, p, [0, hy + 1.3, hz], 0.014, 0.014, 4); B.cyl(GOLD, p[0], y + 0.02, p[2], 0.09, 0.05, 0.08, 7); W.L.cyl(0xffffff, p[0], y + 0.1, p[2], 0.08, 0.07, 0.22, 7); }
  for (const x of [-8.6, 8.6]) for (const z of [-74, -82.6]) { B.cyl(0xe8e4d8, x, H - 0.16, z, 0.08, 0.12, 0.12, 8); B.cyl(0xe8e4d8, x, 5.3, z, 0.03, 0.03, H - 5.4, 6); W.fans.push([x, 5.3, z, 1.25]); }
  for (const [x, z, r] of [[0, -75, 9], [0, -85, 8], [-8, -70, 5], [8, -70, 5]]) W.pool(x, z, r, 0.07, 0.8);
  W.reserve(0, -78, 40, 36, 1);
  W.masjid = { rect, S };
}
