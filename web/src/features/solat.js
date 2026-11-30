// Solat: azan -> wuduk gate -> niat panel -> calm veil with a rakaat counter (port of SolatConfig / SolatClient / SolatService).
// RED LINE 1: nobody is ever shown praying. The avatar only stands; the prayer is the screen (niat image, rakaat counter).
// Prayer pays mata + a streak, NEVER wang (red line 3). Wuduk is consumed after every prayer (Roblox rule: wuduk per prayer).
import './kelas.css';
import './solat.css';
import { NIAT, LABEL, TIMING, COPY } from '../data/ibadah/solat.js';
import { D } from '../data/ibadah/dialog.js';
import { batalCopy } from './wuduk.js';

const POINTS_PER_PRAYER = 10;   // SolatService.POINTS_PER_PRAYER
const JUMAAT_BONUS = 10;        // SolatService.JUMAAT_BONUS
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default {
  id: 'solat', order: 60,
  init(ctx) {
    const { ui, state, bus, clock, audio, interact, player, anchors } = ctx;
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
    bus.on('waktu:azan', (w) => {
      pausedSec[w.id] = 0;
      ui.toast(`Azan ${w.label}! Ambil wuduk dan pergi ke masjid.`, 'gold', 4200); audio.sfx('buka');
      refresh(); showObjective();
    });
    bus.on('waktu:tamat', (w) => {
      if (prayed(w.id) || rec()[w.id] === 'tertinggal') { clearObjective(); refresh(); return; }
      const credit = pausedSec[w.id] || 0;
      if (credit > 1 && !praying) {
        if (owed) missed(owed.waktu);
        owed = { waktu: w, left: credit };
        ui.toast(`Solat ${w.label} masih boleh. Masa berhenti semasa kamu belajar atau berwuduk, jadi solat ${w.label} masih dikira tepat waktu untuk kamu. Pergi solat sekarang.`, 'info', 6500);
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
      praying = true; clock.pause('solat'); player.freeze();
      const mihrab = where === 'surau' ? [P.surauSaf[0], P.surauSaf[1] - 6] : P.masjidMimbar;
      player.faceTowards(mihrab[0], mihrab[1]);
      try {
        // 1. niat panel
        const body = ui.el('div', 'ib-sum');
        body.appendChild(ui.el('div', 'ib-badge', `${esc(nama)} · ${rakaat} rakaat`));
        body.appendChild(ui.arab(niat.arab));
        body.appendChild(ui.el('div', 'ib-rumi', esc(niat.rumi)));
        body.appendChild(ui.el('div', 'lead', esc(niat.makna)));
        const go = ui.button('Saya sudah berniat', () => body.parentElement.closePanel(true), { kind: 'sah' });
        go.disabled = true; setTimeout(() => { go.disabled = false; }, TIMING.NIAT_HOLD * 1000);
        body.appendChild(ui.el('div', 'ib-hint', 'Baca niat perlahan-lahan.'));
        body.appendChild(go);
        const ok = await ui.panel({ title: COPY.niatTitle, body, buttons: [], closable: true });
        if (!ok) return;

        // 2. the veil: the prayer happens off-screen, the screen only counts rakaat
        await veil(nama, rakaat);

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
        if (status === 'awal') sum.appendChild(ui.el('p', 'lead', `Rentetan kehadiran di masjid (dalam permainan sahaja): ${streak}`));
        else sum.appendChild(ui.el('p', 'lead', 'Mata dan rentetan hanya untuk solat tepat waktu.'));
        sum.appendChild(ui.el('p', 'small', `${esc(c.title)}. ${esc(c.body)}`));
        await ui.panel({ title: `${nama} selesai!`, body: sum, buttons: [{ label: 'Teruskan', value: true, kind: 'sah' }], closable: false });
        await ui.dialog([{ ...D.solat_selesai, voice: 'solat_selesai' }]);
      } finally { praying = false; clock.resume('solat'); player.unfreeze(); }
    }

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
    ctx.telefon?.register?.({ id: 'solat', label: 'Solat', icon: 'img/app_solat.png', order: 21, open: async () => {
      const r = rec();
      const rows = WAKTU.map((w) => `<div class="ib-opt ${['awal', 'lewat'].includes(r[w.id]) ? 'sah' : r[w.id] === 'tertinggal' ? 'batal' : ''}" style="pointer-events:none"><span class="n">${w.rakaat}</span>${esc(w.label)} <span class="small" style="margin-left:auto">${{ awal: 'tepat waktu', lewat: 'lewat', tertinggal: 'terlepas' }[r[w.id]] || 'belum'}</span></div>`).join('');
      await ui.panel({ title: `Rekod Solat · Hari ${clock.day}`, body: `<div class="ib-opts">${rows}</div><p class="small">Rekod kehadiran di masjid dalam permainan sahaja.</p>`, buttons: [{ label: 'Tutup', value: true, kind: 'ghost' }] });
    } });
  },
  update(dt, ctx) { ctx.__solatUpdate?.(dt); },
};
