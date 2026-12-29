// Painted ground (one texture for the whole map: colour in rgb, "grass may grow here" in a) and a field of grass tufts that follows
// the player: every tuft wraps around them in the vertex shader, so one draw call looks like a meadow without end.
import * as THREE from 'three';
import { time, walker } from './mats.js';
import { smooth, lerp, rng } from './util.js';

const SIZE = 320, RES = 640;
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), u = smooth(0, 1, x - xi), v = smooth(0, 1, z - zi); return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v); }

export function buildGround(W, scene) {
  // distance (in texels, capped) to anything built: grass stops there and the soil shows a little
  const built = new Uint8Array(RES * RES), k = RES / SIZE, rect = (x0, z0, x1, z1) => { for (let j = Math.max(0, Math.floor((z0 + 160) * k)); j < Math.min(RES, Math.ceil((z1 + 160) * k)); j++) built.fill(1, j * RES + Math.max(0, Math.floor((x0 + 160) * k)), j * RES + Math.min(RES, Math.ceil((x1 + 160) * k))); };
  for (const q of W.keep) if (q.road) rect(q.x0 + 0.6, q.z0 + 0.6, q.x1 - 0.6, q.z1 - 0.6); else if (q.path) rect(q.x0 + 0.4, q.z0 + 0.4, q.x1 - 0.4, q.z1 - 0.4);
  for (const b of W.colliders) if ((b.max.x - b.min.x) * (b.max.z - b.min.z) > 0.8 && (b.max.x - b.min.x) < 60) rect(b.min.x - 0.1, b.min.z - 0.1, b.max.x + 0.1, b.max.z + 0.1);
  for (const S of W.shells) rect(S.rect.x0, S.rect.z0, S.rect.x1, S.rect.z1);
  for (const [key, p] of Object.entries(W.anchors.PLACES)) if (key !== 'tasik') rect(p.c[0] - p.size[0] / 2, p.c[1] - p.size[1] / 2, p.c[0] + p.size[0] / 2, p.c[1] + p.size[1] / 2);
  for (const c of W.court ?? []) rect(...c);
  const [lx, lz] = W.anchors.PLACES.tasik.c;
  const near = (i, j, r) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (built[Math.min(RES - 1, Math.max(0, j + b)) * RES + Math.min(RES - 1, Math.max(0, i + a))]) return true; return false; };
  const px = new Uint8Array(RES * RES * 4), A = [98, 178, 72], B = [146, 210, 92], C = [70, 152, 66], S = [176, 172, 104], FL = [196, 214, 96];
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
    const x = (i + 0.5) / k - 160, z = (j + 0.5) / k - 160, o = (j * RES + i) * 4;
    const n = noise(x * 0.045, z * 0.045) * 0.65 + noise(x * 0.16 + 9, z * 0.16) * 0.35, m = noise(x * 0.9, z * 0.9);
    const hi = smooth(0.45, 0.8, n), lo = smooth(0.45, 0.2, n), dry = smooth(0.72, 0.9, noise(x * 0.07 + 40, z * 0.07 + 11)) * 0.5;
    const lake = Math.hypot((x - lx) / 17.4, (z - lz) / 12.4) < 1, edge = lake || (built[j * RES + i] ? true : near(i, j, 1)), soft = edge ? 0.28 : near(i, j, 2) ? 0.14 : 0;
    for (let c = 0; c < 3; c++) px[o + c] = Math.min(255, lerp(lerp(lerp(lerp(A[c], B[c], hi), C[c], lo * 0.8), FL[c], dry), S[c], soft) * (0.955 + m * 0.09));
    px[o + 3] = edge ? 0 : 255 * (0.55 + 0.45 * smooth(0.25, 0.6, noise(x * 0.12 + 5, z * 0.12 + 7)));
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
