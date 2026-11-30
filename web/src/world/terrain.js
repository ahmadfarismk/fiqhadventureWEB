// Ground, roads (asphalt + dashes + kerbs + zebra), door paths, the tasik (lake + jetty), the padang (football
// pitch), distant hills. Everything flat at y=0 (groundAt = 0).
import * as THREE from 'three';
import { Batch, prep, rng, smooth, lerp, aabb } from './util.js';
import { doorSide, fenceRect, lamp, bench, bin } from './props.js';

export function roadRects(ROADS) {
  return ROADS.map(([x1, z1, x2, z2, w], i) => {
    const horiz = z1 === z2;
    return { i, w, horiz, x0: Math.min(x1, x2) - (horiz ? 0 : w / 2), x1: Math.max(x1, x2) + (horiz ? 0 : w / 2), z0: Math.min(z1, z2) - (horiz ? w / 2 : 0), z1: Math.max(z1, z2) + (horiz ? w / 2 : 0), cx: (x1 + x2) / 2, cz: (z1 + z2) / 2 };
  });
}
const inRect = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;

function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}

export function buildTerrain(W, scene) {
  const { PLACES, POINTS, ROADS } = W.anchors, grp = new THREE.Group(); scene.add(grp);
  const rects = roadRects(ROADS); W.roadRects = rects;
  for (const r of rects) W.keep.push({ x0: r.x0 - 0.6, x1: r.x1 + 0.6, z0: r.z0 - 0.6, z1: r.z1 + 0.6, road: true });

  // ---------------- ground (vertex-coloured, flat-shaded patches)
  const N = 80, gg = new THREE.PlaneGeometry(320, 320, N, N); gg.rotateX(-Math.PI / 2);
  const pos = gg.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  const A = new THREE.Color(0x78b955), Bc = new THREE.Color(0x8ecf62), D = new THREE.Color(0x66a84a);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), n = vnoise(x * 0.09, z * 0.09) * 0.7 + vnoise(x * 0.31, z * 0.31) * 0.3;
    c.copy(A).lerp(Bc, smooth(0.35, 0.75, n)).lerp(D, smooth(0.55, 0.15, n) * 0.6);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  gg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  ground.receiveShadow = true; grp.add(ground);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5f9c45, roughness: 1 }));
  outer.position.y = -0.04; outer.receiveShadow = true; grp.add(outer);

  // ---------------- distant hills (no shadows, fogged)
  const F = new Batch(), R = rng(99);
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + R() * 0.08, rad = 215 + R() * 60, s = 34 + R() * 34, h = 16 + R() * 30;
    F.ball(i % 5 === 0 ? 0x6fae7c : 0x5f9f45, Math.cos(a) * rad, h * 0.1, Math.sin(a) * rad, s, h, s, 1, 0.07);
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + R() * 0.3, rad = 330 + R() * 50, s = 70 + R() * 50, h = 50 + R() * 50;
    F.ball(0x7f9fc4, Math.cos(a) * rad, 0, Math.sin(a) * rad, s, h, s, 1, 0.05);
  }
  const far = F.build(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }), { cast: false, receive: false }); grp.add(far);

  // ---------------- roads
  const ASPH = 0x474d57, LINE = 0xf4ecc8, KERB = 0xd4d0c2;
  const B = W.B;
  rects.forEach((r, i) => {
    const y = 0.035 + i * 0.002;
    B.box(ASPH, (r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2, r.x1 - r.x0, y, r.z1 - r.z0, 0, 0.015);
    // dashes
    const L = r.horiz ? r.x1 - r.x0 : r.z1 - r.z0, n = Math.floor(L / 4);
    for (let k = 0; k < n; k++) {
      const t = -L / 2 + (k + 0.5) * 4, px = r.horiz ? r.cx + t : r.cx, pz = r.horiz ? r.cz : r.cz + t;
      if (rects.some((o) => o !== r && inRect(o, px, pz, 0.8))) continue;
      B.box(LINE, px, y, pz, r.horiz ? 1.8 : 0.16, 0.012, r.horiz ? 0.16 : 1.8, 0, 0);
    }
    // kerbs on both sides, cut where another road crosses
    for (const sgn of [-1, 1]) {
      const line = r.horiz ? r.cz + sgn * (r.w / 2 + 0.12) : r.cx + sgn * (r.w / 2 + 0.12);
      let lo = r.horiz ? r.x0 : r.z0, hi = r.horiz ? r.x1 : r.z1;
      const cuts = [];
      for (const o of rects) {
        if (o === r || o.horiz === r.horiz) continue;
        const crosses = r.horiz ? (line > o.z0 && line < o.z1) : (line > o.x0 && line < o.x1);
        if (crosses) cuts.push(r.horiz ? [o.x0, o.x1] : [o.z0, o.z1]);
      }
      cuts.sort((a, b) => a[0] - b[0]);
      let cur = lo; const seg = (a, b) => { if (b - a < 0.4) return; const m = (a + b) / 2; B.box(KERB, r.horiz ? m : line, 0, r.horiz ? line : m, r.horiz ? b - a : 0.24, 0.14, r.horiz ? 0.24 : b - a, 0, 0.02); };
      for (const [a, b] of cuts) { seg(cur, Math.max(cur, a)); cur = Math.max(cur, b); }
      seg(cur, hi);
    }
  });
  // zebra crossings: [centre x, z, road index]
  const zebra = (cx, cz, horizRoad, w) => {
    for (let k = -3; k <= 3; k++) {
      const off = k * 0.9;
      B.box(0xf8f4e6, horizRoad ? cx + off : cx, 0.045, horizRoad ? cz : cz + off, horizRoad ? 0.5 : w - 1, 0.012, horizRoad ? w - 1 : 0.5, 0, 0);
    }
  };
  zebra(-34, 24, true, 7); zebra(34, 24, true, 7); zebra(0, -20, false, 6); zebra(50, -10, false, 5); zebra(-52, 60, false, 5);

  // ---------------- paths from every door to the nearest road (stone slabs on sandy dirt)
  const SAND = 0xd9c394, STONE = 0xbfb9aa;
  const pathBox = (x0, z0, x1, z1) => {
    const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0), w = 2.1;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = Math.hypot(x1 - x0, z1 - z0);
    B.box(SAND, cx, 0, cz, horiz ? L : w, 0.028, horiz ? w : L, 0, 0.02);
    W.keep.push({ x0: Math.min(x0, x1) - (horiz ? 0 : w / 2) - 0.4, x1: Math.max(x0, x1) + (horiz ? 0 : w / 2) + 0.4, z0: Math.min(z0, z1) - (horiz ? w / 2 : 0) - 0.4, z1: Math.max(z0, z1) + (horiz ? w / 2 : 0) + 0.4 });
    const n = Math.max(1, Math.floor(L / 1.15));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t, j = (W.rand() - 0.5) * 0.3;
      B.box(STONE, px + (horiz ? 0 : j), 0.025, pz + (horiz ? j : 0), horiz ? 0.8 : 1.1, 0.03, horiz ? 1.1 : 0.8, 0, 0.04);
    }
  };
  const doors = [];
  for (const [k, p] of Object.entries(PLACES)) {
    if (k === 'masjid') continue; // masjid has its own plaza
    const d = doorSide(p); doors.push({ k, d, p });
    let len = 0, hit = false;
    for (let t = 0; t < 45; t += 0.5) { const x = p.door[0] + d.n[0] * t, z = p.door[1] + d.n[1] * t; if (rects.some((r) => inRect(r, x, z))) { len = t; hit = true; break; } }
    if (!hit) len = 3;
    if (len > 0.5) pathBox(p.door[0] - d.n[0] * 0.2, p.door[1] - d.n[1] * 0.2, p.door[0] + d.n[0] * (len + 0.1), p.door[1] + d.n[1] * (len + 0.1));
  }
  W.RUMAH.forEach((r) => pathBox(r.door[0], r.door[1] - 0.2, r.door[0], 102.8));
  // connectors: wuduk <-> masjid road, perpustakaan <-> school road, balai <-> masjid road
  pathBox(26, -48.2, 1.2, -48.2); pathBox(64, -29.2, 52.2, -29.2); pathBox(18, 14.5, 18, 20.4);

  // ---------------- tasik
  buildTasik(W, grp, PLACES.tasik);
  // ---------------- padang
  buildPadang(W, grp, PLACES.padang);

  // groundAt flat
  const water = W.water;
  return { grp, update(t) { water?.update(t); }, groundAt: () => 0 };
}

function buildTasik(W, grp, p) {
  const [cx, cz] = p.c, a = 16, b = 11, B = W.B;
  W.keep.push({ x0: cx - a - 3, x1: cx + a + 4, z0: cz - b - 3, z1: cz + b + 3, lake: true });
  const disc = prep(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2));
  B.geo(disc, 0xe3d29a, cx, 0.02, cz, a + 1.5, 1, b + 1.5, 0, 0, 0, 0.0);
  B.geo(disc, 0x2f7f93, cx, 0.035, cz, a, 1, b, 0, 0, 0, 0.0);
  // animated water surface: polar grid, flat shaded
  const RINGS = 6, SEG = 40, verts = [], idx = [];
  verts.push(0, 0, 0);
  for (let i = 1; i <= RINGS; i++) for (let s = 0; s < SEG; s++) { const th = (s / SEG) * Math.PI * 2, r = i / RINGS; verts.push(Math.cos(th) * a * r, 0, Math.sin(th) * b * r); }
  for (let s = 0; s < SEG; s++) idx.push(0, 1 + ((s + 1) % SEG), 1 + s);
  for (let i = 1; i < RINGS; i++) for (let s = 0; s < SEG; s++) {
    const A1 = 1 + (i - 1) * SEG + s, A2 = 1 + (i - 1) * SEG + ((s + 1) % SEG), B1 = 1 + i * SEG + s, B2 = 1 + i * SEG + ((s + 1) % SEG);
    idx.push(A1, A2, B1, A2, B2, B1);
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); wg.setIndex(idx);
  const wm = new THREE.MeshStandardMaterial({ color: 0x46b6e0, roughness: 0.15, metalness: 0.15, flatShading: true, transparent: true, opacity: 0.8 });
  const water = new THREE.Mesh(wg, wm); water.position.set(cx, 0.09, cz); water.receiveShadow = true; grp.add(water);
  const base = Float32Array.from(verts);
  W.water = {
    update(t) {
      const p = wg.attributes.position;
      for (let i = 1; i < p.count; i++) p.setY(i, Math.sin(t * 1.6 + base[i * 3] * 0.45 + base[i * 3 + 2] * 0.3) * 0.035 + Math.sin(t * 1.1 + base[i * 3 + 2] * 0.7) * 0.02);
      p.needsUpdate = true;
    },
    material: wm,
  };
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
    if (Math.abs(ez - cz) < 2.5 && ex > cx) continue;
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
  // moored rowboat beside the jetty
  const bx = jx1 + 3.5, bz = jz + 2.2;
  B.box(0xc44d3a, bx, 0.07, bz, 3.0, 0.4, 1.1, 0.1, 0.02); B.box(0xf1e3c2, bx, 0.43, bz, 2.8, 0.06, 0.9, 0.1, 0.02); B.box(0x8a5f33, bx + 0.2, 0.25, bz, 0.1, 0.25, 1.0, 0.1);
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
  B.geo(prep(new THREE.RingGeometry(2.7, 2.84, 40).rotateX(-Math.PI / 2)), 0xffffff, cx, 0.037, cz, 1, 1, 1, 0, 0, 0, 0);
  B.geo(prep(new THREE.CircleGeometry(0.2, 10).rotateX(-Math.PI / 2)), 0xffffff, cx, 0.037, cz, 1, 1, 1, 0, 0, 0, 0);
  // goals at both ends, 4.4 m wide x 2.1 high
  for (const s of [-1, 1]) {
    const gx = cx + s * px, gd = 1.3, gz0 = cz - 2.2, gz1 = cz + 2.2, white = 0xf7f7f7;
    for (const z of [gz0, gz1]) { B.cyl(white, gx, 0, z, 0.06, 0.06, 2.1, 6); B.cyl(white, gx + s * gd, 0, z, 0.05, 0.05, 1.5, 6); W.collide(gx, 0, z, 0.2, 2.1, 0.2); }
    B.box(white, gx, 2.05, cz, 0.1, 0.1, 4.5); B.box(white, gx + s * gd, 1.5, cz, 0.08, 0.08, 4.4);
    for (const z of [gz0, gz1]) B.box(white, gx + s * gd / 2, 1.78, z, gd, 0.07, 0.07);
    W.WT.box(0xffffff, gx + s * gd, 0, cz, 0.03, 1.5, 4.4); W.WT.box(0xffffff, gx + s * gd / 2, 1.8, cz, gd, 0.03, 4.4);
    W.WT.box(0xffffff, gx + s * gd / 2, 0, gz0, gd, 1.6, 0.03); W.WT.box(0xffffff, gx + s * gd / 2, 0, gz1, gd, 1.6, 0.03);
    W.collide(gx + s * gd, 0, cz, 0.2, 1.8, 4.4);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = cx + sx * px, z = cz + sz * pz; B.cyl(0xffffff, x, 0, z, 0.03, 0.03, 1.5, 5); B.box(0xf6c445, x + 0.2, 1.2, z, 0.4, 0.3, 0.02); }
  fenceRect(W, cx - hw, cz - hd, cx + hw, cz + hd, { side: 'n', u: cx, w: 3.4 }, { h: 0.8, col: 0xffffff, post: 0x2f7d4f });
  // floodlights at corners
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lamp(W, cx + sx * (hw + 0.6), cz + sz * (hd + 0.6), -sx * 0.7, -sz * 0.7, 6.5);
  bench(W, cx - 8, cz + hd + 1.4, 0); bench(W, cx + 8, cz + hd + 1.4, 0); bin(W, cx + 3, cz + hd + 1.2);
  // bleachers (small stand) north-west outside
  for (let i = 0; i < 3; i++) B.box(0xb88b52, cx - 12, 0, cz - hd - 1.1 - i * 0.6, 8, 0.4 + i * 0.4, 0.6);
  W.collide(cx - 12, 0, cz - hd - 1.7, 8, 1.2, 1.8);
}
