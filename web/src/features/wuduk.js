// Wuduk at the taps: the child picks the next rukun (tertib is the lesson), then washes with a hand gesture while the avatar does it.
// A wrong pick is neutral grey-blue with a hint and nothing is lost (red line 6). Steps, captions and niat are the book's, verbatim;
// the sunat steps are not in the book data, so they are not here. Owns state.wuduk (ctx.wuduk, bus 'wuduk:batalkan').
import './kelas.css';
import './wuduk.css';
import { STEPS, NIAT, REPEAT_SPEED } from '../data/ibadah/wuduk.js';
import { WUDUK_BATAL } from '../data/ibadah/solat.js';
import { D } from '../data/ibadah/dialog.js';
import { gesturePad } from '../ui/gesture.js';
import { spots } from '../core/spots.js';
import { shuffle } from '../data/roleplay/util.js';

const ABORT = Symbol('abort'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const batalCopy = (reason) => WUDUK_BATAL[reason] || WUDUK_BATAL.default;
const ANIM = { NIAT: ['wuduk_niat'], MUKA: ['wuduk_muka'], TANGAN: ['wuduk_tangan_kanan', 'wuduk_tangan_kiri'], KEPALA: ['wuduk_kepala'], KAKI: ['wuduk_kaki_kanan', 'wuduk_kaki_kiri'], TERTIB: ['idle'] };
const WET = { MUKA: ['mouth'], TANGAN: ['hand_r', 'hand_l'], KEPALA: ['head'], KAKI: ['foot_r', 'foot_l'] };  // avatar points that splash
// camera: height, distance, pitch, yaw from the facing direction (always the open side: the other one is inside the wall)
const SHOT = { PICK: [1.05, 3.4, 0.2, 1.2], NIAT: [1.15, 2.3, 0.04, 0.6], MUKA: [1.1, 2.5, 0.12, 1.2], TANGAN: [[0.95, 2.6, 0.3, 1.05], [0.95, 2.6, 0.18, 1.3]], KEPALA: [1.15, 2.5, 0.25, 1.2], KAKI: [[0.75, 2.9, 0.34, 1.55], [0.75, 2.9, 0.34, 1.35]], TERTIB: [1.05, 2.9, 0.18, 1.25] };
const R = { from: [0.14, 0.5], to: [0.86, 0.5] }, L = { from: [0.86, 0.5], to: [0.14, 0.5] }, U = { from: [0.5, 0.84], to: [0.5, 0.18] };
const GEST = { MUKA: [{ ...U, a: 'Air', b: 'Muka' }], TANGAN: [{ ...R, a: 'Hujung jari', b: 'Siku' }, { ...L, a: 'Hujung jari', b: 'Siku' }], KEPALA: [{ ...R, a: 'Depan', b: 'Belakang' }], KAKI: [{ ...U, a: 'Jari kaki', b: 'Buku lali' }, { ...U, a: 'Jari kaki', b: 'Buku lali' }] };
const STAND = -53.12, SPOUT = [1.42, -53.74], POUR = 0.76;  // where the child stands, the tap mouth (y, z), how far the water falls into the trough

export default {
  id: 'wuduk', order: 50,
  init(ctx) {
    const { ui, state, bus, clock, audio, interact, player, anchors, THREE, scene, world } = ctx, { esc, el } = ui;
    let running = false;

    // ---- validity
    const has = () => !!state.get('wuduk');
    function set(valid, reason = 'selesai') {
      const was = has(); if (was !== valid) state.set('wuduk', valid); state.set('wudukSebab', valid ? null : reason);
      if (valid) bus.emit('wuduk:sah');
      else if (was) { bus.emit('wuduk:batal', { reason }); if (reason !== 'selesai solat') { const c = batalCopy(reason); ui.toast(`${c.title}. ${c.body}`, 'batal', 4500); } }
    }
    ctx.wuduk = { has, set, batalCopy, start: (i = 2) => run(i) };
    bus.on('wuduk:batalkan', (p) => set(false, p?.reason || 'default')); bus.on('clock:day', () => { if (has()) set(false, 'hari baharu'); });
    const chip = el('div', 'chip tag'); ui.slot('topLeft').appendChild(chip);
    const draw = () => { const on = has(); chip.textContent = `Wuduk: ${on ? 'Ada' : 'Tiada'}`; chip.style.background = on ? 'var(--sah)' : 'var(--batal)'; }; bus.on('state:wuduk', draw); draw();

    // ---- water: one stream from the tap, splashes on the part being washed, a sparkle at the end, wet footprints after
    const N = 110, drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 }), N), P = Array.from({ length: N }, () => ({ t: 0 }));
    const BLUE = new THREE.Color(0x9fdcff), GOLD = new THREE.Color(0xffd45e), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(); let nextDrop = 0, wet = null, spoutX = 0, acc = 0, awake = false;
    drops.frustumCulled = false; drops.visible = false; for (let i = 0; i < N; i++) drops.setColorAt(i, BLUE); scene.add(drops);
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, POUR, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x8ad4ff, transparent: true, opacity: 0.6 })); ribbon.visible = false; scene.add(ribbon);
    const drop = (x, y, z, vx, vy, vz, life, size, col = BLUE, g = 9) => { const i = nextDrop++ % N; P[i] = { x, y, z, vx, vy, vz, t: life, size, g }; drops.setColorAt(i, col); drops.instanceColor.needsUpdate = true; awake = true; };
    const rnd = (a) => (Math.random() - 0.5) * a;
    function flow(on, key, ai) {
      if (on) { player.holdAnim(ANIM[key][ai] ?? 'idle'); if (WET[key]) { wet = player.avatar.point(WET[key][ai] ?? WET[key][0]); audio.water(true); } } else { player.holdAnim('idle'); wet = null; audio.water(false); }
      ribbon.visible = !!wet; ribbon.position.set(spoutX, SPOUT[0] - POUR / 2, SPOUT[1]);
    }
    const feet = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 10).rotateX(-Math.PI / 2).scale(0.75, 1, 1.35), new THREE.MeshBasicMaterial({ color: 0x1f3a5a, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 30), F = [];
    feet.frustumCulled = false; feet.count = 0; scene.add(feet); let wetT = 0, lastFoot = null, side = 1;
    function footprints(dt) {
      if (wetT > 0) {
        wetT -= dt; const p = player.position, d = anchors.PLACES.masjid.door; if (Math.hypot(p.x - d[0], p.z - d[1]) < 3.5) wetT = 0;
        lastFoot ??= p.clone(); if (p.distanceTo(lastFoot) > 0.75 && !player.airborne) { lastFoot.copy(p); side = -side; const a = player.root.rotation.y; F.push({ x: p.x + Math.cos(a) * 0.12 * side, y: world.groundAt(p.x, p.z) + 0.07, z: p.z - Math.sin(a) * 0.12 * side, a, t: 30 }); if (F.length > 30) F.shift(); }
      }
      if (!F.length && !feet.count) return; for (const f of F) f.t -= dt; while (F[0]?.t <= 0) F.shift();
      feet.count = F.length; F.forEach((f, i) => { const s = Math.min(1, f.t / 8); feet.setMatrixAt(i, m4.makeRotationY(f.a).scale(v3.set(s, 1, s)).setPosition(f.x, f.y, f.z)); }); feet.instanceMatrix.needsUpdate = true;
    }

    // ---- the scene
    const side2 = () => innerWidth > innerHeight;   // landscape: panel on the right, child on the left; portrait: panel below, child above
    let shot = null;
    function cam(s) {
      shot = s; const [y, dist, pitch, off] = s, yaw = Math.PI + off, p = player.position, f = new THREE.Vector3(p.x, y, p.z);
      if (side2()) { f.x += Math.cos(yaw) * 0.3 * dist; f.z -= Math.sin(yaw) * 0.3 * dist; } else f.y -= 0.24 * dist;
      player.cameraFocus(f, side2() ? dist : dist * 1.35, pitch, yaw);
    }
    async function game(first) {
      const ov = el('div', 'wz-ov'), top = el('div', 'wz-top', `<div class="wz-tag"></div><div class="wz-track">${STEPS.map(() => '<i></i>').join('')}</div>`), box = el('div', 'wz-side'), hint = el('div', 'wz-hint'); hint.setAttribute('aria-live', 'polite');
      let quit; const aborted = new Promise((r) => { quit = () => r(ABORT); }), race = (p) => Promise.race([p, aborted]).then((v) => { if (v === ABORT) throw ABORT; return v; });
      const x = el('button', 'panel-x', '✕'); x.setAttribute('aria-label', 'Tutup'); x.onclick = () => { audio.sfx('klik'); quit(); }; top.appendChild(x);
      ov.append(top, box); document.getElementById('ui').appendChild(ov); requestAnimationFrame(() => ov.classList.add('in'));
      const esc2 = (e) => { if (e.code === 'Escape') quit(); }; addEventListener('keydown', esc2); const turn = () => shot && cam(shot); addEventListener('resize', turn);
      const tag = (t) => { top.firstChild.textContent = t; }, paint = (n) => [...top.children[1].children].forEach((d, i) => { d.className = i < n ? 'done' : i === n ? 'now' : ''; });
      let onRep = () => {}, onPress = () => {}; const pad = gesturePad({ onRep: () => onRep(), onPress: (v) => onPress(v) }); let idle = 0;
      const nag = setInterval(() => { if (pad.el.isConnected && !pad.pressing && ++idle === 9) { idle = 0; pad.pulse(); } }, 1000);
      const order = shuffle(STEPS.map((_, i) => i));

      async function pick(next) {
        cam(SHOT.PICK); tag(`Wuduk · ${next + 1} / ${STEPS.length}`); box.innerHTML = '<h2>Pilih langkah seterusnya</h2>'; hint.textContent = ''; let wrong = 0; const btns = {};
        return race(new Promise((res) => {
          for (const i of order.filter((k) => k >= next)) {
            const s = STEPS[i], b = btns[i] = el('button', 'wz-card', `<b>${esc(s.label)}</b><small>${esc(s.subtitle)}</small>`);
            b.onclick = () => {
              if (i === next) { audio.sfx('klik'); return res(i); }
              wrong++; audio.sfx('salah'); b.classList.remove('batal'); void b.offsetWidth; b.classList.add('batal');   // out of order is what is being taught: never punished
              hint.textContent = `Belum lagi, cuba langkah lain. Tip: ${STEPS[next].subtitle}`; if (wrong >= (first ? 1 : 2)) btns[next].classList.add('glow');
            };
            box.appendChild(b);
          }
          box.appendChild(hint);
        }));
      }
      async function perform(s, idx) {
        tag(`Langkah ${idx + 1} / ${STEPS.length} · ${s.label}`);
        for (let ai = 0; ai < s.actions.length; ai++) {
          const a = s.actions[ai], sh = SHOT[s.key]; cam(Array.isArray(sh[0]) ? sh[ai] : sh);
          box.innerHTML = `<h2>${esc(a.caption)}</h2>`; if (s.showNiat) { box.appendChild(ui.arab(NIAT.arab)); box.insertAdjacentHTML('beforeend', `<div class="ib-rumi">${esc(NIAT.rumi)}</div><div class="wz-makna">${esc(NIAT.makna)}</div>`); }
          const pips = el('div', 'wz-pips', '<i></i>'.repeat(a.reps)); box.append(pips, pad.el);
          pad.set(s.showNiat ? { mode: 'hold', text: 'Tahan: Saya berniat', time: first ? 2.5 : 2.5 / REPEAT_SPEED } : s.isSuccess ? { mode: 'tap', text: a.prompt } : { mode: 'line', text: a.prompt, ...GEST[s.key][ai] });
          let n = 0, stop = 0; flow(false);
          await race(new Promise((res) => {
            onPress = (v) => { idle = 0; clearTimeout(stop); if (v) flow(true, s.key, ai); else stop = setTimeout(() => flow(false), 350); };
            onRep = () => { idle = 0; if (n >= a.reps) return; pips.children[n++].className = 'on'; audio.sfx(WET[s.key] ? 'air' : 'betul'); flow(true, s.key, ai); if (!pad.pressing) { clearTimeout(stop); stop = setTimeout(() => flow(false), 700); } if (n === a.reps) { pad.off(); setTimeout(res, 550); } };
          }));
          clearTimeout(stop); onPress = onRep = () => {}; flow(false); await race(sleep(200));
        }
      }
      try {
        for (let next = 0; next < STEPS.length; next++) { paint(next); const i = await pick(next); await perform(STEPS[i], i); audio.sfx('betul'); paint(next + 1); await race(sleep(300)); }
        cam(SHOT.TERTIB); tag('Semua enam rukun sudah dibuat, mengikut susunan.'); box.innerHTML = '<h2 class="wz-sah">Wuduk sah!</h2>'; audio.sfx('kad');
        for (let i = 0; i < 26; i++) { const p = player.position; drop(p.x, 1.1, p.z, rnd(2.4), 0.6 + Math.random() * 1.6, rnd(2.4), 0.8 + Math.random() * 0.6, 0.03, GOLD, 1.6); }
        await sleep(1500); return true;
      } catch (e) { if (e !== ABORT) throw e; return false; } finally { clearInterval(nag); removeEventListener('keydown', esc2); removeEventListener('resize', turn); shot = null; pad.dispose(); ov.classList.remove('in'); setTimeout(() => ov.remove(), 250); }
    }

    // one place in front of each tap, then one beside each, so a full room of ten fits five taps
    const taps = anchors.POINTS.wudukPaip.map(([x]) => [x, STAND]), places = [...taps, ...taps.map(([x, z]) => [x + 1.1, z])];
    const standAt = (i) => { player.teleport(places[i][0], places[i][1], Math.PI); spoutX = taps[i % taps.length][0]; if (shot) cam(shot); };
    async function run(want) {
      if (running) return; running = true; const first = !state.get('firstDone')?.wuduk; clock.pause('wuduk'); player.freeze(); let done = false;
      try {
        if (has()) { if (!await ui.panel({ title: 'Kamu masih berwuduk', body: '<p class="lead">Wuduk kamu masih sah. Mahu berlatih semula?</p>', buttons: [{ label: 'Tidak', value: false, kind: 'ghost' }, { label: 'Berlatih semula', value: true }] })) return; }
        else if (first) await ui.dialog([{ ...D.bilal_wuduk_intro, voice: 'bilal_wuduk_intro' }]);
        ctx.kenderaan?.dismount?.(); const at = spots.free(places, want, 0, taps.length); standAt(at); spots.hold(places, at, () => running, standAt, taps.length);
        ui.hud(false); ui.block(true); player.avatar.wudukReady = true;
        try { done = await game(first); } finally { flow(false); player.releaseAnim(); player.avatar.wudukReady = false; ui.block(false); ui.hud(true); player.cameraRelease(); player.camera.yaw = player.root.rotation.y + Math.PI; }
        if (!done) return;
        set(true, 'selesai'); state.update('firstDone', (f) => { f.wuduk = true; }); state.set('wudukKali', (state.get('wudukKali') || 0) + 1);
        ui.toast('Wuduk sah! Kamu boleh solat.', 'sah', 3200); bus.emit('kad:give', { id: 'hadas_kecil_01' }); wetT = 30; lastFoot = null;
        if (first) await ui.dialog([{ ...D.bilal_wuduk_sah, voice: 'bilal_wuduk_sah' }]);
      } finally { clock.resume('wuduk'); player.unfreeze(); running = false; }
    }
    anchors.POINTS.wudukPaip.forEach((p, i) => interact.add({ id: 'wuduk_paip_' + i, at: p, radius: 1.7, label: 'Ambil wuduk', onUse: () => run(i) }));
    interact.add({ id: 'wuduk_pintu', at: anchors.PLACES.wuduk.door, radius: 1.8, label: 'Ambil wuduk', onUse: () => run(2) }); // the story marker stands at the door

    ctx.wuduk.update = (dt) => {
      footprints(dt); if (wet) for (acc += dt * 70; acc > 1; acc--) {
        const r = Math.random();
        if (r < 0.45) drop(spoutX + rnd(0.03), SPOUT[0] - Math.random() * 0.2, SPOUT[1] + rnd(0.03), rnd(0.2), -1, rnd(0.2), 0.33, 0.016); else if (r < 0.65) drop(spoutX, SPOUT[0] - POUR + 0.02, SPOUT[1], rnd(1.3), 0.7 + Math.random() * 0.6, rnd(1.3), 0.25, 0.014);
        else { wet.getWorldPosition(v3); drop(v3.x + rnd(0.1), v3.y + rnd(0.08), v3.z + rnd(0.1), rnd(1.2), Math.random() * 1.1, rnd(1.2), 0.4, 0.016); }
      }
      if (!awake) return; awake = false;
      for (let i = 0; i < N; i++) { const p = P[i]; let s = 0; if (p.t > 0) { awake = true; p.t -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; s = p.size * Math.min(1, p.t * 6 + 0.2); } drops.setMatrixAt(i, m4.makeScale(s, s * 1.5, s).setPosition(p.x ?? 0, p.y ?? 0, p.z ?? 0)); }
      drops.visible = awake; drops.instanceMatrix.needsUpdate = true;
    };
  },
  update(dt, ctx) { ctx.wuduk?.update(dt); },
};
