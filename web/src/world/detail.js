// Building parts shared by the houses, shops, school and mosque: roofs, doors, hanging lamps, fans, awnings, pots.
import * as THREE from 'three';
import { wallBox, prep } from './util.js';

const dark = (c, k = 0.74) => new THREE.Color(c).multiplyScalar(k).getHex(), pale = (c, k = 0.3) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k).getHex();
export { dark, pale };

/** tiled gable roof resting on the wall tops of rect: eaves hang over, gable walls below, barge boards, gutters with pipes to the ground, ridge cap.
 *  wall = colour of the two gable ends; vent = colour of the louvre in them; pipes = colour or null */
export function gableRoof(S, rect, H, rise, over, col, { wall = 0xf3ead6, trim = 0xf3ead6, vent = 0x8a6a4a, pipes = 0xd9d4c6, finial = null, tails = false, axis = null } = {}) {
  const w = rect.x1 - rect.x0, d = rect.z1 - rect.z0, cx = (rect.x0 + rect.x1) / 2, cz = (rect.z0 + rect.z1) / 2, X = axis ? axis === 'x' : w >= d, half = (X ? d : w) / 2, L = (X ? w : d) / 2 + over, k = rise / half, B = S.R;
  const P = (u, y, v) => (X ? [cx + u, y, cz + v] : [cx + v, y, cz + u]), bx = (c, u, y, v, a, h, b, j) => { const [x, , z] = P(u, 0, v); B.box(c, x, y, z, X ? a : b, h, X ? b : a, 0, j); };
  B.prism(wall, cx, H, cz, (X ? w : d), rise, half * 2, X ? 0 : Math.PI / 2, 0.02);
  const n = 1 / Math.hypot(1, k), up = 0.03, yAt = (v) => H + rise - k * Math.abs(v) + up, eave = half + over;
  for (const s of [-1, 1]) {
    B.slab(dark(wall, 0.72), P(0, yAt(eave) + 0.05, s * eave), P(0, yAt(0) + 0.05, 0), L * 2, 0.09, 0);                        // boards under the tiles
    const e = 0.05 / n + 0.065; B.tiles(col, P(-L, yAt(eave + 0.06) + e, s * (eave + 0.06)), P(L, yAt(eave + 0.06) + e, s * (eave + 0.06)), P(L, yAt(0) + e, 0), P(-L, yAt(0) + e, 0));
    for (const q of [-1, 1]) B.slab(trim, P(q * (L + 0.035), yAt(eave + 0.08) + 0.06, s * (eave + 0.08)), P(q * (L + 0.035), yAt(0) + 0.06, 0), 0.08, 0.3, 0);
    const gy = yAt(eave) - 0.1; bx(trim, 0, gy, s * (eave + 0.03), L * 2, 0.17, 0.06, 0.02); bx(pale(pipes ?? trim, 0.1), 0, gy + 0.03, s * (eave + 0.14), L * 2 + 0.06, 0.11, 0.15, 0.02); // fascia, gutter
    if (pipes != null) for (const q of [-1, 1]) { const u = q * (L - over - 0.22), a = P(u, gy + 0.05, s * (eave + 0.12)), b = P(u, gy - 0.42, s * (half + 0.13)), c = P(u, 0, s * (half + 0.13)); S.B.link(pipes, a, b, 0.05, 0.05, 6); S.B.link(pipes, b, c, 0.05, 0.05, 6); }
    if (tails) for (let u = -L + 0.5; u < L; u += 1.3) { const a = P(u, yAt(eave - 0.05) - 0.04, s * (eave - 0.05)), b = P(u, yAt(half - 0.1) - 0.04, s * (half - 0.1)); B.slab(dark(trim, 0.7), a, b, 0.1, 0.12, 0.02); }
  }
  const r = yAt(0) + 0.14; B.link(dark(col), P(-L - 0.09, r, 0), P(L + 0.09, r, 0), 0.17, 0.17, 6); for (let u = -L + 0.4; u < L; u += 1.15) B.link(dark(col, 0.86), P(u - 0.06, r, 0), P(u + 0.06, r, 0), 0.21, 0.21, 6);
  const g = (X ? w : d) / 2; if (rise > 1.2) for (const q of [-1, 1]) { const y = H + rise * 0.28, vh = rise * 0.34; bx(trim, q * (g + 0.03), y - 0.08, 0, 0.1, vh + 0.16, vh * 1.5 + 0.16, 0.02); for (let i = 0; i < 4; i++) bx(i % 2 ? vent : dark(vent), q * (g + 0.07), y + i * vh / 4, 0, 0.07, vh / 4, vh * 1.5, 0); }
  if (finial != null) for (const q of [-1, 1]) { const [x, , z] = P(q * (L + 0.05), 0, 0); B.cyl(finial, x, r, z, 0.02, 0.09, 0.75, 5); B.ball(finial, x, r + 0.28, z, 0.13, 0.1, 0.13, 0); }
}

/** the door leaves, folded back flat on the outer wall beside the opening */
export function doorLeaves(S, rect, door, col, { glass = null } = {}) {
  const w = door.w / 2 - 0.02, h = door.h - 0.1, b = (c, u, y, o, a, e, d, j) => wallBox(S.B, rect, door.side, c, u, y, o, a, e, d, j);
  for (const k of [-1, 1]) {
    const u = door.u + k * (door.w / 2 + 0.12 + w / 2); b(col, u, 0.05, 0.115, w, h, 0.07, 0.02);
    if (glass != null) { b(pale(col), u, h * 0.42, 0.155, w - 0.24, h * 0.5, 0.05, 0); b(glass, u, h * 0.44, 0.17, w - 0.34, h * 0.46, 0.05, 0); } else b(dark(col, 0.86), u, h * 0.5, 0.155, w - 0.26, h * 0.42, 0.05, 0);
    b(dark(col, 0.86), u, 0.2, 0.155, w - 0.26, h * 0.3, 0.05, 0); b(0xe3b84a, u + k * (w / 2 - 0.09), h * 0.44, 0.175, 0.05, 0.22, 0.06, 0);
    for (const y of [0.3, h - 0.35]) b(0x4a4f58, u - k * (w / 2 + 0.02), y, 0.115, 0.05, 0.16, 0.1, 0);
  }
}

/** lamp on a cord from the ceiling at height H. In an open pavilion it belongs to the roof (see index.js for the bulb) */
export function hangLamp(W, S, x, z, H, { drop = 0.4, r = 0.26, col = 0x2c3440, pool = 5, glow = 0.8 } = {}) {
  const B = S.open ? S.R : S.B, y = H - drop; B.cyl(col, x, H - 0.07, z, 0.1, 0.1, 0.08, 8); B.box(col, x, y, z, 0.03, drop - 0.05, 0.03); B.cyl(col, x, y - 0.12, z, 0.07, r, 0.16, 10);
  W.L.cyl(0xffffff, x, y - 0.17, z, r * 0.72, r * 0.6, 0.07, 10); if (pool) W.pool(x, z, pool, 0.07, glow);
}
/** ceiling fan; all fans are one instanced mesh that turns by itself */
export const fan = (W, S, x, z, H, r = 0.85) => { S.B.cyl(0xe8e4d8, x, H - 0.2, z, 0.05, 0.05, 0.16, 6); W.fans.push([x, H - 0.24, z, r]); };
export function fanGeo(B) {
  B.cyl(0xe8e4d8, 0, -0.06, 0, 0.16, 0.12, 0.12, 8, 0, 0); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; B.box(0xc9a06a, Math.cos(a) * 0.58, -0.02, Math.sin(a) * 0.58, 0.84, 0.03, 0.17, -a, 0); }
  return B.merged();
}
/** beams under the ceiling and a cornice round the room */
export function ceiling(S, rect, t, H, col, n = 3) {
  const x0 = rect.x0 + t, x1 = rect.x1 - t, z0 = rect.z0 + t, z1 = rect.z1 - t, w = x1 - x0, d = z1 - z0, B = S.R, y = H - 0.05;
  for (const z of [z0 + 0.06, z1 - 0.06]) B.box(col, (x0 + x1) / 2, y - 0.16, z, w, 0.16, 0.12, 0, 0.02); for (const x of [x0 + 0.06, x1 - 0.06]) B.box(col, x, y - 0.16, (z0 + z1) / 2, 0.12, 0.16, d - 0.24, 0, 0.02);
  for (let i = 1; i <= n; i++) if (w >= d) B.box(col, x0 + w * i / (n + 1), y - 0.11, (z0 + z1) / 2, 0.16, 0.11, d - 0.24, 0, 0.02); else B.box(col, (x0 + x1) / 2, y - 0.11, z0 + d * i / (n + 1), w - 0.24, 0.11, 0.16, 0, 0.02);
}

/** striped shop awning over the south wall: sloped cloth, scalloped front, frame and two posts */
export function awning(W, S, x0, x1, z, yHi, yLo, deep, colA, colB, { step = 0.7, posts = true } = {}) {
  const B = S.B, n = Math.round((x1 - x0) / step), w = (x1 - x0) / n, zz = z + deep, pos = [], col = [];
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? colB : colA, x = x0 + (i + 0.5) * w; B.slab(c, [x, yLo, zz], [x, yHi, z + 0.02], w, 0.05, 0);
    const e = new THREE.Color(dark(c, 0.93)).toArray(), l = x - w / 2, r = x + w / 2, y = yLo + 0.01, m = yLo - 0.17, f = zz + 0.012; // hanging tongue, seen from the front and from below
    for (const s of [0, 1]) { const q = [[l, y], [l, m], [l + w * 0.25, m - 0.08], [r - w * 0.25, m - 0.08], [r, m], [r, y]]; for (let k = 1; k < 5; k++) { const T = [q[0], q[k], q[k + 1]]; if (s) T.reverse(); for (const p of T) pos.push(p[0], p[1], f - s * 0.02); col.push(e); } }
  }
  B.raw(pos, col, (x0 + x1) / 2, z); B.box(0x4a5260, (x0 + x1) / 2, yLo - 0.09, zz - 0.06, x1 - x0, 0.05, 0.05);
  for (const x of [x0 + 0.08, x1 - 0.08]) if (posts) { B.cyl(0x4a5260, x, 0, zz - 0.06, 0.045, 0.045, yLo - 0.05, 8); B.cyl(0x3a424e, x, 0, zz - 0.06, 0.09, 0.12, 0.12, 8); W.collide(x, 0, zz - 0.06, 0.2, 2.5, 0.2); } else B.link(0x4a5260, [x, yLo - 0.06, zz - 0.08], [x, yLo - 0.7, z + 0.02], 0.03, 0.03, 5);
}

/** clapboard: thin shadow lines along the outside of the walls; gaps = [{side, u, w, h}] stay free up to h */
export function siding(B, rect, y0, y1, col, { step = 0.4, gaps = [], sides = ['n', 's', 'e', 'w'] } = {}) {
  for (const s of sides) { const X = s === 'n' || s === 's', a = X ? rect.x0 : rect.z0, b = X ? rect.x1 : rect.z1;
    for (let y = y0; y < y1 - 0.05; y += step) { let c = a; for (const g of [...gaps.filter((q) => q.side === s && y > (q.y ?? 0) - 0.03 && y < (q.y ?? 0) + q.h + 0.03).sort((p, q) => p.u - q.u), { u: b + 1, w: 2 }]) { const e = Math.min(b, g.u - g.w / 2); if (e - c > 0.15) wallBox(B, rect, s, col, (c + e) / 2, y, 0.008, e - c, 0.035, 0.03, 0); c = g.u + g.w / 2; } } }
}
/** round timber or white column with foot and head */
export function column(W, B, x, z, h, r, col, trim, { y0 = 0, solid = true } = {}) {
  B.cyl(col, x, y0, z, r * 0.88, r, h - 0.02, 10); B.box(trim, x, y0, z, r * 2.7, 0.16, r * 2.7); B.cyl(trim, x, y0 + 0.16, z, r * 1.12, r * 1.3, 0.12, 10); B.cyl(trim, x, y0 + h - 0.24, z, r * 1.3, r * 0.95, 0.14, 10); B.box(trim, x, y0 + h - 0.1, z, r * 2.7, 0.1, r * 2.7);
  if (solid) W.collide(x, 0, z, r * 2, y0 + h, r * 2);
}
/** flower pot: k picks the plant */
export function pot(W, x, z, col = 0x3f9a46, s = 1, k = 0, solid = true) {
  const B = W.B; B.cyl(0xb5623f, x, 0, z, 0.24 * s, 0.17 * s, 0.36 * s, 9); B.cyl(0xc9744c, x, 0.34 * s, z, 0.28 * s, 0.27 * s, 0.08 * s, 9); B.cyl(0x5a4030, x, 0.4 * s, z, 0.22 * s, 0.22 * s, 0.03 * s, 9);
  if (k === 1) for (let i = 0; i < 7; i++) { const a = i * 0.9, l = 0.34 + (i % 3) * 0.08, m = [x + Math.cos(a) * l * 0.55 * s, 0.78 * s + (i % 2) * 0.12 * s, z + Math.sin(a) * l * 0.55 * s]; B.slab(i % 2 ? col : dark(col, 0.86), [x, 0.4 * s, z], m, 0.11 * s, 0.02, 0.04); B.slab(pale(col, 0.12), m, [x + Math.cos(a) * l * 1.3 * s, 0.7 * s + (i % 2) * 0.1 * s, z + Math.sin(a) * l * 1.3 * s], 0.09 * s, 0.02, 0.04); }
  else { B.ball(0x3f9a46, x, 0.62 * s, z, 0.3 * s, 0.26 * s, 0.3 * s, 1); for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; B.ball(col, x + Math.cos(a) * 0.23 * s, (0.7 + (i % 2) * 0.12) * s, z + Math.sin(a) * 0.23 * s, 0.075 * s, 0.075 * s, 0.075 * s, 0, 0); } }
  if (solid) W.collide(x, 0, z, 0.46 * s, 0.8 * s, 0.46 * s);
}
/** shallow steps up to a door: `n` steps of `rise` x `run`, the lowest one furthest out */
export function steps(W, B, rect, side, u, w, n, rise, run, col) { for (let i = 0; i < n; i++) { const h = rise * (n - i), o = run * (i + 0.5); wallBox(B, rect, side, i % 2 ? col : pale(col, 0.12), u, 0, o, w + i * 0.16, h, run, 0.01); const X = side === 'n' || side === 's'; W.collide(X ? u : side === 'e' ? rect.x1 + o : rect.x0 - o, 0, X ? (side === 's' ? rect.z1 + o : rect.z0 - o) : u, X ? w + i * 0.16 : run, h, X ? run : w + i * 0.16); } }
/** pointed dome with a gentle bulge, panels in two greens, gold rings and a crescent */
const ONION = [[0.93, 0], [1, 0.08], [1.035, 0.18], [1.02, 0.3], [0.93, 0.44], [0.77, 0.58], [0.55, 0.71], [0.32, 0.82], [0.14, 0.91], [0.05, 1]];
let crescent;
export function onion(B, x, y0, z, r, h, colA, colB, gold, seg = 24) {
  crescent ??= prep(new THREE.TorusGeometry(1, 0.17, 6, 14, Math.PI * 1.5));
  B.lathe(colA, colB, x, y0, z, r, h, ONION, seg, 2); B.cyl(gold, x, y0 - r * 0.035, z, r * 0.99, r * 1.02, r * 0.07, seg); const t = Math.max(0.35, r * 0.2);
  B.cyl(gold, x, y0 + h * 0.97, z, t * 0.12, t * 0.3, t * 1.5, 7); B.ball(gold, x, y0 + h + t * 0.55, z, t * 0.42, t * 0.36, t * 0.42, 1); B.ball(gold, x, y0 + h + t * 1.3, z, t * 0.24, t * 0.22, t * 0.24, 1); B.geo(crescent, gold, x, y0 + h + t * 2.05, z, t * 0.5, t * 0.5, t * 0.5, 0, 0, Math.PI * 0.75);
}
