// Masjid Kampung Ilmu: a raised terrace with a grand stair and ramp, an arched gateway, a garden courtyard (sahn) with pools,
// a library and a beduk pavilion, an upper gallery on its own stair, and the prayer building (men's hall, curtained women's room).
// Interiors are in masjidDalam.js. No people, no lettering beyond the signs. Design notes: docs-web/masjid-design-study.md.
import * as THREE from 'three';
import { createShell, walls, band, wallBox, addSign, archGlassGeo, archFrameGeo, prep } from './util.js';
import { column, onion } from './detail.js';
import { buildWuduk } from './wudukArea.js';
import { buildDalam } from './masjidDalam.js';

const GREEN = 0x2f8f63, LGREEN = 0x3aa574, DGREEN = 0x1f6b4a, GOLD = 0xe3b84a, WHITE = 0xf6f1e4, CREAM = 0xeadfc3, WOODD = 0x7a4a2a, STONE = 0xe2d6b8, WATER = 0x5fb3c4;
export const P = 0.9;            // terrace and floor height
const UP = P + 3.5;              // upper gallery walking height

const ARCH_Y = { n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 };
/** a point on a wall: u along it, o = metres out from the outer face (minus = inwards) */
const onWall = (rect, side, u, o) => (side === 'n' ? [u, rect.z0 - o] : side === 's' ? [u, rect.z1 + o] : side === 'e' ? [rect.x1 + o, u] : [rect.x0 - o, u]);
/** arched window on a shell wall: glass, frame and sill on both faces, bars outside. */
export function archWin(W, S, rect, t, side, u, y0, w, h, trim = GOLD, { inner = true, outer = true } = {}) {
  const ry = ARCH_Y[side], B = S.B;
  for (const f of [1, -1].filter((k) => (k > 0 ? outer : inner))) {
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
  g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -d / 2); g = prep(g); spandrelCache.set(k, g); return g;
}

/** Heights the flat collision grid does not know: `solid` decks (terrace, stairs, ramp) are floor from any height, the gallery only from above.
 *  Wraps W.grid so core/player.js and the villagers need no change. */
function decks(W) {
  const list = [], floor = W.grid.floor, push = W.grid.push, near = W.grid.near;
  const at = (x, z, y) => { let f = 0; for (const d of list) if (x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1) { const h = d.h(x, z); if (h > f && (d.solid || h <= y + 0.3)) f = h; } return f; };
  W.deck = (x0, x1, z0, z1, h, solid = true) => list.push({ x0, x1, z0, z1, h: typeof h === 'number' ? () => h : h, solid });
  W.deckAt = (x, z) => at(x, z, 0);
  W.grid.floor = (x, z, y, R) => Math.max(floor(x, z, y, R), at(x, z, y));
  W.grid.push = (p, R = 0.3, y = 0) => {
    if (y <= 0.75) return push(p, R, y);
    for (const b of near(p.x, p.z, R + 0.5)) { // up on the terrace or the gallery: what lies wholly under the feet does not block
      if (b.max.y <= y + 0.3 || b.min.y > y + 1.6) continue;
      const cx = Math.max(b.min.x, Math.min(p.x, b.max.x)), cz = Math.max(b.min.z, Math.min(p.z, b.max.z)), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (R - d) / d; p.x += dx * k; p.z += dz * k; continue; }
      const l = p.x - b.min.x, r = b.max.x - p.x, n = p.z - b.min.z, s = b.max.z - p.z, m = Math.min(l, r, n, s);
      if (m === l) p.x = b.min.x - R; else if (m === r) p.x = b.max.x + R; else if (m === n) p.z = b.min.z - R; else p.z = b.max.z + R;
    }
  };
}

/** balustrade from (x0,z0) to (x1,z1) along x or z, standing at height y; blocks from `from` to well above a jump */
export function rail(W, x0, z0, x1, z1, y, from = y - 0.1) {
  const B = W.B, X = z0 === z1, L = Math.abs(X ? x1 - x0 : z1 - z0), n = Math.max(1, Math.round(L / 1.15)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (let i = 0; i <= n; i++) B.box(WHITE, x0 + (x1 - x0) * (0.07 + i * (L - 0.14) / n) / L, y, z0 + (z1 - z0) * (0.07 + i * (L - 0.14) / n) / L, 0.13, 0.86, 0.13);
  const k = X ? 0 : 0.008; B.box(GOLD, cx, y + 0.84 + k, cz, X ? L + 0.16 : 0.18, 0.1, X ? 0.18 : L + 0.16); B.box(GREEN, cx, y + 0.34 + k, cz, X ? L : 0.06, 0.07, X ? 0.06 : L);
  W.collide(cx, from, cz, X ? L + 0.1 : 0.2, y + 1.7 - from, X ? 0.2 : L + 0.1);
}
/** lantern post at height y */
export function post(W, x, z, y = P, h = 2.6) {
  W.B.cyl(DGREEN, x, y, z, 0.05, 0.09, h, 6); W.B.cyl(GOLD, x, y + h, z, 0.2, 0.06, 0.12, 8); W.L.cyl(0xffffff, x, y + h + 0.12, z, 0.13, 0.11, 0.3, 8); W.B.cyl(GOLD, x, y + h + 0.42, z, 0.03, 0.18, 0.12, 8);
  W.collide(x, y, z, 0.22, h, 0.22); W.lamps.push([x, y + h + 0.27, z]); W.pool(x, z, 3, y + 0.07, 0.8);
}
/** garden bench at height y, seat along x */
export function seat(W, x, z, y = P, w = 1.8) {
  W.B.rbox(0xa8774a, x, y + 0.36, z, w, 0.1, 0.5, 0.03); W.B.rbox(0xa8774a, x, y + 0.62, z - 0.24, w, 0.28, 0.08, 0.02); for (const s of [-1, 1]) W.B.box(WOODD, x + s * (w / 2 - 0.15), y, z - 0.04, 0.1, 0.62, 0.46);
  W.collide(x, y, z, w, 0.9, 0.56);
}
/** stone planter with a small flowering tree (frangipani-like) or a clipped shrub */
export function tree(W, x, z, y = P, big = true) {
  const B = W.B, s = big ? 1 : 0.55;
  B.box(CREAM, x, y, z, 1.7 * s, 0.4, 1.7 * s); B.box(GOLD, x, y + 0.4, z, 1.8 * s, 0.06, 1.8 * s); B.box(0x5a4030, x, y + 0.46, z, 1.5 * s, 0.03, 1.5 * s);
  if (big) { B.cyl(0x8a6a45, x, y + 0.45, z, 0.1, 0.18, 1.7, 6); for (const [dx, dy, dz, r] of [[0, 2.6, 0, 0.95], [0.6, 2.25, 0.3, 0.6], [-0.55, 2.35, -0.25, 0.65]]) B.ball(dx > 0 ? LGREEN : 0x3f9a46, x + dx, y + dy, z + dz, r, r * 0.75, r); for (let i = 0; i < 9; i++) { const a = i * 2.4; B.ball(i % 3 ? 0xfff3e0 : 0xffd23f, x + Math.cos(a) * 0.8, y + 2.5 + (i % 4) * 0.17, z + Math.sin(a) * 0.8, 0.09, 0.07, 0.09, 0); } }
  else { B.ball(0x3f9a46, x, y + 0.75, z, 0.45, 0.4, 0.45); for (let i = 0; i < 5; i++) B.ball(0xff8fb8, x + Math.cos(i * 1.26) * 0.33, y + 0.92, z + Math.sin(i * 1.26) * 0.33, 0.08, 0.08, 0.08, 0); }
  W.collide(x, y, z, 1.75 * s, big ? 2.4 : 1.2, 1.75 * s);
}
/** shoe rack with shoes, against a wall on its north side */
function racks(W, x, z, y = P) {
  const B = W.B;
  for (let k = 0; k < 3; k++) { B.box(0x9a6a3f, x, y + 0.08 + k * 0.34, z, 2.6, 0.05, 0.42); if (k < 2) for (let j = 0; j < 5; j++) if ((j * 5 + k * 3) % 7 > 1) for (const q of [-1, 1]) B.box([0xd33b3b, 0x2c6bd6, 0xf2c200, 0x3a3f4a, 0xf4efe2][(j + k * 2) % 5], x - 1.04 + j * 0.52 + q * 0.075, y + 0.13 + k * 0.34, z + 0.02, 0.11, 0.08, 0.27); }
  for (const q of [-1, 1]) B.box(0x6b4a2f, x + q * 1.33, y, z, 0.07, 0.84, 0.44);
  W.collide(x, y, z, 2.7, 0.9, 0.5);
}
/** pleated umbrella canopy (folded plates), top at y + h */
function umbrella(B, x, z, y, r, h, colA, colB, n = 16) {
  const pos = [], col = [], A = new THREE.Color(colA).toArray(), C = new THREE.Color(colB).toArray(), rim = (i) => { const a = i / n * Math.PI * 2, k = i % 2 ? 0.86 : 1; return [x + Math.cos(a) * r * k, y + (i % 2 ? 0.3 : 0), z + Math.sin(a) * r * k]; }, top = [x, y + h, z];
  for (let i = 0; i < n; i++) { const a = rim(i), b = rim(i + 1), c = i % 2 ? A : C; pos.push(...top, ...b, ...a, ...top, ...a, ...b); col.push(c, c.map((v) => v * 0.7)); }
  B.raw(pos, col, x, z); B.ball(GOLD, x, y + h + 0.12, z, 0.16, 0.2, 0.16);
}

export function buildMasjidComplex(W) {
  W.court = [[-23, -106.5, 23, -54.6]]; // paved: no grass
  decks(W);
  buildMasjid(W);
  buildWuduk(W);
}

function buildMasjid(W) {
  const B = W.B, t = 0.5, H = P + 7.3;
  const rect = { x0: -11, x1: 11, z0: -102, z1: -79 }, girl = { x0: 11, x1: 19, z0: -102, z1: -79 }, wing = { x0: -19, x1: -11 };
  const S = createShell(W, 'masjid', rect); S.H = H; S.t = t;
  const S2 = createShell(W, 'masjid', girl); S2.H = H; S2.t = t; // its own camera room: the view never leaves one side of the curtain for the other
  const cz = (rect.z0 + rect.z1) / 2, Lz = rect.z1 - rect.z0;

  // ---------------- terrace (floor of everything)
  const T = { x0: -21, x1: 21, z0: -104.5, z1: -62.7 };
  B.box(STONE, 0, 0, (T.z0 + T.z1) / 2, 42, P, T.z1 - T.z0, 0, 0.01); W.deck(T.x0, T.x1, T.z0, T.z1, P);
  for (const y of [0.04, P - 0.2]) { for (const [x, z, w, d] of [[-14, T.z1 + 0.03, 14, 0.06], [18.25, T.z1 + 0.03, 5.5, 0.06], [0, T.z0 - 0.03, 42, 0.06], [T.x0 - 0.03, -83.6, 0.06, 41.8], [T.x1 + 0.03, -83.6, 0.06, 41.8]]) B.box(DGREEN, x, y, z, w, 0.14, d, 0, 0); }

  // ---------------- grand stair (six steps of 15 cm) and the ramp beside it (1 in 7)
  for (let i = 1; i <= 6; i++) { const z = -59.1 - 0.6 * i + 0.3, h = 0.15 * i; B.box(i % 2 ? CREAM : WHITE, 0, 0, z, 14, h, 0.6, 0, 0.01); B.box(GOLD, 0, h, z + 0.25, 14, 0.008, 0.07, 0, 0); W.deck(-7, 7, z - 0.3, z + 0.3, h); }
  for (const s of [-1, 1]) { const x = s * 7.15; B.box(WHITE, x, 0, -60.9, 0.3, 0.55, 3.6); rail(W, x, -59.2, x, -62.7, 0.55, 0); post(W, s * 7.9, -59.3, 0, 2.2); }
  B.box(STONE, 8.4, 0, -61.65, 2.2, P, 2.1); W.deck(7.3, 9.5, -62.7, -60.6, P);
  B.slab(0xcfc2a2, [15.5, 0, -61.65], [9.4, P - 0.03, -61.65], 2.08, 0.08, 0); W.deck(9.5, 15.6, -62.7, -60.6, (x) => P * Math.max(0, Math.min(1, (15.5 - x) / 6)));
  B.raw([15.5, 0, -60.62, 9.5, P - 0.02, -60.62, 9.5, 0, -60.62], [new THREE.Color(STONE).toArray()], 12, -60.62);
  rail(W, 7.4, -60.55, 9.5, -60.55, P, 0); for (let i = 0; i < 4; i++) { const x0 = 9.5 + i * 1.5, y = P * (15.5 - x0 - 0.75) / 6; rail(W, x0, -60.55, x0 + 1.5, -60.55, y, 0); }

  // ---------------- balustrade round the terrace (open at the stair and the landing)
  rail(W, -21, -62.75, -7.15, -62.75, P, 0); rail(W, 9.5, -62.75, 21, -62.75, P, 0); rail(W, -21, -104.4, 21, -104.4, P, 0); for (const x of [-20.9, 20.9]) rail(W, x, -104.4, x, -62.75, P, 0);

  // ---------------- gateway at the top of the stair, with the name board
  const bounds = [-7, -2.9, 2.9, 7], az = -63.5;
  for (let i = 0; i < 3; i++) {
    const w = bounds[i + 1] - bounds[i], mid = (bounds[i] + bounds[i + 1]) / 2, big = i === 1, hB = big ? 4.4 : 3.7, aw = w - 0.8, ah = big ? 3.8 : 3.1;
    B.geo(spandrel(w, hB, aw, ah, 0.5), WHITE, mid, P + 0.006, az, 1, 1, 1, 0, 0, 0, 0); B.geo(archFrameGeo(aw - 0.05, ah - 0.025, 0.18, 0.62), GOLD, mid, P + 0.006, az, 1, 1, 1, 0, 0, 0, 0.02);
    B.box(GOLD, mid, P + hB, az, w + (big ? 0.2 : 0), 0.14, 0.7); B.box(GREEN, mid, P + hB + 0.14, az, w + (big ? 0.12 : 0), 0.26, 0.62);
  }
  for (const x of bounds) { W.collide(x, P, az, 0.8, 4, 0.6); for (const f of [-1, 1]) B.box(DGREEN, x, P, az + f * 0.28, 0.7, 0.6, 0.14); }
  B.box(WHITE, 0, P + 4.8, az, 5.8, 1.1, 0.4); B.box(GOLD, 0, P + 5.9, az, 6.1, 0.12, 0.6); B.prism(GREEN, 0, P + 6.02, az, 5.9, 0.6, 0.5);
  addSign(W, 'Masjid Kampung Ilmu', 0, P + 5.35, az + 0.34, 0, 5, 0.86, { bg: '#1f6b4a', fg: '#ffe9a8', hold: '' });
  for (const s of [-1, 1]) { const x = s * 7.45; B.box(WHITE, x, P + 3.7, az, 0.7, 0.8, 0.7); onion(B, x, P + 4.5, az, 0.42, 0.7, GREEN, LGREEN, GOLD, 12); B.box(WHITE, x, P, az, 0.5, 3.7, 0.5); W.collide(x, P, az, 0.5, 4, 0.5); }

  // ---------------- sahn: paving, axis, two reflecting pools, planting
  for (let i = -6; i <= 6; i++) for (let j = 0; j < 6; j++) { if (Math.abs(i) < 2) continue; B.box((i + j) % 2 ? 0xe9dcbc : 0xf1e6ca, i * 2.1, P, -65.2 - j * 2.13, 2.0, 0.012, 2.03, 0, 0); }
  B.box(0xb9d9c8, 0, P, -70.5, 5.6, 0.014, 12.6, 0, 0); for (const s of [-1, 1]) B.box(GOLD, s * 2.6, P + 0.014, -70.5, 0.12, 0.008, 12.5, 0, 0);
  for (let j = 0; j < 6; j++) { B.box(GREEN, 0, P + 0.014, -65.4 - j * 2.1, 1.05, 0.008, 1.05, Math.PI / 4, 0); B.box(CREAM, 0, P + 0.022, -65.4 - j * 2.1, 0.55, 0.008, 0.55, Math.PI / 4, 0); }
  for (const s of [-1, 1]) {
    const x = s * 4.9, z = -70.5;
    B.box(WATER, x, P, z, 3.0, 0.16, 7.6, 0, 0.02); for (const q of [-1, 1]) { B.box(WHITE, x + q * 1.62, P, z, 0.24, 0.32, 8.1); B.box(WHITE, x, P, z + q * 3.92, 3.0, 0.32, 0.24); }
    for (const dz of [-2.5, 0, 2.5]) { B.cyl(WHITE, x, P + 0.16, z + dz, 0.16, 0.24, 0.16, 8); B.cyl(0xdff4f6, x, P + 0.32, z + dz, 0.01, 0.07, dz ? 0.45 : 0.8, 6, 0, 0); }
    for (let k = 0; k < 6; k++) B.cyl(k % 2 ? 0x3f9e55 : 0x4fae50, x + ((k * 7) % 5 - 2) * 0.42, P + 0.165, z - 3 + k * 1.2, 0.22, 0.22, 0.015, 7);
    W.collide(x, P, z, 3.5, 0.5, 8.1);
    tree(W, s * 9.3, -66.3); tree(W, s * 9.3, -74); seat(W, s * 9.4, -70.4);
    post(W, s * 3, -65.3);
  }

  // ---------------- library pavilion (open to the courtyard) on the west
  { const x0 = -20.6, x1 = -14.4, z0 = -78.2, z1 = -70, y = P + 3.0;
    B.box(0xc9a06a, (x0 + x1) / 2, P, (z0 + z1) / 2, x1 - x0 - 0.12, 0.03, z1 - z0 - 0.12, 0, 0.03);
    B.box(WHITE, x0 + 0.15, P, (z0 + z1) / 2, 0.3, 3, z1 - z0); W.collide(x0 + 0.15, P, (z0 + z1) / 2, 0.3, 3, z1 - z0);
    for (const z of [z0 + 0.15, z1 - 0.15]) { B.box(WHITE, x0 + 1.7, P, z, 2.8, 1.0, 0.3); B.box(GOLD, x0 + 1.75, P + 1.0, z, 2.8, 0.08, 0.4); W.collide(x0 + 1.7, P, z, 2.8, 1.5, 0.3); }
    for (const z of [z0 + 0.25, (z0 + z1) / 2 - 1.4, (z0 + z1) / 2 + 1.4, z1 - 0.25]) column(W, B, x1 - 0.2, z, 3.0, 0.17, WHITE, GOLD, { y0: P });
    for (const z of [z0 + 0.25, z1 - 0.25]) column(W, B, x0 + 3.4, z, 3.0, 0.13, WHITE, GOLD, { y0: P });
    B.box(WOODD, x1 - 0.2, y - 0.1, (z0 + z1) / 2, 0.25, 0.24, z1 - z0); B.hip(DGREEN, (x0 + x1) / 2, y + 0.14, (z0 + z1) / 2, x1 - x0 + 1, 1.5, z1 - z0 + 1);
    W.collide((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.25, z1 - z0); // the camera stays under the roof
    addSign(W, 'Pustaka Masjid', x1 - 0.02, y - 0.38, (z0 + z1) / 2, Math.PI / 2, 2.4, 0.46, { bg: '#1f6b4a', fg: '#ffe9a8', hold: '' });
  }
  // ---------------- covered arcade down the west side of the courtyard, in front of the library
  { const x = -11.9, zs = [-77.9, -74.9, -71.9, -68.9], w = 3;
    for (const z of zs) column(W, B, x, z, 2.95, 0.15, WHITE, GOLD, { y0: P });
    for (let i = 0; i < 3; i++) B.geo(spandrel(w, 0.9, w - 0.4, 0.75, 0.16), WHITE, x, P + 2.05, zs[i] + w / 2, 1, 1, 1, Math.PI / 2, 0, 0, 0);
    B.box(WHITE, -13, P + 2.95, -73.4, 2.6, 0.12, 9.4, 0, 0.01); B.box(DGREEN, -13, P + 3.07, -73.4, 2.9, 0.18, 9.7, 0, 0.02); W.collide(-13, P + 2.95, -73.4, 2.6, 0.3, 9.4);
  }

  // ---------------- beduk pavilion: folded-plate umbrella over the drum
  { const x = -13.6, z = -66.6;
    B.box(CREAM, x, P, z, 3.4, 0.08, 3.4); for (const [a, b] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) { B.cyl(WOODD, x + a, P, z + b, 0.1, 0.12, 2.9, 8); B.link(GOLD, [x + a, P + 2.85, z + b], [x, P + 3.6, z], 0.035, 0.035, 5); W.collide(x + a, P, z + b, 0.26, 3, 0.26); }
    umbrella(B, x, z, P + 2.9, 2.7, 1.5, GREEN, DGREEN);
    for (const s of [-1, 1]) { B.box(WOODD, x + s * 0.55, P, z, 0.14, 0.95, 0.9); }
    B.link(0x9c5a33, [x - 0.85, P + 1.25, z], [x + 0.85, P + 1.25, z], 0.5, 0.5, 14); for (const s of [-1, 1]) { B.link(0xead9b0, [x + s * 0.85, P + 1.25, z], [x + s * 0.9, P + 1.25, z], 0.47, 0.47, 14); B.link(GOLD, [x + s * 0.72, P + 1.25, z], [x + s * 0.8, P + 1.25, z], 0.53, 0.53, 14); }
    W.collide(x, P, z, 1.9, 1.9, 1.0);
  }

  // ---------------- upper gallery: stair on the east (14 steps of 25 cm), a walk along the side and across the front of the hall
  for (let i = 1; i <= 14; i++) { const run = 5.9 / 14, z = -64.4 - run * (i - 0.5), h = P + 0.25 * i; B.box(i % 2 ? CREAM : WHITE, 15.2, P, z, 2.4, h - P, run, 0, 0.01); W.deck(14, 16.4, z - run / 2, z + run / 2, h); }
  for (const x of [14.02, 16.38]) { for (let i = 0; i < 7; i++) { const run = 5.9 / 7; rail(W, x, -64.4 - run * i, x, -64.4 - run * (i + 1), P + 0.5 * i + 0.3, P - 0.1); } }
  for (const [x0, x1, z0, z1] of [[14, 20.8, -79, -70.3], [-11, 14, -79, -76.5]]) {
    B.box(WHITE, (x0 + x1) / 2, UP - 0.25, (z0 + z1) / 2, x1 - x0, 0.25, z1 - z0, 0, 0.01); B.box(0xb9d9c8, (x0 + x1) / 2, UP, (z0 + z1) / 2, x1 - x0 - 0.1, 0.012, z1 - z0 - 0.1, 0, 0);
    W.deck(x0, x1, z0, z1, UP, false); W.collide((x0 + x1) / 2, UP - 0.25, (z0 + z1) / 2, x1 - x0, 0.25, z1 - z0);
  }
  B.box(GREEN, 1.5, UP - 0.42, -76.56, 25, 0.17, 0.12); B.box(GREEN, 17.4, UP - 0.42, -70.36, 6.8, 0.17, 0.12); B.box(GREEN, 14.06, UP - 0.42, -73.4, 0.12, 0.16, 6);
  rail(W, -11, -76.55, 14, -76.55, UP); rail(W, -10.95, -78.95, -10.95, -76.55, UP); rail(W, 14.05, -76.55, 14.05, -70.35, UP); rail(W, 16.4, -70.35, 20.75, -70.35, UP); rail(W, 20.75, -79, 20.75, -70.35, UP); rail(W, 19, -78.95, 20.75, -78.95, UP);
  for (const [x, z] of [[-10.8, -76.75], [-6.8, -76.75], [-2.6, -76.75], [2.6, -76.75], [6.8, -76.75], [10.8, -76.75], [14.25, -76.75], [20.55, -76.75], [20.55, -70.6], [17, -70.6]]) column(W, B, x, z, UP - P - 0.25, 0.16, WHITE, GOLD, { y0: P });
  for (let i = 0; i < 6; i++) { const x = [-10.8, -6.8, -2.6, 2.6, 6.8, 10.8][i], n = [-6.8, -2.6, 2.6, 6.8, 10.8, 14.25][i]; if (i === 2) continue; B.geo(spandrel(n - x, 0.9, n - x - 0.5, 0.75, 0.16), WHITE, (x + n) / 2, UP - 1.15, -76.75, 1, 1, 1, 0, 0, 0, 0); }
  seat(W, 19, -78.3, UP); seat(W, 18.6, -73.5, UP); tree(W, 20, -71.2, UP, false); tree(W, 20, -75.8, UP, false); tree(W, -10.3, -78.4, UP, false); post(W, 16.8, -78.6, UP, 2.2); post(W, -6, -78.6, UP, 2.2); post(W, 6, -78.6, UP, 2.2);

  // ---------------- men's hall and women's room
  const doorM = { side: 's', u: 0, w: 3.6, h: P + 2.9 }, curtain = { side: 'e', u: -91, w: 15, h: P + 4.4 };
  walls(W, S, rect, t, H, WHITE, [doorM, curtain], { plinth: P + 0.3, plinthCol: DGREEN, frame: WOODD });
  const doorW = { side: 's', u: 16, w: 2.4, h: P + 2.5 };
  walls(W, S2, girl, t, H, WHITE, [doorW, { side: 'w', u: cz, w: Lz - 0.5, h: H }], { plinth: P + 0.3, plinthCol: DGREEN, frame: WOODD });
  for (const [Sx, r, d] of [[S, rect, doorM], [S2, girl, doorW]]) for (const k of [-1, 1]) { // door leaves folded back against the outer wall
    const w = d.w / 2 - 0.05, u = d.u + k * (d.w / 2 + 0.14 + w / 2), h = d.h - P - 0.12;
    wallBox(Sx.B, r, 's', 0x8a5530, u, P + 0.03, 0.09, w, h, 0.07); wallBox(Sx.B, r, 's', 0x6f4326, u, P + h * 0.12, 0.13, w - 0.24, h * 0.32, 0.03); wallBox(Sx.B, r, 's', 0x6f4326, u, P + h * 0.52, 0.13, w - 0.24, h * 0.4, 0.03); wallBox(Sx.B, r, 's', GOLD, u - k * (w / 2 - 0.1), P + h * 0.45, 0.16, 0.05, 0.2, 0.05);
  }
  addSign(W, 'Ruang Solat Lelaki', 5.3, P + 2.2, rect.z1 + 0.11, 0, 2.6, 0.55, { bg: '#1f6b4a', fg: '#ffe9a8', shell: S, hold: '' });
  addSign(W, 'Ruang Solat Wanita', 12.45, P + 2.2, girl.z1 + 0.11, 0, 1.9, 0.55, { bg: '#8a3f5e', fg: '#fff1d6', shell: S2, hold: '' });
  for (const u of [-8.6, 8.6]) archWin(W, S, rect, t, 's', u, P + 0.8, 1.6, 2.2);
  for (const u of [-8.4, -4.2, 0, 4.2, 8.4]) archWin(W, S, rect, t, 's', u, UP + 0.7, 1.2, 1.9);
  for (const u of [-7.2, 7.2]) archWin(W, S, rect, t, 'n', u, P + 1.3, 2.0, 4.4);
  for (let i = 0; i < 4; i++) archWin(W, S, rect, t, 'w', -98 + i * 5, P + 1.4, 1.8, 4.2, GOLD, { outer: false });
  for (const u of [-96.5, -91, -85.5]) { archWin(W, S2, girl, t, 'e', u, P + 1.2, 1.7, 3.2); }
  for (const u of [13, 17]) archWin(W, S2, girl, t, 'n', u, P + 1.2, 1.5, 3.0);
  for (const u of [13.4, 17]) archWin(W, S2, girl, t, 's', u, UP + 0.7, 1.2, 1.9);

  // west wing (imam's room and store, closed): matches the women's room on the other side
  { const w = wing.x1 - wing.x0, x = (wing.x0 + wing.x1) / 2; B.box(WHITE, x, P, cz, w, H - P, Lz, 0, 0.01); W.collide(x, 0, cz, w, H, Lz);
    for (const u of [-96.5, -91, -85.5]) for (const [off, trim] of [[0.03, null]]) { W.G.geo(archGlassGeo(1.7, 3.2), 0xffffff, wing.x0 - off, P + 1.2, u, 1, 1, 1, -Math.PI / 2, 0, 0, 0); B.geo(archFrameGeo(1.66, 3.18, 0.17, 0.14), GOLD, wing.x0 - 0.06, P + 1.21, u, 1, 1, 1, -Math.PI / 2, 0, 0, 0.03); }
    for (const u of [-17, -13]) for (const y of [P + 1.2, UP + 0.7]) { W.G.geo(archGlassGeo(1.3, 1.88), 0xffffff, u, y, rect.z1 + 0.03, 1, 1, 1, 0, 0, 0, 0); B.geo(archFrameGeo(1.26, 1.86, 0.15, 0.12), GOLD, u, y + 0.01, rect.z1 + 0.06, 1, 1, 1, 0, 0, 0, 0.03); }
  }

  // outer trim along the whole front and sides
  const all = { x0: -19, x1: 19, z0: -102, z1: -79 };
  for (const [y, h, o, c] of [[H - 1.0, 0.18, 0.12, GOLD], [H - 0.34, 0.34, 0.25, GREEN]]) band(S.B, all, y, h, o, c);
  tileBand(S.B, all, H - 0.78, 0.4, 0.06, CREAM, [LGREEN, GREEN], 0.9);

  // ---------------- roofs: slab, battlements, drum and great dome, corner domes, the two wing domes
  const topY = H + 0.35, R = S.R;
  R.box(DGREEN, 0, H, cz, 38.7, 0.35, Lz + 0.7); R.box(0xfaf5e8, 0, H - 0.06, cz, 21, 0.06, Lz - 1, 0, 0); S2.R.box(0xfff0e4, 15, H - 0.06, cz, 8 - 1, 0.06, Lz - 1, 0, 0);
  for (const s of [-1, 1]) { R.box(WHITE, 0, topY, cz + s * (Lz / 2 + 0.12), 38.5, 0.3, 0.3); R.box(WHITE, s * 19.12, topY, cz, 0.3, 0.3, Lz - 0.1); for (let i = 0; i < 20; i++) R.prism(WHITE, -19 + i * 2, topY + 0.3, cz + s * (Lz / 2 + 0.12), 0.28, 0.62, 1.1, Math.PI / 2); for (let i = 0; i < 12; i++) R.prism(WHITE, s * 19.12, topY + 0.3, cz - 11 + i * 2, 0.28, 0.62, 1.1, 0); }
  const dz = cz;
  R.cyl(WHITE, 0, topY, dz, 7.1, 7.3, 2.6, 24); R.cyl(GREEN, 0, topY, dz, 7.42, 7.5, 0.4, 24); R.cyl(GOLD, 0, topY + 2.45, dz, 7.45, 7.25, 0.3, 24);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.131, c = Math.cos(a), s = Math.sin(a), ry = Math.PI / 2 - a, p = 7.24; R.geo(archGlassGeo(1.1, 1.5), 0x8fd0e4, c * p, topY + 0.65, dz + s * p, 1, 1, 1, ry, 0, 0, 0); R.geo(archFrameGeo(1.06, 1.48, 0.15, 0.3), GOLD, c * (p - 0.06), topY + 0.66, dz + s * (p - 0.06), 1, 1, 1, ry, 0, 0, 0); }
  onion(R, 0, topY + 2.75, dz, 7.1, 7.2, GREEN, LGREEN, GOLD, 28);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = sx * 8.8, z = cz + sz * 9.4; R.cyl(WHITE, x, topY, z, 1.35, 1.45, 1.1, 10); onion(R, x, topY + 1.1, z, 1.35, 1.8, GREEN, LGREEN, GOLD, 12); }
  for (const x of [-15, 15]) { R.cyl(WHITE, x, topY, cz, 2.6, 2.8, 1.4, 14); R.cyl(GOLD, x, topY + 1.3, cz, 2.75, 2.65, 0.18, 14); onion(R, x, topY + 1.48, cz, 2.6, 3.0, GREEN, LGREEN, GOLD, 16); }

  // shoes off at the doors
  racks(W, -5.6, rect.z1 + 0.28); racks(W, 5.6, rect.z1 + 0.28); racks(W, 12.1, girl.z1 + 0.28);

  // ---------------- minarets on the two front corners of the terrace
  for (const sx of [-1, 1]) {
    const x = sx * 19, z = -66.2, half = (y) => (1.9 - 0.3 * y / 12) * Math.SQRT1_2;
    B.cyl(WHITE, x, 0, z, 1.6, 1.9, 12, 4, Math.PI / 4); W.collide(x, 0, z, 3.0, 12, 3.0);
    B.cyl(DGREEN, x, P, z, 2.0, 2.04, 0.7, 4, Math.PI / 4); B.cyl(GOLD, x, P + 0.7, z, 2.03, 2.03, 0.1, 4, Math.PI / 4); B.cyl(GOLD, x, 11.9, z, 2.05, 1.7, 0.3, 8, Math.PI / 8);
    for (const y of [4.6, 8.3]) { B.cyl(GREEN, x, y, z, 1.9, 1.9, 0.34, 4, Math.PI / 4); for (const d of [-0.08, 0.34]) B.cyl(GOLD, x, y + d, z, 1.96, 1.96, 0.08, 4, Math.PI / 4); }
    for (const y of [2.4, 5.8, 9.5]) for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, d = half(y + 0.8), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; W.G.geo(archGlassGeo(0.6, 1.5), 0xffffff, px + Math.sin(a) * 0.05, y, pz + Math.cos(a) * 0.05, 1, 1, 1, a, 0, 0, 0); B.geo(archFrameGeo(0.56, 1.48, 0.12, 0.26), GOLD, px, y + 0.01, pz, 1, 1, 1, a, 0, 0, 0.02); }
    B.cyl(WHITE, x, 12.2, z, 1.2, 1.32, 5.1, 8, Math.PI / 8); B.cyl(GREEN, x, 14.4, z, 1.36, 1.36, 0.3, 8, Math.PI / 8); B.cyl(GOLD, x, 17.2, z, 1.95, 1.3, 0.4, 8, Math.PI / 8);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; B.box(WHITE, x + Math.cos(a) * 1.72, 17.6, z + Math.sin(a) * 1.72, 0.09, 0.75, 0.09, -a); } B.cyl(GOLD, x, 18.35, z, 1.9, 1.9, 0.09, 8, Math.PI / 8);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; B.cyl(WHITE, x + Math.cos(a) * 1.0, 18.44, z + Math.sin(a) * 1.0, 0.1, 0.12, 2.4, 6); } B.cyl(0xb9d9c8, x, 18.44, z, 1.6, 1.6, 0.05, 8, Math.PI / 8); B.cyl(GREEN, x, 20.84, z, 1.42, 1.25, 0.24, 8, Math.PI / 8);
    onion(B, x, 21.1, z, 1.22, 2.0, GREEN, LGREEN, GOLD, 12); W.L.cyl(0xffffff, x, 18.49, z, 0.35, 0.3, 0.8, 8);
  }

  // ---------------- plaza in front of the stair: tiles, centre path, hedges, lamps
  B.box(0xd8ccae, 0, 0, -58.95, 36, 0.04, 8.7, 0, 0);
  for (let i = -8; i <= 8; i++) for (let j = 0; j < 2; j++) { if (Math.abs(i) < 2) continue; B.box((i + j) % 2 ? 0xe6d9b8 : 0xf1e6ca, i * 2.08, 0.04, -55.75 - j * 2.13, 1.98, 0.012, 2.03, 0, 0); }
  B.box(0xb9d9c8, 0, 0.04, -56.85, 5.9, 0.014, 4.4, 0, 0); for (let j = 0; j < 2; j++) B.box(GREEN, 0, 0.054, -55.8 - j * 2.1, 1.05, 0.008, 1.05, Math.PI / 4, 0);
  for (const sx of [-1, 1]) { B.box(0x8a6a4a, sx * 15.4, 0, -57.2, 3.7, 0.22, 1.1); B.rbox(0x3f9a46, sx * 15.4, 0.2, -57.2, 3.5, 0.6, 0.9, 0.12); for (let k = 0; k < 9; k++) B.ball(k % 3 ? 0xfff3e0 : 0xff8fb8, sx * 15.4 - 1.5 + k * 0.38, 0.8, -57.2 + (k % 2 ? 0.2 : -0.18), 0.09, 0.07, 0.09, 0, 0); W.collide(sx * 15.4, 0, -57.2, 3.7, 0.8, 1.1); post(W, sx * 12, -57.4, 0, 3.2); }

  buildDalam(W, S, S2, rect, girl, { H, t, P });
  for (const [x, z, r] of [[-9, -70, 5], [9, -70, 5], [0, -77.5, 5]]) W.pool(x, z, r, P + 0.07, 0.6);
  W.reserve(0, -80.5, 46, 54, 1);
  W.masjid = { rect, S };
}
