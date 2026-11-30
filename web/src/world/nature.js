// Trees (coconut palms, rambutan), bushes, flowers, grass tufts, street lamps along the roads.
// Vegetation is instanced; palms + grass sway with a tiny vertex-shader wind.
import * as THREE from 'three';
import { Batch, compose, rng, aabb } from './util.js';
import { lamp, bench, bin, doorSide } from './props.js';

const wind = { value: 0 };
function windify(mat, { start = 1.5, k = 0.06, pow = 1 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float sw = pow(max(position.y - ${start.toFixed(2)}, 0.0), ${pow.toFixed(2)}) * ${k.toFixed(3)};
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.23 + instanceMatrix[3].z * 0.19;
        #else
          float ph = 0.0;
        #endif
        transformed.x += sin(uTime * 1.4 + ph) * sw; transformed.z += cos(uTime * 1.05 + ph * 1.3) * sw * 0.7;`);
  };
  return mat;
}

function palmTemplate(R) {
  const T = new Batch({ chunk: false });
  const bend = 1.4, n = 6, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([bend * t * t, i * 1.25, 0]); }
  for (let i = 0; i < n; i++) { const t = i / n; T.link(i % 2 ? 0x8a6a45 : 0x9c7a50, pts[i], pts[i + 1], 0.24 - t * 0.1, 0.24 - (t + 1 / n) * 0.1, 5, 0.04); }
  const top = pts[n];
  for (let f = 0; f < 7; f++) {
    const a = (f / 7) * Math.PI * 2 + 0.2, ca = Math.cos(a), sa = Math.sin(a), droop = f % 2 ? 0.5 : 0.8;
    const p0 = top, p1 = [top[0] + ca * 1.5, top[1] + 0.75, top[2] + sa * 1.5], p2 = [top[0] + ca * 2.9, top[1] + 0.55, top[2] + sa * 2.9], p3 = [top[0] + ca * 3.9, top[1] - droop * 0.9, top[2] + sa * 3.9];
    const g = f % 3 === 0 ? 0x3f9a46 : 0x4aa84e;
    T.slab(g, p0, p2, 0.55, 0.05, 0.05); T.slab(0x58b85a, p2, p3, 0.32, 0.05, 0.05); void p1;
  }
  for (let k = 0; k < 3; k++) { const a = k * 2.1; T.ball(0x6b4a26, top[0] + Math.cos(a) * 0.3, top[1] - 0.25, top[2] + Math.sin(a) * 0.3, 0.2, 0.22, 0.2, 0); }
  return T.merged();
}
function rambutanTemplate() {
  const T = new Batch({ chunk: false });
  T.cyl(0x6e4a2c, 0, 0, 0, 0.14, 0.24, 1.9, 6); T.link(0x6e4a2c, [0, 1.6, 0], [0.5, 2.5, 0.1], 0.13, 0.08, 5); T.link(0x6e4a2c, [0, 1.5, 0], [-0.55, 2.4, -0.2], 0.12, 0.07, 5);
  const blobs = [[0, 3.1, 0, 1.7, 1.25], [1.1, 2.7, 0.3, 1.2, 0.95], [-1.1, 2.8, -0.3, 1.25, 1.0], [0.2, 2.9, -1.1, 1.1, 0.9], [-0.1, 3.7, 0.3, 1.0, 0.85]];
  blobs.forEach(([x, y, z, rx, ry], i) => T.ball(i % 2 ? 0x2f8a3c : 0x3a9a45, x, y, z, rx, ry, rx, i < 3 ? 1 : 0, 0.06));
  const R = rng(3);
  for (let i = 0; i < 6; i++) { const a = R() * 6.28, y = 2.4 + R() * 1.6, r = 1.45 + R() * 0.1; T.ball(0xd8303a, Math.cos(a) * r * 0.85, y, Math.sin(a) * r * 0.85, 0.13, 0.13, 0.13, 0, 0); }
  return T.merged();
}
function bushTemplate() {
  const T = new Batch({ chunk: false });
  T.ball(0x3f9a46, 0, 0.45, 0, 0.8, 0.6, 0.75, 0, 0.06); T.ball(0x4aa84e, 0.55, 0.35, 0.2, 0.55, 0.45, 0.55, 0, 0.06); T.ball(0x358a3e, -0.5, 0.3, -0.2, 0.55, 0.42, 0.5, 0, 0.06);
  return T.merged();
}
function flowerTemplate(col) {
  const T = new Batch({ chunk: false });
  T.cyl(0x4aa84e, 0, 0, 0, 0.02, 0.025, 0.32, 3); T.ball(col, 0, 0.36, 0, 0.1, 0.07, 0.1, 0, 0); T.ball(0xffd84a, 0, 0.4, 0, 0.045, 0.045, 0.045, 0, 0);
  T.ball(0x4aa84e, 0.07, 0.12, 0, 0.06, 0.02, 0.03, 0, 0);
  return T.merged();
}
function tuftTemplate() {
  // 5 single-triangle blades (double-sided material), vertex coloured
  const pos = [], col = [], nor = [], c = new THREE.Color();
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26, h = 0.3 + (i % 2) * 0.16, ca = Math.cos(a), sa = Math.sin(a), tx = -sa * 0.05, tz = ca * 0.05, lean = 0.12;
    pos.push(ca * 0.04 - tx, 0, sa * 0.04 - tz, ca * 0.04 + tx, 0, sa * 0.04 + tz, ca * (0.04 + lean), h, sa * (0.04 + lean));
    c.set(i % 2 ? 0x6fb84c : 0x84cb58); for (let k = 0; k < 2; k++) col.push(c.r * 0.75, c.g * 0.75, c.b * 0.75); col.push(c.r, c.g, c.b);
    for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

export function buildNature(W, scene) {
  const R = W.rand, { PLACES, RUMAH, ROADS } = W.anchors, rects = W.roadRects;
  const inRoad = (x, z, m) => rects.some((r) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m);
  const mats = (extra) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, ...extra });
  const palmMat = windify(mats({ side: THREE.DoubleSide }), { start: 2.5, k: 0.032, pow: 1.4 });
  const tuftMat = windify(mats({ side: THREE.DoubleSide }), { start: 0.0, k: 0.22, pow: 1.2 });
  const palmG = palmTemplate(R), ramG = rambutanTemplate(), bushG = bushTemplate(), tuftG = tuftTemplate();
  const inst = (geo, mat, list, cast = true) => {
    const cells = new Map();
    for (const mt of list) { const k = Math.floor(mt.elements[12] / 64) + ',' + Math.floor(mt.elements[14] / 64); (cells.get(k) ?? cells.set(k, []).get(k)).push(mt); }
    for (const arr of cells.values()) {
      const m = new THREE.InstancedMesh(geo, mat, arr.length);
      arr.forEach((mt, i) => m.setMatrixAt(i, mt)); m.castShadow = cast; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); scene.add(m);
    }
  };
  const palms = [], rams = [], bushes = [], tufts = [], flowers = { 0xe8453c: [], 0xffd23f: [], 0xff8fb8: [], 0xffffff: [] };
  const M = (x, z, s, ry, sy = s) => compose(x, 0, z, s, sy, s, ry).clone();
  const placed = [];
  const spaced = (x, z, d) => placed.every((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 > d * d);
  const addPalm = (x, z, s = 0.85 + R() * 0.45) => { palms.push(M(x, z, s, R() * 6.28)); W.collide(x, 0, z, 0.5 * s, 4, 0.5 * s); placed.push([x, z]); };
  const addRam = (x, z, s = 0.85 + R() * 0.35) => { rams.push(M(x, z, s, R() * 6.28)); W.collide(x, 0, z, 0.55 * s, 4, 0.55 * s); placed.push([x, z]); };
  const addBush = (x, z, s = 0.7 + R() * 0.7) => { bushes.push(M(x, z, s, R() * 6.28, s * (0.8 + R() * 0.4))); placed.push([x, z]); };
  const addTree = (x, z) => { const r = R(); if (r < 0.55) addPalm(x, z); else if (r < 0.8) addRam(x, z); else addBush(x, z); };
  const flower = (x, z) => { const k = Object.keys(flowers)[Math.floor(R() * 4)]; flowers[k].push(M(x, z, 0.8 + R() * 0.5, R() * 6.28)); };
  const free = (x, z, m = 0.8) => !W.blocked(x, z, m) && spaced(x, z, 2.2);

  // 1. verge rows along every road
  rects.forEach((r) => {
    const L = r.horiz ? r.x1 - r.x0 : r.z1 - r.z0, off = r.w / 2 + 2.6;
    for (let t = 6 + R() * 4; t < L - 4; t += 9 + R() * 6) for (const sgn of [-1, 1]) {
      if (R() < 0.35) continue;
      const u = (r.horiz ? r.x0 : r.z0) + t, x = r.horiz ? u : r.cx + sgn * off, z = r.horiz ? r.cz + sgn * off : u;
      if (Math.abs(x) > 154 || Math.abs(z) > 154) continue;
      const blocked = W.keep.some((k) => !k.road && x > k.x0 - 0.8 && x < k.x1 + 0.8 && z > k.z0 - 0.8 && z < k.z1 + 0.8) || rects.some((o) => o !== r && x > o.x0 - 1.4 && x < o.x1 + 1.4 && z > o.z0 - 1.4 && z < o.z1 + 1.4);
      if (blocked || !spaced(x, z, 3)) continue;
      addTree(x, z);
    }
  });
  // 2. perimeter belt (hides the map edge)
  for (let i = 0; i < 200; i++) {
    const edge = R() * 4 | 0, a = 136 + R() * 22, b = (R() - 0.5) * 320;
    const x = edge < 2 ? (edge ? a : -a) : b, z = edge < 2 ? b : (edge === 2 ? a : -a);
    if (!free(x, z, 0.6)) continue; const r = R(); if (r < 0.5) addPalm(x, z, 1 + R() * 0.5); else if (r < 0.75) addRam(x, z, 1 + R() * 0.3); else addBush(x, z, 1 + R());
  }
  // 3. meadow trees and bushes
  for (let i = 0; i < 700 && placed.length < 230; i++) { const x = (R() - 0.5) * 300, z = (R() - 0.5) * 300; if (free(x, z, 2.5)) addTree(x, z); }
  for (let i = 0; i < 200; i++) { const x = (R() - 0.5) * 300, z = (R() - 0.5) * 300; if (!W.blocked(x, z, 1.2)) addBush(x, z); }
  // 4. lakeside + houses + masjid garden (targeted)
  const lc = PLACES.tasik.c;
  for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.28, x = lc[0] + Math.cos(a) * (24 + R() * 3), z = lc[1] + Math.sin(a) * (17 + R() * 3); if (!inRoad(x, z, 1) && spaced(x, z, 2)) (i % 3 ? addPalm : addRam)(x, z); }
  for (const r of RUMAH) { for (const dx of [-8, 8]) { const x = r.c[0] + dx, z = r.c[1] + 2 + R() * 5; if (spaced(x, z, 2)) (R() < 0.5 ? addRam : addPalm)(x, z); } addBush(r.c[0] - 6.2, r.door[1] - 1.2, 0.6); addBush(r.c[0] + 6.2, r.door[1] - 1.2, 0.6); }
  for (const [k, p] of Object.entries(PLACES)) { // flower beds either side of each door
    if (k === 'tasik' || k === 'padang') continue;
    const ds = doorSide(p), tx = -ds.n[1], tz = ds.n[0]; // tangent along the wall
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      const o = 2.6 + R() * 1.8, x = p.door[0] + tx * s * o + ds.n[0] * (0.2 + R() * 0.7), z = p.door[1] + tz * s * o + ds.n[1] * (0.2 + R() * 0.7);
      if (!inRoad(x, z, 0.3)) flower(x, z);
    }
  }
  // 5. flower patches + grass tufts
  for (let c = 0; c < 70; c++) { const cx = (R() - 0.5) * 300, cz = (R() - 0.5) * 300; if (W.blocked(cx, cz, 0.5)) continue; for (let i = 0; i < 7; i++) flower(cx + (R() - 0.5) * 3.2, cz + (R() - 0.5) * 3.2); }
  for (let i = 0; i < 4200; i++) { const x = (R() - 0.5) * 316, z = (R() - 0.5) * 316; if (W.blocked(x, z, -0.2)) continue; tufts.push(M(x, z, 0.8 + R() * 0.8, R() * 6.28)); }
  // dense tufts around the lake bank
  for (let i = 0; i < 200; i++) { const a = R() * 6.28, x = lc[0] + Math.cos(a) * (17.5 + R() * 3), z = lc[1] + Math.sin(a) * (12.5 + R() * 3); if (!inRoad(x, z, 0)) tufts.push(M(x, z, 1 + R() * 0.8, R() * 6.28)); }

  inst(palmG, palmMat, palms); inst(ramG, mats(), rams); inst(bushG, mats(), bushes);
  inst(tuftG, tuftMat, tufts, false);
  const fm = mats({ side: THREE.DoubleSide });
  for (const [c, list] of Object.entries(flowers)) { const g = flowerTemplate(+c); inst(g, fm, list, false); }

  // 6. street lamps along the roads + a few benches / bins
  rects.forEach((r) => {
    const L = r.horiz ? r.x1 - r.x0 : r.z1 - r.z0, off = r.w / 2 + 0.95;
    let side = 1;
    for (let t = 9; t < L - 3; t += 21) {
      side = -side; const u = (r.horiz ? r.x0 : r.z0) + t;
      const x = r.horiz ? u : r.cx + side * off, z = r.horiz ? r.cz + side * off : u;
      if (Math.abs(x) > 150 || Math.abs(z) > 150) continue;
      if (rects.some((o) => o !== r && x > o.x0 - 1.2 && x < o.x1 + 1.2 && z > o.z0 - 1.2 && z < o.z1 + 1.2)) continue;
      if (W.keep.some((k) => !k.road && !k.lake && x > k.x0 + 1.5 && x < k.x1 - 1.5 && z > k.z0 + 1.5 && z < k.z1 - 1.5)) continue;
      lamp(W, x, z, r.horiz ? 0 : -side, r.horiz ? -side : 0);
    }
  });
  for (const [x, z, ry] of [[-14, 19.4, 0], [30, 19.4, 0], [8, 28.8, Math.PI], [-60, 28.8, Math.PI], [4.8, -20, Math.PI / 2], [-48.6, 70, -Math.PI / 2]]) bench(W, x, z, ry);
  bin(W, -20.5, 19.4); bin(W, 12, 19.4); bin(W, 54, 19.4);

  W.natureUpdate = (t) => { wind.value = t; };
}
