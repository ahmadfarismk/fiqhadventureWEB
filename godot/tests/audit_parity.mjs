// G-014 content parity: Godot data (godot/data/ibadah_*.json) vs the Roblox Luau configs vs web/src/data/ibadah.
// Whitespace is normalised, nothing else. Roblox side = _raw.json from agent-context/web-ibadah/convert/convert.mjs
// (a Lua VM runs the real KelasConfig/KelasSilibus/CardLibrary/KuizConfig/KuizBank/KamusIbadah/SolatConfig/WudukConfig).
// Usage: node godot/tests/audit_parity.mjs <_raw.json> [--web] [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const raw = JSON.parse(fs.readFileSync(args[0], 'utf8'));
const useWeb = args.includes('--web');
const n = (s) => String(s).replace(/\s+/g, ' ').trim();
const G = (f) => JSON.parse(fs.readFileSync(path.join(root, 'godot/data', f), 'utf8'));
// keys the converter drops on purpose (images, dev notes) - text parity ignores them
const SKIP = new Set(['imageId', 'image', 'arab', 'nota', 'dudukErratum', 'halaman', 'reviewRequired', 'speaker', 'img', 'sensitive']);
function flat(o, p = '', out = {}) {
  if (typeof o === 'string') { out[p] = n(o); return out; }
  if (typeof o === 'number' || typeof o === 'boolean') { out[p] = String(o); return out; }
  if (Array.isArray(o)) o.forEach((v, i) => flat(v, `${p}[${i}]`, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!SKIP.has(k)) flat(v, p ? `${p}.${k}` : k, out);
  return out;
}
function diff(label, a, b) { // a = Roblox, b = Godot
  const A = flat(a), B = flat(b), r = { label, missing: [], extra: [], changed: [] };
  for (const k of Object.keys(A)) { if (!(k in B)) r.missing.push([k, A[k]]); else if (A[k] !== B[k]) r.changed.push([k, A[k], B[k]]); }
  for (const k of Object.keys(B)) if (!(k in A)) r.extra.push([k, B[k]]);
  return r;
}
const byId = (arr, key = 'id') => Object.fromEntries(arr.map((x) => [x[key], x]));
const results = [];
// Roblox lessons -> same shape as Godot (drop what build.mjs drops) keyed by id
const rLessons = byId(Object.values(raw.kelas.lessons));
const gk = G('ibadah_kelas.json');
const gLessons = byId(gk.LESSONS);
const lessonRows = [];
for (const id of Object.keys(rLessons)) {
  if (!gLessons[id]) { lessonRows.push({ id, missingLesson: true }); continue; }
  const r = diff('kelas:' + id, rLessons[id], gLessons[id]);
  const segs = (rLessons[id].segments || []).length, gsegs = (gLessons[id].segments || []).length;
  lessonRows.push({ id, segs, gsegs, ...r });
}
for (const id of Object.keys(gLessons)) if (!rLessons[id]) lessonRows.push({ id, extraLesson: true });
results.push(...lessonRows.filter((x) => !x.missingLesson && !x.extraLesson));
const headingDiff = diff('HEADING', raw.kelas.HEADING, gk.HEADING);
results.push(headingDiff);
results.push(diff('BOOK', raw.kelas.BOOK, gk.BOOK));
// cards
const gc = G('ibadah_kad.json');
const rCards = raw.cards, gCards = byId(gc.CARDS);
results.push(diff('kad', rCards, Object.fromEntries(Object.keys(gCards).map((k) => [k, gCards[k]]))));
// kuiz
const gq = G('ibadah_kuiz.json');
results.push(diff('kuiz.BANK', raw.bank, gq.BANK));
results.push(diff('kuiz.BAB', raw.kuiz.BAB.map(({ id, nama, ms }) => ({ id, nama, ms })), gq.BAB));
for (const k of ['ROUND', 'EJA_DECOYS', 'EJA_HINT_AFTER', 'MATA_BETUL', 'MATA_PENUH']) results.push(diff('kuiz.' + k, raw.kuiz[k], gq[k]));
// kamus, solat, wuduk
const gm = G('ibadah_kamus.json');
results.push(diff('kamus', { BAB: raw.kamus.BAB, ISTILAH: raw.kamus.ISTILAH }, gm));
const gs = G('ibadah_solat.json');
results.push(diff('solat', { LABEL: raw.solat.LABEL, COPY: raw.solat.COPY, WUDUK_BATAL: raw.solat.WUDUK_BATAL, NIAT: raw.solat.NIAT }, { LABEL: gs.LABEL, COPY: gs.COPY, WUDUK_BATAL: gs.WUDUK_BATAL, NIAT: gs.NIAT }));
const gw = G('ibadah_wuduk.json');
results.push(diff('wuduk', raw.wuduk.STEPS.map((s) => ({ key: s.key, label: s.label, subtitle: s.subtitle, actions: s.actions.map((a) => ({ prompt: a.prompt, caption: a.caption, reps: a.reps })) })),
  gw.STEPS.map((s) => ({ key: s.key, label: s.label, subtitle: s.subtitle, actions: s.actions.map((a) => ({ prompt: a.prompt, caption: a.caption, reps: a.reps })) }))));
// ---------- images
const gg = G('ibadah_gambar.json');
const missingImg = [];
(function walk(o, p) { for (const [k, v] of Object.entries(o)) { if (typeof v === 'string') { const f = path.join(root, 'godot/assets', v.replace(/\.png$/, '.webp')); if (!fs.existsSync(f)) missingImg.push(`${p}.${k} -> ${v}`); } else walk(v, p + '.' + k); } })(gg, 'GAMBAR');
const arabUsed = new Set();
(function walk(o) { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'arab' && typeof v === 'string') arabUsed.add(v); else walk(v); } })([gk, gs, gw, gq, gm]);
const missingArab = [...arabUsed].filter((k) => !fs.existsSync(path.join(root, `godot/assets/arab/${k}.png`)));
const kadNoImg = gc.CARDS.filter((c) => !c.img || !fs.existsSync(path.join(root, 'godot/assets', c.img.replace(/\.png$/, '.webp')))).map((c) => c.id);
// page refs: every lesson/card/kamus entry should carry page (m/s)
const noPage = { lessons: gk.LESSONS.filter((l) => !l.page).map((l) => l.id), cards: gc.CARDS.filter((c) => !c.page).map((c) => c.id), kamus: gm.ISTILAH.filter((e) => !e.page).map((e) => e.istilah) };
// ---------- report
let bad = 0;
const out = [];
for (const r of results) {
  const k = r.missing.length + r.extra.length + r.changed.length; if (!k) continue; bad += k;
  out.push(`## ${r.label}: ${r.missing.length} missing, ${r.extra.length} extra, ${r.changed.length} changed`);
  r.missing.slice(0, 15).forEach(([p, v]) => out.push(`  MISSING ${p}: ${JSON.stringify(v).slice(0, 160)}`));
  r.extra.slice(0, 15).forEach(([p, v]) => out.push(`  EXTRA   ${p}: ${JSON.stringify(v).slice(0, 160)}`));
  r.changed.slice(0, 15).forEach(([p, a, b]) => out.push(`  CHANGED ${p}:\n     roblox: ${JSON.stringify(a).slice(0, 200)}\n     godot : ${JSON.stringify(b).slice(0, 200)}`));
}
console.log(`LESSONS roblox=${Object.keys(rLessons).length} godot=${Object.keys(gLessons).length}  missingLesson=${lessonRows.filter((x) => x.missingLesson).map((x) => x.id)} extraLesson=${lessonRows.filter((x) => x.extraLesson).map((x) => x.id)}`);
console.log(`CARDS roblox=${Object.keys(rCards).length} godot=${gc.CARDS.length}; KUIZ questions roblox=${Object.values(raw.bank).reduce((s, b) => s + Object.values(b).reduce((t, a) => t + a.length, 0), 0)} godot=${Object.values(gq.BANK).reduce((s, b) => s + Object.values(b).reduce((t, a) => t + a.length, 0), 0)}; KAMUS roblox=${raw.kamus.ISTILAH.length} godot=${gm.ISTILAH.length}`);
console.log(`TEXT DIFFS TOTAL: ${bad}`);
console.log(out.join('\n') || '(godot text identical to roblox for every compared field)');
console.log(`MISSING IMAGES (gambar key without webp): ${missingImg.length}`); missingImg.forEach((m) => console.log('  ' + m));
console.log(`MISSING ARABIC PNG (used key w/o godot/assets/arab/<key>.png): ${missingArab.length} of ${arabUsed.size}`); missingArab.forEach((m) => console.log('  ' + m));
console.log(`KAD cards without picture: ${kadNoImg.length} ${kadNoImg.join(',')}`);
console.log(`NO PAGE REF: ${JSON.stringify(noPage)}`);
if (useWeb) {
  const W = async (f) => import(pathToFileURL(path.join(root, 'web/src/data/ibadah', f)).href);
  const wk = await W('kelas.js'), wc = await W('kad.js'), wq = await W('kuiz.js'), wm = await W('kamus.js');
  const d = [diff('web kelas', { L: gk.LESSONS, H: gk.HEADING }, { L: wk.LESSONS, H: wk.HEADING }), diff('web kad', gc.CARDS, wc.CARDS), diff('web kuiz', gq.BANK, wq.BANK), diff('web kamus', gm, { BAB: wm.BAB, ISTILAH: wm.ISTILAH })];
  console.log('--- godot vs web/src/data/ibadah'); d.forEach((r) => console.log(`${r.label}: ${r.missing.length} missing, ${r.extra.length} extra, ${r.changed.length} changed`));
}
