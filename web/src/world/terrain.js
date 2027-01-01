// Ground, roads (asphalt + dashes + kerbs + zebra), door paths, the tasik (lake + jetty), the padang (football
// pitch), distant hills. Everything flat at y=0 (groundAt = 0).
import * as THREE from 'three';
import { Batch, prep, rng } from './util.js';
import { lit } from './mats.js';
import { lakeSurface } from './water.js';
import { doorSide, fenceRect, lamp, bench, bin } from './props.js';

export function roadRects(ROADS) {
  return ROADS.map(([x1, z1, x2, z2, w], i) => {
    const horiz = z1 === z2;
    return { i, w, horiz, x0: Math.min(x1, x2) - (horiz ? 0 : w / 2), x1: Math.max(x1, x2) + (horiz ? 0 : w / 2), z0: Math.min(z1, z2) - (horiz ? w / 2 : 0), z1: Math.max(z1, z2) + (horiz ? w / 2 : 0), cx: (x1 + x2) / 2, cz: (z1 + z2) / 2 };
  });
}
/** paddy fields [x0, z0, x1, z1] and the paved rounds under the fountain and the clock tower [x, z, r]: no grass blades or trees there */
export const SAWAH = [[72, -106, 114, -72], [-80, -114, -40, -82], [68, 48, 106, 82], [-130, -52, -92, -16]], PELATARAN = [[-22, -32, 7], [24, -18, 6]];
export const berturap = (x, z) => SAWAH.some(([a, b, c, d]) => x > a - 0.4 && x < c + 0.4 && z > b - 0.4 && z < d + 0.4) || PELATARAN.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r);
const inRect = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;

export function buildTerrain(W, scene) {
  const { PLACES, ROADS } = W.anchors, grp = new THREE.Group(); scene.add(grp);
  const rects = roadRects(ROADS); W.roadRects = rects;
  for (const r of rects) W.keep.push({ x0: r.x0 - 0.6, x1: r.x1 + 0.6, z0: r.z0 - 0.6, z1: r.z1 + 0.6, road: true });

  const outer = new THREE.Mesh(new THREE.RingGeometry(150, 900, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6fae4c }));
  outer.position.y = -0.06; grp.add(outer);

  // ---------------- distant hills (no shadows, fogged)
  const F = new Batch(), R = rng(99);
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + R() * 0.08, rad = 250 + R() * 60, s = 34 + R() * 34, h = 16 + R() * 30;
    F.ball(i % 5 === 0 ? 0x6fae7c : 0x5f9f45, Math.cos(a) * rad, h * 0.1, Math.sin(a) * rad, s, h, s, 2, 0.07);
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + R() * 0.3, rad = 365 + R() * 50, s = 70 + R() * 50, h = 50 + R() * 50;
    F.ball(0x7f9fc4, Math.cos(a) * rad, 0, Math.sin(a) * rad, s, h, s, 1, 0.05);
  }
  const far = F.build(lit(), { cast: false, receive: false }); grp.add(far);

  // ---------------- roads: every piece of ground belongs to one surface only, so nothing lies in the plane of something else
  const ASPH = 0x676d79, LINE = 0xf4ecc8, KERB = 0xd4d0c2, B = W.B, Y = 0.036, F0 = 1.6; // F0 = radius of the rounded corners
  const plaza = { x0: -18, x1: 18, z0: -63.3, z1: -54.6 };
  const drawn = rects.map((r) => { const d = { ...r }; if (!r.horiz) for (const o of [...rects.filter((q) => q.horiz), plaza]) if (o.x0 < r.x0 && o.x1 > r.x1) { if (o.z0 <= d.z0 && o.z1 > d.z0) { d.z0 = o.z1; d.joinA = o.horiz; } if (o.z1 >= d.z1 && o.z0 < d.z1) { d.z1 = o.z0; d.joinB = o.horiz; } } return d; });
  // paths from every door to the nearest road
  const paths = [], add = (x0, z0, x1, z1) => { const w = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? [0, 1.05] : [1.05, 0]; paths.push({ x0: Math.min(x0, x1) - w[0], x1: Math.max(x0, x1) + w[0], z0: Math.min(z0, z1) - w[1], z1: Math.max(z0, z1) + w[1], horiz: !!w[1] }); };
  for (const [k, p] of Object.entries(PLACES)) {
    if (k === 'masjid') continue; // masjid has its own plaza
    const d = doorSide(p); let len = 3; for (let t = 0; t < 45; t += 0.5) if (rects.some((r) => inRect(r, p.door[0] + d.n[0] * t, p.door[1] + d.n[1] * t))) { len = t; break; }
    if (len > 0.5) add(p.door[0] - d.n[0] * 0.2, p.door[1] - d.n[1] * 0.2, p.door[0] + d.n[0] * (len + 0.1), p.door[1] + d.n[1] * (len + 0.1));
  }
  W.RUMAH.forEach((r) => add(r.door[0], r.door[1] - 0.2, r.door[0], 102.8));
  add(26, -48.2, 1.2, -48.2); add(64, -29.2, 52.2, -29.2); add(18, 14.5, 18, 20.4); // wuduk <-> masjid road, perpustakaan <-> school road, balai <-> main road
  const yard = { x0: 2.95, x1: 19.05, z0: -47.25, z1: -32.35 };
  const over = (a, b, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.z0 < b.z1 + m && a.z1 > b.z0 - m;
  const minus = (list, q) => list.flatMap((r) => { if (!over(r, q)) return [r]; const a = Math.max(r.x0, q.x0), b = Math.min(r.x1, q.x1); return [{ ...r, x1: a }, { ...r, x0: b }, { ...r, x0: a, x1: b, z1: q.z0 }, { ...r, x0: a, x1: b, z0: q.z1 }].filter((e) => e.x1 - e.x0 > 0.02 && e.z1 - e.z0 > 0.02); });
  const slab = (col, r, h, j) => B.box(col, (r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2, r.x1 - r.x0, h, r.z1 - r.z0, 0, j);
  const zebras = [[-34, 24, true, 7], [34, 24, true, 7], [0, -20, false, 6], [50, -10, false, 5], [-52, 60, false, 5]], nearZebra = (x, z, m) => zebras.some(([a, b, h]) => Math.abs(x - a) < (h ? 3.1 : 3.6) + m && Math.abs(z - b) < (h ? 4 : 3.1) + m);
  const R2 = rng(41), out = []; // out = the strips beside the roads that kerbs and drains run through
  drawn.forEach((r) => {
    slab(ASPH, r, Y, 0); const h = r.horiz, lo = h ? r.x0 : r.z0, hi = h ? r.x1 : r.z1, mid = h ? r.cz : r.cx, bx = (c, u, v, y, l, hh, w, j = 0) => B.box(c, h ? u : mid + v, y, h ? mid + v : u, h ? l : w, hh, h ? w : l, 0, j);
    for (let u = lo + 2; u < hi - 1; u += 4) { const x = h ? u : r.cx, z = h ? r.cz : u; if (!drawn.some((o) => o !== r && inRect(o, x, z, 1.2)) && !nearZebra(x, z, 0.4)) bx(LINE, u, 0, Y, 1.8, 0.01, 0.15); }
    for (let u = lo + 5 + R2() * 9; u < hi - 4; u += 9 + R2() * 16) { const v = (R2() - 0.5) * (r.w - 2.6), x = h ? u : r.cx, z = h ? r.cz : u; if (Math.abs(v) < 0.75 || nearZebra(x, z, 1)) continue; if (R2() < 0.25) { B.cyl(0x545a66, h ? u : mid + v, Y, h ? mid + v : u, 0.42, 0.42, 0.008, 12); B.cyl(0x7b828f, h ? u : mid + v, Y + 0.008, h ? mid + v : u, 0.34, 0.34, 0.006, 12); } else bx(R2() < 0.5 ? 0x5c626e : 0x737986, u, v, Y, 1.0 + R2() * 1.8, 0.007, 0.7 + R2() * 0.6); } // mended patches, covers
    for (const s of [-1, 1]) {
      const cuts = []; for (const o of drawn) if (o !== r && o.horiz !== h) { const l = mid + s * (r.w / 2 + 0.3), hit = h ? l > o.z0 && l < o.z1 : l > o.x0 && l < o.x1; if (hit) cuts.push(h ? [o.x0 - F0, o.x1 + F0] : [o.z0 - F0, o.z1 + F0]); }
      if (!h) { if (r.joinA) cuts.push([lo - 9, lo + F0]); if (r.joinB) cuts.push([hi - F0, hi + 9]); }
      const line = { v: s * (r.w / 2 + 0.12), all: cuts, walk: [...cuts] }; for (const p of [...paths, yard]) if (p.horiz !== h || p === yard) { const q = h ? [p.z0, p.z1] : [p.x0, p.x1], l = mid + line.v; if (l > q[0] - 0.8 && l < q[1] + 0.8) line.walk.push(h ? [p.x0, p.x1] : [p.z0, p.z1]); }
      const runs = (list) => { const o = []; let c = lo; for (const [a, b] of [...list].sort((p, q) => p[0] - q[0])) { if (Math.min(a, hi) - c > 0.3) o.push([c, Math.min(a, hi)]); c = Math.max(c, b); } if (hi - c > 0.3) o.push([c, hi]); return o; };
      for (const [a, b] of runs(line.walk)) bx(KERB, (a + b) / 2, line.v, 0, b - a, 0.14, 0.24, 0.02);
      let end = -1e9; for (const [a0, b] of line.walk.filter((q) => !cuts.includes(q)).sort((p, q) => p[0] - q[0])) { const a = Math.max(a0, end); end = Math.max(end, b); if (b - a > 0.05) bx(0xc3beae, (a + b) / 2, line.v, 0, b - a, 0.05, 0.24, 0.02); } // dropped kerb where a path meets the road
      for (const [a, b] of runs(cuts)) for (let c = a; c < b - 0.5; c += 24) bx(0xdcdccf, (c + Math.min(b, c + 24)) / 2, s * (r.w / 2 - 0.22), Y, Math.min(b, c + 24) - c, 0.007, 0.1); // edge line
      out.push({ r, s, h, mid, runs: runs(line.walk), cuts, line });
    }
    if (h) for (const e of [-1, 1]) B.box(KERB, e < 0 ? lo - 0.12 : hi + 0.12, 0, r.cz, 0.24, 0.14, r.w + 0.48, 0, 0.02);
  });
  // rounded corners with a curved kerb where two roads meet
  for (const v of drawn) if (!v.horiz) for (const o of drawn) if (o.horiz) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx < 0 ? v.x0 : v.x1, z = sz < 0 ? o.z0 : o.z1; if (sz < 0 ? Math.abs(v.z1 - o.z0) > 0.1 : Math.abs(v.z0 - o.z1) > 0.1) continue;
    const c = [x + sx * F0, z + sz * F0], N = 6, pt = (i, r) => { const a = (i / N) * Math.PI / 2; return [c[0] - sx * Math.cos(a) * r, c[1] - sz * Math.sin(a) * r]; }, pos = [], col = [], K = new THREE.Color(ASPH).toArray();
    for (let i = 0; i < N; i++) { const a = pt(i, F0), b = pt(i + 1, F0); pos.push(...(sx * sz > 0 ? [x, Y, z, a[0], Y, a[1], b[0], Y, b[1]] : [x, Y, z, b[0], Y, b[1], a[0], Y, a[1]])); col.push(K); const p = pt(i, F0 - 0.12), q = pt(i + 1, F0 - 0.12), l = Math.hypot(q[0] - p[0], q[1] - p[1]); B.box(KERB, (p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, 0.24, i % 2 ? 0.137 : 0.133, l + 0.05, Math.atan2(q[0] - p[0], q[1] - p[1]), 0.02); }
    B.raw(pos, col, x, z);
  }
  // drains (longkang) beside the two long roads, bridged by slabs at every path
  for (const [i, s] of [[0, 1], [2, -1]]) { const o = out.find((q) => q.r.i === i && q.s === s), c = o.mid + s * (o.r.w / 2 + 0.56); for (const [a, b] of o.runs) if (b - a > 1) { const m = (a + b) / 2; B.box(0x4b5a58, m, 0, c, b - a, 0.014, 0.3, 0, 0); for (const q of [-1, 1]) B.box(0xbdb8a8, m, 0, c + q * 0.19, b - a, 0.065, 0.09, 0, 0.02); for (let u = a + 6; u < b - 2; u += 12) B.box(0xa9a496, u, 0.02, c, 0.9, 0.075, 0.5, 0, 0.03); W.keep.push({ x0: a, x1: b, z0: c - 0.2, z1: c + 0.2, path: true }); } }
  for (const [cx, cz, h, w] of zebras) { for (let k = -3; k <= 3; k++) B.box(0xf8f4e6, h ? cx + k * 0.9 : cx, Y, h ? cz : cz + k * 0.9, h ? 0.5 : w - 1.3, 0.012, h ? w - 1.3 : 0.5, 0, 0); for (const s of [-1, 1]) for (let k = -3; k < 3; k++) { const u = (k + 0.5) * 0.95, v = s * (w / 2 + 0.12); if (!paths.some((p) => inRect(p, h ? cx + u : cx + v, h ? cz + v : cz + u, 0.6))) B.box(k % 2 ? 0x33383f : 0xf4f1e6, h ? cx + u : cx + v, 0, h ? cz + v : cz + u, h ? 0.95 : 0.27, 0.152, h ? 0.27 : 0.95, 0, 0); } }

  // ---------------- paths: sandy ground with uneven stepping slabs
  const SAND = 0xd9c394, SA = [0xc6c0b1, 0xb6b0a2, 0xcfc8b6], done = [...drawn.map((r) => ({ x0: r.x0 - 0.24, x1: r.x1 + 0.24, z0: r.z0 - 0.24, z1: r.z1 + 0.24 })), yard, plaza], stones = [];
  for (const p of paths) {
    W.keep.push({ path: true, x0: p.x0 - 0.4, x1: p.x1 + 0.4, z0: p.z0 - 0.4, z1: p.z1 + 0.4 }); let bits = [p]; for (const q of done) bits = minus(bits, q); for (const b of bits) slab(SAND, b, 0.022, 0); done.push(p);
    const L = p.horiz ? p.x1 - p.x0 : p.z1 - p.z0, n = Math.max(1, Math.round(L / 0.95)), m = p.horiz ? (p.z0 + p.z1) / 2 : (p.x0 + p.x1) / 2;
    for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
      const u = (p.horiz ? p.x0 : p.z0) + L * (k + 0.5) / n, w = s * (k % 2 ? 1 : -1) > 0 ? 0.98 : 0.72, v = m + (s < 0 ? -0.92 + w / 2 : 0.92 - w / 2), x = p.horiz ? u : v, z = p.horiz ? v : u, l = L / n - 0.12, wx = p.horiz ? l : w - 0.08, wz = p.horiz ? w - 0.08 : l, q = { x0: x - wx / 2, x1: x + wx / 2, z0: z - wz / 2, z1: z + wz / 2 };
      if (stones.some((o) => over(o, q, 0.03)) || !bits.some((b) => inRect(b, x, z, -0.2)) || done.some((d) => d !== p && over(q, d))) continue; stones.push(q); B.box(SA[Math.floor(W.rand() * 3)], x, 0, z, wx, 0.046, wz, (W.rand() - 0.5) * 0.07, 0.04);
    }
  }

  // ---------------- halaman masjid: tiled courtyard for the sweeping job (dry leaves would drown in the grass)
  { const x0 = 3.2, x1 = 18.8, z0 = -47, z1 = -32.6, n = 8, m = 8, w = (x1 - x0) / n, d = (z1 - z0) / m; let ring = [yard]; for (const r of drawn) ring = minus(ring, { ...r, x0: r.x0 - 0.24, x1: r.x1 + 0.24 });
    for (const r of ring) slab(0xb7a98c, r, 0.03, 0);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const e = i % (n - 1) === 0 || j % (m - 1) === 0, x = x0 + (i + 0.5) * w + (i ? 0 : 0.05), z = z0 + (j + 0.5) * d; B.box(e ? 0xcfb98f : (i + j) % 2 ? 0xe9dfc8 : 0xddd0b4, x, 0, z, w - 0.09 - (i ? 0 : 0.1), 0.045, d - 0.09, 0, 0.02); }
    W.keep.push({ path: true, x0: x0 - 0.4, x1: x1 + 0.6, z0: z0 - 0.6, z1: z1 + 0.6 }); }

  // ---------------- paddy fields fill the empty meadows; paving under the two landmarks. One mesh for all of it.
  { const H = new Batch({ chunk: false }), R3 = rng(17), BUND = 0x8a9a4c, blade = [0x9fce3f, 0x86bd38, 0xc6d654].map((c) => new THREE.Color(c).toArray());
    SAWAH.forEach(([x0, z0, x1, z1], f) => {
      const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      H.box(0x6f9c86, cx, 0, cz, w, 0.035, d, 0, 0.03);
      for (const z of [z0, cz, z1]) H.box(BUND, cx, 0, z, w + 0.7, 0.14, 0.7, 0, 0.06); for (const x of [x0, x0 + w / 2, x1]) H.box(BUND, x, 0, cz, 0.7, 0.13, d, 0, 0.06);
      for (let z = z0 + 1.2; z < z1 - 0.8; z += 1.5) if (Math.abs(z - cz) > 0.7) for (let x = x0 + 1; x < x1 - 0.8; x += 1.2) if (Math.abs(x - cx) > 0.7) { const u = x + (R3() - 0.5) * 0.3, h = 0.3 + R3() * 0.2, c = blade[(f + (R3() * 1.3 | 0)) % 3], pos = []; for (let k = 0; k < 3; k++) { const a = k * 2.1 + R3(), ca = Math.cos(a), sa = Math.sin(a); pos.push(u - sa * 0.07, 0.03, z + ca * 0.07, u + sa * 0.07, 0.03, z - ca * 0.07, u + ca * 0.22, h, z + sa * 0.22); } H.raw(pos, [c, c, c], u, z); }
      if (f % 2 === 0) { const x = x0 - 2.6, z = cz; for (const a of [-1.2, 1.2]) for (const b of [-1, 1]) H.box(0x7a5232, x + a, 0, z + b, 0.14, 2.2, 0.14); H.box(0xa87440, x, 0.55, z, 2.8, 0.12, 2.4); H.hip(0xb5623f, x, 2.2, z, 3.4, 1.1, 3); W.collide(x, 0, z, 2.8, 0.7, 2.4); }
    });
    for (const [x, z, r] of PELATARAN) { H.cyl(0xcfb98f, x, 0, z, r, r, 0.03, 32); H.cyl(0xe9dfc8, x, 0, z, r - 0.5, r - 0.5, 0.042, 32); H.cyl(0xddd0b4, x, 0, z, r * 0.55, r * 0.55, 0.05, 32); for (const [a, ry] of [[0, -Math.PI / 2], [Math.PI / 2, Math.PI], [Math.PI, Math.PI / 2], [-Math.PI / 2, 0]]) bench(W, x + Math.cos(a) * (r - 1.1), z + Math.sin(a) * (r - 1.1), ry); }
    grp.add(H.build(lit({ side: THREE.DoubleSide }), { cast: false, receive: true })); }

  // ---------------- tasik
  buildTasik(W, grp, PLACES.tasik);
  // ---------------- padang
  buildPadang(W, grp, PLACES.padang);

  return { grp, groundAt: () => 0 };
}

function buildTasik(W, grp, p) {
  const [cx, cz] = p.c, a = 16, b = 11, B = W.B;
  W.keep.push({ x0: cx - a - 3, x1: cx + a + 4, z0: cz - b - 3, z1: cz + b + 3, lake: true });
  const disc = prep(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2));
  B.geo(disc, 0xe3d29a, cx, 0.02, cz, a + 1.5, 1, b + 1.5, 0, 0, 0, 0.0);
  B.geo(disc, 0x2f7f93, cx, 0.035, cz, a, 1, b, 0, 0, 0, 0.0);
  const water = lakeSurface(a, b); water.position.set(cx, 0.09, cz); grp.add(water); W.water = water.material.uniforms;
  // lily pads + lotus
  const R = rng(5), pad = prep(new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2));
  for (let i = 0; i < 16; i++) {
    const th = R() * 6.28, r = Math.sqrt(R()) * 0.8, x = cx + Math.cos(th) * a * r, z = cz + Math.sin(th) * b * r;
    B.geo(pad, 0x3f9e55, x, 0.115, z, 0.45 + R() * 0.3, 1, 0.45 + R() * 0.3, R() * 6);
    if (i % 4 === 0) { B.cyl(0xf6a8c8, x, 0.12, z, 0.2, 0.05, 0.2, 6); B.ball(0xffe27a, x, 0.3, z, 0.07, 0.07, 0.07, 0); }
  }
  // rocks + reeds around the shore
  const rock = (x, z, s) => B.ball(0x9aa0a8, x, s * 0.35, z, s, s * 0.7, s * 0.9, 0, 0.1);
  for (let i = 0; i < 40; i++) {
    const th = (i / 40) * Math.PI * 2 + R() * 0.1, ex = cx + Math.cos(th) * (a + 1.1 + R() * 0.8), ez = cz + Math.sin(th) * (b + 1.1 + R() * 0.8);
    if (Math.abs(ez - cz) < 4.8 && ex > cx) continue;
    if (i % 3 === 0) rock(ex, ez, 0.35 + R() * 0.4);
    else for (let k = 0; k < 4; k++) { const rx = ex + (R() - 0.5) * 1.2, rz = ez + (R() - 0.5) * 1.2, h = 1.2 + R() * 1.0; B.box(0x5d9a3a, rx, 0, rz, 0.06, h, 0.06, 0, 0.1); if (k === 0) B.cyl(0x6b4226, rx, h - 0.05, rz, 0.06, 0.06, 0.35, 5); }
  }
  // collider ring around the water (blocks wading) with a gap at the jetty
  for (let i = 0; i < 40; i++) {
    const th = (i / 40) * Math.PI * 2, x = cx + Math.cos(th) * (a + 0.9), z = cz + Math.sin(th) * (b + 0.9);
    if (x > cx && Math.abs(z - cz) < 2.0) continue;
    W.collide(x, 0, z, 3.0, 1.0, 3.0);
  }
  // jetty (east shore, x from -95 to -105)
  const jx0 = cx + a - 1.2, jx1 = jx0 - 10.5, jz = cz, wood = 0x9a6a3f;
  for (let x = jx0; x > jx1; x -= 0.45) B.box(x % 0.9 < 0.45 ? wood : 0xa97849, x - 0.22, 0.1, jz, 0.4, 0.07, 2.4, 0, 0.04);
  B.box(0x6b4a2f, (jx0 + jx1) / 2, 0.05, jz - 1.1, jx0 - jx1, 0.08, 0.1); B.box(0x6b4a2f, (jx0 + jx1) / 2, 0.05, jz + 1.1, jx0 - jx1, 0.08, 0.1);
  for (let x = jx0 - 0.5; x > jx1; x -= 2.1) for (const s of [-1.15, 1.15]) B.cyl(0x6b4a2f, x, 0, jz + s, 0.09, 0.09, 1.1, 6);
  for (const s of [-1.15, 1.15]) { B.box(0x6b4a2f, (jx0 + jx1) / 2, 0.95, jz + s, jx0 - jx1, 0.07, 0.07); W.collide((jx0 + jx1) / 2, 0, jz + s, jx0 - jx1, 1.1, 0.25); }
  W.collide(jx1, 0, jz, 0.25, 1.1, 2.4);
  // moored rowboat beside the jetty: hollow hull, seats, oars, rope
  const bx = jx1 + 3.5, bz = jz + 2.2, hull = (k) => { const o = new THREE.Shape(); o.moveTo(-1.5 * k, -0.4 * k); o.lineTo(0.5 * k, -0.56 * k); o.quadraticCurveTo(1.35 * k, -0.46 * k, 1.75 * k, 0); o.quadraticCurveTo(1.35 * k, 0.46 * k, 0.5 * k, 0.56 * k); o.lineTo(-1.5 * k, 0.4 * k); o.closePath(); return o; }, side = hull(1), up = (g) => prep(g.rotateX(-Math.PI / 2)); side.holes.push(hull(0.87));
  B.geo(up(new THREE.ExtrudeGeometry(side, { depth: 0.42, bevelEnabled: false, curveSegments: 5 })), 0xc44d3a, bx, 0.06, bz, 1, 1, 1, 0.1); const rim = hull(1.04); rim.holes.push(hull(0.85)); B.geo(up(new THREE.ExtrudeGeometry(rim, { depth: 0.05, bevelEnabled: false, curveSegments: 5 })), 0xf1e3c2, bx, 0.47, bz, 1, 1, 1, 0.1); B.geo(up(new THREE.ExtrudeGeometry(hull(0.88), { depth: 0.08, bevelEnabled: false, curveSegments: 5 })), 0xa8744a, bx, 0.1, bz, 1, 1, 1, 0.1);
  for (const u of [-0.8, 0.35]) B.box(0x8a5f33, bx + u, 0.36, bz - u * 0.1, 0.24, 0.05, 0.92, 0.1); for (const v of [-0.2, 0.2]) B.link(0xc99a5e, [bx - 1.2, 0.44, bz + v + 0.1], [bx + 0.9, 0.44, bz + v - 0.1], 0.025, 0.025, 5); B.link(0xe8dcc0, [bx - 1.4, 0.5, bz + 0.1], [bx - 1.4, 0.9, jz + 1.15], 0.014, 0.014, 4);
  bench(W, jx0 + 2.5, jz - 3.2, Math.PI / 2); bench(W, jx0 + 2.5, jz + 3.2, Math.PI / 2); bin(W, jx0 + 3, jz + 1.7);
  lamp(W, jx0 + 1.5, jz - 1.8, 0, 1); lamp(W, jx0 + 1.5, jz + 1.8, 0, -1);
}

function buildPadang(W, grp, p) {
  const [cx, cz] = p.c, [w, d] = p.size, B = W.B, hw = w / 2, hd = d / 2;
  W.keep.push({ x0: cx - hw - 3, x1: cx + hw + 3, z0: cz - hd - 3, z1: cz + hd + 3 });
  B.box(0x74c24d, cx, 0, cz, w - 1, 0.03, d - 1, 0, 0);
  for (let i = 0; i < 8; i++) if (i % 2 === 0) B.box(0x66b343, cx - hw + 0.5 + (i + 0.5) * (w - 1) / 8, 0.03, cz, (w - 1) / 8, 0.006, d - 1, 0, 0);
  const line = (x, z, lw, ld) => B.box(0xffffff, x, 0.036, z, lw, 0.008, ld, 0, 0), t = 0.14, px = hw - 2, pz = hd - 2;
  line(cx, cz - pz, 2 * px, t); line(cx, cz + pz, 2 * px, t); line(cx - px, cz, t, 2 * pz); line(cx + px, cz, t, 2 * pz); line(cx, cz, t, 2 * pz);
  for (const s of [-1, 1]) { line(cx + s * (px - 4.5), cz - 4.2, 9, t); line(cx + s * (px - 4.5), cz + 4.2, 9, t); line(cx + s * (px - 9), cz, t, 8.4); line(cx + s * (px - 1.6), cz - 2.2, 3.2, t); line(cx + s * (px - 1.6), cz + 2.2, 3.2, t); line(cx + s * (px - 3.2), cz, t, 4.4); }
  B.geo(prep(new THREE.RingGeometry(2.7, 2.84, 40).rotateX(-Math.PI / 2)), 0xffffff, cx, 0.048, cz, 1, 1, 1, 0, 0, 0, 0);
  B.geo(prep(new THREE.CircleGeometry(0.2, 10).rotateX(-Math.PI / 2)), 0xffffff, cx, 0.048, cz, 1, 1, 1, 0, 0, 0, 0);
  // goals at both ends, 4.4 m wide x 2.1 high
  for (const s of [-1, 1]) {
    const gx = cx + s * px, gd = 1.3, gz0 = cz - 2.2, gz1 = cz + 2.2, white = 0xf7f7f7;
    for (const z of [gz0, gz1]) { B.cyl(white, gx, 0, z, 0.06, 0.06, 2.07, 6); B.cyl(white, gx + s * gd, 0, z, 0.05, 0.05, 1.5, 6); W.collide(gx, 0, z, 0.2, 2.1, 0.2); }
    B.box(white, gx, 2.05, cz, 0.1, 0.1, 4.5); B.box(white, gx + s * gd, 1.5, cz, 0.08, 0.08, 4.4);
    for (const z of [gz0, gz1]) B.link(white, [gx, 2.1, z], [gx + s * gd, 1.54, z], 0.04, 0.04, 6);
    W.WT.box(0xffffff, gx + s * gd, 0, cz, 0.03, 1.5, 4.4); W.WT.slab(0xffffff, [gx, 2.08, cz], [gx + s * gd, 1.53, cz], 4.4, 0.02);
    W.WT.box(0xffffff, gx + s * gd / 2, 0, gz0, gd, 1.6, 0.03); W.WT.box(0xffffff, gx + s * gd / 2, 0, gz1, gd, 1.6, 0.03);
    for (let k = 1; k < 8; k++) { const z = gz0 + k * 0.55; B.box(0xeef2f4, gx + s * gd, 0, z, 0.018, 1.5, 0.018); B.link(0xeef2f4, [gx, 2.08, z], [gx + s * gd, 1.54, z], 0.009, 0.009, 4); } for (const y of [0.4, 0.8, 1.2]) B.box(0xeef2f4, gx + s * gd, y, cz, 0.018, 0.018, 4.4);
    W.collide(gx + s * gd, 0, cz, 0.2, 1.8, 4.4);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = cx + sx * px, z = cz + sz * pz; B.cyl(0xffffff, x, 0, z, 0.03, 0.03, 1.5, 5); B.box(0xf6c445, x + 0.2, 1.2, z, 0.4, 0.3, 0.02); }
  fenceRect(W, cx - hw, cz - hd, cx + hw, cz + hd, { side: 'n', u: cx, w: 3.4 }, { h: 0.8, col: 0xffffff, post: 0x2f7d4f });
  // floodlights at corners
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lamp(W, cx + sx * (hw + 0.6), cz + sz * (hd + 0.6), -sx * 0.7, -sz * 0.7, 6.5);
  bench(W, cx - 8, cz + hd + 1.4, 0); bench(W, cx + 8, cz + hd + 1.4, 0); bin(W, cx + 3, cz + hd + 1.2);
  // bleachers (small stand) north-west outside
  for (let i = 0; i < 3; i++) { const z = cz - hd - 2.55 - i * 0.6, h = 0.4 + i * 0.4; B.box(0x7a5a3a, cx - 12, 0, z, 7.8, h - 0.06, 0.52); B.rbox(i % 2 ? 0x4a8fc4 : 0xe0b060, cx - 12, h - 0.06, z, 8, 0.06, 0.56, 0.015); for (let k = 0; k < 7; k++) B.box(0x5e4228, cx - 15.6 + k * 1.2, 0, z + 0.27, 0.09, h - 0.06, 0.03); }
  for (const s of [-1, 1]) { const x = cx - 12 + s * 4.05; for (const [z, h] of [[cz - hd - 2.3, 1.15], [cz - hd - 4.05, 2.0]]) B.box(0x36404d, x, 0, z, 0.06, h, 0.06); B.link(0x36404d, [x, 1.13, cz - hd - 2.3], [x, 1.98, cz - hd - 4.05], 0.03, 0.03, 6); } B.link(0x36404d, [cx - 16.05, 1.95, cz - hd - 4.05], [cx - 7.95, 1.95, cz - hd - 4.05], 0.03, 0.03, 6);
  W.collide(cx - 12, 0, cz - hd - 3.15, 8, 1.2, 1.8); W.reserve(cx - 12, cz - hd - 3.15, 8.4, 2, 1);
}
