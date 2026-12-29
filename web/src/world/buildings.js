// Surau, Sekolah KAFA, Perpustakaan, Kedai Baju, Kedai Runcit, Balai Raya, Rumah Saya and the 9 claimable houses.
// Enterable ones are "shells" (closed rooms the camera stays inside of; porches and pavilions fade while the player is under them).
import { createShell, walls, band, win, winRow, wallBox, addSign, archSlabGeo, archFrameGeo } from './util.js';
import { doorSide, fenceRect, lamp, bench, bin, mailbox, crate, flagPole } from './props.js';
import { archWin, tileBand } from './masjid.js';
import { gableRoof, doorLeaves, hangLamp, fan, ceiling, awning, siding, column, pot, steps, onion, dark, pale } from './detail.js';

const GREEN = 0x2f8f63, DGREEN = 0x1f6b4a, GOLD = 0xe3b84a, WOOD = 0x9a6a3f, DWOOD = 0x6b4a2f, WHITE = 0xf6f1e4, CREAM = 0xf3ead6;
const BOOKS = [0xc94a44, 0x3a6cc4, 0xe8b830, 0x3a8f66, 0x8457b8, 0xe08a3c, 0x2f4a8f, 0xd9688f];

// ---------- helpers
function makeRoom(W, key, p, o) {
  const [cx, cz] = p.c, [w, d] = p.size, rect = { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 };
  const S = createShell(W, key, rect), ds = doorSide(p), t = o.t ?? 0.35, H = o.H ?? 3.6;
  const door = { side: ds.side, u: ds.u, w: o.doorW ?? 1.7, h: o.doorH ?? 2.35 };
  walls(W, S, rect, t, H, o.wall, [door], { plinth: o.plinth ?? 0.5, plinthCol: o.plinthCol, corner: o.corner, frame: o.frame });
  S.H = H; S.t = t; S.R.box(o.ceil ?? 0xfaf5e8, cx, H - 0.05, cz, w - 2 * t, 0.05, d - 2 * t, 0, 0); ceiling(S, rect, t, H, o.beam ?? 0xe6d8b8, o.beams ?? 3);
  doorLeaves(S, rect, door, o.leaf ?? 0x9a6235, { glass: o.leafGlass });
  W.reserve(cx, cz, w, d, 0.5);
  const R = { S, rect, t, H, door, ds, cx, cz, w, d };
  R.floor = (col) => { W.B.box(col, cx, 0, cz, w - 2 * t, 0.035, d - 2 * t, 0, 0); wallBox(W.B, rect, ds.side, 0xb9b0a0, ds.u, 0, -t / 2, door.w + 0.1, 0.045, t + 0.5, 0); }; // floor, threshold
  R.sign = (text, o2 = {}) => {
    const off = 0.26, x = ds.side === 'e' ? rect.x1 + off : ds.side === 'w' ? rect.x0 - off : ds.u, z = ds.side === 's' ? rect.z1 + off : ds.side === 'n' ? rect.z0 - off : ds.u;
    addSign(W, text, x, door.h + (o2.up ?? 0.6), z, { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[ds.side], o2.w ?? 3.0, o2.h ?? 0.66, { bg: o2.bg, fg: o2.fg, shell: S, reach: 0.14 });
  };
  return R;
}
/** a porch roof fades while the player stands under it, like a pavilion */
const porch = (W, x0, x1, z0, z1) => { const S = createShell(W, null, { x0, x1, z0, z1 }); S.open = true; return S; };
/** gabled porch over a south door, on two columns */
function portico(W, x, z0, z1, H, hw, col, trim, colm, { rise = 0.85, back = 2.6 } = {}) {
  const P = porch(W, x - hw, x + hw, z0, z1 + 0.3), r = { x0: x - hw, x1: x + hw, z0: z0 - back, z1 }; // its top runs back into the main roof, its eaves stay above the room behind
  gableRoof(P, r, H, rise, 0.4, col, { wall: trim, trim, vent: dark(col), pipes: null, axis: 'z' }); P.R.box(trim, x, H - 0.34, z1 - 0.18, hw * 2 + 0.1, 0.36, 0.34, 0, 0.02); for (const s of [-1, 1]) { P.R.box(trim, x + s * (hw - 0.12), H - 0.3, (z0 + z1) / 2 - 0.15, 0.24, 0.3, z1 - z0 - 0.4, 0, 0.02); column(W, W.B, x + s * (hw - 0.12), z1 - 0.18, H - 0.35, 0.16, colm, trim); }
  return P;
}

/** bookshelf / goods shelf; axis 'x' = long along x, face = +1/-1 which z (or x) side is open; kind: book | cloth | goods */
function shelf(W, x, z, len, h, dep, axis, face, rows, { frame = 0x8a5f33, goods = BOOKS, solid = true, seed = 0, kind = 'book' } = {}) {
  const B = W.B, ax = axis === 'x', at = (u, v) => (ax ? [x + u, z + v] : [x + v, z + u]);
  const bx = (col, u, v, y, lw, hh, dd, j) => { const [a, b] = at(u, v); B.box(col, a, y, b, ax ? lw : dd, hh, ax ? dd : lw, 0, j); };
  bx(dark(frame, 0.8), 0, -face * (dep / 2 - 0.022), 0.02, len - 0.13, h - 0.03, 0.04);
  for (const e of [-1, 1]) bx(frame, e * (len / 2 - 0.03), 0, 0, 0.07, h, dep);
  const rh = (h - 0.1) / rows; bx(dark(frame, 0.86), 0, face * 0.02, 0, len - 0.13, 0.09, dep - 0.1); bx(pale(frame, 0.12), 0, 0, h, len + 0.08, 0.07, dep + 0.05); // plinth, top
  for (let r = 0; r < rows; r++) bx(frame, 0, 0, 0.09 + r * rh, len - 0.13, 0.04, dep - 0.02, 0.02);
  if (len > 5) for (let i = 1; i < Math.round(len / 2.6); i++) bx(frame, -len / 2 + len * i / Math.round(len / 2.6), 0, 0.02, 0.05, h - 0.03, dep - 0.04, 0.02); // uprights
  const stops = len > 5 ? Array.from({ length: Math.round(len / 2.6) - 1 }, (_, i) => -len / 2 + len * (i + 1) / Math.round(len / 2.6)) : [];
  let k = seed;
  for (let r = 0; r < rows; r++) {
    let u = -len / 2 + 0.09; const y = 0.13 + r * rh, top = rh - 0.09;
    while (u < len / 2 - 0.12) {
      k++; const n = (k * 37) % 7, m = (k * 13) % 5, c = goods[(k * 3 + r) % goods.length], flat = m === 4 && kind === 'book' && k % 3 === 0, bl = flat ? 0.36 : kind === 'cloth' ? 0.42 : kind === 'goods' ? 0.2 + n / 40 : 0.09 + n / 45, s = stops.find((q) => u < q + 0.04 && u + bl > q - 0.04);
      if (s != null) { u = s + 0.045; continue; } if (u + bl > len / 2 - 0.08) break;
      if (kind === 'cloth') for (let q = 0, f = 2 + m % 3; q < f; q++) bx(goods[(k + q * 2) % goods.length], u + bl / 2, 0.02 * face, y + q * 0.075, bl - 0.05 - (q % 2) * 0.03, 0.07, dep * 0.66, 0.03);
      else if (kind === 'goods' && m > 2) for (const v of [-0.12, 0.12]) { const [a, b] = at(u + bl / 2, v * face); B.cyl(c, a, y, b, Math.min(0.1, bl * 0.4), Math.min(0.1, bl * 0.4), top * 0.62, 7, 0, 0.03); B.cyl(0xf4efe2, a, y + top * 0.62, b, 0.05, 0.075, top * 0.12, 7, 0, 0); }
      else if (flat) { for (let q = 0; q < 3; q++) bx(goods[(k + q) % goods.length], u + 0.17, 0.02 * face, y + q * 0.055, 0.3 - q * 0.02, 0.05, dep * 0.6, 0.03); u += 0.36; continue; } // a few lying down
      else { const bh = Math.min(top * (0.66 + m / 15), top); bx(c, u + bl / 2, (0.03 - m * 0.006) * face, y, bl - 0.008, bh, dep * 0.66, 0.04); if (kind === 'book' && n > 3) bx(pale(c, 0.55), u + bl / 2, (0.03 - m * 0.006) * face, y + bh * 0.68, bl - 0.02, bh * 0.1, dep * 0.66 + 0.018, 0); }
      u += bl;
      if (n === 5) u += 0.07;
    }
  }
  if (solid) W.collide(x, 0, z, ax ? len : dep, h, ax ? dep : len);
}
function chair(W, x, z, col, back = 1, leg = 0x555f6e) { // back = +1: backrest towards +z
  const B = W.B; B.rbox(col, x, 0.42, z, 0.48, 0.05, 0.46, 0.015); B.rbox(col, x, 0.62, z + back * 0.225, 0.46, 0.3, 0.045, 0.015);
  for (const a of [-1, 1]) { B.box(leg, x + a * 0.2, 0, z - back * 0.19, 0.035, 0.42, 0.035); B.box(leg, x + a * 0.2, 0, z + back * 0.225, 0.035, 0.66, 0.035); }
}
function desk(W, x, z, w = 2.0) {
  const B = W.B; B.rbox(0xd9a86c, x, 0.7, z, w, 0.06, 0.7, 0.015); for (const sx of [-1, 1]) { for (const sz of [-1, 1]) B.box(0x6b7a8f, x + sx * (w / 2 - 0.08), 0, z + sz * 0.28, 0.05, 0.7, 0.05); B.box(0x6b7a8f, x + sx * (w / 2 - 0.08), 0.12, z, 0.035, 0.04, 0.5); }
  B.box(0xc9925a, x, 0.42, z - 0.27, w - 0.24, 0.24, 0.03); B.box(0xb98550, x, 0.5, z + 0.03, w - 0.24, 0.02, 0.44); // modesty panel, book shelf under the top
  for (const sx of [-0.5, 0.5]) chair(W, x + sx * (w - 0.2), z + 0.85, 0x3a6cc4);
  const k = Math.abs(x * 3 | 0); B.box(0xfafafa, x - 0.45, 0.76, z + 0.05, 0.3, 0.015, 0.22, 0.2, 0); B.box(BOOKS[k % 8], x + 0.5, 0.76, z, 0.24, 0.045, 0.3, -0.1); B.box(0xfdfdf5, x + 0.5, 0.805, z, 0.2, 0.004, 0.26, -0.1, 0); B.cyl(BOOKS[(k + 3) % 8], x, 0.76, z - 0.2, 0.045, 0.04, 0.11, 7); for (const q of [-1, 1]) B.link(0xf2c200, [x, 0.8, z - 0.2], [x + q * 0.04, 0.96, z - 0.2 - q * 0.02], 0.008, 0.008, 4);
  W.collide(x, 0, z + 0.45, w, 0.9, 1.7);
}
/** framed picture on the inside of a wall */
function picture(B, rect, t, side, u, y, w, h, cols, frame = DWOOD) {
  const b = (c, a, yy, o, bw, bh) => wallBox(B, rect, side, c, u + a, yy, -t - o, bw, bh, 0.05, 0); b(frame, 0, y, 0.02, w, h); b(0xfbf7ea, 0, y + 0.05, 0.035, w - 0.1, h - 0.1); b(cols[0], 0, y + 0.1, 0.045, w - 0.2, h - 0.2);
  b(cols[1], 0, y + 0.1, 0.052, w - 0.2, (h - 0.2) * 0.36); b(pale(cols[1], 0.2), w * 0.14, y + 0.1 + (h - 0.2) * 0.36, 0.052, w * 0.3, (h - 0.2) * 0.2); b(0xffe27a, -w * 0.22, y + h * 0.62, 0.062, h * 0.14, h * 0.14);
}
/** round wall clock inside (no numerals) */
function clock(S, rect, t, side, u, y, r = 0.3) {
  const X = side === 'n' || side === 's', s = side === 's' || side === 'e' ? -1 : 1, base = side === 'n' ? rect.z0 : side === 's' ? rect.z1 : side === 'w' ? rect.x0 : rect.x1, at = (a, b, o) => (X ? [u + a, y + b, base + s * (t + o)] : [base + s * (t + o), y + b, u + a]);
  S.B.link(0x3a424e, at(0, 0, -0.01), at(0, 0, 0.05), r, r, 16, 0); S.B.link(0xffffff, at(0, 0, 0), at(0, 0, 0.065), r * 0.86, r * 0.86, 16, 0);
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, c = Math.cos(a) * r * 0.72, d = Math.sin(a) * r * 0.72, q = i % 3 ? 0.012 : 0.022; S.B.link(0x3a424e, at(c, d, 0.05), at(c, d, 0.078), q, q, 4, 0); }
  S.B.link(0x222831, at(0, 0, 0.082), at(-r * 0.36, r * 0.28, 0.082), 0.014, 0.01, 4, 0); S.B.link(0x222831, at(0, 0, 0.095), at(r * 0.3, r * 0.52, 0.095), 0.011, 0.008, 4, 0); S.B.link(0xc94a44, at(0, 0, 0.05), at(0, 0, 0.105), 0.022, 0.022, 6, 0);
}
/** woven mat or rug: border, stripes, fringe */
function rug(B, x, z, w, d, base, line, y = 0.035, n = 3) {
  B.box(base, x, y, z, w, 0.018, d, 0, 0); for (const s of [-1, 1]) { B.box(line, x, y + 0.012, z + s * (d / 2 - 0.16), w - 0.24, 0.012, 0.08, 0, 0); B.box(line, x + s * (w / 2 - 0.16), y + 0.012, z, 0.08, 0.012, d - 0.4, 0, 0); for (let i = 0; i < Math.round(d / 0.16); i++) B.box(0xf4efe2, x + s * (w / 2 + 0.04), y, z - d / 2 + 0.08 + i * 0.16, 0.08, 0.01, 0.05, 0, 0); }
  for (let i = 0; i < n; i++) { const u = x + (i - (n - 1) / 2) * (w - 0.8) / n, r = Math.min(0.5, (w - 0.8) / n * 0.42); B.box(line, u, y + 0.012, z, r, 0.012, r, Math.PI / 4, 0); B.box(pale(base, 0.35), u, y + 0.018, z, r * 0.5, 0.012, r * 0.5, Math.PI / 4, 0); }
}
const boards = (B, R, col, n) => { for (let i = 0; i < n; i++) B.box(col, R.rect.x0 + R.t + (R.w - 2 * R.t) * (i + 0.5) / n, 0.035, R.cz, 0.035, 0.007, R.d - 2 * R.t - 0.1, 0, 0); };

export function buildBuildings(W) {
  const { PLACES, POINTS } = W.anchors;
  surau(W, PLACES.surau);
  sekolah(W, PLACES.sekolah);
  perpustakaan(W, PLACES.perpustakaan);
  kedaiBaju(W, PLACES.kedai);
  kedaiRuncit(W, PLACES.kedaiRuncit);
  balai(W, PLACES.balai, POINTS);
  rumahSaya(W, PLACES.rumahSaya);
  W.RUMAH.forEach((r, i) => rumahRow(W, r, i));
  W.court.push([-90.9, 17, -77.1, 18.6], [-28.9, 8, -19.1, 9.6], [-64.1, -18, -59.9, -16.2], [61.8, -31, 66.2, -29.2], [-43.8, 33.2, -32.2, 35]); // paving at the doors: no grass
}

// ---------------------------------------------------------------- Surau
function surau(W, p) {
  const R = makeRoom(W, 'surau', p, { wall: 0xfaf3df, plinth: 0.7, plinthCol: DGREEN, H: 3.9, t: 0.4, doorW: 1.8, doorH: 2.5, corner: 0xe9dcb8, leaf: 0x2a7a55, leafGlass: 0xbfe0d2, beam: 0xe9d9ae });
  const { S, rect, t, H } = R, B = W.B;
  band(S.B, rect, H - 0.55, 0.14, 0.1, GOLD); band(S.B, rect, H - 0.3, 0.3, 0.15, GREEN); tileBand(S.B, rect, 0.78, 0.26, 0.05, 0xf6f1e4, [GREEN, GOLD], 0.36, [{ side: 's', u: p.door[0], w: 4.4 }]);
  for (const side of ['w', 'e']) for (let i = 0; i < 3; i++) archWin(W, S, rect, t, side, rect.z0 + 2.5 + i * 3.5, 1.25, 1.4, 2.0);
  for (const u of [-65, -59]) archWin(W, S, rect, t, 'n', u, 1.25, 1.4, 2.0);
  for (const u of [-66.7, -57.3]) archWin(W, S, rect, t, 's', u, 1.25, 1.4, 2.0);
  S.R.hip(0x2f8a5a, R.cx, H, R.cz, R.w + 1.8, 3.2, R.d + 1.8, { ridge: 0.6 });
  S.R.cyl(WHITE, R.cx, H + 2.6, R.cz, 1.05, 1.15, 1.2, 8, Math.PI / 8); S.R.cyl(GOLD, R.cx, H + 3.75, R.cz, 1.2, 1.12, 0.12, 8, Math.PI / 8); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; S.R.box(0x9cc7d8, R.cx + Math.cos(a) * 1.0, H + 3.05, R.cz + Math.sin(a) * 1.0, 0.45, 0.5, 0.12, -a + Math.PI / 2, 0); }
  onion(S.R, R.cx, H + 3.9, R.cz, 1.12, 1.6, GREEN, 0x3aa574, GOLD, 16);
  const P = portico(W, R.cx, rect.z1, rect.z1 + 1.75, 4.12, 1.85, 0x2f8a5a, WHITE, WHITE); addSign(W, 'Surau', R.cx, 3.98, rect.z1 + 1.83, 0, 2.3, 0.56, { bg: '#1f6b4a', fg: '#ffe9a8', shell: P, hold: '' });
  B.box(0xd9cfb8, R.cx, 0, rect.z1 + 0.93, 4.2, 0.062, 1.8, 0, 0); B.box(DGREEN, R.cx, 0.062, rect.z1 + 0.7, 1.5, 0.02, 0.8, 0, 0); // paving, mat
  R.floor(0xece4d0);
  B.box(GREEN, R.cx, 0.035, R.cz, R.w - 2.2, 0.02, R.d - 2.2, 0, 0); for (const s of [-1, 1]) { B.box(GOLD, R.cx, 0.055, R.cz + s * (R.d / 2 - 1.35), R.w - 2.8, 0.01, 0.1, 0, 0); B.box(GOLD, R.cx + s * (R.w / 2 - 1.35), 0.055, R.cz, 0.1, 0.01, R.d - 2.8, 0, 0); }
  for (let z = rect.z0 + 2.2; z < rect.z1 - 1.8; z += 1.05) B.box(0xf5e6a8, R.cx, 0.055, z, R.w - 3.0, 0.008, 0.08, 0, 0);
  const mz = rect.z0 + t + 0.06;
  B.geo(archSlabGeo(1.8, 3.0, 0.1), DGREEN, R.cx, 0.03, mz); B.geo(archFrameGeo(1.8, 3.0, 0.2, 0.22), GOLD, R.cx, 0.23, mz + 0.05); B.geo(archSlabGeo(1.3, 2.4, 0.06), 0x2fa070, R.cx, 0.03, mz + 0.1);
  shelf(W, rect.x1 - t - 0.3, R.cz - 1.5, 3.2, 1.05, 0.5, 'z', -1, 2, { goods: [0x2f8f63, 0x8a1f2d, 0xe3b84a, 0x2f4a8f] });
  // shoe rack outside, clock, lamps, fans
  W.collide(R.cx + 3.6, 0, rect.z1 + 0.45, 2.4, 0.7, 0.45); for (const y of [0.12, 0.42, 0.72]) B.box(0x9a6a3f, R.cx + 3.6, y, rect.z1 + 0.45, 2.3, 0.05, 0.42); for (const s of [-1, 1]) B.box(DWOOD, R.cx + 3.6 + s * 1.17, 0, rect.z1 + 0.45, 0.07, 0.85, 0.44);
  for (let k = 0; k < 2; k++) for (let j = 0; j < 4; j++) for (const s of [-1, 1]) B.rbox([0xc94a44, 0x3a6cc4, 0xe8b830, 0x3a3f4a][(j + k) % 4], R.cx + 2.8 + j * 0.52 + s * 0.07, 0.17 + k * 0.3, rect.z1 + 0.47, 0.1, 0.08, 0.25, 0.025);
  clock(S, rect, t, 's', R.cx + 3.4, 3.1);
  for (const x of [-65, -59]) { hangLamp(W, S, x, R.cz + 1.6, H, { pool: 0 }); fan(W, S, x, R.cz - 1.8, H); }
  W.pool(R.cx, R.cz - 1, 6, 0.07, 0.8); W.pool(R.cx, R.cz + 2.5, 5, 0.07, 0.6);
  lamp(W, rect.x0 - 1.5, rect.z1 + 1, 1, 0, 3.6);
  pot(W, rect.x0 + 0.95, rect.z1 - 0.95, 0x3f9a46, 1.1, 1); pot(W, rect.x1 - 0.95, rect.z1 - 0.95, 0x3f9a46, 1.1, 1); for (const s of [-1, 1]) pot(W, R.cx + s * 2.3, rect.z1 + 1.35, 0xf6f1e4, 0.8);
}

// ---------------------------------------------------------------- Sekolah KAFA
function sekolah(W, p) {
  const BLUE = 0x2f66b8, R = makeRoom(W, 'sekolah', p, { wall: 0xfff0c4, plinth: 0.6, plinthCol: BLUE, H: 3.7, doorW: 1.9, doorH: 2.4, corner: 0xf0dda6, leaf: 0x3a78c9, leafGlass: 0xbfe0f0, beams: 4 });
  const { S, rect, t, H } = R, B = W.B, opt = { curtain: 0xf2cf6a };
  band(S.B, rect, H - 0.42, 0.16, 0.08, BLUE);
  winRow(W, S, rect, t, 'n', 4, 1.0, 1.6, 1.4, 0xf8f4ea, [{ u: 64, w: 7.4 }]);
  for (const side of ['w', 'e']) winRow(W, S, rect, t, side, 2, 1.0, 1.6, 1.4, 0xf8f4ea, [], opt);
  for (const u of [56.4, 59.8, 68.2, 71.6]) win(W, S, rect, t, 's', u, 1.0, 1.6, 1.4, 0xf8f4ea, opt);
  gableRoof(S, rect, H, 2.5, 0.8, 0xb85a3e, { wall: 0xfff0c4, vent: BLUE });
  R.floor(0xe8dfc6); for (let i = 0; i < 10; i++) B.box(0xdad0b3, rect.x0 + 1.2 + i * 2.18, 0.035, R.cz, 0.03, 0.006, R.d - 0.8, 0, 0); for (let i = 0; i < 6; i++) B.box(0xdad0b3, R.cx, 0.036, rect.z0 + 1.2 + i * 2.2, R.w - 0.8, 0.006, 0.03, 0, 0);
  // whiteboard on the north wall (no writing: the lesson uses it) with frame, tray, pens and duster
  const bz = rect.z0 + t + 0.04; B.box(0x8a6a4a, 64, 0.85, bz, 7.4, 1.75, 0.08); B.box(0xfafaf4, 64, 0.95, bz + 0.05, 7.1, 1.55, 0.03, 0, 0); B.box(0x8a6a4a, 64, 0.8, bz + 0.12, 7.0, 0.05, 0.16);
  for (const [i, c] of [[-1, 0xc94a44], [0, 0x3a6cc4], [1, 0x3a8f66]]) B.link(c, [63.4 + i * 0.35, 0.875, bz + 0.13], [63.55 + i * 0.35, 0.875, bz + 0.13], 0.018, 0.018, 6); B.rbox(0x4a4f58, 65.4, 0.85, bz + 0.12, 0.22, 0.07, 0.09, 0.015);
  // teacher desk + chair (west side so the board centre stays free)
  W.collide(58.6, 0, 3.4, 2.2, 0.78, 0.9); B.box(0xc9925a, 57.85, 0, 3.4, 0.6, 0.76, 0.84); for (let i = 0; i < 3; i++) { B.box(0xdba76a, 57.85, 0.06 + i * 0.235, 2.97, 0.5, 0.2, 0.04); B.box(0x4a4f58, 57.85, 0.15 + i * 0.235, 2.94, 0.16, 0.03, 0.03); } B.box(0xc9925a, 59.62, 0, 3.4, 0.08, 0.76, 0.8); B.box(0xb98550, 58.85, 0.3, 3.76, 1.46, 0.46, 0.04); B.rbox(0xdba76a, 58.6, 0.76, 3.4, 2.4, 0.06, 1.0, 0.02);
  B.box(0xffffff, 58.3, 0.82, 3.45, 0.32, 0.02, 0.22, 0.15, 0); for (let i = 0; i < 3; i++) B.box(BOOKS[i], 57.8, 0.82 + i * 0.055, 3.4, 0.34 - i * 0.02, 0.05, 0.25, 0.1 * i); B.cyl(0xf4efe2, 59.3, 0.82, 3.2, 0.055, 0.045, 0.1, 8); chair(W, 58.9, 2.45, 0x8a3b45, -1); W.collide(58.9, 0, 2.4, 0.5, 0.9, 0.5);
  for (const z of [6.7, 9.2, 11.7]) for (const x of [56.6, 59.3, 68.7, 71.4]) desk(W, x, z, 2.1);
  // shelf, pictures, clock, globe, bin
  shelf(W, rect.x0 + t + 0.3, 8.0, 2.6, 1.7, 0.5, 'z', 1, 4, {});
  picture(B, rect, t, 'e', 8, 1.7, 1.2, 0.95, [0xfff2c9, 0xe08a3c]); picture(B, rect, t, 'n', 58.6, 2.2, 1.5, 0.95, [0xffe0d0, 0xc94a44]); picture(B, rect, t, 'n', 69.4, 2.2, 1.5, 0.95, [0xd0f0e0, 0x3a6cc4]);
  clock(S, rect, t, 'n', 64, 3.05, 0.3);
  B.box(0x8a5f33, 73.9, 0, 5.2, 0.6, 0.7, 0.9); B.rbox(0xa9784a, 73.9, 0.7, 5.2, 0.7, 0.05, 1.0, 0.015); W.collide(73.9, 0, 5.2, 0.7, 1.2, 1.0); B.cyl(0x555f6e, 73.9, 0.75, 5.2, 0.05, 0.14, 0.1, 8); B.ball(0x4a8fd6, 73.9, 1.08, 5.2, 0.24, 0.24, 0.24, 2, 0); for (const [a, b, c, s] of [[-0.16, 0.08, 0.1, 0.12], [-0.13, -0.06, -0.12, 0.11], [-0.2, 0.02, -0.02, 0.09], [0.1, 0.12, 0.12, 0.12]]) B.ball(0x5fae5a, 73.9 + a, 1.08 + b, 5.2 + c, s, s, s, 1, 0);
  bin(W, 73.9, 14.0, 0x3a6cc4); pot(W, 54.1, 2.0, 0x3f9a46, 1.2, 1); pot(W, 73.9, 2.0, 0x3f9a46, 1.2, 1);
  for (const x of [58.5, 69.5]) for (const z of [4.4, 11]) { hangLamp(W, S, x, z, H, { drop: 0.36, r: 0.3, pool: 0 }); W.pool(x, z, 5, 0.07, 0.55); }
  for (const x of [58.5, 69.5]) fan(W, S, x, 7.7, H);
  // corridor along the front: tiled lean-to, posts, low rail, and the name board over the way in
  const z1 = rect.z1, zf = z1 + 2.45, P = porch(W, rect.x0, rect.x1, z1 - 0.3, zf + 0.2), x0 = rect.x0 + 0.1, x1 = rect.x1 - 0.1;
  B.box(0xcfc6b0, 64, 0, z1 + 1.32, R.w - 0.2, 0.065, 2.6, 0, 0); for (let i = 1; i < 11; i++) B.box(0xb9b09a, rect.x0 + i * 2, 0.065, z1 + 1.32, 0.03, 0.005, 2.5, 0, 0);
  for (const [a, b] of [[x0, 62.05], [65.95, x1]]) { const m = (a + b) / 2, l = b - a; P.R.slab(0x9a8a6a, [m, 2.74, zf + 0.25], [m, 3.2, z1 + 0.06], l, 0.07, 0); P.R.tiles(0xb85a3e, [a, 2.82, zf + 0.3], [b, 2.82, zf + 0.3], [b, 3.28, z1 + 0.06], [a, 3.28, z1 + 0.06]); P.R.box(CREAM, m, 2.66, zf + 0.3, l, 0.17, 0.06); P.R.box(BLUE, m, 2.52, zf, l, 0.14, 0.16); }
  for (const s of [-1, 1]) { const posts = [64 + s * 2.05, 64 + s * 5.4, 64 + s * 10.75]; for (const x of posts) { B.box(0xf6eed6, x, 0, zf, 0.24, 2.54, 0.24); B.box(BLUE, x, 0, zf, 0.32, 0.34, 0.32); B.box(BLUE, x, 2.36, zf, 0.32, 0.12, 0.32); W.collide(x, 0, zf, 0.3, 2.6, 0.3); }
    for (let i = 0; i < 2; i++) { const a = posts[i], b = posts[i + 1], m = (a + b) / 2, l = Math.abs(b - a) - 0.24; for (const y of [0.34, 0.84]) B.box(BLUE, m, y, zf, l, 0.07, 0.07); for (let k = 0, n = Math.round(l / 0.32); k < n; k++) B.box(0xf6eed6, m - l / 2 + l * (k + 0.5) / n, 0.41, zf, 0.05, 0.43, 0.05); W.collide(m, 0, zf, l, 0.95, 0.14); } }
  P.R.box(0xfff0c4, 64, 2.52, z1 + 1.24, 4.1, 0.12, 2.42, 0, 0.02); P.R.box(0xfff0c4, 64, 2.64, zf - 0.02, 4.34, 1.12, 0.26, 0, 0.01); P.R.box(BLUE, 64, 3.76, zf - 0.02, 4.56, 0.12, 0.4); P.R.prism(0xb85a3e, 64, 3.88, zf - 0.02, 4.5, 0.24, 0.42); // solid front above the entrance
  addSign(W, 'Sekolah KAFA', 64, 3.2, zf + 0.24, 0, 3.7, 0.68, { bg: '#2f66b8', fg: '#ffffff', shell: P, hold: '' });
  bench(W, 57.6, z1 + 0.62, 0, 0xc9925a); bench(W, 70.4, z1 + 0.62, 0, 0xc9925a); for (const x of [54.0, 74.0]) pot(W, x, z1 + 0.6, 0xe85d8a, 0.9);
  // notice board on the lawn (coloured paper only)
  const nx = 56.4, nz = 19.0; for (const s of [-1, 1]) B.box(DWOOD, nx + s * 1.12, 0, nz, 0.12, 2.19, 0.12); B.box(0x8a5a33, nx, 0.8, nz, 2.12, 1.15, 0.1); B.box(0xd9b98a, nx, 0.88, nz + 0.05, 1.96, 0.99, 0.05, 0, 0); B.slab(BLUE, [nx, 1.98, nz + 0.34], [nx, 2.2, nz], 2.7, 0.06); B.slab(BLUE, [nx, 1.98, nz - 0.34], [nx, 2.2, nz], 2.7, 0.06); W.collide(nx, 0, nz, 2.4, 2.1, 0.3);
  for (let i = 0; i < 7; i++) { const x = nx - 0.74 + (i % 4) * 0.48 + (i > 3 ? 0.2 : 0), y = 0.95 + (i > 3 ? 0 : 0.47); B.box([0xffffff, 0xfff2a8, 0xcfe8ff, 0xffd6df, 0xd8f5c8][i % 5], x, y, nz + 0.075, 0.36, 0.38, 0.03, 0, 0); B.box(BOOKS[i % 8], x, y + 0.27, nz + 0.085, 0.26, 0.05, 0.03, 0, 0); }
  flagPole(W, 77.5, 17.5, 0); W.pool(64, 17.2, 4, 0.06, 0.6); lamp(W, 54.6, 19, 0, 1, 3.6);
}

// ---------------------------------------------------------------- Perpustakaan
function perpustakaan(W, p) {
  const SL = 0x5a6f8f, R = makeRoom(W, 'perpustakaan', p, { wall: 0xf3e2c4, plinth: 0.6, plinthCol: SL, H: 3.9, doorW: 1.9, doorH: 2.5, corner: 0xe2cda4, leaf: 0x7a4a2a, leafGlass: 0xc9dfe8, beam: 0xb98a5a, beams: 4 });
  const { S, rect, t, H } = R, B = W.B, opt = { inner: false };
  band(S.B, rect, H - 0.42, 0.16, 0.08, SL);
  winRow(W, S, rect, t, 'n', 4, 1.3, 1.4, 1.6, 0xf8f4ea, [], opt);
  for (const side of ['w', 'e']) for (const [z, o] of [[-42.8, opt], [-38, opt], [-33.2, { curtain: 0x7fa8c9 }]]) win(W, S, rect, t, side, z, 1.3, 1.2, 1.6, 0xf8f4ea, o);
  for (const u of [57.4, 60.4, 67.6, 70.6]) win(W, S, rect, t, 's', u, 1.3, 1.4, 1.6, 0xf8f4ea, { curtain: 0x7fa8c9 });
  gableRoof(S, rect, H, 2.7, 0.8, 0x4f6d8f, { wall: 0xf3e2c4, vent: SL });
  const P = portico(W, 64, rect.z1, rect.z1 + 1.75, 4.12, 2.0, 0x4f6d8f, WHITE, WHITE); addSign(W, 'Perpustakaan', 64, 3.98, rect.z1 + 1.83, 0, 3.5, 0.66, { bg: '#3a5272', fg: '#fff0c8', shell: P, hold: '' });
  B.box(0xd3c8b0, 64, 0, rect.z1 + 0.93, 4.4, 0.062, 1.8, 0, 0); B.box(SL, 64, 0.062, rect.z1 + 0.65, 1.6, 0.02, 0.8, 0, 0);
  R.floor(0xc9a06a); boards(B, R, 0xb08850, 16);
  rug(B, 64, -33.6, 5.6, 2.9, 0x8a4a62, 0xe8c36a);
  // wall shelves (north, west, east), two double shelves standing free
  const sx0 = rect.x0 + t + 0.32, sx1 = rect.x1 - t - 0.32, sz0 = rect.z0 + t + 0.32;
  shelf(W, R.cx, sz0, 15.6, 2.7, 0.5, 'x', 1, 6);
  shelf(W, sx0, R.cz - 1.55, 7.6, 2.7, 0.5, 'z', 1, 6, { seed: 5 }); shelf(W, sx1, R.cz - 1.55, 7.6, 2.7, 0.5, 'z', -1, 6, { seed: 9 });
  for (const x of [58.9, 69.1]) { shelf(W, x - 0.25, -39.4, 5.2, 1.9, 0.44, 'z', -1, 4, { seed: 2, solid: false }); shelf(W, x + 0.25, -39.4, 5.2, 1.9, 0.44, 'z', 1, 4, { seed: 7, solid: false }); W.collide(x, 0, -39.4, 1.0, 2.0, 5.2); }
  // counter (librarian side behind, z < -37.8): panelled front, lamp, books, screen
  W.collide(64, 0, -37.4, 5.2, 1.05, 0.8); B.box(0x7a4a2a, 64, 0.08, -37.4, 5.2, 0.97, 0.76); B.box(0x4d2f1a, 64, 0, -37.4, 5.0, 0.08, 0.68); B.rbox(0xc9925a, 64, 1.05, -37.4, 5.5, 0.08, 1.0, 0.025); for (let i = 0; i < 5; i++) { B.box(0x92592f, 62 + i, 0.2, -37.01, 0.82, 0.72, 0.03); B.box(0xa66a3a, 62 + i, 0.32, -36.99, 0.58, 0.48, 0.03); }
  B.cyl(0x3a424e, 62.8, 1.13, -37.5, 0.13, 0.15, 0.03, 10); B.box(0x3a424e, 62.8, 1.15, -37.5, 0.05, 0.16, 0.04); B.rbox(0x2a323d, 62.8, 1.27, -37.5, 0.74, 0.46, 0.05, 0.015); B.box(0x7fb6d6, 62.8, 1.31, -37.53, 0.66, 0.38, 0.03, 0, 0); B.box(0xe4e4e0, 62.8, 1.13, -37.78, 0.5, 0.025, 0.17);
  for (let i = 0; i < 5; i++) B.box(BOOKS[i], 65.3 + (i % 2) * 0.03, 1.13 + i * 0.06, -37.4, 0.36 - i * 0.02, 0.055, 0.27, 0.12 * i); B.cyl(0x3a8f66, 64.4, 1.13, -37.3, 0.07, 0.06, 0.12, 8); B.cyl(0xe3b84a, 66.2, 1.13, -37.5, 0.1, 0.12, 0.03, 10); B.cyl(0xe3b84a, 66.2, 1.16, -37.5, 0.015, 0.015, 0.3, 5); B.cyl(0x2f8f63, 66.2, 1.42, -37.5, 0.08, 0.2, 0.14, 10);
  // returns cart behind the counter
  W.collide(64, 0, -38.7, 1.7, 0.9, 0.6); for (const y of [0.18, 0.55, 0.9]) B.box(0x8a5a33, 64, y, -38.7, 1.63, 0.04, 0.53); for (const a of [-1, 1]) for (const b of [-1, 1]) { B.box(0x5e3d24, 64 + a * 0.77, 0.1, -38.7 + b * 0.22, 0.05, 0.94, 0.05); B.ball(0x2a2f38, 64 + a * 0.77, 0.055, -38.7 + b * 0.22, 0.055, 0.055, 0.055, 0); } for (let i = 0; i < 9; i++) { B.box(BOOKS[i % 8], 63.36 + i * 0.13, 0.22, -38.7, 0.1, 0.26, 0.3); B.box(BOOKS[(i + 3) % 8], 63.5 + i * 0.12, 0.59, -38.7, 0.1, 0.24, 0.3); }
  // reading tables + chairs, bean bags
  for (const x of [59.5, 68.5]) {
    B.rbox(0xd9a86c, x, 0.72, -33.2, 2.4, 0.07, 1.2, 0.02); B.box(0xb98550, x, 0.62, -33.2, 2.1, 0.1, 0.9); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(DWOOD, x + sx * 1.04, 0, -33.2 + sz * 0.46, 0.08, 0.72, 0.08);
    W.collide(x, 0, -33.2, 2.6, 0.9, 2.2); for (const sx of [-0.62, 0.62]) { chair(W, x + sx, -34.0, 0x3a8f66, -1, DWOOD); chair(W, x + sx, -32.4, 0xe0a848, 1, DWOOD); }
    for (const s of [-1, 1]) B.box(0xfdfaf0, x - 0.5 + s * 0.13, 0.79, -33.2, 0.25, 0.03, 0.34, 0, 0.01); B.box(0xc94a44, x - 0.5, 0.785, -33.2, 0.56, 0.012, 0.38); for (let i = 0; i < 3; i++) B.box(BOOKS[(i * 3 + 1) % 8], x + 0.55, 0.79 + i * 0.055, -33.3, 0.34, 0.05, 0.25, i * 0.2);
  }
  for (const [x, z, c] of [[57.0, -31.9, 0xd9688f], [71.0, -31.9, 0xe8b830]]) { B.ball(c, x, 0.26, z, 0.52, 0.28, 0.48, 2, 0.02); B.ball(pale(c, 0.1), x, 0.5, z + 0.18, 0.36, 0.26, 0.26, 2, 0.02); W.collide(x, 0, z, 0.9, 0.6, 0.9); }
  pot(W, rect.x0 + 0.85, -35.2, 0x3f9a46, 1.2, 1); pot(W, rect.x1 - 0.85, -35.2, 0x3f9a46, 1.2, 1);
  clock(S, rect, t, 's', 64, 3.25);
  for (const x of [59.5, 68.5]) { hangLamp(W, S, x, R.cz + 4.6, H, { drop: 0.5, r: 0.32, pool: 6, glow: 0.7 }); hangLamp(W, S, x, R.cz - 3.4, H, { drop: 0.36, r: 0.3, pool: 5, glow: 0.5 }); fan(W, S, x, R.cz + 1.4, H); }
  lamp(W, 59, -28.8, 0, 1, 3.6); bench(W, 70, -29, 0);
}

// ---------------------------------------------------------------- Kedai Baju
function kedaiBaju(W, p) {
  const TEAL = 0x2f8f8a, R = makeRoom(W, 'kedai', p, { wall: 0xe4f1ec, plinth: 0.5, plinthCol: TEAL, H: 3.6, doorW: 1.9, doorH: 2.4, corner: 0xc9e2dc, leaf: 0xf4efe2, leafGlass: 0x9cc7d8, beam: 0xcfe4de });
  const { S, rect, t, H } = R, B = W.B, CLOTH = [0xd05566, 0x3a6cc4, 0xe8b830, 0x3a8f66, 0xfaf6ea, 0xd9688f, 0x8457b8];
  for (const u of [-88.4, -79.6]) win(W, S, rect, t, 's', u, 0.6, 2.9, 1.8, 0xf8f4ea);
  winRow(W, S, rect, t, 'n', 3, 1.4, 1.4, 1.1, 0xf8f4ea, [], { inner: false }); for (const side of ['w', 'e']) winRow(W, S, rect, t, side, 2, 1.4, 1.2, 1.1, 0xf8f4ea);
  // shop-house front: flat roof behind a parapet with a cornice, name board on top
  S.R.box(TEAL, R.cx, H, R.cz, R.w + 0.5, 0.28, R.d + 0.5); const pr = { x0: rect.x0 + 0.1, x1: rect.x1 - 0.1, z0: rect.z0 + 0.1, z1: rect.z1 - 0.1 }; for (const s of ['n', 's', 'e', 'w']) { const X = s === 'n' || s === 's'; wallBox(S.R, pr, s, 0xf4efe2, X ? R.cx : R.cz, H + 0.28, 0, X ? R.w : R.d - 0.4, 0.6, 0.2, 0); wallBox(S.R, pr, s, TEAL, X ? R.cx : R.cz, H + 0.88, 0, X ? R.w + 0.16 : R.d - 0.52, 0.1, 0.36, 0); }
  S.R.box(0xe4f1ec, R.cx, H + 0.98, rect.z1 - 0.1, 5.4, 0.62, 0.2, 0, 0.01); S.R.box(TEAL, R.cx, H + 1.6, rect.z1 - 0.1, 5.6, 0.12, 0.36); for (const s of [-1, 1]) { S.R.box(TEAL, R.cx + s * 2.8, H + 0.98, rect.z1 - 0.1, 0.22, 0.86, 0.32); S.R.ball(GOLD, R.cx + s * 2.8, H + 1.95, rect.z1 - 0.1, 0.13, 0.13, 0.13, 1); }
  addSign(W, 'Kedai Baju', R.cx, H + 0.98, rect.z1 + 0.16, 0, 4.4, 0.9, { bg: '#c94a5a', fg: '#fff6dc', shell: S, reach: 0.04 });
  S.R.box(0xd9dcd8, R.cx + 4, H + 0.28, R.cz - 2.4, 1.1, 0.7, 0.8); S.R.cyl(0x4a5260, R.cx + 4, H + 0.98, R.cz - 2.4, 0.3, 0.32, 0.06, 12); S.R.cyl(0xb8c4c9, R.cx - 4, H + 0.28, R.cz - 2.4, 0.6, 0.6, 1.0, 12); S.R.cyl(0x98a6ac, R.cx - 4, H + 1.28, R.cz - 2.4, 0.2, 0.64, 0.16, 12);
  awning(W, S, rect.x0 + 0.25, rect.x1 - 0.25, rect.z1, 3.25, 2.72, 1.55, 0xd05566, 0xfaf6ea); B.box(0xd3c8b0, R.cx, 0, rect.z1 + 0.82, R.w - 0.3, 0.06, 1.6, 0, 0); for (let i = 1; i < 9; i++) B.box(0xbdb298, rect.x0 + i * R.w / 9, 0.06, rect.z1 + 0.82, 0.03, 0.005, 1.5, 0, 0);
  R.floor(0xe9d8b8); for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) B.box(0xdac49c, R.cx + (i - 3) * 1.9, 0.035, R.cz + (j - 2) * 1.86, 1.9, 0.006, 1.86, 0, 0);
  // counter + cubbies with folded clothes
  W.collide(-84, 0, 8.9, 4.4, 1.0, 0.8); B.box(0x8a5f33, -84, 0.08, 8.9, 4.4, 0.92, 0.76); B.box(0x5e3d24, -84, 0, 8.9, 4.2, 0.08, 0.66); B.rbox(0xf0e0c0, -84, 1.0, 8.9, 4.65, 0.07, 0.98, 0.025); for (let i = 0; i < 4; i++) B.box(0xa87844, -85.6 + i * 1.07, 0.2, 9.29, 0.9, 0.66, 0.03);
  B.rbox(TEAL, -83.0, 1.07, 8.9, 0.5, 0.2, 0.42, 0.03); B.slab(0x2a323d, [-83.0, 1.25, 8.92], [-83.0, 1.46, 8.76], 0.42, 0.04); B.box(0xd9688f, -85.3, 1.07, 8.9, 0.42, 0.07, 0.32, 0.2); B.box(0xe8b830, -85.3, 1.14, 8.9, 0.38, 0.07, 0.3, 0.1); B.cyl(0xb5623f, -82.1, 1.07, 8.9, 0.09, 0.07, 0.14, 8); B.ball(0x3f9a46, -82.1, 1.3, 8.9, 0.13, 0.12, 0.13, 1);
  shelf(W, R.cx, rect.z0 + t + 0.3, 9.6, 2.5, 0.5, 'x', 1, 5, { goods: CLOTH, kind: 'cloth' });
  // hanging racks (west + east): shirts with sleeves on hangers
  for (const sx of [-1, 1]) for (const z of [9.4, 12.2, 15.0]) {
    const x = R.cx + sx * 5.2; B.link(0x59626e, [x, 1.58, z - 1.02], [x, 1.58, z + 1.02], 0.025, 0.025, 6); for (const e of [-1, 1]) { B.box(0x59626e, x, 0.05, z + e, 0.045, 1.53, 0.045); B.box(0x3a424e, x, 0, z + e, 0.5, 0.05, 0.07); }
    for (let k = 0; k < 7; k++) { const c = CLOTH[(k + (z * 3 | 0)) % 7], q = z - 0.78 + k * 0.26; B.box(c, x, 0.78, q, 0.42, 0.62, 0.09); B.slab(dark(c, 0.92), [x - 0.15, 1.38, q], [x - 0.36, 1.02, q], 0.06, 0.13, 0.02); B.slab(dark(c, 0.92), [x + 0.15, 1.38, q], [x + 0.36, 1.02, q], 0.06, 0.13, 0.02); B.box(0xc9925a, x, 1.4, q, 0.34, 0.03, 0.03); B.box(0x8a929c, x, 1.43, q, 0.015, 0.14, 0.015); }
    W.collide(x, 0, z, 0.6, 1.6, 2.2);
  }
  // display table with stacks, a rug
  W.collide(R.cx + 2.9, 0, 13.8, 2.5, 0.8, 1.2); B.rbox(0xc9925a, R.cx + 2.9, 0.72, 13.8, 2.6, 0.08, 1.3, 0.02); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(DWOOD, R.cx + 2.9 + a * 1.15, 0, 13.8 + b * 0.5, 0.09, 0.72, 0.09); B.box(0xb98550, R.cx + 2.9, 0.25, 13.8, 2.2, 0.04, 0.95);
  for (let k = 0; k < 4; k++) for (let q = 0; q < 3 + k % 2; q++) B.rbox(CLOTH[(k * 2 + q) % 7], R.cx + 2.0 + k * 0.6, 0.8 + q * 0.075, 13.8, 0.48 - q * 0.02, 0.07, 0.6, 0.02); for (let k = 0; k < 3; k++) B.rbox([0xf4efe2, 0xd05566, 0x3a6cc4][k], R.cx + 2.2 + k * 0.7, 0.29, 13.8, 0.55, 0.26, 0.6, 0.02);
  rug(B, R.cx - 0.6, 12.6, 3.0, 1.8, 0x3a7f78, 0xf2dfae, 0.041, 2);
  // two dress forms in the front windows (plain, no faces)
  for (const [x, c] of [[-88.4, 0xd05566], [-79.6, 0x3a6cc4]]) { B.cyl(0x59626e, x, 0, 15.8, 0.05, 0.26, 0.07, 10); B.cyl(0x59626e, x, 0.05, 15.8, 0.03, 0.03, 0.75, 6); B.cyl(c, x, 0.72, 15.8, 0.24, 0.3, 0.42, 10); B.cyl(c, x, 1.14, 15.8, 0.17, 0.24, 0.32, 10); for (const s of [-1, 1]) B.link(c, [x + s * 0.17, 1.4, 15.8], [x + s * 0.33, 1.02, 15.8], 0.085, 0.07, 7); B.cyl(0xe8d3b8, x, 1.45, 15.8, 0.05, 0.07, 0.12, 8); B.ball(0xe8d3b8, x, 1.7, 15.8, 0.13, 0.16, 0.14, 2, 0); W.collide(x, 0, 15.8, 0.6, 1.8, 0.6); }
  // fitting room corner: rail and curtain folds, two walls of cloth
  const fx = rect.x1 - t - 1.7, fz = rect.z1 - t - 1.7; for (const [a, b] of [[[fx, fz], [rect.x1 - t, fz]], [[fx, fz], [fx, rect.z1 - t]]]) { B.link(0xb8a070, [a[0], 2.25, a[1]], [b[0], 2.25, b[1]], 0.025, 0.025, 6); for (let i = 0; i < 8; i++) { const q = (i + 0.5) / 8; B.cyl(i % 2 ? 0x8457b8 : 0x9468c6, a[0] + (b[0] - a[0]) * q, 0.12, a[1] + (b[1] - a[1]) * q, 0.09, 0.115, 2.1, 6); } } W.collide(rect.x1 - t - 0.85, 0, rect.z1 - t - 0.85, 1.9, 2.2, 1.9);
  pot(W, rect.x0 + 0.9, 7.9, 0x3f9a46, 1.1, 1); for (const s of [-1, 1]) pot(W, R.cx + s * 2.5, rect.z1 + 0.5, s < 0 ? 0xe85d8a : 0xffd23f, 0.85);
  for (const x of [-88, -80]) { hangLamp(W, S, x, R.cz - 1.4, H, { pool: 0 }); W.pool(x, R.cz, 5, 0.07, 0.8); } hangLamp(W, S, -84, R.cz + 2.6, H, { pool: 0 }); fan(W, S, -84, R.cz - 0.3, H);
  lamp(W, -92.4, 19.2, 1, 0, 3.6);
}

// ---------------------------------------------------------------- Kedai Runcit
function kedaiRuncit(W, p) {
  const RED = 0xc94a5a, R = makeRoom(W, 'kedaiRuncit', p, { wall: 0xffe9b8, plinth: 0.5, plinthCol: RED, H: 3.3, doorW: 1.8, doorH: 2.3, t: 0.3, corner: 0xf0d596, leaf: 0x3f7f6a, beam: 0xd9b87a, beams: 2 });
  const { S, rect, t, H } = R, B = W.B, GOODS = [0xd05566, 0xe8b830, 0x3a8f66, 0x3a6cc4, 0xe08a3c, 0xf4efe2];
  for (const u of [-27.5, -20.5]) win(W, S, rect, t, 's', u, 1.0, 1.6, 1.2, 0xf8f4ea);
  winRow(W, S, rect, t, 'n', 2, 1.4, 1.4, 1.0, 0xf8f4ea, [], { inner: false }); for (const side of ['w', 'e']) win(W, S, rect, t, side, 2.2, 1.3, 1.2, 1.0, 0xf8f4ea, { shutter: 0x3f7f6a });
  gableRoof(S, rect, H, 1.9, 0.7, 0x3f7f6a, { wall: 0xffe9b8, vent: RED });
  addSign(W, 'Kedai Runcit', R.cx, 2.7, rect.z1 + 1.7, 0, 3.4, 0.7, { bg: '#c94a5a', fg: '#fff6dc', shell: S, hold: '' }); for (const k of [-1.2, 1.2]) S.R.box(0x4a5260, R.cx + k, 2.08, rect.z1 + 1.55, 0.07, 0.8, 0.07); W.collide(R.cx, 2.25, rect.z1 + 1.65, 3.6, 0.9, 0.3); // on the front rail of the awning, clear of the eave; the camera must not slip behind it
  R.floor(0xe6dcc3); boards(B, R, 0xd3c6a4, 9);
  awning(W, S, rect.x0 + 0.2, rect.x1 - 0.2, rect.z1 + 0.36, 2.52, 2.2, 1.25, 0x3f9a5a, 0xfaf6ea, { step: 0.6 });
  B.box(0xd3c8b0, R.cx, 0, rect.z1 + 0.82, R.w - 0.2, 0.06, 1.6, 0, 0);
  shelf(W, R.cx, rect.z0 + t + 0.3, 8.4, 2.4, 0.5, 'x', 1, 5, { goods: GOODS, kind: 'goods' });
  shelf(W, rect.x0 + t + 0.32, R.cz + 1.05, 3.0, 1.9, 0.5, 'z', 1, 4, { goods: GOODS, seed: 3, kind: 'goods' });
  // counter with till and sweet jars in front of the shopkeeper, freezer by the east wall
  W.collide(-25.3, 0, 3.5, 2.6, 1.0, 0.7); B.box(0x8a5f33, -25.3, 0.07, 3.5, 2.6, 0.9, 0.66); B.box(0x5e3d24, -25.3, 0, 3.5, 2.4, 0.07, 0.56); B.rbox(0xf0e0c0, -25.3, 0.97, 3.5, 2.8, 0.07, 0.84, 0.025); for (let i = 0; i < 3; i++) B.box(0xa87844, -26.15 + i * 0.85, 0.18, 3.84, 0.7, 0.66, 0.03);
  B.rbox(0x59626e, -26.2, 1.04, 3.5, 0.42, 0.16, 0.36, 0.03); B.slab(0x8fd0e4, [-26.2, 1.17, 3.55], [-26.2, 1.36, 3.42], 0.32, 0.03); for (let i = 0; i < 3; i++) { const x = -25.3 + i * 0.36; B.cyl(0xd6eaf0, x, 1.04, 3.5, 0.12, 0.12, 0.22, 10); B.cyl([0xd05566, 0xe8b830, 0x3a8f66][i], x, 1.045, 3.5, 0.129, 0.129, 0.14, 10); B.cyl(0xc94a44, x, 1.26, 3.5, 0.13, 0.13, 0.05, 10); }
  W.collide(-19.75, 0, 4.4, 0.85, 0.95, 2.2); B.rbox(0xeef4f6, -19.75, 0.05, 4.4, 0.8, 0.8, 2.1, 0.04); B.box(0x4a5260, -19.75, 0, 4.4, 0.7, 0.06, 2.0); B.rbox(0x9fd4e6, -19.75, 0.85, 4.4, 0.76, 0.05, 2.0, 0.02); B.box(0xd05566, -20.17, 0.42, 4.4, 0.03, 0.18, 2.0, 0, 0); for (let i = 0; i < 6; i++) B.box(GOODS[i], -19.75 + (i % 2 ? 0.17 : -0.17), 0.88, 3.7 + i * 0.28, 0.24, 0.03, 0.2, 0, 0);
  // drinks fridge, sacks of rice
  W.collide(-28.15, 0, 7.05, 0.85, 1.95, 0.8); B.rbox(0xe4ecef, -28.2, 0, 7.1, 0.8, 1.95, 0.8, 0.04); B.box(0x3a4a55, -27.8, 0.2, 7.1, 0.04, 1.5, 0.66, 0, 0); for (let r = 0; r < 4; r++) { B.box(0xe4ecef, -27.785, 0.26 + r * 0.36, 7.1, 0.03, 0.03, 0.62, 0, 0); for (let i = 0; i < 4; i++) B.box(GOODS[(i + r * 2) % 6], -27.78, 0.3 + r * 0.36, 6.88 + i * 0.15, 0.04, 0.24, 0.09, 0, 0); } B.box(0x8a929c, -27.76, 0.75, 6.83, 0.05, 0.5, 0.04);
  for (const [x, z, y] of [[-20.0, 6.4, 0], [-20.0, 7.0, 0], [-20.02, 6.7, 0.3]]) B.rbox(0xe9dcc0, x, y, z, 0.7, 0.3, 0.52, 0.09); B.box(0x3a8f66, -20.02, 0.601, 6.7, 0.4, 0.01, 0.26, 0, 0); W.collide(-20, 0, 6.7, 0.8, 0.6, 1.1);
  // outside: fruit on a stepped stand, brooms, drink crates, gas bottle
  for (let r = 0; r < 2; r++) { const z = rect.z1 + 0.42 + (1 - r) * 0.5; W.B.box(0x7a5233, -27.4, 0, z, 2.7, 0.22 + r * 0.26, 0.48); for (let i = 0; i < 4; i++) crate(W, -28.4 + i * 0.66, z, 0xc99a5e, 0.5, 0.22 + r * 0.26, 0, [0xf2a31a, 0xd8403a, 0x7ab648, 0xe8c83a, 0x8a4a9a, 0xf2a31a, 0xc9d65a, 0xd8703a][i + r * 4]); } W.collide(-27.4, 0, rect.z1 + 0.67, 2.7, 0.6, 1.0);
  for (let i = 0; i < 2; i++) crate(W, -21.6, rect.z1 + 0.5, i ? 0x3a6cc4 : 0xc94a44, 0.56, i * 0.37, i * 0.12); B.cyl(0x3a8f66, -20.7, 0, rect.z1 + 0.45, 0.2, 0.2, 0.55, 12); B.cyl(0x2f7a55, -20.7, 0.55, rect.z1 + 0.45, 0.09, 0.19, 0.1, 12); B.cyl(0x8a929c, -20.7, 0.65, rect.z1 + 0.45, 0.11, 0.11, 0.09, 8); W.collide(-20.7, 0, rect.z1 + 0.45, 0.4, 0.7, 0.4);
  for (let i = 0; i < 2; i++) { const x = -19.85 + i * 0.3; B.link(0xc9a06a, [x, 0.25, rect.z1 + 0.42], [x, 1.5, rect.z1 + 0.12], 0.018, 0.018, 5); B.cyl(i ? 0xe8b830 : 0xd05566, x, 0, rect.z1 + 0.44, 0.05, 0.13, 0.3, 7); }
  for (let i = 0; i < 6; i++) B.link(0xf0cf3a, [-26.5 + (i % 3) * 0.07, 2.12 - Math.floor(i / 3) * 0.16, rect.z1 + 1.45], [-26.56 + (i % 3) * 0.13, 1.94 - Math.floor(i / 3) * 0.16, rect.z1 + 1.5], 0.035, 0.02, 5); B.box(0x6b4a2f, -26.43, 1.82, rect.z1 + 1.45, 0.03, 0.4, 0.03); // bananas under the awning
  for (const x of [-26.2, -21.8]) { hangLamp(W, S, x, R.cz + 0.8, H, { drop: 0.36, r: 0.24, pool: 4.5 }); } fan(W, S, -24, R.cz + 1.6, H, 0.75);
}

// ---------------------------------------------------------------- Balai Raya (open pavilion)
function balai(W, p, P) {
  const B = W.B, [cx, cz] = p.c, x0 = cx - 5, x1 = cx + 5, z0 = cz - 5, z1 = cz + 5, TIM = 0x8a5a33, ROOF = 0xb85a3e;
  W.reserve(cx, cz, 10, 10, 2);
  const S = createShell(W, 'balai', { x0, x1, z0, z1 }); S.open = true;
  B.box(0xbfb59c, cx, 0, cz, 11.2, 0.045, 11.2, 0, 0); B.box(0xd9cfb4, cx, 0, cz, 10.4, 0.07, 10.4, 0, 0); B.box(0xc9a66b, cx, 0.07, cz, 9.8, 0.015, 9.8, 0, 0); for (let i = 1; i < 14; i++) B.box(0xb08d54, x0 + 0.1 + i * 0.7, 0.085, cz, 0.03, 0.004, 9.8, 0, 0);
  for (const [x, z] of [[x0 + 0.3, z0 + 0.3], [x1 - 0.3, z0 + 0.3], [x0 + 0.3, z1 - 0.3], [x1 - 0.3, z1 - 0.3], [cx, z0 + 0.3], [x0 + 0.3, cz], [x1 - 0.3, cz]]) {
    B.box(TIM, x, 0.4, z, 0.36, 3.0, 0.36); B.box(0xd9cfb4, x, 0, z, 0.62, 0.36, 0.62); B.box(0xc9923a, x, 0.36, z, 0.48, 0.1, 0.48); B.box(0xc9923a, x, 2.72, z, 0.44, 0.1, 0.44); W.collide(x, 0, z, 0.45, 3.4, 0.45);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ex = x + a * 0.7, ez = z + b * 0.7; if (ex > x0 && ex < x1 && ez > z0 && ez < z1 && (Math.abs(ex - x0 - 0.3) < 0.1 || Math.abs(ex - x1 + 0.3) < 0.1 || Math.abs(ez - z0 - 0.3) < 0.1 || Math.abs(ez - z1 + 0.3) < 0.1)) S.R.link(TIM, [x + a * 0.15, 2.85, z + b * 0.15], [ex, 3.42, ez], 0.06, 0.06, 5); }
  }
  // roof: beams, wide lower tier, clerestory, upper tier
  for (const s of [-1, 1]) { S.R.box(TIM, cx, 3.4, cz + s * 4.7, 10.2, 0.26, 0.3); S.R.box(TIM, cx + s * 4.7, 3.4, cz, 0.3, 0.26, 9.1); S.R.box(dark(TIM), cx + s * 1.7, 3.42, cz, 0.2, 0.22, 9.1); }
  S.R.hip(ROOF, cx, 3.66, cz, 12.4, 2.3, 12.4, { board: 0xe6d3a8, ridge: 0 });
  S.R.box(0xe6d3a8, cx, 5.0, cz, 3.0, 0.95, 3.0, 0, 0.01); for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) { S.R.box(TIM, cx + i * 0.9, 5.45, cz + s * 1.52, 0.6, 0.34, 0.08); S.R.box(TIM, cx + s * 1.52, 5.45, cz + i * 0.9, 0.08, 0.34, 0.6); }
  S.R.hip(ROOF, cx, 5.92, cz, 4.9, 1.5, 4.9, { board: 0xe6d3a8, ridge: 0 }); S.R.cyl(GOLD, cx, 7.4, cz, 0.03, 0.12, 0.55, 6); S.R.ball(GOLD, cx, 7.62, cz, 0.17, 0.14, 0.17, 1);
  for (let i = 0; i < 24; i++) for (const s of [-1, 1]) { const u = -5.95 + i * 0.5175; S.R.box(i % 2 ? 0xe6d3a8 : 0xd2b27a, cx + u, 3.5, cz + s * 6.17, 0.4, 0.17, 0.05); S.R.box(i % 2 ? 0xe6d3a8 : 0xd2b27a, cx + s * 6.17, 3.5, cz + u, 0.05, 0.17, 0.4); } // cut-out eave trim
  // low wall at the back (north), rails west and east behind the benches
  W.collide(cx, 0, z0 + 0.15, 9.0, 0.9, 0.3); B.box(0xe6dcc0, cx, 0, z0 + 0.15, 9.0, 0.82, 0.24); B.rbox(TIM, cx, 0.82, z0 + 0.15, 9.1, 0.09, 0.36, 0.02); for (let i = 0; i < 8; i++) if (i !== 3 && i !== 4) B.box(0xcdb98c, cx - 3.9 + i * 1.114, 0.2, z0 + 0.28, 0.86, 0.44, 0.03);
  bench(W, x0 + 1.0, cz + 1.5, Math.PI / 2, 0xc9a66b); bench(W, x1 - 1.0, cz + 1.5, -Math.PI / 2, 0xc9a66b);
  // notice board (papan kenyataan) in front of the player stand point (18,10): faces south
  const bz = P.balaiPapan[1] - 1.25;
  for (const s of [-1, 1]) { B.box(DWOOD, cx + s * 1.84, 0, bz, 0.14, 2.72, 0.16); B.box(DWOOD, cx + s * 1.84, 0, bz, 0.22, 0.1, 0.7); }
  B.box(TIM, cx, 0.95, bz, 3.54, 1.62, 0.12); B.box(0xc9a06a, cx, 1.04, bz + 0.05, 3.36, 1.44, 0.05, 0, 0.01); for (const s of [-1, 1]) B.slab(ROOF, [cx, 2.58, bz + s * 0.36], [cx, 2.82, bz], 4.3, 0.07);
  const pcols = [0xffffff, 0xfff2a8, 0xffd6df, 0xcfe8ff, 0xd8f5c8];
  for (let i = 0; i < 9; i++) { const x = cx - 1.32 + (i % 5) * 0.66 + (i > 4 ? 0.33 : 0), y = 1.12 + (i > 4 ? 0 : 0.7) + ((i * 7) % 3) * 0.03; B.box(pcols[i % 5], x, y, bz + 0.075, 0.48, 0.52, 0.03, 0, 0); B.box(BOOKS[i % 8], x, y + 0.38, bz + 0.085, 0.36, 0.07, 0.03, 0, 0); for (let q = 0; q < 3; q++) B.box(0xb9bec6, x, y + 0.08 + q * 0.09, bz + 0.082, 0.34 - q * 0.06, 0.025, 0.03, 0, 0); B.ball(0xc94a44, x, y + 0.48, bz + 0.1, 0.025, 0.025, 0.025, 0, 0); }
  W.collide(cx, 0, bz, 3.9, 2.7, 0.3);
  // table (the congkak board lies on it, top at 0.7) with stools, mat, water jar
  W.collide(cx - 2.6, 0, cz + 2.0, 1.6, 0.7, 1.0); B.rbox(WOOD, cx - 2.6, 0.63, cz + 2.0, 1.6, 0.07, 1.0, 0.02); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(DWOOD, cx - 2.6 + a * 0.68, 0, cz + 2.0 + b * 0.38, 0.09, 0.63, 0.09); for (const dz of [-0.9, 0.9]) { B.cyl(0xc9925a, cx - 2.6, 0, cz + 2.0 + dz, 0.19, 0.23, 0.36, 9); B.cyl(0xdba76a, cx - 2.6, 0.36, cz + 2.0 + dz, 0.26, 0.26, 0.05, 10); }
  rug(B, cx + 2.4, cz + 2.0, 2.4, 2.6, 0x8a4a62, 0xe8c36a, 0.085, 2); pot(W, x0 + 0.95, z0 + 0.95, 0x3f9a46, 1.1, 1); pot(W, x1 - 0.95, z0 + 0.95, 0x3f9a46, 1.1, 1);
  addSign(W, 'Balai Raya', cx, 2.92, z1 + 0.02, 0, 3.4, 0.7, { bg: '#7a4527', fg: '#fff0c8', shell: S });
  for (const x of [cx - 1.7, cx + 1.7]) hangLamp(W, S, x, cz + 0.9, 3.42, { drop: 0.5, r: 0.28, pool: 5 });
  lamp(W, x0 - 1.4, z1 + 1.2, 1, 0, 3.6); lamp(W, x1 + 1.4, z1 + 1.2, -1, 0, 3.6);
}

// ---------------------------------------------------------------- Rumah Saya
function rumahSaya(W, p) {
  const TIM = 0x7a5233, R = makeRoom(W, 'rumahSaya', p, { wall: 0xd9ab6c, plinth: 0.5, plinthCol: 0x4d3420, H: 3.2, doorW: 1.7, doorH: 2.35, t: 0.3, corner: 0x8a5f38, leaf: 0x2f7f7a, ceil: 0xe6c48e, beam: 0x9a6a3f });
  const { S, rect, t, H } = R, B = W.B, opt = { shutter: 0x2f7f7a, curtain: 0xf6e3b0 }, u0 = p.door[0];
  // the kampung-house look: boards on the walls, dark gap with short stilts and footings at the bottom
  siding(S.B, rect, 0.72, H - 0.3, 0xb98a50, { gaps: [{ side: 'n', u: u0, w: 4.0, h: 2.6 }, ...['s', 'n'].flatMap((s) => [-3.6, 3.6].map((d) => ({ side: s, u: R.cx + d, w: 2.62, h: 1.44, y: 0.98 }))), ...['w', 'e'].flatMap((s) => [-2.5, 2.5].map((d) => ({ side: s, u: R.cz + d, w: 2.62, h: 1.44, y: 0.98 })))] });
  for (const s of ['n', 's', 'e', 'w']) { const X = s === 'n' || s === 's', c = X ? R.cx : R.cz, l = X ? R.w : R.d, n = X ? 6 : 5; for (let i = 0; i <= n; i++) { const u = c - l / 2 + 0.12 + (l - 0.24) * i / n; if (s === 'n' && Math.abs(u - u0) < 1.3) continue; wallBox(S.B, rect, s, 0xa8774a, u, 0.12, 0.09, 0.2, 0.4, 0.1); wallBox(S.B, rect, s, 0xb9b0a0, u, 0, 0.11, 0.34, 0.13, 0.2); } }
  band(S.B, rect, H - 0.25, 0.16, 0.06, TIM);
  for (const side of ['n', 's']) for (const d of [-3.6, 3.6]) win(W, S, rect, t, side, R.cx + d, 1.1, 1.2, 1.2, 0xf6ead0, opt); for (const side of ['w', 'e']) for (const d of [-2.5, 2.5]) win(W, S, rect, t, side, R.cz + d, 1.1, 1.2, 1.2, 0xf6ead0, d < 0 ? { shutter: opt.shutter, inner: false } : opt); // furniture stands before the northern ones
  gableRoof(S, rect, H, 2.8, 0.9, 0xc4553a, { wall: 0xd9ab6c, trim: 0xf6ead0, vent: TIM, finial: TIM, pipes: null, tails: true });
  // serambi on the north side where the door is: tiled lean-to on timber posts, rail, plank floor
  const zf = rect.z0 - 1.5, P = porch(W, -44, -32, 33, 35.3); P.R.slab(0x9a7a50, [R.cx, 2.44, zf - 0.35], [R.cx, 2.86, rect.z0 - 0.04], 12.2, 0.07, 0); P.R.tiles(0xb84e34, [-44.1, 2.52, zf - 0.4], [-31.9, 2.52, zf - 0.4], [-31.9, 2.94, rect.z0 - 0.04], [-44.1, 2.94, rect.z0 - 0.04]); P.R.box(0xf6ead0, R.cx, 2.38, zf - 0.4, 12.2, 0.14, 0.06); P.R.box(TIM, R.cx, 2.26, zf, 11.0, 0.14, 0.14);
  addSign(W, 'Rumah Saya', R.cx, 2.0, zf - 0.13, Math.PI, 2.3, 0.44, { bg: '#7a5233', fg: '#fff0c8', shell: P, hold: 'hang', reach: 0.16 });
  B.box(0xb98a55, R.cx, 0, 34.1, 11.6, 0.062, 1.75, 0, 0); for (let i = 1; i < 6; i++) B.box(0xa0743f, R.cx, 0.062, 33.3 + i * 0.29, 11.6, 0.004, 0.03, 0, 0);
  for (const s of [-1, 1]) { const posts = [1.5, 3.5, 5.4].map((d) => R.cx + s * d); for (const x of posts) { B.box(TIM, x, 0.1, zf, 0.16, 2.2, 0.16); B.box(0xb9b0a0, x, 0, zf, 0.32, 0.14, 0.32); W.collide(x, 0, zf, 0.2, 2.4, 0.2); } for (let i = 0; i < 2; i++) { const a = posts[i], b = posts[i + 1], m = (a + b) / 2, l = Math.abs(b - a) - 0.16; for (const y of [0.28, 0.78]) B.box(TIM, m, y, zf, l, 0.07, 0.06); for (let k = 0; k < 6; k++) B.box(0xc99a5e, m - l / 2 + l * (k + 0.5) / 6, 0.35, zf, 0.07, 0.43, 0.035); W.collide(m, 0, zf, l, 0.9, 0.14); } }
  pot(W, -43.1, 34.45, 0xe8453c, 0.95); pot(W, -32.9, 34.45, 0xffd23f, 0.95); bench(W, -41.6, 34.5, Math.PI, 0xb98a55);
  // interior (the child's own furniture from features/rumah.js needs its places kept free)
  R.floor(0xb98a5a); boards(B, R, 0xa0743f, 14);
  rug(B, -36, 39.5, 4.2, 3.0, 0xa8453a, 0xf2cf6a, 0.04);
  const bx = -42.4, bz = 43.2; // bed (the rumahKatil point is just east of it)
  for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(DWOOD, bx + a * 0.68, 0, bz + b * 1.02, 0.1, b > 0 ? 1.05 : 0.6, 0.1); B.box(TIM, bx, 0.16, bz, 1.42, 0.2, 2.1); B.rbox(0xf4efe2, bx, 0.34, bz, 1.38, 0.22, 2.02, 0.06); B.rbox(0x3a8fc4, bx, 0.47, bz - 0.4, 1.46, 0.13, 1.2, 0.05); B.rbox(0xe8f3ff, bx, 0.485, bz + 0.28, 1.47, 0.12, 0.2, 0.04); B.rbox(0xffffff, bx, 0.55, bz + 0.74, 0.95, 0.15, 0.4, 0.06); B.box(TIM, bx, 0.5, bz + 1.03, 1.26, 0.46, 0.06); B.box(0xa8774a, bx, 0.58, bz + 0.995, 1.0, 0.3, 0.03); W.collide(bx, 0, bz, 1.6, 0.9, 2.3);
  W.collide(-43.2, 0, 41.0, 0.6, 0.5, 0.6); B.box(0x8a5a33, -43.2, 0.06, 41.0, 0.56, 0.42, 0.56); B.rbox(0xa8774a, -43.2, 0.48, 41.0, 0.64, 0.045, 0.64, 0.015); B.box(0xb98a55, -42.91, 0.14, 41.0, 0.03, 0.26, 0.44); B.ball(GOLD, -42.88, 0.27, 41.0, 0.03, 0.03, 0.03, 0); B.cyl(0xb5623f, -43.2, 0.525, 41.0, 0.05, 0.1, 0.16, 8); B.cyl(0xf2dfae, -43.2, 0.86, 41.0, 0.09, 0.16, 0.05, 10); W.L.cyl(0xffffff, -43.2, 0.68, 41.0, 0.1, 0.15, 0.18, 10); // bedside lamp
  W.collide(-43.35, 0, 37.0, 0.7, 2.2, 1.8); B.box(0x7a4a2a, -43.35, 0.08, 37.0, 0.66, 2.04, 1.76); B.box(0x5e3d24, -43.35, 0, 37.0, 0.6, 0.08, 1.7); B.rbox(0x5e3d24, -43.35, 2.12, 37.0, 0.76, 0.08, 1.9, 0.02); for (const s of [-1, 1]) { B.box(0x92592f, -43.01, 0.16, 37 + s * 0.43, 0.04, 1.88, 0.8); B.box(0xa86c3c, -42.985, 1.16, 37 + s * 0.43, 0.03, 0.76, 0.58); B.box(0xa86c3c, -42.985, 0.28, 37 + s * 0.43, 0.03, 0.76, 0.58); B.box(GOLD, -42.97, 1.0, 37 + s * 0.09, 0.04, 0.2, 0.04); }
  shelf(W, -32.55, 38.4, 2.4, 1.5, 0.4, 'z', -1, 3, { seed: 4 });
  W.collide(-36, 0, 39.5, 1.4, 0.4, 1.0); B.rbox(0xc9925a, -36, 0.36, 39.5, 1.5, 0.06, 1.05, 0.02); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(DWOOD, -36 + a * 0.62, 0, 39.5 + b * 0.4, 0.09, 0.36, 0.09); B.cyl(0xe8f3ff, -36.3, 0.42, 39.4, 0.13, 0.1, 0.16, 10); B.link(0xe8f3ff, [-36.2, 0.5, 39.4], [-36.06, 0.55, 39.4], 0.02, 0.02, 5); for (const s of [-1, 1]) B.cyl(0xf4efe2, -35.75, 0.42, 39.5 + s * 0.2, 0.055, 0.04, 0.08, 8); // tea pot, cups
  for (const [x, z, c] of [[-37.5, 38.7, 0xd05566], [-34.5, 38.7, 0x3a6cc4], [-37.5, 40.4, 0xe8b830], [-34.5, 40.4, 0x3a8f66]]) B.rbox(c, x, 0.05, z, 0.6, 0.16, 0.6, 0.06, 0.2);
  // kitchen corner: cabinet, sink, stove, wall shelf with plates
  W.collide(-32.75, 0, 43.2, 0.75, 0.95, 2.6); B.box(0xe6ddc8, -32.72, 0.08, 43.2, 0.7, 0.82, 2.6, 0, 0.01); B.box(0x59626e, -32.7, 0, 43.2, 0.6, 0.08, 2.5); B.rbox(0x6f7a86, -32.74, 0.9, 43.2, 0.8, 0.055, 2.7, 0.015); for (let i = 0; i < 4; i++) { B.box(0x8fb8a8, -33.08, 0.15, 42.24 + i * 0.64, 0.04, 0.68, 0.56, 0, 0.01); B.box(0x59626e, -33.11, 0.6, 42.45 + i * 0.64 - (i % 2 ? 0.42 : 0), 0.03, 0.12, 0.03); }
  B.box(0x2a323d, -32.74, 0.955, 42.5, 0.5, 0.05, 0.62); B.cyl(0x59626e, -32.74, 1.0, 42.5, 0.15, 0.15, 0.03, 10); B.cyl(0xc94a44, -32.74, 1.03, 42.5, 0.19, 0.17, 0.2, 12); B.cyl(0xa83a36, -32.74, 1.23, 42.5, 0.06, 0.2, 0.05, 12); B.box(0xb8c4c9, -32.74, 0.958, 43.6, 0.44, 0.02, 0.5, 0, 0); B.link(0xb8c4c9, [-32.45, 0.95, 43.6], [-32.45, 1.24, 43.6], 0.02, 0.02, 6); B.link(0xb8c4c9, [-32.45, 1.24, 43.6], [-32.68, 1.22, 43.6], 0.02, 0.018, 6);
  W.collide(-36.5, 0, 43.4, 1.3, 0.75, 1.3); B.rbox(0xc9925a, -36.5, 0.69, 43.4, 1.3, 0.06, 1.3, 0.02); B.box(DWOOD, -36.5, 0.08, 43.4, 0.14, 0.61, 0.14); B.box(DWOOD, -36.5, 0, 43.4, 0.8, 0.08, 0.14); B.box(DWOOD, -36.5, 0, 43.4, 0.14, 0.085, 0.8); B.cyl(0xf4efe2, -36.5, 0.75, 43.4, 0.24, 0.15, 0.09, 12); for (let i = 0; i < 5; i++) B.ball([0xf2a31a, 0xd8403a, 0xe8c83a][i % 3], -36.5 + Math.cos(i * 1.3) * 0.11, 0.86, 43.4 + Math.sin(i * 1.3) * 0.11, 0.075, 0.07, 0.075, 1);
  for (const sx of [-1, 1]) { W.collide(-36.5 + sx, 0, 43.4, 0.44, 0.47, 0.44); B.cyl(0xa8774a, -36.5 + sx * 1.0, 0, 43.4, 0.18, 0.21, 0.42, 9); B.cyl(0xc99a5e, -36.5 + sx * 1.0, 0.42, 43.4, 0.24, 0.24, 0.05, 10); }
  picture(B, rect, t, 's', -38.6, 1.5, 1.1, 0.8, [0xcfe8ff, 0x3a8f66]); picture(B, rect, t, 'e', 40.0, 1.5, 1.0, 0.7, [0xffe0d0, 0xc94a44]); picture(B, rect, t, 'n', -33.4, 1.4, 0.55, 0.65, [0xfff2c9, 0xe08a3c]);
  W.collide(-40.4, 0, rect.z0 + t + 0.24, 1.0, 0.5, 0.42); for (const y of [0.1, 0.42]) B.box(0x9a6a3f, -40.4, y, rect.z0 + t + 0.24, 1.0, 0.04, 0.38); for (const s of [-1, 1]) { B.box(DWOOD, -40.4 + s * 0.52, 0, rect.z0 + t + 0.24, 0.05, 0.5, 0.4); for (const q of [-1, 1]) B.rbox(s > 0 ? 0x3a6cc4 : 0xc94a44, -40.4 + s * 0.22 + q * 0.06, 0.14, rect.z0 + t + 0.26, 0.1, 0.08, 0.24, 0.025); }
  pot(W, -33.0, 36.0, 0x3f9a46, 1.0, 1); clock(S, rect, t, 'n', -36.4, 2.5, 0.22);
  hangLamp(W, S, -36.4, 41.6, H, { drop: 0.36, pool: 0 }); hangLamp(W, S, -41, 39.4, H, { drop: 0.36, pool: 0 }); fan(W, S, -38.6, 40, H, 0.75); W.pool(-37, 40, 7, 0.07, 0.9); W.pool(-42, 43, 3.5, 0.07, 0.6);
  // garden: fence, gate, mailbox
  fenceRect(W, -47, 31.4, -29, 49, { side: 'n', u: -38, w: 2.8 }, { h: 0.9, pickets: true, col: 0xf6f1e4, post: 0x9a6a3f });
  for (const x of [-39.4, -36.6]) { B.box(DWOOD, x, 0, 31.4, 0.24, 1.35, 0.24); B.pyr(TIM, x, 1.35, 31.4, 0.34, 0.16, 0.34); W.collide(x, 0, 31.4, 0.24, 1.4, 0.24); }
  mailbox(W, -35.2, 30.4); lamp(W, -46.5, 33, 1, 0, 3.4); lamp(W, -29.6, 33, -1, 0, 3.4);
}

// ---------------------------------------------------------------- 9 claimable houses (exterior): timber body on stilts, steps, serambi roof
const WALLS = [0xf0d2a0, 0xd3e3c6, 0xf0c2b8, 0xc6dcea, 0xeedb9c, 0xdccbe6, 0xf0cb9e, 0xc0e0d0, 0xeed8c8];
const ROOFS = [0xc4553a, 0x4a729a, 0x7a8f4a, 0x9a4a6a, 0x6a6a7a, 0xb8742a, 0x2f7f7a, 0xa8452d, 0x6a5a9a];
const SHUT = [0x2f7f7a, 0x3f6f9a, 0x9a6235, 0x4f8a5a, 0xb85a3e, 0x6a5a9a, 0x3a8f66, 0x3f6f9a, 0x9a4a6a];
function rumahRow(W, r, i) {
  const B = W.B, [cx, cz] = r.c, w = 12, d = 10, F = 0.54, H = 3.55, rect = { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 }, { x0, x1, z0, z1 } = rect, wc = WALLS[i], rc = ROOFS[i], sc = SHUT[i], TIM = 0x7a5233, TRIM = 0xf6f0e0, S = { B, R: B };
  W.reserve(cx, cz + 3, 20, 22, 0);
  W.collide(cx, 0, cz, w, H, d); B.box(0x3f3428, cx, 0, cz, w - 0.7, F, d - 0.7, 0, 0.02); B.box(TIM, cx, F - 0.14, cz, w + 0.1, 0.14, d + 0.1, 0, 0.02); B.box(wc, cx, F, cz, w, H - F, d, 0, 0.01);
  for (let a = 0; a < 6; a++) for (const z of [z0 + 0.16, z1 - 0.16]) { const x = x0 + 0.16 + (w - 0.32) * a / 5; if (z < cz && Math.abs(x - cx) < 1.3) continue; B.box(TIM, x, 0.1, z, 0.2, F - 0.2, 0.2); B.box(0xb9b0a0, x, 0, z, 0.36, 0.13, 0.36); } for (let a = 1; a < 4; a++) for (const x of [x0 + 0.16, x1 - 0.16]) { const z = z0 + 0.16 + (d - 0.32) * a / 4; B.box(TIM, x, 0.1, z, 0.2, F - 0.2, 0.2); B.box(0xb9b0a0, x, 0, z, 0.36, 0.13, 0.36); }
  const wy = F + 0.85, wd = [-3.9, 3.9]; siding(B, rect, F + 0.3, H - 0.2, dark(wc, 0.86), { gaps: [{ side: 'n', u: cx, w: 2.0, h: 2.9 }, ...wd.map((q) => ({ side: 'n', u: cx + q, w: 2.7, h: 1.6, y: wy - 0.14 })), ...[-4, 0, 4].map((q) => ({ side: 's', u: cx + q, w: 2.7, h: 1.6, y: wy - 0.14 })), ...['w', 'e'].flatMap((s) => [-2.5, 2.5].map((q) => ({ side: s, u: cz + q, w: 2.5, h: 1.6, y: wy - 0.14 })))] });
  for (const x of [x0, x1]) for (const z of [z0, z1]) B.box(TRIM, x + (x === x0 ? 0.08 : -0.08), F, z + (z === z0 ? 0.08 : -0.08), 0.24, H - F - 0.02, 0.24, 0, 0.01);
  // door on the north face, up three steps
  for (const s of [-1, 1]) wallBox(B, rect, 'n', TIM, cx + s * 0.96, F, 0.05, 0.14, 2.2, 0.16); wallBox(B, rect, 'n', TIM, cx, F + 2.2, 0.05, 2.2, 0.15, 0.2);
  for (const s of [-1, 1]) { wallBox(B, rect, 'n', 0xa8683a, cx + s * 0.445, F, 0.03, 0.88, 2.2, 0.09, 0.02); wallBox(B, rect, 'n', 0xc88a4a, cx + s * 0.445, F + 0.14, 0.075, 0.62, 0.8, 0.04, 0); wallBox(B, rect, 'n', 0xc88a4a, cx + s * 0.445, F + 1.12, 0.075, 0.62, 0.86, 0.04, 0); wallBox(B, rect, 'n', GOLD, cx + s * 0.09, F + 0.98, 0.1, 0.045, 0.2, 0.06, 0); }
  steps(W, B, rect, 'n', cx, 1.9, 3, 0.18, 0.24, 0xb39a78); B.box(0xc9bca0, cx, 0, z0 - 1.3, 2.6, 0.066, 1.1, 0, 0);
  for (const q of wd) win(W, null, rect, 0.3, 'n', cx + q, wy, 1.2, 1.3, TRIM, { shutter: sc, pot: [0xe8453c, 0xffd23f, 0xff8fb8][i % 3] });
  for (const q of [-4, 0, 4]) win(W, null, rect, 0.3, 's', cx + q, wy, 1.2, 1.3, TRIM, { shutter: sc }); for (const s of ['w', 'e']) for (const q of [-2.5, 2.5]) win(W, null, rect, 0.3, s, cz + q, wy, 1.1, 1.3, TRIM, { shutter: sc });
  gableRoof(S, rect, H, 2.7, 0.8, rc, { wall: wc, trim: TRIM, vent: sc, pipes: i % 2 ? 0xd9d4c6 : null, finial: i % 2 ? null : TIM });
  // serambi roof on two posts
  for (const s of [-1, 1]) { const x = cx + s * 2.0; B.box(TRIM, x, 0.1, z0 - 1.6, 0.16, 2.72, 0.16); B.box(0xb9b0a0, x, 0, z0 - 1.6, 0.32, 0.13, 0.32); W.collide(x, 0, z0 - 1.6, 0.2, 2.7, 0.2); B.link(TRIM, [x, 2.4, z0 - 1.6], [x - s * 0.45, 2.84, z0 - 1.6], 0.04, 0.04, 5); }
  B.box(TRIM, cx, 2.8, z0 - 1.6, 4.5, 0.14, 0.14); B.slab(0x9a7a50, [cx, 2.86, z0 - 1.95], [cx, 3.28, z0 - 0.02], 4.7, 0.07, 0); B.tiles(rc, [cx - 2.4, 2.94, z0 - 2.0], [cx + 2.4, 2.94, z0 - 2.0], [cx + 2.4, 3.36, z0 - 0.02], [cx - 2.4, 3.36, z0 - 0.02]); B.box(TRIM, cx, 2.84, z0 - 2.0, 4.8, 0.14, 0.06);
  B.cyl(0x36404d, cx, 2.66, z0 - 1.35, 0.03, 0.03, 0.26, 6); B.cyl(0x272f3a, cx, 2.54, z0 - 1.35, 0.06, 0.2, 0.12, 8); W.L.cyl(0xffffff, cx, 2.38, z0 - 1.35, 0.13, 0.11, 0.17, 8); W.pool(cx, z0 - 2, 4, 0.085, 0.8);
  addSign(W, String(i + 1), cx + 3.4, 1.12, z0 - 2.55, Math.PI, 0.5, 0.5, { bg: '#7a5233', fg: '#fff0c8', hold: '' }); B.box(0x5e3d24, cx + 3.4, 0, z0 - 2.4, 0.09, 1.25, 0.09);
  // yard: fence with a gate gap at the door, mailbox, flower beds, some washing or a water jar at the side
  fenceRect(W, cx - 9, z0 - 3.2, cx + 9, z0 + 15, { side: 'n', u: cx, w: 2.8 }, { h: 0.85, pickets: true, col: 0xf6f1e4, post: 0x9a6a3f });
  for (const x of [cx - 1.4, cx + 1.4]) { B.box(DWOOD, x, 0, z0 - 3.2, 0.22, 1.25, 0.22); B.pyr(rc, x, 1.25, z0 - 3.2, 0.34, 0.16, 0.34); W.collide(x, 0, z0 - 3.2, 0.22, 1.3, 0.22); }
  mailbox(W, cx - 2.7, z0 - 3.7, rc);
  for (const s of [-1, 1]) { const m = cx + s * 4.2, l = 3.2; B.box(0x6a4a2a, m, 0, z0 - 0.62, l, 0.13, 0.5); for (const q of [-1, 1]) B.box(0xb9b0a0, m, 0, z0 - 0.62 + q * 0.3, l + 0.2, 0.18, 0.1); for (const q of [-1, 1]) B.box(0xb9b0a0, m + q * (l / 2 + 0.05), 0, z0 - 0.62, 0.1, 0.18, 0.5); for (let k = 0; k < 5; k++) { const x = m - l / 2 + 0.32 + k * 0.64, c = [0xe8453c, 0xffd23f, 0xff8fb8, 0xf6f1e4][(k + i) % 4]; B.ball(0x4a9a46, x, 0.2, z0 - 0.62, 0.3, 0.17, 0.2, 0, 0.1); B.ball(c, x + 0.06, 0.34, z0 - 0.57, 0.09, 0.07, 0.09, 0, 0); B.ball(c, x - 0.1, 0.3, z0 - 0.7, 0.075, 0.06, 0.075, 0, 0); } }
  if (i % 3 === 1) { const x = x1 + 1.5; for (const q of [-1.4, 1.4]) { B.box(TIM, x, 0, cz + q, 0.09, 1.7, 0.09); B.box(TIM, x, 1.6, cz + q, 0.6, 0.06, 0.07); W.collide(x, 0, cz + q, 0.2, 1.7, 0.2); } for (const q of [-0.24, 0.24]) B.link(0xe4e4e0, [x + q, 1.68, cz - 1.4], [x + q, 1.68, cz + 1.4], 0.008, 0.008, 4); for (let k = 0; k < 4; k++) B.box([0xd05566, 0xfaf6ea, 0x3a6cc4, 0xe8b830][k], x - 0.24, 1.02, cz - 0.95 + k * 0.62, 0.03, 0.67, 0.48); }
  if (i % 3 === 2) { B.cyl(0xa8623f, x0 - 1.0, 0, cz + 1, 0.4, 0.3, 0.6, 12); B.cyl(0xb5704a, x0 - 1.0, 0.6, cz + 1, 0.28, 0.4, 0.22, 12); B.cyl(0x8a5a33, x0 - 1.0, 0.82, cz + 1, 0.33, 0.33, 0.05, 12); W.collide(x0 - 1.0, 0, cz + 1, 0.75, 0.9, 0.75); }
  if (i % 3 === 0) lamp(W, cx - 5, z0 - 3.0 - 0.75, 1, 0, 3.4);
}
