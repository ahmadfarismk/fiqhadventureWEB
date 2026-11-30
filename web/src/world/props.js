// Small reusable props: fences, street lamps, benches, bins, mailboxes, crates, flag.
import { aabb } from './util.js';

/** which wall the door is on + outward normal, from PLACES entry */
export function doorSide(p) {
  const dx = p.door[0] - p.c[0], dz = p.door[1] - p.c[1];
  const ex = Math.abs(dx) - p.size[0] / 2, ez = Math.abs(dz) - p.size[1] / 2;
  if (ez >= ex) return dz > 0 ? { side: 's', n: [0, 1], u: p.door[0] } : { side: 'n', n: [0, -1], u: p.door[0] };
  return dx > 0 ? { side: 'e', n: [1, 0], u: p.door[1] } : { side: 'w', n: [-1, 0], u: p.door[1] };
}

/** straight axis-aligned fence run with posts, rails and optional pickets. */
export function fenceRun(W, x0, z0, x1, z1, { h = 0.95, col = 0xf3ecd8, post = 0xd9cfb4, pickets = false, collide = true } = {}) {
  const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.1) return;
  const horiz = Math.abs(z1 - z0) < 0.01, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const nPost = Math.max(1, Math.round(len / 2.2));
  for (let i = 0; i <= nPost; i++) { const t = i / nPost, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; W.B.box(post, x, 0, z, 0.14, h + 0.12, 0.14); }
  const rail = (y) => W.B.box(col, cx, y, cz, horiz ? len : 0.07, 0.09, horiz ? 0.07 : len);
  rail(h * 0.35); rail(h * 0.78);
  if (pickets) {
    const n = Math.floor(len / 0.42);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; W.B.box(col, x, 0, z, horiz ? 0.1 : 0.05, h, horiz ? 0.05 : 0.1, 0, 0.02); }
  }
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
  W.B.cyl(0x3b4552, x, 0, z, 0.07, 0.1, h, 6); W.B.cyl(0x2c3440, x, 0, z, 0.17, 0.2, 0.35, 6);
  const hx = x + ax * 0.8, hz = z + az * 0.8;
  W.B.box(0x3b4552, x + ax * 0.4, h - 0.1, z + az * 0.4, ax ? 0.9 : 0.07, 0.07, az ? 0.9 : 0.07);
  W.B.box(0x2c3440, hx, h - 0.02, hz, 0.5, 0.1, 0.5); W.B.box(0x2c3440, hx, h - 0.42, hz, 0.4, 0.06, 0.4);
  W.L.box(0xffffff, hx, h - 0.38, hz, 0.28, 0.34, 0.28);
  W.collide(x, 0, z, 0.3, h, 0.3);
  W.lamps.push([hx, h - 0.2, hz]); W.pool(hx, hz, 4.2, 0.085, 1);
}

export function bench(W, x, z, ry = 0, col = 0x9c6b3f) {
  const c = Math.cos(ry), s = Math.sin(ry), L = (u, d) => [x + c * u + s * d, z - s * u + c * d];
  W.B.box(col, x, 0.42, z, 1.6, 0.08, 0.5, ry); const b = L(0, -0.22); W.B.box(col, b[0], 0.62, b[1], 1.6, 0.4, 0.07, ry);
  for (const u of [-0.7, 0.7]) { const p = L(u, 0); W.B.box(0x3b4552, p[0], 0, p[1], 0.08, 0.42, 0.46, ry); }
  W.collide(x, 0, z, 1.7, 0.9, 0.6, ry);
}
export function bin(W, x, z, col = 0x2f7d4f) { W.B.cyl(col, x, 0, z, 0.26, 0.22, 0.7, 8); W.B.cyl(0x25573a, x, 0.7, z, 0.28, 0.28, 0.07, 8); W.collide(x, 0, z, 0.5, 0.7, 0.5); }
export function mailbox(W, x, z, col = 0xd33b3b) { W.B.box(0x6b4a2f, x, 0, z, 0.1, 1.0, 0.1); W.B.box(col, x, 1.0, z, 0.36, 0.26, 0.5); W.collide(x, 0, z, 0.3, 1.2, 0.3); }
export function crate(W, x, z, col = 0xc08a4b, s = 0.7, y0 = 0, ry = 0) { W.B.box(col, x, y0, z, s, s * 0.8, s, ry); W.B.box(0x8a5f33, x, y0 + s * 0.8 - 0.02, z, s + 0.04, 0.05, s + 0.04, ry); W.collide(x, y0, z, s, s * 0.8, s, ry); }

/** Jalur Gemilang style flag on a pole (simplified: 14 stripes -> 7 boxes, blue canton, gold crescent block) */
export function flagPole(W, x, z, ry = 0) {
  W.B.cyl(0xd9d9d9, x, 0, z, 0.05, 0.08, 7, 6); W.B.ball(0xe8c34a, x, 7.05, z, 0.1, 0.1, 0.1, 0);
  const c = Math.cos(ry), s = Math.sin(ry), at = (u) => [x + c * u, z - s * u];
  const sh = 0.8 / 7;
  for (let i = 0; i < 7; i++) { const p = at(0.75); W.B.box(i % 2 ? 0xfafafa : 0xcc1f2d, p[0], 6.9 - (i + 1) * sh, p[1], 1.4, sh, 0.03, ry, 0); }
  const cn = at(0.4); W.B.box(0x1f3a8f, cn[0], 6.9 - 4 * sh, cn[1], 0.7, 4 * sh, 0.045, ry, 0);
  const sp = at(0.4); W.B.box(0xf4c430, sp[0], 6.62, sp[1], 0.22, 0.22, 0.06, ry, 0);
  W.collide(x, 0, z, 0.3, 7, 0.3);
}
