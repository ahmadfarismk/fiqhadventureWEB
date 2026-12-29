// Small reusable props: fences, street lamps, benches, bins, mailboxes, crates, flag.
import * as THREE from 'three';
import { aabb, noBase, prep } from './util.js';

/** which wall the door is on + outward normal, from PLACES entry */
export function doorSide(p) {
  const dx = p.door[0] - p.c[0], dz = p.door[1] - p.c[1];
  const ex = Math.abs(dx) - p.size[0] / 2, ez = Math.abs(dz) - p.size[1] / 2;
  if (ez >= ex) return dz > 0 ? { side: 's', n: [0, 1], u: p.door[0] } : { side: 'n', n: [0, -1], u: p.door[0] };
  return dx > 0 ? { side: 'e', n: [1, 0], u: p.door[1] } : { side: 'w', n: [-1, 0], u: p.door[1] };
}

let picketG; // board with a pointed top, 1 x 1 x 1, foot at 0, no underside
const picket = () => picketG ??= noBase(prep(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.5, 0], [0.5, 0], [0.5, 0.86], [0, 1], [-0.5, 0.86]].map((p) => new THREE.Vector2(...p))), { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5)));
/** straight axis-aligned fence run with capped posts, rails and optional pickets. */
export function fenceRun(W, x0, z0, x1, z1, { h = 0.95, col = 0xf3ecd8, post = 0xd9cfb4, pickets = false, collide = true, knob = null } = {}) {
  const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.1) return;
  const horiz = Math.abs(z1 - z0) < 0.01, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, nPost = Math.max(1, Math.round(len / 2.2)), gap = len / nPost, at = (d, o = 0) => (horiz ? [x0 + Math.sign(x1 - x0 || 1) * d, z0 + o] : [x0 + o, z0 + Math.sign(z1 - z0 || 1) * d]);
  const seen = W.posts ??= new Set(); // runs that meet share the corner post
  for (let i = 0; i <= nPost; i++) { const [x, z] = at(i * gap), k = x.toFixed(1) + ',' + z.toFixed(1); if (seen.has(k)) continue; seen.add(k); W.B.box(post, x, 0, z, 0.15, h + 0.08, 0.15); W.B.pyr(post, x, h + 0.08, z, 0.22, 0.1, 0.22); if (knob != null) { W.B.cyl(knob, x, h + 0.14, z, 0.03, 0.06, 0.12, 6); W.B.ball(knob, x, h + 0.33, z, 0.1, 0.12, 0.1, 0); } }
  for (const y of [h * 0.28, h * 0.72]) W.B.box(col, cx, y, cz, horiz ? len - 0.14 : 0.05, 0.09, horiz ? 0.05 : len - 0.14, 0, 0.02);
  if (pickets) for (let i = 0; i < nPost; i++) { const n = Math.max(1, Math.round((gap - 0.2) / 0.46)); for (let k = 0; k < n; k++) { const [x, z] = at(i * gap + 0.1 + (gap - 0.2) * (k + 0.5) / n, 0.045); W.B.geo(picket(), col, x, 0.04, z, 0.17, h - 0.02, 0.035, horiz ? 0 : Math.PI / 2, 0, 0, 0.03); } }
  if (collide) W.colliders.push(aabb(cx, 0, cz, horiz ? len : 0.2, h, horiz ? 0.2 : len));
}

/** fenced rectangle with an optional gap on one side. gap = {side:'n'|'s'|'e'|'w', u, w} */
export function fenceRect(W, x0, z0, x1, z1, gap, opts) {
  const side = (s, ax, az, bx, bz) => {
    if (gap && gap.side === s) {
      const horiz = s === 'n' || s === 's';
      if (horiz) { fenceRun(W, ax, az, gap.u - gap.w / 2, bz, opts); fenceRun(W, gap.u + gap.w / 2, az, bx, bz, opts); }
      else { fenceRun(W, ax, az, bx, gap.u - gap.w / 2, opts); fenceRun(W, ax, gap.u + gap.w / 2, bx, bz, opts); }
    } else fenceRun(W, ax, az, bx, bz, opts);
  };
  side('n', x0, z0, x1, z0); side('s', x0, z1, x1, z1); side('w', x0, z0, x0, z1); side('e', x1, z0, x1, z1);
}

/** street lamp; arm points along (ax, az). Registers glow, ground pool and halo. */
export function lamp(W, x, z, ax = 0, az = 1, h = 4.3) {
  const B = W.B, l = Math.hypot(ax, az) || 1, dx = ax / l, dz = az / l, hx = x + ax * 0.8, hz = z + az * 0.8, IRON = 0x36404d, DARK = 0x272f3a;
  B.cyl(IRON, x, 0.3, z, 0.055, 0.075, h - 0.3, 7); B.cyl(DARK, x, 0, z, 0.13, 0.19, 0.4, 8); B.cyl(IRON, x, 0.4, z, 0.09, 0.12, 0.07, 8); B.cyl(DARK, x, h - 0.75, z, 0.09, 0.09, 0.08, 8); B.ball(DARK, x, h + 0.03, z, 0.09, 0.11, 0.09, 0);
  B.link(IRON, [x, h - 0.1, z], [hx + dx * 0.06, h - 0.1, hz + dz * 0.06], 0.035, 0.035, 6); B.link(IRON, [x, h - 0.68, z], [x + ax * 0.5, h - 0.11, z + az * 0.5], 0.025, 0.025, 5);
  B.cyl(IRON, hx, h - 0.22, hz, 0.03, 0.03, 0.12, 6); B.cyl(DARK, hx, h - 0.34, hz, 0.06, 0.3, 0.14, 8); B.cyl(DARK, hx, h - 0.68, hz, 0.15, 0.1, 0.06, 8);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785; B.link(DARK, [hx + Math.cos(a) * 0.14, h - 0.63, hz + Math.sin(a) * 0.14], [hx + Math.cos(a) * 0.2, h - 0.33, hz + Math.sin(a) * 0.2], 0.012, 0.012, 4); }
  W.L.cyl(0xffffff, hx, h - 0.62, hz, 0.17, 0.11, 0.28, 8);
  W.collide(x, 0, z, 0.3, h, 0.3);
  W.lamps.push([hx, h - 0.48, hz]); W.pool(hx, hz, 4.2, 0.085, 1);
}

export function bench(W, x, z, ry = 0, col = 0x9c6b3f) {
  const c = Math.cos(ry), s = Math.sin(ry), L = (u, d) => [x + c * u + s * d, z - s * u + c * d], b = (cl, u, y, d, w, h, dp, j) => { const p = L(u, d); W.B.box(cl, p[0], y, p[1], w, h, dp, ry, j); };
  for (let i = 0; i < 3; i++) b(col, 0, 0.45, -0.13 + i * 0.165, 1.6, 0.05, 0.145); for (let i = 0; i < 2; i++) b(col, 0, 0.62 + i * 0.2, -0.25, 1.6, 0.15, 0.045);
  for (const u of [-0.68, 0.68]) { b(0x36404d, u, 0, 0.17, 0.07, 0.45, 0.07); b(0x36404d, u, 0, -0.29, 0.07, 0.98, 0.05); b(0x36404d, u, 0.38, -0.06, 0.06, 0.07, 0.42); b(0x36404d, u, 0.66, -0.03, 0.06, 0.04, 0.5); b(0x36404d, u, 0.45, 0.225, 0.05, 0.23, 0.04); }
  W.collide(x, 0, z, 1.7, 0.9, 0.6, ry);
}
export function bin(W, x, z, col = 0x2f7d4f) { const B = W.B; B.cyl(col, x, 0.04, z, 0.27, 0.21, 0.66, 10); B.cyl(0x25573a, x, 0, z, 0.23, 0.23, 0.05, 10); B.cyl(0xf4efe2, x, 0.38, z, 0.262, 0.25, 0.07, 10); B.cyl(0x25573a, x, 0.7, z, 0.29, 0.3, 0.06, 10); B.cyl(0x25573a, x, 0.76, z, 0.12, 0.27, 0.1, 10); W.collide(x, 0, z, 0.5, 0.7, 0.5); }
export function mailbox(W, x, z, col = 0xd33b3b) { const B = W.B; B.box(0x6b4a2f, x, 0, z, 0.1, 1.0, 0.1); B.box(col, x, 1.0, z, 0.34, 0.2, 0.5); B.link(col, [x, 1.2, z - 0.238], [x, 1.2, z + 0.238], 0.168, 0.168, 10); B.box(0xf4efe2, x, 1.12, z - 0.255, 0.22, 0.04, 0.02); B.box(0xf2c200, x + 0.185, 1.12, z + 0.1, 0.02, 0.26, 0.05); W.collide(x, 0, z, 0.3, 1.2, 0.3); }
/** slatted wooden box, open on top; fill = colour of the fruit in it */
export function crate(W, x, z, col = 0xc08a4b, s = 0.7, y0 = 0, ry = 0, fill = null) {
  const B = W.B, h = s * 0.62, c = Math.cos(ry), n = Math.sin(ry), b = (cl, u, y, d, w, hh, dp) => B.box(cl, x + c * u + n * d, y0 + y, z - n * u + c * d, w, hh, dp, ry, 0.04);
  b(0x6b4a2f, 0, 0, 0, s - 0.08, h * 0.6, s - 0.08); for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { b(col, 0, i * h / 3 + 0.015, k * (s / 2 - 0.02), s, h / 3 - 0.03, 0.04); b(col, k * (s / 2 - 0.02), i * h / 3 + 0.015, 0, 0.04, h / 3 - 0.03, s - 0.08); }
  for (const a of [-1, 1]) for (const d of [-1, 1]) b(0x8a5f33, a * (s / 2 - 0.06), 0, d * (s / 2 - 0.06), 0.06, h + 0.02, 0.06);
  if (fill != null) for (let i = 0; i < 9; i++) { const u = ((i % 3) - 1) * s * 0.26, d = (Math.floor(i / 3) - 1) * s * 0.26; B.ball(fill, x + c * u + n * d, y0 + h * 0.72 + (i === 4 ? 0.07 : 0), z - n * u + c * d, s * 0.155, s * 0.15, s * 0.155, 0, 0.12); }
  W.collide(x, y0, z, s, h + 0.1, s, ry);
}

/** Jalur Gemilang style flag on a pole (simplified: 7 bands, blue canton, gold block), hanging in soft folds */
export function flagPole(W, x, z, ry = 0) {
  const B = W.B; B.cyl(0xb9b2a2, x, 0, z, 0.55, 0.62, 0.16, 10); B.cyl(0xd6cfbd, x, 0.16, z, 0.32, 0.38, 0.16, 10); B.cyl(0xe4e4e0, x, 0.3, z, 0.045, 0.08, 6.75, 8); B.ball(0xe8c34a, x, 7.12, z, 0.11, 0.11, 0.11, 1); B.box(0xc9c9c4, x + 0.1, 1.1, z, 0.12, 0.05, 0.03); B.cyl(0xf4f4f0, x + 0.13, 0.95, z, 0.012, 0.012, 5.95, 4);
  const c = Math.cos(ry), s = Math.sin(ry), sh = 0.92 / 7, N = 8, L = 1.7, wave = (u) => Math.sin(u * 4.2) * 0.075 * Math.min(1, u * 1.6), pos = [], col = [], K = (h) => new THREE.Color(h).toArray();
  const pt = (u, y, o) => { const d = wave(u) + o; return [x + c * (u + 0.13) + s * d, y - u * 0.05, z - s * (u + 0.13) + c * d]; };
  const quad = (u0, u1, y0, y1, o, k) => { const a = pt(u0, y0, o), b = pt(u1, y0, o), d = pt(u1, y1, o), e = pt(u0, y1, o); pos.push(...(o > 0 ? [...a, ...b, ...d, ...a, ...d, ...e] : [...a, ...d, ...b, ...a, ...e, ...d])); col.push(k, k); };
  for (const o of [0.012, -0.012]) for (let i = 0; i < N; i++) { const u0 = L * i / N, u1 = L * (i + 1) / N, blue = i < N / 2, k = 1 - 0.13 * Math.cos((u0 + u1) * 2.1) * Math.sign(o); for (let j = 0; j < 7; j++) { const y1 = 6.86 - j * sh, C = blue && j < 4 ? ((i === 1 || i === 2) && (j === 1 || j === 2) ? 0xf4c430 : 0x1f3a8f) : j % 2 ? 0xfafafa : 0xcc1f2d; quad(u0, u1, y1 - sh, y1, o, K(C).map((v) => v * k)); } }
  B.raw(pos, col, x, z); W.collide(x, 0, z, 0.6, 7, 0.6);
}
