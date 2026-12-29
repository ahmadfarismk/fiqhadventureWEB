// Wuduk at the taps. The child hangs up the bag, takes the shoes off, picks the next rukun on the body itself (tertib is the lesson) and washes it for real:
// finger, mouse or keys move the child's own hand over the skin and water stays where it has been. A wrong pick is neutral grey-blue with a hint and nothing
// is lost (red line 6). Steps, captions, counts and niat are the book's, verbatim, from data/ibadah/wuduk.js. Owns state.wuduk (ctx.wuduk, bus 'wuduk:batalkan').
// Sunat steps can come later as data: a STEPS entry in the book's order, a WASH row (which skin, which hand, how much, which shot) and a MARK row. None are in the book data now, so none are here.
import './kelas.css';
import './wuduk.css';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STEPS, NIAT, REPEAT_SPEED } from '../data/ibadah/wuduk.js';
import { WUDUK_BATAL } from '../data/ibadah/solat.js';
import { D } from '../data/ibadah/dialog.js';
import { ikon } from '../ui/ikon.js';
import { spots } from '../core/spots.js';
import { shuffle } from '../data/roleplay/util.js';
import { PART } from '../avatar/avatar.js';
import { live, newState, armOut, footUp, FOOT } from '../avatar/pose-wuduk.js';
import { wetSkin, createAir } from '../avatar/basah.js';
import { LAY, tapsX, leverGeo } from '../world/wudukArea.js';

// how to wash, for what the child is holding right now: [hint, style, icon]
const CARA = {
  tikus: (p) => [`${p}: tekan dan tahan klik kiri, kemudian gosok bahagian yang berkilau`, '', 'klik_kiri'], lupa: () => ['Tahan klik kiri dahulu, kemudian gerakkan tetikus', 'ajak', 'klik_kiri'],
  jari: (p) => [`${p}: tekan dengan jari, kemudian gosok bahagian yang berkilau`], kunci: (p) => [`${p}: tahan Space, kemudian gosok dengan anak panah`],
};
const ABORT = Symbol('abort'); export const batalCopy = (reason) => WUDUK_BATAL[reason] || WUDUK_BATAL.default;
// one row per action: anim (the name friends see), part of the skin, brush radius (m), share that must be wet, camera
const WASH = {
  MUKA: [{ anim: 'wuduk_muka', part: PART.muka, r: 0.064, goal: 0.85, shot: 'MUKA' }],
  TANGAN: [{ anim: 'wuduk_tangan_kanan', part: PART.tangan_r, side: 'r', r: 0.085, goal: 0.85, shot: 'TANGAN_r' }, { anim: 'wuduk_tangan_kiri', part: PART.tangan_l, side: 'l', r: 0.085, goal: 0.85, shot: 'TANGAN_l' }],
  KEPALA: [{ anim: 'wuduk_kepala', part: PART.kepala, r: 0.07, goal: 0.45, shot: 'KEPALA' }],
  KAKI: [{ anim: 'wuduk_kaki_kanan', part: PART.kaki_r, side: 'r', r: 0.07, goal: 0.85, shot: 'KAKI_r' }, { anim: 'wuduk_kaki_kiri', part: PART.kaki_l, side: 'l', r: 0.07, goal: 0.85, shot: 'KAKI_l' }],
};
// camera: looks at (right of the child, height, in front), from this far, pitch, and turned this much from straight ahead (minus = the child's right). The low tap wall lets it look over.
const SHOT = { PICK: [0, 0.76, 0.12, 3.1, 0.26, -1.6], SAH: [0, 0.74, 0.1, 2.35, 0.2, -1.6], NIAT: [0, 1.0, 0.02, 1.4, 0.06, -1.55], MUKA: [0.02, 1.13, 0.1, 1.08, 0.1, -1.2], TANGAN_r: [0.06, 0.86, 0.2, 1.15, 0.4, -1.32], TANGAN_l: [-0.06, 0.86, 0.2, 1.15, 0.4, 1.32], KEPALA: [0, 1.12, 0.08, 1.3, 0.5, -0.6], TUDUNG: [0.02, 1.19, 0.1, 1.1, 0.24, -1.2], KAKI_r: [0.02, 0.42, 0.24, 1.15, 0.52, -1.35], KAKI_l: [-0.02, 0.42, 0.24, 1.15, 0.52, 1.35] };
// the markers: where on the body (right, height, in front), or a moving point; which side the label stands on
const MARK = { NIAT: { at: [0, 0.88, 0.15], left: 1 }, MUKA: { at: [-0.03, 1.13, 0.2], left: 1 }, TANGAN: { pt: 'hand_r' }, KEPALA: { at: [0, 1.4, 0], left: 1 }, KAKI: { pt: 'foot_r' }, TERTIB: { at: [0, 1.0, 0.42] } };
const FOV = 36, HELP = 8, { min, max, sin, cos, hypot, PI } = Math, clamp = (v, a, b) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const soft = (k) => k * k * (3 - 2 * k), out = (k) => 1 - (1 - k) ** 3, reach = (k) => { const q = k - 1; return k < 0.18 ? -0.5 * k * (0.18 - k) : 1 + q * q * q * 1.55 + q * q * 0.55; };  // reach: a breath back first, a touch past, then settle

export default {
  id: 'wuduk', order: 50,
  init(ctx) {
    const { ui, state, bus, clock, audio, interact, player, anchors, THREE, scene, world, camera } = ctx, { esc, el } = ui, av = player.avatar;
    let running = false;

    // ---- validity
    const has = () => !!state.get('wuduk');
    function set(valid, reason = 'selesai') {
      const was = has(); if (was !== valid) state.set('wuduk', valid); state.set('wudukSebab', valid ? null : reason);
      if (valid) bus.emit('wuduk:sah');
      else if (was) { bus.emit('wuduk:batal', { reason }); if (reason !== 'selesai solat') { const c = batalCopy(reason); ui.toast(`${c.title}. ${c.body}`, 'batal', 4500); } }
    }
    ctx.wuduk = { has, set, batalCopy, start: (i = 2) => run(i), now: null };
    bus.on('wuduk:batalkan', (p) => set(false, p?.reason || 'default')); bus.on('clock:day', () => { if (has()) set(false, 'hari baharu'); });

    // ---- the taps' levers (one draw), water, wet skin
    const taps = tapsX(anchors), places = taps.map((x) => [x, LAY.STAND]), air = createAir(scene), v = new THREE.Vector3(), v2 = new THREE.Vector3(), o3 = new THREE.Object3D(), rnd = (a) => (Math.random() - 0.5) * a;
    const lever = new THREE.InstancedMesh(mergeGeometries(leverGeo()), new THREE.MeshLambertMaterial({ color: 0x3f8fd0, emissive: 0x0b2a44 }), taps.length); lever.castShadow = false; scene.add(lever);
    const turn = (i, k) => { o3.position.set(taps[i], LAY.lever.y - 0.018, LAY.STAND - LAY.lever.d); o3.rotation.y = k * PI / 2; o3.updateMatrix(); lever.setMatrixAt(i, o3.matrix); lever.instanceMatrix.needsUpdate = true; }; taps.forEach((_, i) => turn(i, 0)); lever.computeBoundingSphere();
    const skin = wetSkin(av), spout = new THREE.Vector3();

    // footprints after the wash
    let wetT = 0, lastFoot = null, side = 1;
    function footprints(dt) {
      if (wetT <= 0) return; wetT -= dt; const p = player.position, d = anchors.PLACES.masjid.door; if (hypot(p.x - d[0], p.z - d[1]) < 3.5) wetT = 0;
      lastFoot ??= p.clone(); if (p.distanceTo(lastFoot) > 0.42 && !player.airborne) { lastFoot.copy(p); side = -side; const a = player.root.rotation.y; air.foot(p.x + cos(a) * 0.09 * side, world.grid.floor(p.x, p.z, p.y) + 0.066, p.z - sin(a) * 0.09 * side, a + PI, side); }
    }

    // ---- what the running scene shares with update()
    let S = null, fovT = 0, tapK = 0, tapWant = 0, tapI = 0;
    const local = (w) => av.fig.worldToLocal(w), toWorld = (x, y, z, t = v) => av.fig.localToWorld(t.set(x, y, z));
    function cam(name) {
      if (!S) return; S.shot = name; const [x, y, d, dist, pitch, off] = SHOT[name], p = player.position, wide = innerWidth > innerHeight, low = wide && innerHeight < 480, k = low ? { PICK: 1, NIAT: 1.2, SAH: 1.15 }[name] ?? 0.9 : wide ? 1 : name === 'NIAT' ? 1.5 : 1.25, yaw = PI + off;
      const f = new THREE.Vector3(p.x + x, y, p.z - d); if (name === 'NIAT') { if (wide) { f.x += cos(yaw) * 0.24 * dist; f.z -= sin(yaw) * 0.24 * dist; if (low) f.y += 0.07; } else f.y -= 0.32 * dist; } else if (low) { f.x -= cos(yaw) * 0.1 * dist; f.z += sin(yaw) * 0.1 * dist; }   // clear of the strip
      if (S.off * off < 0) { player.cameraFocus(f, dist * k * 1.15, Math.max(pitch, 0.55), 0); S.jobs.push({ t: 0, dur: 0.42, f() {}, res: () => S?.shot === name && player.cameraFocus(f, dist * k, pitch, yaw) }); }   // to the other side: round behind the child, over open floor; the front way goes through the tap wall
      else player.cameraFocus(f, dist * k, pitch, yaw); S.off = off;
    }

    async function game(first, want) {
      const k = first ? 1 : REPEAT_SPEED, s = newState(); s.sx = av.sx; let quit, gone = false; const aborted = new Promise((r) => { quit = () => { gone = true; r(ABORT); }; }), race = (p) => Promise.race([p, aborted]).then((r) => { if (r === ABORT || gone) throw ABORT; return r; });
      const jobs = []; S = { s, jobs, rub: null, marks: null, shot: '', props: [], cloth: av.look.headwear === 'tudung' };
      /** f(0..1) over ms, driven by the game's own frames */
      const run1 = (ms, f, ease = soft) => race(new Promise((res) => jobs.push({ t: 0, dur: ms / 1000, f: (q) => f(ease(q)), res }))), wait = (ms) => run1(ms, () => {}), later = (ms, f) => jobs.push({ t: 0, dur: ms / 1000, f() {}, res: f });
      const flat3 = (a) => [...a];
      /** move the body to a pose: { sit, dy, lift_r, torso, head, eyes, r: { p, n } | null, l } */
      function pose(to, ms, ease = soft, along) {
        const a = {}, e = {}; for (const key of ['sit', 'dy', 'lift_r', 'lift_l', 'eyes']) if (to[key] != null) { a[key] = s[key]; e[key] = to[key]; }
        for (const key of ['torso', 'head']) if (to[key]) { a[key] = flat3(s[key]); e[key] = to[key]; }
        for (const h of ['r', 'l']) if (to[h] === null) s[h].on = false; else if (to[h]) { if (!s[h].on) { local(av.point('hand_' + h).getWorldPosition(v)); s[h].p = [v.x, v.y, v.z]; s[h].on = true; } s[h].pole = to[h].pole; s[h].g = to[h].g; a[h] = { p: flat3(s[h].p), n: flat3(s[h].n) }; e[h] = to[h]; }
        return run1(ms, (q) => { for (const key in e) if (key === 'r' || key === 'l') for (let i = 0; i < 3; i++) { s[key].p[i] = mix(a[key].p[i], e[key].p[i], q); if (e[key].n) s[key].n[i] = mix(a[key].n[i], e[key].n[i], q); } else if (Array.isArray(e[key])) for (let i = 0; i < 3; i++) s[key][i] = mix(a[key][i], e[key][i], q); else s[key] = mix(a[key], e[key], q); along?.(q); }, ease);
      }
      const stand = (ms = 300) => pose({ sit: 0, dy: 0, lift_r: 0, lift_l: 0, torso: [0, 0, 0], head: [3, 0, 0], eyes: 0, r: null, l: null }, ms);
      const anim = (n) => player.holdAnim(n);

      // ---- screen
      const ov = el('div', 'wz-ov'), pad = el('div', 'wz-pad'), top = el('div', 'wz-top', `<div class="wz-tag"></div><div class="wz-pips"></div><div class="wz-track">${STEPS.map(() => '<i></i>').join('')}</div>`), hint = el('div', 'wz-hint'); hint.setAttribute('aria-live', 'polite');
      const x = el('button', 'panel-x', '✕'); x.setAttribute('aria-label', 'Tutup'); x.onclick = () => { audio.sfx('klik'); quit(); }; top.appendChild(x); ov.append(pad, top, hint); document.getElementById('ui').appendChild(ov); requestAnimationFrame(() => ov.classList.add('in'));
      const [tagEl, pips, track] = top.children, tag = (t) => { tagEl.textContent = t; }, say = (t = '', c = '', ik = '') => { hint.textContent = t; if (ik) hint.insertAdjacentHTML('afterbegin', ikon(ik)); hint.className = 'wz-hint ' + c; }, paint = (n) => [...track.children].forEach((d, i) => { d.className = i < n ? 'done' : i === n ? 'now' : ''; });

      // ---- input: one pointer (mouse, finger or the keys' own) in screen pixels
      const ptr = S.ptr = { x: innerWidth / 2, y: innerHeight / 2, down: false, id: null, keys: new Set(), kb: false, jari: ctx.input.isTouch, lift: 0, seen: false }, on = [];
      const listen = (t, e, f, o) => { t.addEventListener(e, f, o); on.push(() => t.removeEventListener(e, f, o)); };
      const at = (e) => { ptr.kb = false; ptr.jari = e.pointerType === 'touch'; ptr.lift = e.pointerType === 'touch' ? 26 : 0; ptr.x = e.clientX; ptr.y = e.clientY - ptr.lift; ptr.seen = true; };  // a finger works just above its tip, so it does not hide the skin
      listen(pad, 'pointerdown', (e) => { if (ptr.id != null) return; ptr.id = e.pointerId; try { pad.setPointerCapture(e.pointerId); } catch {} at(e); ptr.fresh = true; ptr.down = true; S.press?.(true, e); });
      listen(pad, 'pointermove', (e) => { if (ptr.id != null && e.pointerId !== ptr.id) return; at(e); S.move?.(e); });
      for (const t of ['pointerup', 'pointercancel']) listen(pad, t, (e) => { if (e.pointerId !== ptr.id) return; ptr.id = null; ptr.down = false; S.press?.(false, e); });
      const MOVE = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }; S.MOVE = MOVE;
      listen(window, 'keydown', (e) => {
        if (e.code === 'Escape') { e.stopImmediatePropagation(); quit(); return; } if (document.activeElement === x) return;
        if (MOVE[e.code] || e.code === 'Space') { e.preventDefault(); if (S.key?.(e)) return; ptr.kb = true; ptr.lift = 0; ptr.keys.add(e.code); if (e.code === 'Space' && !e.repeat) { ptr.down = true; S.press?.(true, e); } } else if (e.code === 'Enter') S.key?.(e);
      }, true);
      listen(window, 'keyup', (e) => { ptr.keys.delete(e.code); if (e.code === 'Space') { ptr.down = false; S.press?.(false, e); } }, true); listen(window, 'blur', () => { ptr.keys.clear(); ptr.down = false; ptr.id = null; }); listen(window, 'resize', () => S.shot && cam(S.shot));

      // ---- walking and dressing
      let i = want; const tapX = () => taps[i], rack = (q) => { const c = q <= 26 ? 19.7 : 28, lo = q <= 26 ? 19.7 : 28, hi = q <= 26 ? 23.9 : 32.2; let r = c + Math.round((clamp(q, lo, hi) - c) / 0.3) * 0.3; if (Math.abs(r - (q <= 26 ? 21.85 : 30.15)) < 0.1) r += 0.3; return r; };
      const go = async (px, pz, speed = 3.3 * k) => { const t = setTimeout(() => player.stopWalk(), 900 + 1000 * hypot(px - player.position.x, pz - player.position.z) / speed * 1.4); try { await race(player.walkTo(px, pz, speed)); } finally { clearTimeout(t); } };
      const settle = (px, pz, yaw, ms = 260) => { const p = player.position, a = [p.x, p.z, player.root.rotation.y], dy = Math.atan2(sin(yaw - a[2]), cos(yaw - a[2])); player.velocity.set(0, 0, 0); return run1(ms, (q) => { p.x = mix(a[0], px, q); p.z = mix(a[1], pz, q); player.root.rotation.y = a[2] + dy * q; }); };
      const look = av.look, hat = !S.cloth && !['none', undefined].includes(look.headwear), bag = look.bag != null, lam = (c) => new THREE.MeshLambertMaterial({ color: c });
      const prop = (geo, col) => { const m = new THREE.Mesh(geo, lam(col)); m.castShadow = true; scene.add(m); S.props.push(m); return m; }; let mBag, mHat, shoes = [];
      /** a loose copy of what the child wears: the triangles that hang on these bones (vertices are stored in bone space), without skin */
      const piece = (names, bone) => {
        const G = av.hi, I = G.index?.array, SI = G.attributes.skinIndex, T = G.attributes.part, ids = names.map((n) => av.mesh.skeleton.bones.indexOf(av.b[n])), keep = [], n = I ? I.length : SI.count; for (let q = 0; q < n; q += 3) { const f = [0, 1, 2].map((c) => (I ? I[q + c] : q + c)); if (f.every((c) => ids.includes(SI.getX(c)) && T.getX(c) < 0.5)) keep.push(...f); }
        const g = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'color']) g.setAttribute(a, G.attributes[a].clone()); g.setIndex(keep); const m = new THREE.Mesh(g, av.mesh.material); m.castShadow = true; m.userData.worn = true; if (bone) av.b[bone].add(m); else { av.b[names[0]].updateWorldMatrix(true, false); av.b[names[0]].matrixWorld.decompose(m.position, m.quaternion, m.scale); scene.add(m); } S.props.push(m); return m;
      };
      // cuffs and hems slide up to where the rolled cloth is, then the rolled cloth has taken their place
      const rolls = {}, HEMS = { leg_r: 0.045, leg_l: 0.045, skirt: 0.34 }, roll = (n, q) => { const m = rolls[n]; if (!m) return; const y = HEMS[n] ?? 0.02; m.visible = q < 0.995; m.scale.y = mix(1, 0.08, q); m.position.y = -y * (1 - m.scale.y); }, hems = (q) => { for (const n in HEMS) roll(n, q); };
      function strip() { // bag, songkok, shoes and cuffs become loose things in exactly the same place
        const yaw = player.root.rotation.y; av.root.updateWorldMatrix(true, true); const long = av.skirted;
        if (bag) { mBag = piece(['bag']); } shoes = ['foot_r', 'foot_l'].map((n) => piece([n]));
        for (const n of ['r', 'l']) { if (look.sleeve !== 'pendek') rolls['arm_' + n] = piece(['elb_' + n, 'fore_' + n], 'fore_' + n); if (!long && look.pants !== 'pendek') rolls['leg_' + n] = piece(['shin_' + n], 'shin_' + n); }
        if (long) { const g = new THREE.CylinderGeometry(0.2, 0.226, 0.2, 30, 1, true).translate(0, -0.44, 0).scale(look.build ?? 1, 1, 0.86); const m = rolls.skirt = prop(g, look.kain ?? look.baju ?? '#186A72'); m.material.side = THREE.DoubleSide; av.b.body.add(m); }
        if (hat) { mHat = prop(new THREE.CylinderGeometry(0.148, 0.165, 0.12, 20), look.headwear_color ?? '#16202F'); toWorld(0, 1.35, 0, mHat.position); }
        av.wudukReady = true; skin.on();
      }
      const carry = (m, to, q0, lift = 0.06) => { const a = m.position.clone(); return (q) => { m.position.lerpVectors(a, to, q); m.position.y += sin(q * PI) * lift; q0?.(q); }; };
      async function arrive() {
        tag('Tempat Wuduk'); player.cameraFocus({ x: rack(tapX()), y: 0.85, z: LAY.RACK + 0.1 }, 3.1, 0.24, PI + 0.75); const p = player.position; if (p.z > LAY.RACK) await go(26, LAY.RACK - 0.5); const rx = S.rx = rack(tapX()); await go(rx, LAY.RACK); await settle(rx, LAY.RACK, 0); anim('wuduk_niat');
        const hook = (q) => new THREE.Vector3(rx + q, LAY.hook.y - 0.014, LAY.RACK + 0.45);
        if (bag || hat) {
          await pose({ torso: [-4, 0, 0], head: [hat ? 8 : 4, 0, 0], r: hat ? { p: [-0.13, 1.33, 0.1], n: [0.8, 0, -0.5] } : { p: [-0.13, 0.86, 0.14], n: [0, 0, -1] }, l: { p: [0.13, 0.86, 0.14], n: [0, 0, -1] } }, 330 / k); strip(); audio.sfx('pilih');
          const jb = bag ? carry(mBag, hook(0), null, 0.1) : null, jh = hat ? carry(mHat, new THREE.Vector3(rx - 0.3, LAY.hook.y - 0.02, LAY.RACK + 0.44), null, 0.1) : null, b0 = bag && mBag.position.clone();
          await pose({ torso: [12, 0, 0], head: [-6, 0, 0], r: { p: [hat ? 0.22 : -0.05, 1.02, 0.36], n: [0, -0.3, 1] }, l: { p: [0.05, 1.02, 0.36], n: [0, -0.3, 1] } }, 460 / k, soft, (q) => { jb?.(q); if (bag) { mBag.position.x += sin(q * PI) * 0.3; mBag.position.z = mix(b0.z, LAY.RACK + 0.45, max(0, q * 1.25 - 0.25)); } jh?.(q); });
          audio.sfx('klik'); if (bag) jobs.push({ t: 0, dur: 1.1, f: (q) => { mBag.rotation.z = sin(q * 16) * 0.16 * (1 - q) ** 2; }, res() {} });
        } else { await pose({ torso: [6, 0, 0], r: null, l: null }, 150); strip(); }
        // crouch: shoes from the feet to the shelf, hems up
        await pose({ dy: -0.2, torso: [38, 0, 0], head: [-6, 0, 0], r: { p: [-0.11, 0.12, 0.13], n: [0.6, -0.8, 0] }, l: { p: [0.11, 0.12, 0.13], n: [-0.6, -0.8, 0] } }, 360 / k, soft, hems);
        const ms = shoes.map((m, q) => carry(m, new THREE.Vector3(rx + (q ? 0.062 : -0.062), LAY.shelf.y + 0.0615, LAY.RACK + LAY.shelf.d), null, 0.06));
        await pose({ dy: -0.12, torso: [30, 0, 0], r: { p: [-0.12, 0.46, 0.38], n: [0.4, -0.9, 0] }, l: { p: [0.12, 0.46, 0.38], n: [-0.4, -0.9, 0] } }, 380 / k, soft, (q) => { ms.forEach((f) => f(q)); }); audio.sfx('klik');
        await stand(260 / k); player.releaseAnim(); await toTap(true);
      }
      async function toTap(fresh) {
        cam('PICK'); const q = tapX(); await go(q + 0.62, LAY.STAND + 0.45); await settle(q, LAY.STAND, PI, 380 / k); anim('wuduk_niat'); spots.hold(places, i, () => running && !gone, moved, 5); S.at = true; tapI = i; spout.set(q, LAY.spout.y, LAY.STAND - LAY.spout.d);
        if (fresh) for (const h of ['r', 'l']) { // one hand pushes the other sleeve up
          const g = h === 'r' ? 'l' : 'r', e = h === 'r' ? -1 : 1, arm = { p: [0.09 * e, 0.79, 0.3], n: [0, -1, 0], pole: [0.4 * e, -1, -0.2] }; await pose({ torso: [5, 9 * e, 0], head: [12, 4 * e, 0], [h]: arm, [g]: { p: [0.1 * e, 0.845, 0.26], n: [0, -1, 0] } }, 200 / k);
          await pose({ [g]: { p: [0.19 * e, 0.83, 0.1], n: [0, -1, 0] } }, 260 / k, out, (w) => roll('arm_' + h, w));
        }
        await stand(220 / k);
      }
      const moved = (j) => { i = tapI = j; player.teleport(places[j][0], places[j][1], PI); spout.x = places[j][0]; if (S?.shot) cam(S.shot); };  // a friend took this tap in the same moment
      async function dress() {
        S.at = false; await stand(180); player.releaseAnim(); const rx = S.rx; player.cameraFocus({ x: rx, y: 0.85, z: LAY.RACK + 0.1 }, 3.1, 0.24, PI - 0.7); wetT = 30; lastFoot = null; await go(tapX() + 0.62, LAY.STAND + 0.5, 4); await go(rx, LAY.RACK, 4); await settle(rx, LAY.RACK, 0, 200); anim('wuduk_niat');
        await pose({ dy: -0.18, torso: [32, 0, 0], head: [-4, 0, 0], r: { p: [-0.12, 0.45, 0.36], n: [0.4, -0.9, 0] }, l: { p: [0.12, 0.45, 0.36], n: [-0.4, -0.9, 0] } }, 260);
        const ms = shoes.map((m, q) => carry(m, toWorld(q ? 0.085 : -0.085, 0.06, 0, new THREE.Vector3()), null, 0.05)); await pose({ dy: -0.2, r: { p: [-0.11, 0.12, 0.13], n: [0.6, -0.8, 0] }, l: { p: [0.11, 0.12, 0.13], n: [-0.6, -0.8, 0] } }, 300, soft, (q) => { ms.forEach((f) => f(q)); roll('arm_r', 1 - q); roll('arm_l', 1 - q); });
        if (bag || hat) {
          await pose({ dy: 0, torso: [10, 0, 0], head: [-4, 0, 0], r: { p: [-0.05, 1.02, 0.36], n: [0, -0.3, 1] }, l: { p: [0.05, 1.02, 0.36], n: [0, -0.3, 1] } }, 260, soft, (q) => hems(1 - q));
          const jb = bag ? carry(mBag, av.b.bag.getWorldPosition(new THREE.Vector3()), null, 0.1) : null, z0 = bag && mBag.position.z, jh = hat ? carry(mHat, toWorld(0, 1.35, 0, new THREE.Vector3()), null, 0.1) : null;
          await pose({ torso: [-3, 0, 0], head: [2, 0, 0], r: hat ? { p: [-0.13, 1.33, 0.1], n: [0.8, 0, -0.5] } : { p: [-0.13, 0.86, 0.14], n: [0, 0, -1] }, l: { p: [0.13, 0.86, 0.14], n: [0, 0, -1] } }, 380, soft, (q) => { jb?.(q); if (bag) { mBag.position.x += sin(q * PI) * 0.3; mBag.position.z = mix(z0, player.position.z - 0.13 * av.scale, min(1, q * 1.25)); } jh?.(q); });
        }
        else await pose({ dy: 0, torso: [0, 0, 0] }, 260, soft, (q) => hems(1 - q));
        undress(); await stand(200);
      }
      const undress = () => { skin.off(); av.wudukReady = false; for (const m of S.props) { m.removeFromParent(); m.geometry.dispose(); if (!m.userData.worn) m.material.dispose(); } S.props = []; };

      // ---- choosing the next step on the body
      const order = shuffle(STEPS.map((_, q) => q));
      async function pick(next) {
        cam('PICK'); pose({ torso: [0, -14, 0], head: [2, -24, 0] }, 300).catch(() => {}); paint(next); pips.innerHTML = ''; tag(`Wuduk · ${next + 1} / ${STEPS.length}`); say(`Pilih langkah seterusnya: ${ptr.jari ? 'tekan' : 'klik'} pada badan`, '', ptr.jari ? '' : 'klik_kiri'); const list = []; let wrong = 0, sel = null, idle = 0, down = null, dx0 = 0, dy0 = 0;
        const focus = (m) => { if (sel === m) return; sel?.b.classList.remove('on'); sel = m; m?.b.classList.add('on'); if (m) audio.sfx('pilih', 0.05); };
        const near = () => { if (!S.still) return null; let best = null, bd = 74; for (const m of list) { const q = hypot(ptr.x - m.x, ptr.y + ptr.lift - m.y), r = m.b.lastChild.getBoundingClientRect(), y0 = ptr.y + ptr.lift, inside = ptr.x > r.left && ptr.x < r.right && y0 > r.top && y0 < r.bottom, e = inside ? 0 : q; if (e < bd) { bd = e; best = m; } } return best; };
        try {
          return await race(new Promise((res) => {
            const choose = (m) => { idle = 0; if (m.i === next) { audio.sfx('klik'); m.b.classList.add('ya'); return res(m.i); }
              wrong++; audio.sfx('salah'); m.b.classList.remove('batal'); void m.b.offsetWidth; m.b.classList.add('batal'); say(`Belum lagi, cuba langkah lain. Tip: ${STEPS[next].subtitle}`, 'batal');   // out of order is what is being taught: never punished
              jobs.push({ t: 0, dur: 0.7, f: (q) => { s.head[1] = -24 + sin(q * PI * 4) * 9 * (1 - q); }, res() {} }); if (wrong >= (first ? 1 : 2)) glow(); };
            const glow = () => list.find((m) => m.i === next).b.classList.add('glow'); S.idle = (dt) => { if ((idle += dt) > HELP) { idle = -1e9; glow(); } };
            for (const q of order.filter((e) => e >= next)) { const d = STEPS[q], M = MARK[d.key], b = el('button', 'wz-mark' + (M.left ? ' kiri' : ''), `<i></i><span><b>${esc(d.label)}</b><small>${esc(d.subtitle)}</small></span>`), m = { i: q, b, M, x: 0, y: 0 }; b.dataset.key = d.key; b.onclick = () => choose(m); b.onfocus = () => focus(m); ov.insertBefore(b, top); list.push(m); }
            S.marks = list; S.still = false; S.move = () => { if (!down) focus(near()); }; S.press = (v0, e) => { if (e.type === 'keydown' || e.type === 'keyup') return; if (v0) { down = near(); dx0 = ptr.x; dy0 = ptr.y; focus(down); } else { if (down && (hypot(ptr.x - dx0, ptr.y - dy0) < 16 || near() === down)) choose(down); down = null; if (e.pointerType === 'touch') focus(null); } };
            S.key = (e) => { if (e.code === 'Space' || e.code === 'Enter') { if (sel && !e.repeat) { e.preventDefault(); choose(sel); } return true; } const d = S.MOVE[e.code]; if (d) { const c = [...list].sort((a, b2) => a.y - b2.y), n = c.indexOf(sel); focus(c[(n + (d[0] + d[1] > 0 ? 1 : c.length - 1) + (n < 0 && d[0] + d[1] < 0 ? 1 : 0)) % c.length]); sel.b.focus({ preventScroll: true }); } return true; };
          }));
        } finally { S.marks = S.move = S.press = S.key = S.idle = null; for (const m of list) { m.b.classList.add('out'); setTimeout(() => m.b.remove(), 220); } say(); }
      }

      // ---- water
      const flow = (on2, land) => { tapWant = on2 ? 1 : 0; if (on2) { air.tap(true, spout, land); air.trough({ x: spout.x, y: LAY.trough.y, z: LAY.STAND - LAY.trough.d - 0.005, w: 2.6, d: 0.38 }); } else air.tap(false); audio.water(on2); };
      const yOf = (h, up = 0.02) => local(av.point('hand_' + h).getWorldPosition(v)).y + up;
      async function open(land = LAY.block.y) { // the hand turns the lever; it springs shut by itself when the water is no longer needed
        await pose({ torso: [8, 0, 0], head: [8, 0, 0], r: { p: [-0.015, 1.085, 0.3], n: [0, -1, 0.1] } }, 260 / k, reach); later(90 / k, () => flow(true, land));
        await pose({ r: { p: [-0.095, 1.08, 0.375], n: [0, -1, 0.1] } }, 170 / k);
      }
      async function scoop(two) { // water sits in the hands
        const c = two ? 0.036 : 0; await pose({ torso: [9, 0, 0], head: [15, 0, 0], r: { p: [-c, 0.785, 0.325], n: [0.25, 1, 0], pole: [-1, -0.9, -0.3] }, ...(two && { l: { p: [c, 0.785, 0.325], n: [-0.25, 1, 0], pole: [1, -0.9, -0.3] } }) }, 230 / k, reach);
        air.to(0.815); S.pool = two ? 'rl' : 'r'; await run1(420 / k, (q) => { air.pool.k = q; }); }
      const splashOn = (p, n = 16) => { air.splash(p, n, 1.15, LAY.floor); audio.sfx('air'); };

      // ---- washing one part: `reps` times, each time every bit of it
      async function wash(a, w) {
        const g = w.side === 'r' ? 'l' : 'r', e = w.side === 'r' ? -1 : 1; anim(w.anim); cam(S.cloth && w.part === PART.kepala ? 'TUDUNG' : w.shot); say(''); pips.innerHTML = '<i></i>'.repeat(a.reps); skin.begin(w.part);
        if (w.side) { await open(); const t = newState(); (w.part >= PART.kaki_r ? footUp : armOut)(t, w.side); const feet = w.part >= PART.kaki_r;
          await pose({ sit: t.sit, lift_r: t.lift_r, lift_l: t.lift_l, torso: t.torso, head: t.head, [w.side]: { p: t[w.side].p, n: t[w.side].n, pole: t[w.side].pole }, [g]: feet ? { p: [0.02 * e, 0.44, 0.28], n: [0, -1, 0] } : { p: [0.12 * e, 0.88, 0.22], n: [0, -1, 0] } }, (feet && s.sit < 0.5 ? 620 : 380) / k); air.to(feet ? FOOT.y + 0.02 : 0.83); }
        for (let r = 0; r < a.reps; r++) {
          if (!w.side) {
            if (r) skin.again(); await open(); await scoop(w.part === PART.muka); later(60, () => flow(false));
            if (w.part === PART.muka) { await pose({ torso: [5, -22, 0], head: [0, -28, 0], eyes: 1, r: { p: [-0.2, 1.08, 0.13], n: [0.72, 0.25, -0.65] }, l: { p: [-0.12, 1.08, 0.2], n: [0.72, 0.25, -0.65] } }, 280 / k, reach); air.pool.k = 0; S.pool = ''; splashOn(toWorld(-0.16, 1.1, 0.15), 22); pose({ l: { p: [0.2, 0.72, 0.2], n: [0, -1, 0] } }, 320).catch(() => {}); }
            else { const u = S.cloth; await pose({ torso: u ? [5, -20, -8] : [8, 8, -12], head: u ? [6, -26, 12] : [24, -4, 28], r: { p: u ? [-0.16, 1.26, 0.22] : [-0.05, 1.27, 0.27], n: u ? [0.6, -0.4, -0.7] : [0, -0.6, -1], pole: [-0.7, 0.1, 1] } }, 300 / k, reach); air.pool.k = 0; S.pool = ''; splashOn(toWorld(-0.04, 1.3, 0.24), 8); }
          } else if (r) { skin.again(); splashOn(v2.copy(S.last ?? toWorld(0, 0.8, 0.3)), 12); await wait(200 / k); }
          skin.need = 1; if (r === 0 || !ptr.seen) { skin.centre(v); v.project(camera); ptr.x = (v.x + 1) / 2 * innerWidth; ptr.y = (1 - v.y) / 2 * innerHeight; ptr.seen = false; }
          await race(new Promise((res) => { S.rub = { w, r: (S.cloth && w.part === PART.kepala ? 0.05 : w.r) * (first ? 1 : 1.25) * (1 + r * 0.22), idle: 0, lupa: 0, cara: (m) => say(...CARA[m](a.prompt)), res, lx: ptr.x, ly: ptr.y }; })); S.rub = null; ptr.fresh = false;
          if (w.part !== PART.kepala) skin.finish(); skin.need = 0; pips.children[r].className = 'on'; audio.sfx('betul', 0.08); splashOn(v2.copy(S.last), 10); await wait(260 / k);
        }
        skin.end(); if (w.side) flow(false);
      }
      async function niat(a) {
        cam('NIAT'); anim('wuduk_niat'); say('Tekan dan tahan butang “Saya berniat” sehingga penuh', '', ptr.jari ? '' : 'klik_kiri'); await pose({ torso: [0, -20, 0], head: [3, -34, 0], r: null, l: null }, 300); const card = el('div', 'wz-niat', `<h2>${esc(a.caption)}</h2>`); card.appendChild(ui.arab(NIAT.arab)); card.insertAdjacentHTML('beforeend', `<div class="ib-rumi">${esc(NIAT.rumi)}</div><div class="wz-makna">${esc(NIAT.makna)}</div>`);
        const b = el('button', 'wz-tahan', '<i></i><span>Tahan: Saya berniat</span>'); card.appendChild(b); ov.appendChild(card); requestAnimationFrame(() => card.classList.add('in')); let press = false, q = 0;
        const hold = (e) => { e.preventDefault(); press = true; }, off = () => { press = false; }; b.addEventListener('pointerdown', hold); listen(window, 'pointerup', off); listen(window, 'pointercancel', off); S.press = (v0) => { press = v0; };
        try { await race(new Promise((res) => { S.idle = (dt) => { if (press) q = min(1, q + dt / (2.5 / k)); b.style.setProperty('--p', q); s.eyes = 0.25 + q * 0.5; s.head[0] = 4 + 7 * soft(q); if (q >= 1) res(); }; })); } finally { S.idle = S.press = null; card.classList.remove('in'); setTimeout(() => card.remove(), 260); }
        audio.sfx('betul'); await pose({ eyes: 0, head: [2, 0, 0] }, 260 / k);
      }
      async function recap() { // tertib: every part shines once more, in the order it was washed
        cam('SAH'); await pose({ torso: [0, -24, 0], head: [2, -34, 0] }, 260); const RUN = [[1, PART.muka, 1.36, 0.98], [2, PART.tangan_r, 0.86, 0.38], [2, PART.tangan_l, 0.86, 0.38], [3, PART.kepala, 1.46, 1.05], [4, PART.kaki_r, 0.16, -0.02], [4, PART.kaki_l, 0.16, -0.02]]; let was = 0;
        for (const [n, p, hi, lo] of RUN) { if (n !== was) { was = n; say(STEPS[n].label); audio.sfx('pilih', 0.1); track.children[n].classList.add('kilat'); } await run1(330 / k, (q) => skin.glint(p, mix(hi + 0.1, lo - 0.1, q)), (q) => q); } skin.glint(0); say(STEPS[5].subtitle);
      }

      ctx.wuduk.now = { get rubbing() { return !!S?.rub; }, get choosing() { return !!S?.marks && S.still; }, get tap() { return tapWant; }, get wet() { return skin.wet; }, get at() { return [ptr.x, ptr.y + ptr.lift]; }, quit, /** where on the screen the next dry skin is */ dry() { if (!S?.rub) return null; const d = skin.dry(S.last ?? skin.centre(v2), v); if (!d) return null; d.project(camera); return [(d.x + 1) / 2 * innerWidth, (1 - d.y) / 2 * innerHeight + ptr.lift]; } };
      live.set(av.P, s); let done = false;
      try {
        await arrive(); say();
        for (let next = 0; next < STEPS.length; next++) {
          const st = STEPS[await pick(next)]; tag(st.label); paint(next);
          for (let ai = 0; ai < st.actions.length; ai++) { const a = st.actions[ai]; if (!st.showNiat && !st.isSuccess) tag(`${st.label} · ${a.caption}`); await (st.showNiat ? niat(a) : st.isSuccess ? recap(a) : wash(a, WASH[st.key][ai])); }
          pips.innerHTML = ''; audio.sfx('betul'); paint(next + 1); if (WASH[st.key]) { anim('wuduk_niat'); cam('PICK'); await stand(s.sit > 0.5 ? 560 / k : 300 / k); }
        }
        top.classList.add('sah'); tag('Wuduk sah!'); say('Semua enam rukun sudah dibuat, mengikut susunan.'); audio.sfx('kad'); s.mouth = 0; av.setEmote('happy');
        for (let q = 0; q < 26; q++) { const p = player.position; air.drop(p.x + rnd(0.3), 1.0, p.z + rnd(0.3), rnd(2.2), 0.6 + Math.random() * 1.6, rnd(2.2), 0.8 + Math.random() * 0.6, 0.02, 0xffd45e, 1.6); }
        await pose({ head: [-7, -20, 0] }, 300); await wait(first ? 1100 : 600); tag('Tempat Wuduk'); top.classList.remove('sah'); say(); await dress(); done = true;
      } catch (e) { if (e !== ABORT) throw e; await ui.fade(true, 160); } finally {
        gone = true; player.stopWalk(); jobs.length = 0; on.forEach((f) => f()); flow(false); audio.water(false); skin.glint(0); undress(); air.clear(); live.delete(av.P); av.setEmote('neutral'); player.releaseAnim(); ctx.wuduk.now = null; S = null; ov.classList.remove('in'); setTimeout(() => ov.remove(), 250); if (!done) ui.fade(false, 200);
      }
      return done;
    }

    async function run(want) {
      if (running) return; running = true; const first = !state.get('firstDone')?.wuduk; clock.pause('wuduk'); player.freeze(); let done = false;
      try {
        if (has()) { if (!await ui.panel({ title: 'Kamu masih berwuduk', body: '<p class="lead">Wuduk kamu masih sah. Mahu berlatih semula?</p>', buttons: [{ label: 'Tidak', value: false, kind: 'ghost' }, { label: 'Berlatih semula', value: true }] })) return; }
        else if (first) await ui.dialog([{ ...D.bilal_wuduk_intro, voice: 'bilal_wuduk_intro' }]);
        ctx.kenderaan?.dismount?.(); const sign = scene.children.find((o) => o.children[1]?.geometry?.parameters?.height === 46); if (sign) sign.visible = false;  // the objective's light beam stands in the picture
        ui.hud(false); ui.block(true); fovT = FOV;
        try { done = await game(first, spots.free(places, want, 0, 5)); } finally { fovT = 60; if (sign) sign.visible = true; ui.block(false); ui.hud(true); player.cameraRelease(); const y = player.root.rotation.y + PI - player.camera.yaw; player.camera.yaw += Math.atan2(sin(y), cos(y)); }
        if (!done) return;
        set(true, 'selesai'); state.update('firstDone', (f) => { f.wuduk = true; }); state.set('wudukKali', (state.get('wudukKali') || 0) + 1);
        ui.toast('Wuduk sah! Kamu boleh solat.', 'sah', 3200); bus.emit('kad:give', { id: 'hadas_kecil_01' });
        if (first) await ui.dialog([{ ...D.bilal_wuduk_sah, voice: 'bilal_wuduk_sah' }]);
      } finally { clock.resume('wuduk'); player.unfreeze(); running = false; }
    }
    anchors.POINTS.wudukPaip.forEach((p, i) => interact.add({ id: 'wuduk_paip_' + i, at: p, radius: 1.7, label: 'Ambil wuduk', onUse: () => run(i) }));
    interact.add({ id: 'wuduk_pintu', at: anchors.PLACES.wuduk.door, radius: 1.8, label: 'Ambil wuduk', onUse: () => run(2) }); // the story marker stands at the door

    // ---- every frame
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), want = { p: [0, 0, 0], n: [0, 0, 0] }; let dripT = 0;
    const cast = (x, y) => { ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(ndc, camera); return skin.hit(ray.ray.origin, ray.ray.direction); };
    function rubbing(dt) {
      const R = S.rub, { ptr, s } = S, w = R.w; let [mx, my] = [0, 0]; for (const c of ptr.keys) if (S.MOVE[c]) { mx += S.MOVE[c][0]; my += S.MOVE[c][1]; }
      const sp = innerHeight * 0.62 * dt; if (mx || my) { ptr.x += mx * sp; ptr.y += my * sp; const h = cast(ptr.x, ptr.y); if (h && h.miss > 0.09) { v.copy(h.p).project(camera); ptr.x += ((v.x + 1) / 2 * innerWidth - ptr.x) * 0.5; ptr.y += ((1 - v.y) / 2 * innerHeight - ptr.y) * 0.5; } }  // the keys never lose the skin
      if (ptr.down) R.lupa = 0; else if (!ptr.kb && hypot(ptr.x - R.lx, ptr.y - R.ly) > 1) R.lupa += dt;   // moving without pressing: say what is missing
      const cara = ptr.kb ? 'kunci' : ptr.jari ? 'jari' : R.lupa > 0.5 ? 'lupa' : 'tikus'; if (cara !== R.was) R.cara(R.was = cara);
      let down = ptr.down; R.idle += dt; if (R.idle > HELP) { down = true; const d = skin.dry(S.last ?? skin.centre(v2), v); if (d) { d.project(camera); const tx = (d.x + 1) / 2 * innerWidth - ptr.x, ty = (1 - d.y) / 2 * innerHeight - ptr.y, l = hypot(tx, ty) || 1, q = min(1, sp * 0.8 / l); ptr.x += tx * q; ptr.y += ty * q; } } // stuck: the hand shows the way by itself
      if (ptr.fresh) { ptr.fresh = false; R.lx = ptr.x; R.ly = ptr.y; }   // a new touch does not draw a line from the last one
      const l = hypot(ptr.x - R.lx, ptr.y - R.ly), n = clamp(Math.ceil(l / (innerHeight * 0.045)), 1, 7); let h = null, got = 0;
      for (let q = 1; q <= n; q++) { h = cast(mix(R.lx, ptr.x, q / n), mix(R.ly, ptr.y, q / n)); if (h && down && h.miss < 0.1) got += skin.brush(h.p, R.r); } R.lx = ptr.x; R.ly = ptr.y;
      if (got && ptr.down) R.idle = 0; if (!h) return; S.last = (S.last ?? new THREE.Vector3()).copy(h.p); if (got > 6 && Math.random() < 0.5) air.splash(h.p, 2, 0.6, LAY.floor);
      if (w.part === PART.muka) { v.copy(player.position).setY(1.12).project(camera); const d = clamp((ptr.x / innerWidth * 2 - 1 - v.x) * 3.2 * camera.aspect / 1.78, -1, 1); s.head[1] += (-28 - 20 * d - s.head[1]) * min(1, dt * 7); s.head[2] = -s.head[1] * 0.1 - 2.8; }   // turns the cheek to the hand
      // the child's own hand goes there
      const g = w.side ? (w.side === 'r' ? 'l' : 'r') : 'r', H = s[g], lift = down ? 0 : 0.03, under = S.cloth && w.part === PART.kepala; v.copy(h.n); if (under) v.copy(h.p).sub(av.point('head').getWorldPosition(v2)).normalize();   // flat on the head, fingers under the edge of the tudung
      if (w.side) v.set(v.x * 0.45, v.y * 0.5 + 0.8, v.z * 0.45).normalize(); v2.copy(h.p).addScaledVector(v, (under ? -0.014 : w.side ? 0.013 : 0.022) + lift); local(v2); v.applyQuaternion(player.root.getWorldQuaternion(o3.quaternion).invert());
      want.p[0] = v2.x; want.p[1] = v2.y; want.p[2] = v2.z; want.n[0] = -v.x; want.n[1] = -v.y; want.n[2] = -v.z; const e = 1 - Math.exp(-dt * 26); H.on = true; H.g = w.side ? 34 : under ? 24 : 16; H.pole = w.part === PART.kepala ? [-0.7, 0.1, 1] : undefined; for (let i = 0; i < 3; i++) { H.p[i] += (want.p[i] - H.p[i]) * e; H.n[i] += (want.n[i] - H.n[i]) * e; }
      if (skin.wet >= (S.cloth && w.part === PART.kepala ? 0.75 : w.goal)) R.res();
    }
    ctx.wuduk.update = (dt) => {
      const night = world.sky.night; skin.light.value = 1 - night * 0.45; footprints(dt); air.update(dt, night);
      if (tapK !== tapWant) { tapK += clamp(tapWant - tapK, -dt * 4, dt * 6); turn(tapI, soft(tapK)); }
      if (fovT) { camera.fov += (fovT - camera.fov) * (1 - Math.exp(-dt * 5)); if (fovT === 60 && camera.fov > 59.9) { camera.fov = 60; fovT = 0; } camera.updateProjectionMatrix(); }
      if (!S) return;
      for (const j of [...S.jobs]) { j.t += dt; const q = min(1, j.t / j.dur); j.f(q); if (q >= 1) { S.jobs.splice(S.jobs.indexOf(j), 1); j.res(); } }
      skin.update(dt); S.idle?.(dt); if (S.rub) rubbing(dt);
      if (S.pool) { av.point('hand_r').getWorldPosition(v); if (S.pool === 'rl') v.lerp(av.point('hand_l').getWorldPosition(v2), 0.5); air.pool.p.set(v.x, v.y + 0.03, v.z); air.pool.s = S.pool === 'rl' ? 1 : 0.7; if (Math.random() < dt * 14) air.drop(v.x + rnd(0.06), v.y - 0.02, v.z + rnd(0.04), rnd(0.15), 0, rnd(0.15), 0.6, 0.007, 0x9fdcff, 9, LAY.floor); }
      if ((dripT -= dt) < 0 && skin.drip(v)) { dripT = 0.05 + Math.random() * 0.12; air.drop(v.x, v.y - 0.01, v.z, rnd(0.08), -0.1, rnd(0.08), 0.7, 0.0065, 0x9fdcff, 9, LAY.floor); if (S.at && Math.random() < 0.12) air.puddle(player.position.x + rnd(0.7), LAY.floor + 0.004, LAY.STAND + 0.02 + rnd(0.2), 0.13 + Math.random() * 0.14); }
      if (S.marks) { let go = 0; for (const m of S.marks) { if (m.M.pt) av.point(m.M.pt).getWorldPosition(v); else toWorld(...m.M.at); v.project(camera); const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; go = max(go, hypot(x - m.x, y - m.y)); m.x = x; m.y = y; m.b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } if (!S.still && go < innerHeight * 0.4 * dt) { S.still = true; for (const m of S.marks) m.b.classList.add('in'); } }  // the markers wait until the camera is there
    };
  },
  update(dt, ctx) { ctx.wuduk?.update(dt); },
};
