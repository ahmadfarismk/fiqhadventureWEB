// Harian: three daily objectives (shared "Topik Hari Ini" + 2 personal), fixed rewards, reset on the real MYT date.
// Counted from bus events: kerja:selesai {job}, kelas:selesai {lessonId}, kuiz:selesai. Never from prayer (red line 3).
import './telefon.css';
import { REWARD, BONUS_ALL, dateKey, forDay } from '../data/roleplay/daily.js';
import { modal } from '../data/roleplay/util.js';

const WHERE = { kelas: 'di Sekolah KAFA', ceramah: 'di Sekolah KAFA (kelas)', jeti: 'di Sekolah KAFA (kelas)', kerja: 'ambil kerja di Papan Kerja', kuiz: 'di Perpustakaan', kelas_any: 'di Sekolah KAFA' };

export default {
  id: 'daily', order: 20,
  init(ctx) {
    const { ui, state, bus, audio } = ctx;
    function ensure() {
      const key = dateKey(), d = state.get('daily');
      if (d?.date !== key) state.set('daily', { date: key, done: {}, paid: {}, bonus: false });
      return state.get('daily');
    }
    const list = () => forDay(ensure().date);

    function progress(event, info) {
      const d = ensure(); let just = null;
      for (const o of list()) {
        if (o.event !== event || d.paid[o.id] || (o.job && o.job !== info) || (o.lesson && o.lesson !== info)) continue;
        d.done[o.id] = (d.done[o.id] || 0) + 1;
        if (d.done[o.id] >= o.need) { d.paid[o.id] = true; just = o; state.addWang(REWARD, 'harian'); audio.sfx('syiling'); ui.toast(`Harian siap: ${o.label} · +${REWARD} Syiling`, 'gold'); }
      }
      if (just && list().every((o) => d.paid[o.id]) && !d.bonus) { d.bonus = true; state.addWang(BONUS_ALL, 'harian-bonus'); ui.toast(`Semua harian siap! Bonus +${BONUS_ALL} Syiling`, 'gold'); }
      state.set('daily', d); if (just) bus.emit('daily:selesai', { id: just.id });
    }
    bus.on('kerja:selesai', (e) => { if (e.pay > 0) progress('kerja', e.job); });
    bus.on('kelas:selesai', (e) => { progress('kelas', e?.lessonId); progress('kelas_any'); });
    bus.on('kuiz:selesai', () => progress('kuiz'));

    async function open() {
      const d = ensure(), body = ui.el('div', 'rp-list');
      body.appendChild(ui.el('p', 'lead', `Tugasan hari ini (${new Date(d.date + 'T00:00').toLocaleDateString('ms-MY', { day: 'numeric', month: 'long', year: 'numeric' })}). Setiap tugasan <i class="coin"></i> ${REWARD}, semua siap bonus <i class="coin"></i> ${BONUS_ALL}.`));
      for (const o of list()) {
        const n = Math.min(d.done[o.id] || 0, o.need), ok = !!d.paid[o.id];
        const r = ui.el('div', 'rp-row' + (ok ? ' sah' : ''));
        r.innerHTML = `<div class="rp-ico">${ui.ikon(ok ? 'tanda' : o.job ? 'kerja' : o.event === 'kuiz' ? 'latihan' : 'buku')}</div><div class="rp-grow"><div class="rp-name">${ui.esc(o.label)}</div>
          <div class="rp-sub">${n}/${o.need} · ${ui.esc(WHERE[o.job ? 'kerja' : o.event] || '')}${o.shared ? ' · sama untuk semua murid' : ''}</div>
          <div class="rp-bar"><i style="width:${(n / o.need) * 100}%"></i></div></div><div class="rp-chip ${ok ? 'ok' : ''}">${ok ? 'Siap' : '<i class="coin"></i> ' + REWARD}</div>`;
        body.appendChild(r);
      }
      if (d.bonus) body.appendChild(ui.el('div', 'rp-note sah', `Bonus semua tugasan: <i class="coin"></i> ${BONUS_ALL} sudah diterima.`));
      body.appendChild(ui.el('p', 'small', 'Tugasan baharu setiap hari (mengikut tarikh sebenar, waktu Malaysia).'));
      await modal(ctx, { title: 'Tugasan Harian', body, buttons: [{ label: 'Tutup', value: true, kind: 'ghost' }], wide: true });
    }
    ctx.daily = { open, list, pending: () => { const d = ensure(); return list().filter((o) => !d.paid[o.id]); }, progress };
    ctx.telefon?.register({ id: 'harian', label: 'Harian', badge: () => ctx.daily.pending().length, open });
  },
};
