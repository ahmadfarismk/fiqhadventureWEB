// Kad Ilmu: the collection book. Cards are earned deterministically (red line 2): you did the thing, you get the card.
// Anyone can award a card with bus.emit('kad:give', { id }) or ctx.kad.unlock(id).
import './kelas.css';
import './kadilmu.css';
import { CARDS, TOPIC_LABEL, TOPIC_ORDER } from '../data/ibadah/kad.js';
import { LESSONS } from '../data/ibadah/kelas.js';

const byId = Object.fromEntries(CARDS.map((c) => [c.id, c]));
const lessonTitle = Object.fromEntries(LESSONS.map((l) => [l.id, l.title]));

export default {
  id: 'kadilmu', order: 20,
  init(ctx) {
    const { ui, state, bus, audio } = ctx;
    const esc = ui.esc;
    const has = (id) => !!state.get('kad')?.[id];
    const count = () => CARDS.filter((c) => has(c.id)).length;

    /** award a card (idempotent). silent: the caller will show it itself. Returns true when it is new. */
    function unlock(id, { silent = false } = {}) {
      const c = byId[id];
      if (!c || has(id)) return false;
      state.update('kad', (k) => { k[id] = true; });
      if (!silent) { ui.toast(`Kad Ilmu baharu: ${c.title}`, 'gold', 3200); audio.sfx('kad'); }
      bus.emit('kad:unlock', { id });
      return true;
    }
    ctx.kad = { unlock, has, count, card: (id) => byId[id], total: CARDS.length };
    bus.on('kad:give', (p) => unlock(p?.id ?? p));

    // where a locked card comes from, in words (no spoilers beyond the lesson name)
    const from = (c) => (lessonTitle[c.earnedBy] ? `Pelajaran: ${lessonTitle[c.earnedBy]}`
      : c.earnedBy === 'd1_wuduk' ? 'Selesaikan wuduk di Tempat Wuduk'
      : c.earnedBy === 'feri_musafir' ? 'Dengar cerita musafir' : 'Acara tertentu dalam kampung');

    async function open() {
      let panelEl;
      const body = ui.el('div', 'ib-flow');
      const pr = ui.panel({ title: 'Kad Ilmu', body, buttons: [], wide: true });
      panelEl = body.closest('.panel');
      let closed = false; pr.then(() => { closed = true; });

      const grid = () => {
        body.innerHTML = '';
        const top = ui.el('div', 'kad-top', `<span class="ib-tag">Kad dikumpul kerana belajar</span><span class="kad-count">${count()} / ${CARDS.length}</span>`);
        body.appendChild(top);
        for (const t of TOPIC_ORDER) {
          const list = CARDS.filter((c) => c.topic === t);
          if (!list.length) continue;
          const n = list.filter((c) => has(c.id)).length;
          const blk = ui.el('div', 'kad-block', `<h3>${esc(TOPIC_LABEL[t] || t)}<span>${n} / ${list.length}</span></h3>`);
          const g = ui.el('div', 'kad-grid');
          for (const c of list) {
            const on = has(c.id);
            const b = ui.el('button', `kad-tile ${on ? 'on' : 'off'}`, `<div class="im">${c.img ? `<img src="${c.img}" alt="">` : ''}</div><div class="tt">${on ? esc(c.title) : '? ? ?'}</div>`);
            b.onclick = () => { audio.sfx('klik'); detail(c); };
            g.appendChild(b);
          }
          blk.appendChild(g); body.appendChild(blk);
        }
        panelEl.querySelector('.panel-head h2').textContent = 'Kad Ilmu';
      };
      const detail = (c) => {
        const on = has(c.id);
        body.innerHTML = '';
        panelEl.querySelector('.panel-head h2').textContent = on ? c.title : 'Kad belum dibuka';
        const d = ui.el('div', 'kad-detail');
        if (on) {
          d.innerHTML = `${c.img ? `<img src="${c.img}" alt="">` : ''}<div class="body">${esc(c.body)}</div><div class="src">${c.page ? `Buku UPKK Itu Mudah · m/s ${c.page}` : 'Bukan dari buku'}</div>`;
        } else {
          d.innerHTML = `<div class="body">Kad ini belum dibuka.<br><span class="small">${esc(from(c))}</span></div>`;
        }
        body.appendChild(d);
        body.appendChild(ui.el('div', 'ib-row')).appendChild(ui.button('Kembali', grid, { kind: 'ghost' }));
      };
      grid();
      // close from the outside (e.g. a phone) is not needed: the X button resolves the panel
      await pr; void closed;
    }

    ctx.telefon?.register({ id: 'kadilmu', label: 'Kad Ilmu', icon: 'img/app_kadilmu.webp', open, order: 20 });
    ui.dock('bottomRight', { icon: 'img/app_kadilmu.webp', label: 'Kad Ilmu', onClick: () => { if (!ui.modalOpen) open(); } });
    ctx.kad.open = open;
  },
};
