// Low-poly chibi characters. Each avatar is ONE skinned mesh (one draw call): every part is rigidly bound to one bone and stored
// in that bone's own space (identity bind matrices), so posing is just rotating bones and the GPU does the rest.
//   const a = new Avatar('ustaz_hakim' | lookObject);  scene.add(a.root)
//   a.applyLook(look)  a.setHeadwear(kind, colour)  a.play(anim, blend)  a.playOnce(anim)  a.setEmote(name)  a.wudukReady = bool
//   a.move(speed, dt)  distance-driven walk/run;  a.update(dt);  a.point('hand_r'|'mouth'|...) -> Object3D
// Faces +Z, feet at y = 0, right hand on -X. Red line 1: no prayer pose exists here or in pose.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PRESETS } from './presets.js';
import { JOINTS, HIPX, HIPY, UPPER, FORE, THIGH, SHIN, newPose, pose, gait, solve } from './pose.js';

const AGES = { kanak: [1, 1, 0], remaja: [1.14, 0.94, 0], dewasa: [1.215, 0.89, 0], warga: [1.19, 0.9, 9] }; // node scale, head scale, stoop degrees
const EMOTES = { neutral: [0, 0, 1, 0.7, 0], happy: [0.008, -3, 1.15, 1.5, 0], think: [0.004, 8, 0.7, 0.25, 0], surprised: [0.022, -6, 0.6, 0.3, 0.65], sleepy: [-0.012, -10, 0.8, 0.5, 0], proud: [0.006, 3, 1.2, 1.2, 0] };
const D = Math.PI / 180;

const cache = new Map();
const memo = (k, f) => { let g = cache.get(k); if (!g) { g = f(); g.deleteAttribute('uv'); cache.set(k, g); } return g; };
const sph = (r, seg = 14) => memo(`s${r}_${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(4, seg >> 1)));
const cap = (r, h) => memo(`c${r}_${h}`, () => new THREE.CapsuleGeometry(r, Math.max(0.001, h - r * 2), 3, 10));
const cyl = (t, b, h, seg = 18) => memo(`y${t}_${b}_${h}_${seg}`, () => new THREE.CylinderGeometry(t, b, h, seg));
const box = (x, y, z) => memo(`b${x}_${y}_${z}`, () => new THREE.BoxGeometry(x, y, z));
const tor = (a, b) => memo(`t${a}_${b}`, () => new THREE.TorusGeometry((a + b) / 2, (b - a) / 2, 7, 18).rotateX(Math.PI / 2));
const dome = (r, deg) => memo(`d${r}_${deg}`, () => new THREE.SphereGeometry(r, 20, 7, 0, Math.PI * 2, 0, deg * D));
const arc = () => memo('arc', () => new THREE.RingGeometry(0.0555, 0.0645, 9, 1, 238 * D, 64 * D));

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

const BONES = [ // name, parent
  ['body', null], ['torso', 'body'], ['tunic', 'body'], ['skirt', 'body'], ['head', 'torso'], ['eye_r', 'head'], ['eye_l', 'head'], ['brow_r', 'head'], ['brow_l', 'head'], ['smile', 'head'], ['open', 'head'],
  ['arm_r', 'torso'], ['fore_r', 'arm_r'], ['slv_r', 'fore_r'], ['hand_r', 'fore_r'], ['arm_l', 'torso'], ['fore_l', 'arm_l'], ['slv_l', 'fore_l'], ['hand_l', 'fore_l'],
  ['leg_r', 'body'], ['shin_r', 'leg_r'], ['leg2_r', 'shin_r'], ['foot_r', 'shin_r'], ['leg_l', 'body'], ['shin_l', 'leg_l'], ['leg2_l', 'shin_l'], ['foot_l', 'shin_l'],
];
const BI = Object.fromEntries(BONES.map(([n], i) => [n, i]));
const EYE = new THREE.Matrix4();

function normLook(raw) {
  const l = { ...(typeof raw === 'string' ? PRESETS[raw] ?? PRESETS.extra_1 : raw) }, fem = l.gender === 'P';
  l.gender = fem ? 'P' : 'L'; if (!AGES[l.age]) l.age = 'kanak';
  l.style ??= fem ? 'kurung' : 'melayu';
  if (!l.headwear) { if (l.tudung != null) { l.headwear = 'tudung'; l.headwear_color = l.tudung; } else if (l.kopiah != null) { l.headwear = 'kopiah'; l.headwear_color = l.kopiah; } else l.headwear = fem ? 'tudung' : 'none'; }
  if (fem) l.headwear = 'tudung';
  l.hair ??= fem ? 'none' : 'short'; l.seluar ??= l.kain;
  return l;
}

function buildGeometry(L) {
  const parts = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const add = (bone, geo, col, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) => {
    const g = geo.clone().applyMatrix4(m4.compose(p.set(...pos), q.setFromEuler(e.set(rot[0] * D, rot[1] * D, rot[2] * D, 'YXZ')), s.set(...scl)));
    const n = g.attributes.position.count, ca = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4); c.set(col);
    for (let i = 0; i < n; i++) { ca[i * 3] = c.r; ca[i * 3 + 1] = c.g; ca[i * 3 + 2] = c.b; si[i * 4] = BI[bone]; sw[i * 4] = 255; }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); parts.push(g);
  };
  const st = L.style, build = (L.build ?? 1) * (L.fit_atas === 'ketat' ? 0.82 : 1), skin = L.skin ?? '#D9A07A', baju = L.baju ?? (st === 'melayu' ? '#F4EFE4' : '#186A72'), top = st === 'vest' ? L.vest ?? baju : baju;
  const seluar = L.seluar ?? '#24324A', kain = L.kain ?? baju, long = L.skirt ?? (st === 'kurung' || st === 'jubah'), pants = long ? kain : seluar, shoe = L.shoe ?? '#2B2B33';
  add('torso', cap(0.165, 0.46), top, [0, 0.17, 0], undefined, [build, 1, 0.8]); add('body', sph(0.15), pants, [0, -0.03, 0], undefined, [build, 0.72, 0.85]);
  const hem = { melayu: 0.5, kemeja: 0.54, tshirt: 0.57, vest: 0.54, kurung: 0.38, jubah: 0.5 }[st] ?? 0.5, h = 0.7 - hem;
  add('tunic', cyl(0.152 * build, (st === 'kurung' ? 0.22 : st === 'kemeja' ? 0.2 : 0.19) * build, h), top, [0, (0.7 + hem) / 2 - HIPY, 0], undefined, [1, 1, 0.86]);
  add('torso', cyl(0.062, 0.07, 0.1, 10), skin, [0, 0.37, 0]);
  if (long) { const t = st === 'kurung' ? 0.52 : 0.55; add('skirt', cyl(0.19 * build, st === 'jubah' ? 0.24 : 0.235, t - 0.06), st === 'kurung' || L.skirt != null ? kain : baju, [0, -(t - 0.06) / 2, 0], undefined, [1, 1, 0.9]); }
  if (L.samping != null && st === 'melayu') add('body', cyl(0.205 * build, 0.225 * build, 0.22), L.samping, [0, 0.51 - HIPY, 0], undefined, [1, 1, 0.88]);
  if (L.apron != null) add('torso', box(0.2, 0.34, 0.03), L.apron, [0, 0, 0.158], [6, 0, 0]);
  if (L.bag != null) { add('torso', box(0.22, 0.28, 0.1), L.bag, [0, 0.12, -0.17]); for (const k of [-1, 1]) add('torso', box(0.03, 0.34, 0.03), L.bag, [k * 0.1 * build, 0.17, 0]); }
  if (L.lanyard != null) { for (const k of [-1, 1]) add('torso', box(0.012, 0.3, 0.012), L.lanyard, [k * 0.045, 0.2, 0.134], [0, 0, k * 10]); add('torso', box(0.07, 0.09, 0.012), L.lanyard, [0, 0.05, 0.14]); }
  // head: everything offset by the head centre (0.18 above the neck joint)
  const H = (geo, col, pos = [0, 0, 0], rot, scl) => add('head', geo, col, [pos[0], pos[1] + 0.18, pos[2]], rot, scl);
  const rnd = L.face_round ?? 1, hairC = L.hair_color ?? '#1B1B1F', dark = '#1B1B1F', blend = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
  H(sph(0.2, 22), skin, undefined, undefined, [rnd, 1, 1]); for (const k of [-1, 1]) H(sph(0.035, 8), skin, [k * 0.195 * rnd, -0.015, 0], undefined, [0.55, 1, 0.8]);
  for (const [k, n] of [[-1, 'r'], [1, 'l']]) {
    add('eye_' + n, sph(0.05, 12), '#FAFAFA', undefined, undefined, [1, 1.12, 0.45]); add('eye_' + n, sph(0.031, 10), dark, [0, -0.004, 0.017], undefined, [1, 1.1, 0.45]); add('eye_' + n, sph(0.009, 6), '#FFFFFF', [0.011, 0.013, 0.03], undefined, [1, 1, 0.6]);
    add('brow_' + n, box(0.05, 0.011, 0.012), L.hair !== 'none' ? hairC : '#2A2420');
    if (L.blush ?? (L.gender === 'P' || L.age === 'kanak')) H(sph(0.03, 8), blend(skin, '#E8707A', 0.4), [k * 0.12 * rnd, -0.05, 0.148], [0, k * 40, 0], [1, 0.6, 0.3]);
  }
  H(sph(0.022, 8), blend(skin, '#000000', 0.08), [0, -0.035, 0.196], undefined, [1, 0.9, 0.9]);
  if (L.beard && L.beard !== 'none') { const b = L.beard === 'full' ? 1.18 : 1; H(sph(0.15, 14), L.beard === 'stubble' ? blend(skin, '#33302E', 0.45) : L.beard_color ?? hairC, [0, -0.125, 0.018], undefined, [b, 0.6 * b, 1]); }
  add('smile', arc(), '#5A2A2A'); add('open', sph(0.03, 10), '#6A2B33');
  if (L.moustache != null) H(cap(0.012, 0.075), L.moustache, [0, -0.062, 0.192], [0, 0, 90]);
  if (L.glasses) { for (const k of [-1, 1]) { H(tor(0.034, 0.05), '#2E2A2A', [k * 0.075, -0.004, 0.198], [90, 0, 0]); H(box(0.006, 0.006, 0.17), '#2E2A2A', [k * 0.185 * rnd, 0, 0.105]); } H(box(0.034, 0.008, 0.008), '#2E2A2A', [0, 0.012, 0.2]); }
  if (L.hair !== 'none') {
    H(dome(0.213, L.headwear === 'none' ? 96 : 88), hairC, undefined, [-35, 0, 0], [rnd, 1, 1]);
    if (L.hair === 'messy') { H(sph(0.055, 8), hairC, [0.05, 0.205, 0.07], undefined, [1, 0.8, 1]); H(sph(0.05, 8), hairC, [-0.07, 0.2, 0.02], undefined, [1, 0.8, 1]); H(sph(0.045, 8), hairC, [0, 0.215, -0.05], undefined, [1, 0.8, 1]); }
  }
  const hc = L.headwear_color ?? '#16202F';
  if (L.headwear === 'songkok') H(cyl(0.148, 0.165, 0.12), hc, [0, 0.168, -0.004], [-5, 0, 0]);
  else if (L.headwear === 'kopiah') H(dome(0.222, 60), hc, undefined, [-8, 0, 0]);
  else if (L.headwear === 'serban') { H(dome(0.226, 70), hc, [0, 0.005, 0], [-6, 0, 0]); H(tor(0.172, 0.236), hc, [0, 0.1, -0.005], [-6, 0, 0]); H(tor(0.13, 0.2), hc, [0, 0.17, -0.01], [-4, 0, 7]); H(sph(0.06, 10), hc, [0, 0.222, -0.02], undefined, [1, 0.7, 1]); }
  else if (L.headwear === 'tudung') {
    H(dome(0.224, 96), hc, undefined, [-35, 0, 0]); H(cyl(0.17, 0.2, 0.22), hc, [0, -0.2, -0.04], undefined, [1, 1, 0.92]);
    const [y, z, sc] = { pendek: [0.33, -0.012, [0.78, 0.42, 0.74]], labuh: [0.215, -0.01, [1.04, 0.95, 0.86]] }[L.tudung_len] ?? [0.255, -0.012, [1, 0.78, 0.84]]; add('torso', sph(0.235, 18), hc, [0, y, z], undefined, sc);
  }
  for (const [k, n] of [[-1, 'r'], [1, 'l']]) {
    add('arm_' + n, cap(0.05, UPPER + 0.06), baju, [0, -UPPER * 0.49, 0]); if (L.sleeve !== 'pendek') add('slv_' + n, cap(0.046, FORE + 0.05), baju, [0, -(FORE + 0.05) / 2, 0]); add('fore_' + n, cap(0.04, FORE + 0.03), skin, [0, -FORE * 0.47, 0]);
    add('hand_' + n, sph(0.045, 10), skin, [0, -0.05, 0], undefined, [1, 1.2, 0.72]); add('hand_' + n, sph(0.02, 6), skin, [-k * 0.04, -0.035, 0.022], [0, 0, -k * 20], [0.9, 1.6, 0.9]);
    const t = L.fit_bawah === 'ketat' ? 0.9 : 1;
    add('leg_' + n, cap(0.065, 0.28), pants, [0, -0.1, 0]); if (L.pants !== 'pendek') add('leg2_' + n, cap(0.056, 0.38), pants, [0, -0.19, 0], undefined, [t, 1, t]); add('shin_' + n, cap(0.05, 0.36), skin, [0, -0.15, 0]); add('foot_' + n, sph(0.05, 10), shoe, [0, -0.02, 0.04], undefined, [1, 0.8, 1.9]);
  }
  const g = mergeGeometries(parts); for (const x of parts) x.dispose(); return g;
}

export class Avatar {
  constructor(look = 'pemain_L') {
    this.root = new THREE.Group(); this.fig = new THREE.Group(); this.root.add(this.fig);
    this.blobY = 0.055; this.blobK = 1; blobs.live.add(this);
    this.b = {}; const bones = BONES.map(([n, par]) => { const o = new THREE.Bone(); o.rotation.order = 'YXZ'; this.b[n] = o; (par ? this.b[par] : this.fig).add(o); return o; });
    const b = this.b; b.head.position.y = 0.38;
    for (const [k, n] of [[-1, 'r'], [1, 'l']]) {
      b['eye_' + n].position.set(k * 0.075, 0.176, 0.178); b['brow_' + n].position.set(k * 0.078, 0.246, 0.186); b['fore_' + n].position.y = -UPPER; b['slv_' + n].position.y = 0.036; b['hand_' + n].position.y = -FORE;
      b['leg_' + n].position.x = k * HIPX; b['shin_' + n].position.y = -THIGH; b['leg2_' + n].position.y = 0.04; b['foot_' + n].position.y = -SHIN;
    }
    b.smile.position.set(0, 0.14, 0.186); b.open.position.set(0, 0.088, 0.178);
    this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), mat); this.fig.add(this.mesh);
    this.mesh.bind(new THREE.Skeleton(bones, bones.map(() => EYE)), EYE); this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.75, 0), 1.1);
    this.P = newPose(); this.PU = newPose(); this.arms = ''; this.cur = {}; for (const j of JOINTS) this.cur[j] = [0, 0, 0];
    this.pts = {}; const pt = (n, par, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); b[par].add(o); this.pts[n] = o; };
    pt('head', 'head', 0, 0.18, 0); pt('mouth', 'head', 0, 0.09, 0.2); pt('hand_r', 'hand_r', 0, -0.06, 0); pt('hand_l', 'hand_l', 0, -0.06, 0); pt('foot_r', 'foot_r', 0, -0.06, 0.04); pt('foot_l', 'foot_l', 0, -0.06, 0.04);
    this.prop = new THREE.Group(); this.prop.rotation.order = 'YXZ'; this.prop.visible = false; this.fig.add(this.prop); this.pts.prop = this.pts.broom = this.prop;
    this.anim = 'idle'; this.rate = 15; this.t = Math.random() * 6; this.snap = true; this.phase = 0; this.speed = 0; this.gaitK = 0; this.runK = 0; this.lean = 0; this.once = 0;
    this.y = this.z = 0; this.face = [...EMOTES.neutral]; this.emote = 'neutral'; this.blink = 0; this.blinkAt = 1 + Math.random() * 4; this.shut = 0; this.talk = 0; this.ready = false;
    this.applyLook(look);
  }
  applyLook(raw) {
    const L = this.look = normLook(raw), ag = AGES[L.age], build = (L.build ?? 1) * (L.fit_atas === 'ketat' ? 0.82 : 1);
    this.mesh.geometry.dispose(); this.mesh.geometry = buildGeometry(L);
    this.scale = (L.size ?? 1) * ag[0]; this.fig.scale.setScalar(this.scale); this.stoop = ag[2]; this.height = 1.4 * this.scale;
    this.b.head.scale.setScalar(ag[1]); this.sx = 0.215 * build; for (const [k, n] of [[-1, 'r'], [1, 'l']]) this.b['arm_' + n].position.set(k * this.sx, 0.31, 0);
    this.skirted = L.skirt ?? (L.style === 'kurung' || L.style === 'jubah'); this.b.skirt.position.y = (L.style === 'kurung' ? 0.52 : 0.55) - HIPY; this.wudukReady = this.ready;
  }
  setHeadwear(kind, color) { this.applyLook({ ...this.look, headwear: kind, ...(color != null && { headwear_color: color }) }); }
  /** sleeves to the elbow, trouser / kain hem lifted */
  set wudukReady(v) { this.ready = !!v; for (const n of ['r', 'l']) { this.b['slv_' + n].scale.y = v ? 0.3 : 1; this.b['leg2_' + n].scale.y = v ? 0.55 : 1; } this.b.skirt.scale.y = v ? 0.5 : 1; }
  get wudukReady() { return this.ready; }
  play(a, blend = 0.2) { this.anim = a; this.rate = 3 / Math.max(blend, 0.02); }
  async playOnce(a, sec = 1.2) { const my = ++this.once, back = this.anim === a ? 'idle' : this.anim; this.play(a); await new Promise((r) => setTimeout(r, sec * 1000)); if (my === this.once) this.play(back); }
  setEmote(e) { this.emote = EMOTES[e] ? e : 'neutral'; }
  point(n) { return this.pts[n] ?? this.root; }
  /** feed the ground speed each frame; the walk cycle follows distance so feet stay planted */
  move(speed, dt) { this.speed = speed; this.phase += dt * speed * (2.26 - 0.4 * this.runK) / this.scale; }
  update(dt) {
    this.t += dt; const P = this.P, b = this.b, moving = this.anim === 'idle' || this.anim === 'walk';
    const damp = (r) => 1 - Math.exp(-dt * r);
    this.gaitK += ((moving ? Math.min(1, this.speed / 2.2) : 0) - this.gaitK) * damp(12); this.runK += (Math.min(1, Math.max(0, (this.speed - 4.6) / 2)) - this.runK) * damp(9);
    let k = this.snap ? 1 : damp(this.rate); this.snap = false;
    if (moving && this.gaitK > 0.02) { gait(P, this.phase, this.gaitK, this.runK); k = Math.max(k, damp(28)); if (this.skirted) for (const j of ['leg_r', 'leg_l', 'shin_r', 'shin_l']) P[j][0] *= 0.75; if (this.arms) this.overlay(P); } else pose(moving ? this.arms || 'idle' : this.anim, this.t, P);
    // arms: IK targets are in avatar space, bring them into (tilted) torso space
    for (const n of ['r', 'l']) if (P.ik[n].on) {
      const q = P.ik[n], bp = [0, HIPY + P.y, P.z];
      inv(P.torso, q.t[0] - bp[0], q.t[1] - bp[1], q.t[2] - bp[2], T1); inv(P.torso, ...q.pole, T2);
      const s = solve([n === 'r' ? -this.sx : this.sx, 0.31, 0], T1, T2); for (let i = 0; i < 3; i++) { P['arm_' + n][i] = s.up[i] / D; P['fore_' + n][i] = s.fore[i] / D; }
    }
    if (this.stoop) { P.torso[0] += this.stoop; P.head[0] -= this.stoop * 0.7; }
    P.torso[2] += this.lean;
    for (const j of JOINTS) { const c = this.cur[j], w = P[j]; for (let i = 0; i < 3; i++) c[i] += (w[i] * D - c[i]) * k; b[j].rotation.set(c[0], c[1], c[2]); }
    b.tunic.rotation.x = this.cur.torso[0] * 0.4; this.y += (P.y - this.y) * k; this.z += (P.z - this.z) * k; b.body.position.set(0, HIPY + this.y, this.z);
    b.torso.scale.set(1, 1 + P.br * 0.012, 1 + P.br * 0.018);
    // face
    if ((this.blinkAt -= dt) <= 0) { this.blink = 1; this.blinkAt = 2 + Math.random() * 3.5; } this.blink = Math.max(0, this.blink - dt * 8);
    this.shut += (P.eyes - this.shut) * k; this.talk += (P.mouth - this.talk) * Math.min(1, dt * 20); const f = this.face, ef = EMOTES[this.emote]; for (let i = 0; i < 5; i++) f[i] += (ef[i] - f[i]) * Math.min(1, dt * 10);
    b.brow_r.position.y = b.brow_l.position.y = 0.246 + f[0]; b.brow_r.rotation.z = -f[1] * D; b.brow_l.rotation.z = f[1] * D; b.smile.scale.set(f[2], f[3], 1);
    const o = Math.min(1, f[4] + this.talk); b.open.scale.set(o > 0.05 ? 1 : 0.001, o > 0.05 ? 0.1 + o * 0.75 : 0.001, 0.4); b.eye_r.scale.y = b.eye_l.scale.y = Math.max(0.08, 1 - Math.max(this.blink, this.shut) * 0.92);
    // held prop follows the hands
    this.prop.visible = !!P.prop && !!this.prop.children.length;
    if (P.prop) { const q = this.prop; q.position.lerp(V.set(...P.propPos), k); q.rotation.x += (P.propRot[0] * D - q.rotation.x) * k; q.rotation.y += (P.propRot[1] * D - q.rotation.y) * k; }
  }
  /** work pose (sweep, carry) on the upper body while the legs walk */
  overlay(P) {
    const U = this.PU; pose(this.arms, this.t, U);
    for (const j of JOINTS) if (!/leg|shin|foot/.test(j)) for (let i = 0; i < 3; i++) P[j][i] = U[j][i];
    for (const n of ['r', 'l']) { const a = P.ik[n], b = U.ik[n]; a.on = b.on; for (let i = 0; i < 3; i++) { a.t[i] = b.t[i]; a.pole[i] = b.pole[i]; } }
    P.prop = U.prop; for (let i = 0; i < 3; i++) { P.propPos[i] = U.propPos[i]; P.propRot[i] = U.propRot[i]; }
  }
  /** hold something while working: 'sweep' (a broom), 'carry' (a book or box), '' to stop */
  work(kind, colour) {
    this.arms = kind; for (const m of [...this.prop.children]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } if (!kind) return;
    const put = (g, c, y) => { const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c })); m.position.y = y; m.castShadow = true; this.prop.add(m); };
    if (kind === 'telefon') { put(new THREE.BoxGeometry(0.1, 0.19, 0.016), 0x10182c, 0); put(new THREE.BoxGeometry(0.088, 0.17, 0.018), 0x9fe0f0, 0); this.prop.children[1].position.z = -0.002; } else if (kind === 'pancing') put(new THREE.CylinderGeometry(0.01, 0.022, 2.1, 6), 0x8a5a33, 0.85); else if (kind === 'sweep') { put(new THREE.CylinderGeometry(0.018, 0.018, 1.25, 6), 0x8a6a43, -0.18); put(new THREE.BoxGeometry(0.36, 0.2, 0.1), colour ?? 0xc9a15c, -0.86); }
    else { put(new THREE.BoxGeometry(0.3, 0.07, 0.38), colour ?? 0xb07a4a, 0); put(new THREE.BoxGeometry(0.28, 0.05, 0.385), 0xf6f1e4, 0); }
  }
  dispose() { blobs.live.delete(this); this.root.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.skeleton.dispose(); }
}
const T1 = [0, 0, 0], T2 = [0, 0, 0], V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
function inv(deg, x, y, z, out) { V.set(x, y, z).applyQuaternion(Q.setFromEuler(E.set(deg[0] * D, deg[1] * D, deg[2] * D, 'YXZ')).invert()); out[0] = V.x; out[1] = V.y; out[2] = V.z; }
