// node tools/belajar.test.mjs : every lesson's new plan against the old board's content (LEARNING.md, truth rules)
import assert from 'node:assert/strict';
import { LESSONS, HEADING } from '../src/data/ibadah/kelas.js';
import { plan, partSecs, points, decoys, question, strips, gaps, wrongWords, alike, calm, full, matching, pairs, ordered, revive, oldPart } from '../src/belajar/rancang.js';
import { record, due, grown } from '../src/belajar/ingatan.js';

// what the old board showed (its buildSteps, kept here as the reference)
function old(l) {
  const out = []; for (const seg of l.segments) for (const key of seg.shows || []) { const v = l[key]; if (typeof v === 'string') out.push({ key, text: v }); else if (v && !Array.isArray(v) && v.terjemahan) out.push({ key, text: v.terjemahan, more: [v.rujukan], arab: v.arab }); else if (Array.isArray(v)) for (const x of v) { const s = typeof x === 'string' ? { text: x } : { text: x.label, hush: x.gated || x.sensitive, arab: x.arab, more: [x.rakaat ? `${x.rakaat} rakaat` : null, x.tanda, x.nota] }; if (s.text) out.push({ key, ...s }); } } return out;
}
const hush = new Set(LESSONS.flatMap((l) => points(l).filter(calm).map((p) => p.text))), norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), inside = (a, b) => norm(a).includes(norm(b)) || norm(b).includes(norm(a)), spread = [];
const truths = new Set(LESSONS.flatMap((l) => points(l).flatMap((p) => { const pr = pairs(points(l).filter((q) => q.key === p.key && !calm(q))) ?? []; return [p.text, p.rujukan, ...pr.flatMap((c) => [c.head, c.tail])]; })).filter(Boolean));
for (const l of LESSONS) {
  const { items, parts } = plan(l), P = points(l), met = new Set(), recalled = new Set(), pts = items.filter((i) => i.mode !== 'ingat').flatMap((i) => i.pts || []);
  for (const p of pts) { met.add(p.text); if (p.rujukan) met.add(p.rujukan); if (p.arab) met.add(p.arab); for (const x of (p.extra || '').split(' · ')) if (x) met.add(x); assert.ok(HEADING[p.key] || p.heading, l.id + p.key); }
  for (const i of items) { if (i.m === 'gulungan') for (const p of i.pts) if (p.arab && !p.dalil) recalled.add(p.text); // a niat or doa is rebuilt with the scroll closed: that is its recall
    if (i.mode === 'ingat') { for (const p of i.pts || []) recalled.add(p.text); for (const q of i.qs || []) if (!q.quiz) recalled.add(P.find((p) => p.id === q.id).text); } }
  for (const s of old(l)) { assert.ok(met.has(s.text), `${l.id}: not met: ${s.text}`); if (s.arab) assert.ok(met.has(s.arab), `${l.id}: arab ${s.arab}`); for (const m of s.more || []) if (m) assert.ok(met.has(m), `${l.id}: detail lost: ${m}`); if (!s.hush) assert.ok(recalled.has(s.text), `${l.id}: never recalled: ${s.text}`); else assert.ok(!recalled.has(s.text), `${l.id}: sensitive or gated item asked about: ${s.text}`); }
  // the book's own tasks are all there, unchanged and in order
  const quiz = l.segments.flatMap((s) => s.questions || []); assert.deepEqual(items.flatMap((i) => (i.qs || []).filter((q) => q.quiz)).map((q) => [q.text, ...q.options.map((o) => [o.label, o.correct])]), quiz.map((q) => [q.text, ...q.options.map((o) => [o.label, !!o.correct])]), l.id + ' quiz');
  for (const s of l.segments) { if (s.kind === 'sort') assert.ok(items.some((i) => i.bins === s.bins && i.cards.length === s.cards.length && i.cards.every((c, k) => c.label === s.cards[k].label && c.bin === s.cards[k].bin)), l.id + ' sort'); if (s.kind === 'order') assert.ok(items.some((i) => i.list && i.list.map((x) => x.text).join('|') === s.items.join('|')), l.id + ' order'); if (s.kind === 'gate') assert.ok(items.some((i) => i.seg === s), l.id + ' gate'); }
  // wrong options: true somewhere else, never the same or overlapping with a right one, never sensitive
  const wrongOk = (right, w, from) => { assert.ok(!inside(right, w), `${l.id} (${from}): "${w}" ~ "${right}"`); assert.ok(!hush.has(w), `sensitive decoy: ${w}`); };
  for (const i of items) for (const q of i.qs || []) if (!q.quiz) { const right = q.options.filter((o) => o.correct); assert.equal(right.length, 1, l.id + q.id); assert.ok(q.options.length > 1); assert.equal(new Set(q.options.map((o) => o.label)).size, q.options.length, q.text); for (const o of q.options) { assert.ok(truths.has(o.label) || P.some((p) => full(p) === o.label), `${l.id}: not the book's wording: ${o.label}`); if (!o.correct) wrongOk(right[0].label, o.label, q.text); } }
  for (const key of new Set(items.filter((i) => i.m === 'bina').map((i) => i.key))) for (let k = 0; k < 12; k++) { const own = P.filter((p) => p.key === key), ds = decoys(l, key, 4); assert.ok(ds.length >= 2, `${l.id}.${key}: no fair decoys`); for (const d of ds) for (const p of own) { wrongOk(p.text, d.text, key); assert.ok(!alike(p.text, d.text), `${d.text} ~ ${p.text}`); } }
  for (const i of items) if (i.m === 'bakul') { const c = i.lists ? i.pts : i.cards ?? matching(i.pts).cards; assert.ok(c.length); if (i.lists) for (const a of i.pts) for (const b of i.pts) if (a.key !== b.key) assert.ok(!inside(a.text, b.text), `${l.id} baskets: ${a.text} / ${b.text}`); }
  for (const i of items) if (i.m === 'batu') assert.ok(i.list || ordered(i.key), l.id + ' invented order ' + i.key);
  for (const p of P) if (!calm(p)) { const st = strips(p.text); assert.equal(st.join(' '), p.text); for (const m of ['teka', 'ingat']) { const g = gaps(p.text, m), w = p.text.split(' '); for (const x of g) assert.equal(x.pre + x.word + x.post, w[x.i]); for (const x of wrongWords(l, p.text, 2)) assert.ok(!norm(p.text).split(' ').includes(norm(x))); } const q = question(l, p); if (q) assert.ok(revive(l, q.id), q.id); }
  for (let i = 1; i < items.length; i++) assert.notEqual(items[i].m, items[i - 1].m, `${l.id}: ${items[i].m} twice in a row at ${i}`);
  parts.forEach((_, k) => { const s = partSecs(l, k); spread.push(s); assert.ok(s >= (P.length ? 300 : 200) && s <= 480, `${l.id} part ${k + 1}: ${s} s`); });
  // the cards come at the same points: notes when the segment opens, tasks when it is finished
  assert.deepEqual(items.flatMap((i) => i.awards || []), l.segments.flatMap((s) => s.awards || []), l.id + ' awards');
  l.segments.forEach((s, si) => { if (!s.awards?.length) return; const mine = items.filter((i) => i.si === si && i.m !== 'cabaran'), at = s.kind === 'read' ? mine[0] : mine.at(-1); assert.deepEqual(at.awards, s.awards, `${l.id} segment ${si}`); });
  for (let b = 0; b < 5; b++) { const p = oldPart(l, b); assert.ok(p >= 0 && p < parts.length); } assert.equal(oldPart(l, 0), 0);
}
// memory: up only by remembering when it is due, never down
{ const box = { kelas: { a: { done: true } } }, st = { get: (k) => box[k], set: (k, v) => { box[k] = v; } }; record(st, 1, 'a', 'p', true); assert.deepEqual(box.ingat.a.p, [1, 2]); record(st, 1, 'a', 'p', true); assert.equal(box.ingat.a.p[0], 1); assert.equal(due(st, 1).length, 0); assert.equal(due(st, 2).length, 1);
  record(st, 2, 'a', 'p', true); assert.deepEqual(box.ingat.a.p, [2, 5]); record(st, 5, 'a', 'p', false); assert.deepEqual(box.ingat.a.p, [2, 6]); record(st, 6, 'a', 'p', true); assert.deepEqual(box.ingat.a.p, [3, 13]); assert.equal(grown(st, 'a', ['p']), 3); assert.equal(grown(st, 'b', ['p']), -1); }
console.log(`belajar: ${LESSONS.length} lessons ok, ${LESSONS.reduce((t, l) => t + points(l).length, 0)} points, ${spread.length} parts of ${Math.min(...spread)}-${Math.max(...spread)} s`);
