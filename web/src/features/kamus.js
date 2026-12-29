// Kamus Ibadah: the book's "Koleksi Pengertian (Ibadah)", m/s 37-40, verbatim (port of KamusIbadah / KamusClient). Browse by chip, no typing.
import './kelas.css';
import { BAB, ISTILAH } from '../data/ibadah/kamus.js';
import { runLesson, lessonById } from './kelas.js';

export default {
  id: 'kamus', order: 57,
  init(ctx) {
    const { ui, audio } = ctx;
    const esc = ui.esc;

    async function open() {
      let bab = 'semua';
      for (;;) {
        const body = ui.el('div', 'ib-flow');
        const chips = ui.el('div', 'ib-chips'); body.appendChild(chips);
        for (const [id, nama] of [['semua', 'Semua'], ...BAB.map((b) => [b.id, b.nama])]) {
          const c = ui.el('button', 'ib-chip' + (bab === id ? ' on' : ''), esc(nama));
          c.onclick = () => { audio.sfx('klik'); bab = id; body.parentElement.closePanel('chip'); };
          chips.appendChild(c);
        }
        const list = ui.el('div', 'ib-opts');
        for (const t of ISTILAH.filter((x) => bab === 'semua' || x.bab === bab)) {
          list.appendChild(ui.el('div', 'ib-say', `<div>${esc(t.istilah)}</div><div style="font-weight:700;margin-top:4px">${esc(t.maksud)}</div><div class="ib-extra">m/s ${t.page}</div>`));
        }
        body.appendChild(list);
        const r = await ui.panel({ title: 'Kamus Ibadah', body, wide: true, buttons: [{ label: 'Uji Kamus', value: 'uji', kind: 'gold' }, { label: 'Tutup', value: null, kind: 'ghost' }] });
        if (r === 'chip') continue;
        if (r === 'uji') { await runLesson(ctx, lessonById.silibus_kamus, { speaker: 'Kak Sofia' }); continue; }
        return;
      }
    }

    ctx.kamus = { open };
    ctx.telefon?.register({ id: 'kamus', label: 'Kamus', icon: 'img/app_kamus.webp', open, order: 22 });
  },
};
