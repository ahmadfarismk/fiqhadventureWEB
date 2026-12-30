// Turns any lesson into a sequence of classroom games (LEARNING.md). Pure data in, plain items out: no DOM, no three.js, so node can test it.
// Truth rules: every sentence is the book's own text; a wrong option is always a TRUE item of another list, asked about as membership or
// memory ("yang mana dalam senarai ..."), never as "is this ruling right?". Sensitive or gated items are only ever read calmly.
import { LESSONS, HEADING } from '../data/ibadah/kelas.js';

export const byId = Object.fromEntries(LESSONS.map((l) => [l.id, l]));
export const shuffle = (a, r = Math.random) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uniq = (a) => [...new Set(a)];

// ---------------------------------------------------------------- the points of a lesson
const cache = {};
/** every point of the lesson's notes: { id, key, heading, text, i, n, extra, arab, dalil, gated, sensitive, si } */
export function points(l) {
  if (cache[l.id]) return cache[l.id]; const out = [];
  l.segments.forEach((seg, si) => {
    for (const key of seg.shows || []) {
      const v = l[key], heading = HEADING[key] || key, add = (o, i = 0, n = 1) => { if (o.text && !out.some((p) => p.id === `${key}.${i}`)) out.push({ id: `${key}.${i}`, key, heading, i, n, si, ...o }); };
      if (typeof v === 'string') add({ text: v });
      else if (Array.isArray(v)) v.forEach((x, i) => add(typeof x === 'string' ? { text: x } : { text: x.label, gated: x.gated, sensitive: x.sensitive, arab: x.arab, rakaat: x.rakaat, tanda: x.tanda, extra: [x.rakaat ? `${x.rakaat} rakaat` : null, x.tanda, x.nota].filter(Boolean).join(' · ') || null }, i, v.length));
      else if (v?.terjemahan) add({ text: v.terjemahan, arab: v.arab, rujukan: v.rujukan, dalil: true });
    }
  });
  return (cache[l.id] = out);
}
export const calm = (p) => !!(p.gated || p.sensitive);
const section = (l, key) => points(l).filter((p) => p.key === key);
/** the list's name with what it is about, so "Syarat sah" is never ambiguous */
export function nama(l, p) {
  const seg = l.segments[p.si]?.prompt?.split(': ')[1], twins = uniq(points(l).filter((q) => q.heading === p.heading).map((q) => q.key)).length > 1, about = twins && seg ? seg : l.title;
  const key = about.toLowerCase().split(/[^a-z']+/).filter((w) => w.length > 4 && w !== 'solat'); return key.some((w) => p.heading.toLowerCase().includes(w)) ? p.heading : `${p.heading} (${about})`;
}

// ---------------------------------------------------------------- wrong options that are true somewhere else
const STOP = new Set('yang dan atau dengan untuk pada dalam oleh dari daripada ialah adalah ke di serta kepada bagi ini itu juga lagi ada'.split(' '));
const words = (s) => s.toLowerCase().replace(/hadath/g, 'hadas').replace(/towaf/g, 'tawaf').replace(/terawikh/g, 'tarawih').replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));
/** the same or overlapping wording: such a pair is never used as right and wrong option */
const flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function alike(a, b) { const x = flat(a), y = flat(b); if (x.includes(y) || y.includes(x)) return true; const A = new Set(words(a)), B = new Set(words(b)), s = A.size < B.size ? A : B, L = s === A ? B : A; let n = 0; for (const w of s) if (L.has(w)) n++; return !s.size || n / s.size >= 0.5; }
const KIND = [[/^syarat/, 'syarat'], [/^(rukun|sunatAbad)/, 'rukun'], [/(batal|dilarang|^elak|^sebab|^taubatTidak|^ibadatPerlu)/i, 'batal'], [/^amalan/, 'sunat'], [/^(hikmah|fadhilat|kepentingan)/, 'nilai'], [/^(penghayatan|petunjuk|tuntutan|konsep|kenderaanKonsep|bersama)/, 'nilai2'], [/^contohSunat/, 'jenis'], [/^waktu$/, 'waktu']];
export const kind = (key) => KIND.find(([r]) => r.test(key))?.[1] ?? 'lain';
// which kinds may stand in as wrong options; anything that could also be argued to belong is left out on purpose
const FROM = { syarat: ['rukun', 'batal', 'nilai'], rukun: ['syarat', 'batal', 'nilai'], batal: ['nilai', 'syarat'], sunat: ['batal', 'syarat'], nilai: ['syarat', 'rukun', 'batal', 'sunat'], nilai2: ['syarat', 'rukun', 'batal'], jenis: ['waktu'], waktu: ['jenis'], lain: ['nilai', 'syarat', 'batal'] };
export const PAIRS = [['syaratWajib', 'syaratSah'], ['puasaWajib', 'puasaSunat'], ['jamaTaqdim', 'jamaTakhir'], ['syaratTaqdim', 'syaratTakhir']];
const twin = (key) => PAIRS.find((p) => p.includes(key))?.find((k) => k !== key), NEVER = /^(tertib|niat|berwuduk)\.?$/i, short = (p, max) => p.text.length <= max;
/** up to n true items of other lists: { text, from }; the same lesson first */
export function decoys(l, key, n, { max = 60, r = Math.random, used = [] } = {}) {
  const own = section(l, key).map((p) => p.text), ok = FROM[kind(key)] ?? FROM.lain, near = points(l).filter((p) => p.key === key || (kind(p.key) === kind(key) && kind(key) !== 'lain' && p.key !== twin(key))).map((p) => p.text), out = [];
  const take = (L, list) => { for (const p of shuffle(list, r)) { if (out.length >= n) return; if (calm(p) || p.arab || p.dalil || NEVER.test(p.text) || !short(p, max) || own.some((t) => alike(t, p.text)) || near.some((t) => alike(t, p.text)) || used.includes(p.text) || out.some((o) => alike(o.text, p.text))) continue; out.push({ text: p.text, from: nama(L, p) }); } };
  if (twin(key)) take(l, section(l, twin(key)));
  const all = n; n = Math.max(out.length, Math.ceil(all / 2)); take(l, points(l).filter((p) => p.n > 1 && ok.includes(kind(p.key)))); n = all; // half from this lesson, half from the others, so the same wrong card does not keep coming back
  for (const L of shuffle(LESSONS, r)) if (out.length < n && L !== l) take(L, points(L).filter((p) => p.n > 1 && ok.includes(kind(p.key))));
  if (out.length < n) take(l, points(l).filter((p) => p.n > 1 && ok.includes(kind(p.key))));
  return out;
}
/** may cards of these two lists be sorted into two baskets? (only kinds that cannot be confused) */
const apart = (a, b) => twin(a) === b || (a !== b && !!FROM[kind(a)]?.includes(kind(b)) && !!FROM[kind(b)]?.includes(kind(a)));

// ---------------------------------------------------------------- shapes
const ORDER = new Set(['rukunWuduk', 'rukun', 'caraBaringMenelentang', 'caraBaringMengiring', 'sebelumSemasa']); // the lists the book itself gives as steps; the others are never asked "in order"
export const ordered = (key) => ORDER.has(key);
/** "Muafiq: Makmum yang sempat ..." -> [head, tail]; null when the list is not made of such pairs */
export function pairs(list) {
  if (list.length < 2) return null; if (list.every((p) => p.tanda)) return list.map((p) => ({ p, head: p.text, tail: p.extra }));
  const cut = list.map((p) => { const k = p.text.indexOf(': '); return k > 0 && k < 60 ? { p, head: p.text.slice(0, k), tail: p.text.slice(k + 2) } : null; }); return cut.every(Boolean) && new Set(cut.map((c) => c.head)).size === cut.length ? cut : null;
}
/** baskets and cards for a list of pairs: whichever side repeats becomes the basket */
export function matching(list) {
  const pr = pairs(list), tails = uniq(pr.map((c) => c.tail)), byTail = tails.length < pr.length, bins = byTail ? tails : pr.map((c) => c.head);
  return { bins: bins.map((label) => ({ id: label, label })), cards: pr.map((c) => ({ label: byTail ? c.head : c.tail, bin: byTail ? c.tail : c.head, id: c.p.id, full: full(c.p) })) };
}
export const full = (p) => (p.extra ? `${p.text} · ${p.extra}` : p.text);
/** a sentence cut into n strips at natural pauses; strips joined with a space give the sentence back exactly */
export function strips(text, n = Math.max(3, Math.min(5, Math.round(text.length / 34)))) {
  const w = text.split(' '); n = Math.min(n, w.length); const at = []; let last = 0;
  for (let k = 1; k < n; k++) {
    const goal = text.length * k / n; let best = null, bs = Infinity, len = 0;
    for (let i = 1; i < w.length; i++) { len += w[i - 1].length + 1; if (i <= last || w.length - i < n - k) continue; const s = Math.abs(len - goal) - (/[.,;:)]$/.test(w[i - 1]) ? 9 : /^(dan|hingga|serta|untuk|kerana|&|yang|maka|melainkan|dijama'|menjadi)$/.test(w[i]) ? 6 : 0) + (STOP.has(w[i - 1]) || w[i - 1] === '&' || /^[=+-]$/.test(w[i - 1]) ? 12 : 0); if (s < bs) { bs = s; best = i; } }
    at.push(best); last = best;
  }
  return [0, ...at].map((a, i, s) => w.slice(a, s[i + 1]).join(' '));
}
const BIASA = new Set('seseorang perkara apa-apa sesuatu itu mereka kamu orang satu lain semua setiap sesungguhnya iaitu seperti antara tidak boleh hendaklah lebih kurang serta sebagai secara ketika sebelum selepas semasa apabila telah sentiasa kepadanya daripadanya'.split(' ')); // common words make a poor gap
const core = (w) => w.replace(/^[("“]+|[)"”.,;:?!]+$/g, '');
/** which words of a sentence to take out: spread over it, the long and the counted ones first */
export function gaps(text, mode, r = Math.random) {
  const w = text.split(' '), seen = {}, all = w.map((x, i) => ({ i, c: core(x) })).filter(({ c }) => (/\d/.test(c) || c.replace(/[^a-z]/gi, '').length > 3) && !STOP.has(c.toLowerCase()) && !BIASA.has(c.toLowerCase())); for (const g of all) seen[g.c.toLowerCase()] = (seen[g.c.toLowerCase()] || 0) + 1;
  const pool = all.filter((g) => seen[g.c.toLowerCase()] === 1), n = Math.min(pool.length, mode === 'ingat' ? Math.min(4, Math.ceil(w.length / 5)) : Math.min(3, Math.ceil(w.length / 8))), out = [];
  for (let k = 0; k < n; k++) { const part = pool.slice(Math.floor(k * pool.length / n), Math.floor((k + 1) * pool.length / n)); out.push(part.map((g) => [g, (/\d/.test(g.c) ? 7 : Math.min(9, g.c.length)) + r() * (mode === 'ingat' ? 7 : 2)]).sort((a, b) => b[1] - a[1])[0][0]); }
  return (out.length ? out : [{ i: 0, c: core(w[0]) }]).map((g) => ({ i: g.i, word: g.c, pre: w[g.i].slice(0, w[g.i].indexOf(g.c)), post: w[g.i].slice(w[g.i].indexOf(g.c) + g.c.length) }));
}
/** blocks that are words of the lesson's other sentences and not of this one */
export function wrongWords(l, text, n, r = Math.random) {
  const mine = new Set(words(text)), out = []; const pick = (L) => { for (const p of shuffle(points(L).filter((q) => !calm(q)), r)) for (const g of gaps(p.text, 'teka', r)) if (out.length < n && !/\d/.test(g.word) && g.word.length > 4 && !words(g.word).some((x) => mine.has(x) || [...mine].some((m) => m.length > 4 && (m.includes(x) || x.includes(m)))) && !out.some((o) => o.toLowerCase() === g.word.toLowerCase())) out.push(g.word); };
  pick(l); for (const L of shuffle(LESSONS, r)) if (out.length < n) pick(L); return out;
}

// ---------------------------------------------------------------- one recall question about a point
/** { id, text, quote?, options: [{ label, correct, from }], full } or null when the point has no fair question */
export function question(l, p, r = Math.random) {
  if (calm(p)) return null; const nm = nama(l, p), list = section(l, p.key).filter((q) => !calm(q)), make = (text, right, wrong, quote) => (wrong.length ? { id: p.id, lesson: l.id, text, quote, full: full(p), rujukan: p.rujukan, options: shuffle([{ label: right, correct: true }, ...wrong], r) } : null);
  if (p.dalil) {
    if (!p.rujukan || p.rujukan.length < 6) return null; const surah = !/^Hadith/.test(p.rujukan), wrong = [];
    for (const L of shuffle(LESSONS, r)) for (const q of points(L)) if (q.dalil && q.rujukan && /:/.test(q.rujukan) && !/^Hadith/.test(q.rujukan) && !alike(q.rujukan, p.rujukan) && !wrong.some((x) => alike(x.label, q.rujukan)) && wrong.length < 2) wrong.push({ label: q.rujukan, from: null });
    return surah && !/:/.test(p.rujukan) ? null : make('Dalil ini daripada mana?', p.rujukan, wrong, p.text);
  }
  if (p.arab) return null;
  const pr = pairs(list);
  if (pr) {
    const c = pr.find((x) => x.p === p), back = !!p.tanda || pr.filter((x) => x.tail === c.tail).length > 1, wrong = shuffle(pr.filter((x, i) => x.tail !== c.tail && pr.findIndex((y) => y.tail === x.tail) === i && !alike(x.tail, c.tail)), r).slice(0, 2);
    if (p.tanda) return make('Ini waktu solat yang mana?', c.head, wrong.map((x) => ({ label: x.head, from: null })), p.extra);
    if (c.tail.length > 72) return null; return back ? make(`${nm}: “${c.head}”. Apa sambungannya?`, c.tail, uniq(wrong.map((x) => x.tail)).map((label) => ({ label, from: null }))) : make(`${nm}: “${c.head}”. Apa sambungannya?`, c.tail, wrong.map((x) => ({ label: x.tail, from: null })));
  }
  if (p.text.length > 72) return null;
  if (ordered(p.key)) { const near = shuffle(list.filter((q) => q !== p && q.i !== p.i - 1), r).slice(0, 2); return make(p.i ? `${nm}: apa selepas “${list[p.i - 1].text}”?` : `Apa yang pertama dalam ${nm}?`, p.text, near.map((q) => ({ label: q.text, from: null }))); }
  if (p.n > 1) return make(`Yang mana dalam senarai ${nm}?`, p.text, decoys(l, p.key, 2, { r }).map((d) => ({ label: d.text, from: d.from })));
  if (/\b(ingat|hafal)\b/i.test(p.heading)) return null; // a memory tip, not a named fact
  const other = []; for (const L of [l, ...shuffle(LESSONS, r)]) for (const q of shuffle(points(L).filter((x) => x.n === 1 && !x.arab && !x.dalil && !calm(x) && x.key !== p.key && x.text.length <= 72), r)) if (other.length < 2 && !alike(q.text, p.text) && kind(q.key) === kind(q.key) && q.key.slice(0, 5) !== p.key.slice(0, 5) && !other.some((o) => alike(o.label, q.text))) other.push({ label: q.text, from: nama(L, q) });
  return make(`Mana satu “${p.heading}” dalam pelajaran ${l.title}?`, p.text, other);
}
/** the book's own quiz question in the same form */
export const quizItem = (l, q) => ({ id: 'soal.' + q.id, lesson: l.id, text: q.text, full: null, quiz: true, options: q.options.map((o) => ({ label: o.label, correct: !!o.correct, from: null })) });
/** a point or quiz question by its id, for review rounds */
export function revive(l, id, r) { if (id.startsWith('soal.')) { const q = l.segments.flatMap((s) => s.questions || []).find((x) => 'soal.' + x.id === id); return q ? quizItem(l, q) : null; } const p = points(l).find((x) => x.id === id); return p ? question(l, p, r) : null; }

// ---------------------------------------------------------------- the plan
const chunk = (a, max) => { const n = Math.ceil(a.length / max), out = []; for (let k = 0; k < n; k++) out.push(a.slice(Math.round(k * a.length / n), Math.round((k + 1) * a.length / n))); return out; };
function blocks(l, seg, si) {
  const out = [];
  for (const key of seg.shows || []) {
    const all = section(l, key).filter((p) => p.si === si); if (!all.length) continue; const soft = all.filter(calm), arab = all.filter((p) => p.arab && !p.dalil && !calm(p)), main = all.filter((p) => !calm(p) && !p.arab && !p.dalil), add = (shape, pts, extra) => pts.length && out.push({ shape, key, pts, ...extra });
    if (all[0].dalil) { add('dalil', all); continue; } add('tenang', soft);
    if (main.length > 1 && !soft.length && pairs(main)) add('padan', main);
    else if (main.length > 2 && ordered(key)) chunk(main, 5).forEach((c, k, a) => add('batu', c, { no: [k + 1, a.length] }));
    else if (main.length > 1) chunk(main, 5).forEach((c, k, a) => add('bina', c, { no: [k + 1, a.length] }));
    else add('ayat', main);
    chunk(arab, 2).forEach((c) => add('niat', c));
  }
  return out;
}
const intro = { dalil: ['gulungan', 'buat'], niat: ['gulungan', 'buat'], tenang: ['tenang', 'baca'], padan: ['bakul', 'teka'], batu: ['batu', 'teka'], bina: ['bina', 'teka'], ayat: ['susun', 'teka'] };
/** seconds an item takes an 11-year-old, by estimate */
export const secs = (it) => ({ gulungan: () => it.pts.length * 34, tenang: () => 5 + it.pts.length * 5, bakul: () => 12 + (it.cards?.length ?? it.pts.length) * 8, batu: () => 14 + (it.list?.length ?? it.pts.length) * 5, bina: () => 14 + it.pts.length * 8, susun: () => 14 + gaps(it.pts[0].text, it.mode, () => 0.5).length * 8, adik: () => 5 + it.qs.length * 14, lari: () => 4 + it.qs.length * 13, balang: () => 4 + it.qs.length * 10, cabaran: () => 70, gate: () => 10 })[it.m]();

const it0 = (items, i) => items[i].g !== items[i - 1].g || items[i - 1].mode === 'ingat'; // a part may start here
const BUKA = 25; // hello, walking in and the recap of a part
const plans = {};
export function plan(l) {
  if (plans[l.id]) return plans[l.id]; let seed = 7; for (const c of l.id) seed = (seed * 31 + c.charCodeAt(0)) >>> 0; const r = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const items = [], asked = {}, waiting = []; let turn = 0;                 // waiting: points met but not yet asked for
  const Q = (p) => { const q = question(l, p, r); if (q) { asked[p.id] = (asked[p.id] || 0) + 1; const i = waiting.indexOf(p); if (i >= 0) waiting.splice(i, 1); } return q; };
  const fits = (p) => !!question(l, p, () => 0.5);
  const askable = (n, not = [], most = 2) => { const met = uniq(items.flatMap((i) => (i.mode === 'ingat' ? [] : i.pts || []))).filter((p) => fits(p) && !not.includes(p) && (asked[p.id] || 0) < most); return [...met].sort((a, b) => (asked[a.id] || 0) - (asked[b.id] || 0)).slice(0, n); };
  const RECALL = ['adik', 'balang', 'lari'], quizForm = (last, next) => { const c = RECALL.filter((m) => m !== last && m !== next); return c[turn++ % c.length]; };
  const ask = (pts, si, g, next) => { const qs = pts.map(Q).filter(Boolean); for (const c of chunk(qs, 4)) if (c.length) items.push({ m: quizForm(items.at(-1)?.m, next), mode: 'ingat', qs: c, si, g }); };
  const push = (it) => { // never the same game twice in a row: a short question round about older points goes in between
    const last = items.at(-1); if (last?.m === it.m) { let old = askable(2, last.pts || []); if (!old.length) old = askable(1, [], 9); ask(old, it.si, it.g, it.m); if (items.at(-1).m === it.m && it.m === 'susun') it = { ...it, m: 'gulungan' }; }
    items.push(it); for (const p of it.mode === 'ingat' ? [] : it.pts || []) if (!calm(p) && !waiting.includes(p)) waiting.push(p); for (const p of it.mode === 'ingat' ? it.pts || [] : []) { asked[p.id] = (asked[p.id] || 0) + 1; const i = waiting.indexOf(p); if (i >= 0) waiting.splice(i, 1); }
  };
  let g = 0;
  l.segments.forEach((seg, si) => {
    const from = items.length;
    if (seg.kind === 'read') {
      const bs = blocks(l, seg, si), groups = []; let cur = [];
      bs.forEach((b, k) => { cur.push(b); const n = cur.reduce((t, x) => t + x.pts.length, 0), next = bs[k + 1], hold = next && (PAIRS.some((p) => p[0] === b.key && p[1] === next.key) || (next.key === b.key && twin(b.key))); if (!hold && (n >= 5 || (n >= 3 && cur.length > 1))) { groups.push(cur); cur = []; } });
      if (cur.length) { const n = cur.reduce((t, x) => t + x.pts.length, 0); if (groups.length && n < 3) groups.at(-1).push(...cur); else groups.push(cur); }
      for (const grp of groups) {
        g++; for (const b of grp) push({ m: intro[b.shape][0], mode: intro[b.shape][1], pts: b.pts, key: b.key, no: b.no, si, g });
        // recall: two lists side by side are sorted into baskets, everything else comes back in another form
        const lists = grp.filter((b) => b.shape === 'bina' && b.pts.some((p) => p.text.length <= 72)).map((b) => b.key), pair = PAIRS.find((p) => p.every((k) => lists.includes(k))) ?? lists.flatMap((a) => lists.map((b) => [a, b])).find(([a, b]) => apart(a, b)), later = []; let done = new Set();
        if (pair) { const cards = pair.flatMap((k) => grp.filter((b) => b.key === k && b.shape === 'bina').flatMap((b) => b.pts).filter((p) => !NEVER.test(p.text) && !section(l, pair.find((x) => x !== k)).some((q) => alike(p.text, q.text)))), pick = shuffle(cards, r).slice(0, 8), both = pair.every((k) => pick.some((p) => p.key === k)); if (both && pick.length > 3) { push({ m: 'bakul', mode: 'ingat', pts: pick, lists: pair, si, g }); done = new Set(pick); } }
        for (const b of grp) {
          const rest = b.pts.filter((p) => !done.has(p) && !calm(p)); if (!rest.length) continue;
          if (b.shape === 'batu') later.push({ m: 'batu', mode: 'ingat', pts: b.pts, key: b.key, no: b.no, si, g });
          else if (b.shape === 'bina' && rest.length > 2 && rest.length === b.pts.length) later.push({ m: 'bina', mode: 'ingat', pts: b.pts, key: b.key, no: b.no, si, g });
          else for (const p of rest) if (!fits(p) || p.dalil) { if (p.text.length < 260 && (b.shape !== 'niat' || p.n <= 2)) later.push({ m: 'susun', mode: 'ingat', pts: [p], key: b.key, si, g }); }
        }
        // the longer rebuilds alternate with quick questions; one or two older points are mixed in every time
        for (const it of later) push(it);
        const mine = grp.flatMap((b) => b.pts).filter((p) => waiting.includes(p) && fits(p)), old = askable(g > 1 ? 2 : 0, grp.flatMap((b) => b.pts)); ask([...mine, ...old].slice(0, 5), si, g);
      }
    } else if (seg.kind === 'quiz') { g++; push({ m: ['lari', 'balang'].find((m) => m !== items.at(-1)?.m), mode: 'ingat', qs: seg.questions.map((q) => quizItem(l, q)), si, g, tag: seg.prompt }); }
    else if (seg.kind === 'sort') { g++; push({ m: 'bakul', mode: 'ingat', bins: seg.bins, cards: seg.cards.map((c, i) => ({ ...c, id: `sort${si}.${i}`, full: c.label })), si, g, tag: seg.prompt }); }
    else if (seg.kind === 'order') { g++; push({ m: 'batu', mode: 'ingat', list: seg.items.map((text, i) => ({ id: `order${si}.${i}`, text })), si, g, tag: seg.prompt }); }
    else if (seg.kind === 'gate') { g++; push({ m: 'gate', mode: 'buat', seg, si, g }); }
    const left = waiting.filter((p) => fits(p)); if (left.length) ask(left, si, g);
    // the lesson's cards are earned where they always were: notes when they open, tasks when they are done
    const aw = seg.awards || []; if (aw.length && items.length > from) (seg.kind === 'read' ? items[from] : items[items.length - 1]).awards = [...aw];
  });
  // parts of about six minutes, cut where a new group starts; each ends with the class challenge
  const t = [0]; items.forEach((it, i) => t.push(t[i] + secs(it))); const N = items.length, can = (i) => i === N || !i || it0(items, i), best = [0], from = [0];
  for (let j = 1; j <= N; j++) { best[j] = Infinity; if (can(j)) for (let i = 0; i < j; i++) if (best[i] < Infinity) { const s = t[j] - t[i] + 70 + BUKA, d = s - 390, c = best[i] + d * d + (s < 300 || s > 480 ? 1e6 : 0) + (j < N && items[j].g === items[j - 1].g ? 4000 : 0); if (c < best[j]) { best[j] = c; from[j] = i; } } }
  const cuts = []; for (let j = N; j > 0; j = from[j]) cuts.unshift(from[j]);
  const out = [], parts = []; cuts.forEach((a, k) => { const lo = out.length, mine = items.slice(a, cuts[k + 1] ?? items.length); out.push(...mine, { m: 'cabaran', mode: 'ingat', pool: uniq(mine.flatMap((i) => [...(i.pts || []).filter(fits).map((p) => p.id), ...(i.qs || []).map((q) => q.id)])), si: mine.at(-1).si, g: mine.at(-1).g }); parts.push([lo, out.length]); });
  return (plans[l.id] = { items: out, parts, total: uniq([...points(l).filter((p) => !calm(p)).map((p) => p.id)]).length });
}
export const partSecs = (l, k) => { const { items, parts } = plan(l); return items.slice(...parts[k]).reduce((t, i) => t + secs(i), BUKA); };
/** which new part an old save's part number stands for (the old board cut a lesson into 16-slide parts) */
export function oldPart(l, bahagian) { const slides = points(l).length, was = slides > 25 ? Math.ceil(slides / 16) : 1; return Math.min(plan(l).parts.length - 1, Math.floor(bahagian / was * plan(l).parts.length)); }
