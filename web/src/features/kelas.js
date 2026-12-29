// Kelas: Sekolah KAFA lessons (port of KelasConfig / KelasSilibus / KelasClient / KelasService).
// The ustaz tells one point at a time (read), then asks (quiz / gate / sort / order). A wrong answer only says "Cuba lagi"
// (grey-blue, soft sound, nothing lost; red line 6). Cards are earned deterministically (red line 2). All wording is the book's.
import './kelas.css';
import './papan.css';
import { gesturePad } from '../ui/gesture.js';
import { spots } from '../core/spots.js';
import { react, dragTo } from '../ui/learn.js';
import { LESSONS, HEADING } from '../data/ibadah/kelas.js';
import { COVER, PEL } from '../data/ibadah/gambar.js';
import { CARDS } from '../data/ibadah/kad.js';
import { D } from '../data/ibadah/dialog.js';

export const MATA_PELAJARAN = 5; // my own fixed number (Roblox gave cards, no points for a lesson); once per lesson
const ABORT = Symbol('abort');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const lessonById = Object.fromEntries(LESSONS.map((l) => [l.id, l]));
const cardById = Object.fromEntries(CARDS.map((c) => [c.id, c]));
const VENUE = { kelas: 'Di kelas', ceramah: 'Ceramah', jeti: 'Cerita musafir', pustaka: 'Perpustakaan' };

/** the cards a lesson can award (read: on open, others: on finishing the segment) */
export const lessonCards = (l) => [...new Set(l.segments.flatMap((s) => s.awards || []))];

/** a lesson's picture for a section: the section's own, else the lesson cover (sensitive steps never get one) */
const pictureFor = (lesson, key) => PEL[lesson.id]?.[String(key).toLowerCase()] || COVER[lesson.id] || null;

/** Nota Ustaz: one short point per step (a list is told one item at a time, like a real ustaz). */
function buildSteps(seg, lesson) {
  const steps = [];
  for (const key of seg.shows || []) {
    const v = lesson[key]; const heading = HEADING[key] || key;
    if (typeof v === 'string') steps.push({ heading, key, text: v });
    else if (v && !Array.isArray(v) && v.terjemahan) steps.push({ heading, key, text: 'Dalilnya:', dalil: v });
    else if (Array.isArray(v)) {
      v.forEach((item, i) => {
        const s = { heading, key, progress: v.length > 1 ? `${i + 1} / ${v.length}` : null };
        if (typeof item === 'string') s.text = item;
        else if (item?.label) {
          s.text = item.label; s.gated = item.gated; s.sensitive = item.sensitive; s.arab = item.arab;
          const extra = [item.rakaat ? `${item.rakaat} rakaat` : null, item.tanda, item.nota].filter(Boolean);
          s.extra = extra.length ? extra.join(' · ') : null;
        }
        if (s.text) steps.push(s);
      });
    }
  }
  return steps;
}

/** the lesson as a list of items: slides, a short check every 4 slides, then the quiz / gate / sort / order parts */
const CHECK_EVERY = 4, LONG = 25, PART = 16, plans = {}, texts = {};
const spoken = (l) => (texts[l.id] ??= l.segments.filter((s) => s.kind === 'read').flatMap((s) => buildSteps(s, l)).filter(sayable).map((s) => s.text));
const sayable = (s) => !s.sensitive && !s.dalil && s.text.length > 8;
function plan(l) {
  if (plans[l.id]) return plans[l.id]; const items = []; let since = 0;
  l.segments.forEach((seg, si) => {
    const n0 = items.length, aw = seg.awards || [];
    if (seg.kind === 'read') { const steps = buildSteps(seg, l), next = l.segments[si + 1]; steps.forEach((s, k) => { items.push({ type: 'slide', s, awards: k ? [] : aw }); if (++since >= CHECK_EVERY && (k < steps.length - 1 || next?.kind === 'read')) { items.push({ type: 'check', recent: steps.slice(Math.max(0, k - 2), k + 1) }); since = 0; } }); }
    else { since = 0; if (seg.kind === 'quiz') seg.questions.forEach((q, i) => items.push({ type: 'quiz', q, tag: `${seg.prompt || 'Jom uji'} · Soalan ${i + 1} / ${seg.questions.length}`, awards: i === seg.questions.length - 1 ? aw : [] })); else items.push({ type: seg.kind, seg, awards: aw }); }
    for (let i = n0; i < items.length; i++) items[i].si = si;
  });
  // long lessons are cut into parts where a new section starts, as evenly as possible
  const cuts = []; let slides = 0; items.forEach((it, i) => { if (i && it.si !== items[i - 1].si) cuts.push([i, slides]); if (it.type === 'slide') slides++; }); const bounds = [0];
  if (slides > LONG) { const n = Math.ceil(slides / PART); for (let k = 1; k < n; k++) { const t = slides * k / n, c = cuts.filter((q) => q[0] > bounds.at(-1)).sort((x, y) => Math.abs(x[1] - t) - Math.abs(y[1] - t))[0]; if (c) bounds.push(c[0]); } }
  bounds.push(items.length); return (plans[l.id] = { items, parts: bounds.slice(1).map((hi, i) => [bounds[i], hi]) });
}
const secs = (items, lo, hi) => items.slice(lo, hi).reduce((t, i) => t + (i.type === 'slide' ? 12 : ['check', 'quiz'].includes(i.type) ? 10 : 15), 0), mins = (s) => Math.max(1, Math.round(s / 60));
const part = (state, l) => Math.min(state.get('kelas')?.[l.id]?.bahagian || 0, plan(l).parts.length - 1);

/** Run one lesson on the board. Leaving early keeps every finished part. Returns true when finished. */
export async function runLesson(ctx, lesson, { speaker, staged = false } = {}) {
  const { ui, state, bus, clock, audio, player, world } = ctx, { esc, el } = ui, { items, parts } = plan(lesson), p0 = part(state, lesson);
  const who = speaker || (lesson.speaker === 'Pustakawan' ? 'Kak Sofia' : lesson.speaker) || (state.get('watak')?.jantina === 'perempuan' ? 'Ustazah Aminah' : 'Ustaz Hakim'), guru = who.startsWith('Ustazah') ? 'Ustazah' : 'Ustaz';
  const teacher = world.getNpc?.(who === 'Ustazah Aminah' ? 'aminah' : who === 'Ustaz Hakim' ? 'hakim' : who === 'Kak Sofia' ? 'sofia' : ''), page = lesson.pages || lesson.page, earned = p0 ? [...(state.get('kelas')[lesson.id].earned || [])] : [];
  let quietT = 0; const gesture = (g, sec = 2.5) => { if (!teacher) return; teacher.pose = g; clearTimeout(quietT); quietT = setTimeout(() => { teacher.pose = null; }, sec * 1000); };
  if (!p0) { gesture('talk', 6); await ui.dialog([{ who, text: lesson.ustazLine, voice: 'kelas_' + lesson.id }]); }

  const ov = el('div', 'kb-ov', `<div class="kb"><div class="kb-head"><span class="kb-who">${esc(who)}</span><span class="kb-tag"></span><span class="kb-prog"></span></div><div class="kb-bar"><i></i></div><div class="kb-body"></div></div>`), $ = (s) => ov.querySelector(s), body = $('.kb-body');
  let quit; const aborted = new Promise((r) => { quit = () => r(ABORT); }), race = (p) => Promise.race([p, aborted]).then((v) => { if (v === ABORT) throw ABORT; return v; });
  const x = el('button', 'panel-x', '✕'); x.setAttribute('aria-label', 'Tutup'); x.onclick = () => { audio.sfx('klik'); quit(); }; $('.kb-head').appendChild(x); const key = (e) => { if (e.code === 'Escape') quit(); else if (['Enter', 'ArrowRight'].includes(e.code) && !e.target.closest?.('button')) $('.kb-next')?.click(); }; addEventListener('keydown', key);
  document.getElementById('ui').appendChild(ov); requestAnimationFrame(() => ov.classList.add('in')); ui.block(true); const hud = ui.hudShown; ui.hud(false); let flip = false;
  const tag = (t) => { $('.kb-tag').textContent = t; }, row = (...b) => { const r = el('div', 'ib-row'); r.append(...b); body.appendChild(r); return r; }, turn = () => { body.classList.remove('turn'); void body.offsetWidth; body.classList.add('turn'); };
  const click = (label, kind = 'primary', cls = '') => { const b = ui.button(label, null, { kind }); if (cls) b.classList.add(cls); return b; }, tapped = (b) => new Promise((r) => { b.addEventListener('click', () => r()); });
  function award(id) {
    if (!ctx.kad?.unlock(id, { silent: true })) return; earned.push(id); audio.sfx('kad'); const c = cardById[id], f = el('div', 'kb-fly', c?.img ? `<img src="${c.img}" alt="">` : esc(c?.title ?? 'Kad')); ov.appendChild(f); setTimeout(() => f.remove(), 1700);
  }

  async function slide(s, i, lo) {
    tag(s.heading); gesture(s.dalil || s.arab ? 'point' : 'talk'); if (staged) { flip = !flip; stage(ctx, flip ? 5.4 : 5.8); }
    const pic = !s.dalil && !s.arab && !s.sensitive && pictureFor(lesson, s.key), w = el('div', 'kb-slide' + (pic ? ' two' : '')); body.innerHTML = ''; body.appendChild(w);
    if (pic) { const im = new Image(); im.alt = ''; im.src = pic; im.onerror = () => { im.remove(); w.classList.remove('two'); }; w.appendChild(im); }  // some pictures were removed on purpose
    const t = el('div', 'kb-text'); w.appendChild(t);
    if (s.dalil) { t.innerHTML = `<p>${esc(s.text)}</p>`; if (s.dalil.arab) t.appendChild(ui.arab(s.dalil.arab)); t.insertAdjacentHTML('beforeend', `<h2>${esc(s.dalil.terjemahan)}</h2><small>${esc(s.dalil.rujukan || '')}</small>`); }
    else { if (s.arab) t.appendChild(ui.arab(s.arab)); t.insertAdjacentHTML('beforeend', `<h2>${esc(s.text)}${s.gated ? ' · belum dibuka' : ''}</h2>${s.progress ? `<small>${esc(s.progress)}</small>` : ''}${s.extra ? `<small>${esc(s.extra)}</small>` : ''}`); }
    const next = click('Seterusnya', 'gold', 'kb-next'), back = click('Kembali', 'ghost'); back.style.visibility = i > lo ? '' : 'hidden'; row(back, next); turn(); return race(Promise.race([tapped(next).then(() => 1), tapped(back).then(() => -1)]));
  }
  /** one question; a wrong tap only says "cuba lagi", after two the book page is shown */
  async function ask(text, options) {
    body.innerHTML = `<h2>${esc(text)}</h2>`; const list = el('div', 'ib-opts'), hint = el('div', 'ib-hint'); hint.setAttribute('aria-live', 'polite'); body.append(list, hint); let done = false, wrong = 0; turn();
    await race(new Promise((res) => shuffle(options).forEach((o, n) => {
      const b = el('button', 'ib-opt', `<span class="n">${'ABCD'[n]}</span><span>${esc(o.label)}</span>`); list.appendChild(b);
      b.onclick = () => { if (done) return; const ok = !!o.correct; audio.sfx(ok ? 'betul' : 'salah'); hint.className = 'ib-hint' + (ok ? ' sah' : ''); hint.textContent = react(ctx, ok); gesture(ok ? 'talk' : 'think', 1.8); b.classList.remove('batal'); void b.offsetWidth; b.classList.add(ok ? 'sah' : 'batal'); if (ok) { done = true; setTimeout(res, 900); } else if (++wrong === 2 && page) body.appendChild(el('div', 'kb-page', `Lihat m/s ${esc(page)}`)); };
    })));
  }
  async function check(it) {
    const ok = it.recent.filter(sayable); if (!ok.length) return; tag(`Semakan ${guru}`); const right = shuffle(ok)[0].text, mine = new Set(spoken(lesson)), decoys = [];
    for (const l of shuffle(LESSONS)) { if (l === lesson) continue; const t = shuffle(spoken(l)).find((q) => q.length < 90 && !mine.has(q) && !decoys.includes(q)); if (t) decoys.push(t); if (decoys.length === 2) break; }
    await ask(`Mana satu yang ${guru} baru sebut?`, [{ label: right, correct: true }, ...decoys.map((label) => ({ label }))]);
  }
  async function gate(seg) {
    tag(seg.isSijilMukallaf ? 'Sijil Mukallaf' : 'Pengesahan'); body.innerHTML = `<h2>${esc(seg.question)}</h2>`;
    await race(new Promise((res) => { const pad = gesturePad({ onRep: () => { pad.off(); audio.sfx('betul'); setTimeout(() => { pad.dispose(); res(); }, 500); } }); body.appendChild(pad.el); pad.set({ mode: 'hold', time: 1.2, text: `Tahan: ${seg.options[0].label}` }); }));
  }
  async function sort(seg) {
    const cards = shuffle(seg.cards);
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i]; tag(`${seg.prompt} · ${i + 1} / ${cards.length}`); body.innerHTML = '<p>Seret kad ke tempat yang betul, atau tekan tempat itu.</p>'; const card = el('div', 'ib-bigcard drag', esc(c.label)), bins = el('div', 'ib-bins'), hint = el('div', 'ib-hint'); body.append(card, bins, hint); turn();
      await race(new Promise((res) => {
        let done = false; const put = (b) => { if (done) return; const ok = b.bin === c.bin; audio.sfx(ok ? 'betul' : 'salah'); b.classList.remove('batal'); void b.offsetWidth; b.classList.add(ok ? 'sah' : 'batal'); hint.className = 'ib-hint' + (ok ? ' sah' : ''); hint.textContent = ok ? 'Betul!' : 'Cuba lagi'; if (ok) { done = true; card.classList.add('off'); setTimeout(res, 550); } };
        for (const bin of seg.bins) { const b = el('button', 'ib-opt drop', `<span>${esc(bin.label)}</span>`); b.bin = bin.id; b.onclick = () => put(b); bins.appendChild(b); } dragTo(card, () => [...bins.children], put);
      }));
    }
  }
  async function order(seg) {
    tag(seg.prompt); body.innerHTML = '<p>Tekan ikut susunan yang betul.</p>'; const list = el('div', 'ib-opts'), hint = el('div', 'ib-hint'); body.append(list, hint); let k = 0; turn();
    await race(new Promise((res) => shuffle(seg.items).forEach((item) => {
      const b = el('button', 'ib-opt', `<span class="n">?</span><span>${esc(item)}</span>`); list.appendChild(b);
      b.onclick = () => { if (b.classList.contains('sah')) return; const ok = item === seg.items[k]; audio.sfx(ok ? 'betul' : 'salah'); hint.textContent = ok ? '' : 'Belum lagi, cuba yang lain'; b.classList.remove('batal'); void b.offsetWidth; b.classList.add(ok ? 'sah' : 'batal'); if (ok) { b.firstChild.textContent = ++k; if (k === seg.items.length) setTimeout(res, 700); } };
    })));
  }
  async function rest(n) {
    tag('Rehat'); $('.kb-prog').textContent = ''; audio.sfx('kad'); body.innerHTML = `<h2>Bahagian ${n} daripada ${parts.length} selesai!</h2><div class="kb-dots">${parts.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div><p>Minum air, regangkan badan. Permainan kamu sudah disimpan.</p>`;
    const go = click('Teruskan', 'gold', 'kb-next'), out = click('Simpan &amp; keluar', 'ghost'); out.addEventListener('click', quit); row(out, go); turn(); await race(tapped(go));
  }
  async function finish() {
    const first = !state.get('kelas')?.[lesson.id]?.done; state.update('kelas', (k) => { const r = (k[lesson.id] ??= {}); r.done = true; r.kali = (r.kali || 0) + 1; r.hari = clock.day; delete r.bahagian; delete r.earned; });
    if (first) state.addMata(MATA_PELAJARAN, 'kelas'); bus.emit('kelas:selesai', { lessonId: lesson.id, first }); audio.sfx('kad'); tag('Pelajaran selesai!'); $('.kb-prog').textContent = ''; $('.kb-bar i').style.width = '100%';
    body.innerHTML = `<div class="ib-sum"><h2>${esc(lesson.title)}</h2><div class="ib-badge">${first ? `+${MATA_PELAJARAN} mata` : 'Ulang kaji, bagus!'}</div>${earned.length ? `<p>Kad Ilmu baharu</p><div class="ib-cardsrow">${earned.map((id) => { const c = cardById[id]; return `<div class="ib-mini">${c?.img ? `<img src="${c.img}" alt="">` : ''}<div>${esc(c?.title ?? id)}</div></div>`; }).join('')}</div>` : '<p>Semua kad pelajaran ini sudah ada dalam Kad Ilmu kamu.</p>'}</div>`;
    const ok = click('Teruskan', 'sah', 'kb-next'); row(ok); turn(); await tapped(ok);
  }

  try {
    for (let p = p0; p < parts.length; p++) {
      const [lo, hi] = parts[p];
      for (let i = lo; i < hi; i++) {
        const it = items[i]; $('.kb-prog').textContent = `${parts.length > 1 ? `Bahagian ${p + 1}/${parts.length} · ` : ''}${i - lo + 1} / ${hi - lo}`; $('.kb-bar i').style.width = (i - lo) / (hi - lo) * 100 + '%';
        if (it.type === 'slide') { it.awards.forEach(award); if (await slide(it.s, i, lo) < 0) { i--; while (i > lo && items[i].type !== 'slide') i--; i--; } continue; }
        if (it.type === 'check') await check(it); else if (it.type === 'quiz') { tag(it.tag); await ask(it.q.text, it.q.options); } else await { gate, sort, order }[it.type](it.seg);
        (it.awards || []).forEach(award);
      }
      if (p < parts.length - 1) { state.update('kelas', (k) => { Object.assign((k[lesson.id] ??= {}), { bahagian: p + 1, earned: [...earned] }); }); await rest(p + 1); }
    }
    await finish(); return true;
  } catch (e) { if (e !== ABORT) throw e; return false; } finally { removeEventListener('keydown', key); clearTimeout(quietT); if (teacher) teacher.pose = null; audio.stopVoice(); ui.block(false); ui.hud(hud); ov.classList.remove('in'); setTimeout(() => ov.remove(), 250); }
}
const stage = (ctx, d) => { const [bx, bz] = ctx.anchors.POINTS.kelasPapan; ctx.player.cameraFocus({ x: bx, y: 1.9, z: bz - 1.4 }, (d + 1.4) * Math.min(1.25, Math.max(1, 1.6 / (innerWidth / innerHeight))), 0.07, 0); };

/** the picker: choose any lesson, run it, come back for another */
async function pickLesson(ctx) {
  const { ui, state } = ctx, { esc } = ui, body = ui.el('div', 'ib-flow'); body.appendChild(ui.el('p', 'lead', 'Pilih pelajaran. Setiap pelajaran memberi Kad Ilmu.'));
  for (const v of Object.keys(VENUE)) {
    const list = LESSONS.filter((l) => l.venue === v); if (!list.length) continue; const grid = ui.el('div', 'ib-grid'); body.append(ui.el('div', 'ib-sec', VENUE[v]), grid);
    for (const l of list) {
      const done = !!state.get('kelas')?.[l.id]?.done, cards = lessonCards(l), have = cards.filter((c) => ctx.kad?.has(c)).length, { items, parts } = plan(l), at = part(state, l);
      const time = parts.length > 1 ? `${parts.length} bahagian · ≈${mins(secs(items, ...parts[0]))} min setiap bahagian` : `≈${mins(secs(items, 0, items.length))} min`;
      const b = ui.el('button', 'ib-card' + (done ? ' done' : ''), `<div class="pic">${COVER[l.id] ? `<img src="${COVER[l.id]}" alt="" loading="lazy">` : ''}</div><div class="t">${esc(l.title)}</div><div class="s">m/s ${esc(l.pages || l.page)} · ${have}/${cards.length} kad${done ? ' · <span class="ok">selesai</span>' : ''}<br>${time}${at ? `<br><b>Sambung bahagian ${at + 1}</b>` : ''}</div>`);
      b.onclick = () => { ctx.audio.sfx('klik'); body.parentElement.closePanel(l.id); }; grid.appendChild(b);
    }
  }
  return ui.panel({ title: 'Papan Pelajaran', body, wide: true, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }] });
}

let running = false;
/** sit at a desk in front of the whiteboard; the teacher stands beside it */
export async function openBoard(ctx) {
  if (running) return; running = true; const { ui, player, clock } = ctx, from = [player.position.x, player.position.z], yaw = player.root.rotation.y; clock.pause('kelas'); player.freeze(); ctx.kenderaan?.dismount?.();
  try {
    await ui.dialog([{ ...D.hakim_hello, voice: 'hakim_hello' }]); await ui.fade(true, 250);
    const seats = [6.7, 9.2, 11.7].flatMap((z) => [59.3, 68.7, 56.6, 71.4].flatMap((x) => [[x + (x < 64 ? 0.95 : -0.95), z + 0.85], [x + (x < 64 ? -0.95 : 0.95), z + 0.85]])), go = (i) => { player.teleport(...seats[i], Math.PI); player.setSeated(true); stage(ctx, 5.8); }, k = spots.free(seats, 0); go(k); spots.hold(seats, k, () => running, go);
    ui.hud(false); ctx.world.labels(false); await ui.fade(false, 250);
    for (let id; (id = await pickLesson(ctx));) await runLesson(ctx, lessonById[id], { staged: true });
    await ui.fade(true, 250); player.setSeated(false); player.cameraRelease(); spots.settle(spots.around(from), yaw); ui.hud(true); await ui.fade(false, 250);
  } finally { ui.hud(true); ctx.world.labels(true); player.setSeated(false); player.cameraRelease(); clock.resume('kelas'); player.unfreeze(); running = false; }
  await ui.dialog([{ ...D.hakim_bye, voice: 'hakim_bye' }]);
}

export default {
  id: 'kelas', order: 55,
  init(ctx) {
    const { ui, interact, anchors, bus } = ctx;
    const [bx, bz] = anchors.POINTS.kelasPapan;
    const npcs = { done: false };
    function spawn() {
      if (npcs.done || !ctx.world.npc) return;
      try {
        ctx.world.npc({ id: 'hakim', at: [bx - 4, bz], face: 0, name: 'Ustaz Hakim', role: 'ustaz', look: { baju: 0xf4efe4, seluar: 0x24324a, kopiah: 0x16202f } });
        ctx.world.npc({ id: 'aminah', at: [bx + 4, bz], face: 0, name: 'Ustazah Aminah', role: 'ustazah', look: { baju: 0x186a72, seluar: 0x186a72, tudung: 0xf4efe4 } });
        npcs.done = true;
      } catch (e) { console.warn('[kelas] npc', e); }
    }
    spawn(); bus.on('game:start', spawn);
    let acc = 0; ctx.__kelasUpdate = (dt) => { if (!npcs.done && (acc += dt) > 1) { acc = 0; spawn(); } };

    interact.add({
      id: 'kelas_papan', at: anchors.POINTS.kelasPapan, radius: 3.2, label: 'Masuk kelas',
      onUse: () => openBoard(ctx),
    });
    ctx.kelas = { openBoard: () => openBoard(ctx), get running() { return running; }, runLesson: async (id, o) => { if (running) return; running = true; ctx.clock.pause('kelas'); ctx.player.freeze(); try { return await runLesson(ctx, lessonById[id], o); } finally { ctx.clock.resume('kelas'); ctx.player.unfreeze(); running = false; } }, lessons: LESSONS };
  },
  update(dt, ctx) { ctx.__kelasUpdate?.(dt); },
};
