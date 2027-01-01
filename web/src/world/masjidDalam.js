// Inside the masjid: the men's hall (mihrab, mimbar, carpet with saf lines), the curtain and low screen, and the women's room
// (its own carpet, telekung rack, shelf, lamps, fans), plus the library pavilion's furniture. No people, no lettering.
import * as THREE from 'three';
import { wallBox, archSlabGeo, archFrameGeo, prep } from './util.js';
import { ceiling, column, onion } from './detail.js';
import { tileBand } from './masjid.js';

const GREEN = 0x2f8f63, LGREEN = 0x3aa574, DGREEN = 0x1f6b4a, GOLD = 0xe3b84a, WHITE = 0xf6f1e4, WOODD = 0x7a4a2a, WOOD = 0x8a5a33;
const ROSE = 0xc06a78, PEACH = 0xe9a98a, PLUM = 0x8a3f5e, CREAM = 0xf6e6d2;
const gem = prep(new THREE.CircleGeometry(1, 4));

/** carpet with a double border and saf lines across (kiblat is -z) */
function carpet(B, x0, x1, z0, z1, y, base, edge, line) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
  B.box(base, cx, y, cz, w, 0.02, d, 0, 0);
  for (const [m, c] of [[0.1, GOLD], [0.36, edge]]) { const k = m < 0.3 ? 0.14 : 0.24; for (const s of [-1, 1]) { B.box(c, cx, y + 0.02, cz + s * (d / 2 - m - k / 2), w - 2 * m, 0.01, k, 0, 0); B.box(c, cx + s * (w / 2 - m - k / 2), y + 0.02, cz, k, 0.01, d - 2 * m - 2 * k, 0, 0); } }
  for (let i = 0, z = -96.95; z < z1 - 0.8; z += 1.3, i++) { if (z < z0 + 0.8) continue; B.box(line, cx, y + 0.02, z, w - 1.6, 0.01, 0.08, 0, 0); if (i % 2) for (let x = x0 + 1.5; x < x1 - 1; x += 3) B.geo(gem, edge, x, y + 0.026, z + 0.65, 0.26, 0.26, 1, 0, -Math.PI / 2, 0, 0); }
}
/** wall lamp: x on the wall face, dir = which way into the room (x) */
function sconce(W, B, x, y, z, dir) { B.box(GOLD, x + dir * 0.04, y - 0.1, z, 0.1, 0.42, 0.2); B.link(GOLD, [x, y, z], [x + dir * 0.24, y, z], 0.025, 0.025, 5); B.cyl(GOLD, x + dir * 0.24, y - 0.04, z, 0.12, 0.05, 0.1, 8); W.L.cyl(0xffffff, x + dir * 0.24, y + 0.06, z, 0.11, 0.08, 0.26, 8); }
function fan(W, B, x, z, H, y) { B.cyl(0xe8e4d8, x, H - 0.16, z, 0.08, 0.12, 0.12, 8); B.cyl(0xe8e4d8, x, y, z, 0.03, 0.03, H - y - 0.1, 6); W.fans.push([x, y, z, 1.15]); }

/** folded cloth along z at x, from y0 to y1, visible from both sides */
function cloth(B, x, z0, z1, y0, y1, colA, colB, amp = 0.11) {
  const n = Math.round((z1 - z0) / 0.17), pos = [], col = [], A = new THREE.Color(colA).toArray(), C = new THREE.Color(colB).toArray(), at = (i) => [x + (i % 2 ? amp : -amp), z0 + (z1 - z0) * i / n];
  for (let i = 0; i < n; i++) { const [ax, az] = at(i), [bx, bz] = at(i + 1), c = i % 2 ? A : C, a = [ax, y0, az], b = [bx, y0, bz], d = [ax, y1, az], e = [bx, y1, bz]; pos.push(...a, ...b, ...e, ...a, ...e, ...d, ...a, ...e, ...b, ...a, ...d, ...e); col.push(c, c, c, c); }
  B.raw(pos, col, x, (z0 + z1) / 2);
}

export function buildDalam(W, S, S2, rect, girl, { H, t, P }) {
  const B = W.B, ix0 = rect.x0 + t, ix1 = rect.x1 - t, iz0 = rect.z0 + t, iz1 = rect.z1 - t, cz = (rect.z0 + rect.z1) / 2;

  // ================ men's hall: one clear prayer space
  B.box(0xece4d0, 0, P, cz, ix1 - ix0, 0.035, iz1 - iz0, 0, 0); B.box(0xece4d0, 0, P, rect.z1 - t / 2, 3.5, 0.035, t, 0, 0);
  carpet(B, -9.6, 9.6, -100.4, -83.6, P + 0.035, GREEN, 0x246f4e, 0xf5e6a8);
  ceiling(S, rect, t, H - 0.01, 0xe9dcb8, 4);
  tileBand(B, rect, P + 0.9, 0.42, 0.04, WHITE, [GREEN, GOLD], 0.72, [{ side: 's', u: 0, w: 4.1 }, { side: 'n', u: 0, w: 6 }, { side: 'e', u: -91, w: 15.4 }, { side: 'w', u: -93, w: 4.4 }], t);
  for (const x of [-9.3, 9.3]) for (const z of [-98.6, -84.6]) { column(W, B, x, z, H - P - 0.05, 0.42, WHITE, GOLD, { y0: P }); B.cyl(GREEN, x, P + 3.4, z, 0.45, 0.45, 0.28, 10); for (const y of [3.32, 3.68]) B.cyl(GOLD, x, P + y, z, 0.47, 0.47, 0.07, 10); }
  // mihrab and mimbar on the north wall
  const mz = iz0 + 0.06;
  B.geo(archSlabGeo(3.2, 5.4, 0.16), DGREEN, 0, P, mz + 0.02); B.geo(archFrameGeo(3.16, 5.38, 0.32, 0.34), GOLD, 0, P + 0.02, mz + 0.1); B.geo(archSlabGeo(2.3, 4.3, 0.12), 0x2fa070, 0, P, mz + 0.1); B.geo(archFrameGeo(2.26, 4.28, 0.12, 0.2), GOLD, 0, P + 0.02, mz + 0.12);
  for (let k = 0; k < 6; k++) B.geo(gem, k % 2 ? LGREEN : GOLD, 0, P + 0.75 + k * 0.55, mz + 0.18, 0.42, 0.26, 1, 0, 0, 0, 0);
  for (const s of [-1, 1]) { B.box(GOLD, s * 2.6, P, mz + 0.1, 0.32, 6.0, 0.34); B.box(WHITE, s * 2.6, P + 0.5, mz + 0.14, 0.2, 5.1, 0.34); W.collide(s * 2.6, P, mz + 0.1, 0.32, 6, 0.36); }
  B.box(GOLD, 0, P + 6.0, mz + 0.1, 5.6, 0.24, 0.42); B.prism(GREEN, 0, P + 6.24, mz + 0.06, 5.3, 0.6, 0.26);
  const mx = 5.4, mm = -99.6;
  for (let i = 0; i < 6; i++) { const z = mm + 1.2 - i * 0.4; B.box(i % 2 ? WOODD : WOOD, mx, P, z, 1.36, 0.3 * (i + 1), 0.4, 0, 0.02); B.box(0x8a1f2d, mx, P + 0.3 * (i + 1), z, 0.8, 0.012, 0.36, 0, 0); }
  B.box(WOODD, mx, P, mm - 1.4, 1.5, 1.9, 0.6); B.box(GOLD, mx, P + 1.9, mm - 1.4, 1.62, 0.085, 0.7);
  for (const s of [-1, 1]) { B.link(GOLD, [mx + s * 0.72, P + 1.15, mm + 1.3], [mx + s * 0.72, P + 2.85, mm - 1.2], 0.04, 0.04, 6); B.box(GOLD, mx + s * 0.72, P, mm + 1.37, 0.12, 1.3, 0.12); B.cyl(GOLD, mx + s * 0.68, P + 1.97, mm - 1.4, 0.05, 0.05, 1.75, 6); }
  B.box(GOLD, mx, P + 3.7, mm - 1.4, 1.7, 0.14, 0.8); onion(B, mx, P + 3.86, mm - 1.4, 0.45, 0.8, GREEN, LGREEN, GOLD, 12);
  W.collide(mx, P, mm - 0.2, 1.8, 3.5, 3.0);
  // Quran shelf on the west wall (plain covers) and two folding rests
  const qx = ix0 + 0.4; W.collide(qx, P, -93, 0.85, 2.4, 4.0);
  B.box(0x5e3820, ix0 + 0.06, P, -93, 0.1, 2.3, 3.9); for (const s of [-1, 0, 1]) B.box(WOODD, qx, P, -93 + s * 1.96, 0.8, 2.36, 0.08);
  for (let r = 0; r < 5; r++) { B.box(WOODD, qx, P + 0.06 + r * 0.46, -93, 0.76, 0.05, 3.84); if (r < 4) for (let k = 0; k < 20; k++) if ((k * 7 + r * 5) % 11) B.box([GREEN, 0x8a1f2d, 0x1f3a8f, GOLD, DGREEN][(r * 2 + (k >> 2)) % 5], qx + 0.08, P + 0.11 + r * 0.46, -94.75 + k * 0.184, 0.5, 0.3 + ((k * 3) % 4) * 0.015, 0.15, 0, 0.03); }
  for (const x of [-8.4, -7.6]) { W.collide(x, P, -101, 0.36, 0.5, 0.34); B.slab(0xa8774a, [x - 0.16, P + 0.04, -101], [x + 0.16, P + 0.42, -101], 0.34, 0.03); B.slab(0xa8774a, [x + 0.16, P + 0.04, -101], [x - 0.16, P + 0.42, -101], 0.34, 0.03); }
  for (const z of [-100, -96, -90, -85.5]) sconce(W, B, ix0, P + 2.8, z, 1); for (const z of [-100.2, -81.2]) sconce(W, B, ix1, P + 2.8, z, -1);
  // chandelier under the dome, fans on long rods
  const hz = cz, hy = P + 5.6; B.cyl(GOLD, 0, H - 0.14, hz, 0.3, 0.2, 0.12, 10); B.cyl(GOLD, 0, hy + 0.2, hz, 0.035, 0.035, H - hy - 0.3, 6); B.ball(GOLD, 0, hy + 0.24, hz, 0.2, 0.26, 0.2, 1);
  for (const [r, y, n] of [[1.9, hy, 12], [1.05, hy + 0.4, 8]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, p = [Math.cos(a) * r, y, hz + Math.sin(a) * r]; B.link(GOLD, p, [Math.cos(b) * r, y, hz + Math.sin(b) * r], 0.045, 0.045, 5); if (i % 2 === 0) B.link(GOLD, p, [0, hy + 1.1, hz], 0.014, 0.014, 4); B.cyl(GOLD, p[0], y + 0.01, p[2], 0.09, 0.05, 0.08, 7); W.L.cyl(0xffffff, p[0], y + 0.08, p[2], 0.08, 0.07, 0.22, 7); }
  for (const x of [-6, 6]) for (const z of [-96, -86]) fan(W, B, x, z, H, P + 4.6);
  for (const [x, z, r] of [[0, -86, 8], [0, -96, 8], [-7, -81.5, 4], [7, -81.5, 4]]) W.pool(x, z, r, P + 0.07, 0.8);

  // ================ the curtain: closed, opaque, full width of the opening, from the floor to the rail; and a low lattice screen before it
  const cx = rect.x1 - t / 2, c0 = -98.5, c1 = -83.5, cm = (c0 + c1) / 2, top = P + 4.34;
  cloth(B, cx, c0, c1, P + 0.04, top, 0xdc8a70, 0xb55a54); cloth(B, cx, c0, c1, P + 0.5, P + 0.64, GOLD, 0xc99a3a, 0.128);
  B.box(GOLD, cx, top, cm, 0.3, 0.07, c1 - c0, 0, 0);
  W.collide(cx, 0, cm, 0.36, H, c1 - c0);
  const sx = 10.05; B.box(WOODD, sx, P + 1.16, cm, 0.12, 0.08, c1 - c0); B.box(WOODD, sx, P + 0.16, cm, 0.08, 0.08, c1 - c0);
  for (let z = c0; z <= c1 + 0.01; z += 2.5) B.box(WOODD, sx, P, z, 0.14, 1.3, 0.14);
  for (let z = c0 + 0.25; z < c1; z += 0.25) B.box(0xa8774a, sx, P + 0.2, z, 0.04, 1.0, 0.07, 0, 0.02);
  W.collide(sx, P, cm, 0.16, 1.7, c1 - c0);

  // ================ women's room: warm and as cared for as the hall
  const wx0 = girl.x0, wx1 = girl.x1 - t;
  B.box(0xf1e4d3, (wx0 + wx1) / 2, P, cz, wx1 - wx0, 0.035, iz1 - iz0, 0, 0); B.box(0xf1e4d3, 16, P, girl.z1 - t / 2, 2.3, 0.035, t, 0, 0);
  carpet(B, 11.7, 18.1, -97.6, -84.6, P + 0.035, ROSE, PLUM, CREAM);
  ceiling(S2, girl, t, H - 0.01, 0xf3ddd0, 3);
  tileBand(B, girl, P + 0.9, 0.42, 0.04, CREAM, [ROSE, GOLD], 0.72, [{ side: 's', u: 16, w: 2.9 }, { side: 'w', u: cz, w: 30 }], t);
  // mihrab-like arch panel at the front wall, a plain ornament
  B.geo(archSlabGeo(1.9, 3.6, 0.1), PLUM, 15, P, iz0 + 0.05); B.geo(archFrameGeo(1.86, 3.58, 0.2, 0.2), GOLD, 15, P + 0.02, iz0 + 0.1);
  for (let k = 0; k < 4; k++) B.geo(gem, k % 2 ? PEACH : GOLD, 15, P + 0.6 + k * 0.6, iz0 + 0.11, 0.3, 0.24, 1, 0, 0, 0, 0);
  // telekung rack: rail on two posts along the east wall, white telekung on hangers
  const rx = wx1 - 0.34;
  for (const z of [-84.2, -80.2]) { B.box(WOOD, rx, P, z, 0.1, 1.62, 0.1); B.box(WOOD, rx, P, z, 0.6, 0.06, 0.12); } B.link(WOOD, [rx, P + 1.6, -84.2], [rx, P + 1.6, -80.2], 0.035, 0.035, 6);
  for (let i = 0; i < 7; i++) { const z = -83.8 + i * 0.6; B.box(GOLD, rx, P + 1.52, z, 0.02, 0.1, 0.02); B.ball(0xffffff, rx, P + 1.4, z, 0.14, 0.14, 0.17, 1, 0); B.cyl(i % 3 ? 0xfdfcf8 : 0xf3eee4, rx, P + 0.62, z, 0.13, 0.25, 0.72, 10, 0, 0); B.cyl(0xe8c9bc, rx, P + 0.6, z, 0.255, 0.255, 0.04, 10, 0, 0); }
  W.collide(rx, P, -82.2, 0.6, 1.9, 4.2);
  // shelf with folded telekung and books on the north-east wall
  const hx = wx1 - 0.3; B.box(WOODD, wx1 - 0.04, P, -94.5, 0.06, 1.5, 2.4); for (const s of [-1, 0, 1]) B.box(WOOD, hx, P, -94.5 + s * 1.2, 0.55, 1.5, 0.07);
  for (let r = 0; r < 4; r++) { B.box(WOOD, hx, P + 0.05 + r * 0.46, -94.5, 0.55, 0.05, 2.44); if (r < 3) for (let k = 0; k < 6; k++) { const z = -95.5 + k * 0.4; if (r === 1) B.box([GREEN, PLUM, 0x1f3a8f][k % 3], hx, P + 0.56, z, 0.34, 0.3, 0.18, 0, 0.03); else B.box(k % 2 ? 0xfdfcf8 : 0xf6d9d0, hx, P + 0.1 + r * 0.46, z, 0.4, 0.16, 0.3, 0, 0.02); } }
  W.collide(hx, P, -94.5, 0.6, 1.9, 2.5);
  // standing mirror, flowers, wall lamps, fans
  B.box(GOLD, wx1 - 0.08, P + 0.4, -88, 0.06, 1.5, 0.8); B.box(0xbfe0e4, wx1 - 0.13, P + 0.47, -88, 0.04, 1.36, 0.66, 0, 0);
  for (const [x, z] of [[11.6, -100.9], [18, -100.9], [11.6, -80]]) { B.cyl(0xb5623f, x, P, z, 0.22, 0.16, 0.4, 9); B.ball(0x3f9a46, x, P + 0.62, z, 0.3, 0.28, 0.3); for (let i = 0; i < 5; i++) B.ball(PEACH, x + Math.cos(i * 1.26) * 0.24, P + 0.76, z + Math.sin(i * 1.26) * 0.24, 0.07, 0.07, 0.07, 0); W.collide(x, P, z, 0.5, 1.2, 0.5); }
  for (const z of [-99.3, -93, -88.3, -81]) sconce(W, B, wx1, P + 2.6, z, -1); for (const z of [-100, -81.5]) sconce(W, B, wx0, P + 2.6, z, 1);
  for (const z of [-94.5, -85.5]) fan(W, B, 15, z, H, P + 4.4);
  wallBox(B, girl, 'w', PLUM, -91, P + 4.62, -0.06, 16.2, 0.22, 0.12); // pelmet line over the curtain
  for (const [x, z, r] of [[15, -95, 5], [15, -85, 5]]) W.pool(x, z, r, P + 0.07, 0.8);

  // ================ library pavilion: shelves, low reading tables and cushions
  const px = -20.0;
  for (const z of [-76.4, -74.1, -71.8]) { B.box(WOODD, px, P, z, 0.5, 1.7, 2.0); for (let r = 0; r < 3; r++) for (let k = 0; k < 10; k++) if ((k + r * 3) % 7) B.box([GREEN, 0x8a1f2d, 0x1f3a8f, GOLD, 0x8a4fd3][(k + r) % 5], px + 0.24, P + 0.14 + r * 0.52, z - 0.82 + k * 0.18, 0.06, 0.36, 0.13, 0, 0.03); W.collide(px, P, z, 0.55, 2, 2.0); }
  for (const z of [-75.6, -72.4]) { B.rbox(WOOD, -17.2, P + 0.3, z, 1.5, 0.08, 0.8, 0.02); for (const a of [-0.65, 0.65]) B.box(WOODD, -17.2 + a, P, z, 0.1, 0.3, 0.7); B.box(WHITE, -17.4, P + 0.38, z, 0.4, 0.04, 0.3, 0.2); W.collide(-17.2, P, z, 1.5, 0.7, 0.8); for (const a of [-1, 1]) B.rbox(a > 0 ? GREEN : GOLD, -17.2, P + 0.03, z + a * 0.85, 0.6, 0.14, 0.5, 0.06); }
}
