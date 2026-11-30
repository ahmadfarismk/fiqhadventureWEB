// Wuduk: the six rukun at the Tempat Wuduk taps (port of WudukConfig / WudukClient).
// Tertib ("mengikut susunan") is the lesson: pick the NEXT rukun; a wrong pick is neutral grey + a hint, nothing is lost (red line 6).
// Each washing action is ONE press that plays 3 washes (Faris 2026-09-07). Owns state.wuduk; others ask via ctx.wuduk / bus 'wuduk:batalkan'.
import './kelas.css';
import './wuduk.css';
import { STEPS, NIAT, REPEAT_SPEED } from '../data/ibadah/wuduk.js';
import { WUDUK_BATAL } from '../data/ibadah/solat.js';
import { D } from '../data/ibadah/dialog.js';

const ICON = { NIAT: '💭', MUKA: '🙂', TANGAN: '🖐️', KEPALA: '👤', KAKI: '👣', TERTIB: '✅' };
const ABORT = Symbol('abort');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const batalCopy = (reason) => WUDUK_BATAL[reason] || WUDUK_BATAL.default;

export default {
  id: 'wuduk', order: 50,
  init(ctx) {
    const { ui, state, bus, clock, audio, interact, player, anchors, THREE, scene } = ctx;
    const esc = ui.esc;
    let running = false;

    // ── wuduk validity (this module owns it) ────────────────────────────────────
    const has = () => !!state.get('wuduk');
    function set(valid, reason = 'selesai') {
      const was = has();
      if (was !== valid) state.set('wuduk', valid);
      state.set('wudukSebab', valid ? null : reason);
      if (valid) bus.emit('wuduk:sah');
      else if (was) {
        bus.emit('wuduk:batal', { reason });
        if (reason !== 'selesai solat') { const c = batalCopy(reason); ui.toast(`${c.title}. ${c.body}`, 'batal', 4500); }
      }
    }
    ctx.wuduk = { has, set, batalCopy };
    bus.on('wuduk:batalkan', (p) => set(false, p?.reason || 'default'));
    bus.on('clock:day', () => { if (has()) set(false, 'hari baharu'); });

    // ── HUD indicator ───────────────────────────────────────────────────────────
    const chip = ui.el('div', 'chip');
    ui.slot('topLeft').appendChild(chip);
    const draw = () => { const on = has(); chip.textContent = `Wuduk: ${on ? 'Ada' : 'Tiada'}`; chip.style.background = on ? 'var(--sah)' : 'var(--batal)'; };
    bus.on('state:wuduk', draw); draw();

    // ── water at the tap (a few falling blue points; nothing else moves) ───────
    const N = 40;
    const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x5fb8ff, size: 0.16, transparent: true, opacity: 0.9, depthWrite: false }));
    pts.frustumCulled = false; pts.visible = false; scene.add(pts);
    const water = { at: [0, 0], on: false };
    const spawn = (i) => {
      pos[i * 3] = water.at[0] + (Math.random() - 0.5) * 0.25; pos[i * 3 + 1] = 1.25; pos[i * 3 + 2] = water.at[1] + 0.3 + Math.random() * 0.2;
      vel[i * 3] = (Math.random() - 0.5) * 0.3; vel[i * 3 + 1] = Math.random() * 1.2; vel[i * 3 + 2] = Math.random() * 0.5;
    };

    // ── the minigame ─────────────────────────────────────────────────────────────
    async function game(tap, first) {
      const body = ui.el('div', 'ib-flow');
      const pr = ui.panel({ title: 'Berwuduk', body, buttons: [], wide: true, closable: true });
      const aborted = pr.then(() => ABORT);
      const race = (p) => Promise.race([p, aborted]).then((v) => { if (v === ABORT) throw ABORT; return v; });
      const track = ui.el('div', 'wz-track', STEPS.map(() => '<div class="wz-dot"></div>').join(''));
      const stage = ui.el('div'); const hint = ui.el('div', 'ib-hint');
      body.append(track, stage, hint);
      const paint = (n) => [...track.children].forEach((d, i) => { d.className = 'wz-dot' + (i < n ? ' done' : i === n ? ' now' : ''); });
      const order = shuffle(STEPS.map((_, i) => i));
      const repMs = first ? 900 : 900 / REPEAT_SPEED;
      let next = 0, wrong = 0;

      try {
        while (next < STEPS.length) {
          paint(next);
          hint.className = 'ib-hint'; hint.textContent = '';
          stage.innerHTML = '<p class="lead">Pilih langkah wuduk yang seterusnya.</p>';
          const grid = ui.el('div', 'wz-cards'); stage.appendChild(grid);
          const pick = new Promise((res) => {
            for (const i of order) {
              const s = STEPS[i];
              const b = ui.el('button', 'wz-card' + (i < next ? ' done' : ''), `<div class="em">${ICON[s.key] || ''}</div><div>${esc(s.label)}</div><small>${esc(s.subtitle)}</small>`);
              b.onclick = () => {
                if (i === next) return res(i);
                // tertib: out of order is the thing being taught, so it is never punished
                wrong++; audio.sfx('salah'); b.classList.remove('batal'); void b.offsetWidth; b.classList.add('batal');
                hint.textContent = `Belum lagi, cuba langkah lain. Petunjuk: ${STEPS[next].subtitle}`;
                if (wrong >= 2) grid.children[order.indexOf(next)].classList.add('glow');
              };
              grid.appendChild(b);
            }
          });
          const i = await race(pick);
          wrong = 0;
          await race(perform(STEPS[i], i));
          audio.sfx('betul'); next++; paint(next);
          await race(sleep(350));
        }
        stage.innerHTML = '<div class="wz-do"><div class="cap">Wuduk sah!</div><p class="lead">Semua enam rukun sudah dibuat, mengikut susunan.</p></div>';
        audio.sfx('kad'); await sleep(1200);
        body.parentElement?.closePanel?.(true); await pr;
        return true;
      } catch (e) { if (e !== ABORT) throw e; return false; } finally { water.on = false; }

      async function perform(s, idx) {
        const wrap = ui.el('div', 'wz-do'); stage.innerHTML = ''; stage.appendChild(wrap);
        wrap.innerHTML = `<div class="ib-tag">Langkah ${idx + 1} / ${STEPS.length} · ${esc(s.label)}</div>`;
        if (s.showNiat) {
          wrap.appendChild(ui.arab(NIAT.arab));
          wrap.appendChild(ui.el('div', 'ib-rumi', esc(NIAT.rumi)));
          wrap.appendChild(ui.el('div', 'lead', esc(NIAT.makna)));
        }
        const cap = ui.el('div', 'cap'); const splash = ui.el('div', 'wz-splash'); const pips = ui.el('div', 'wz-pips');
        const btn = ui.el('button', 'wz-press'); wrap.append(cap, splash, btn, pips);
        hint.textContent = s.subtitle;
        for (const a of s.actions) {
          cap.textContent = a.caption; btn.textContent = a.prompt; btn.disabled = false;
          pips.innerHTML = Array.from({ length: a.reps }, () => '<div class="wz-pip"></div>').join('');
          await race(new Promise((res) => { btn.onclick = () => { audio.sfx('klik'); res(); }; }));
          btn.disabled = true;
          const wet = !s.showNiat && !s.isSuccess;
          water.on = wet; pts.visible = wet;
          for (let r = 0; r < a.reps; r++) {
            pips.children[r].classList.add('on'); audio.sfx(wet ? 'air' : 'betul');
            if (wet) splash.innerHTML = '<span>💧</span><span>💧</span><span>💧</span>';
            await race(sleep(repMs + 180));
            splash.innerHTML = '';
          }
          water.on = false;
          await race(sleep(200));
        }
      }
    }

    async function run(tap) {
      if (running) return; running = true;
      const first = !state.get('firstDone')?.wuduk;
      water.at = [tap[0], tap[1]];
      clock.pause('wuduk'); player.freeze(); player.faceTowards(tap[0], tap[1] - 5);
      try {
        if (has()) {
          const again = await ui.panel({ title: 'Kamu masih berwuduk', body: '<p class="lead">Wuduk kamu masih sah. Mahu berlatih semula?</p>', buttons: [{ label: 'Tidak', value: false, kind: 'ghost' }, { label: 'Berlatih semula', value: true }] });
          if (!again) return;
        } else if (first) await ui.dialog([{ ...D.bilal_wuduk_intro, voice: 'bilal_wuduk_intro' }]);
        const ok = await game(tap, first);
        if (!ok) return;
        set(true, 'selesai');
        state.update('firstDone', (f) => { f.wuduk = true; });
        ui.toast('Wuduk sah! Kamu boleh solat.', 'sah', 3200); audio.sfx('kad');
        bus.emit('kad:give', { id: 'hadas_kecil_01' }); // CardLibrary: earnedBy d1_wuduk
        if (first) await ui.dialog([{ ...D.bilal_wuduk_sah, voice: 'bilal_wuduk_sah' }]);
      } finally { pts.visible = false; water.on = false; clock.resume('wuduk'); player.unfreeze(); running = false; }
    }

    (anchors.POINTS.wudukPaip || []).forEach((p, i) => interact.add({ id: 'wuduk_paip_' + i, at: p, radius: 1.7, label: 'Ambil wuduk', onUse: () => run(p) }));
    ctx.wuduk.start = (i = 2) => run(anchors.POINTS.wudukPaip[i]);

    ctx.__wudukUpdate = (dt) => {
      if (!pts.visible) return;
      for (let i = 0; i < N; i++) {
        vel[i * 3 + 1] -= 9 * dt; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (pos[i * 3 + 1] < 0.1 || (pos[i * 3] === 0 && pos[i * 3 + 1] === 0)) { if (water.on) spawn(i); else pos[i * 3 + 1] = -5; }
      }
      geo.attributes.position.needsUpdate = true;
    };
  },
  update(dt, ctx) { ctx.__wudukUpdate?.(dt); },
};
