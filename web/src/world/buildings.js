// Surau, Sekolah KAFA, Perpustakaan, Kedai Baju, Kedai Runcit, Balai Raya, Rumah Saya and the 9 claimable houses.
// Enterable ones are "shells" (walls+roof ghost out when the player is inside) with furnished interiors.
import * as THREE from 'three';
import { createShell, walls, band, win, winRow, addSign, archShape, archSlabGeo, archFrameGeo } from './util.js';
import { doorSide, fenceRect, fenceRun, lamp, bench, bin, mailbox, crate, flagPole } from './props.js';
import { archWin } from './masjid.js';

const GREEN = 0x2f8f63, DGREEN = 0x1f6b4a, GOLD = 0xe3b84a, WOOD = 0x9a6a3f, DWOOD = 0x6b4a2f, WHITE = 0xf6f1e4;
const BOOKS = [0xd33b3b, 0x2c6bd6, 0xf2c200, 0x2f8f63, 0x8a4fd3, 0xf08a24, 0x1f3a8f, 0xe85d8a];

// ---------- helpers
function makeRoom(W, key, p, o) {
  const [cx, cz] = p.c, [w, d] = p.size, rect = { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 };
  const S = createShell(W, key, rect), ds = doorSide(p), t = o.t ?? 0.35, H = o.H ?? 3.6;
  const door = { side: ds.side, u: ds.u, w: o.doorW ?? 1.7, h: o.doorH ?? 2.35 };
  walls(W, S, rect, t, H, o.wall, [door], { plinth: o.plinth ?? 0.5, plinthCol: o.plinthCol });
  S.H = H; S.t = t; S.R.box(0xffffff, cx, H - 0.05, cz, w - 2 * t, 0.05, d - 2 * t); // ceiling
  W.reserve(cx, cz, w, d, 0.5);
  const R = { S, rect, t, H, door, ds, cx, cz, w, d };
  R.floor = (col) => W.B.box(col, cx, 0, cz, w - 2 * t, 0.035, d - 2 * t);
  R.sign = (text, o2 = {}) => {
    const n = ds.n, wy = door.h + 0.42, off = 0.12;
    const x = ds.side === 'e' ? rect.x1 + off : ds.side === 'w' ? rect.x0 - off : ds.u, z = ds.side === 's' ? rect.z1 + off : ds.side === 'n' ? rect.z0 - off : ds.u;
    const ry = ds.side === 's' ? 0 : ds.side === 'n' ? Math.PI : ds.side === 'e' ? Math.PI / 2 : -Math.PI / 2; void n;
    addSign(W, text, x, wy, z, ry, o2.w ?? 3.0, o2.h ?? 0.74, { bg: o2.bg, fg: o2.fg, shell: S });
  };
  return R;
}
function gable(S, rect, H, rise, over, col, ridge = 0x8a4a38) {
  const w = rect.x1 - rect.x0, d = rect.z1 - rect.z0, cx = (rect.x0 + rect.x1) / 2, cz = (rect.z0 + rect.z1) / 2;
  if (w >= d) { S.R.prism(col, cx, H, cz, w + over * 2, rise, d + over * 2, 0); S.R.box(ridge, cx, H + rise - 0.05, cz, w + over * 2 + 0.2, 0.18, 0.3); }
  else { S.R.prism(col, cx, H, cz, d + over * 2, rise, w + over * 2, Math.PI / 2); S.R.box(ridge, cx, H + rise - 0.05, cz, 0.3, 0.18, d + over * 2 + 0.2); }
}
/** a porch roof fades while the player stands under it, like a pavilion */
const porch = (W, x0, x1, z0, z1) => { const S = createShell(W, null, { x0, x1, z0, z1 }); S.open = true; return S.R; };
const hip = (S, rect, H, rise, over, col) => S.R.pyr(col, (rect.x0 + rect.x1) / 2, H, (rect.z0 + rect.z1) / 2, rect.x1 - rect.x0 + over * 2, rise, rect.z1 - rect.z0 + over * 2);

/** bookshelf / goods shelf; axis 'x' = long along x, face = +1/-1 which z (or x) side is open */
function shelf(W, x, z, len, h, dep, axis, face, rows, { frame = 0x8a5f33, goods = BOOKS, solid = true, seed = 0 } = {}) {
  const B = W.B, ax = axis === 'x';
  const bx = (col, u, v, y, lw, hh, dd) => B.box(col, ax ? x + u : x + v, y, ax ? z + v : z + u, ax ? lw : dd, hh, ax ? dd : lw);
  bx(frame, 0, -face * (dep / 2 - 0.03), 0, len, h, 0.06);                    // back
  for (const e of [-1, 1]) bx(frame, e * (len / 2 - 0.03), 0, 0, 0.06, h, dep);  // ends
  const rh = h / rows;
  for (let r = 0; r <= rows; r++) bx(frame, 0, 0, r * rh - (r === rows ? 0.05 : 0), len - 0.1, 0.05, dep);
  let k = seed;
  for (let r = 0; r < rows; r++) {
    let u = -len / 2 + 0.12;
    while (u < len / 2 - 0.35) {
      const bl = 0.14 + ((k * 37) % 7) / 24, bh = rh * (0.55 + ((k * 13) % 5) / 14); k++;
      if (u + bl > len / 2 - 0.1) break;
      bx(goods[(k * 3 + r) % goods.length], u + bl / 2, 0.0, r * rh + 0.05, bl, Math.min(bh, rh - 0.1), dep * 0.7); u += bl + 0.01;
    }
  }
  if (solid) W.collide(ax ? x : x, 0, z, ax ? len : dep, h, ax ? dep : len);
}
function desk(W, x, z, w = 2.0, ry = 0) {
  W.B.box(0xd9a86c, x, 0.7, z, w, 0.06, 0.7); for (const sx of [-1, 1]) for (const sz of [-1, 1]) W.B.box(0x6b7a8f, x + sx * (w / 2 - 0.08), 0, z + sz * 0.28, 0.06, 0.7, 0.06);
  W.B.box(0xc9925a, x, 0.4, z + 0.28, w - 0.2, 0.3, 0.02);
  for (const sx of [-0.5, 0.5]) { const cx = x + sx * (w / 2 - 0.1); W.B.box(0x2c6bd6, cx, 0.42, z + 0.85, 0.5, 0.05, 0.5); W.B.box(0x2c6bd6, cx, 0.45, z + 1.1, 0.5, 0.45, 0.05); for (const a of [-1, 1]) for (const b of [0.65, 1.05]) W.B.box(0x555f6e, cx + a * 0.2, 0, z + b + 0.0, 0.04, 0.42, 0.04); }
  W.B.box(0xfafafa, x - 0.4, 0.76, z, 0.3, 0.03, 0.22, 0.2); W.B.box(BOOKS[Math.abs(x * 3 | 0) % 8], x + 0.5, 0.76, z, 0.26, 0.05, 0.2);
  W.collide(x, 0, z + 0.45, w, 0.9, 1.7);
}
function plant(W, x, z, s = 1) { W.B.cyl(0xb5623f, x, 0, z, 0.22 * s, 0.17 * s, 0.4 * s, 8); W.B.ball(0x3f9a46, x, 0.7 * s, z, 0.4 * s, 0.4 * s, 0.4 * s, 0); W.B.ball(0x4aa84e, x + 0.1, 0.95 * s, z, 0.28 * s, 0.28 * s, 0.28 * s, 0); W.collide(x, 0, z, 0.5 * s, 0.9 * s, 0.5 * s); }
function clock(S, x, y, z, ry) { S.B.cyl(0x333333, x, y, z, 0.3, 0.3, 0.08, 14, ry); S.B.box(0xffffff, x, y + 0.01, z, 0.0, 0, 0); }
const picture = (W, S, x, y, z, w, h, ry, cols) => { const B = S ? S.B : W.B; B.box(0x6b4a2f, x, y, z, ry ? 0.05 : w, h, ry ? w : 0.05); B.box(cols[0], x, y + 0.08, z, ry ? 0.06 : w - 0.16, h - 0.16, ry ? w - 0.16 : 0.06); B.box(cols[1], x, y + h * 0.4, z, ry ? 0.07 : w * 0.5, h * 0.28, ry ? w * 0.5 : 0.07); };

export function buildBuildings(W) {
  const { PLACES, POINTS } = W.anchors;
  surau(W, PLACES.surau, POINTS);
  sekolah(W, PLACES.sekolah, POINTS);
  perpustakaan(W, PLACES.perpustakaan, POINTS);
  kedaiBaju(W, PLACES.kedai, POINTS);
  kedaiRuncit(W, PLACES.kedaiRuncit);
  balai(W, PLACES.balai, POINTS);
  rumahSaya(W, PLACES.rumahSaya, POINTS);
  W.RUMAH.forEach((r, i) => rumahRow(W, r, i));
}

// ---------------------------------------------------------------- Surau
function surau(W, p, P) {
  const R = makeRoom(W, 'surau', p, { wall: 0xfaf3df, plinth: 0.7, plinthCol: DGREEN, H: 3.9, t: 0.4, doorW: 1.8, doorH: 2.5 });
  const { S, rect, t, H } = R;
  band(S.B, rect, H - 0.55, 0.14, 0.1, GOLD); band(S.B, rect, H - 0.3, 0.3, 0.15, GREEN);
  for (const side of ['w', 'e']) for (let i = 0; i < 3; i++) archWin(W, S, rect, t, side, rect.z0 + 2.5 + i * 3.5, 1.2, 1.4, 2.4);
  for (const u of [-65, -59]) archWin(W, S, rect, t, 'n', u, 1.2, 1.4, 2.4);
  for (const u of [-66.5, -57.5]) archWin(W, S, rect, t, 's', u, 1.2, 1.4, 2.4);
  hip(S, rect, H, 3.4, 0.9, 0x2f8a5a);
  S.R.cyl(WHITE, R.cx, H + 3.3, R.cz, 0.9, 1.0, 0.8, 10); S.R.dome(GREEN, R.cx, H + 4.1, R.cz, 1.05, 1.0, 1.05); S.R.cyl(GOLD, R.cx, H + 5.0, R.cz, 0.03, 0.05, 0.7, 5); S.R.ball(GOLD, R.cx, H + 5.7, R.cz, 0.1, 0.1, 0.1, 0);
  R.sign('Surau', { bg: '#1f6b4a', fg: '#ffe9a8', w: 2.4 });
  const B = W.B;
  R.floor(0xece4d0);
  B.box(GREEN, R.cx, 0.035, R.cz, R.w - 2.2, 0.02, R.d - 2.2); B.box(GOLD, R.cx, 0.055, R.cz, R.w - 2.2, 0.012, 0.14);
  for (let z = rect.z0 + 2.2; z < rect.z1 - 1.8; z += 1.05) B.box(0xf5e6a8, R.cx, 0.057, z, R.w - 2.8, 0.01, 0.1);
  const mz = rect.z0 + t + 0.1;
  B.geo(archSlabGeo(1.8, 3.0, 0.1), DGREEN, R.cx, 0, mz, 1, 1, 1, 0); B.geo(archFrameGeo(1.8, 3.0, 0.2, 0.25), GOLD, R.cx, 0, mz + 0.05, 1, 1, 1, 0); B.geo(archSlabGeo(1.3, 2.4, 0.06), 0x2fa070, R.cx, 0, mz + 0.1, 1, 1, 1, 0);
  shelf(W, rect.x1 - t - 0.3, R.cz - 1.5, 3.2, 2.0, 0.5, 'z', -1, 4, { goods: [0x2f8f63, 0x8a1f2d, 0xe3b84a, 0x1f3a8f] });
  // shoe rack outside, water cooler, wall clock
  W.solid(0x8a5f33, R.cx + 3.6, 0, rect.z1 + 0.7, 2.6, 0.7, 0.5); for (let j = 0; j < 4; j++) B.box([0xd33b3b, 0x2c6bd6, 0xf2c200, 0x222222][j], R.cx + 2.7 + j * 0.6, 0.72, rect.z1 + 0.7, 0.3, 0.12, 0.2);
  S.B.cyl(0xffffff, R.cx, 3.0, rect.z1 - t - 0.04, 0.28, 0.28, 0.06, 12, Math.PI / 2);
  for (const x of [-65, -59]) { S.B.box(0x444444, x, 3.2, R.cz, 0.02, 0.3, 0.02); W.L.box(0xffffff, x, 2.9, R.cz, 0.3, 0.3, 0.3); }
  W.pool(R.cx, R.cz - 1, 6, 0.07, 0.8); W.pool(R.cx, R.cz + 2.5, 5, 0.07, 0.6);
  lamp(W, rect.x0 - 1.5, rect.z1 + 1, 1, 0, 3.6);
  plant(W, rect.x0 + 0.9, rect.z1 - 0.9); plant(W, rect.x1 - 0.9, rect.z1 - 0.9);
}

// ---------------------------------------------------------------- Sekolah KAFA
function sekolah(W, p, P) {
  const R = makeRoom(W, 'sekolah', p, { wall: 0xfff0c4, plinth: 0.6, plinthCol: 0x2c6bd6, H: 3.7, doorW: 1.9, doorH: 2.4 });
  const { S, rect, t, H } = R;
  band(S.B, rect, H - 0.35, 0.3, 0.1, 0x2c6bd6);
  winRow(W, S, rect, t, 'n', 4, 1.0, 1.6, 1.4, 0x2c6bd6);
  for (const side of ['w', 'e']) winRow(W, S, rect, t, side, 2, 1.0, 1.6, 1.4, 0x2c6bd6);
  for (const u of [57, 60.3, 67.7, 71]) win(W, S, rect, t, 's', u, 1.0, 1.6, 1.4, 0x2c6bd6);
  gable(S, rect, H, 2.4, 0.9, 0xb85a3e, 0x8a3f2e);
  R.sign('Sekolah KAFA', { bg: '#2c6bd6', fg: '#ffffff', w: 3.6 });
  const B = W.B;
  R.floor(0xe8dfc6); for (let i = 0; i < 10; i++) B.box(0xdad0b3, rect.x0 + 1.2 + i * 2.1, 0.035, R.cz, 0.04, 0.008, R.d - 1);
  // whiteboard on the north wall (no writing, just a clean board + frame + tray)
  const bz = rect.z0 + t + 0.06; B.box(0x8a6a4a, 64, 0.85, bz, 7.4, 1.75, 0.08); B.box(0xfafaf4, 64, 0.95, bz + 0.05, 7.1, 1.55, 0.03); B.box(0x8a6a4a, 64, 0.8, bz + 0.1, 7.0, 0.07, 0.14);
  for (const [i, c] of [[-1, 0xd33b3b], [0, 0x2c6bd6], [1, 0x2f8f63]]) B.box(c, 64 + i * 0.5 - 0.5, 0.88, bz + 0.18, 0.18, 0.05, 0.05);
  // teacher desk + chair (west side so the board centre stays free)
  W.solid(0xc9925a, 58.6, 0, 3.4, 2.2, 0.78, 0.9); B.box(0xdba76a, 58.6, 0.78, 3.4, 2.4, 0.05, 1.0); B.box(0xffffff, 58.2, 0.83, 3.4, 0.35, 0.04, 0.25);
  B.box(0x8a1f2d, 59.3, 0.45, 2.3, 0.55, 0.06, 0.55); B.box(0x8a1f2d, 59.3, 0.5, 2.0, 0.55, 0.5, 0.06);
  // student desks
  for (const z of [6.7, 9.2, 11.7]) for (const x of [56.6, 59.3, 68.7, 71.4]) desk(W, x, z, 2.1);
  // shelves, posters, clock, flag, bin, globe
  shelf(W, rect.x0 + t + 0.3, 11.5, 4.5, 2.1, 0.5, 'z', 1, 4, { goods: BOOKS });
  picture(W, S, rect.x1 - t - 0.05, 2.0, 6, 1.6, 1.0, 1, [0xfff2c9, 0x2f8f63]); picture(W, S, rect.x1 - t - 0.05, 2.0, 10, 1.6, 1.0, 1, [0xcfe8ff, 0xf2c200]);
  picture(W, S, 55.4, 2.5, rect.z0 + t + 0.04, 1.4, 0.9, 0, [0xffe0d0, 0xd33b3b]); picture(W, S, 72.6, 2.5, rect.z0 + t + 0.04, 1.4, 0.9, 0, [0xd0f0e0, 0x2c6bd6]);
  S.B.cyl(0xffffff, 64, 2.9, rect.z0 + t + 0.05, 0.32, 0.32, 0.07, 14, Math.PI / 2);
  B.cyl(0x555f6e, 55.4, 0, 14.0, 0.1, 0.1, 0.8, 6); B.ball(0x3a7bd5, 55.4, 1.0, 14.0, 0.28, 0.28, 0.28, 1); W.collide(55.4, 0, 14.0, 0.6, 1.2, 0.6);
  bin(W, 73.8, 13.8, 0x2c6bd6); plant(W, 55.2, 2.6); plant(W, 73.8, 2.6);
  for (const x of [59, 69]) { S.B.box(0x444444, x, 3.3, R.cz, 0.02, 0.3, 0.02); W.L.box(0xffffff, x, 3.0, R.cz, 0.5, 0.2, 0.5); W.pool(x, R.cz - 1, 6, 0.07, 0.7); }
  // veranda in front of the door + flag + noticeboard outside
  for (const x of [60.4, 67.6]) { B.box(0xf1e6c8, x, 0, 16.6, 0.3, 3.0, 0.3); W.collide(x, 0, 16.6, 0.3, 3.0, 0.3); }
  const SR = porch(W, 59.8, 68.2, 14.2, 17.2); SR.box(0x2c6bd6, 64, 3.0, 16.0, 8.4, 0.22, 2.4); SR.slab(0xb85a3e, [59.6, 3.2, 15.0], [59.6, 3.5, 17.4], 0.1, 0.05);
  flagPole(W, 77.5, 17.5, 0); W.pool(64, 17.2, 4, 0.06, 0.6);
  lamp(W, 59.4, 19, 0, 1, 3.6);
}

// ---------------------------------------------------------------- Perpustakaan
function perpustakaan(W, p, P) {
  const R = makeRoom(W, 'perpustakaan', p, { wall: 0xf3e2c4, plinth: 0.6, plinthCol: 0x5a6f8f, H: 3.9, doorW: 1.9, doorH: 2.5 });
  const { S, rect, t, H } = R, B = W.B;
  band(S.B, rect, H - 0.35, 0.3, 0.1, 0x5a6f8f);
  winRow(W, S, rect, t, 'n', 4, 1.3, 1.4, 1.6, 0x5a6f8f);
  for (const side of ['w', 'e']) winRow(W, S, rect, t, side, 3, 1.3, 1.2, 1.6, 0x5a6f8f);
  for (const u of [58, 61, 67, 70]) win(W, S, rect, t, 's', u, 1.3, 1.4, 1.6, 0x5a6f8f);
  gable(S, rect, H, 2.6, 0.9, 0x4f6d8f, 0x3a5272);
  S.R.box(0xf3e2c4, R.cx, H + 0.1, rect.z1 + 0.05, 5.4, 1.9, 0.3); S.R.prism(0x4f6d8f, R.cx, H + 2.0, rect.z1 + 0.05, 5.8, 1.2, 0.8, 0);
  R.sign('Perpustakaan', { bg: '#3a5272', fg: '#fff0c8', w: 3.8 });
  R.floor(0xc9a06a); for (let i = 0; i < 8; i++) B.box(0xbb9360, rect.x0 + 1 + i * 2.1, 0.035, R.cz, 0.04, 0.008, R.d - 1);
  B.box(0x8a4a62, 64, 0.035, -34.2, 6.4, 0.015, 3.2); B.box(0xe8c36a, 64, 0.05, -34.2, 5.6, 0.01, 0.12); B.box(0xe8c36a, 64, 0.05, -34.2, 0.12, 0.01, 2.6);
  // wall shelves (north, west, east)
  const sx0 = rect.x0 + t + 0.25, sx1 = rect.x1 - t - 0.25, sz0 = rect.z0 + t + 0.25;
  shelf(W, R.cx, sz0, 15.6, 2.7, 0.5, 'x', 1, 6, { goods: BOOKS });
  shelf(W, sx0, R.cz + 1.8, 7.6, 2.7, 0.5, 'z', 1, 6, { goods: BOOKS, seed: 5 }); shelf(W, sx1, R.cz + 1.8, 7.6, 2.7, 0.5, 'z', -1, 6, { goods: BOOKS, seed: 9 });
  // freestanding double shelves
  for (const x of [58.9, 69.1]) { shelf(W, x - 0.25, -39.2, 6.4, 2.0, 0.45, 'z', -1, 4, { goods: BOOKS, seed: 2, solid: false }); shelf(W, x + 0.25, -39.2, 6.4, 2.0, 0.45, 'z', 1, 4, { goods: BOOKS, seed: 7, solid: false }); W.collide(x, 0, -39.2, 1.2, 2.0, 6.4); }
  // counter (librarian side behind, z<-37.8)
  W.solid(0x7a4a2a, 64, 0, -37.4, 5.2, 1.05, 0.8); B.box(0xc9925a, 64, 1.05, -37.4, 5.4, 0.07, 0.95);
  B.box(0x222831, 62.8, 1.12, -37.4, 0.7, 0.45, 0.06); B.box(0x3a4252, 62.8, 1.12, -37.5, 0.5, 0.04, 0.35); B.box(0xd33b3b, 65.2, 1.12, -37.4, 0.35, 0.18, 0.25); B.box(0x2c6bd6, 65.3, 1.3, -37.4, 0.3, 0.14, 0.22);
  B.box(0x6b4a2f, 64, 0, -38.7, 3.6, 0.55, 0.6); // librarian's rolling cart
  W.collide(64, 0, -38.7, 3.6, 0.9, 0.6);
  // reading tables + chairs, bean bags
  for (const x of [59.5, 68.5]) {
    W.solid(0xd9a86c, x, 0.72, -33.2, 2.4, 0.07, 1.2); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(0x6b4a2f, x + sx * 1.0, 0, -33.2 + sz * 0.45, 0.07, 0.72, 0.07);
    W.collide(x, 0, -33.2, 3.2, 0.9, 2.0); for (const sx of [-0.7, 0.7]) { B.box(0x2f8f63, x + sx, 0.44, -34.2, 0.5, 0.05, 0.5); B.box(0x2f8f63, x + sx, 0, -34.45, 0.5, 0.9, 0.05); B.box(0xe8c36a, x + sx, 0.44, -32.2, 0.5, 0.05, 0.5); }
    B.box(0xe8f3ff, x - 0.5, 0.79, -33.2, 0.5, 0.05, 0.35); B.box(0xd33b3b, x + 0.5, 0.79, -33.3, 0.35, 0.07, 0.28);
  }
  for (const [x, z, c] of [[57.2, -32.8, 0xe85d8a], [71.0, -32.6, 0xf2c200], [56.8, -34.3, 0x2c6bd6]]) { B.ball(c, x, 0.3, z, 0.5, 0.32, 0.45, 1); W.collide(x, 0, z, 0.9, 0.6, 0.9); }
  plant(W, rect.x0 + 0.9, rect.z1 - 0.9); plant(W, rect.x1 - 0.9, rect.z1 - 0.9);
  S.B.cyl(0xffffff, 64, 3.2, rect.z0 + t + 0.05, 0.35, 0.35, 0.07, 14, Math.PI / 2);
  for (const x of [59.5, 68.5]) { S.B.box(0x444444, x, 3.4, R.cz, 0.02, 0.4, 0.02); W.L.box(0xffffff, x, 3.1, R.cz, 0.5, 0.2, 0.5); W.pool(x, R.cz, 6, 0.07, 0.7); }
  lamp(W, 59, -28.8, 0, 1, 3.6); bench(W, 70, -29, 0);
}

// ---------------------------------------------------------------- Kedai Baju
function kedaiBaju(W, p, P) {
  const R = makeRoom(W, 'kedai', p, { wall: 0xdaf0ee, plinth: 0.5, plinthCol: 0x2f8f8a, H: 3.6, doorW: 1.9, doorH: 2.4 });
  const { S, rect, t, H } = R, B = W.B;
  for (const u of [-88.2, -79.8]) win(W, S, rect, t, 's', u, 0.55, 3.0, 1.9, 0xffffff);
  winRow(W, S, rect, t, 'n', 3, 1.4, 1.4, 1.1, 0xffffff); for (const side of ['w', 'e']) winRow(W, S, rect, t, side, 2, 1.4, 1.2, 1.1, 0xffffff);
  S.R.box(0x2f8f8a, R.cx, H, R.cz, R.w + 0.6, 0.35, R.d + 0.6); S.R.box(0xf6f1e4, R.cx, H + 0.35, rect.z1 + 0.25, R.w + 0.6, 0.55, 0.18); S.R.box(0xf6f1e4, R.cx, H + 0.35, rect.z0 - 0.25, R.w + 0.6, 0.55, 0.18);
  for (const x of [rect.x0 - 0.25, rect.x1 + 0.25]) S.R.box(0xf6f1e4, x, H + 0.35, R.cz, 0.18, 0.55, R.d + 0.6);
  addSign(W, 'Kedai Baju', R.cx, H + 0.62, rect.z1 + 0.2, 0, 4.6, 0.95, { bg: '#d6455a', fg: '#fff6dc', shell: S });
  // striped awning
  for (let i = 0; i < 17; i++) { const x = rect.x0 + 0.4 + i * 0.8; B.slab(i % 2 ? 0xfafafa : 0xd6455a, [x, 3.0, rect.z1 + 0.1], [x, 2.55, rect.z1 + 1.7], 0.8, 0.05, 0); }
  for (const x of [rect.x0 + 0.1, rect.x1 - 0.1]) { B.cyl(0x555f6e, x, 0, rect.z1 + 1.65, 0.05, 0.05, 2.6, 6); W.collide(x, 0, rect.z1 + 1.65, 0.2, 2.6, 0.2); }
  R.floor(0xe9d8b8); for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) B.box(0xdecba8, rect.x0 + 1 + i * 2, 0.035, rect.z0 + 1 + j * 2, 2, 0.006, 2);
  // counter + back wall cubbies with folded clothes
  W.solid(0x8a5f33, -84, 0, 8.9, 4.4, 1.0, 0.8); B.box(0xf0e0c0, -84, 1.0, 8.9, 4.6, 0.06, 0.95); B.box(0x2f8f8a, -83.2, 1.06, 8.9, 0.5, 0.35, 0.4); B.box(0xe85d8a, -85.2, 1.06, 8.9, 0.4, 0.2, 0.3);
  shelf(W, R.cx, rect.z0 + t + 0.3, 9.6, 2.5, 0.5, 'x', 1, 5, { goods: [0xd6455a, 0x2c6bd6, 0xf2c200, 0x2f8f63, 0xffffff, 0xe85d8a, 0x8a4fd3], frame: 0x8a5f33, solid: true });
  // hanging racks (west + east)
  for (const sx of [-1, 1]) for (const z of [9.4, 12.2, 15.0]) {
    const x = R.cx + sx * 5.2;
    B.box(0x333b45, x - 0.0, 1.55, z, 0.05, 0.05, 2.0); B.box(0x333b45, x, 0, z - 1.0, 0.05, 1.55, 0.05); B.box(0x333b45, x, 0, z + 1.0, 0.05, 1.55, 0.05);
    for (let k = 0; k < 8; k++) { const c = [0x2f8f63, 0xd6455a, 0x2c6bd6, 0xf2c200, 0x8a4fd3, 0xffffff, 0xe85d8a, 0x1f3a8f][(k + z * 3 | 0) % 8]; B.box(c, x, 0.75, z - 0.85 + k * 0.24, 0.12, 0.75, 0.2); B.box(0xbbbbbb, x, 1.5, z - 0.85 + k * 0.24, 0.02, 0.06, 0.02); }
    W.collide(x, 0, z, 0.6, 1.6, 2.2);
  }
  // central display table with stacks
  W.solid(0xc9925a, R.cx + 2.9, 0, 13.8, 2.6, 0.8, 1.3); for (let k = 0; k < 4; k++) { B.box([0xd6455a, 0x2c6bd6, 0xf2c200, 0x2f8f63][k], R.cx + 2.0 + k * 0.6, 0.8, 13.8, 0.5, 0.16 + (k % 2) * 0.08, 0.6); }
  // mannequins in the front windows (plain, no faces)
  for (const [x, c] of [[-88.2, 0xd6455a], [-79.8, 0x2c6bd6]]) { B.cyl(0x333b45, x, 0, 15.6, 0.2, 0.2, 0.05, 8); B.cyl(0x333b45, x, 0, 15.6, 0.03, 0.03, 0.9, 5); B.box(c, x, 0.9, 15.6, 0.45, 0.65, 0.25); B.ball(0xe8d3b8, x, 1.7, 15.6, 0.14, 0.17, 0.14, 1); B.cyl(0x555f6e, x, 1.45, 15.6, 0.05, 0.05, 0.15, 5); W.collide(x, 0, 15.6, 0.6, 1.8, 0.6); }
  // fitting room corner with curtain
  B.box(0x8a4fd3, rect.x1 - 1.5, 0, rect.z1 - 1.6, 2.0, 2.2, 0.08); B.box(0x8a4fd3, rect.x1 - 0.5, 0, rect.z1 - 2.6, 0.08, 2.2, 2.0); W.collide(rect.x1 - 1.0, 0, rect.z1 - 2.1, 2.2, 2.2, 2.2);
  plant(W, rect.x0 + 0.9, rect.z1 - 0.9);
  for (const x of [-88, -80]) { S.B.box(0x444444, x, 3.2, R.cz, 0.02, 0.3, 0.02); W.L.box(0xffffff, x, 2.9, R.cz, 0.4, 0.2, 0.4); W.pool(x, R.cz, 5, 0.07, 0.8); }
  lamp(W, -92.4, 19.2, 1, 0, 3.6);
}

// ---------------------------------------------------------------- Kedai Runcit
function kedaiRuncit(W, p) {
  const R = makeRoom(W, 'kedaiRuncit', p, { wall: 0xffe9b8, plinth: 0.5, plinthCol: 0xd6455a, H: 3.3, doorW: 1.8, doorH: 2.3 });
  const { S, rect, t, H } = R, B = W.B;
  for (const u of [-27.6, -20.4]) win(W, S, rect, t, 's', u, 1.0, 1.8, 1.2, 0xd6455a);
  winRow(W, S, rect, t, 'n', 2, 1.4, 1.4, 1.0, 0xd6455a); for (const side of ['w', 'e']) winRow(W, S, rect, t, side, 2, 1.3, 1.2, 1.0, 0xd6455a);
  S.R.prism(0x3f7f6a, R.cx, H, R.cz, R.w + 1.4, 1.9, R.d + 1.4, 0);
  R.sign('Kedai Runcit', { bg: '#d6455a', fg: '#fff6dc', w: 3.2 });
  R.floor(0xe6dcc3);
  for (let i = 0; i < 17; i++) { const x = rect.x0 + 0.3 + i * 0.6; B.slab(i % 2 ? 0xfafafa : 0x3f9a46, [x, 2.9, rect.z1 + 0.1], [x, 2.45, rect.z1 + 1.4], 0.6, 0.05, 0); }
  for (const x of [rect.x0 + 0.2, rect.x1 - 0.2]) { B.cyl(0x555f6e, x, 0, rect.z1 + 1.35, 0.05, 0.05, 2.5, 6); W.collide(x, 0, rect.z1 + 1.35, 0.2, 2.5, 0.2); }
  shelf(W, R.cx, rect.z0 + t + 0.3, 8.4, 2.4, 0.5, 'x', 1, 5, { goods: [0xd6455a, 0xf2c200, 0x2f8f63, 0x2c6bd6, 0xf08a24, 0xffffff], frame: 0x8a5f33 });
  shelf(W, rect.x0 + t + 0.3, R.cz + 0.8, 3.4, 2.0, 0.5, 'z', 1, 4, { goods: [0xf2c200, 0xd6455a, 0x2c6bd6], frame: 0x8a5f33, seed: 3 });
  W.solid(0x8a5f33, -21.2, 0, 4.5, 0.8, 1.0, 3.2); B.box(0xf0e0c0, -21.2, 1.0, 4.5, 1.0, 0.06, 3.4); B.box(0xf2c200, -21.2, 1.06, 5.2, 0.3, 0.25, 0.3);
  W.solid(0xe8f1f6, -27.4, 0, 6.4, 1.0, 1.9, 0.7); B.box(0x7ad0e8, -27.4, 0.3, 6.77, 0.8, 1.2, 0.02); // fridge with glass
  crate(W, -25.4, 10.2, 0xd6455a, 0.7); crate(W, -24.6, 10.3, 0xf2c200, 0.6); B.ball(0xf2a31a, -25.4, 0.7, 10.2, 0.2, 0.2, 0.2, 1); // fruit crates outside
  for (const x of [-26, -22]) { S.B.box(0x444444, x, 3.0, R.cz, 0.02, 0.3, 0.02); W.L.box(0xffffff, x, 2.7, R.cz, 0.4, 0.2, 0.4); W.pool(x, R.cz, 4.5, 0.07, 0.8); }
}

// ---------------------------------------------------------------- Balai Raya (open pavilion)
function balai(W, p, P) {
  const B = W.B, [cx, cz] = p.c, x0 = cx - 5, x1 = cx + 5, z0 = cz - 5, z1 = cz + 5;
  W.reserve(cx, cz, 10, 10, 2);
  const S = createShell(W, 'balai', { x0, x1, z0, z1 }); S.open = true;
  B.box(0xd9cfb4, cx, 0, cz, 10.4, 0.06, 10.4); B.box(0xc9a66b, cx, 0.06, cz, 9.6, 0.02, 9.6, 0, 0.03);
  for (const [x, z] of [[x0 + 0.3, z0 + 0.3], [x1 - 0.3, z0 + 0.3], [x0 + 0.3, z1 - 0.3], [x1 - 0.3, z1 - 0.3], [cx, z0 + 0.3], [x0 + 0.3, cz], [x1 - 0.3, cz]]) { B.box(0x8a5a33, x, 0, z, 0.45, 3.4, 0.45); B.box(0xc9923a, x, 0, z, 0.6, 0.3, 0.6); W.collide(x, 0, z, 0.45, 3.4, 0.45); }
  S.R.box(0x8a5a33, cx, 3.4, cz, 10.4, 0.3, 10.4); S.R.pyr(0xb85a3e, cx, 3.7, cz, 12.2, 2.0, 12.2); S.R.box(0x8a5a33, cx, 5.7, cz, 3.2, 0.3, 3.2);
  for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) S.R.box(0x8a5a33, cx + x, 5.2, cz + z, 0.2, 0.6, 0.2);
  S.R.pyr(0xb85a3e, cx, 6.0, cz, 5.2, 1.5, 5.2); S.R.ball(GOLD, cx, 7.55, cz, 0.18, 0.18, 0.18, 0);
  // half wall at the back (north) + benches around
  W.solid(0xd9cfb4, cx, 0, z0 + 0.15, 9.2, 0.9, 0.3); bench(W, x0 + 1.0, cz + 1.5, Math.PI / 2, 0xc9a66b); bench(W, x1 - 1.0, cz + 1.5, -Math.PI / 2, 0xc9a66b);
  // notice board (papan kenyataan) in front of the player stand point (18,10): faces south
  const bz = P.balaiPapan[1] - 1.25;
  B.box(DWOOD, cx - 1.7, 0, bz, 0.14, 2.7, 0.14); B.box(DWOOD, cx + 1.7, 0, bz, 0.14, 2.7, 0.14);
  B.box(0x8a5a33, cx, 0.95, bz, 3.8, 1.7, 0.14); B.box(0xc9a06a, cx, 1.05, bz + 0.08, 3.5, 1.5, 0.03);
  const pcols = [0xffffff, 0xfff2a8, 0xffc9d6, 0xcfe8ff, 0xd8f5c8];
  for (let i = 0; i < 9; i++) { const x = cx - 1.45 + (i % 5) * 0.72, y = 1.2 + Math.floor(i / 5) * 0.7 + ((i * 7) % 3) * 0.03; B.box(pcols[i % 5], x, y, bz + 0.1, 0.5, 0.55, 0.02, 0, 0); B.box(0xd33b3b, x, y + 0.5, bz + 0.12, 0.05, 0.05, 0.02); }
  W.collide(cx, 0, bz, 3.9, 2.7, 0.3);
  // table with tikar and stools
  W.solid(0x9a6a3f, cx - 2.6, 0, cz + 2.0, 1.6, 0.7, 1.0); for (const dz of [-0.9, 0.9]) B.cyl(0xc9925a, cx - 2.6, 0, cz + 2.0 + dz * 1.0, 0.25, 0.25, 0.4, 8);
  B.box(0x8a4a62, cx + 2.6, 0.06, cz + 1.8, 2.6, 0.02, 3.0); for (let i = 0; i < 5; i++) B.box(0xe8c36a, cx + 2.6, 0.08, cz + 0.7 + i * 0.5, 2.6, 0.01, 0.08);
  addSign(W, 'Balai Raya', cx, 3.0, z1 + 0.62, 0, 3.4, 0.8, { bg: '#8a4a2a', fg: '#fff0c8', shell: S });
  for (const x of [cx - 2.5, cx + 2.5]) { B.box(0x444444, x, 3.2, cz + 0.5, 0.02, 0.2, 0.02); W.L.box(0xffffff, x, 2.9, cz + 0.5, 0.35, 0.3, 0.35); W.pool(x, cz + 0.5, 5, 0.09, 0.8); }
  lamp(W, x0 - 1.4, z1 + 1.2, 1, 0, 3.6); lamp(W, x1 + 1.4, z1 + 1.2, -1, 0, 3.6);
}

// ---------------------------------------------------------------- Rumah Saya
function rumahSaya(W, p, P) {
  const R = makeRoom(W, 'rumahSaya', p, { wall: 0xd9ab6c, plinth: 0.6, plinthCol: 0x7a5233, H: 3.2, doorW: 1.7, doorH: 2.35, t: 0.3 });
  const { S, rect, t, H } = R, B = W.B;
  // plank lines on the long walls (exterior)
  for (const z of [rect.z0 - 0.02, rect.z1 + 0.02]) for (let i = 0; i < 24; i++) { const x = rect.x0 + 0.25 + i * 0.5; if (Math.abs(x - p.door[0]) < 1.1 && z < p.c[1]) continue; S.B.box(0xc29558, x, 0.6, z, 0.06, H - 0.6, 0.04, 0, 0.0); }
  band(S.B, rect, H - 0.25, 0.25, 0.08, 0x7a5233);
  winRow(W, S, rect, t, 's', 2, 1.1, 1.2, 1.2, 0x7a5233); winRow(W, S, rect, t, 'n', 2, 1.1, 1.2, 1.2, 0x7a5233, [{ u: p.door[0], w: 1.7 }]);
  for (const side of ['w', 'e']) winRow(W, S, rect, t, side, 2, 1.1, 1.2, 1.2, 0x7a5233);
  gable(S, rect, H, 2.7, 0.9, 0xc4553a, 0x8a3a28);
  for (const sx of [-1, 1]) { const x = R.cx + sx * (R.w / 2 + 0.9); S.R.box(0x7a5233, x, H + 0.1, R.cz, 0.12, 2.6, 0.12, 0, 0); S.R.box(0x7a5233, x, H + 2.35, R.cz, 0.12, 0.12, 1.1); }
  R.sign('Rumah Saya', { bg: '#7a5233', fg: '#fff0c8', w: 2.8 });
  // porch (serambi) on the north side where the door is
  for (const x of [-43.2, -32.8]) { B.box(DWOOD, x, 0, 33.5, 0.22, 2.8, 0.22); W.collide(x, 0, 33.5, 0.22, 2.8, 0.22); }
  const SR = porch(W, -44, -32, 33, 35.3); SR.box(0xc4553a, R.cx, 2.8, 34.1, 12.2, 0.18, 2.4); SR.box(0xa8452d, R.cx, 2.95, 34.1, 12.4, 0.1, 2.6);
  B.box(0xc9a66b, R.cx, 0, 34.0, 11.4, 0.06, 2.0); B.cyl(0xb5623f, -43.0, 0, 34.6, 0.25, 0.2, 0.45, 8); B.ball(0xe8453c, -43.0, 0.65, 34.6, 0.3, 0.2, 0.3, 0);
  B.cyl(0xb5623f, -33.0, 0, 34.6, 0.25, 0.2, 0.45, 8); B.ball(0xffd23f, -33.0, 0.65, 34.6, 0.3, 0.2, 0.3, 0);
  // interior
  R.floor(0xb98a5a); for (let i = 0; i < 11; i++) B.box(0xa8794c, rect.x0 + 0.5 + i * 1.0, 0.035, R.cz, 0.03, 0.008, R.d - 1);
  B.box(0xc0392f, -36, 0.036, 39.5, 4.2, 0.02, 3.2); for (let i = 0; i < 5; i++) B.box(0xf2c200, -36, 0.057, 38.2 + i * 0.65, 4.2, 0.008, 0.1); B.box(0x2f8f63, -36, 0.06, 39.5, 3.4, 0.008, 2.4);
  // bed (the rumahKatil point is just east of it)
  const bx = -42.4, bz = 43.2;
  B.box(0x7a5233, bx, 0, bz, 1.5, 0.35, 2.2); B.box(0xf4efe2, bx, 0.35, bz, 1.4, 0.2, 2.1); B.box(0x3a8fc4, bx, 0.52, bz - 0.35, 1.44, 0.1, 1.2); B.box(0xffffff, bx, 0.55, bz + 0.8, 1.0, 0.14, 0.4);
  B.box(0x7a5233, bx, 0, bz + 1.12, 1.6, 1.0, 0.1); W.collide(bx, 0, bz, 1.6, 0.9, 2.3);
  W.solid(0x8a5a33, -43.2, 0, 41.0, 0.7, 0.5, 0.7); B.box(0xfff2c9, -43.2, 0.5, 41.0, 0.3, 0.05, 0.3); W.L.box(0xffffff, -43.2, 0.55, 41.0, 0.2, 0.3, 0.2); // bedside lamp
  // wardrobe (almari) + shelf + low table + cushions + kitchen corner + shoe rack
  W.solid(0x7a4a2a, -43.35, 0, 37.0, 0.7, 2.2, 1.8); B.box(0x8a5a33, -42.98, 0.1, 37.0, 0.04, 2.0, 1.7); B.box(GOLD, -42.95, 1.1, 36.8, 0.03, 0.2, 0.05); B.box(GOLD, -42.95, 1.1, 37.2, 0.03, 0.2, 0.05);
  shelf(W, -32.6, 38.5, 2.6, 1.9, 0.4, 'z', -1, 4, { goods: BOOKS, seed: 4 });
  W.solid(0x9a6a3f, -36, 0, 39.5, 1.4, 0.4, 1.0); B.box(0xc9925a, -36, 0.4, 39.5, 1.5, 0.06, 1.1); B.box(0xe8f3ff, -36.3, 0.46, 39.4, 0.4, 0.2, 0.3);
  for (const [x, z, c] of [[-37.7, 38.6, 0xd6455a], [-34.3, 38.6, 0x2c6bd6], [-37.7, 40.5, 0xf2c200], [-34.3, 40.6, 0x2f8f63]]) { B.box(c, x, 0.05, z, 0.6, 0.18, 0.6, 0.4); }
  W.solid(0xcfd6dc, -33.0, 0, 43.2, 0.7, 0.9, 2.6); B.box(0xf0f0f0, -33.0, 0.9, 43.2, 0.75, 0.06, 2.7); B.cyl(0x333b45, -33.0, 0.96, 42.5, 0.22, 0.22, 0.25, 8); B.cyl(0xd6455a, -33.0, 0.96, 43.5, 0.2, 0.18, 0.3, 8);
  W.solid(0xc9925a, -36.5, 0, 43.4, 1.3, 0.75, 1.3); for (const sx of [-1, 1]) B.box(0x8a5a33, -36.5 + sx * 1.1, 0, 43.4, 0.4, 0.45, 0.4);
  picture(W, S, -38.5, 1.9, rect.z1 - t - 0.04, 1.2, 0.8, 0, [0xcfe8ff, 0x3f9a46]); picture(W, S, rect.x1 - t - 0.04, 1.8, 40, 1.0, 0.7, 1, [0xffe0d0, 0xd6455a]);
  B.box(0xffffff, -34, 1.9, rect.z0 + t + 0.03, 0.5, 0.5, 0.03); B.box(0xd6455a, -34, 2.3, rect.z0 + t + 0.04, 0.5, 0.12, 0.03); // calendar
  W.solid(0x8a5a33, -40.5, 0, rect.z0 + 0.7, 1.0, 0.3, 0.45); plant(W, -33.2, 36.2);
  S.B.box(0x444444, -35.2, 3.0, R.cz + 2.6, 0.02, 0.3, 0.02); W.L.box(0xffffff, -35.2, 2.7, R.cz + 2.6, 0.32, 0.2, 0.32); W.pool(-37, 40, 7, 0.07, 0.9); W.pool(-42, 43, 3.5, 0.07, 0.6);
  // garden: fence, gate posts, mailbox, flowers
  fenceRect(W, -47, 31.4, -29, 49, { side: 'n', u: -38, w: 2.8 }, { h: 0.9, pickets: true, col: 0xf6f1e4, post: 0x9a6a3f });
  for (const x of [-39.5, -36.5]) { B.box(DWOOD, x, 0, 31.4, 0.2, 1.4, 0.2); W.collide(x, 0, 31.4, 0.2, 1.4, 0.2); }
  mailbox(W, -35.2, 30.4);
  lamp(W, -46.5, 33, 1, 0, 3.4); lamp(W, -29.6, 33, -1, 0, 3.4);
}

// ---------------------------------------------------------------- 9 claimable houses (exterior)
const WALLS = [0xf4d9a8, 0xdcebd0, 0xf6c9c1, 0xcfe4f2, 0xf2e0a0, 0xe3d3ee, 0xf7d3a6, 0xc9ead8, 0xf5e1d1];
const ROOFS = [0xc4553a, 0x3f6f9a, 0x7a8f4a, 0x9a4a6a, 0x5a5a6a, 0xb8742a, 0x2f7f7a, 0xa8452d, 0x6a5a9a];
function rumahRow(W, r, i) {
  const B = W.B, [cx, cz] = r.c, w = 12, d = 10, H = 3.2, x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, wc = WALLS[i], rc = ROOFS[i];
  W.reserve(cx, cz + 3, 20, 22, 0);
  W.solid(wc, cx, 0, cz, w, H, d); B.box(0x8a7a6a, cx, 0, cz, w + 0.16, 0.5, d + 0.16); B.box(rc, cx, H - 0.25, cz, w + 0.14, 0.25, d + 0.14);
  // door on the north face (z0)
  B.box(DWOOD, cx - 0.95, 0, z0 - 0.06, 0.15, 2.4, 0.16); B.box(DWOOD, cx + 0.95, 0, z0 - 0.06, 0.15, 2.4, 0.16); B.box(DWOOD, cx, 2.3, z0 - 0.06, 2.0, 0.15, 0.16);
  B.box(0xa8683a, cx, 0, z0 - 0.04, 1.75, 2.3, 0.1); B.box(0xc88a4a, cx - 0.4, 0.1, z0 - 0.1, 0.55, 1.0, 0.03); B.box(0xc88a4a, cx + 0.4, 0.1, z0 - 0.1, 0.55, 1.0, 0.03); B.box(0xc88a4a, cx - 0.4, 1.3, z0 - 0.1, 0.55, 0.85, 0.03); B.box(0xc88a4a, cx + 0.4, 1.3, z0 - 0.1, 0.55, 0.85, 0.03);
  B.ball(GOLD, cx + 0.7, 1.05, z0 - 0.15, 0.06, 0.06, 0.06, 0);
  const rect = { x0, x1, z0, z1 };
  for (const u of [cx - 3.8, cx + 3.8]) win(W, null, rect, 0.3, 'n', u, 1.1, 1.3, 1.3, 0xffffff);
  winRow(W, null, rect, 0.3, 's', 3, 1.1, 1.3, 1.3, 0xffffff);
  for (const side of ['w', 'e']) winRow(W, null, rect, 0.3, side, 2, 1.1, 1.2, 1.3, 0xffffff);
  B.prism(rc, cx, H, cz, w + 1.8, 2.6, d + 1.8, 0); B.box(0x6a4a3a, cx, H + 2.55, cz, w + 2.0, 0.16, 0.3);
  // porch awning + posts
  for (const x of [cx - 2.0, cx + 2.0]) { B.box(0xf6f1e4, x, 0, z0 - 1.6, 0.2, 2.7, 0.2); W.collide(x, 0, z0 - 1.6, 0.2, 2.7, 0.2); }
  B.box(rc, cx, 2.7, z0 - 0.9, 4.8, 0.16, 1.9); B.box(0xc9a66b, cx, 0, z0 - 1.0, 3.6, 0.07, 2.2);
  B.box(0xfff2c9, cx, 2.35, z0 - 1.5, 0.3, 0.3, 0.3); W.L.box(0xffffff, cx, 2.3, z0 - 1.5, 0.28, 0.3, 0.28); W.pool(cx, z0 - 2, 4, 0.085, 0.8);
  addSign(W, String(i + 1), cx + 2.9, 1.35, z0 - 1.95, 0, 0.7, 0.7, { bg: '#7a5233', fg: '#fff0c8' });
  B.box(DWOOD, cx + 2.9, 0, z0 - 1.95, 0.08, 1.0, 0.08);
  // yard fence with a gate gap at the door, mailbox
  fenceRect(W, cx - 9, z0 - 3.2, cx + 9, z0 + 15, { side: 'n', u: cx, w: 2.8 }, { h: 0.85, pickets: true, col: 0xf6f1e4, post: 0x9a6a3f });
  for (const x of [cx - 1.5, cx + 1.5]) { B.box(DWOOD, x, 0, z0 - 3.2, 0.2, 1.3, 0.2); W.collide(x, 0, z0 - 3.2, 0.2, 1.3, 0.2); }
  mailbox(W, cx - 2.7, z0 - 3.6, rc);
  for (let k = 0; k < 4; k++) { B.ball([0xe8453c, 0xffd23f, 0xff8fb8, 0xffffff][k], cx - 5 + k * 0.7, 0.18, z0 - 0.7, 0.2, 0.16, 0.2, 0, 0); B.ball([0xffd23f, 0xff8fb8, 0xffffff, 0xe8453c][k], cx + 3.7 + k * 0.7, 0.18, z0 - 0.7, 0.2, 0.16, 0.2, 0, 0); }
  B.box(0x6a4a2a, cx - 5.3, 0, z0 - 0.7, 1.9, 0.18, 0.5); B.box(0x6a4a2a, cx + 3.4, 0, z0 - 0.7, 2.9, 0.18, 0.5);
  if (i % 3 === 0) lamp(W, cx - 5, z0 - 3.0 - 0.1, 1, 0, 3.4);
}
