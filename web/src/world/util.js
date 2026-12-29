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
/** without the triangles nobody can see: the underside of things that stand on the ground */
export const noBase = (g) => { const p = g.attributes.position.array, n = g.attributes.normal.array, P = [], N = []; for (let i = 0; i < p.length; i += 9) if (n[i + 1] > -0.9) for (let k = 0; k < 9; k++) { P.push(p[i + k]); N.push(n[i + k]); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return o; };
const boxGeo = () => new THREE.BoxGeometry(1, 1, 1);
/** box with cut edges (c metres), for things looked at from close by */
function bevelGeo(w, h, d, c) {
  const H = [w / 2, h / 2, d / 2], P = [], v = (s, a) => H.map((e, k) => s[k] * (k === a ? e : e - c)), S = [-1, 1];
  const face = (...q) => { const m = [0, 1, 2].map((k) => q.reduce((t, e) => t + e[k], 0)), u = q[1].map((e, k) => e - q[0][k]), t = q[2].map((e, k) => e - q[0][k]), n = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]; if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) q.reverse(); P.push(...q[0], ...q[1], ...q[2]); if (q[3]) P.push(...q[0], ...q[2], ...q[3]); };
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, e = (a + 2) % 3, at = (x, y, z) => { const s = []; s[a] = x; s[b] = y; s[e] = z; return s; }; for (const x of S) { face(v(at(x, -1, -1), a), v(at(x, 1, -1), a), v(at(x, 1, 1), a), v(at(x, -1, 1), a)); for (const y of S) face(v(at(x, y, -1), a), v(at(x, y, 1), a), v(at(x, y, 1), b), v(at(x, y, -1), b)); } }
  for (const x of S) for (const y of S) for (const z of S) face(v([x, y, z], 0), v([x, y, z], 1), v([x, y, z], 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
export function compose(x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
  return _m.compose(_p, _q, _s);
}

export class Batch {
  constructor({ chunk = true } = {}) { this.cells = new Map(); this.chunk = chunk; }
  /** add geometry g (prepped) with colour and matrix; ao = [y0, height] of the whole thing when g is only a piece of it */
  add(g, color, matrix, jit = 0.05, ao = null) {
    const c = g.clone(); c.applyMatrix4(matrix);
    const n = c.getAttribute('position').count, arr = new Float32Array(n * 3);
    _c.set(color); const k = 1 + (jr() * 2 - 1) * jit;
    const r = Math.min(1, _c.r * k), gg = Math.min(1, _c.g * k), b = Math.min(1, _c.b * k);
    // baked ambient occlusion: tall parts darken towards their foot, undersides are dimmer
    c.computeBoundingBox(); const y0 = ao?.[0] ?? c.boundingBox.min.y, h = ao?.[1] ?? c.boundingBox.max.y - y0, py = c.getAttribute('position'), ny = c.getAttribute('normal'), g0 = h > 0.35 && jit > 0 ? Math.min(0.24, 0.08 + h * 0.05) : 0;
    for (let i = 0; i < n; i++) { const f = 1 - g0 * (1 - (py.getY(i) - y0) / (h || 1)) + (g0 ? 0.03 : 0) - (ny.getY(i) < -0.7 ? 0.12 : 0); arr[i * 3] = Math.min(1, r * f); arr[i * 3 + 1] = Math.min(1, gg * f); arr[i * 3 + 2] = Math.min(1, b * f); }
    c.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    const key = this.chunk ? Math.floor(matrix.elements[12] / CELL) + ',' + Math.floor(matrix.elements[14] / CELL) : '0';
    let a = this.cells.get(key); if (!a) this.cells.set(key, a = []);
    a.push(c);
  }
  /** loose triangles: pos = [x, y, z] x 3 per triangle, col = one linear [r, g, b] per triangle; (x, z) says where it stands */
  raw(pos, col, x, z, tiles = false) {
    const g = new THREE.BufferGeometry(), c = new Float32Array(pos.length); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.userData.tiles = tiles;
    for (let i = 0; i < c.length; i++) c[i] = Math.min(1.4, col[Math.floor(i / 9)][i % 3]); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const key = this.chunk ? Math.floor(x / CELL) + ',' + Math.floor(z / CELL) : '0'; let a = this.cells.get(key); if (!a) this.cells.set(key, a = []); a.push(g);
  }
  /** staggered roof tiles on the slope a-b (eave) to d-c (ridge); each row lies over the one below, so there is nothing to shimmer */
  tiles(col, a, b, c, d, { row = 0.72, tile = 0.95, lift = 0.075, jit = 0.09 } = {}) {
    const [A, B, C, D] = [a, b, c, d].map((q) => new THREE.Vector3(...q)), n = B.clone().sub(A).cross(D.clone().sub(A)).normalize(); if (n.y < 0) n.negate();
    const rows = Math.max(2, Math.round(A.clone().add(B).distanceTo(D.clone().add(C)) / 2 / row)), pos = [], cols = [], base = new THREE.Color(col), L = (p, q, t) => p.clone().lerp(q, t), up = n.clone().multiplyScalar(lift);
    const quad = (p, q, r, s, out, k) => { const f = q.clone().sub(p).cross(r.clone().sub(p)).dot(out) < 0 ? [p, s, r, q] : [p, q, r, s]; for (const i of [0, 1, 2, 0, 2, 3]) pos.push(f[i].x, f[i].y, f[i].z); const e = [base.r * k, base.g * k, base.b * k]; cols.push(e, e); };
    const down = A.clone().sub(D).setY(0).normalize();
    for (let r = 0; r < rows; r++) {
      const t0 = r / rows, t1 = (r + 1) / rows, l0 = L(A, D, t0), r0 = L(B, C, t0), l1 = L(A, D, t1), r1 = L(B, C, t1), m = Math.max(1, Math.round((l0.distanceTo(r0) + l1.distanceTo(r1)) / 2 / tile)), us = [0]; for (let i = r % 2 ? 0.5 : 1; i < m; i++) us.push(i / m); us.push(1);
      for (let i = 0; i + 1 < us.length; i++) { const k = (1 + (jr() * 2 - 1) * jit) * (0.9 + 0.1 * t1), p = L(l0, r0, us[i]), q = L(l0, r0, us[i + 1]), P = p.clone().add(up), Q = q.clone().add(up); quad(P, Q, L(l1, r1, us[i + 1]), L(l1, r1, us[i]), n, k); quad(p, q, Q, P, down, k * 0.72); }
    }
    this.raw(pos, cols, (a[0] + c[0]) / 2, (a[2] + c[2]) / 2, true);
  }
  /** turned shape: prof = [[radius, y], ...] from the bottom up, unit scaled by r and h; the two colours take turns every `every` sides */
  lathe(colA, colB, x, y0, z, r, h, prof, seg = 24, every = 1) {
    const pos = [], cols = [], cA = new THREE.Color(colA), cB = new THREE.Color(colB), at = (i, [q, y]) => { const a = (i / seg) * Math.PI * 2; return [x + Math.cos(a) * q * r, y0 + y * h, z + Math.sin(a) * q * r]; };
    for (let i = 0; i < seg; i++) for (let k = 0; k + 1 < prof.length; k++) { const c = Math.floor(i / every) % 2 ? cB : cA, f = 0.82 + 0.18 * Math.min(1, prof[k + 1][1] * 2.2), e = [c.r * f, c.g * f, c.b * f], a = at(i, prof[k]), b = at(i, prof[k + 1]), d = at(i + 1, prof[k]), g = at(i + 1, prof[k + 1]); if (prof[k][0] > 0) { pos.push(...a, ...b, ...d); cols.push(e); } if (prof[k + 1][0] > 0) { pos.push(...d, ...b, ...g); cols.push(e); } }
    this.raw(pos, cols, x, z);
  }  // y0 = bottom of the shape
  box(col, x, y0, z, w, h, d, ry = 0, jit) { this.add(y0 === 0 ? proto('boxg', () => noBase(prep(boxGeo()))) : proto('box', boxGeo), col, compose(x, y0 + h / 2, z, w, h, d, ry), jit); }
  /** the same with cut edges */
  rbox(col, x, y0, z, w, h, d, c = 0.03, ry = 0, jit) { this.add(proto(`bev${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}_${c}`, () => bevelGeo(w, h, d, c)), col, compose(x, y0 + h / 2, z, 1, 1, 1, ry), jit); }
  /** cylinder / truncated cone, y0 = bottom */
  cyl(col, x, y0, z, rTop, rBot, h, seg = 8, ry = 0, jit) {
    const make = () => new THREE.CylinderGeometry(rTop, rBot, 1, seg);
    this.add(y0 === 0 ? proto(`cylg${rTop}_${rBot}_${seg}`, () => noBase(prep(make()))) : proto(`cyl${rTop}_${rBot}_${seg}`, make), col, compose(x, y0 + h / 2, z, 1, h, 1, ry), jit);
  }
  /** gable roof prism, ridge along local x. w = along ridge, d = span, h = ridge height */
  prism(col, x, y0, z, w, h, d, ry = 0, jit) { this.add(proto('prism', prismGeo), col, compose(x, y0, z, w, h, d, ry), jit); }
  /** square pyramid; a big one is a hip roof, so it gets tiles, hip caps and an eave board */
  pyr(col, x, y0, z, w, h, d, ry = 0, jit) {
    if (w > 4 && d > 4 && !ry) { this.hip(col, x, y0, z, w, h, d); return; }
    this.add(proto('pyr', () => new THREE.ConeGeometry(0.7071, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0)), col, compose(x, y0, z, w, h, d, ry), jit);
  }
  /** tiled hip roof over a w x d eave; a longer side gives it a ridge */
  hip(col, x, y0, z, w, h, d, { cap = null, board = 0xf3ead6, ridge = Math.abs(w - d) } = {}) {
    const hw = w / 2, hd = d / 2, rx = w > d ? ridge / 2 : 0, rz = d > w ? ridge / 2 : 0, e = y0 + 0.14, C = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [x + a, e, z + b]), T = [[-rx, -rz], [rx, -rz], [rx, rz], [-rx, rz]].map(([a, b]) => [x + a, y0 + h, z + b]);
    const capC = cap ?? new THREE.Color(col).multiplyScalar(0.74).getHex(); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.tiles(col, C[i], C[j], T[j], T[i]); this.link(capC, [C[i][0], e + 0.05, C[i][2]], [T[i][0], y0 + h + 0.03, T[i][2]], 0.11, 0.11, 6); }
    this.box(board, x, y0, z, w - 0.06, 0.15, d - 0.06); if (rx + rz > 0.05) this.link(capC, [x - rx - 0.1, y0 + h + 0.03, z - rz - (rz ? 0.1 : 0)], [x + rx + 0.1, y0 + h + 0.03, z + rz + (rz ? 0.1 : 0)], 0.14, 0.14, 6); this.ball(capC, x - rx, y0 + h + 0.04, z - rz, 0.19, 0.17, 0.19, 0); if (rx + rz > 0.05) this.ball(capC, x + rx, y0 + h + 0.04, z + rz, 0.19, 0.17, 0.19, 0);
  }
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
    this.add(proto('box', boxGeo), col, m, jit);
  }
  /** merge everything into one geometry (for instancing templates) */
  merged() { const all = [...this.cells.values()].flat(); const g = mergeGeometries(all, false); this.cells.clear(); return g; }

  /** merge cells into meshes; returns Group (what W.lods holds is thinned out with distance by index.js) */
  build(material, { cast = true, receive = true } = {}) {
    const grp = new THREE.Group();
    for (const arr of this.cells.values()) {
      const m = pack(arr, material); m.castShadow = cast; m.receiveShadow = receive; grp.add(m); for (const a of arr) a.dispose();
    }
    this.cells.clear();
    return grp;
  }
}

/** One mesh whose triangles run from important to tiny: [casts a shadow | big but flat or thin | small things]. The shadow pass draws only the first
 *  part, far away the last part is left out: same number of draws, far fewer triangles. */
export function pack(list, material) {
  const v = new THREE.Vector3(), kind = (g) => { if (!g.boundingBox) g.computeBoundingBox(); const [, b, c] = g.boundingBox.getSize(v).toArray().sort((p, q) => p - q), flat = v.y < 0.17 && g.boundingBox.max.y < 0.35; return !g.userData.tiles && !flat && ((b > 0.2 && c > 0.5) || (v.y > 1.9 && c > 1.9)) ? 0 : c < 0.75 || (b < 0.2 && c < 1.1) ? 2 : 1; };
  const parts = [[], [], []]; for (const g of list) parts[kind(g)].push(g); const count = (l) => l.reduce((n, g) => n + g.attributes.position.count, 0), n0 = count(parts[0]), n1 = n0 + count(parts[1]);
  const m = new THREE.Mesh(mergeGeometries(parts.flat(), false), material), g = m.geometry; g.computeBoundingSphere(); g.computeBoundingBox(); let now = Infinity;
  m.onBeforeShadow = () => { now = g.drawRange.count; g.drawRange.count = n0; }; m.onAfterShadow = () => { g.drawRange.count = now; };
  m.userData.thin = (p) => { g.drawRange.count = g.boundingBox.distanceToPoint(p) > 42 ? n1 : Infinity; }; return m;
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

/** all sign texts live in one texture and one mesh: the front only, the wooden board behind it is made in addSign */
export function buildSigns(list) {
  const W = 512, H = 128, cols = 4, rows = Math.ceil(list.length / cols), c = document.createElement('canvas'); c.width = W * cols; c.height = H * rows; const g = c.getContext('2d'), font = (n) => `bold ${n}px "Trebuchet MS", "Segoe UI", sans-serif`;
  const geos = list.map(({ text, x, y, z, ry, w, h, bg = '#2f7d4f', fg = '#fff8e1', sid }, i) => {
    const cx = (i % cols) * W, cy = Math.floor(i / cols) * H, k = Math.min(1, (w / h) / (W / H)); g.save(); g.translate(cx, cy); // k: narrow signs are drawn narrow, so letters keep their shape
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.translate(W / 2, 0); g.scale(1 / k, 1); g.strokeStyle = fg; g.globalAlpha = 0.75; g.lineWidth = 4; g.beginPath(); g.roundRect(-W * k / 2 + 11, 11, W * k - 22, H - 22, 14); g.stroke(); g.globalAlpha = 1;
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let size = 66; g.font = font(size); while (g.measureText(text).width > W * k - 54 && size > 20) g.font = font(size -= 3); g.fillText(text, 0, H / 2 + 4); g.restore();
    const p = new THREE.PlaneGeometry(w, h), uv = p.attributes.uv; for (let q = 0; q < 4; q++) uv.setXY(q, (cx + 3 + uv.getX(q) * (W - 6)) / c.width, 1 - (cy + 3 + (1 - uv.getY(q)) * (H - 6)) / c.height);
    p.setAttribute('sid', new THREE.BufferAttribute(new Float32Array(4).fill(sid), 1)); return p.applyMatrix4(compose(x, y, z, 1, 1, 1, ry));
  });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map }));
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
    anchors, colliders, grid: createGrid(colliders), keep: [], pools: [], lamps: [], shells: [], signs: [], fans: [],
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

/** a box on a wall: side n/s/e/w, u = along the wall, o = how far its middle stands out from the outer face (minus = inwards), w x h x d with d across the wall */
export function wallBox(B, rect, side, col, u, y0, o, w, h, d, jit) {
  if (side === 'n' || side === 's') B.box(col, u, y0, side === 's' ? rect.z1 + o : rect.z0 - o, w, h, d, 0, jit);
  else B.box(col, side === 'e' ? rect.x1 + o : rect.x0 - o, y0, u, d, h, w, 0, jit);
}

/** four walls with optional door gaps. rect outer extents; t thickness; H height.
 *  doors: [{side:'n'|'s'|'e'|'w', u (lateral centre), w, h}] */
export function walls(W, S, rect, t, H, col, doors = [], { plinth = 0.45, plinthCol = null, collide = true, corner = null, frame = 0x6b4a2f } = {}) {
  const { x0, x1, z0, z1 } = rect, ao = [0, H], P = 0.05;
  const run = (side) => {
    const horiz = side === 'n' || side === 's';
    const a = horiz ? x0 : z0 + t, b = horiz ? x1 : z1 - t; // lateral range (side walls sit between N/S walls)
    const fixed = side === 'n' ? z0 + t / 2 : side === 's' ? z1 - t / 2 : side === 'w' ? x0 + t / 2 : x1 - t / 2;
    const gaps = doors.filter((d) => d.side === side).sort((p, q) => p.u - q.u);
    let cur = a;
    const part = (u, y, len, h) => S.B.add(proto('box', boxGeo), col, compose(horiz ? u : fixed, y + h / 2, horiz ? fixed : u, horiz ? len : t, h, horiz ? t : len), 1e-6, ao); // one colour for the whole wall
    const seg = (u0, u1) => {
      if (u1 - u0 < 0.02) return;
      const mid = (u0 + u1) / 2, len = u1 - u0; part(mid, 0, len, H); if (collide) W.collide(horiz ? mid : fixed, 0, horiz ? fixed : mid, horiz ? len : t, H, horiz ? t : len);
      if (plinth > 0) { const e0 = u0 === a ? (horiz ? -P : P) : 0, e1 = u1 === b ? (horiz ? P : -P) : 0, m = mid + (e0 + e1) / 2, l = len + e1 - e0; S.B.box(plinthCol ?? 0xb9a98a, horiz ? m : fixed, 0, horiz ? fixed : m, horiz ? l : t + P * 2, plinth, horiz ? t + P * 2 : l, 0, 0.02); S.B.box(new THREE.Color(plinthCol ?? 0xb9a98a).lerp(_c.set(0xffffff), 0.3).getHex(), horiz ? m : fixed, plinth, horiz ? fixed : m, horiz ? l : t + P, 0.05, horiz ? t + P : l, 0, 0); }
    };
    for (const g of gaps) { seg(cur, g.u - g.w / 2); part(g.u, g.h, g.w, H - g.h); cur = g.u + g.w / 2; }
    seg(cur, b);
  };
  for (const s of ['n', 's', 'w', 'e']) run(s);
  if (corner != null) for (const x of [x0, x1]) for (const z of [z0, z1]) S.B.box(corner, x + (x === x0 ? 0.1 : -0.1), plinth, z + (z === z0 ? 0.1 : -0.1), 0.28, H - plinth, 0.28, 0, 0.02);
  for (const g of doors) { // frame: stands 4 cm into the opening, so it covers the ends of wall and skirting
    const o = -t / 2, d = t + 0.18; for (const k of [-1, 1]) wallBox(S.B, rect, g.side, frame, g.u + k * (g.w / 2 + 0.03), 0, o, 0.14, g.h - 0.04, d); wallBox(S.B, rect, g.side, frame, g.u, g.h - 0.04, o, g.w + 0.32, 0.16, d + 0.04);
  }
}

/** ring band around a building (outside the wall), e.g. a trim stripe */
export function band(B, rect, y, h, o, col) {
  const { x0, x1, z0, z1 } = rect, t = o + 0.08;
  B.box(col, (x0 + x1) / 2, y, z0 - o / 2 + 0.04, x1 - x0 + 2 * o, h, t, 0, 0); B.box(col, (x0 + x1) / 2, y, z1 + o / 2 - 0.04, x1 - x0 + 2 * o, h, t, 0, 0);
  B.box(col, x0 - o / 2 + 0.04, y, (z0 + z1) / 2, t, h, z1 - z0 - 0.16, 0, 0); B.box(col, x1 + o / 2 - 0.04, y, (z0 + z1) / 2, t, h, z1 - z0 - 0.16, 0, 0);
}

/** a pane with slanted light on it, seen from both sides; `th` = distance between the two faces */
function pane(G, x, y0, z, w, h, th, horiz) {
  const lo = [0, 0.16, 0.34, 0.44, 0.52, 1], hi = [0, 0.4, 0.58, 0.68, 0.76, 1], K = [0.88, 1.16, 0.95, 1.12, 0.9], pos = [], col = [], at = (u, y, o) => (horiz ? [x + (u - 0.5) * w, y, z + o] : [x + o, y, z + (u - 0.5) * w]);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const a = at(lo[i], y0, s * th / 2), b = at(lo[i + 1], y0, s * th / 2), c = at(hi[i + 1], y0 + h, s * th / 2), d = at(hi[i], y0 + h, s * th / 2); pos.push(...a, ...b, ...c, ...a, ...c, ...d); const e = [K[i], K[i], K[i]]; col.push(e, e); }
  G.raw(pos, col, x, z);
}
/** window: glass from both sides, frame, sill and bars. side = which wall (n/s/e/w).
 *  inner: frame inside too; curtain / shutter / hood / pot: colours of the extras */
export function win(W, S, rect, t, side, u, y0, w, h, trim = 0xffffff, { inner = !!S, curtain = null, shutter = null, hood = null, pot = null } = {}) {
  const horiz = side === 'n' || side === 's', B = S ? S.B : W.B, f = 0.1, b = (col, a, y, o, bw, bh, d, j) => wallBox(B, rect, side, col, u + a, y, o, bw, bh, d, j);
  const th = inner ? t + 0.05 : t / 2, m = th / 2 - 0.025; // with furniture against the wall the pane stops inside it
  pane(S ? S.G : W.G, horiz ? u : side === 'w' ? rect.x0 + m : rect.x1 - m, y0, horiz ? (side === 'n' ? rect.z0 + m : rect.z1 - m) : u, w, h, th, horiz);
  const ring = (o, d, s) => { b(trim, 0, y0 + h, o, w + f * 2, f, d); for (const k of [-1, 1]) b(trim, k * (w + f) / 2, y0, o, f, h, d); b(trim, 0, y0 - f, o + s * 0.05, w + f * 2 + 0.12, f, d + 0.1); };
  ring(0.045, 0.11, 1); b(trim, 0, y0, 0.03, 0.055, h, 0.05); b(trim, 0, y0 + h * 0.56, 0.036, w, 0.055, 0.05);
  if (inner) { ring(-t - 0.04, 0.1, -1); b(trim, 0, y0, -t - 0.03, 0.055, h, 0.04); }
  if (inner && curtain != null) { b(0x8a6a45, 0, y0 + h + 0.13, -t - 0.13, w + 0.7, 0.05, 0.05); for (const k of [-1, 1]) { b(curtain, k * (w / 2 + 0.06), y0 - 0.22, -t - 0.13, 0.3, h + 0.36, 0.07); b(curtain, k * (w / 2 - 0.13), y0 - 0.16, -t - 0.11, 0.12, h + 0.3, 0.05); } }
  if (shutter != null) for (const k of [-1, 1]) { const c = k * (w / 2 + f + w * 0.24 + 0.02), sw = w * 0.46; b(shutter, c, y0 - 0.02, 0.035, sw, h + 0.06, 0.06); for (let i = 0; i < 2; i++) b(new THREE.Color(shutter).lerp(_c.set(0xffffff), 0.28).getHex(), c, y0 + h * (0.08 + i * 0.46), 0.05, sw - 0.12, h * 0.36, 0.06, 0); }
  if (hood != null) { const [ox, oz] = horiz ? [0, side === 's' ? 1 : -1] : [side === 'e' ? 1 : -1, 0], hx = horiz ? u : ox > 0 ? rect.x1 : rect.x0, hz = horiz ? (oz > 0 ? rect.z1 : rect.z0) : u; B.slab(hood, [hx + ox * 0.02, y0 + h + 0.42, hz + oz * 0.02], [hx + ox * 0.55, y0 + h + 0.2, hz + oz * 0.55], w + 0.7, 0.07); for (const k of [-1, 1]) b(trim, k * (w / 2 + 0.16), y0 + h + 0.1, 0.16, 0.07, 0.17, 0.32); }
  if (pot != null) { b(0x8a5a33, 0, y0 - f - 0.26, 0.2, w + 0.1, 0.22, 0.28); for (let i = 0; i < 5; i++) { const a = u + (i - 2) * w * 0.2, o = 0.2, x = horiz ? a : side === 'e' ? rect.x1 + o : rect.x0 - o, z = horiz ? (side === 's' ? rect.z1 + o : rect.z0 - o) : a; B.ball(i % 2 ? pot : 0x4aa84e, x, y0 - f + 0.02, z, 0.13, 0.12, 0.13, 0); } }
}

/** evenly spaced windows along a wall */
export function winRow(W, S, rect, t, side, n, y0, w, h, trim, skipU = [], opt) {
  const horiz = side === 'n' || side === 's';
  const a = horiz ? rect.x0 : rect.z0, b = horiz ? rect.x1 : rect.z1, len = b - a;
  for (let i = 0; i < n; i++) {
    const u = a + len * (i + 0.5) / n;
    if (skipU.some((s) => Math.abs(s.u - u) < (s.w / 2 + w / 2 + 0.3))) continue;
    win(W, S, rect, t, side, u, y0, w, h, trim, opt);
  }
}

/** a sign: a thick framed board, text on the front, bare wood behind. It belongs to the roof of its shell, so the two fade together.
 *  hold: 'wall' = two arms reach `reach` m back to the wall, 'hang' = two chains up to the roof edge, 'post' = its own two posts, '' = nothing (the caller holds it) */
export function addSign(W, text, x, y, z, ry, w = 3.2, h = 0.8, { bg, fg, shell, hold = shell ? (shell.open ? 'hang' : 'wall') : 'post', reach = 0.12 } = {}) {
  W.signs.push({ text, x, y, z, ry, w, h, bg, fg, sid: shell ? shell.id + 0.5 : 15 });
  const B = shell ? shell.R : W.B, s = Math.sin(ry), c = Math.cos(ry), at = (u, o) => [x + c * u - s * o, z - s * u - c * o], put = (col, u, yy, o, bw, bh, d, bev) => { const [px, pz] = at(u, o); if (bev) B.rbox(col, px, yy, pz, bw, bh, d, bev, ry); else B.box(col, px, yy, pz, bw, bh, d, ry, 0.02); }; // o = metres behind the text
  put(0x7a5233, 0, y - h / 2 - 0.05, 0.065, w + 0.1, h + 0.1, 0.1, 0.02); for (const k of [-1, 1]) { put(0x5e3d24, 0, y + k * (h / 2 + 0.05) - 0.05, 0.05, w + 0.26, 0.1, 0.17, 0.02); put(0x5e3d24, k * (w / 2 + 0.05), y - h / 2, 0.05, 0.1, h, 0.15); }
  for (const k of [-1, 1]) {
    const u = k * w * 0.34; if (hold === 'wall') put(0x2c3440, u, y - 0.05, 0.12 + reach / 2, 0.07, 0.1, reach + 0.04); // starts at the back of the board
    if (hold === 'hang') put(0x2c3440, u, y + h / 2 + 0.05, 0.09, 0.05, reach > 0.12 ? reach : 0.34, 0.05);
    if (hold === 'post') put(0x5e3d24, k * (w / 2 - 0.14), 0, 0.19, 0.14, y + h / 2 + 0.02, 0.14);
  }
}
