// Shared helpers for the world builders: seeded rng, chunked vertex-colour Batch (static geometry merged
// per 96 m cell so frustum culling still works), collision helpers, canvas textures, building "shells"
// (walls + roof + window glass that ghost out when the player walks inside).
import * as THREE from 'three';
import { createGrid } from '../core/collide.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const jr = rng(1234);
const CELL = 96;

/** Prepare a prototype geometry: non-indexed, only position+normal. */
export function prep(g) {
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute('uv');
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  return g;
}

const protoCache = new Map();
const proto = (key, make) => { let g = protoCache.get(key); if (!g) { g = prep(make()); protoCache.set(key, g); } return g; };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
export function compose(x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
  return _m.compose(_p, _q, _s);
}

export class Batch {
  constructor({ chunk = true } = {}) { this.cells = new Map(); this.chunk = chunk; }
  /** add geometry g (prepped) with colour and matrix */
  add(g, color, matrix, jit = 0.05) {
    const c = g.clone(); c.applyMatrix4(matrix);
    const n = c.getAttribute('position').count, arr = new Float32Array(n * 3);
    _c.set(color); const k = 1 + (jr() * 2 - 1) * jit;
    const r = Math.min(1, _c.r * k), gg = Math.min(1, _c.g * k), b = Math.min(1, _c.b * k);
    // baked ambient occlusion: tall parts darken towards their foot, undersides are dimmer
    c.computeBoundingBox(); const y0 = c.boundingBox.min.y, h = c.boundingBox.max.y - y0, py = c.getAttribute('position'), ny = c.getAttribute('normal'), g0 = h > 0.35 && jit > 0 ? Math.min(0.24, 0.08 + h * 0.05) : 0;
    for (let i = 0; i < n; i++) { const f = 1 - g0 * (1 - (py.getY(i) - y0) / (h || 1)) + (g0 ? 0.03 : 0) - (ny.getY(i) < -0.7 ? 0.12 : 0); arr[i * 3] = Math.min(1, r * f); arr[i * 3 + 1] = Math.min(1, gg * f); arr[i * 3 + 2] = Math.min(1, b * f); }
    c.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    const key = this.chunk ? Math.floor(matrix.elements[12] / CELL) + ',' + Math.floor(matrix.elements[14] / CELL) : '0';
    let a = this.cells.get(key); if (!a) this.cells.set(key, a = []);
    a.push(c);
  }
  // y0 = bottom of the shape
  box(col, x, y0, z, w, h, d, ry = 0, jit) { this.add(proto('box', () => new THREE.BoxGeometry(1, 1, 1)), col, compose(x, y0 + h / 2, z, w, h, d, ry), jit); }
  /** cylinder / truncated cone, y0 = bottom */
  cyl(col, x, y0, z, rTop, rBot, h, seg = 8, ry = 0, jit) {
    this.add(proto(`cyl${rTop}_${rBot}_${seg}`, () => new THREE.CylinderGeometry(rTop, rBot, 1, seg)), col, compose(x, y0 + h / 2, z, 1, h, 1, ry), jit);
  }
  /** gable roof prism, ridge along local x. w = along ridge, d = span, h = ridge height */
  prism(col, x, y0, z, w, h, d, ry = 0, jit) { this.add(proto('prism', prismGeo), col, compose(x, y0, z, w, h, d, ry), jit); }
  /** square pyramid (hip roof) */
  pyr(col, x, y0, z, w, h, d, ry = 0, jit) { this.add(proto('pyr', () => new THREE.ConeGeometry(0.7071, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0)), col, compose(x, y0, z, w, h, d, ry), jit); }
  dome(col, x, y0, z, rx, ry_, rz, jit) { this.add(proto('dome', () => new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2)), col, compose(x, y0, z, rx, ry_, rz), jit); }
  ball(col, x, y, z, rx, ry_ = rx, rz = rx, detail = 1, jit) { this.add(proto('ico' + detail, () => new THREE.IcosahedronGeometry(1, detail)), col, compose(x, y, z, rx, ry_, rz), jit); }
  /** any prepped geometry */
  geo(g, col, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0, jit) { this.add(g, col, compose(x, y, z, sx, sy, sz, ry, rx, rz), jit); }

  /** cylinder from point a to point b (arrays), radii bottom/top */
  link(col, a, b, rBot, rTop, seg = 6, jit) {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = dir.length(); dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const m = new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(1, len, 1));
    this.add(proto(`cyl${rTop}_${rBot}_${seg}`, () => new THREE.CylinderGeometry(rTop, rBot, 1, seg)), col, m, jit);
  }
  /** flat slab (width w across, thickness t) from a to b, width axis horizontal */
  slab(col, a, b, w, t, jit) {
    const y = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = y.length(); y.normalize();
    const x = new THREE.Vector3().crossVectors(y, new THREE.Vector3(0, 1, 0)); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
    const z = new THREE.Vector3().crossVectors(x, y).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const m = new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(w, len, t));
    this.add(proto('box', () => new THREE.BoxGeometry(1, 1, 1)), col, m, jit);
  }
  /** merge everything into one geometry (for instancing templates) */
  merged() { const all = [...this.cells.values()].flat(); const g = mergeGeometries(all, false); this.cells.clear(); return g; }

  /** merge cells into meshes; returns Group */
  build(material, { cast = true, receive = true } = {}) {
    const grp = new THREE.Group();
    for (const arr of this.cells.values()) {
      const g = mergeGeometries(arr, false); for (const a of arr) a.dispose();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material); m.castShadow = cast; m.receiveShadow = receive; grp.add(m);
    }
    this.cells.clear();
    return grp;
  }
}

function prismGeo() {
  const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0.5, 1, 0], d = [-0.5, 1, 0], e = [-0.5, 0, -0.5], f = [0.5, 0, -0.5];
  const tri = (...v) => v.flat();
  const pos = [
    ...tri(a, b, c), ...tri(a, c, d),          // front slope
    ...tri(f, e, d), ...tri(f, d, c),          // back slope
    ...tri(b, f, c),                           // east gable
    ...tri(e, a, d),                           // west gable
    ...tri(e, f, b), ...tri(e, b, a),          // underside
  ];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

/** arch outline (flat rect + semicircle top), base at y=0, centred on x */
export function archShape(w, h, y0 = 0) {
  const s = new THREE.Shape(), r = w / 2;
  s.moveTo(-r, y0); s.lineTo(r, y0); s.lineTo(r, y0 + h - r); s.absarc(0, y0 + h - r, r, 0, Math.PI, false); s.lineTo(-r, y0);
  return s;
}
const archCache = new Map();
/** flat arch-shaped glass panel facing +z */
export function archGlassGeo(w, h) { const k = `ag${w}_${h}`; let g = archCache.get(k); if (!g) { g = prep(new THREE.ShapeGeometry(archShape(w, h), 8)); archCache.set(k, g); } return g; }
/** arch frame ring (outer w+2f) extruded depth d, centred on z */
export function archFrameGeo(w, h, f, d) {
  const k = `af${w}_${h}_${f}_${d}`; let g = archCache.get(k);
  if (!g) {
    const outer = archShape(w + 2 * f, h + 2 * f, -f); outer.holes.push(archShape(w, h));
    g = new THREE.ExtrudeGeometry(outer, { depth: d, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -d / 2); g = prep(g); archCache.set(k, g);
  }
  return g;
}
/** arch-shaped solid panel with a hole? -> use archFrameGeo. Solid arch slab: */
export function archSlabGeo(w, h, d) {
  const k = `as${w}_${h}_${d}`; let g = archCache.get(k);
  if (!g) { g = new THREE.ExtrudeGeometry(archShape(w, h), { depth: d, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -d / 2); g = prep(g); archCache.set(k, g); }
  return g;
}

export function aabb(x, y0, z, w, h, d, ry = 0) {
  const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
  const hx = (c * w + s * d) / 2, hz = (s * w + c * d) / 2;
  return new THREE.Box3(new THREE.Vector3(x - hx, y0, z - hz), new THREE.Vector3(x + hx, y0 + h, z + hz));
}

/** all signs live in one texture and one mesh */
export function buildSigns(list) {
  const W = 512, H = 128, cols = 4, rows = Math.ceil(list.length / cols), c = document.createElement('canvas'); c.width = W * cols; c.height = H * rows; const g = c.getContext('2d'), font = (n) => `bold ${n}px "Trebuchet MS", "Segoe UI", sans-serif`;
  const geos = list.map(({ text, x, y, z, ry, w, h, bg = '#2f7d4f', fg = '#fff8e1', sid }, i) => {
    const cx = (i % cols) * W, cy = Math.floor(i / cols) * H; g.save(); g.translate(cx, cy);
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.lineWidth = 6; g.beginPath(); g.roundRect(12, 12, W - 24, H - 24, 16); g.stroke();
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let size = 58; g.font = font(size); while (g.measureText(text).width > W - 60 && size > 20) g.font = font(size -= 4); g.fillText(text, W / 2, H / 2 + 3); g.restore();
    const p = new THREE.PlaneGeometry(w, h), uv = p.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, (cx + 3 + uv.getX(k) * (W - 6)) / c.width, 1 - (cy + 3 + (1 - uv.getY(k)) * (H - 6)) / c.height);
    p.setAttribute('sid', new THREE.BufferAttribute(new Float32Array(4).fill(sid), 1)); return p.applyMatrix4(compose(x, y, z, 1, 1, 1, ry));
  });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
}

export function radialTexture(stops = [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']], size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Everything a builder needs. */
export function createWorldCtx(anchors) {
  const colliders = [];
  const W = {
    anchors, colliders, grid: createGrid(colliders), keep: [], pools: [], lamps: [], shells: [], signs: [],
    B: new Batch(),                 // lit static world
    G: new Batch({ chunk: false }), // glowing windows (global; non-shell buildings)
    L: new Batch({ chunk: false }), // lamp bulbs
    WT: new Batch({ chunk: false }), // water-ish translucent bits
    rand: rng(20261130),
    solid(col, x, y0, z, w, h, d, ry = 0) { this.B.box(col, x, y0, z, w, h, d, ry); this.colliders.push(aabb(x, y0, z, w, h, d, ry)); },
    collide(x, y0, z, w, h, d, ry = 0) { this.colliders.push(aabb(x, y0, z, w, h, d, ry)); },
    reserve(cx, cz, w, d, m = 0) { this.keep.push({ x0: cx - w / 2 - m, x1: cx + w / 2 + m, z0: cz - d / 2 - m, z1: cz + d / 2 + m }); },
    blocked(x, z, m = 0) { for (const k of this.keep) if (x > k.x0 - m && x < k.x1 + m && z > k.z0 - m && z < k.z1 + m) return true; return false; },
    pool(x, z, r = 3, y = 0.08, i = 1) { this.pools.push([x, z, r, y, i]); },
  };
  return W;
}

/** A building shell: walls / roof / glass in their own meshes so they can ghost when the player is inside. */
export function createShell(W, key, rect, { wall = 0xf2e6c8 } = {}) {
  const S = {
    key, rect, // {x0,x1,z0,z1}
    B: new Batch({ chunk: false }), R: new Batch({ chunk: false }), G: new Batch({ chunk: false }),
    id: W.shells.length, fade: 0, H: 3.6, t: 0.35,
    solid(col, x, y0, z, w, h, d, ry = 0) { this.B.box(col, x, y0, z, w, h, d, ry); W.collide(x, y0, z, w, h, d, ry); },
    box(col, x, y0, z, w, h, d, ry = 0) { this.B.box(col, x, y0, z, w, h, d, ry); },
  };
  W.shells.push(S); return S;
}

/** four walls with optional door gaps. rect outer extents; t thickness; H height.
 *  doors: [{side:'n'|'s'|'e'|'w', u (lateral centre), w, h}] */
export function walls(W, S, rect, t, H, col, doors = [], { plinth = 0.45, plinthCol = null, collide = true } = {}) {
  const { x0, x1, z0, z1 } = rect;
  const run = (side) => {
    const horiz = side === 'n' || side === 's';
    const a = horiz ? x0 : z0 + t, b = horiz ? x1 : z1 - t; // lateral range (side walls sit between N/S walls)
    const fixed = side === 'n' ? z0 + t / 2 : side === 's' ? z1 - t / 2 : side === 'w' ? x0 + t / 2 : x1 - t / 2;
    const gaps = doors.filter((d) => d.side === side).sort((p, q) => p.u - q.u);
    let cur = a;
    const seg = (u0, u1) => {
      if (u1 - u0 < 0.02) return;
      const mid = (u0 + u1) / 2, len = u1 - u0;
      const x = horiz ? mid : fixed, z = horiz ? fixed : mid, w = horiz ? len : t, d = horiz ? t : len;
      (collide ? S.solid : S.box).call(S, col, x, 0, z, w, H, d);
      if (plinth > 0) S.B.box(plinthCol ?? 0xb9a98a, x, 0, z, horiz ? len : t + 0.1, plinth, horiz ? t + 0.1 : len);
    };
    for (const g of gaps) {
      seg(cur, g.u - g.w / 2);
      const x = horiz ? g.u : fixed, z = horiz ? fixed : g.u;
      S.B.box(col, x, g.h, z, horiz ? g.w : t, H - g.h, horiz ? t : g.w); // lintel
      cur = g.u + g.w / 2;
    }
    seg(cur, b);
  };
  for (const s of ['n', 's', 'w', 'e']) run(s);
  for (const g of doors) { // door frame (dark wood)
    const horiz = g.side === 'n' || g.side === 's';
    const fixed = g.side === 'n' ? z0 + t / 2 : g.side === 's' ? z1 - t / 2 : g.side === 'w' ? x0 + t / 2 : x1 - t / 2;
    const out = g.side === 'n' ? -1 : g.side === 's' ? 1 : g.side === 'w' ? -1 : 1; void out;
    const fr = 0x6b4a2f, th = t + 0.14, ft = 0.12;
    if (horiz) { S.B.box(fr, g.u - g.w / 2 - ft / 2, 0, fixed, ft, g.h, th); S.B.box(fr, g.u + g.w / 2 + ft / 2, 0, fixed, ft, g.h, th); S.B.box(fr, g.u, g.h - 0.02, fixed, g.w + ft * 2, ft, th); }
    else { S.B.box(fr, fixed, 0, g.u - g.w / 2 - ft / 2, th, g.h, ft); S.B.box(fr, fixed, 0, g.u + g.w / 2 + ft / 2, th, g.h, ft); S.B.box(fr, fixed, g.h - 0.02, g.u, th, ft, g.w + ft * 2); }
  }
}

/** ring band around a building (outside the wall), e.g. a trim stripe */
export function band(B, rect, y, h, o, col) {
  const { x0, x1, z0, z1 } = rect, t = o + 0.08;
  B.box(col, (x0 + x1) / 2, y, z0 - o / 2 + 0.04, x1 - x0 + 2 * o, h, t); B.box(col, (x0 + x1) / 2, y, z1 + o / 2 - 0.04, x1 - x0 + 2 * o, h, t);
  B.box(col, x0 - o / 2 + 0.04, y, (z0 + z1) / 2, t, h, z1 - z0); B.box(col, x1 + o / 2 - 0.04, y, (z0 + z1) / 2, t, h, z1 - z0);
}

/** rectangular window decal (glass visible from both sides + exterior frame). side = which wall (n/s/e/w). */
export function win(W, S, rect, t, side, u, y0, w, h, trim = 0xffffff) {
  const { x0, x1, z0, z1 } = rect;
  const horiz = side === 'n' || side === 's';
  const fixed = side === 'n' ? z0 + t / 2 : side === 's' ? z1 - t / 2 : side === 'w' ? x0 + t / 2 : x1 - t / 2;
  const out = side === 'n' || side === 'w' ? -1 : 1;
  const th = t + 0.08, G = S ? S.G : W.G, Bx = S ? S.B : W.B, ft = 0.1;
  const gx = horiz ? u : fixed, gz = horiz ? fixed : u;
  G.box(0xffffff, gx, y0, gz, horiz ? w : th, h, horiz ? th : w, 0, 0);
  const ex = horiz ? 0 : out * (t / 2 + 0.05), ez = horiz ? out * (t / 2 + 0.05) : 0;
  const fx = gx + ex, fz = gz + ez, fd = 0.1;
  if (horiz) {
    Bx.box(trim, fx, y0 - ft, fz, w + ft * 2, ft, fd); Bx.box(trim, fx, y0 + h, fz, w + ft * 2, ft, fd);
    Bx.box(trim, fx - w / 2 - ft / 2, y0, fz, ft, h, fd); Bx.box(trim, fx + w / 2 + ft / 2, y0, fz, ft, h, fd);
    Bx.box(trim, fx, y0 + h / 2 - 0.02, fz, w, 0.05, fd * 0.8);
  } else {
    Bx.box(trim, fx, y0 - ft, fz, fd, ft, w + ft * 2); Bx.box(trim, fx, y0 + h, fz, fd, ft, w + ft * 2);
    Bx.box(trim, fx, y0, fz - w / 2 - ft / 2, fd, h, ft); Bx.box(trim, fx, y0, fz + w / 2 + ft / 2, fd, h, ft);
    Bx.box(trim, fx, y0 + h / 2 - 0.02, fz, fd * 0.8, 0.05, w);
  }
}

/** evenly spaced windows along a wall */
export function winRow(W, S, rect, t, side, n, y0, w, h, trim, skipU = []) {
  const horiz = side === 'n' || side === 's';
  const a = horiz ? rect.x0 : rect.z0, b = horiz ? rect.x1 : rect.z1, len = b - a;
  for (let i = 0; i < n; i++) {
    const u = a + len * (i + 0.5) / n;
    if (skipU.some((s) => Math.abs(s.u - u) < (s.w / 2 + w / 2 + 0.3))) continue;
    win(W, S, rect, t, side, u, y0, w, h, trim);
  }
}

/** textured sign plane (ghosts with the shell if given) */
export function addSign(W, text, x, y, z, ry, w = 3.2, h = 0.8, { bg, fg, shell } = {}) { W.signs.push({ text, x, y, z, ry, w, h, bg, fg, sid: shell ? shell.id : 15 }); }
