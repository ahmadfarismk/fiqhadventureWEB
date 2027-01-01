// Kelas: Sekolah KAFA lessons. A lesson is a chain of small games in the room (belajar/*): guess, do, then remember, planned from the book's
// data by belajar/rancang.js. A wrong try only gives a hint (grey-blue, nothing lost; red line 6). Cards and points are earned at fixed
// places (red line 2). All religious wording is the book's own.
import './kelas.css';
import './papan.css';
import { LESSONS } from '../data/ibadah/kelas.js';
import { COVER } from '../data/ibadah/gambar.js';
import { CARDS } from '../data/ibadah/kad.js';
import { D } from '../data/ibadah/dialog.js';
import { plan, partSecs, oldPart, points, full, revive, byId, shuffle, nama } from '../belajar/rancang.js';
import { record, due, TUMBUH } from '../belajar/ingatan.js';
import { gelanggang, cariTempat, tickKelas, ABORT } from '../belajar/gelanggang.js';
import { susun, bina, gulungan, tenang, senarai } from '../belajar/susun.js';
import { batu, bakul, lari, adik, balang, cabaran, gate } from '../belajar/lompat.js';
import { taman, tamanNampak, tumbuh, ikon } from '../belajar/taman.js';

export const MATA_PELAJARAN = 5; // my own fixed number (Roblox gave cards, no points for a lesson); once per lesson
export const lessonById = byId;
const cardById = Object.fromEntries(CARDS.map((c) => [c.id, c])), MAIN = { susun, bina, gulungan, tenang, batu, bakul, lari, adik, balang, cabaran, gate };
const VENUE = { kelas: 'Di kelas', ceramah: 'Ceramah', jeti: 'Cerita musafir', pustaka: 'Perpustakaan' };

/** the cards a lesson can award (notes: when they open, tasks: when they are done) */
export const lessonCards = (l) => [...new Set(l.segments.flatMap((s) => s.awards || []))];
const bintang = (n) => '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n), stars = (ok, n) => (!n || ok / n >= 0.9 ? 3 : ok / n >= 0.6 ? 2 : 1);

/** where to go on: [part, item]. Saves from the old board had another number of parts. */
function mula(state, l) { const r = state.get('kelas')?.[l.id], { parts } = plan(l); if (!r?.bahagian && !r?.item) return [0, 0]; if (r.v !== 2) return [oldPart(l, r.bahagian || 0), 0]; const p = Math.min(r.bahagian || 0, parts.length - 1), n = parts[p][1] - parts[p][0]; return [p, r.item < n ? r.item || 0 : 0]; }
const lessonStars = (state, l) => { const b = state.get('kelas')?.[l.id]?.b; return b?.length ? Math.min(3, Math.max(1, Math.round(b.reduce((t, x) => t + (x || 0), 0) / plan(l).parts.length))) : 0; };
const teacherOf = (ctx, who) => ctx.world.getNpc?.({ 'Ustazah Aminah': 'aminah', 'Ustaz Hakim': 'hakim', 'Kak Sofia': 'sofia' }[who] ?? '');
const isiPoin = (l, id) => { const p = points(l).find((q) => q.id === id); if (p) return nama(l, p) + ': ' + full(p); const q = revive(l, id); return q ? `${q.text} ${q.options.find((o) => o.correct).label}` : null; };

/** Run one lesson. Leaving early keeps everything up to the last finished game. Returns true when the lesson is finished. */
export async function runLesson(ctx, lesson, { speaker } = {}) {
  const { ui, state, bus, clock, audio, player } = ctx, { esc, el } = ui, { items, parts } = plan(lesson), [p0, i0] = mula(state, lesson), rec = () => state.get('kelas')?.[lesson.id];
  const who = speaker || (lesson.speaker === 'Pustakawan' ? 'Kak Sofia' : lesson.speaker) || (state.get('watak')?.jantina === 'perempuan' ? 'Ustazah Aminah' : 'Ustaz Hakim'), teacher = teacherOf(ctx, who), earned = p0 || i0 ? [...(rec().earned || [])] : [], tally = new Map(), silap = new Set();
  if (!p0 && !i0) { if (teacher) teacher.pose = 'talk'; await ui.dialog([{ who, text: lesson.ustazLine, voice: 'kelas_' + lesson.id }]); if (teacher) teacher.pose = null; }
  const A = gelanggang(ctx, { who, teacher, tempat: cariTempat(ctx) });
  ctx.kelas.arena = A;
  A.sambung = () => { const [p, i] = mula(state, lesson); return rec()?.done && !p && !i ? 'Nanti ulang kaji ini mula dari awal.' : p || i ? `Pelajaran disimpan. Nanti boleh sambung: ${parts.length > 1 ? `bahagian ${p + 1}, ` : ''}permainan ${i + 1}.` : 'Belum ada yang disimpan. Nanti pelajaran ini mula dari awal.'; };
  const barisKad = (ids) => (ids.length ? `<p>Kad Ilmu baharu</p><div class="ib-cardsrow">${ids.map((id) => { const c = cardById[id]; return `<div class="ib-mini">${c?.img ? `<img src="${c.img}" alt="">` : ''}<div>${esc(c?.title ?? id)}</div></div>`; }).join('')}</div>` : '');
  const L = { lesson, page: lesson.pages || lesson.page, silap, rekod(id, ok, mode) { const met = state.get('ingat')?.[lesson.id]?.[id]; if (mode === 'ingat') { record(state, clock.day, lesson.id, id, ok); if (!/^(sort|order)/.test(id)) { tally.set(id, ok); if (ok) silap.delete(id); else silap.add(id); } } else if (!met) record(state, clock.day, lesson.id, id, false); } };
  const award = (id, quiet) => { if (!ctx.kad?.unlock(id, { silent: true })) return; earned.push(id); if (quiet) return; audio.sfx('kad'); const c = cardById[id], f = el('div', 'kb-fly', c?.img ? `<img src="${c.img}" alt="">` : esc(c?.title ?? 'Kad')); A.ov.appendChild(f); setTimeout(() => f.remove(), 1700); };
  const simpan = (p, i) => state.update('kelas', (k) => { Object.assign((k[lesson.id] ??= {}), { bahagian: p, item: i, v: 2, earned: [...earned] }); });
  const ingat = () => { const n = tally.size, ok = [...tally.values()].filter(Boolean).length, miss = [...tally].filter(([, v]) => !v).map(([id]) => isiPoin(lesson, id)).filter(Boolean); return { n, ok, html: `<div class="ib-stars" aria-label="${stars(ok, n)} daripada 3 bintang">${bintang(stars(ok, n))}</div>${n ? `<h2>Kamu ingat ${ok} daripada ${n}</h2>` : ''}${miss.length ? `<p class="bl-ask">Baca sekali lagi, nanti kita ulang:</p>${senarai(miss)}` : n ? '<p>Semua kamu ingat. Hebat!</p>' : ''}` }; };
  const markah = (p) => { const { ok, n } = ingat(); state.update('kelas', (k) => { const r = (k[lesson.id] ??= {}); (r.b ??= [])[p] = Math.max(r.b[p] || 0, stars(ok, n)); }); };
  async function rest(p) {
    A.clear(); A.tag('Rehat'); A.prog('', 1); audio.sfx('kad'); A.say(`<div class="ib-sum"><p>Bahagian ${p + 1} daripada ${parts.length} selesai</p>${ingat().html}${barisKad(earned.filter((id) => items.slice(...parts[p]).some((it) => it.awards?.includes(id))))}${rec()?.done ? '' : `<div class="bl-hasil"><span class="ib-badge">+${MATA_PELAJARAN} mata bila semua bahagian selesai</span></div>`}</div>`);
    const out = ui.button('Simpan &amp; keluar', A.quit, { kind: 'ghost' }); const go = A.button('Teruskan'); A.body.querySelector('.ib-row').prepend(out); await go; tally.clear(); silap.clear();
  }
  async function finish() {
    const first = !rec()?.done; state.update('kelas', (k) => { const r = (k[lesson.id] ??= {}); r.done = true; r.kali = (r.kali || 0) + 1; r.hari = clock.day; for (const q of ['bahagian', 'item', 'earned', 'v']) delete r[q]; });
    if (first) state.addMata(MATA_PELAJARAN, 'kelas'); bus.emit('kelas:selesai', { lessonId: lesson.id, first }); taman(ctx); audio.sfx('kad'); A.clear(); A.tag('Pelajaran selesai!'); A.prog('', 1); const g = tumbuh(state, lesson);
    A.say(`<div class="ib-sum"><p>${esc(lesson.title)}</p>${ingat().html}<div class="bl-hasil"><span class="ib-badge">${first ? `+${MATA_PELAJARAN} mata` : 'Ulang kaji, bagus!'}</span>${g >= 0 ? `<span>${ikon(g)} ${TUMBUH[g]} di taman kelas</span>` : ''}</div>${barisKad(earned)}</div>`);
    if (!A.rata) ctx.world.fx.confetti(player.position); A.sorak(); A.emote('sorak', 2); await A.button('Tamat', 'sah').catch(() => {});
  }
  try {
    await A.masuk(); for (const it of items.slice(0, parts[p0][0] + i0)) (it.awards || []).forEach((id) => award(id, true)); // cards of games that an old save counts as done
    for (let p = p0; p < parts.length; p++) {
      const [lo, hi] = parts[p];
      for (let i = lo + (p === p0 ? i0 : 0); i < hi; i++) {
        const it = items[i], read = lesson.segments[it.si].kind === 'read' && it.m !== 'cabaran'; A.prog(`${parts.length > 1 ? `Bahagian ${p + 1}/${parts.length} · ` : ''}${i - lo + 1}/${hi - lo}`, (i - lo) / (hi - lo)); if (read) (it.awards || []).forEach((id) => award(id));
        await MAIN[it.m](A, L, it, items[i - 1]?.m); if (!read) (it.awards || []).forEach((id) => award(id)); A.clear(); if (i + 1 < hi) simpan(p, i + 1 - lo); await A.walk(...A.HOME); A.face(0, -2);
      }
      markah(p); if (p < parts.length - 1) { simpan(p + 1, 0); await rest(p); }
    }
    await finish(); return true;
  } catch (e) { if (e !== ABORT) throw e; return false; } finally { A.keluar(); taman(ctx); }
}

/** Ulang Kaji: about two minutes with the points that are due today, from every finished lesson. No reward, only the garden. */
async function ulangKaji(ctx) {
  const { ui, state, clock } = ctx, qs = []; for (const d of due(state, clock.day)) { const q = byId[d.lesson] && revive(byId[d.lesson], d.id); if (q) qs.push(q); if (qs.length === 8) break; }
  if (!qs.length) { ui.toast('Belum ada yang perlu diulang hari ini. Datang lagi esok!', 'info', 3200); return; }
  const who = state.get('watak')?.jantina === 'perempuan' ? 'Ustazah Aminah' : 'Ustaz Hakim', A = gelanggang(ctx, { who, teacher: teacherOf(ctx, who), tempat: cariTempat(ctx) }); ctx.kelas.arena = A; let ok = 0, n = 0; const miss = [];
  try {
    A.sambung = () => 'Jawapan kamu sudah disimpan. Ulang Kaji ini tidak disambung.'; await A.masuk(); const games = shuffle([lari, balang, adik]), size = Math.ceil(qs.length / 3); for (let k = 0; k * size < qs.length; k++) { const part = qs.slice(k * size, (k + 1) * size), of = Object.fromEntries(part.map((q) => [q.id, q])); A.prog(`Ulang Kaji ${k + 1}/${Math.ceil(qs.length / size)}`, k * size / qs.length);
      await games[k](A, { lesson: byId[part[0].lesson], page: null, silap: new Set(), rekod(id, good) { const q = of[id]; record(state, clock.day, q.lesson, id, good); n++; if (good) ok++; else miss.push(isiPoin(byId[q.lesson], id)); } }, { mode: 'ingat', qs: part.map((q) => ({ ...q, text: q.quiz ? `${byId[q.lesson].title}: ${q.text}` : q.text })) }); A.clear(); await A.walk(...A.HOME); }
    A.tag('Ulang Kaji selesai'); A.prog('', 1); A.say(`<div class="ib-sum"><h2>Kamu ingat ${ok} daripada ${n}</h2>${miss.length ? `<p class="bl-ask">Baca sekali lagi:</p>${senarai(miss.filter(Boolean))}` : '<p>Pokok kamu di taman kelas makin subur!</p>'}</div>`); ctx.audio.sfx('kad'); A.sorak(); await A.button('Tamat', 'sah');
  } catch (e) { if (e !== ABORT) throw e; } finally { A.keluar(); taman(ctx); }
}

/** the picker: one clear next step on top, then every lesson with its stars and its plant */
async function pickLesson(ctx) {
  const { ui, state, clock } = ctx, { esc } = ui, body = ui.el('div', 'ib-flow'), done = (l) => !!state.get('kelas')?.[l.id]?.done, half = (l) => mula(state, l).some(Boolean), n = due(state, clock.day).length;
  const next = LESSONS.find(half) ?? LESSONS.find((l) => !done(l)), pick = (v) => { ctx.audio.sfx('klik'); body.parentElement.closePanel(v); }, big = ui.el('div', 'bl-utama');
  if (next) { const b = ui.el('button', 'bl-besar', `${COVER[next.id] ? `<img src="${COVER[next.id]}" alt="">` : ''}<span><small>${half(next) ? 'Sambung pelajaran' : 'Pelajaran seterusnya'}</small><b>${esc(next.title)}</b><small>≈${Math.round(partSecs(next, mula(state, next)[0]) / 60)} minit</small></span>`); b.onclick = () => pick(next.id); big.appendChild(b); }
  const u = ui.el('button', 'bl-besar ulang', `${ikon(n ? 1 : 3)}<span><small>Ulang Kaji · 2 minit</small><b>${n ? `${n} perkara perlu diulang` : 'Semua masih segar'}</b><small>Ingat semula, pokok kamu tumbuh</small></span>`); u.disabled = !n; u.onclick = () => pick('ulang'); big.appendChild(u); body.appendChild(big);
  for (const v of Object.keys(VENUE)) {
    const list = LESSONS.filter((l) => l.venue === v); if (!list.length) continue; const grid = ui.el('div', 'ib-grid'); body.append(ui.el('div', 'ib-sec', VENUE[v]), grid);
    for (const l of list) {
      const cards = lessonCards(l), have = cards.filter((c) => ctx.kad?.has(c)).length, { parts } = plan(l), [at, i] = mula(state, l), s = lessonStars(state, l), g = tumbuh(state, l);
      const b = ui.el('button', 'ib-card' + (done(l) ? ' done' : ''), `<div class="pic">${COVER[l.id] ? `<img src="${COVER[l.id]}" alt="" loading="lazy">` : ''}</div><div class="t">${esc(l.title)}</div><div class="s">m/s ${esc(l.pages || l.page)} · ${have}/${cards.length} kad${done(l) ? ' · <span class="ok">selesai</span>' : ''}<br>${parts.length > 1 ? `${parts.length} bahagian · ` : ''}≈${Math.round(partSecs(l, 0) / 60)} min${parts.length > 1 ? ' setiap satu' : ''}<span class="bl-kad"><span class="bl-bintang" aria-label="${s} daripada 3 bintang">${bintang(s)}</span>${ikon(g)}<span>${g < 0 ? 'Belum ditanam' : TUMBUH[g]}</span></span>${at || i ? `<b>Sambung bahagian ${at + 1}</b>` : ''}</div>`);
      b.onclick = () => pick(l.id); grid.appendChild(b);
    }
  }
  return ui.panel({ title: 'Papan Pelajaran', body, wide: true, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }] });
}

let running = false;
/** one lesson activity at a time; the clock stands still and the child is safe from everything else */
async function dalam(ctx, fn) { if (running) return; running = true; ctx.clock.pause('kelas'); ctx.player.freeze(); try { return await fn(); } finally { ctx.clock.resume('kelas'); ctx.player.unfreeze(); running = false; } }
/** the teacher greets, the child picks lessons until it is enough */
export const openBoard = (ctx) => dalam(ctx, async () => {
  const { ui } = ctx; ctx.kenderaan?.dismount?.(); await ui.dialog([{ ...D.hakim_hello, voice: 'hakim_hello' }]);
  for (let id; (id = await pickLesson(ctx));) await (id === 'ulang' ? ulangKaji(ctx) : runLesson(ctx, byId[id]));
  await ui.dialog([{ ...D.hakim_bye, voice: 'hakim_bye' }]);
});

export default {
  id: 'kelas', order: 55,
  init(ctx) {
    const { interact, anchors, bus, world } = ctx, [bx, bz] = anchors.POINTS.kelasPapan; let there = false;
    const spawn = () => { if (there || !world.npc) return; there = true; world.npc({ id: 'hakim', at: [bx - 4, bz], face: 0, name: 'Ustaz Hakim', role: 'ustaz', look: { baju: 0xf4efe4, seluar: 0x24324a, kopiah: 0x16202f } }); world.npc({ id: 'aminah', at: [bx + 4, bz], face: 0, name: 'Ustazah Aminah', role: 'ustazah', look: { baju: 0x186a72, seluar: 0x186a72, tudung: 0xf4efe4 } }); };
    spawn(); bus.on('game:start', () => { spawn(); taman(ctx); }); taman(ctx);
    interact.add({ id: 'kelas_papan', at: [bx, bz], radius: 3.2, label: 'Masuk kelas', onUse: () => openBoard(ctx) });
    interact.add({ id: 'kelas_ulang', at: [66.2, 13.2], radius: 1.8, label: 'Ulang Kaji (2 minit)', enabled: () => due(ctx.state, ctx.clock.day).length > 0, onUse: () => dalam(ctx, () => ulangKaji(ctx)) });
    ctx.kelas = { openBoard: () => openBoard(ctx), get running() { return running; }, runLesson: (id, o) => dalam(ctx, () => runLesson(ctx, byId[id], o)), lessons: LESSONS };
  },
  update(dt, ctx) { tickKelas(dt); tamanNampak(ctx.player.position); },
};
