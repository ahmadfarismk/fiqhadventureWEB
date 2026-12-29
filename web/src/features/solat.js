// Solat: azan -> wuduk gate -> niat panel -> calm veil with a rakaat counter (port of SolatConfig / SolatClient / SolatService).
// RED LINE 1: nobody is ever shown praying. The avatar only stands; the prayer is the screen (niat image, rakaat counter).
// Prayer pays mata + a streak, NEVER wang (red line 3). Wuduk is consumed after every prayer (Roblox rule: wuduk per prayer).
import './kelas.css';
import './solat.css';
import { NIAT, LABEL, TIMING, COPY } from '../data/ibadah/solat.js';
import { D } from '../data/ibadah/dialog.js';
import { LESSONS } from '../data/ibadah/kelas.js';
import { batalCopy } from './wuduk.js';
import { spots } from '../core/spots.js';
import { shuffle } from '../data/roleplay/util.js';

const RUKUN = LESSONS.find((l) => l.id === 'd2_kelas_solat_fardhu')?.rukun ?? [];   // the book's list, shown as text cards
const NIAT_DHUHA = LESSONS.find((l) => l.id === 'silibus_sunat_1')?.niatDhuha?.[0];
const AZAN_SEC = 30;   // the opening of the call, then it fades

const POINTS_PER_PRAYER = 10;   // SolatService.POINTS_PER_PRAYER
const JUMAAT_BONUS = 10;        // SolatService.JUMAAT_BONUS
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default {
  id: 'solat', order: 60,
  init(ctx) {
    const { ui, state, bus, clock, audio, interact, player, anchors, THREE, scene, camera, world } = ctx;
    const esc = ui.esc;
    const { WAKTU } = clock;
    const P = anchors.POINTS, PL = anchors.PLACES;
    const pausedSec = {};           // waktu id -> seconds the clock was paused (wuduk, kelas...) while its window was open
    let owed = null;                // { waktu, left }: a waktu that ended while the child was busy is still owed to them
    let praying = false, myObjective = false, shownNoWuduk = false, mark = null;

    const rec = () => state.get('solat')?.[clock.day] || {};
    const prayed = (id) => ['awal', 'lewat'].includes(rec()[id]);
    const hasWuduk = () => !!state.get('wuduk');

    /** which prayer the child may pray right now, and whether it counts as on time */
    function target() {
      const win = clock.openWindow();
      if (win && !prayed(win.waktu.id)) return { w: win.waktu, status: 'awal' };
      if (owed && !prayed(owed.waktu.id)) return { w: owed.waktu, status: 'awal' };
      if (win) return null;
      const missed = WAKTU.filter((w) => rec()[w.id] === 'tertinggal');
      return missed.length ? { w: missed[missed.length - 1], status: 'lewat' } : null;
    }

    // ── objective + marker ──────────────────────────────────────────────────────
    function showObjective() {
      const t = target();
      if (!t || t.status !== 'awal') return;
      ui.objective(`Azan ${t.w.label}! ${hasWuduk() ? 'Pergi ke masjid dan solat' : 'Ambil wuduk dan pergi ke masjid'}`);
      myObjective = true;
      const to = hasWuduk() ? PL.masjid.door : PL.wuduk.door;
      if (ctx.world.marker) { ctx.world.clearMarker?.(); ctx.world.marker(to); mark = to; }
    }
    function clearObjective() {
      if (myObjective) { ui.objective(null); myObjective = false; }
      if (mark) { ctx.world.clearMarker?.(); mark = null; }
    }

    // ── prompts inside the masjid / surau ───────────────────────────────────────
    function refresh() {
      const t = target();
      const label = t ? `Solat ${LABEL[t.w.id] || t.w.label}${t.status === 'lewat' ? ' (lewat)' : ''}` : 'Solat';
      for (const [id, at, where] of [['solat_masjid', P.masjidSaf, 'masjid'], ['solat_surau', P.surauSaf, 'surau']]) {
        interact.add({ id, at, radius: 3.2, label, enabled: () => !!target() && !praying, onUse: () => pray(where) });
        interact.add({
          id: id + '_sudah', at, radius: 3.2, label: 'Solat sudah ditunaikan',
          enabled: () => { const w = clock.openWindow(); return !!w && prayed(w.waktu.id) && !praying; },
          onUse: async () => { const w = clock.openWindow(); ui.toast(`Kamu sudah solat ${w?.waktu.label || ''}. Teruskan hari kamu.`, 'info'); },
        });
      }
    }

    // ── events ──────────────────────────────────────────────────────────────────
    let call = null, callT = 0;
    function azan() {
      hush(); if (state.get('settings')?.muzik === false) return; audio.hold('azan', ''); const a = call = audio.play('music/azan.mp3', { volume: 0.5 });
      callT = setTimeout(() => { let v = a.volume; const f = setInterval(() => { v -= 0.02; if (v <= 0 || call !== a) { clearInterval(f); if (call === a) hush(); } else a.volume = v; }, 120); }, (AZAN_SEC - 3) * 1000);
    }
    function hush() { clearTimeout(callT); call?.pause(); call = null; audio.release('azan'); }
    document.addEventListener('visibilitychange', () => { if (call) document.hidden ? call.pause() : call.play().catch(() => {}); });
    bus.on('waktu:azan', (w) => {
      pausedSec[w.id] = 0;
      ui.toast(`Azan ${w.label}! Ambil wuduk dan pergi ke masjid.`, 'gold', 4200); azan();
      refresh(); showObjective();
    });
    bus.on('waktu:tamat', (w) => {
      if (prayed(w.id) || rec()[w.id] === 'tertinggal') { clearObjective(); refresh(); return; }
      const credit = pausedSec[w.id] || 0;
      if (credit > 1 && !praying) {
        if (owed) missed(owed.waktu);
        owed = { waktu: w, left: credit };
        ui.toast(`Solat ${w.label} masih boleh. ${ctx.net?.room ? 'Waktunya tamat' : 'Masa berhenti'} semasa kamu belajar atau berwuduk, jadi solat ${w.label} masih dikira tepat waktu untuk kamu. Pergi solat sekarang.`, 'info', 6500);
        refresh(); return;
      }
      missed(w);
    });
    bus.on('wuduk:sah', () => { if (myObjective) showObjective(); });
    bus.on('wuduk:batal', () => { if (myObjective && target()) showObjective(); });

    /** a waktu passed unprayed: noted neutrally. Nothing is taken away; the streak pauses, best is kept (§K1). */
    function missed(w) {
      if (rec()[w.id]) return;
      state.update('solat', (s) => { (s[clock.day] ??= {})[w.id] = 'tertinggal'; });
      state.set('streak', 0);
      clearObjective(); refresh();
      ui.toast(`Solat ${w.label} terlepas. Solat wajib walau dalam apa keadaan. Solatlah pada awal waktu dan jangan melengahkannya (m/s 7). Waktu seterusnya peluang baharu, ambil wuduk awal.`, 'batal', 7000);
      bus.emit('solat:tertinggal', { waktu: w.id });
    }

    // ── the prayer ──────────────────────────────────────────────────────────────
    async function pray(where) {
      const t = target(); if (!t || praying) return;
      const { w, status } = t;
      if (!hasWuduk()) {
        const c = batalCopy(state.get('wudukSebab') || 'default');
        ui.toast(`${c.title}. ${c.body}`, 'batal', 5000);
        if (ctx.world.marker) { ctx.world.clearMarker?.(); ctx.world.marker(PL.wuduk.door); mark = PL.wuduk.door; }
        ui.objective(COPY.noWuduk + ' Pergi ke Tempat Wuduk'); myObjective = true;
        if (!shownNoWuduk) { shownNoWuduk = true; await ui.dialog([{ ...D.bilal_noWuduk, voice: 'bilal_noWuduk' }]); }
        return; // retry on re-entry: the prompt simply comes back, nothing is stuck
      }
      const jumaat = status === 'awal' && w.id === 'zohor' && clock.hari === 'Jumaat' && state.get('watak')?.jantina === 'lelaki';
      const niat = NIAT[jumaat ? 'jumaat' : w.id];
      const nama = jumaat ? LABEL.jumaat : `Solat ${LABEL[w.id] || w.label}`;
      const rakaat = jumaat ? 2 : w.rakaat; // the niat itself says dua rakaat
      const room = ctx.net?.room; praying = true; hush(); clock.pause('solat'); player.freeze();
      try {
        if (!await flow(where, nama, niat, rakaat) || ctx.net?.room !== room) return;   // backed out, or the room was lost meanwhile: that day is not this child's own

        // 3. record + rewards (mata and streak only)
        state.update('solat', (s) => { (s[clock.day] ??= {})[w.id] = status; });
        let mata = 0, streak = state.get('streak') || 0;
        if (status === 'awal') {
          mata = POINTS_PER_PRAYER + (jumaat ? JUMAAT_BONUS : 0);
          ctx.state.addMata(mata, 'solat');
          streak += 1; state.set('streak', streak); state.set('solatBest', Math.max(state.get('solatBest') || 0, streak));
          if (jumaat) bus.emit('kad:give', { id: 'acara_islam_01' });
        }
        owed = null;
        ctx.wuduk?.set(false, 'selesai solat');
        clearObjective();
        refresh();
        bus.emit('solat:selesai', { waktu: w.id, status, jumaat });

        // 4. done card
        const c = batalCopy('selesai solat');
        const sum = ui.el('div', 'ib-sum');
        sum.appendChild(ui.el('div', 'ib-badge', status === 'awal' ? `+${mata} mata` : 'Sudah solat'));
        if (status === 'awal') sum.appendChild(ui.el('p', 'lead', `Hari berturut-turut ke masjid (dalam permainan sahaja): ${streak}`));
        else sum.appendChild(ui.el('p', 'lead', 'Mata dan kiraan hari hanya untuk solat tepat waktu.'));
        sum.appendChild(ui.el('p', 'small', `${esc(c.title)}. ${esc(c.body)}`));
        await ui.panel({ title: `${nama} selesai!`, body: sum, buttons: [{ label: 'Teruskan', value: true, kind: 'sah' }], closable: false });
        await ui.dialog([{ ...D.solat_selesai, voice: 'solat_selesai' }]);
      } finally { leaveSaf(); praying = false; clock.resume('solat'); player.unfreeze(); }
    }

    // ---- the saf: gold circles on the carpet; the child walks to one and stands there facing the mihrab
    let slots = [], jemaah = [];
    const leaveSaf = () => { world.labels(true); player.cameraRelease(); player.camera.yaw = 0; for (const s of slots) { s.disc.removeFromParent(); s.disc.material.dispose(); } jemaah.forEach((n) => n.remove()); slots = []; jemaah = []; };
    const discGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.03, 28);
    async function chooseSaf(where) {
      ctx.kenderaan?.dismount?.(); const surau = where === 'surau', [bx, bz] = surau ? P.surauSaf : P.masjidSaf, girl = state.get('watak')?.jantina === 'perempuan', room = !!ctx.net?.room;
      // boys fill the front and middle; the girls' saf is a block on the right [layout to be confirmed by Faris]. Every block holds at least ten.
      const xs = girl ? (surau ? [3.8, 5.6] : [8.6, 10.2, 11.8]) : surau ? [-5.4, -3.6, -1.8, 0, 1.8] : [-9.5, -5, -2.5, 0, 2.5, 5], rows = surau ? [-0.5, -2, 1, 2.5, 4] : girl ? [0, -2.1, -4.2, 2.1, 4.2] : [0, -3.15, -6.3, 3.15];
      for (const r of rows) for (const x of xs) {
        const q = { x: bx + x, z: bz + r }, c = { ...q }; world.grid.push(c, 0.35); if (Math.hypot(c.x - q.x, c.z - q.z) > 0.01) continue; // a pillar or a wall is there
        const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.85 })); disc.position.set(q.x, world.groundAt(q.x, q.z) + 0.1, q.z); scene.add(disc); slots.push({ at: [q.x, q.z], disc, taken: false });
      }
      if (!room) slots.forEach((s, i) => { if (i % 4 !== 1) return; s.taken = true; s.disc.visible = false; jemaah.push(world.npc({ id: 'jemaah_' + i, at: s.at, face: Math.PI, look: girl ? { baju: [0x2f8f63, 0x8a4fd3, 0x2c6bd6][i % 3], tudung: [0xf4f0e6, 0x1f3a8f, 0xe85d8a][i % 3], skinIdx: i % 4 } : { baju: [0xf4f0e6, 0x2f8f63, 0x2c6bd6][i % 3], seluar: 0x24324a, kopiah: true, kopiahCol: i % 2 ? 0xf4f0e6 : 0x1a1a22, style: 'melayu', skinIdx: i % 4 } })); });
      world.labels(false); player.cameraFocus({ x: bx + (girl ? xs[0] / 2 : 0), y: 1, z: bz - 1.5 }, surau ? 9 : 12, 0.75, 0);
      const root = document.getElementById('ui'), ov = ui.el('div', 'sl-saf'), card = ui.el('div', 'sl-hint', '<div>Pilih tempat dalam saf. Tekan bulatan emas.</div>'), row = ui.el('div', 'ib-row'); card.appendChild(row); ov.appendChild(card); ui.hud(false); ui.block(true); root.appendChild(ov);
      const near = (x, z, max) => { let b = -1, bd = max; slots.forEach((s, i) => { const d = Math.hypot(s.at[0] - x, s.at[1] - z); if (!s.taken && d < bd) { bd = d; b = i; } }); return b; }, ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.1), hit = new THREE.Vector3();
      const watch = room && setInterval(() => slots.forEach((s) => { s.taken = spots.taken(s.at); s.disc.visible = !s.taken; }), 200);
      const i = await new Promise((res) => {
        ov.onclick = (e) => { if (e.target !== ov) return; ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); if (!ray.ray.intersectPlane(plane, hit)) return; const k = near(hit.x, hit.z, 1.3); if (k >= 0) { audio.sfx('klik'); res(k); } };
        row.append(ui.button('Batal', () => res(-1), { kind: 'ghost' }), ui.button('Isi mana-mana', () => res(near(player.position.x, player.position.z, 1e9)), { kind: 'gold' }));
      });
      clearInterval(watch); ov.remove(); ui.block(false); ui.hud(true); if (i < 0) return false;
      const list = slots.map((s) => s.at), go = async (k) => { slots.forEach((s) => { s.disc.visible = false; }); const [x, z] = list[k]; await Promise.race([player.walkTo(x, z, 3.5), sleep(TIMING.WALK_TIMEOUT * 1000)]); player.stopWalk(); player.position.x = x; player.position.z = z; player.velocity.set(0, 0, 0); player.root.rotation.y = Math.PI; };
      await go(i); const k = spots.free(list, i); if (k !== i) await go(k); spots.hold(list, k, () => praying, go); return true;
    }

    /** everything before the reward: saf, niat, the rukun as text cards (first three times), the veil, one question. false = backed out */
    async function flow(where, nama, niat, rakaat, sunat = false) {
      if (!await chooseSaf(where)) return false;
      const body = ui.el('div', 'ib-sum', `<div class="ib-badge">${esc(nama)} · ${rakaat} rakaat</div>`); body.appendChild(ui.arab(niat.arab)); if (niat.rumi) body.appendChild(ui.el('div', 'ib-rumi', esc(niat.rumi))); body.appendChild(ui.el('div', 'lead', esc(niat.makna)));
      const go = ui.button('Saya sudah berniat', () => body.parentElement.closePanel(true), { kind: 'sah' }); go.disabled = true; setTimeout(() => { go.disabled = false; }, TIMING.NIAT_HOLD * 1000); body.append(ui.el('div', 'ib-hint', 'Baca niat perlahan-lahan.'), go);
      if (!await ui.panel({ title: COPY.niatTitle, body, buttons: [] })) return false;
      const seen = state.get('solatRukun') || 0; if (!sunat && seen < 3 && RUKUN.length) { await rukunCards(); state.set('solatRukun', seen + 1); }
      const p = player.position; player.cameraFocus({ x: p.x * 0.6, y: 2.2, z: p.z - 6 }, 9, 0.14, 0);   // from behind, towards the mihrab; never a body from the front (red line 1)
      await veil(nama, rakaat); if (!sunat) await askRakaat(nama, rakaat); return true;
    }
    async function rukunCards() {
      const body = ui.el('div', 'ib-flow sl-rukun'), pr = ui.panel({ title: 'Ingat Rukun', body, buttons: [] }); let i = 0;
      const show = () => {
        body.innerHTML = `<div class="ib-tag">Rukun solat · ${i + 1} / ${RUKUN.length}</div><div class="ib-say">${esc(RUKUN[i])}</div>`; const row = ui.el('div', 'ib-row'), end = i === RUKUN.length - 1, close = () => body.parentElement.closePanel(true);
        if (i) row.appendChild(ui.button('Kembali', () => { i--; show(); }, { kind: 'ghost' })); row.append(ui.button('Langkau', close, { kind: 'ghost' }), ui.button(end ? 'Faham' : 'Seterusnya', () => { if (end) close(); else { i++; show(); } })); body.appendChild(row);
      };
      show(); await pr;
    }
    async function askRakaat(nama, rakaat) {
      const body = ui.el('div', 'ib-opts'), info = ui.el('div', 'ib-hint'), on = ui.button('Teruskan', () => body.parentElement.closePanel(true), { kind: 'sah' }); on.style.display = 'none'; let done = false;
      const btn = shuffle([2, 3, 4]).map((n) => { const b = ui.el('button', 'ib-opt', `<span>${n} rakaat</span>`); b.n = n; b.onclick = () => { if (done) return; done = true; if (n === rakaat) { audio.sfx('betul'); b.classList.add('sah'); setTimeout(() => body.parentElement.closePanel(true), 700); } else { audio.sfx('salah'); b.classList.add('batal'); btn.find((q) => q.n === rakaat).classList.add('sah'); info.textContent = `Jawapan: ${rakaat} rakaat.`; on.style.display = ''; } }; return b; });
      body.append(...btn, info, on); await ui.panel({ title: `Berapa rakaat ${nama}?`, body, buttons: [] });
    }

    // ---- solat sunat Dhuha: after sunrise until Zohor, once a day, mata only, wuduk kept, nothing recorded when missed
    // shortcut: Tarawih, Witir, Raya and Gerhana are in the book data but need an Islamic calendar in the game; add them here when it exists.
    const dhuha = () => { const w = WAKTU[0]; return NIAT_DHUHA && !praying && !target() && clock.hour >= w.clock + w.window / 60 + 28 / 60 && clock.hour < WAKTU[1].clock && state.get('sunat')?.dhuha !== clock.day; };
    for (const [w, at] of [['masjid', P.masjidSaf], ['surau', P.surauSaf]]) interact.add({ id: 'sunat_dhuha_' + w, at, radius: 3.2, label: 'Solat Sunat Dhuha', enabled: dhuha, onUse: async () => {
      if (!hasWuduk()) { const c = batalCopy(state.get('wudukSebab') || 'default'); return ui.toast(`${c.title}. ${c.body}`, 'batal', 5000); }
      const room = ctx.net?.room; praying = true; clock.pause('solat'); player.freeze(); let ok = false;
      try { ok = await flow(w, 'Solat Sunat Dhuha', { arab: NIAT_DHUHA.arab, makna: NIAT_DHUHA.label }, 2, true) && ctx.net?.room === room; } finally { leaveSaf(); praying = false; clock.resume('solat'); player.unfreeze(); }
      if (!ok) return; state.set('sunat', { ...state.get('sunat'), dhuha: clock.day }); state.addMata(5, 'sunat'); bus.emit('solat:sunat', { jenis: 'dhuha' }); ui.toast('Alhamdulillah. Solat Sunat Dhuha selesai. +5 mata.', 'sah', 4000);
    } });

    async function veil(nama, rakaat) {
      const root = document.getElementById('ui');
      const v = ui.el('div', 'sl-veil', `<div class="sl-veil-card"><h2>${esc(nama)}</h2><div class="lead">${esc(COPY.walk)}</div><div class="sl-rak">${Array.from({ length: rakaat }, (_, i) => `<span>${i + 1}</span>`).join('')}</div><div class="small">Rakaat <b class="cur">0</b> / ${rakaat}</div></div>`);
      root.appendChild(v); await sleep(30); v.classList.add('in'); await sleep(TIMING.FADE_IN * 1000 * 0.9 + TIMING.SETTLE * 500);
      const dots = [...v.querySelectorAll('.sl-rak span')], cur = v.querySelector('.cur');
      for (let i = 0; i < rakaat; i++) { dots[i].classList.add('on'); cur.textContent = i + 1; audio.sfx('klik'); await sleep(1500); }
      await sleep(TIMING.HELD * 400);
      audio.sfx('kad'); v.classList.remove('in'); await sleep(TIMING.FADE_OUT * 700); v.remove();
    }

    // ── the people of the masjid (standing, never praying) ─────────────────────
    const npcs = {};
    function spawnNpcs() {
      if (npcs.done || !ctx.world.npc) return;
      const mk = (id, at, name, role, look, lines) => {
        try { ctx.world.npc({ id, at, face: 0, name, role, look }); } catch (e) { console.warn('[solat] npc', id, e); return; }
        interact.add({ id: 'npc_' + id, at, radius: 2.4, label: `Bual dengan ${name.split(' ')[0]} ${name.split(' ')[1] || ''}`.trim(), onUse: () => ui.dialog(lines()) });
      };
      mk('imam', [-6, -85], 'Imam Haji Rahman', 'imam', { baju: 0xf2ece0, seluar: 0xf2ece0, kopiah: 0xffffff },
        () => [{ ...D.imam_greet, voice: 'imam_greet' }, { ...D.imam_waktu, voice: 'imam_waktu' }]);
      mk('bilal', [7, -72], 'Pak Bilal Osman', 'bilal', { baju: 0x186a72, seluar: 0x24324a, kopiah: 0x16202f },
        () => { const t = target(); return [t ? (hasWuduk() ? { ...D.bilal_talk_open, voice: 'bilal_talk_open' } : { ...D.bilal_noWuduk, voice: 'bilal_noWuduk' }) : { ...D.bilal_talk, voice: 'bilal_talk' }]; });
      npcs.done = true;
    }

    const otherDays = () => { owed = null; for (const k in pausedSec) delete pausedSec[k]; clearObjective(); refresh(); showObjective(); };   // in or out of a shared room: another clock, another record
    bus.on('net:joined', otherDays); bus.on('net:alone', otherDays);
    refresh(); spawnNpcs();
    bus.on('game:start', () => { spawnNpcs(); const w = clock.openWindow(); if (w && !prayed(w.waktu.id)) showObjective(); });
    let acc = 0;
    ctx.__solatUpdate = (dt) => {
      const w = clock.openWindow();
      if (w && clock.paused && !ctx.rumah?.sleeping) pausedSec[w.waktu.id] = (pausedSec[w.waktu.id] || 0) + dt;
      if (owed && !clock.paused) { owed.left -= dt; if (owed.left <= 0) { const o = owed.waktu; owed = null; missed(o); } }
      if (!npcs.done && (acc += dt) > 1) { acc = 0; spawnNpcs(); }
    };
    ctx.solat = { target, pray, owed: () => owed };
    ctx.telefon?.register?.({ id: 'solat', label: 'Solat', icon: 'img/app_solat.webp', order: 21, open: async () => {
      const r = rec();
      const rows = WAKTU.map((w) => `<div class="ib-opt ${['awal', 'lewat'].includes(r[w.id]) ? 'sah' : r[w.id] === 'tertinggal' ? 'batal' : ''}" style="pointer-events:none"><span class="n">${w.rakaat}</span>${esc(w.label)} <span class="small" style="margin-left:auto">${{ awal: 'tepat waktu', lewat: 'lewat', tertinggal: 'terlepas' }[r[w.id]] || 'belum'}</span></div>`).join('');
      await ui.panel({ title: `Rekod Solat · Hari ${clock.day}`, body: `<div class="ib-opts">${rows}</div><p class="small">Rekod kehadiran di masjid dalam permainan sahaja.</p>`, buttons: [{ label: 'Tutup', value: true, kind: 'ghost' }] });
    } });
  },
  update(dt, ctx) { ctx.__solatUpdate?.(dt); },
};
