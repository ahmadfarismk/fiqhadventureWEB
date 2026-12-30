// Water you can see. wetSkin(avatar): the washable skin (vertices tagged by `part`) gets a wet film that a hand paints on, with running drops, shine and a soft shimmer
// where it is still dry. createAir(scene): the tap stream, splashes, water in the hands, ripples, puddles and footprints, in three draw calls.
import * as THREE from 'three';
import { PART } from './avatar.js';
import { time } from '../world/mats.js';

const FINE = { [PART.muka]: 0.019, [PART.tangan_r]: 0.015, [PART.tangan_l]: 0.015, [PART.kepala]: 0.026, [PART.kaki_r]: 0.014, [PART.kaki_l]: 0.014 };  // longest edge (m), so water has a smooth border on any avatar mesh
/** a copy of the geometry whose washable triangles are cut fine; new points lie on the smooth surface (Phong tessellation), bone weights are blended */
function refine(src) {
  const names = Object.keys(src.attributes), A = {}; for (const n of names) { const a = src.attributes[n], d = []; for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) d.push(a.getComponent(i, c)); A[n] = { d, s: a.itemSize, a }; }
  const P = A.position.d, N = A.normal.d, part = A.part.d, SI = A.skinIndex.d, SW = A.skinWeight.d; let tri = src.index ? [...src.index.array] : Array.from({ length: P.length / 3 }, (_, i) => i), mids;
  const len = (i, j) => Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
  const mid = (i, j) => {
    const key = i < j ? i * 1e6 + j : j * 1e6 + i; let m = mids.get(key); if (m != null) return m; m = P.length / 3;
    for (const n of names) if (n !== 'skinIndex' && n !== 'skinWeight') { const { d, s } = A[n]; for (let c = 0; c < s; c++) d.push((d[i * s + c] + d[j * s + c]) / 2); }
    const w = new Map(); for (const e of [i, j]) for (let c = 0; c < 4; c++) if (SW[e * 4 + c]) w.set(SI[e * 4 + c], (w.get(SI[e * 4 + c]) ?? 0) + SW[e * 4 + c] / 2);
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, b) => a + b[1], 0) || 1; for (let c = 0; c < 4; c++) { SI.push(top[c]?.[0] ?? 0); SW.push((top[c]?.[1] ?? 0) / sum); }
    const l = Math.hypot(N[m * 3], N[m * 3 + 1], N[m * 3 + 2]) || 1; let f = [0, 0, 0]; for (const e of [i, j]) { let h = 0; for (let c = 0; c < 3; c++) h += (P[m * 3 + c] - P[e * 3 + c]) * N[e * 3 + c]; for (let c = 0; c < 3; c++) f[c] -= h * N[e * 3 + c] / 2; }
    for (let c = 0; c < 3; c++) { N[m * 3 + c] /= l; P[m * 3 + c] += f[c] * 0.75; } mids.set(key, m); return m;
  };
  for (let pass = 0; pass < 4; pass++) {
    const out = []; let cut = false; mids = new Map();
    for (let q = 0; q < tri.length; q += 3) {
      let a = tri[q], b = tri[q + 1], c = tri[q + 2]; const lim = part[a] && part[a] === part[b] && part[a] === part[c] ? FINE[Math.round(part[a])] ?? 9 : 9;
      let ab = len(a, b) > lim, bc = len(b, c) > lim, ca = len(c, a) > lim; const n = ab + bc + ca; if (!n) { out.push(a, b, c); continue; } cut = true;
      if (n === 3) { const x = mid(a, b), y = mid(b, c), z = mid(c, a); out.push(a, x, z, x, b, y, z, y, c, x, y, z); continue; }
      while (!(n === 1 ? ab : ab && bc)) { [a, b, c] = [b, c, a]; [ab, bc, ca] = [bc, ca, ab]; }
      const x = mid(a, b); if (n === 1) out.push(a, x, c, x, b, c); else { const y = mid(b, c); out.push(x, b, y, a, x, y, a, y, c); }
    }
    tri = out; if (!cut) break;
  }
  const g = new THREE.BufferGeometry(); g.setIndex(tri); for (const n of names) { const { d, s, a } = A[n], C = a.array.constructor, k = a.normalized && C === Uint8Array ? 255 : 1; g.setAttribute(n, new THREE.BufferAttribute(C.from(d, (v) => (k > 1 ? Math.round(v * k) : v)), s, a.normalized)); }
  return g;
}

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), M = new THREE.Matrix4();
export function wetSkin(avatar) {
  const mesh = avatar.mesh, base = mesh.material, uGl = { value: new THREE.Vector2(0, 0) }, uL = { value: 1 }, uNeed = { value: new THREE.Vector2() };  // (which part, how strongly the dry places shimmer)
  // air = (wet now, damp from before, still needed, cloth)
  const mat = base.clone(); mat.onBeforeCompile = (s, r) => {
    base.onBeforeCompile(s, r); Object.assign(s.uniforms, { uTime: time, uGl, uL, uNeed });
    s.vertexShader = 'attribute vec4 air; attribute float part; varying vec4 vAir; varying vec3 vSkin, vAt; varying float vPart;\n' + s.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvAir = air; vSkin = position; vPart = part; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = 'uniform float uTime, uL; uniform vec2 uGl, uNeed; varying vec4 vAir; varying vec3 vSkin, vAt; varying float vPart;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
    if (vPart > 0.5) {
      vec3 Nw = normalize(vNormal), Vw = normalize(vViewPosition); float skin = 1.0 - vAir.w;
      float edge = sin(vSkin.x * 95.0) * sin(vSkin.y * 83.0 + 1.7) * sin(vSkin.z * 101.0), wet = smoothstep(0.3, 0.62, vAir.x + edge * 0.16), film = max(wet, vAir.y * 0.6) * skin;
      float u = vPart > 1.5 && vPart < 3.5 ? vSkin.y : vPart > 4.5 ? vSkin.z : atan(vSkin.x, vSkin.z) * 0.2;
      float lane = floor(u / 0.021), h = fract(sin(lane * 91.7) * 437.5), f = (fract(u / 0.021) - 0.5) * 0.021, v = fract(vAt.y * 5.0 + uTime * (0.35 + h * 0.5) + h * 7.0), dy = (v - 0.15) / 5.0;
      float bead = step(0.35, h) * smoothstep(0.0062, 0.0035, length(vec2(f, dy * 0.75))), tail = step(0.35, h) * smoothstep(0.0028, 0.0005, abs(f)) * smoothstep(0.15, 0.2, v) * smoothstep(0.75, 0.2, v); bead *= film; tail *= film;
      outgoingLight *= 1.0 - film * vec3(0.13, 0.18, 0.2);
      float sp = pow(max(dot(Nw, normalize(Vw + vec3(-0.35, 0.8, 0.35))), 0.0), 60.0), sheen = pow(max(dot(Nw, normalize(Vw + vec3(0.6, 0.5, 0.2))), 0.0), 9.0), fr = pow(1.0 - max(dot(Nw, Vw), 0.0), 3.0);
      outgoingLight += uL * (vec3(0.95, 0.98, 1.0) * (sp * 0.75 + sheen * 0.1) + vec3(0.55, 0.8, 0.95) * fr * 0.35) * film;
      outgoingLight += uL * vec3(0.6, 0.78, 0.86) * (bead * 0.42 + tail * 0.16) + uL * bead * smoothstep(0.0026, 0.0008, length(vec2(f + 0.0012, dy * 0.75 - 0.0014))) * 0.6;
      float dry = vAir.z * uNeed.y * step(abs(vPart - uNeed.x), 0.5) * (1.0 - wet), band = 0.5 + 0.5 * sin(uTime * 3.2 - vAt.y * 26.0 + vAt.x * 14.0); outgoingLight += dry * vec3(1.0, 0.82, 0.42) * (0.07 + 0.2 * band * band * band) * mix(0.6, 1.0, uL) * (abs(vPart - 4.0) < 0.5 && vAir.w < 0.5 ? 0.3 : 1.0);
      if (abs(vPart - uGl.x) < 0.5) { float g = smoothstep(0.09, 0.0, abs(vAt.y - uGl.y)); outgoingLight += (g + 0.16) * vec3(1.0, 0.88, 0.5) * 0.9 * uL * (abs(vPart - 4.0) < 0.5 && vAir.w < 0.5 ? 0.35 : 1.0); }
    }
    #include <opaque_fragment>`);
  }; mat.customProgramCacheKey = () => 'basah';
  let geo = null, air = null, part = 0, list = [], W = null, WN = null, need = 0, fill = false, fade = false, now = 0, out1 = [];

  function build() { // the avatar made a new mesh (look or sleeves changed): cut it again and start dry
    const old = mesh.geometry; geo = refine(old); old.dispose(); avatar.hi = mesh.geometry = geo; const n = geo.attributes.position.count; air = new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('air', air);
    const P = geo.attributes.position, T = geo.attributes.part, H = avatar.pts.head.position, dirs = [], face = []; list = [];
    for (let i = 0; i < n; i++) { const t = Math.round(T.getX(i)); if (!t) continue; (list[t] ??= []).push(i); if (t === PART.kepala) dirs.push(V.set(P.getX(i) - H.x, P.getY(i) - H.y, P.getZ(i) - H.z).normalize().toArray()); }
    // the face is what hair or tudung leaves free, in front of the ears
    for (const i of list[PART.muka] ?? []) { V.set(P.getX(i) - H.x, P.getY(i) - H.y, P.getZ(i) - H.z).normalize(); if (V.z > 0.12 && V.y > -0.72 && !dirs.some((d) => d[0] * V.x + d[1] * V.y + d[2] * V.z > 0.994)) { face.push(V.toArray()); air.setZ(i, 1); } }
    for (const t of [2, 3, 5, 6]) for (const i of list[t] ?? []) air.setZ(i, 1);
    const cloth = avatar.look.headwear === 'tudung';   // she wipes under the front edge, the tudung itself stays dry
    for (const i of list[PART.kepala] ?? []) { V.set(P.getX(i) - H.x, P.getY(i) - H.y, P.getZ(i) - H.z).normalize(); if (cloth) { air.setW(i, 1); if (V.y > 0.3 && face.some((d) => d[0] * V.x + d[1] * V.y + d[2] * V.z > 0.955)) air.setZ(i, 1); } else air.setZ(i, Math.max(0, Math.min(1, 0.5 + 3 * Math.min(V.y - 0.3, V.z - 0.12))));   /* as far back as a hand comes */ }
    // a double-sided shell may carry normals that point inwards: remember which parts to turn round
    const NN = geo.attributes.normal; out1 = list.map((l) => { V.set(0, 0, 0); for (const i of l) V.add(V2.fromBufferAttribute(P, i)); V.divideScalar(l.length); let s = 0; for (const i of l) { V2.fromBufferAttribute(P, i).sub(V); s += Math.sign(V2.x * NN.getX(i) + V2.y * NN.getY(i) + V2.z * NN.getZ(i)); } return s < 0 ? -1 : 1; });
  }
  /** skin the active part on the CPU: world positions and normals of its vertices */
  function pose() {
    const l = list[part]; if (!l) return; if (W?.length !== l.length * 3) { W = new Float32Array(l.length * 3); WN = new Float32Array(l.length * 3); }
    const P = geo.attributes.position.array, N = geo.attributes.normal.array, I = geo.attributes.skinIndex, Q = geo.attributes.skinWeight, B = mesh.skeleton.boneMatrices, sc = out1[part] / (M.fromArray(B, 0).getMaxScaleOnAxis() || 1);
    for (let k = 0; k < l.length; k++) {
      const i = l[k], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2]; let X = 0, Y = 0, Z = 0, nx = 0, ny = 0, nz = 0;
      for (let j = 0; j < 4; j++) { const w = Q.getComponent(i, j); if (!w) continue; const m = I.getComponent(i, j) * 16; X += w * (B[m] * x + B[m + 4] * y + B[m + 8] * z + B[m + 12]); Y += w * (B[m + 1] * x + B[m + 5] * y + B[m + 9] * z + B[m + 13]); Z += w * (B[m + 2] * x + B[m + 6] * y + B[m + 10] * z + B[m + 14]); nx += w * (B[m] * a + B[m + 4] * b + B[m + 8] * c); ny += w * (B[m + 1] * a + B[m + 5] * b + B[m + 9] * c); nz += w * (B[m + 2] * a + B[m + 6] * b + B[m + 10] * c); }
      W.set([X, Y, Z], k * 3); WN.set([nx * sc, ny * sc, nz * sc], k * 3);
    }
  }
  const eye = new THREE.Vector3(0, 0, -1), facing = (k) => WN[k] * eye.x + WN[k + 1] * eye.y + WN[k + 2] * eye.z < -0.2;
  const out = { p: new THREE.Vector3(), n: new THREE.Vector3(), miss: 0, i: -1 };
  const touch = () => { air.needsUpdate = true; };
  return {
    light: uL,
    on() { mesh.material = mat; build(); }, off() { mesh.material = base; part = 0; geo = null; },
    /** wash this part now: it counts from dry */
    begin(p) { part = p; uNeed.value.set(p, 0); now = 0; fill = fade = false; need = 0; for (const i of list[p] ?? []) { air.setX(i, 0); if (air.getZ(i) > 0.5) need++; } touch(); pose(); },
    /** the next repetition: what was wet stays damp */
    again() { for (const i of list[part]) air.setY(i, Math.max(air.getY(i), air.getX(i))); fade = true; fill = false; touch(); },
    /** share that is wet, of what can be seen from here (the far side counts too, but only up to 60%: nobody can rub what the camera hides) */
    get wet() { let s = 0, seen = 0; const l = list[part] ?? []; for (let k = 0; k < l.length; k++) { if (air.getZ(l[k]) < 0.5) continue; const on = air.getX(l[k]) > 0.5; if (on) s++; if (on || facing(k * 3)) seen++; } return need ? Math.min(s / (seen || 1), s / need / 0.6) : 1; },
    finish() { fill = true; }, end() { if (part) for (const i of list[part]) { air.setY(i, Math.max(air.getY(i), air.getX(i))); } fade = true; now = 0; }, set need(v) { now = v; },
    /** the point of the part under (or nearest to) a ray: { p, n, miss } */
    hit(o, d) {
      eye.copy(d);       let best = 1e9; out.i = -1; for (let k = 0; k < (W?.length ?? 0); k += 3) { if (!facing(k) || air.getZ(list[part][k / 3]) < 0.5) continue; const x = W[k] - o.x, y = W[k + 1] - o.y, z = W[k + 2] - o.z, t = x * d.x + y * d.y + z * d.z, q = Math.sqrt(Math.max(0, x * x + y * y + z * z - t * t)), s = Math.max(0, q - 0.012) * 12 + t; if (s < best) { best = s; out.i = k; out.miss = q; } }
      if (out.i < 0) return null; out.p.fromArray(W, out.i); out.n.fromArray(WN, out.i).normalize(); return out;
    },
    /** a wet hand on the skin at world point p */
    brush(p, r) { const l = list[part]; if (fade) { fade = false; for (const i of l) air.setX(i, 0); } let n = 0; for (let k = 0; k < l.length; k++) { const x = W[k * 3] - p.x, y = W[k * 3 + 1] - p.y, z = W[k * 3 + 2] - p.z, q = Math.sqrt(x * x + y * y + z * z); if (q > r) continue; const v = Math.min(1, (1 - q / r) * 2.6), i = l[k]; if (v > air.getX(i)) { if (v > 0.5 && air.getX(i) <= 0.5) n++; air.setX(i, v); } } touch(); return n; },
    /** the dry spot to go to next (nearest to p), in world space; null when all is wet */
    dry(p, to = V) { let best = 1e9, b = -1; const l = list[part] ?? []; for (let k = 0; k < l.length; k++) { if (air.getX(l[k]) > 0.5 || air.getZ(l[k]) < 0.5 || !facing(k * 3)) continue; const q = Math.hypot(W[k * 3] - p.x, W[k * 3 + 1] - p.y, W[k * 3 + 2] - p.z); if (q < best) { best = q; b = k * 3; } } return b < 0 ? null : to.fromArray(W, b); },
    /** a random wet point (drips fall from the low ones) */
    drip(to) { const l = list[part]; if (!l || !W) return null; let b = -1; for (let q = 0; q < 6; q++) { const k = Math.random() * l.length | 0; if (Math.max(air.getX(l[k]), air.getY(l[k]) * 0.7) > 0.5 && (b < 0 || W[k * 3 + 1] < W[b * 3 + 1])) b = k; } return b < 0 ? null : to.fromArray(W, b * 3); },
    centre(to) { to.set(0, 0, 0); let n = 0; const l = list[part] ?? []; for (let k = 0; k < l.length; k++) if (air.getZ(l[k]) > 0.5) { to.x += W[k * 3]; to.y += W[k * 3 + 1]; to.z += W[k * 3 + 2]; n++; } return to.multiplyScalar(1 / (n || 1)); },
    /** a bright band runs down the part; y = world height, p = 0 stops it */
    glint(p, y = 0) { uGl.value.set(p, y); },
    update(dt) {
      if (geo && mesh.geometry !== geo) { const p = part; build(); if (p) this.begin(p); }
      if (!geo) return; uNeed.value.y += (now - uNeed.value.y) * Math.min(1, dt * 7); if (!part) return; pose();
      if (fill || fade) { let left = false; for (const i of list[part]) { const v = air.getX(i), w = fill ? Math.min(1, v + dt * 4) : Math.max(0, v - dt * 3); if (w !== v && (!fill || air.getZ(i) > 0.5)) { air.setX(i, w); left = true; } } if (!left) fade = false; touch(); }
    },
    dispose() { mat.dispose(); },
  };
}

// ---- free water. One glassy material for the stream and for the drops (instanced), one for the flat marks on the ground.
const GLASS = `vec3 N = normalize(vN), Vv = normalize(vV); float fr = pow(1.0 - abs(dot(N, Vv)), 2.0), sp = pow(max(dot(N, normalize(Vv + vec3(-0.35, 0.8, 0.35))), 0.0), 40.0);`;
export function createAir(scene) {
  const uL = { value: 1 }, uA = { value: 0 }, uB = { value: 0 }, uO = { value: new THREE.Vector3() };
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 28, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: time, uL, uA, uB, uO },
    vertexShader: `uniform float uTime, uA, uB; uniform vec3 uO; varying vec3 vN, vV; varying vec2 vU; void main(){ float d = mix(uA, uB, 1.0 - uv.y), a = uv.x * 6.2832; vec3 c = uO + vec3(sin(d * 24.0 - uTime * 19.0) * 0.0022 * min(d * 4.0, 1.0), -d, -0.012 * (1.0 - exp(-d * 14.0)));
      float r = 0.0145 / sqrt(1.0 + d * 3.2) * (1.0 + 0.16 * sin(d * 70.0 - uTime * 42.0) * min(d * 5.0, 1.0) + 0.1 * sin(a * 3.0 + d * 16.0)); r *= smoothstep(uB + 0.002, uB - 0.02, d) * 0.75 + 0.25; vec3 n = vec3(cos(a), 0.0, sin(a));
      vec4 mv = viewMatrix * vec4(c + n * r, 1.0); vN = normalMatrix * n; vV = -mv.xyz; vU = vec2(a, d); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uL; varying vec3 vN, vV; varying vec2 vU; void main(){ ${GLASS} float s = smoothstep(0.72, 1.0, 0.5 + 0.5 * sin(vU.x * 2.0 + vU.y * 34.0 - uTime * 26.0)) * 0.55 + smoothstep(0.86, 1.0, 0.5 + 0.5 * sin(vU.x * 5.0 - vU.y * 61.0 + uTime * 37.0)) * 0.4;
      gl_FragColor = vec4(mix(vec3(0.5, 0.82, 0.95), vec3(1.0), clamp(fr * 0.8 + s + sp, 0.0, 1.0)) * uL * mix(vec3(0.7, 0.95, 1.4), vec3(1.0), uL), 0.34 + fr * 0.4 + s * 0.35 + sp * 0.4);
      #include <colorspace_fragment>
    }` })); stream.frustumCulled = false; stream.visible = false; stream.renderOrder = 4; scene.add(stream);

  const N = 150, drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uL },
    vertexShader: `attribute vec4 tone; varying vec3 vN, vV; varying vec4 vC; void main(){ mat4 m = viewMatrix * instanceMatrix; vec4 mv = m * vec4(position, 1.0); vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vN = mat3(m) * (normal / (s * s)); vV = -mv.xyz; vC = tone; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uL; varying vec3 vN, vV; varying vec4 vC; void main(){ ${GLASS} gl_FragColor = vec4(mix(vC.rgb, vec3(1.0), clamp(fr * 0.85 + sp, 0.0, 1.0)) * uL * mix(vec3(0.7, 0.95, 1.4), vec3(1.0), uL), vC.a * (0.42 + fr * 0.5 + sp * 0.6));
      #include <colorspace_fragment>
    }` }), N); drops.frustumCulled = false; drops.count = 0; drops.renderOrder = 5; scene.add(drops);
  const tone = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); drops.geometry.setAttribute('tone', tone); const P = Array.from({ length: N - 1 }, () => ({ t: 0 })); let next = 0;
  const pool = { k: 0, p: new THREE.Vector3(), s: 1 };   // the water held in the hands is the first instance

  // kinds: 0 ripple, 1 puddle, 2 footprint, 3 water running along the trough
  const F = 72, flat = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uTime: time, uL },
    vertexShader: `attribute vec4 mark; varying vec4 vM; varying vec2 vU; varying vec3 vW; void main(){ vec4 w = instanceMatrix * vec4(position, 1.0); vM = mark; vU = uv * 2.0 - 1.0; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uL; varying vec4 vM; varying vec2 vU; varying vec3 vW;
      float blob(vec2 p, vec2 c, vec2 r){ return length((p - c) / r); }
      void main(){ float a = 0.0; vec3 c = vec3(1.0); vec3 Vd = normalize(cameraPosition - vW);
        if (vM.x < 0.5) { float r = length(vU), w = vM.z; a = smoothstep(0.16, 0.0, abs(r - w)) * (1.0 - w) * 0.75 + smoothstep(0.1, 0.0, abs(r - w * 0.55)) * (1.0 - w) * 0.4; }
        else if (vM.x < 1.5) { float g = atan(vU.y, vU.x), r = length(vU) / (0.72 + 0.13 * sin(g * 3.0 + vM.w) + 0.09 * sin(g * 5.0 - vM.w * 2.0)); float k = vM.z; float in_ = smoothstep(k, k - 0.07, r), rim = smoothstep(k, k - 0.05, r) * smoothstep(k - 0.17, k - 0.05, r); float q = sin(vW.x * 38.0 + uTime * 1.6) * sin(vW.z * 31.0 - uTime * 1.2); c = mix(vec3(0.16, 0.42, 0.52), vec3(0.95, 1.0, 1.0), clamp(rim * 0.55 + smoothstep(0.55, 1.0, q) * 0.5 + pow(1.0 - Vd.y, 3.0) * 0.5, 0.0, 1.0)); a = in_ * (0.3 + rim * 0.2 + smoothstep(0.55, 1.0, q) * 0.15); }
        else if (vM.x < 2.5) { float d = min(blob(vU, vec2(0.0, -0.32), vec2(0.62, 0.46)), blob(vU, vec2(0.02, 0.5), vec2(0.46, 0.36))); d = min(d, blob(vU, vec2(0.0, 0.1), vec2(0.36, 0.5))); for (int i = 0; i < 5; i++) { float f = float(i) - 2.0; d = min(d, blob(vU, vec2(f * 0.24, -0.86 + abs(f - 0.6) * 0.055), vec2(0.13, 0.1))); } a = smoothstep(1.0, 0.86, d) * 0.4; c = vec3(0.09, 0.22, 0.3); }
        else { float l = 1.0 - abs(vU.x), e = smoothstep(1.0, 0.8, abs(vU.y)), s = sin(vW.x * 60.0 * sign(vU.x) - uTime * 15.0 + sin(vW.z * 23.0) * 1.1), t = sin(vW.x * 27.0 * sign(vU.x) - uTime * 9.0 + vW.z * 50.0); c = mix(vec3(0.6, 0.88, 0.97), vec3(1.0), smoothstep(0.5, 1.0, s)); a = e * l * l * (0.16 + 0.26 * smoothstep(0.4, 1.0, s) + 0.24 * smoothstep(0.5, 1.0, t)); }
        a *= vM.y; if (a < 0.004) discard; gl_FragColor = vec4(c * uL, a);
        #include <colorspace_fragment>
      }` }), F); flat.frustumCulled = false; flat.count = 0; flat.renderOrder = 2; scene.add(flat);
  const mark = new THREE.InstancedBufferAttribute(new Float32Array(F * 4), 4); flat.geometry.setAttribute('mark', mark); let marks = [];

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), rnd = (a) => (Math.random() - 0.5) * a; let on = false, land = 0, acc = 0, flow = null, tapA = 0, tapB = 0;
  const api = {
    pool, light: uL, get running() { return on; }, get landY() { return uO.value.y - tapB; },
    drop(x, y, z, vx, vy, vz, life = 0.5, size = 0.012, col = 0x9fdcff, g = 9, floor = -1) { const p = P[next++ % P.length]; Object.assign(p, { x, y, z, vx, vy, vz, t: life, size, g, floor, col }); },
    /** a crown of drops and a ripple */
    splash(p, n = 8, k = 1, floor = -1) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = (0.25 + Math.random() * 0.75) * k; api.drop(p.x, p.y + 0.005, p.z, Math.cos(a) * r, (0.5 + Math.random() * 0.9) * k, Math.sin(a) * r, 0.28 + Math.random() * 0.25, 0.005 + Math.random() * 0.006 * k, 0xa8e0ff, 9, floor); } },
    ripple(x, y, z, r = 0.09) { if (marks.length < F) marks.push({ k: 0, x, y, z, w: r, d: r, a: 0, t: 0, life: 0.55 }); },
    puddle(x, y, z, r) { const old = marks.find((e) => e.k === 1 && Math.hypot(e.x - x, e.z - z) < r); if (old) { old.t = Math.min(old.t, 1); old.life = 26; return; } if (marks.length < F - 34) marks.push({ k: 1, x, y, z, w: r * 2, d: r * 1.6, a: rnd(3), t: 0, life: 26, seed: Math.random() * 6 }); },
    foot(x, y, z, a, k) { if (marks.length < F) marks.push({ k: 2, x, y, z, w: 0.105 * k, d: 0.2, a, t: 0, life: 24 }); },
    /** open or shut the tap: o = spout (world), stream falls to y = to */
    tap(v, o, to) { on = v; if (o) uO.value.copy(o); if (to != null) land = to; if (v) { tapA = tapB = 0; } }, to(y) { land = y; },
    /** water running both ways along the trough from (x, y, z) while the tap is open */
    trough(at) { flow = at ? { ...at, a: flow?.a ?? 0 } : null; },
    update(dt, night) {
      uL.value = 1 - night * 0.42; const dist = Math.max(0.01, uO.value.y - land);
      if (on) { tapB = tapB < dist ? Math.min(dist, tapB + dt * (1.2 + tapB * 6)) : dist; tapA = 0; if (tapB >= dist) for (acc += dt * 34; acc > 1; acc--) { v.set(uO.value.x + rnd(0.02), land, uO.value.z + rnd(0.02)); api.splash(v, 1, 0.75, land - 0.3); if (Math.random() < 0.3) api.ripple(v.x, land + 0.004, v.z, 0.07 + Math.random() * 0.05); } }
      else if (tapA < tapB) tapA += dt * (0.9 + tapA * 6);
      stream.visible = tapB > tapA; uA.value = Math.min(tapA, tapB); uB.value = tapB; if (!stream.visible) tapA = tapB = 0;
      let n = 0; if (pool.k > 0.01) { drops.setMatrixAt(n, m.compose(pool.p, q.identity(), s.set(0.05 * pool.k * pool.s, 0.017 * pool.k * (1 + 0.1 * Math.sin(time.value * 14)), 0.045 * pool.k * pool.s))); tone.setXYZW(n++, 0.4, 0.74, 0.92, 1.5); }
      for (const p of P) { if (p.t <= 0) continue; p.t -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.floor) { p.t = 0; if (p.size > 0.008) api.ripple(p.x, p.floor + 0.006, p.z, 0.05); continue; } const l = Math.hypot(p.vx, p.vy, p.vz), z = p.size * Math.min(1, p.t * 9); q.setFromUnitVectors(up, v.set(p.vx, p.vy, p.vz).multiplyScalar(1 / (l || 1))); const e = p.g > 3 ? Math.min(2.4, 1 + l * 0.55) : 1; drops.setMatrixAt(n, m.compose(v.set(p.x, p.y, p.z), q, s.set(z, z * e, z))); c.set(p.col); tone.setXYZW(n++, c.r, c.g, c.b, 1.35); }
      drops.count = n; drops.visible = n > 0; if (n) { drops.instanceMatrix.needsUpdate = true; tone.needsUpdate = true; }
      let k = 0; if (flow) { flow.a += ((on ? 1 : 0) - flow.a) * Math.min(1, dt * 3); if (flow.a > 0.01) { flat.setMatrixAt(k, m.makeScale(flow.w, 1, flow.d).setPosition(flow.x, flow.y, flow.z)); mark.setXYZW(k++, 3, flow.a, 0, 0); } else if (!on && flow.end) flow = null; }
      if (marks.length) { for (const e of marks) { e.t += dt; if (e.t >= e.life) continue; const u = e.t / e.life, al = e.k === 0 ? 1 : Math.min(1, (e.life - e.t) / 7), z = e.k === 0 ? u : e.k === 1 ? Math.min(1, 0.35 + e.t * 0.8) * (0.55 + 0.45 * al) : 0; flat.setMatrixAt(k, m.makeRotationY(e.a).scale(v.set(e.w, 1, e.d)).setPosition(e.x, e.y, e.z)); mark.setXYZW(k++, e.k, al, z, e.seed ?? 0); if (k >= F) break; } if (marks.some((e) => e.t >= e.life)) marks = marks.filter((e) => e.t < e.life); }
      flat.count = k; flat.visible = k > 0; if (k) { flat.instanceMatrix.needsUpdate = true; mark.needsUpdate = true; }
    },
    /** nothing left in the air (quitting) */
    clear() { on = false; tapA = tapB = 0; pool.k = 0; for (const p of P) p.t = 0; if (flow) flow.end = true; },
  };
  return api;
}
