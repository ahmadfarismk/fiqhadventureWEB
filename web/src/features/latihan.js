// Latihan: two short drills on a lesson just taken: put the six rukun wuduk in order, or sort the aurat notes. Every word is the lesson's own.
// Wrong place: the card goes back, grey-blue, no sound (red line 6). +2 mata once a day per drill, never Syiling.
import './papan.css';
import { lessonById } from './kelas.js';
import { dragTo } from '../ui/learn.js';
import { shuffle } from '../data/roleplay/util.js';

const MATA = 2, OFFER = { silibus_hadas: 'wuduk', d1_ceramah_aurat: 'aurat' };
function spec(kind) {
  if (kind === 'wuduk') { const s = lessonById.silibus_hadas.rukunWuduk; return { title: 'Susun Rukun Wuduk', slots: true, prompt: 'Seret setiap kad ke langkah yang betul, atau tekan kad kemudian tekan langkahnya.', targets: s.map((_, i) => ({ id: i, label: `Langkah ${i + 1}` })), cards: s.map((label, to) => ({ label, to })) }; }
  const a = lessonById.d1_ceramah_aurat;
  return { title: 'Aurat: lelaki atau perempuan', prompt: 'Kad ini dari nota Ustaz. Seret setiap kad ke aurat lelaki atau aurat perempuan, atau tekan kad kemudian tekan tempatnya.', targets: [{ id: 'l', label: 'Aurat lelaki' }, { id: 'p', label: 'Aurat perempuan' }], cards: [{ label: a.batasLelaki, to: 'l' }, { label: a.batasPerempuan, to: 'p' }, { label: a.dalilLelaki.terjemahan, to: 'l' }, { label: a.dalilPerempuan.terjemahan, to: 'p' }] };
}
export default {
  id: 'latihan', order: 57,
  init(ctx) {
    const { ui, state, audio, bus, clock } = ctx, { el, esc } = ui; let offering = false;
    async function run(kind) {
      const s = spec(kind), body = el('div', 'ib-flow'); audio.hold('latihan', 'kelas'); clock.pause('latihan'); const pr = ui.panel({ title: s.title, body, buttons: [], wide: true });
      const finish = () => {
        const key = 'latihan_' + kind, today = new Date().toDateString(), first = state.get('firstDone')[key] !== today; if (first) { state.update('firstDone', (d) => { d[key] = today; }); state.addMata(MATA, 'latihan'); } audio.sfx('kad');
        body.innerHTML = `<div class="ib-sum"><h2>Selesai!</h2><div class="ib-badge">${first ? `+${MATA} mata` : 'Ulang kaji, bagus!'}</div>${first ? '' : '<p>Mata latihan ini sudah dapat hari ini.</p>'}</div>`; const row = el('div', 'ib-row'); row.append(ui.button('Main lagi', play, { kind: 'ghost' }), ui.button('Tutup', () => body.parentElement.closePanel(true))); body.appendChild(row);
      };
      function play() {
        body.innerHTML = `<p class="lead">${esc(s.prompt)}</p>`; const goal = el('div', s.slots ? 'lt-slots' : 'lt-bins'), hint = el('div', 'ib-hint'), pool = el('div', 'lt-pool'); hint.setAttribute('aria-live', 'polite'); body.append(goal, hint, pool); let sel = null, left = s.cards.length; const pick = (c) => { sel?.classList.remove('sel'); sel = c; c?.classList.add('sel'); };
        const put = (card, t) => {
          if (!card || t.disabled) return; const ok = card.c.to === t.id2; hint.className = 'ib-hint' + (ok ? ' sah' : ''); hint.textContent = ok ? 'Betul!' : 'Belum lagi, cuba tempat lain'; pick(null); t.classList.remove('batal'); void t.offsetWidth; if (!ok) { t.classList.add('batal'); setTimeout(() => t.classList.remove('batal'), 900); return; }
          audio.sfx('betul'); card.remove(); t.classList.add(s.slots ? 'sah' : 'got'); t.n = (t.n || 0) + 1; t.firstChild.textContent = s.slots ? `${t.id2 + 1}. ${card.c.label}` : `${t.label} (${t.n})`; if (s.slots) t.disabled = true; if (!--left) setTimeout(finish, 700);
        };
        for (const q of s.targets) { const t = el('button', 'ib-opt drop', `<span>${esc(q.label)}</span>`); t.id2 = q.id; t.label = q.label; t.onclick = () => put(sel, t); goal.appendChild(t); }
        for (const c of shuffle(s.cards)) { const d = el('div', 'drag', esc(c.label)); d.c = c; d.tabIndex = 0; d.onkeydown = (e) => { if (['Enter', 'Space'].includes(e.code)) { e.preventDefault(); pick(d); } }; dragTo(d, () => [...goal.children], (t) => put(d, t), () => pick(d)); pool.appendChild(d); }
      }
      play(); await pr; audio.release('latihan'); clock.resume('latihan');
    }
    async function open() { const i = await ui.choice('Latihan', 'Pilih satu latihan.', ['Susun Rukun Wuduk', 'Aurat: lelaki atau perempuan'], { closable: true }); if (i != null) await run(['wuduk', 'aurat'][i]); }
    bus.on('kelas:selesai', async ({ lessonId }) => {
      const kind = OFFER[lessonId]; if (!kind || offering || ctx.cerita?.running) return; offering = true;   // offered once the child has left the classroom
      for (let i = 0; i < 600 && (ctx.kelas.running || ui.modalOpen || ctx.player.frozen); i++) await new Promise((r) => setTimeout(r, 500));
      if (!ctx.kelas.running && !ui.modalOpen && await ui.choice('Cuba latihan?', spec(kind).title, ['Ya, jom!', 'Tidak, terima kasih'], { closable: true }) === 0) await run(kind); offering = false;
    });
    ctx.latihan = { open, run }; ctx.telefon?.register({ id: 'latihan', label: 'Latihan', emoji: '🧩', warna: '#bfe8d2', open });
  },
};
