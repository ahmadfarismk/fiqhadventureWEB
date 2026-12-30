// Kamus Ibadah: the book's "Koleksi Pengertian (Ibadah)", m/s 37-40, verbatim (port of KamusIbadah / KamusClient).
// Look a word up by its first letter and topic (chips, no typing), or play Padan Istilah: which word has this meaning?
import './kelas.css';
import './kamus.css';
import { BAB, ISTILAH } from '../data/ibadah/kamus.js';
import { runLesson, lessonById } from './kelas.js';
import { react, dragTo } from '../ui/learn.js';
import { fikir } from '../ui/gesture.js';
import { shuffle } from '../data/roleplay/util.js';

const PUSINGAN = 6, PILIHAN = 4, SENSITIF = ['Nifas & Wiladah'];   // that entry stays in the book list but is never a game card
const isi = (t) => t.toLowerCase().split(/[^a-z']+/).filter((w) => w.length > 2 && !['solat', 'sunat', 'dalam', 'waktu', 'orang'].includes(w));
/** two entries that could both answer one question (a general word and its kind, or one named inside the other) never meet on the table */
export function bertindih(a, b) {
  const A = isi(a.istilah), B = isi(b.istilah), S = (x) => /^solat/i.test(x.istilah); if (A.some((w) => B.includes(w))) return true;
  if ((!A.length && S(b)) || (!B.length && S(a))) return true;
  const ma = isi(a.maksud), mb = isi(b.maksud); return A.some((w) => mb.includes(w)) || B.some((w) => ma.includes(w)) || a.maksud === b.maksud;
}
const KAD = ISTILAH.filter((t) => !SENSITIF.includes(t.istilah));
/** the right entry and up to three others that cannot also be right, same topic first */
export const pilihan = (t) => { const out = [t]; for (const o of [...shuffle(KAD.filter((x) => x.bab === t.bab)), ...shuffle(KAD)]) if (out.length < PILIHAN && !out.includes(o) && !out.some((q) => bertindih(q, o))) out.push(o); return shuffle(out); };

export default {
  id: 'kamus', order: 57,
  init(ctx) {
    const { ui, audio } = ctx;
    const esc = ui.esc;

    async function open() {
      let bab = 'semua', huruf = '';
      for (;;) {
        const body = ui.el('div', 'ib-flow'), chips = ui.el('div', 'ib-chips'), abjad = ui.el('div', 'ib-chips km-abjad'), list = ui.el('div', 'km-senarai'); body.append(chips, abjad, list);
        const chip = (row, nama, on, fn, off) => { const c = ui.el('button', 'ib-chip' + (on ? ' on' : ''), esc(nama)); c.disabled = !!off; c.setAttribute('aria-pressed', !!on); c.onclick = () => { audio.sfx('klik'); fn(); lukis(); }; row.appendChild(c); };
        const lukis = () => {
          const ada = ISTILAH.filter((x) => bab === 'semua' || x.bab === bab), H = [...new Set(ISTILAH.map((x) => x.istilah[0].toUpperCase()))].sort(); if (huruf && !ada.some((x) => x.istilah[0].toUpperCase() === huruf)) huruf = '';
          chips.innerHTML = abjad.innerHTML = list.innerHTML = ''; for (const [id, nama] of [['semua', 'Semua'], ...BAB.map((b) => [b.id, b.nama])]) chip(chips, nama, bab === id, () => { bab = id; });
          for (const h of H) chip(abjad, h, huruf === h, () => { huruf = huruf === h ? '' : h; }, !ada.some((x) => x.istilah[0].toUpperCase() === h));
          for (const t of ada.filter((x) => !huruf || x.istilah[0].toUpperCase() === huruf)) list.appendChild(ui.el('div', 'km-kata', `<b>${esc(t.istilah)}</b><span>${esc(t.maksud)}</span><i>m/s ${t.page}</i>`));
        };
        lukis();
        const r = await ui.panel({ title: 'Kamus Ibadah', body, wide: true, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }, { label: 'Uji Kamus', value: 'uji', kind: 'gold' }, { label: 'Padan Istilah', value: 'padan', kind: 'primary' }] });
        if (r === 'uji') await runLesson(ctx, lessonById.silibus_kamus, { speaker: 'Kak Sofia' }); else if (r === 'padan') await padan(bab); else return;
      }
    }

    /** a meaning with a gap; drag (or tap) the word that belongs in it. A missed one comes back at the end */
    async function padan(bab) {
      const body = ui.el('div', 'ib-flow km-padan'), pr = ui.panel({ title: 'Padan Istilah', body, buttons: [], wide: true }), q = shuffle(KAD.filter((x) => bab === 'semua' || x.bab === bab)).slice(0, PUSINGAN).map((t) => [t, false]), n = q.length, silap = []; let habis = false, k = 0; pr.then(() => { habis = true; });
      const satu = ([t, lagi]) => new Promise((ok) => {
        body.innerHTML = `<div class="ib-tag">${lagi ? 'Kad ini kembali' : `Kad ${++k} / ${n}`}</div><div class="km-kad"><div class="km-ruang">Letak istilah di sini</div><div class="km-maksud">${esc(t.maksud)}</div></div><div class="km-dulang"></div><div class="ib-hint" aria-live="polite">Istilah mana yang membawa maksud ini?</div>`;
        const ruang = body.querySelector('.km-ruang'), dul = body.querySelector('.km-dulang'), hint = body.querySelector('.ib-hint'); let salah = 0, sudah = false;
        for (const o of pilihan(t)) {
          const b = ui.el('button', 'km-istilah', esc(o.istilah)), cuba = async () => {
            if (sudah || b.disabled) return; if (o === t) { sudah = true; ruang.textContent = t.istilah; ruang.classList.add('sah'); b.style.visibility = 'hidden'; dul.inert = true; audio.sfx('betul'); hint.textContent = react(ctx, true); hint.classList.add('sah'); setTimeout(() => ok(salah), 1500); return; }
            b.disabled = true; audio.sfx('salah'); hint.textContent = ++salah > 1 ? `Petunjuk: muka surat ${t.page} dalam buku.` : react(ctx, false); await fikir(dul);
          };
          dragTo(b, () => [ruang], cuba, cuba); b.onkeydown = (e) => { if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); cuba(); } }; dul.appendChild(b);
        }
      });
      while (q.length) { const it = q.shift(), s = await Promise.race([satu(it), pr.then(() => null)]); if (habis) return; if (s && !it[1]) { silap.push(it[0]); q.push([it[0], true]); } }
      body.innerHTML = `<div class="ib-sum"><div class="lead">${n - silap.length} daripada ${n} betul pada cubaan pertama</div></div>${silap.length ? `<div class="ib-sec">Baca sekali lagi</div>${silap.map((t) => `<div class="km-kata"><b>${esc(t.istilah)}</b><span>${esc(t.maksud)}</span><i>m/s ${t.page}</i></div>`).join('')}` : ''}`;
      body.appendChild(ui.el('div', 'ib-row')).appendChild(ui.button('Kembali', () => body.parentElement.closePanel(true))); await pr;
    }

    ctx.kamus = { open };
    ctx.telefon?.register({ id: 'kamus', label: 'Kamus', icon: 'img/app_kamus.webp', open, order: 22 });
  },
};
