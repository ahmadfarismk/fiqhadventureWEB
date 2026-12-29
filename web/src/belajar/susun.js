// Games of building something: Susun Ayat (words into a sentence), Bina (a list into a small house), Gulungan (a scroll and its strips),
// and the calm reading note. Each gets (A arena, L { lesson, rekod(id, ok), page }, it plan item).
import { gaps, wrongWords, decoys, strips, shuffle, nama, full } from './rancang.js';
import { blok, bata, jalur, meja, rumah, kain, rel, relX, gulungan as skrol, tanda, WARNA } from './bentuk.js';
import { ABJAD } from './gelanggang.js';
import { ui } from '../ui/kit.js';
const { esc } = ui;
export const senarai = (list) => `<ul class="bl-list">${list.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;

/** pieces waiting on stools; returns the targets (tap or walk to take one) */
export function letakkan(A, list, make, { row } = {}) {
  const at = A.tempatDuduk(list.length); A.kerusi(at);
  return list.map((o, i) => { const s = at[i], col = WARNA[i % WARNA.length], m = A.put(bertanda(make(col), ABJAD[i], col), s.x, s.z, A.TINGGI, 0.08 * i); return { ...o, ...s, row: row ?? s.row, col, ch: ABJAD[i], m, home: s }; });
}
const bertanda = (m, ch, col) => { const s = tanda(ch, col); s.position.y = 0.62; m.add(s); return m; };
/** the wrong piece goes back to its stool */
export const kembali = async (A, t) => { A.drop(); await A.terbang(t.m, t.home.x, A.TINGGI, t.home.z, 0.45, 0.7); t.m.rotation.y = 0; };

/** Susun Ayat: the sentence stands on the board with its key words missing */
export async function susun(A, L, it) {
  const p = it.pts[0], g = gaps(p.text, it.mode), w = p.text.split(' '), isi = [], salah = g.map(() => 0); let k = 0;
  const papar = () => A.say(`<p class="bl-ask">${it.mode === 'ingat' ? 'Dari ingatan: lengkapkan ayat ini.' : 'Teka dulu, salah pun tidak apa. Perkataan mana sesuai?'}</p><h2 class="bl-ayat">${w.map((x, i) => { const n = g.findIndex((q) => q.i === i); if (n < 0) return esc(x); const q = g[n]; return esc(q.pre) + (isi[n] ? `<b class="bl-isi">${esc(q.word)}</b>` : `<i class="bl-lubang${n === k ? ' kini' : ''}">${salah[n] ? esc(q.word[0]) + '…' : n + 1}</i>`) + esc(q.post); }).join(' ')}</h2>`);
  A.tag(nama(L.lesson, p)); papar(); const n = g.length, bench = A.put(rel(n), 0, -2.5); void bench; for (let i = 0; i < n; i++) A.solid(relX(i, n), -2.5, 0.3);
  const list = shuffle([...g.map((q) => ({ label: q.word })), ...wrongWords(L.lesson, p.text, n > 3 ? 1 : 2).map((label) => ({ label }))]), ts = letakkan(A, list, blok); A.guru('point', 2);
  for (; k < n; k++) {
    papar(); let ok = false;
    while (!ok) {
      const sama = (q) => !q.off && q.label.toLowerCase() === g[k].word.toLowerCase(), t = await A.pick(ts, sama); ok = t.label.toLowerCase() === g[k].word.toLowerCase(); await A.ambil(t.m); await A.walk(relX(k, n), -1.9); A.face(relX(k, n), -2.5);
      if (ok) { await A.letak(t.m, relX(k, n), 0.58, -2.5); isi[k] = 1; A.puff(relX(k, n), -2.5, 0.6, 4); A.betul(t, 'Sesuai!'); A.gone(t); } else { salah[k]++; papar(); await A.salah(t, `Belum sesuai di sini. Perkataan ini bermula dengan “${g[k].word[0]}”.`); await kembali(A, t); }
    }
  }
  L.rekod(p.id, !salah.some(Boolean), it.mode); A.chips(null); A.say(`<p class="bl-ask">${esc(p.heading)}</p><h2 class="bl-ayat siap">${esc(full(p))}</h2>`); A.betul(null, 'Ayat ini lengkap!'); A.emote('sorak', 1.2); A.sorak(); await A.baca(p.text);
}

/** Bina: every point of a list is a part of one small house */
export async function bina(A, L, it) {
  const pts = it.pts, k = pts.length, ingat = it.mode === 'ingat', nm = nama(L.lesson, pts[0]), no = it.no?.[1] > 1 ? `, bahagian ${it.no[0]}` : '', parts = A.rata ? [] : rumah(k, WARNA[[...it.key].reduce((t, c) => t + c.charCodeAt(0), 0) % WARNA.length]); let siap = 0, silap = false;
  A.tag(nm + no); A.put(meja(), 0, -2.2); A.solid(0, -2.2, 0.84);
  if (ingat && !A.rata) { A.say(`<h2>Rumah “${esc(nm)}” ditutup…</h2>`); for (const m of parts) A.put(m, 0, -2.2); await A.wait(0.7); const c = A.put(kain(), 0, -2.2, 1.4); await A.anim(0.45, (q) => { c.position.y = 1.4 * (1 - q * q); }); A.puff(0, -2.2, 0.6, 10); for (const m of parts) m.visible = false; await A.wait(0.4); await A.anim(0.4, (q) => { c.position.y = 1.7 * q; }); A.lose(c); }
  const papar = (t = '') => A.say(`<p class="bl-ask">${ingat ? 'Bina semula dari ingatan' : 'Bina rumah ini. Teka dulu, salah pun tidak apa'}: yang mana dalam senarai</p><h2>${esc(nm)}?</h2>${t ? `<p class="bl-baru">${esc(t)}</p>` : ''}`);
  const wrong = decoys(L.lesson, it.key, k > 3 ? 2 : k > 2 ? 2 : 1), queue = shuffle([...pts.map((p) => ({ label: p.text, p })), ...wrong.map((d) => ({ label: d.text, from: d.from }))]), show = A.sempit() ? 4 : 5, first = queue.splice(0, show);
  if (!first.some((o) => o.p)) { const i = queue.findIndex((o) => o.p); [first[0], queue[i]] = [queue[i], first[0]]; }
  papar(); let ts = letakkan(A, first, bata); A.guru('talk', 2.5);
  while (siap < k) {
    const t = await A.pick(ts, (q) => !!q.p); await A.ambil(t.m); const a = Math.atan2(t.x, 1.4); await A.walk(Math.sin(a) * 1.28, -2.2 + Math.cos(a) * 1.28); A.face(0, -2.2);
    if (!t.p) { silap = true; papar(); await A.salah(t, `“${t.label}” ada dalam senarai ${t.from}.`); await kembali(A, t); A.gone(t); A.lose(t.m); }
    else {
      await A.letak(t.m, 0, 0.55, -2.2); A.lose(t.m, true); const part = parts[siap]; if (part) { if (ingat) { part.visible = true; part.scale.setScalar(1); } else A.put(part, 0, -2.2); A.anim(0.3, (q) => part.position.setY((1 - q) * 0.25)).catch(() => {}); } A.puff(0, -2.2, 0.6, 6); siap++;
      L.rekod(t.p.id, !silap, it.mode); silap = false; A.betul(t, `${siap} daripada ${k} siap`); A.gone(t); papar(full(t.p)); A.hint(`Betul! ${siap} daripada ${k} siap`, 'sah'); if (!ingat && siap < k) await A.baca(t.p.text, 2.2);
    }
    if (siap < k) { // the next piece comes to the empty stool; at least one right piece is always out
      const left = ts.filter((q) => !q.off); let i = left.some((q) => q.p) ? 0 : queue.findIndex((q) => q.p); if (queue.length && i >= 0) { const o = queue.splice(i, 1)[0], m = A.put(bertanda(bata(t.col), t.ch, t.col), t.home.x, t.home.z, A.TINGGI); ts = ts.map((q) => (q === t ? { ...o, ...t.home, row: t.row, col: t.col, ch: t.ch, m, home: t.home } : q)); } else ts = [...ts];
    }
  }
  A.chips(null); A.sorak(); A.emote('sorak', 1.2); A.puff(0, -2.2, 1.4, 8); A.say(`<p class="bl-ask">Rumah “${esc(nm)}” siap!</p>${senarai(pts.map(full))}`); await A.baca(pts.map((p) => p.text).join(' '), ingat ? 4 : 7);
}

/** Gulungan: open the scroll and read it whole, then rebuild it from its strips with the scroll closed */
export async function gulungan(A, L, it) {
  const S = skrol(); A.put(S.group, 0, -2.6); A.solid(0, -2.6, 0.95);
  for (const p of it.pts) {
    const h = nama(L.lesson, p); A.tag(h); A.say(`<h2>${esc(p.heading)}</h2>`); A.guru('point', 2.5); await A.pick([{ label: 'Buka gulungan', x: 0, z: -2.6, r: 1.25, row: 1 }]); A.chips(null); A.audio(); const buka = (a, b, s) => A.anim(s, (q) => S.open(a + (b - a) * q)); await buka(0, 1, 0.7);
    const baca = () => { A.say(`<p class="bl-ask">Baca dulu, kemudian susun dari ingatan.</p><h2 class="bl-ayat">${esc(p.text)}</h2>${p.rujukan ? `<small>${esc(p.rujukan)}</small>` : ''}`); if (p.arab) A.body.insertBefore(ui.arab(p.arab), A.body.firstChild); }; baca(); await A.button('Sudah baca', 'gold', { after: Math.min(6, 1.5 + p.text.length * 0.015) });
    await buka(1, 0, 0.5); const ps = strips(p.text), n = ps.length, order = shuffle(ps.map((label, i) => ({ label, i }))); let k = 0, silap = false;
    const papar = () => A.say(`<p class="bl-ask">${k ? 'Apa sambungannya?' : 'Apa permulaannya?'} (${k + 1}/${n})</p><h2 class="bl-ayat">${esc(ps.slice(0, k).join(' '))} <i class="bl-lubang kini">…</i></h2>`); papar(); let ts = letakkan(A, order, jalur);
    while (k < n) {
      const t = await A.pick(ts, (q) => q.label === ps[k]); await A.ambil(t.m); await A.walk(Math.max(-0.8, Math.min(0.8, t.x * 0.3)), -1.5); A.face(0, -2.6);
      if (t.label === ps[k]) { await A.letak(t.m, 0, 1.35 - k * 0.2, -2.45); A.lose(t.m); k++; S.open(k / n); A.betul(t, 'Bagus!'); A.gone(t); if (k < n) { papar(); A.hint('Betul, teruskan', 'sah'); } } else { silap = true; await A.salah(t, `Belum lagi. Yang ini bermula dengan “${ps[k].split(' ')[0]}”.`); await kembali(A, t); }
    }
    A.chips(null); L.rekod(p.id, !silap, 'ingat'); A.sorak(); A.emote('sorak', 1); A.say(`<h2 class="bl-ayat siap">${esc(p.text)}</h2>${p.rujukan ? `<small>${esc(p.rujukan)}</small>` : ''}`); A.hint('Gulungan lengkap!', 'sah'); await A.baca(p.text, 4); A.kemas(S.group);
  }
}

/** sensitive or not yet opened points: read once, plainly, no picture, no game */
export async function tenang(A, L, it) { A.tag(nama(L.lesson, it.pts[0])); A.guru('talk', 4); A.say(`<p class="bl-ask">Baca dengan tenang.</p>${senarai(it.pts.map((p) => full(p) + (p.gated ? ' · belum dibuka' : '')))}`); await A.button('Sudah baca', 'gold', { after: 1 + it.pts.length * 0.8 }); }
