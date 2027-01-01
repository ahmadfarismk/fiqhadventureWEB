// Dev-only geometry check, never imported by the game: node src/world/periksa.js [max lines]
// Builds the static world without a screen and looks for (1) visible faces lying in one plane on top of each other (shimmer),
// (2) groups of parts that touch nothing standing on the ground, (3) solid-looking parts a child can walk through, (4) invisible walls.
import * as THREE from 'three';
globalThis.innerWidth ??= 1280; globalThis.matchMedia ??= () => ({ matches: false });
const { Batch, createWorldCtx } = await import('./util.js'), anchors = await import('./anchors.js');
const [{ buildTerrain }, { buildMasjidComplex }, { buildBuildings }, { buildNature }] = await Promise.all(['terrain', 'masjid', 'buildings', 'nature'].map((f) => import(`./${f}.js`)));

const parts = [], skip = new Set(); let on = true;
const where = () => new Error().stack.split('\n').map((l) => /world[\\/](\w+)\.js:(\d+)/.exec(l)).filter((m) => m && !['periksa', 'util'].includes(m[1])).slice(0, 2).map((m) => `${m[1]}:${m[2]}`).join('<');
for (const fn of ['add', 'raw']) { // note every piece as it goes into a batch
  const was = Batch.prototype[fn]; if (!was) continue;
  Batch.prototype[fn] = function (...a) {
    const n = new Map([...this.cells].map(([k, v]) => [k, v.length])), r = was.apply(this, a); if (!on) return r;
    for (const [k, v] of this.cells) if (v.length > (n.get(k) ?? 0)) { const g = v.at(-1), p = g.attributes.position; g.computeBoundingBox(); parts.push({ batch: this, src: where(), box: g.boundingBox.clone(), pos: Float32Array.from(p.array), id: parts.length, flat: a[3] === 0 || a[1]?.length > 0 ? String(a[1]) : null }); }
    return r;
  };
}
const merged = Batch.prototype.merged; Batch.prototype.merged = function () { skip.add(this); return merged.call(this); }; // templates for instancing
const scene = new THREE.Scene(), W = createWorldCtx(anchors); W.RUMAH = anchors.RUMAH;
buildTerrain(W, scene); for (const [k, p] of Object.entries(anchors.PLACES)) if (k !== 'tasik' && k !== 'padang') W.reserve(p.c[0], p.c[1], p.size[0], p.size[1], 2.5);
for (const r of anchors.RUMAH) W.reserve(r.c[0], r.c[1] + 4, 20, 20, 0.5); W.reserve(0, -80.5, 46, 54, 1);
buildMasjidComplex(W); buildBuildings(W); buildNature(W, scene); on = false;
const all = parts.filter((p) => !skip.has(p.batch) && p.box.max.x < 162 && p.box.min.x > -162 && Math.abs(p.box.max.z) < 162 && Math.abs(p.box.min.z) < 162 && p.batch !== W.WT), MAX = +(process.argv[2] ?? 40);

// ---- planes of every piece, and whether it is convex
const V = (a, i) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
for (const p of all) {
  p.tris = []; for (let i = 0; i < p.pos.length; i += 9) { const a = V(p.pos, i), b = V(p.pos, i + 3), c = V(p.pos, i + 6), n = b.clone().sub(a).cross(c.clone().sub(a)), ar = n.length(); if (ar < 1e-7) continue; n.divideScalar(ar); p.tris.push({ a, b, c, n, d: n.dot(a) }); }
  const seen = new Map(); for (const t of p.tris) seen.set([t.n.x, t.n.y, t.n.z, t.d].map((v) => Math.round(v * 200)).join(), t); p.planes = [...seen.values()];
  p.convex = p.planes.length < 60 && p.planes.every((q) => { for (let i = 0; i < p.pos.length; i += 3) if (q.n.x * p.pos[i] + q.n.y * p.pos[i + 1] + q.n.z * p.pos[i + 2] - q.d > 0.002) return false; return true; });
}
const G = 3, cells = new Map(), cellsOf = (b, m, f) => { for (let i = Math.floor((b.min.x - m) / G); i <= Math.floor((b.max.x + m) / G); i++) for (let j = Math.floor((b.min.z - m) / G); j <= Math.floor((b.max.z + m) / G); j++) f(i * 4096 + j); };
for (const p of all) cellsOf(p.box, 0, (k) => { let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(p); });
const inside = (v, p, e = -0.001) => p.convex && p.box.containsPoint(v) && p.planes.every((q) => q.n.dot(v) - q.d < e);
const buried = (v, a, b) => (cells.get(Math.floor(v.x / G) * 4096 + Math.floor(v.z / G)) ?? []).some((p) => p !== a && p !== b && inside(v, p));

// ---- 1. faces in one plane
function clip(t, u) { // area and centre of the overlap of two triangles in the plane of t
  let poly = [t.a, t.b, t.c]; for (const [p, q] of [[u.a, u.b], [u.b, u.c], [u.c, u.a]]) { const e = u.n.clone().cross(q.clone().sub(p)), o = [], s = poly.map((v) => e.dot(v.clone().sub(p))); poly.forEach((v, i) => { const j = (i + 1) % poly.length; if (s[i] >= 0) o.push(v); if (s[i] * s[j] < 0) o.push(v.clone().lerp(poly[j], s[i] / (s[i] - s[j]))); }); poly = o; if (poly.length < 3) return null; }
  const sum = new THREE.Vector3(), c = new THREE.Vector3(); for (let i = 1; i + 1 < poly.length; i++) sum.add(poly[i].clone().sub(poly[0]).cross(poly[i + 1].clone().sub(poly[0]))); for (const v of poly) c.add(v); return { area: sum.length() / 2, c: c.divideScalar(poly.length) };
}
const fights = new Map(), planes = new Map();
for (const p of all) for (const t of p.tris) { if (t.n.y < -0.7 && t.a.y < 0.2) continue; const k = [t.n.x, t.n.y, t.n.z].map((v) => Math.round(v * 50)).join() + '|' + Math.round(t.d * 50); let l = planes.get(k); if (!l) planes.set(k, l = []); l.push([p, t]); }
for (const [k, l] of planes) {
  const [n, d] = k.split('|'), list = [...l, ...(planes.get(n + '|' + (+d + 1)) ?? [])], bb = list.map(([, t]) => new THREE.Box3().setFromPoints([t.a, t.b, t.c]).expandByScalar(0.004));
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [p, t] = l[i], [q, u] = list[j]; if (p === q || (p.flat && p.flat === q.flat) || !bb[i].intersectsBox(bb[j]) || t.n.dot(u.n) < 0.9995 || Math.abs(t.n.dot(u.a) - t.d) > (t.n.y > 0.9 ? 0.0025 : 0.006)) continue;
    const o = clip(t, u); if (!o || o.area < 0.003 || buried(o.c.clone().addScaledVector(t.n, 0.012), p, q)) continue;
    const key = [p.src, q.src].sort().join('  x  '), f = fights.get(key) ?? { area: 0, n: 0, at: o.c }; f.area += o.area; f.n++; fights.set(key, f);
  }
}
const show = (title, rows) => { console.log(`\n${title}: ${rows.length}`); rows.slice(0, MAX).forEach((r) => console.log('  ' + r)); };
const xyz = (v) => `(${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`;
show('Faces in one plane', [...fights].sort((a, b) => b[1].area - a[1].area).map(([k, f]) => `${f.area.toFixed(3)} m2 x${f.n}  ${k}  at ${xyz(f.at)}`));

// ---- 2. nothing under or behind
const up = all.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, TOL = 0.02; all.forEach((p, i) => { p.i = i; });
const apart = (p, q) => p.convex && p.planes.some((f) => { for (let i = 0; i < q.pos.length; i += 3) if (f.n.x * q.pos[i] + f.n.y * q.pos[i + 1] + f.n.z * q.pos[i + 2] - f.d < TOL) return false; return true; });
for (const c of cells.values()) for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) { const p = c[i], q = c[j]; if (root(p.i) === root(q.i) || !p.box.clone().expandByScalar(TOL).intersectsBox(q.box) || apart(p, q) || apart(q, p)) continue; up[root(p.i)] = root(q.i); }
const ground = new Set(all.filter((p) => p.box.min.y < 0.06).map((p) => root(p.i))), loose = new Map(); for (const p of all) { const r = root(p.i); if (!ground.has(r)) { if (p.box.min.y < 0.3 && p.box.min.x < -92 && p.box.max.x < -92 && Math.abs(p.box.min.z - 62) < 14) continue; const l = loose.get(r) ?? []; l.push(p); loose.set(r, l); } } // (what floats on the water may)
show('Floating', [...loose.values()].map((l) => `${l.length} part(s)  ${[...new Set(l.map((p) => p.src))].slice(0, 3).join(', ')}  at ${xyz(l[0].box.getCenter(new THREE.Vector3()))}`));

// ---- 3. and 4. what is seen against what is felt
const covered = (p) => { const c = p.box.getCenter(new THREE.Vector3()); return W.colliders.some((b) => c.x > b.min.x - 0.12 && c.x < b.max.x + 0.12 && c.z > b.min.z - 0.12 && c.z < b.max.z + 0.12 && b.max.y > 0.3); };
show('Walk-through', all.filter((p) => p.box.min.y < 1.0 && p.box.max.y > 0.4 && p.box.max.x - p.box.min.x > 0.22 && p.box.max.z - p.box.min.z > 0.22 && !covered(p)).map((p) => `${p.src}  at ${xyz(p.box.getCenter(new THREE.Vector3()))} size ${xyz(p.box.getSize(new THREE.Vector3()))}`));
const lake = W.keep.find((k) => k.lake), empty = W.colliders.filter((b) => { const c = b.getCenter(new THREE.Vector3()); if (c.x > lake.x0 && c.x < lake.x1 && c.z > lake.z0 && c.z < lake.z1) return false; return !all.some((p) => p.box.max.y > 0.3 && p.box.min.y < 1.6 && p.box.intersectsBox(b)); });
show('Invisible walls (trees are instanced and not counted)', empty.filter((b) => b.max.y !== 4).map((b) => `${xyz(b.min)} .. ${xyz(b.max)}`));
console.log(`\n${all.length} parts, ${Math.round(all.reduce((n, p) => n + p.pos.length / 9, 0) / 1000)}k triangles`);
process.exitCode = fights.size || loose.size ? 1 : 0;
if (process.argv[3]) { // triangles per source line, rooms' insides apart
  const n = new Map(); let ins = 0; for (const p of all) { const c = p.box, r = W.shells.find((S) => !S.open && c.min.x > S.rect.x0 + S.t - 0.02 && c.max.x < S.rect.x1 - S.t + 0.02 && c.min.z > S.rect.z0 + S.t - 0.02 && c.max.z < S.rect.z1 - S.t + 0.02 && c.max.y < S.H + 0.02), t = p.pos.length / 9; if (r) { ins += t; continue; } n.set(p.src, (n.get(p.src) ?? 0) + t); }
  console.log('inside rooms', ins); [...n].sort((a, b) => b[1] - a[1]).slice(0, 45).forEach(([k, v]) => console.log(v, k));
}
