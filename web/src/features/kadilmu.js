// Kad Ilmu: the collection book. Cards are earned deterministically (red line 2): you did the thing, you get the card.
// A card is also for remembering: look at the front, say it in your head, turn it over, then put it with "sudah ingat" or back in the "belum ingat" pile.
// Turning cards pays nothing; remembered ones come back after 1, 3 and 7 game days.
// Anyone can award a card with bus.emit('kad:give', { id }) or ctx.kad.unlock(id).
import './kelas.css';
import './kadilmu.css';
import { CARDS, TOPIC_LABEL, TOPIC_ORDER } from '../data/ibadah/kad.js';
import { LESSONS } from '../data/ibadah/kelas.js';

const byId = Object.fromEntries(CARDS.map((c) => [c.id, c]));
const lessonTitle = Object.fromEntries(LESSONS.map((l) => [l.id, l.title]));
const JARAK = [1, 3, 7], SESI = 8, FIKIR = 1200;   // game days until a remembered card comes back; cards in one sitting; ms before a card can be turned
/** r = { lv, hari } or nothing for a card never looked at. A day too far ahead means another clock (a shared room): ask again */
export const perlu = (r, hari) => !r?.lv || r.hari <= hari || r.hari > hari + JARAK.at(-1);
export const lepas = (r, hari, ingat) => { const lv = ingat ? Math.min((r?.lv || 0) + 1, JARAK.length) : 0; return { lv, hari: hari + (ingat ? JARAK[lv - 1] : 0) }; };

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

    const rek = (id) => state.get('kadUlang')?.[id], belum = () => CARDS.filter((c) => has(c.id) && perlu(rek(c.id), ctx.clock.day)), catat = (id, ingat) => state.set('kadUlang', { ...state.get('kadUlang'), [id]: lepas(rek(id), ctx.clock.day, ingat) });
    async function open() {
      const body = ui.el('div', 'ib-flow kad-buku'); let topik = 'semua';
      const pr = ui.panel({ title: 'Kad Ilmu', body, buttons: [], wide: true }), panelEl = body.closest('.panel'), tajuk = (t) => { panelEl.querySelector('.panel-head h2').textContent = t; body.parentElement.scrollTop = 0; };

      const grid = () => {
        tajuk('Kad Ilmu'); const pile = belum(); if (topik === 'belum' && !pile.length) topik = 'semua';
        body.innerHTML = ''; body.appendChild(ui.el('div', 'kad-top', `<span class="ib-tag">Kad dikumpul kerana belajar</span><span class="kad-count">${count()} / ${CARDS.length}</span>`));
        const chips = ui.el('div', 'ib-chips'), ada = TOPIC_ORDER.filter((t) => CARDS.some((c) => c.topic === t)); body.appendChild(chips);
        for (const [id, nama] of [['semua', 'Semua'], ...(count() ? [['belum', `Belum ingat (${pile.length})`]] : []), ...ada.map((t) => [t, TOPIC_LABEL[t] || t])]) { const b = ui.el('button', 'ib-chip' + (topik === id ? ' on' : ''), esc(nama)); b.disabled = id === 'belum' && !pile.length; b.setAttribute('aria-pressed', topik === id); b.onclick = () => { audio.sfx('klik'); topik = id; grid(); }; chips.appendChild(b); }
        const giliran = pile.filter((c) => topik === 'semua' || topik === 'belum' || c.topic === topik).slice(0, SESI); if (giliran.length) { const r = ui.el('div', 'kad-ajak', '<span>Tengok depan kad, sebut isinya dalam hati, kemudian pusingkan kad.</span>'); r.appendChild(ui.button(`Ingat kad (${giliran.length})`, () => ulang(giliran), { kind: 'gold' })); chips.before(r); }
        const blok = topik === 'belum' ? [['Belum ingat', pile]] : ada.filter((t) => topik === 'semua' || t === topik).map((t) => [TOPIC_LABEL[t] || t, CARDS.filter((c) => c.topic === t)]);
        for (const [nama, list] of blok) {
          const blk = ui.el('div', 'kad-block', `<h3>${esc(nama)}<span>${topik === 'belum' ? list.length : `${list.filter((c) => has(c.id)).length} / ${list.length}`}</span></h3>`), g = ui.el('div', 'kad-grid');
          for (const c of list) {
            const on = has(c.id), b = ui.el('button', `kad-tile ${on ? 'on' : 'off'}`, `<div class="im">${c.img ? `<img src="${c.img}" alt="" loading="lazy">` : ''}</div><div class="tt">${on ? esc(c.title) : '? ? ?'}</div>${on ? `<div class="kad-tanda">${perlu(rek(c.id), ctx.clock.day) ? 'Belum ingat' : '✓ Ingat'}</div>` : ''}`);
            b.onclick = () => { audio.sfx('klik'); if (on) ulang([c]); else terkunci(c); }; g.appendChild(b);
          }
          blk.appendChild(g); body.appendChild(blk);
        }
      };
      const terkunci = (c) => { tajuk('Kad belum dibuka'); body.innerHTML = `<div class="kad-detail"><div class="body">Kad ini belum dibuka.<br><span class="small">${esc(from(c))}</span></div></div>`; body.appendChild(ui.el('div', 'ib-row')).appendChild(ui.button('Kembali', grid, { kind: 'ghost' })); };
      /** one sitting: a card not remembered goes to the back of the pile and is met again once */
      const ulang = (kad) => {
        const q = kad.map((c) => [c, false]), lupa = new Set(); let n = 0; const banyak = kad.length > 1;
        const satu = () => {
          if (!q.length) return banyak ? tamat() : grid(); const [c, lagi] = q.shift(); n++;
          tajuk(banyak ? `Ingat kad ${n} / ${n + q.length}` : c.title); body.innerHTML = `<div class="kad-pusing"><div class="kad-dua"><button class="kad-muka depan" disabled>${c.img ? `<img src="${c.img}" alt="">` : ''}<b>${esc(c.title)}</b><span>${lagi ? 'Kad ini kembali. ' : ''}Sebut isinya dalam hati</span><i></i></button><div class="kad-muka belakang"><b>${esc(c.title)}</b><div class="body">${esc(c.body)}</div><div class="src">${c.page ? `Buku UPKK Itu Mudah · m/s ${c.page}` : 'Bukan dari buku'}</div></div></div></div>`;
          const dua = body.querySelector('.kad-dua'), depan = body.querySelector('.depan'), blk = body.querySelector('.belakang'), row = ui.el('div', 'ib-row kad-row'); body.appendChild(row); blk.inert = true;
          const pusing = ui.button('Pusingkan kad', () => { if (dua.classList.contains('buka')) return; audio.sfx('buka'); dua.classList.add('buka'); depan.inert = true; blk.inert = false; row.innerHTML = ''; row.append(ui.button('Belum ingat', () => pilih(false), { kind: 'ghost' }), ui.button('Sudah ingat', () => pilih(true), { kind: 'sah' })); }, { kind: 'gold' });
          const pilih = (ok) => { if (!ok) { lupa.add(c); catat(c.id, false); if (!lagi && banyak) q.push([c, true]); } else if (!lagi && perlu(rek(c.id), ctx.clock.day)) catat(c.id, true); satu(); };   // remembered only after peeking stays in the pile for next time
          pusing.disabled = true; row.append(ui.button('Kembali', grid, { kind: 'ghost' }), pusing); depan.onclick = () => pusing.click(); setTimeout(() => { pusing.disabled = depan.disabled = false; }, FIKIR);
        };
        const tamat = () => { tajuk('Kad Ilmu'); body.innerHTML = `<div class="kad-detail"><div class="lead">${kad.length - lupa.size} daripada ${kad.length} kad kamu sudah ingat.</div>${lupa.size ? `<div class="ib-sec">Baca sekali lagi</div>${[...lupa].map((c) => `<div class="body"><b>${esc(c.title)}</b><br>${esc(c.body)}</div>`).join('')}<div class="small">Kad ini menunggu dalam "Belum ingat".</div>` : ''}</div>`; body.appendChild(ui.el('div', 'ib-row')).appendChild(ui.button('Kembali', grid)); };
        satu();
      };
      grid(); await pr;
    }

    ctx.telefon?.register({ id: 'kadilmu', label: 'Kad Ilmu', icon: 'img/app_kadilmu.webp', open, order: 20 });
    ui.dock('bottomRight', { icon: 'img/app_kadilmu.webp', label: 'Kad Ilmu', onClick: () => { if (!ui.modalOpen) open(); } });
    ctx.kad.open = open;
  },
};
