// Painted ground (one texture for the whole map: colour in rgb, "grass may grow here" in a) and a field of grass tufts that follows
// the player: every tuft wraps around them in the vertex shader, so one draw call looks like a meadow without end.
import * as THREE from 'three';
import { time, walker } from './mats.js';
import { smooth, lerp, rng } from './util.js';
import { berturap } from './terrain.js';

const SIZE = 320, RES = 1024;
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), u = smooth(0, 1, x - xi), v = smooth(0, 1, z - zi); return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v); }
/** distance to the nearest marked texel, in texels, capped at 12 (two sweeps) */
function field(mark) {
  const d = new Float32Array(RES * RES); for (let i = 0; i < d.length; i++) d[i] = mark[i] ? 0 : 12;
  const pull = (o, p, c) => { const v = d[p] + c; if (v < d[o]) d[o] = v; };
  for (let j = 1; j < RES - 1; j++) for (let i = 1, o = j * RES + 1; i < RES - 1; i++, o++) { pull(o, o - 1, 1); pull(o, o - RES, 1); pull(o, o - RES - 1, 1.414); pull(o, o - RES + 1, 1.414); }
  for (let j = RES - 2; j > 0; j--) for (let i = RES - 2, o = j * RES + i; i > 0; i--, o--) { pull(o, o + 1, 1); pull(o, o + RES, 1); pull(o, o + RES + 1, 1.414); pull(o, o + RES - 1, 1.414); }
  return d;
}
/** short cuts worn into the grass by many feet: lines of points, and the ring where the children play tag */
const WORN = [[[-18.6, 10.5], [-11, 15.5], [-3.4, 15]], [[23.6, 11], [35, 13.5], [47.2, 11]], [[3.4, 29], [13, 32], [20.6, 35]], [[-60.6, -12], [-56, 2], [-54.8, 12]], [[-44, 49.6], [-48, 60], [-49.3, 74]], [[3.4, -8], [9, -22], [11, -32]], [[-29, 38], [-14, 46], [-14, 57]]], RING = [-14, 64, 7];

export function buildGround(W, scene) {
  // what stands on the ground: paving, then walls and furniture. The soil shows beside both, and it is darker at the foot of a wall
  const k = RES / SIZE, paved = new Uint8Array(RES * RES), solid = new Uint8Array(RES * RES), rect = (to, x0, z0, x1, z1) => { for (let j = Math.max(0, Math.round((z0 + 160) * k)); j < Math.min(RES, Math.round((z1 + 160) * k)); j++) to.fill(1, j * RES + Math.max(0, Math.round((x0 + 160) * k)), j * RES + Math.max(0, Math.min(RES, Math.round((x1 + 160) * k)))); };
  for (const q of W.keep) if (q.road) rect(paved, q.x0 + 0.6, q.z0 + 0.6, q.x1 - 0.6, q.z1 - 0.6); else if (q.path) rect(paved, q.x0 + 0.4, q.z0 + 0.4, q.x1 - 0.4, q.z1 - 0.4);
  for (const b of W.colliders) if (b.min.y < 0.2 && b.max.y > 0.5 && (b.max.x - b.min.x) * (b.max.z - b.min.z) > 0.8 && (b.max.x - b.min.x) < 60 && !(b.min.x < -90 && Math.abs(b.min.z - 62) < 16)) rect(solid, b.min.x, b.min.z, b.max.x, b.max.z);
  for (const S of W.shells) rect(S.open ? paved : solid, S.rect.x0, S.rect.z0, S.rect.x1, S.rect.z1);
  for (const [key, p] of Object.entries(W.anchors.PLACES)) if (key === 'padang' || key === 'masjid') rect(paved, p.c[0] - p.size[0] / 2, p.c[1] - p.size[1] / 2, p.c[0] + p.size[0] / 2, p.c[1] + p.size[1] / 2);
  for (const c of W.court ?? []) rect(paved, ...c);
  const dp = field(paved), ds = field(solid), [lx, lz] = W.anchors.PLACES.tasik.c;
  const worn = new Float32Array(RES * RES), wear = (cx, cz, r, f) => { for (let j = Math.floor((cz - r + 160) * k); j <= (cz + r + 160) * k; j++) for (let i = Math.floor((cx - r + 160) * k); i <= (cx + r + 160) * k; i++) { const v = f((i + 0.5) / k - 160, (j + 0.5) / k - 160), o = j * RES + i; if (v > worn[o]) worn[o] = v; } };
  for (const l of WORN) for (let s = 0; s + 1 < l.length; s++) { const [a, b] = [l[s], l[s + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t <= L; t += 0.35) { const x = a[0] + (b[0] - a[0]) * t / L, z = a[1] + (b[1] - a[1]) * t / L + Math.sin(t * 0.5) * 0.35; wear(x, z, 1.1, (p, q) => smooth(1.0, 0.3, Math.hypot(p - x, q - z))); } }
  wear(RING[0], RING[1], RING[2] + 1.3, (p, q) => 0.8 * smooth(1.1, 0.2, Math.abs(Math.hypot(p - RING[0], q - RING[1]) - RING[2])));
  // slow noises at a quarter of the size, read back smoothly
  const Q = RES / 4 + 2, slow = (sc, a, b) => { const t = new Float32Array(Q * Q); for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) t[j * Q + i] = noise((i * 4 / k - 160) * sc + a, (j * 4 / k - 160) * sc + b); return (i, j) => { const x = i / 4, y = j / 4, xi = x | 0, yi = y | 0, u = x - xi, v = y - yi, o = yi * Q + xi; return (t[o] * (1 - u) + t[o + 1] * u) * (1 - v) + (t[o + Q] * (1 - u) + t[o + Q + 1] * u) * v; }; };
  const n1 = slow(0.045, 0, 0), n2 = slow(0.16, 9, 0), n3 = slow(0.07, 40, 11), n4 = slow(0.12, 5, 7), n5 = slow(0.75, 3, 21), fine = new Float32Array(4096); const FR = rng(31); for (let i = 0; i < 4096; i++) fine[i] = FR();
  const px = new Uint8Array(RES * RES * 4), A = [104, 182, 76], B = [150, 212, 96], C = [78, 158, 70], SAND = [206, 186, 128], SOIL = [150, 122, 82], FL = [198, 214, 100];
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
    const p = j * RES + i, o = p * 4, x = (i + 0.5) / k - 160, z = (j + 0.5) / k - 160, n = n1(i, j) * 0.65 + n2(i, j) * 0.35, e = n5(i, j), f = fine[(i * 7 + j * 131 + ((i * j) >> 3)) & 4095];
    const hi = smooth(0.45, 0.8, n), lo = smooth(0.45, 0.2, n) * 0.8, dry = smooth(0.72, 0.9, n3(i, j)) * 0.5, a = dp[p] / k, b = ds[p] / k;
    const lake = Math.abs(x - lx) < 24 && Math.hypot((x - lx) / 17.6, (z - lz) / 12.6), shore = lake ? smooth(1.09, 1.0, lake + (e - 0.5) * 0.08) : 0, sand = Math.max(smooth(0.75, 0.1, a - (e - 0.35) * 0.9) * 0.85, shore, worn[p] * smooth(0.12, 0.5, e + worn[p] * 0.35) * 0.8), soil = smooth(0.95, 0.15, b - (e - 0.4) * 0.6) * 0.75, ao = 1 - 0.34 * smooth(1.3, 0, b) ** 1.5;
    for (let c = 0; c < 3; c++) { let v = A[c] + (B[c] - A[c]) * hi; v += (C[c] - v) * lo; v += (FL[c] - v) * dry; v += (SAND[c] - v) * sand; v += (SOIL[c] - v) * soil; px[o + c] = Math.min(255, v * ao * (0.955 + f * 0.05 + e * 0.05)); }
    px[o + 3] = a < 0.3 || b < 0.35 || lake && lake < 1.02 || berturap(x, z) ? 0 : 255 * Math.max(0, 1 - Math.max(sand, soil) * 1.5) * (0.55 + 0.45 * smooth(0.25, 0.6, n4(i, j)));
  }
  const tex = new THREE.DataTexture(px, RES, RES, THREE.RGBAFormat); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;

  const geo = new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex })); ground.material.map.premultiplyAlpha = false; ground.receiveShadow = true; scene.add(ground);

  // ---- grass field
  const COUNT = innerWidth < 900 || matchMedia('(pointer: coarse)').matches ? 4500 : 11000, L = 46, R = rng(77);
  const pos = [], nor = []; // three bent blades per tuft, two triangles... kept to one each: the count does the work
  for (let b = 0; b < 4; b++) { const a = b * 1.7 + 0.4, ca = Math.cos(a), sa = Math.sin(a), h = [0.34, 0.26, 0.38, 0.22][b], w = 0.045, r = 0.07; pos.push(ca * r - sa * w, 0, sa * r + ca * w, ca * r + sa * w, 0, sa * r - ca * w, ca * (r + 0.11), h, sa * (r + 0.11)); for (let q = 0; q < 3; q++) nor.push(0, 1, 0); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const at = new Float32Array(COUNT * 4); for (let i = 0; i < COUNT; i++) at.set([R() * L, R() * L, R() * Math.PI * 2, 0.7 + R() * 0.75], i * 4);
  g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = COUNT;
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time; s.uniforms.uWalker = walker; s.uniforms.uMap = { value: tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 at; uniform float uTime; uniform vec3 uWalker; uniform sampler2D uMap; varying vec3 vTint;')
      .replace('#include <begin_vertex>', `
        vec2 c = at.xy + floor((uWalker.xz - at.xy) / ${L.toFixed(1)} + 0.5) * ${L.toFixed(1)};
        vec4 gm = texture2D(uMap, c / ${SIZE}.0 + 0.5);
        float away = length(c - uWalker.xz), sc = at.w * smoothstep(0.4, 0.7, gm.a) * smoothstep(${(L / 2).toFixed(1)}, ${(L / 2 - 7).toFixed(1)}, away);
        if (abs(c.x) > 158.0 || abs(c.y) > 158.0) sc = 0.0;
        float cs = cos(at.z), sn = sin(at.z); vec3 transformed = vec3(position.x * cs - position.z * sn, position.y, position.x * sn + position.z * cs) * sc;
        float bend = position.y * sc * 1.1, wave = sin(uTime * 1.7 + c.x * 0.35 + c.y * 0.22) + 0.5 * sin(uTime * 3.1 + c.x * 0.9);
        transformed.x += wave * bend * 0.22; transformed.z += wave * bend * 0.12;
        vec2 aw = c - uWalker.xz; transformed.xz += aw / max(away, 0.05) * smoothstep(0.75, 0.1, away) * bend * 0.9;
        transformed.xz += c; vTint = gm.rgb * mix(0.86, 1.32, clamp(position.y * 2.9, 0.0, 1.0));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); // blades light like the ground, on both sides
  };
  const grass = new THREE.Mesh(g, mat); grass.frustumCulled = false; grass.receiveShadow = true; scene.add(grass);
  return { ground, grass, tex };
}
