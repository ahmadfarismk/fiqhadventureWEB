// Low-poly chibi characters. Each avatar is ONE skinned mesh (one draw call). Every vertex is stored in its own bone's space
// (identity bind matrices), so posing is just rotating bones and the GPU does the rest. Bones that share a rest position may
// share a vertex (shirt over torso / hips / skirt halves, tudung over torso / arm); a tube bends over half-turned rings at elbow and knee.
//   const a = new Avatar('ustaz_hakim' | lookObject);  scene.add(a.root)
//   a.applyLook(look)  a.setHeadwear(kind, colour)  a.play(anim, blend)  a.playOnce(anim)  a.setEmote(name)  a.wudukReady = bool
//   a.move(speed, dt)  distance-driven walk/run;  a.update(dt);  a.point('hand_r'|'mouth'|...) -> Object3D
//   a.duck (0..1 crouch before a hop)  a.vy (jump pose)  a.thud(speed) knees give on landing  a.steps counts footfalls
// Faces +Z, feet at y = 0, right hand on -X. Solat movements: pose-solat.js (browser edition only).
import * as THREE from 'three';
import { PRESETS } from './presets.js';
import { JOINTS, HIPX, HIPY, UPPER, FORE, THIGH, SHIN, newPose, pose, gait, cycle, solve, solveLeg } from './pose.js';

const AGES = { kanak: [1, 1, 0], remaja: [1.14, 0.94, 0], dewasa: [1.215, 0.89, 0], warga: [1.19, 0.9, 0] }; // node scale, head scale, stoop degrees (keep 0: a bent elder in the mosque reads as bowing)
const EMOTES = { neutral: [0, 0, 1, 0.7, 0], happy: [0.008, -3, 1.15, 1.5, 0], think: [0.004, 8, 0.7, 0.25, 0], surprised: [0.022, -6, 0.6, 0.3, 0.65], sleepy: [-0.012, -10, 0.8, 0.5, 0], proud: [0.006, 3, 1.2, 1.2, 0] };
const D = Math.PI / 180, PI2 = Math.PI * 2, { sin, cos, abs, max, min, sqrt, exp, sign } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t, sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// one shared material: vertex colours, soft wrap light, a rim that lifts characters off the background
const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
mat.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
    float rim = pow(1.0 - clamp(dot(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), normalize(vViewPosition)), 0.0, 1.0), 3.0);
    outgoingLight += diffuseColor.rgb * (0.1 + rim * 0.55);
    #include <opaque_fragment>`);
};
const blobGeo = new THREE.CircleGeometry(0.36, 18).rotateX(-Math.PI / 2);
{ const n = blobGeo.attributes.position.count, c = new Float32Array(n * 4); for (let i = 0; i < n; i++) c[i * 4 + 3] = i ? 0 : 0.55; blobGeo.setAttribute('color', new THREE.BufferAttribute(c, 4)); }
const blobMat = new THREE.MeshBasicMaterial({ color: 0x0b1a10, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

// every character's soft ground shadow in one draw; add blobs.mesh to the scene once
const blobMesh = new THREE.InstancedMesh(blobGeo, blobMat, 96); blobMesh.frustumCulled = false; blobMesh.renderOrder = 1; blobMesh.count = 0;
export const blobs = {
  mesh: blobMesh, live: new Set(),
  update() { let n = 0; for (const a of this.live) { if (!a.root.parent || !a.root.visible || n >= 96) continue; const e = a.root.getWorldPosition(BP), s = a.scale * a.blobK; blobMesh.setMatrixAt(n++, BM.makeScale(s, 1, s).setPosition(e.x, e.y + a.blobY, e.z)); } blobMesh.count = n; blobMesh.instanceMatrix.needsUpdate = true; },
};
const BP = new THREE.Vector3(), BM = new THREE.Matrix4();

const SIDES = [[-1, 'r'], [1, 'l']];
// name, parent, rest position in the parent (k = side). sk* = skirt halves over the thighs, sk2* over the shins; sh = still shoulder; elb / knee = half-turned joint; iris = gaze; fa, fm, fb = index, middle, last two fingers
const BONES = [
  ['body', null, 0, HIPY, 0], ['torso', 'body', 0, 0, 0], ['bag', 'torso', 0, 0.3, -0.13], ['head', 'torso', 0, 0.38, 0], ['smile', 'head', 0, 0.083, 0.17], ['open', 'head', 0, 0.084, 0.166],
  ...SIDES.flatMap(([k, n]) => [
    ['sk_' + n, 'body', 0, 0, 0], ['sk2_' + n, 'body', 0, -THIGH, 0], ['eye_' + n, 'head', k * 0.075, 0.176, 0.176], ['iris_' + n, 'eye_' + n, 0, 0, 0], ['brow_' + n, 'head', k * 0.078, 0.246, 0.18],
    ['sh_' + n, 'torso', 0, 0.31, 0], ['arm_' + n, 'torso', 0, 0.31, 0], ['elb_' + n, 'arm_' + n, 0, -UPPER, 0], ['fore_' + n, 'arm_' + n, 0, -UPPER, 0], ['hand_' + n, 'fore_' + n, 0, -FORE, 0],
    ['fa_' + n, 'hand_' + n, 0, -0.062, 0.0295], ['fa2_' + n, 'fa_' + n, 0, -0.026, 0], ['fm_' + n, 'hand_' + n, 0, -0.064, 0.0098], ['fm2_' + n, 'fm_' + n, 0, -0.026, 0], ['fb_' + n, 'hand_' + n, 0, -0.062, -0.0195], ['fb2_' + n, 'fb_' + n, 0, -0.024, 0], ['th_' + n, 'hand_' + n, -k * 0.006, -0.02, 0.03],
    ['leg_' + n, 'body', k * HIPX, 0, 0], ['knee_' + n, 'leg_' + n, 0, -THIGH, 0], ['shin_' + n, 'leg_' + n, 0, -THIGH, 0], ['foot_' + n, 'shin_' + n, 0, -SHIN, 0],
  ]),
];
const BI = Object.fromEntries(BONES.map(([n], i) => [n, i]));
const EYE = new THREE.Matrix4();

const TELEKUNG = '#F6F4EE', LACE = '#A9C4D6';
function normLook(raw) {
  const l = { ...(typeof raw === 'string' ? PRESETS[raw] ?? PRESETS.extra_1 : raw) }, fem = l.gender === 'P';
  l.gender = fem ? 'P' : 'L'; if (!AGES[l.age]) l.age = 'kanak';
  l.style ??= fem ? 'kurung' : 'melayu';
  if (!l.headwear) { if (l.tudung != null) { l.headwear = 'tudung'; l.headwear_color = l.tudung; } else if (l.kopiah != null) { l.headwear = 'kopiah'; l.headwear_color = l.kopiah; } else l.headwear = fem ? 'tudung' : 'none'; }
  if (fem) l.headwear = 'tudung';
  l.hair ??= fem ? 'none' : 'short'; l.seluar ??= l.kain;
  // dressed for solat (features/solat.js sets look.solat and takes it off again; never saved): shoes off, no bag; a girl in a two-piece white telekung
  if (l.solat) {
    for (const k of ['bag', 'lanyard', 'apron', 'vest', 'samping']) delete l[k];
    if (fem) Object.assign(l, { style: 'kurung', skirt: true, baju: TELEKUNG, kain: TELEKUNG, seluar: TELEKUNG, sleeve: 'panjang', tudung_len: 'telekung', headwear_color: TELEKUNG });
  }
  if (l.solat) l.kaki = fem ? '#E9E6DF' : true; // no shoes: kaki true = bare feet, a colour = socks
  return l;
}
const buildOf = (L) => (L.build ?? 1) * (L.fit_atas === 'ketat' ? 0.86 : 1);

// `part` attribute: which wuduk area a vertex belongs to, so water can be painted on it. Skin only, except the hair / headwear.
export const PART = { none: 0, muka: 1, tangan_r: 2, tangan_l: 3, kepala: 4, kaki_r: 5, kaki_l: 6 };

// ---------------------------------------------------------------- shapes
const TORSO = [[0.372, 0.074, 0.068], [0.36, 0.1, 0.076], [0.348, 0.145, 0.087], [0.325, 0.176, 0.099], [0.285, 0.18, 0.113], [0.22, 0.166, 0.124], [0.14, 0.153, 0.126], [0.06, 0.148, 0.122]]; // y, half width, half depth
const HAIR_A = [0, 9, 18, 27, 36, 46, 56, 66, 74, 80, 86, 93, 103, 115, 128, 142, 155, 168, 180]; // degrees round the head, 0 = front: close together at the sideburn
const HAIR_E = [[0, 49], [30, 50], [56, 58], [68, 72], [76, 97], [84, 99], [90, 82], [98, 73], [106, 84], [114, 112], [130, 122], [180, 127]]; // hairline: how far down from the crown at that angle
const curve = (T, x) => { let i = 1; while (i < T.length - 1 && x > T[i][0]) i++; const a = T[i - 1], b = T[i]; return mix(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]), 0, 1)); };
/** point on the head, `k` times out: th = degrees from the crown, ph = degrees from the front (positive = left). Round cheeks, small chin. */
const headAt = (th, ph, rnd = 1, k = 1) => {
  const s = sin(th * D), y = cos(th * D), x = s * sin(ph * D), z = s * cos(ph * D);
  return [x * 0.2 * rnd * k * (1 + 0.05 * exp(-(((y + 0.3) / 0.3) ** 2)) - (y < 0 ? 0.12 * y * y : 0)), 0.18 + y * k * (y < 0 ? 0.184 : 0.2), z * 0.198 * k];
};
const faceZ = (x, y) => { const v = (y - 0.18) / (y < 0.18 ? 0.184 : 0.2), r = 1 - v * v - (x / 0.2) ** 2; return 0.198 * sqrt(max(0.02, r)); };

function buildGeometry(L, bare, q = 1) { // bare: washing at the taps, so no shoes, bag, songkok or lanyard, sleeves and hems rolled up. q: fewer segments for far away
  const build = buildOf(L), rnd = L.face_round ?? 1, REST = {}; for (const [n, par, x, y, z] of BONES) { const p = par ? REST[par] : [0, 0, 0]; REST[n] = [p[0] + x + (/^(sh|arm)_/.test(n) ? (n.endsWith('r') ? -1 : 1) * 0.215 * build : 0), p[1] + y, p[2] + z]; }
  const pos = [], col = [], si = [], sw = [], prt = [], home = [], idx = [], tips = [], C = new THREE.Color(), V3 = new THREE.Vector3(), N = (n) => max(5, Math.round(n * q));
  const tint = (c, k) => { const o = new THREE.Color(c); o.multiplyScalar(k); if (k > 1) { o.r += (k - 1) * 0.03; o.g += (k - 1) * 0.03; o.b += (k - 1) * 0.03; } return o; }, blend = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
  /** rows of points in `bone` space -> surface. o: closed, col (colour | (x,y,z,i,j) => colour), w (x,y,z,i,j) => bone | [bone, weight, ...] (all resting at one place), part (number | fn), m (Matrix4) */
  const put = (bone, rows, o) => {
    const n = rows[0].length, b0 = pos.length / 3, R0 = REST[bone];
    rows.forEach((r, i) => {
      if (n > 1 && r.every((p) => abs(p[0] - r[0][0]) + abs(p[1] - r[0][1]) + abs(p[2] - r[0][2]) < 1e-6)) tips.push([b0 + i * n, n]);
      r.forEach(([x, y, z], j) => {
        const w = o.w ? o.w(x, y, z, i, j) : bone, W = typeof w === 'string' ? [w, 1] : w, h = REST[W[0]]; V3.set(x, y, z); if (o.m) V3.applyMatrix4(o.m);
        pos.push(V3.x + R0[0], V3.y + R0[1], V3.z + R0[2]); home.push(h[0], h[1], h[2]); C.set(typeof o.col === 'function' ? o.col(x, y, z, i, j) : o.col); col.push(C.r, C.g, C.b);
        prt.push(typeof o.part === 'function' ? o.part(x, y, z) : o.part ?? 0); let left = 255; for (let k = 0; k < 4; k++) { const a = W[k * 2 + 1] ?? 0, v = k === 0 ? 0 : min(left, Math.round(a * 255)); si.push(W[k * 2] ? BI[W[k * 2]] : 0); sw.push(v); left -= v; } sw[sw.length - 4] = left;
      });
    });
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < (o.closed ? n : n - 1); j++) {
      const a = b0 + i * n + j, b = b0 + i * n + (j + 1) % n, c = a + n, d = b + n; if (!same(a, b)) idx.push(a, c, b); if (!same(c, d)) idx.push(b, c, d);
    }
  };
  const same = (a, b) => abs(pos[a * 3] - pos[b * 3]) + abs(pos[a * 3 + 1] - pos[b * 3 + 1]) + abs(pos[a * 3 + 2] - pos[b * 3 + 2]) < 1e-6;
  const M = (p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D, 'YXZ')), new THREE.Vector3(...s));
  const round = (v, p) => sign(v) * abs(v) ** (2 / p);
  /** tube round the Y axis. rings: [y, rx, rz, cz, bone] ; o.sq = squareness (2 = oval), o.warp(a, i) scales the radius, o.y(a, i, y) bends the ring */
  const loft = (bone, rings, seg, o) => { const n = N(seg); put(bone, rings.map(([y, rx, rz = rx, cz = 0], i) => Array.from({ length: n }, (_, j) => { const a = j / n * PI2, k = o.warp ? o.warp(a, i) : 1; return [round(sin(a), o.sq ?? 2) * rx * k, o.y ? o.y(a, i, y) : y, cz + round(cos(a), o.sq ?? 2) * rz * k]; })), { closed: true, w: rings.some((r) => r[4]) ? (x, y, z, i) => rings[i][4] ?? bone : undefined, ...o }); };
  /** rings that run up one bone, round a joint and down the next: y measured in `bone` space, ring 5th entry = [bone, offset] */
  const ball = (bone, p, r, c, seg = 10, rot, part) => { const v = max(4, Math.round(seg * 0.6 * q)), R = typeof r === 'number' ? [r, r, r] : r; loft(bone, Array.from({ length: v + 1 }, (_, i) => { const t = i / v * Math.PI; return [cos(t), i % v ? sin(t) : 0]; }), seg, { col: c, m: M(p, rot, R), part }); };
  /** front half of an ellipsoid, for things that sit on a surface facing +Z */
  const bump = (bone, p, R, c, seg = 10, v = 3, rot) => { const n = max(5, Math.round(seg * q)); put(bone, Array.from({ length: v + 1 }, (_, i) => Array.from({ length: n }, (_, j) => { const t = i / v * 1.62, a = -j / n * PI2; return [sin(t) * cos(a), sin(t) * sin(a), i ? cos(t) : 1]; })), { closed: true, col: c, m: M(p, rot, R) }); };
  /** sweep an oval along points; r = radius or (t) => radius, flat squeezes it across `up` */
  const tube = (bone, pts, r, c, seg = 5, o = {}) => {
    const P = pts.map((p) => new THREE.Vector3(...p)), rad = typeof r === 'number' ? () => r : r, up = new THREE.Vector3(...(o.up ?? [0, 0, 1])), t = new THREE.Vector3(), s = new THREE.Vector3(), u = new THREE.Vector3(), n = max(4, Math.round(seg * q)), rows = [];
    P.forEach((p, i) => { t.copy(P[o.loop ? (i + 1) % P.length : min(i + 1, P.length - 1)]).sub(P[o.loop ? (i + P.length - 1) % P.length : max(i - 1, 0)]).normalize(); s.crossVectors(t, up).normalize(); u.crossVectors(s, t); const k = rad(i / (P.length - 1)), f = k * (o.flat ?? 1); rows.push(Array.from({ length: n }, (_, j) => { const a = j / n * PI2; return [p.x + s.x * cos(a) * k + u.x * sin(a) * f, p.y + s.y * cos(a) * k + u.y * sin(a) * f, p.z + s.z * cos(a) * k + u.z * sin(a) * f]; })); });
    if (o.loop) rows.push(rows[0]); else { rows.unshift(rows[0].map(() => [P[0].x, P[0].y, P[0].z])); const e = P.at(-1); rows.push(rows[0].map(() => [e.x, e.y, e.z])); }
    put(bone, rows, { closed: true, col: c, ...o });
  };

  // ---- colours
  const st = L.style, skin = L.skin ?? '#D9A07A', baju = L.baju ?? (st === 'melayu' ? '#F4EFE4' : '#186A72'), kain = L.kain ?? baju, long = L.skirt ?? (st === 'kurung' || st === 'jubah'), pants = long ? kain : L.seluar ?? '#24324A', shoe = L.shoe ?? '#2B2B33', dark = '#1B1B1F';
  const hairC = L.hair_color ?? dark, hat = bare && L.headwear !== 'tudung' ? 'none' : L.headwear, hc = L.headwear_color ?? '#16202F', fem = hat === 'tudung';

  // ---- shirt: neck to hem in one piece. Below the waist the cloth follows the thighs (sk), below the knees the shins (sk2).
  const cloth = (x, y) => {
    const l = sm(x / 0.2 + 0.5); if (y < -0.245) return ['sk2_r', 1 - l, 'sk2_l', l];
    const t = sm((y + 0.03) / 0.08), s = (1 - t) * sm((-y - 0.015) / 0.11); return ['torso', t, 'body', 1 - t - s, 'sk_r', s * (1 - l), 'sk_l', s * l];
  };
  const skirtR = (y) => mix(0.158, 0.232, sm(-y / 0.62 + 0.04)) * mix(1, build, 0.8), HEM = bare ? -0.34 : 0.082 - HIPY; // radius of the long skirt at height y
  const wrap = L.samping != null && st === 'melayu', hem = wrap ? -0.021 : { melayu: -0.12, kemeja: -0.085, tshirt: -0.06, vest: -0.085, kurung: -0.235, jubah: HEM }[st] ?? -0.12, zk = sqrt(build);
  const flare = { kurung: (y) => skirtR(y) + 0.014, jubah: (y) => skirtR(y) + 0.004 }[st] ?? ((y) => mix(0.15, 0.178, clamp(-y / 0.12, 0, 1)) * build);
  const prof = [...TORSO.map(([y, x, z]) => [y, x * build, z * zk])]; for (const y of [0, -0.05, -0.1, -0.15, -0.2, -0.225, -0.3, -0.38, -0.46]) if (y > hem + 0.02) prof.push([y, flare(y), flare(y) * 0.84]);
  const front = (x, y, off = 0) => { let i = 1; while (i < prof.length - 1 && y < prof[i][0]) i++; const a = prof[i - 1], b = prof[i], t = clamp((a[0] - y) / (a[0] - b[0]), 0, 1.4), rx = mix(a[1], b[1], t), rz = mix(a[2], b[2], t); return [x, y, rz * max(0.05, 1 - abs(x / rx) ** 2.3) ** (1 / 2.3) + off]; };
  prof.push([hem, flare(hem), flare(hem) * 0.84]);
  const lining = (y, rx, rz) => [[y - 0.004, rx - 0.004, rz - 0.004], [y, rx - 0.012, rz - 0.012], [y + (y < -0.23 && y > -0.3 ? 0.012 : 0.05), rx - 0.016, rz - 0.016]]; // a hem has thickness and a dark inside
  const garment = (rings, c, seg = 24, o = {}) => { const e = rings.at(-1), R = [...rings, ...lining(e[0], e[1], e[2])], n = rings.length; loft('body', R, seg, { sq: 2.3, w: cloth, col: (x, y, z, i) => (i > n ? tint(c, 0.5) : i >= n - 1 ? (L.solat && fem && c === TELEKUNG ? LACE : tint(c, 0.86)) : c), ...o }); };
  garment(prof, baju);
  /** a piece of cloth lying on the shirt front; its edge tucks in */
  const patch = (x0, x1, y0, y1, off, c, nx = 2, ny = 2, o = {}) => { const X = [x0, ...Array.from({ length: nx + 1 }, (_, i) => mix(x0, x1, mix(0.06, 0.94, i / nx))), x1], Y = [y1, ...Array.from({ length: ny + 1 }, (_, i) => mix(y1, y0, mix(0.04, 0.96, i / ny))), y0]; put('body', Y.map((y, i) => X.map((x, j) => front(x, y, i && j && i < Y.length - 1 && j < X.length - 1 ? off : 0.001))), { w: cloth, col: c, ...o }); };
  const button = (y, c, off = 0.009) => { const p = front(0, y, off); bump('torso', p, [0.0065, 0.0065, 0.004], c, 7, 2); };
  const collarC = tint(baju, 0.9), gold = '#D9A93A', near = q === 1;
  if (!fem) loft('torso', [[0.37, 0.05, 0.046], [0.39, 0.06, 0.056]], 12, { col: tint(skin, 0.85) }); // neck
  if (st === 'melayu' || st === 'jubah') { // cekak musang: standing collar, placket, buttons, pockets
    loft('torso', [[0.35, 0.088, 0.082], [0.386, 0.083, 0.078, 0.002], [0.389, 0.079, 0.074, 0.002], [0.386, 0.075, 0.07, 0.002], [0.352, 0.075, 0.07]], 18, { col: (x, y, z, i) => (i > 2 ? tint(baju, 0.6) : collarC) });
    if (near) { patch(-0.017, 0.017, 0.13, 0.352, 0.007, collarC, 2, 5); for (const y of [0.32, 0.26, 0.2, 0.15]) button(y, gold); patch(0.045, 0.112, 0.17, 0.24, 0.006, collarC); if (!wrap) for (const k of [-1, 1]) patch(k > 0 ? 0.04 : -0.12, k > 0 ? 0.12 : -0.04, -0.07, 0.01, 0.007, collarC); }
  } else if (st === 'kemeja') { // folded collar, full placket, chest pocket
    const n = N(18); put('torso', [[0.356, 0.086, 0.08], [0.386, 0.08, 0.075], [0.384, 0.088, 0.083], [0.35, 0.104, 0.095], [0.348, 0.098, 0.09]].map(([y, rx, rz], i) => Array.from({ length: n + 1 }, (_, j) => { const a = mix(8, 352, j / n) * D, tip = i > 2 ? 0.03 * max(0, cos(a)) ** 6 : 0; return [sin(a) * rx, y - tip, cos(a) * rz + tip * 0.5]; })), { col: tint(baju, 1.12) });
    if (near) { patch(-0.014, 0.014, hem + 0.012, 0.345, 0.006, collarC, 2, 7); for (const y of [0.3, 0.23, 0.16, 0.09, 0.02]) button(y, '#F2EDE2', 0.008); patch(0.045, 0.112, 0.16, 0.235, 0.006, collarC); }
  } else if (!fem) loft('torso', [[0.352, 0.092, 0.084], [0.372, 0.087, 0.08], [0.375, 0.081, 0.074], [0.366, 0.075, 0.069]], 18, { col: collarC }); // round neck band
  if (st === 'vest') { // open waistcoat: a second shell with a gap in front
    const n = N(24), c = L.vest ?? baju, R = [[0.35, 0.14, 0.09], ...prof.filter(([y]) => y < 0.34), [hem - 0.012, prof.at(-1)[1], prof.at(-1)[2]]];
    put('body', R.map(([y, rx, rz], i) => Array.from({ length: n + 3 }, (_, j) => { const g = mix(16, 30, sm((y - 0.12) / 0.22)), e = j === 0 || j === n + 2, a = mix(g, 360 - g, clamp((j - 1) / n, 0, 1)) * D, k = i === 0 || e ? 0.002 : 0.013; return [round(sin(a), 2.3) * (rx + k), y, round(cos(a), 2.3) * (rz + k)]; })), { w: cloth, col: (x, y, z, i, j) => (j < 3 || j > n - 1 || i === R.length - 1 ? tint(c, 0.82) : c) });
  }
  if (wrap) { // wrapped sarong: one deep fold in front, a woven border
    const Y = [[-0.001, 0.8], [-0.004, 1], [-0.07, 1], [-0.14, 1], [-0.166, 1], [-0.168, 0.66], [-0.182, 0.66], [-0.184, 1], [-0.205, 1]], R = Y.map(([y], i) => { const r = (i ? mix(0.172, 0.206, -y / 0.215) : 0.15) * build; return [y, r, r * 0.86]; });
    garment(R, L.samping, 26, { warp: (a, i) => 1 + (a < 0.62 && i > 0 ? 0.035 * sm(a / 0.1) * (1 - a / 0.62) : 0) + 0.012 * cos(a * 7) * min(1, i / 5), col: (x, y, z, i) => tint(L.samping, Y[i]?.[1] ?? 0.45) });
  }
  if (long && st !== 'jubah') { // kain: long skirt with soft pleats
    const y0 = hem + 0.085, Y = [y0, ...[-0.05, -0.12, -0.2, -0.225, -0.3, -0.4, -0.48, HEM + 0.02].filter((y) => y < y0 - 0.02 && y > HEM), HEM], R = Y.map((y) => { const r = skirtR(y) - 0.03 * sm((y - hem + 0.02) / 0.03); return [y, r, r * 0.86]; }); // starts under the shirt, tucked in
    garment(R, st === 'kurung' || L.skirt != null ? kain : baju, 30, { warp: (a, i) => 1 + 0.016 * cos(a * 9) * sm((i - 2) / 4) });
  }
  if (L.apron != null) { const c = L.apron; patch(-0.105, 0.105, -0.2, 0.03, wrap ? 0.06 : 0.026, c, 4, 5); patch(-0.075, 0.075, 0.02, 0.21, 0.02, c, 3, 4); patch(-0.05, 0.05, -0.09, -0.015, wrap ? 0.066 : 0.032, tint(c, 0.85)); for (const k of [-1, 1]) tube('torso', [front(k * 0.068, 0.205, 0.012), front(k * 0.075, 0.28, 0.01), front(k * 0.08, 0.335, 0.008)], 0.007, c, 5, { flat: 0.5 }); garment([[0.012, 0.162 * build, 0.138 * build], [-0.012, 0.166 * build, 0.142 * build]], c, 22); }
  if (L.lanyard != null && !bare) { const c = L.lanyard; for (const k of [-1, 1]) tube('torso', [front(k * 0.074, 0.345, 0.008), front(k * 0.062, 0.27, 0.01), front(k * 0.035, 0.17, 0.011), front(k * 0.008, 0.11, 0.012)], 0.006, c, 5, { flat: 0.45 }); const p = front(0, 0.065, 0.014); loft('torso', [[1, 0], [1, 0.9], [0.8, 1], [-0.8, 1], [-1, 0.9], [-1, 0]].map(([y, r]) => [y * 0.044, r * 0.036, r * 0.006]), 12, { sq: 5, col: (x, y) => (y > 0.02 ? c : '#FAFAF5'), m: M(p) }); }
  if (L.bag != null && !bare) { // school bag: soft box, flap, pocket; straps lie over the shoulders and come back under the arms
    const c = L.bag, bx = (s, p, col, sq = 4) => loft('bag', [[1, 0], [1, 0.8], [0.88, 0.97], [-0.85, 1.02], [-1, 0.84], [-1, 0]].map(([y, r]) => [y * s[1], r * s[0], r * s[2]]), 16, { sq, col, m: M(p) });
    bx([0.112, 0.145, 0.055], [0, -0.155, -0.052], tint(c, 1.06)); bx([0.114, 0.045, 0.058], [0, -0.062, -0.054], tint(c, 1.2)); bx([0.08, 0.05, 0.024], [0, -0.215, -0.1], tint(c, 1.16)); tube('bag', [[-0.03, -0.012, -0.05], [-0.022, 0.018, -0.05], [0.022, 0.018, -0.05], [0.03, -0.012, -0.05]], 0.006, tint(c, 0.8)); bump('bag', [0, -0.098, -0.111], [0.012, 0.008, 0.005], gold, 8, 2, [0, 180, 0]);
    for (const k of [-1, 1]) { const x = k * 0.098 * build, f = (y) => front(x, y, 0.009), b = (y) => { const p = front(x, y, 0.009); return [x, y, -p[2]]; }, w = 0.153 * build + 0.008; tube('torso', [[k * 0.075, 0.27, -0.13 * zk], b(0.32), [x, 0.365, -0.03], [x, 0.367, 0.025], f(0.33), f(0.27), f(0.2), [k * 0.112 * build, 0.13, front(0.112 * build, 0.13, 0.009)[2]], [k * (w - 0.012), 0.085, 0.062 * zk], [k * w, 0.065, 0], [k * (w - 0.025), 0.055, -0.08 * zk], [k * 0.08, 0.05, -0.135 * zk]], (t) => (t < 0.62 ? 0.0165 : 0.009), tint(c, 1.12), 4, { flat: 0.4 }); }
  }

  // ---- arms and hands. Hanging down the palm faces the thigh and the thumb points forward.
  const shorty = L.sleeve === 'pendek', wide = st === 'kurung' ? 0.054 : st === 'tshirt' ? 0.044 : 0.049;
  for (const [k, n] of SIDES) {
    const A = 'arm_' + n, E = 'elb_' + n, F = 'fore_' + n, H = 'hand_' + n, tp = PART['tangan_' + n], cuff = tint(baju, 0.88), inside = tint(baju, 0.5);
    // sleeve rings: y is measured from the shoulder; each ring hangs on the upper arm, the half-turned elbow or the forearm
    const S = [[0.05, 0], [0.043, 0.027], [0.026, 0.045], [0, 0.0535], [-0.06, 0.052], [-0.155, 0.048]]; let ends;
    if (shorty) ends = [[-0.165, 0.052], [-0.17, 0.05], [-0.168, 0.043], [-0.12, 0.041]];
    else if (bare) ends = [[-0.165, 0.052], [-0.158, 0.06], [-0.172, 0.064], [-0.19, 0.063, , , E], [-0.198, 0.056, , , E], [-0.19, 0.044, , , E], [-0.15, 0.04]]; // rolled above the elbow
    else ends = [[-0.188, 0.0475, , , E], [-0.212, 0.0475, , , E], [-0.25, 0.049, , , F], [-0.32, mix(0.049, wide, 0.7), , , F], [-0.342, wide - 0.001, , , F], [-0.344, wide + 0.0025, , , F], [-0.371, wide + 0.002, , , F], [-0.368, wide - 0.008, , , F], [-0.352, 0.027, , , F]];
    const R = [...S, ...ends].map(([y, r, a, b, w]) => [y, r, r, 0, w]), e0 = S.length; loft(A, R, 12, { col: (x, y, z, i) => { const m = i - e0; if (shorty) return m < 0 ? baju : m < 2 ? cuff : inside; if (bare) return m < 1 ? baju : m < 5 ? cuff : inside; return m < 5 ? baju : m < 7 ? cuff : inside; } });
    // forearm skin: dense when it will be washed, a stub inside the cuff otherwise
    const arm = shorty || bare ? [[-0.12, 0.037], [-0.16, 0.0385], [-0.188, 0.0385, E], [-0.212, 0.0385, E], [-0.235, 0.0385, F], [-0.262, 0.0375, F], [-0.29, 0.0345, F], [-0.318, 0.031, F], [-0.345, 0.0275, F], [-0.368, 0.0255, F], [-0.384, 0.0255, F]] : [[-0.33, 0.029, F], [-0.384, 0.0255, F]];
    loft(A, arm.map(([y, r, w]) => [y, r, r * 1.06, 0, w]), bare ? 14 : 10, { col: skin, part: (x, y) => (y < -0.18 ? tp : 0) });
    loft(H, [[0.012, 0.0245, 0.0265], [-0.008, 0.0215, 0.0305], [-0.026, 0.0215, 0.0375], [-0.044, 0.0205, 0.0405], [-0.06, 0.0175, 0.0405], [-0.07, 0.0125, 0.037], [-0.073, 0, 0]], bare ? 14 : 10, { sq: 2.5, col: skin, part: tp });
    const fs = bare ? 7 : 5; for (const [b, z, len, r] of [['fa', 0, 0.05, 0.0112], ['fm', 0, 0.056, 0.0114], ['fb', 0.0094, 0.05, 0.0111], ['fb', -0.0092, 0.038, 0.0102]]) { const y2 = b === 'fb' ? -0.024 : -0.026; loft(b + '_' + n, [[0.008, r * 0.8], [-0.008, r, r, 0, b + '_' + n], [y2 - 0.001, r * 0.98, r * 0.98, 0, b + '2_' + n], [-len + 0.007, r * 0.84, r * 0.84, 0, b + '2_' + n], [-len, 0, 0, 0, b + '2_' + n]], fs, { col: skin, part: tp, m: M([0, 0, z]) }); }
    loft('th_' + n, [[0.014, 0.01], [0, 0.0142], [-0.018, 0.0135], [-0.036, 0.0118], [-0.046, 0.0075], [-0.05, 0]], bare ? 8 : 6, { col: skin, part: tp, m: M([0, 0, 0], [-42, 0, -k * 8]) });
  }

  // ---- legs and feet
  const slim = L.fit_bawah === 'ketat' ? 0.88 : 1, brief = L.pants === 'pendek';
  if (!long) loft('body', [[0.03, 0.13 * build, 0.104 * zk], [-0.03, 0.132 * build, 0.106 * zk], [-0.065, 0.112 * build, 0.086 * zk], [-0.085, 0.06, 0.05], [-0.088, 0]], 14, { col: L.samping ?? pants });
  for (const [k, n] of SIDES) {
    const G = 'leg_' + n, K = 'knee_' + n, S = 'shin_' + n, F = 'foot_' + n, kp = PART['kaki_' + n], cuff = tint(pants, 0.86), inside = tint(pants, 0.5), skinK = tint(skin, 0.97);
    const top = long ? [[-0.17, 0.038]] : [[0.045, 0.02], [0.015, 0.058], [-0.03, 0.0655], [-0.17, 0.058 * slim]]; let ends;
    if (brief) ends = [[-0.176, 0.062], [-0.18, 0.06], [-0.176, 0.052], [-0.12, 0.05]];
    else if (bare) ends = [[-0.205, 0.0565, K], [-0.235, 0.0565, K], [-0.27, 0.057, S], [-0.262, 0.063, S], [-0.275, 0.067, S], [-0.297, 0.066, S], [-0.304, 0.059, S], [-0.297, 0.05, S], [-0.26, 0.046, S]];
    else ends = [[-0.205, (long ? 0.043 : 0.0565) * slim, K], [-0.235, (long ? 0.045 : 0.0555) * slim, K], [-0.28, (long ? 0.05 : 0.0545) * slim, S], [-0.4, 0.0525 * slim, S], [-0.483, 0.052 * slim, S], [-0.484, 0.0545, S], [-0.508, 0.054, S], [-0.505, 0.045, S], [-0.46, 0.042, S]];
    const e0 = top.length, cut = brief ? 0 : bare ? 3 : 4; loft(G, [...top, ...ends].map(([y, r, w]) => [y, r, r, 0, w]), long ? 9 : 12, { col: (x, y, z, i) => { const m = i - e0; return m < cut ? pants : m > ends.length - 3 ? inside : cuff; } });
    if (bare || brief) loft(G, [[-0.13, 0.047], ...(brief ? [[-0.19, 0.047], [-0.208, 0.047, K], [-0.232, 0.0465, K]] : []), [-0.26, 0.046, S], [-0.32, 0.0465, S], [-0.39, 0.043, S], [-0.45, 0.037, S], [-0.5, 0.033, S], [-0.53, 0.0325, S], [-0.553, 0.034, S]].map(([y, r, w]) => [y, r, r, 0, w]), 12, { col: skinK, part: (x, y) => (y < -0.5 ? kp : 0) });
    if (bare || L.kaki) { // barefoot (or socks): heel, arch, ball, five toes
      const kulit = bare || L.kaki === true ? skin : L.kaki;
      if (!bare) loft(G, [[-0.43, 0.04], [-0.5, 0.033], [-0.53, 0.0325], [-0.553, 0.034]].map(([y, r]) => [y, r, r, 0, S]), 10, { col: kulit }); // the ankle inside the trouser leg
      const foot = [[-0.052, 0, 0, -0.03], [-0.05, 0.018, 0.016, -0.03], [-0.04, 0.03, 0.03, -0.022], [-0.018, 0.036, 0.04, -0.012], [0.008, 0.036, 0.043, -0.009], [0.035, 0.036, 0.035, -0.019], [0.062, 0.041, 0.027, -0.03], [0.088, 0.045, 0.021, -0.037], [0.108, 0.043, 0.0165, -0.042], [0.116, 0, 0, -0.043]]; // z, half width, half height, centre height
      const n2 = N(16); put(F, foot.map(([z, rx, ry, cy]) => Array.from({ length: n2 }, (_, j) => { const a = j / n2 * PI2; return [sin(a) * rx - k * 0.004 * sm(z / 0.08), max(-0.0595, cy + round(cos(a), 2.2) * ry), z]; })), { closed: true, col: (x, y) => (y < -0.052 ? tint(kulit, 1.12) : kulit), part: kp });
      [[-0.028, 0.121, 0.0145, 0.019], [-0.007, 0.125, 0.0105, 0.0155], [0.0105, 0.12, 0.0098, 0.0145], [0.0265, 0.112, 0.0092, 0.0135], [0.04, 0.1, 0.0086, 0.0125]].forEach(([x, z, r, l]) => ball(F, [k * (x - 0.004), -0.0595 + r, z], [r, r, l], kulit, 7, undefined, kp));
    } else {
      const sole = (a) => 1 + 0.1 * max(0, cos(a)) * abs(sin(a)), up = tint(shoe, 1.06), soleC = near ? tint(shoe, new THREE.Color(shoe).r > 0.5 ? 0.72 : 1.9) : shoe; loft(F, [[-0.06, 0, 0, 0.043], [-0.06, 0.047, 0.094, 0.043], [-0.056, 0.051, 0.098, 0.043], [-0.044, 0.051, 0.098, 0.043], [-0.042, 0.048, 0.094, 0.042], [-0.022, 0.05, 0.091, 0.04], [0, 0.047, 0.076, 0.026], [0.034, 0.0395, 0.045, -0.002], [0.036, 0.0355, 0.041, -0.002], [0.02, 0.034, 0.039, -0.002]], 15, { sq: 2.25, warp: sole, col: (x, y, z, i) => (i < 4 ? soleC : i > 7 ? tint(shoe, 0.6) : i > 6 ? tint(shoe, 0.85) : up) });
      if (near) tube(F, [[-0.028, 0.004, 0.072], [0, 0.013, 0.074], [0.028, 0.004, 0.072]], 0.0065, tint(shoe, new THREE.Color(shoe).r > 0.5 ? 0.82 : 1.6), 5, { flat: 0.5, up: [0, 1, 0.6] }); // strap over the instep
      loft(S, [[-0.345, 0.03], [-0.27, 0.033]], 10, { col: brief ? skinK : L.sock ?? '#EDEBF2' });
    }
  }

  // ---- head
  const Hd = (p) => [p[0], p[1] + 0.18, p[2]], blush = L.blush ?? (L.gender === 'P' || L.age === 'kanak'), pink = '#EC6B74', shadow = '#33302E';
  const bald = L.hair === 'none' && !fem, nu = N(fem ? 25 : 30), T0 = bald ? 0 : 36, nv = N(15), span = fem ? 112 : 180;
  put('head', Array.from({ length: nv + 1 }, (_, i) => Array.from({ length: fem ? nu + 1 : nu }, (_, j) => { const s = j / nu * 2 - 1; return headAt(i === nv ? 180 : mix(T0, 180, i / nv), sign(s) * abs(s) ** 1.4 * span, rnd); })), {
    closed: !fem, part: (x, y, z) => (z > 0.07 && y < 0.335 && y > 0.012 ? PART.muka : 0),
    col: (x, y, z) => { let c = skin; if (z > 0 && blush) { const d = (abs(x) - 0.118 * rnd) ** 2 + (y - 0.118) ** 2; c = blend(skin, pink, 0.42 * exp(-d / 0.0011)); } if (L.beard === 'stubble' && z > -0.03) c = blend(c, shadow, 0.42 * sm((mix(0.085, 0.16, sm((abs(x) - 0.05) / 0.12)) - y) / 0.03) * sm((z + 0.03) / 0.05)); return y < 0.03 ? tint(c, 0.9) : c; },
  });
  const lash = L.gender === 'P';
  for (const [k, n] of SIDES) {
    const E = 'eye_' + n, I = 'iris_' + n, lid = Array.from({ length: 8 }, (_, i) => { const a = mix(-70, 86, i / 7) * D; return [k * sin(a) * 0.0445, cos(a) * 0.0535, 0.007 + 0.006 * cos(a)]; });
    bump(E, [0, 0, 0], [0.0435, 0.0525, 0.02], '#FCFBF8', 16, 4); bump(I, [0, -0.003, 0.0115], [0.031, 0.0375, 0.0125], L.eye ?? '#5A3A24', 14); bump(I, [0, -0.002, 0.0155], [0.021, 0.0265, 0.011], '#17120F', 12); bump(I, [0.011, 0.014, 0.0245], [0.0095, 0.011, 0.004], '#FFFFFF', 8, 2); if (near) bump(I, [-0.01, -0.016, 0.0235], [0.005, 0.0055, 0.003], '#FFFFFF', 6, 2);
    tube(E, lid, (t) => 0.0058 * sin(Math.PI * mix(0.16, 0.86, t)) + 0.0004, '#241A16', 4, { flat: 0.8 });
    if (lash && near) for (const [a, l] of [[62, 0.018], [44, 0.015]]) { const x = k * sin(a * D), y = cos(a * D); tube(E, [[x * 0.043, y * 0.051, 0.01], [x * (0.043 + l * 0.6), y * (0.051 + l * 0.6), 0.011], [x * (0.043 + l) , y * (0.051 + l) + 0.003, 0.01]], (t) => 0.0036 * (1 - t) + 0.0005, '#241A16', 4); }
    tube('brow_' + n, [-0.032, -0.014, 0.006, 0.03].map((x, i) => [x * k, [-0.006, 0.003, 0.005, -0.004][i], (faceZ(k * 0.078 + x * k, 0.246) - 0.18) + 0.003]), (t) => 0.0075 * (0.5 + 0.5 * sin(Math.PI * mix(0.25, 0.95, t))), L.hair !== 'none' ? hairC : '#2A2420', 5, { flat: 0.55 });
    if (!fem) { const x = headAt(94, k * 90, rnd)[0]; ball('head', [x + k * 0.004, 0.165, -0.004], [0.017, 0.036, 0.027], skin, 10, [0, k * 18, k * 6]); bump('head', [x + k * 0.013, 0.166, 0.004], [0.0165, 0.024, 0.0095], blend(skin, '#7A3B2A', 0.35), 9, 2, [0, k * 72, 0]); }
  }
  bump('head', [0, 0.144, 0.191], [0.021, 0.018, 0.021], blend(skin, '#C4553A', 0.12), 12, 4);
  tube('smile', Array.from({ length: 9 }, (_, i) => { const x = mix(-0.031, 0.031, i / 8), y = 0.012 * (x / 0.031) ** 2 - 0.004; return [x, y, faceZ(x, y + 0.083) - 0.17 + 0.0015]; }), (t) => 0.0046 * sin(Math.PI * mix(0.14, 0.86, t)), '#6B2E2A', 5);
  bump('open', [0, 0, 0], [0.028, 0.03, 0.016], '#5E1F28', 14); if (near) { bump('open', [0, -0.012, 0.0055], [0.018, 0.0135, 0.0125], '#E0707A', 8); bump('open', [0, 0.0185, 0.0075], [0.017, 0.0055, 0.006], '#FFFFFF', 8, 2); }
  if (L.beard === 'trim' || L.beard === 'full') { // a shell on the jaw, cut out under the mouth
    const full = L.beard === 'full', c = L.beard_color ?? hairC, n = N(22), U = [[0, 126], [16, 124], [30, 111], [50, 107], [78, 90], [92, 86]];
    put('head', Array.from({ length: 7 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => { const ph = mix(-90, 90, j / n), t = clamp((i - 0.4) / 5.2, 0, 1), e = i === 0 || i === 6 || j === 0 || j === n, th = mix(curve(U, abs(ph)), 168, t), p = headAt(th, ph, rnd, e ? 0.985 : 1 + (full ? 0.13 : 0.055) * (0.45 + 0.55 * sin(Math.PI * t)) * (1 - 0.6 * (abs(ph) / 90) ** 3)); if (full && !e) p[1] -= 0.03 * sin(Math.PI * t) * max(0, cos(ph * D)) ** 2 * (j % 2 ? 1 : 1.3); return p; })), { col: (x, y, z, i, j) => tint(c, j % 2 ? 1 : 0.92) });
  }
  if (L.moustache != null) for (const k of [-1, 1]) tube('head', [[k * 0.002, 0.117], [k * 0.02, 0.116], [k * 0.038, 0.107], [k * 0.05, 0.094]].map(([x, y]) => [x, y, faceZ(x, y) + 0.005]), (t) => mix(0.0125, 0.003, t * t), L.moustache, 6, { flat: 0.75 });
  if (L.glasses) { const g = '#2E2A2A'; for (const k of [-1, 1]) { tube('head', Array.from({ length: N(18) }, (_, i) => { const a = i / N(18) * PI2; return [k * 0.076 + cos(a) * 0.055, 0.175 + sin(a) * 0.058, 0.209 - 0.012 * (k * cos(a) + 1) * 0.6]; }), 0.0048, g, 5, { loop: true }); tube('head', [[k * 0.13, 0.182, 0.196], [k * 0.19 * rnd, 0.183, 0.1], [k * (fem ? 0.2 : 0.214) * rnd, 0.182, 0.004]], 0.0042, g, 5); } tube('head', [[-0.022, 0.18, 0.209], [0, 0.187, 0.212], [0.022, 0.18, 0.209]], 0.0045, g, 5); }

  if (!bald && L.hair !== 'none') { // hair: one shell from the crown to the hairline, sideburns in front of the ears, a jagged fringe
    const messy = L.hair === 'messy', A = near ? HAIR_A : HAIR_A.filter((_, i) => i % 2 === 0 || i === 9), ph = [...A, ...A.slice(1, -1).reverse().map((a) => -a)], R = near ? [0, 0.13, 0.27, 0.42, 0.57, 0.72, 0.87, 1] : [0, 0.2, 0.4, 0.6, 0.8, 1];
    const edge = (a, j) => curve(HAIR_E, abs(a)) + (abs(a) < 64 ? hat !== 'none' ? -5 : (j % 2 ? (messy ? 9 : 5) : -2) + (a < -8 ? -4 : 2) : abs(a) > 112 && j % 2 ? 4 : 0);
    const body = (t, a, j) => { const lift = 1.06 + 0.03 * (1 - t) + (messy ? 0.022 * sin(j * 2.3 + t * 9) : 0.008 * sin(j * 1.7 + t * 3)) * sin(Math.PI * min(1, t * 1.05)); return headAt(edge(a, j) * t, a, rnd, (t === 1 ? 1.035 : lift) + (near ? 0 : hat === 'none' ? 0.035 : 0.035 * max(0, 2 * t - 1))); }; // the coarse far shell stands off a little more, except under a hat
    put('head', [...R.map((t) => ph.map((a, j) => body(t, a, j))), ph.map((a, j) => headAt(edge(a, j) + 0.5, a, rnd, 0.985))], { closed: true, part: (x, y) => (y > 0.25 ? PART.kepala : 0), col: (x, y, z, i, j) => tint(hairC, i > R.length - 1 ? 0.6 : j % 2 ? 1.05 : 1) });
    if (messy && hat === 'none') for (const [th, a, s, r] of [[14, 20, 1.1, 50], [30, -48, 1, -30], [34, 62, 1, 40], [36, 150, 0.95, 150], [32, -140, 1, -150], [20, 0, 0.9, 0]]) { const p = headAt(th, a, rnd, 1.03), N0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(p[0], p[1] - 0.18, p[2]).normalize()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r * D, 0))); loft('head', [[-0.02, 0.055, 0.045, -0.01], [0.022, 0.044, 0.032, 0], [0.05, 0.024, 0.017, 0.02], [0.066, 0, 0, 0.045]].map((v) => v.map((x) => x * s)), 8, { col: tint(hairC, 1.1), m: new THREE.Matrix4().compose(new THREE.Vector3(...p), N0, new THREE.Vector3(1, 1, 1)), part: PART.kepala }); }
  }
  const T = (rx) => M([0, 0.18, 0], [rx, 0, 0]);
  if (hat === 'songkok') loft('head', [[0.086, 0.184 * rnd, 0.187], [0.082, 0.199 * rnd, 0.204], [0.096, 0.2 * rnd, 0.205], [0.099, 0.197 * rnd, 0.202], [0.16, 0.19 * rnd, 0.196], [0.222, 0.18 * rnd, 0.187], [0.228, 0.174 * rnd, 0.181], [0.221, 0.165 * rnd, 0.171], [0.227, 0.02, 0.15], [0.227, 0, 0]], 26, { m: T(L.solat ? -24 : -5), col: (x, y, z, i) => tint(hc, i < 3 ? 1.12 : i === 6 ? 1.14 : i > 7 ? 1.03 : 1) });
  else if (hat === 'kopiah') { const R = [0, 13, 26, 39, 50, 53, 62, 65, 63]; put('head', R.map((t, i) => Array.from({ length: N(24) }, (_, j) => { const p = headAt(t, j / N(24) * 360, rnd, i === 8 ? 1.03 : i > 4 ? 1.128 : 1.118); p[1] -= 0.18; return p; })), { closed: true, m: T(L.solat ? -20 : -9), col: (x, y, z, i, j) => tint(hc, i === 4 || i === 5 ? 0.82 : i > 6 ? 0.8 : i === 2 && j % 2 ? 0.9 : 1) }); }
  else if (hat === 'serban') { // white cloth wound round in slanting folds, over a cap
    put('head', [0, 16, 32, 46].map((t) => Array.from({ length: N(20) }, (_, j) => { const p = headAt(t, j / N(20) * 360, rnd, 1.2); p[1] -= 0.18; return p; })), { closed: true, m: T(-6), col: tint(hc, 0.93) });
    for (const [i, y, r, h, tilt] of [[0, 0.092, 0.198, 0.036, 7], [1, 0.128, 0.196, 0.036, -8], [2, 0.163, 0.177, 0.034, 6], [3, 0.194, 0.146, 0.03, -5]]) loft('head', [[-1, 0.86], [-0.8, 1.02], [-0.2, 1.1], [0.4, 1.08], [0.9, 0.98], [1, 0.8]].map(([v, k]) => [y + v * h, r * k * rnd, r * k]), 24, { warp: (a, j) => 1 + 0.016 * sin(a * 9 + j * 1.6 + i * 2), m: M([0, 0.18, 0], [-6, i * 50, tilt]), col: (x, yy, z, j) => tint(hc, j === 0 || j === 5 ? 0.84 : i % 2 ? 0.97 : 1) });
  } else if (fem) { // tudung: a shell round the head open at the face, then a drape over the shoulders that lifts with the arms
    const n = N(30), OPEN = [[0, 47], [50, 52], [95, 57], [135, 62], [180, 71]], R = near ? [0, 0, 0.03, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1] : [0, 0, 0.06, 0.3, 0.6, 1], K = near ? [0.99, 1.045, 1.09, 1.118, 1.13, 1.13, 1.13, 1.12, 1.115, 1.11, 1.1] : [0.99, 1.06, 1.11, 1.125, 1.12, 1.1];
    put('head', R.map((t, i) => Array.from({ length: n }, (_, j) => { const b = j / n * 360, o = curve(OPEN, b > 180 ? 360 - b : b), al = mix(o, 180, t) * D, s = sin(al), k = K[i]; const th = Math.acos(clamp(s * cos(b * D), -1, 1)) / D, ph = Math.atan2(s * sin(b * D), cos(al)) / D; return headAt(th, ph, rnd, k); })), { closed: true, part: (x, y) => (y > 0.22 ? PART.kepala : 0), col: (x, y, z, i) => (i < 3 && L.tudung_len === 'telekung' ? LACE : tint(hc, i < 1 ? 0.6 : i < 3 ? 0.93 : 1)) });
    const tk = L.tudung_len === 'telekung', len = { pendek: [0.2, 0.275, 0.24], labuh: [0, 0.16, 0.02], telekung: [-0.02, -0.11, -0.22] }[L.tudung_len] ?? [0.1, 0.225, 0.12], sx = 0.215 * build; // hem height in front, at the arms, behind
    const TOP = [[0.45, 0.15, 0.13, -0.02, 'head'], [0.395, 0.135, 0.12, -0.012], [0.372, 0.172, 0.13, -0.008], [0.362, 0.225, 0.142, 0]];
    // telekung: rounder and longer. F2 = how far each ring has dropped from the shoulders to the hem; below the chest it moves like the shirt (cloth: waist and thighs), so nothing opens in rukuk or sujud
    const Rg = [...TOP, ...(tk ? [[0.34, 0.27, 0.15, 0.002], [0, 0.275, 0.165, 0.004], [0, 0.265, 0.172, 0.004], [0, 0.252, 0.178, 0.004], [0, 0.245, 0.182, 0.004], [0, 0.244, 0.182, 0.004], [0, 0.243, 0.183, 0.004], [0, 0.23, 0.17, 0.004]] : [[0.344, 0.284, 0.15, 0.002], [0, 0.302, 0.156, 0.003], [0, 0.3, 0.16, 0.005], [0, 0.289, 0.156, 0.005], [0, 0.278, 0.147, 0.004]])];
    const F2 = [0, 0, 0, 0, 0, ...(tk ? [0.25, 0.5, 0.74, 0.94, 0.945, 1, 0.97] : [0.5, 1, 1.02, 0.8])], E = Rg.length - 1;
    loft('torso', Rg.map((r) => [r[0], r[1] * mix(1, build, 0.95), r[2] * zk, r[3], r[4]]), 32, {
      sq: tk ? 2.1 : 2.4, y: (a, i, y) => (i < 5 ? y - (i === 4 ? 0.01 : 0) : mix(0.325, mix(len[1], cos(a) > 0 ? len[0] : len[2], cos(a) ** 2), F2[i])), warp: (a, i) => 1 + (i > 4 ? (tk ? 0.016 : 0.028) * cos(a * 7) * abs(cos(a)) : 0),
      w: (x, y, z, i) => { if (i === 0) return 'head'; const s = i < 2 ? 0 : sm((abs(x) - sx + 0.075) / 0.085) * (1 - sm((Math.hypot(y - 0.31, z) - 0.09) / 0.09)); return s < 0.01 ? (tk && y < 0.08 ? cloth(x, y) : 'torso') : [x < 0 ? 'arm_r' : 'arm_l', s, x < 0 ? 'sh_r' : 'sh_l', 1 - s]; },
      col: (x, y, z, i) => (tk && (i === E - 2 || i === E - 1) ? LACE : tint(hc, i >= E ? (tk ? 0.86 : 0.5) : i > E - 3 ? 0.9 : 1)),
    });
  }

  // ---- finish: smooth normals in the rest pose, then every vertex moves into its bone's space
  const cnt = pos.length / 3, nor = new Float32Array(cnt * 3), P = new Float32Array(pos);
  for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const o of [a, b, c]) { nor[o] += x; nor[o + 1] += y; nor[o + 2] += z; } }
  for (const [s, n] of tips) { const t = [0, 0, 0]; for (let i = s; i < s + n; i++) for (let k = 0; k < 3; k++) t[k] += nor[i * 3 + k]; for (let i = s; i < s + n; i++) for (let k = 0; k < 3; k++) nor[i * 3 + k] = t[k]; }
  for (let i = 0; i < cnt; i++) { const o = i * 3, l = Math.hypot(nor[o], nor[o + 1], nor[o + 2]) || 1; for (let k = 0; k < 3; k++) { nor[o + k] /= l; P[o + k] -= home[o + k]; } }
  const g = new THREE.BufferGeometry(), at = (n, a, s, z) => g.setAttribute(n, new THREE.BufferAttribute(a, s, z));
  at('position', P, 3); at('normal', nor, 3); at('color', new Float32Array(col), 3); at('part', new Float32Array(prt), 1); at('skinIndex', new Uint8Array(si), 4); at('skinWeight', new Uint8Array(sw), 4, true); g.setIndex(cnt > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1)); return g;
}

// everything a pose drives, as one flat list: joints first, then hips, eyes, mouth, fingers, gaze and the held thing
const NJ = JOINTS.length * 3, NF = NJ + 22, damp = (r, dt) => 1 - exp(-dt * r);
function flat(P, o) {
  let i = 0; for (const j of JOINTS) { const w = P[j]; o[i++] = w[0]; o[i++] = w[1]; o[i++] = w[2]; }
  o[i++] = P.x; o[i++] = P.y; o[i++] = P.z; o[i++] = P.eyes; o[i++] = P.mouth; o[i++] = P.look[0]; o[i++] = P.look[1];
  for (const w of [P.hip, P.grip.r, P.grip.l, P.propPos, P.propRot]) { o[i++] = w[0]; o[i++] = w[1]; o[i++] = w[2]; }
}
/** a damped spring towards `to`: s = [value, velocity] */
const spring = (s, to, k, c, dt) => { s[1] += ((to - s[0]) * k - s[1] * c) * dt; s[0] += s[1] * dt; return s[0]; };

export class Avatar {
  constructor(look = 'pemain_L') {
    this.root = new THREE.Group(); this.fig = new THREE.Group(); this.root.add(this.fig);
    this.blobY = 0.055; this.blobK = 1; blobs.live.add(this);
    this.b = {}; const bones = BONES.map(([n, par, x, y, z]) => { const o = new THREE.Bone(); o.rotation.order = 'YXZ'; o.position.set(x, y, z); this.b[n] = o; (par ? this.b[par] : this.fig).add(o); return o; });
    this.b.eye_r.rotation.y = -0.2; this.b.eye_l.rotation.y = 0.2;
    this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), mat); this.fig.add(this.mesh);
    this.mesh.bind(new THREE.Skeleton(bones, bones.map(() => EYE)), EYE); this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.75, 0), 1.1);
    this.far = false; this.mesh.onBeforeRender = (_, __, cam) => { const e = this.mesh.matrixWorld.elements, c = cam.matrixWorld.elements, d = (e[12] - c[12]) ** 2 + (e[14] - c[14]) ** 2, far = d > (this.far ? 484 : 625); if (far !== this.far) { this.far = far; this.mesh.geometry = far ? this.lo ??= buildGeometry(this.look, this.ready, 0.55) : this.hi; } }; // over 25 m away: half the triangles (from the next frame)
    this.P = newPose(); this.PU = newPose(); this.arms = ''; this.cur = new Float32Array(NF); this.from = new Float32Array(NF); this.to = new Float32Array(NF); this.u = 1; this.key = '';
    this.pts = {}; const pt = (n, par, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); this.b[par].add(o); this.pts[n] = o; };
    pt('head', 'head', 0, 0.18, 0); pt('mouth', 'head', 0, 0.09, 0.2); pt('hand_r', 'hand_r', 0, -0.06, 0); pt('hand_l', 'hand_l', 0, -0.06, 0); pt('foot_r', 'foot_r', 0, -0.06, 0.04); pt('foot_l', 'foot_l', 0, -0.06, 0.04);
    this.prop = new THREE.Group(); this.prop.rotation.order = 'YXZ'; this.prop.visible = false; this.fig.add(this.prop); this.pts.prop = this.pts.broom = this.prop;
    this.anim = 'idle'; this.blend = 0.2; this.t = Math.floor(Math.random() * 6) * 13 + Math.random() * 3.5; this.snap = true; this.phase = 0; this.steps = 0; this.speed = 0; this.lean = 0; this.once = 0;
    this.duck = 0; this.vy = 0; this.dip = [0, 0]; this.push = [0, 0]; this.sway = [0, 0]; this.swing = [0, 0]; this.lag = { r: 0, l: 0, y: 0, z: 0 }; this.v0 = 0; this.yaw0 = null; this.turn = 0; // springs: knees, body pitch, cloth back / sideways
    this.face = [...EMOTES.neutral]; this.emote = 'neutral'; this.blink = 0; this.blinkAt = 1 + Math.random() * 4; this.glance = [0, 0]; this.glanceAt = 2; this.talk = 0; this.ready = false;
    this.applyLook(look);
  }
  applyLook(raw) {
    const L = this.look = normLook(raw), ag = AGES[L.age], build = buildOf(L); this.model();
    this.scale = (L.size ?? 1) * ag[0]; this.fig.scale.setScalar(this.scale); this.stoop = ag[2]; this.height = 1.4 * this.scale;
    this.b.head.scale.setScalar(ag[1] * (L.solat ? 0.9 : 1)); this.sx = 0.215 * build; /* a child's full-size head would sit level with the hips in sujud */ for (const [k, n] of SIDES) this.b['arm_' + n].position.x = this.b['sh_' + n].position.x = k * this.sx;
    this.skirted = L.skirt ?? (L.style === 'kurung' || L.style === 'jubah');
  }
  model() { this.hi?.dispose(); this.lo?.dispose(); this.lo = null; this.far = false; this.mesh.geometry = this.hi = buildGeometry(this.look, this.ready); }
  setHeadwear(kind, color) { this.applyLook({ ...this.look, headwear: kind, ...(color != null && { headwear_color: color }) }); }
  /** ready to wash: sleeves rolled above the elbow, hems lifted, barefoot, bag and songkok off (the look itself is not changed) */
  set wudukReady(v) { if (this.ready === !!v) return; this.ready = !!v; this.model(); }
  get wudukReady() { return this.ready; }
  play(a, blend = 0.2) { this.anim = a; this.blend = blend; }
  async playOnce(a, sec = 1.2) { const my = ++this.once, back = this.anim === a ? 'idle' : this.anim; this.play(a); await new Promise((r) => setTimeout(r, sec * 1000)); if (my === this.once) this.play(back); }
  setEmote(e) { this.emote = EMOTES[e] ? e : 'neutral'; }
  point(n) { return this.pts[n] ?? this.root; }
  /** touching down at `speed` m/s: the knees give and push back */
  thud(speed) { this.dip[1] += min(5, speed * 0.8); }
  /** feed the ground speed each frame; the walk cycle follows distance so feet stay planted */
  move(speed, dt) { const v = this.speed = speed / this.scale; if (v > 0.02) this.phase += dt * PI2 * v / cycle(v); }
  update(dt) {
    this.t += dt; const P = this.P, b = this.b, v = this.speed, h = min(dt, 0.05), moving = this.anim === 'idle' || this.anim === 'walk';
    // turning on the spot takes small steps
    const m = this.fig.matrixWorld.elements, yaw = Math.atan2(m[8], m[10]); let dy = this.yaw0 == null ? 0 : yaw - this.yaw0; dy = Math.atan2(sin(dy), cos(dy)); if (abs(dy) > 1) dy = 0; this.yaw0 = yaw;
    this.turn += (dy / max(dt, 1e-3) - this.turn) * damp(12, dt); const step = moving ? sm((abs(this.turn) - 0.7) / 1.4) * (1 - min(1, v / 0.9)) : 0; if (step) this.phase += min(abs(dy), 0.3) * 2.6;
    P.g = this.look.gender; P.k = this.b.head.scale.x; P.sx = this.sx; const solat = this.anim.startsWith('solat_');
    const walking = moving && (v > 0.06 || step > 0.05), key = walking ? 'gait' + this.arms : moving ? this.arms || 'idle' : this.anim;
    if (key !== this.key) {
      const was = this.key; this.key = key; this.from.set(this.cur); this.u = 0; this.sat = key === 'sit' || was === 'sit';
      this.dur = this.sat ? max(0.5, this.blend) : moving && was.startsWith('gait') ? 0.24 : walking ? 0.12 : max(0.03, this.blend * 1.3); if (this.blend < 0.05 || this.snap) this.dur = 0.001; if (moving) this.blend = 0.2;
    }
    if (this.snap) { this.u = 1; this.snap = false; } this.u = min(1, this.u + dt / this.dur); const u = this.u, e = this.sat ? sm(u) : mix(sm(u), 1 - (1 - u) ** 2.4, 0.4);
    if (walking) { gait(P, this.phase, v, step, this.skirted ? 0.6 : 1); if (this.arms) this.overlay(P); const s = Math.floor(this.phase / Math.PI); if (s !== this.stepN) { this.stepN = s; this.steps++; } } else { pose(moving ? this.arms || 'idle' : this.anim, this.t, P, this.vy); if (this.skirted && this.anim === 'tendang0') { P.leg_r[0] *= 0.7; P.shin_r[0] *= 0.35; } } // the foot stays inside a long skirt

    // weight: leaning into a start, back on a stop, knees giving on a landing or before a hop
    const acc = clamp((v - this.v0) / max(dt, 1e-3) * 0.28, -9, 8); this.v0 = v; const push = spring(this.push, moving ? acc : 0, 150, 14, h), dip = clamp(spring(this.dip, this.duck * 0.1, 300, 24, h), -0.03, 0.17), fk = P.leg_r[0] || P.leg_l[0] || P.shin_r[0] || P.shin_l[0] || P.leg_r[2] || P.leg_l[2];
    P.torso[0] += push + this.stoop; P.hip[0] += push * 0.35; P.head[0] -= push * 0.6 + this.stoop * 0.7; P.torso[2] += this.lean; P.hip[2] += this.lean * 0.3;
    if (!fk) { P.y -= dip; P.torso[0] += dip * 130; P.head[0] -= dip * 70; P.arm_r[2] -= dip * 90; P.arm_l[2] += dip * 90; }
    if (this.sat && u < 1) { const l = sin(Math.PI * e); P.torso[0] += 17 * l; P.head[0] -= 8 * l; }
    if (fk) { // legs set by hand: keep the soles on the floor
      if (this.anim !== 'ride' && this.anim !== 'jump' && !solat) { let lo = 9; for (const n of ['r', 'l']) lo = min(lo, HIPY + P.y - cos(P['leg_' + n][0] * D) * cos(P['leg_' + n][2] * D) * THIGH - cos((P['leg_' + n][0] + P['shin_' + n][0]) * D) * SHIN); const up = HIPY - THIGH - SHIN - lo; if (up > 0 || P.y === 0) P.y += up; }
    } else for (const n of ['r', 'l']) { solveLeg(P, n); const l = P['leg_' + n]; l[0] -= P.hip[0]; l[1] -= P.hip[1]; l[2] -= P.hip[2]; }
    // arms: IK targets are in avatar space, bring them into (tilted) torso space
    for (const n of ['r', 'l']) if (P.ik[n].on) {
      const q = P.ik[n], k = n === 'r' ? -this.sx : this.sx, A = P['arm_' + n], F = P['fore_' + n]; inv(P.hip, q.t[0] - P.x, q.t[1] - HIPY - P.y, q.t[2] - P.z, T1); inv(P.torso, T1[0], T1[1], T1[2], T1); inv(P.hip, ...q.pole, T2); inv(P.torso, ...T2, T2);
      SH[0] = k; let s; if (q.palm) { T3[0] = T1[0]; T3[1] = T1[1]; T3[2] = T1[2]; for (let i = 0; i < 3; i++) { s = solve(SH, T1, T2); const x = T3[0] - s.elbow[0], y = T3[1] - s.elbow[1], z = T3[2] - s.elbow[2], l = 0.056 / (Math.hypot(x, y, z) || 1); T1[0] = T3[0] - x * l; T1[1] = T3[1] - y * l; T1[2] = T3[2] - z * l; } }
      s = solve(SH, T1, T2); for (let i = 0; i < 3; i++) { A[i] = mix(A[i], s.up[i] / D, q.w); F[i] = mix(F[i], s.fore[i] / D, q.w); }
    }

    // from the last pose into this one, the short way round
    const T = this.to, c = this.cur, f0 = this.from; flat(P, T); if (u < 1) for (let i = 0; i < NF; i++) { const w = i < NJ ? T[i] + Math.round((f0[i] - T[i]) / 360) * 360 : T[i]; c[i] = f0[i] + (w - f0[i]) * e; } else c.set(T);
    let i = 0; for (const j of JOINTS) { b[j].rotation.set(c[i] * D, c[i + 1] * D, c[i + 2] * D); i += 3; }
    const X = c[i], Y = c[i + 1], Z = c[i + 2], shut = c[i + 3], mouth = c[i + 4], lx = c[i + 5], ly = c[i + 6], hx = c[i + 7], hy = c[i + 8], hz = c[i + 9]; i += 10;
    b.body.position.set(X, HIPY + Y, Z); b.body.rotation.set(hx * D, hy * D, hz * D); b.torso.scale.set(1 + P.br * 0.004, 1 + P.br * 0.012, 1 + P.br * 0.02);
    // cloth: each half follows its thigh and shin, trailing a little behind the body
    const sw = spring(this.sway, clamp(v * 1.3, 0, 7) + push * 0.8, 70, 7, h), sz = spring(this.swing, clamp(this.turn * -1.6, -7, 7) + hz * 0.8, 60, 6, h), R = b.leg_r.rotation, Lg = b.leg_l.rotation, com = (R.x + Lg.x) / 2, dif = (R.x - Lg.x) / 2, qr = R.x + b.shin_r.rotation.x, ql = Lg.x + b.shin_l.rotation.x, com2 = (qr + ql) / 2, dif2 = (qr - ql) / 2, lap = max(sm((-com / D - 28) / 42), sm(((com2 - com) / D - 75) / 30)); // both knees folded deep: kneeling, the cloth follows the shins
    for (const [k, n] of SIDES) {
      const a = b['sk_' + n], a2 = b['sk2_' + n], g = b['leg_' + n].rotation, x = com * mix(0.82, 1, lap) - k * dif * 0.97 + sw * D * 0.25 * (1 - lap); a.rotation.set(x, 0, g.z * 0.9 + sz * D * 0.4); a.scale.z = 1 - (this.skirted ? 0.42 : 0.36) * sm(-com / D / 78);
      a2.position.set(sin(a.rotation.z) * THIGH, -cos(x) * THIGH - 0.02 * lap, -sin(x) * THIGH); a2.rotation.set(mix(clamp(com2 - k * dif2 * 0.62, -0.7, 0.42) + sw * D * 0.7, com2 - k * dif2, lap), 0, g.z * 0.8 + sz * D); a2.scale.z = mix(1, 0.62, lap);
      // bent joints, fingers
      const s = b['shin_' + n].rotation, r = b['fore_' + n].rotation, hd = b['hand_' + n]; b['knee_' + n].rotation.x = s.x / 2; b['elb_' + n].rotation.set(r.x / 2, 0, r.z / 2);
      const now = b['arm_' + n].rotation.x + r.x; this.lag[n] += (now - this.lag[n]) * damp(13, dt); if (!P.ik[n].on) hd.rotation.x += clamp((this.lag[n] - now) * 0.45, -0.45, 0.45); // hands follow through
      const fa = b['fa_' + n].rotation, fm = b['fm_' + n].rotation, fb = b['fb_' + n].rotation, open = min(0, c[i]) * D; fa.z = fm.z = b['fa2_' + n].rotation.z = b['fm2_' + n].rotation.z = -k * max(0, c[i]) * D; fb.z = b['fb2_' + n].rotation.z = -k * c[i + 1] * D; fa.x = open; fm.x = -open * 0.6; fb.x = c[i + 1] > 40 ? 0 : -open; b['th_' + n].rotation.y = -k * c[i + 2] * D; i += 3;
      if (n === 'r' && P.tunjuk && u > 0.5) fa.z = b.fa2_r.rotation.z = -k * P.tunjuk * D; // the index finger alone, in tahiyat
    }
    this.lag.y += (Y - this.lag.y) * damp(11, dt); this.lag.z += (b.torso.rotation.z - this.lag.z) * damp(9, dt); b.bag.position.y = 0.3 + clamp((this.lag.y - Y) * 0.5, -0.018, 0.018); b.bag.rotation.set(clamp((this.lag.y - Y) * 1.6, -0.02, 0.09), 0, (this.lag.z - b.torso.rotation.z) * 0.5);
    // face
    if ((this.blinkAt -= dt) <= 0) { this.blink = 1; this.blinkAt = 2 + Math.random() * 3.5; } this.blink = max(0, this.blink - dt * 8);
    if ((this.glanceAt -= dt) <= 0) { this.glanceAt = 1.2 + Math.random() * 3; this.glance = Math.random() < 0.55 ? [0, 0] : [Math.random() * 1.4 - 0.7, Math.random() * 0.8 - 0.4]; }
    const gx = clamp(lx || this.glance[0], -1, 1) * 0.0095, gy = clamp(ly || this.glance[1], -1, 1) * 0.0105, kg = damp(26, dt); for (const n of ['iris_r', 'iris_l']) { const q = b[n].position; q.x += (gx - q.x) * kg; q.y += (gy - q.y) * kg; q.z = -abs(q.x) * 0.2; }
    this.talk += (mouth - this.talk) * min(1, dt * 20); const f = this.face, ef = EMOTES[this.emote]; for (let k = 0; k < 5; k++) f[k] += (ef[k] - f[k]) * min(1, dt * 10);
    b.brow_r.position.y = b.brow_l.position.y = 0.246 + f[0]; b.brow_r.rotation.z = -f[1] * D; b.brow_l.rotation.z = f[1] * D;
    const o = min(1, f[4] + this.talk), op = o > 0.05; b.smile.scale.set(op ? 0.001 : f[2], op ? 0.001 : f[3] * 1.3, 1); b.open.scale.set(op ? 0.75 + o * 0.25 : 0.001, op ? 0.12 + o * 0.75 : 0.001, op ? 1 : 0.001); b.eye_r.scale.y = b.eye_l.scale.y = max(0.08, 1 - max(this.blink, shut) * 0.92);
    // held thing
    this.prop.visible = !!P.prop && !!this.prop.children.length;
    if (P.prop) { if (u < 1 && f0[i + 1] === 0) this.prop.position.set(T[i], T[i + 1], T[i + 2]); else this.prop.position.set(c[i], c[i + 1], c[i + 2]); this.prop.rotation.set(c[i + 3] * D, c[i + 4] * D, 0); }
  }
  /** work pose (sweep, carry) on the upper body while the legs walk */
  overlay(P) {
    const U = this.PU, bob = P.y; pose(this.arms, this.t, U);
    for (const j of JOINTS) if (!/leg|shin|foot/.test(j)) for (let i = 0; i < 3; i++) P[j][i] = U[j][i]; P.torso[1] -= P.hip[1]; P.torso[2] -= P.hip[2];
    for (const n of ['r', 'l']) { const a = P.ik[n], b = U.ik[n]; a.on = b.on; a.palm = b.palm; a.w = b.w; for (let i = 0; i < 3; i++) { a.t[i] = b.t[i]; a.pole[i] = b.pole[i]; P.grip[n][i] = U.grip[n][i]; } a.t[1] += bob * 0.8; }
    P.look[0] = U.look[0]; P.look[1] = U.look[1]; P.prop = U.prop; for (let i = 0; i < 3; i++) { P.propPos[i] = U.propPos[i]; P.propRot[i] = U.propRot[i]; } P.propPos[1] += bob * 0.8;
  }
  /** hold something while working: 'sweep' (a broom), 'carry' (a book or box), '' to stop */
  work(kind, colour) {
    this.arms = kind; for (const m of [...this.prop.children]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } if (!kind) return;
    const put = (g, c, y) => { const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c })); m.position.y = y; m.castShadow = true; this.prop.add(m); };
    if (kind === 'telefon') { put(new THREE.BoxGeometry(0.1, 0.19, 0.016), 0x10182c, 0); put(new THREE.BoxGeometry(0.088, 0.17, 0.018), 0x9fe0f0, 0); this.prop.children[1].position.z = -0.002; } else if (kind === 'pancing') put(new THREE.CylinderGeometry(0.01, 0.022, 2.1, 6), 0x8a5a33, 0.85); else if (kind === 'sweep') { put(new THREE.CylinderGeometry(0.018, 0.018, 1.25, 6), 0x8a6a43, -0.18); put(new THREE.BoxGeometry(0.36, 0.2, 0.1), colour ?? 0xc9a15c, -0.86); }
    else { put(new THREE.BoxGeometry(0.3, 0.07, 0.38), colour ?? 0xb07a4a, 0); put(new THREE.BoxGeometry(0.28, 0.05, 0.385), 0xf6f1e4, 0); }
  }
  dispose() { blobs.live.delete(this); this.root.removeFromParent(); this.hi.dispose(); this.lo?.dispose(); this.mesh.skeleton.dispose(); }
}
const T1 = [0, 0, 0], T2 = [0, 0, 0], T3 = [0, 0, 0], SH = [0, 0.31, 0], V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
function inv(deg, x, y, z, out) { V.set(x, y, z).applyQuaternion(Q.setFromEuler(E.set(deg[0] * D, deg[1] * D, deg[2] * D, 'YXZ')).invert()); out[0] = V.x; out[1] = V.y; out[2] = V.z; }
