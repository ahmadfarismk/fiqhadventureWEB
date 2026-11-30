// Kelas: Sekolah KAFA lessons (port of KelasConfig / KelasSilibus / KelasClient / KelasService).
// The ustaz tells one point at a time (read), then asks (quiz / gate / sort / order). A wrong answer only says "Cuba lagi"
// (grey-blue, soft sound, nothing lost; red line 6). Cards are earned deterministically (red line 2). All wording is the book's.
import './kelas.css';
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

export async function runLesson(ctx, lesson, { speaker } = {}) {
  const { ui, state, bus, clock, audio, player } = ctx;
  const esc = ui.esc;
  const who = speaker || lesson.speaker || 'Ustaz Hakim';
  const earned = [];
  const award = (id) => { if (ctx.kad?.unlock(id, { silent: true })) earned.push(id); };
  clock.pause('kelas'); player.freeze();
  try {
    await ui.dialog([{ who, text: lesson.ustazLine, voice: 'kelas_' + lesson.id }]);
    const body = ui.el('div', 'ib-flow');
    const pr = ui.panel({ title: lesson.title, body, buttons: [], wide: true, closable: true });
    const aborted = pr.then(() => ABORT);
    const race = (p) => Promise.race([p, aborted]).then((v) => { if (v === ABORT) throw ABORT; return v; });
    const titleEl = () => body.closest('.panel')?.querySelector('.panel-head h2');
    const head = (tag, prog = '') => `<div class="ib-head"><span class="ib-who">${esc(who)}</span><span class="ib-tag">${esc(tag)}</span><span class="ib-prog">${esc(prog)}</span></div>`;
    const click = (btn) => new Promise((res) => { btn.onclick = () => { audio.sfx('klik'); res(); }; });
    const btnRow = (...btns) => { const r = ui.el('div', 'ib-row'); btns.forEach((b) => r.appendChild(b)); return r; };
    const picNode = (src) => { const w = ui.el('div', 'ib-pic'); const im = new Image(); im.alt = ''; im.src = src; im.onerror = () => w.remove(); w.appendChild(im); return w; };
    // a picture that does not exist (some were removed on purpose) simply is not shown

    try {
      for (const seg of lesson.segments) {
        if (seg.kind === 'read') await race(read(seg));
        else if (seg.kind === 'quiz') await race(quiz(seg.questions, seg.prompt));
        else if (seg.kind === 'gate') await race(quiz([{ id: 'gate', text: seg.question, options: seg.options }], seg.isSijilMukallaf ? 'Sijil Mukallaf' : 'Pengesahan'));
        else if (seg.kind === 'sort') await race(sort(seg));
        else if (seg.kind === 'order') await race(order(seg));
        if (seg.kind !== 'read') (seg.awards || []).forEach(award);
      }
      await race(finish());
      body.parentElement?.closePanel?.(true); await pr;
    } catch (e) { if (e !== ABORT) throw e; return false; }
    return true;

    // ── segments ────────────────────────────────────────────────────────────
    async function read(seg) {
      titleEl() && (titleEl().textContent = seg.prompt || lesson.title);
      (seg.awards || []).forEach(award); // reading IS how rules are learned: cards on open
      const steps = buildSteps(seg, lesson);
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        body.innerHTML = head(s.heading, `${i + 1} / ${steps.length}`);
        if (s.dalil) {
          const d = ui.el('div', 'ib-dalil');
          if (s.dalil.arab) d.appendChild(ui.arab(s.dalil.arab));
          d.appendChild(ui.el('div', 'tr', esc(s.dalil.terjemahan)));
          d.appendChild(ui.el('div', 'rj', esc(s.dalil.rujukan || '')));
          body.appendChild(d);
        } else if (s.arab) body.appendChild(ui.arab(s.arab));
        else if (!s.sensitive) { const p = pictureFor(lesson, s.key); if (p) body.appendChild(picNode(p)); }
        const say = ui.el('div', 'ib-say' + (s.gated ? ' gated' : ''), esc(s.gated ? `${s.text} · belum dibuka` : s.text));
        if (s.progress) say.appendChild(ui.el('div', 'ib-extra', esc(s.progress)));
        if (s.extra) say.appendChild(ui.el('div', 'ib-extra', esc(s.extra)));
        body.appendChild(say);
        const next = ui.button(i === steps.length - 1 ? 'Faham' : 'Seterusnya', null, { kind: 'primary' });
        const back = ui.button('Kembali', null, { kind: 'ghost' }); if (i === 0) back.style.visibility = 'hidden';
        body.appendChild(btnRow(back, next));
        const dir = await Promise.race([click(next).then(() => 1), click(back).then(() => -1)]);
        if (dir < 0 && i > 0) i -= 2;
      }
    }

    async function quiz(questions, prompt) {
      titleEl() && (titleEl().textContent = prompt || lesson.title);
      for (let qi = 0; qi < questions.length; qi++) {
        const q = questions[qi];
        body.innerHTML = head(prompt || 'Jom uji', `Soalan ${qi + 1} / ${questions.length}`);
        body.appendChild(ui.el('div', 'ib-say', esc(q.text)));
        const list = ui.el('div', 'ib-opts'); const hint = ui.el('div', 'ib-hint');
        body.append(list, hint);
        await new Promise((res) => {
          q.options.forEach((o, oi) => {
            const b = ui.el('button', 'ib-opt', `<span class="n">${'ABCD'[oi]}</span><span>${esc(o.label)}</span>`);
            b.onclick = async () => {
              if (o.correct) { audio.sfx('betul'); b.classList.add('sah'); hint.className = 'ib-hint sah'; hint.textContent = 'Betul!'; await sleep(550); res(); }
              else { audio.sfx('salah'); b.classList.remove('batal'); void b.offsetWidth; b.classList.add('batal'); hint.textContent = 'Cuba lagi'; }
            };
            list.appendChild(b);
          });
        });
      }
    }

    async function sort(seg) {
      titleEl() && (titleEl().textContent = seg.prompt || lesson.title);
      const cards = shuffle(seg.cards);
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        body.innerHTML = head(seg.prompt, `${i + 1} / ${cards.length}`);
        body.appendChild(ui.el('div', 'ib-bigcard', esc(c.label)));
        const bins = ui.el('div', 'ib-bins'); const hint = ui.el('div', 'ib-hint'); body.append(bins, hint);
        await new Promise((res) => {
          for (const bin of seg.bins) {
            const b = ui.el('button', 'ib-opt', `<span>${esc(bin.label)}</span>`);
            b.onclick = async () => {
              if (bin.id === c.bin) { audio.sfx('betul'); b.classList.add('sah'); hint.className = 'ib-hint sah'; hint.textContent = 'Betul!'; await sleep(550); res(); }
              else { audio.sfx('salah'); b.classList.remove('batal'); void b.offsetWidth; b.classList.add('batal'); hint.textContent = 'Cuba lagi'; }
            };
            bins.appendChild(b);
          }
        });
      }
    }

    async function order(seg) {
      titleEl() && (titleEl().textContent = seg.prompt || lesson.title);
      body.innerHTML = head(seg.prompt, 'Ketik ikut susunan yang betul');
      const list = ui.el('div', 'ib-opts'); const hint = ui.el('div', 'ib-hint'); body.append(list, hint);
      let k = 0;
      await new Promise((res) => {
        for (const item of shuffle(seg.items)) {
          const b = ui.el('button', 'ib-opt', `<span class="n">?</span><span>${esc(item)}</span>`);
          b.onclick = async () => {
            if (item === seg.items[k]) { k++; audio.sfx('betul'); b.classList.add('sah'); b.querySelector('.n').textContent = k; hint.className = 'ib-hint sah'; hint.textContent = ''; if (k === seg.items.length) { await sleep(600); res(); } }
            else { audio.sfx('salah'); b.classList.remove('batal'); void b.offsetWidth; b.classList.add('batal'); hint.className = 'ib-hint'; hint.textContent = 'Belum lagi, cuba yang lain'; }
          };
          list.appendChild(b);
        }
      });
    }

    async function finish() {
      const first = !state.get('kelas')?.[lesson.id]?.done;
      state.update('kelas', (k) => { const r = k[lesson.id] || (k[lesson.id] = { done: true, kali: 0 }); r.done = true; r.kali = (r.kali || 0) + 1; r.hari = clock.day; });
      if (first) ctx.state.addMata(MATA_PELAJARAN, 'kelas');
      bus.emit('kelas:selesai', { lessonId: lesson.id, first });   // guide step + daily tasks listen to this
      titleEl() && (titleEl().textContent = 'Pelajaran selesai!');
      audio.sfx('kad');
      body.innerHTML = '';
      const sum = ui.el('div', 'ib-sum'); body.appendChild(sum);
      sum.appendChild(ui.el('div', 'lead', esc(lesson.title)));
      sum.appendChild(ui.el('div', 'ib-badge', first ? `+${MATA_PELAJARAN} mata` : 'Ulang kaji, bagus!'));
      if (earned.length) {
        sum.appendChild(ui.el('div', 'ib-tag', 'Kad Ilmu baharu'));
        const row = ui.el('div', 'ib-cardsrow');
        for (const id of earned) { const c = cardById[id]; row.appendChild(ui.el('div', 'ib-mini', `${c.img ? `<img src="${c.img}" alt="">` : ''}<div>${esc(c.title)}</div>`)); }
        sum.appendChild(row);
      } else sum.appendChild(ui.el('p', 'small', 'Semua kad pelajaran ini sudah ada dalam Kad Ilmu kamu.'));
      const ok = ui.button('Teruskan', null, { kind: 'sah' }); body.appendChild(btnRow(ok)); await click(ok);
    }
  } finally { clock.resume('kelas'); player.unfreeze(); }
  // (the panel is closed above on success; on X it closed itself)
}

/** the picker: choose any lesson, run it, come back for another */
export async function openBoard(ctx, { speaker } = {}) {
  const { ui, state } = ctx;
  const esc = ui.esc;
  for (;;) {
    const body = ui.el('div', 'ib-flow');
    body.appendChild(ui.el('p', 'lead', 'Pilih pelajaran. Setiap pelajaran memberi Kad Ilmu.'));
    for (const v of Object.keys(VENUE)) {
      const list = LESSONS.filter((l) => l.venue === v);
      if (!list.length) continue;
      body.appendChild(ui.el('div', 'ib-sec', VENUE[v]));
      const grid = ui.el('div', 'ib-grid'); body.appendChild(grid);
      for (const l of list) {
        const done = !!state.get('kelas')?.[l.id]?.done;
        const cards = lessonCards(l), have = cards.filter((c) => ctx.kad?.has(c)).length;
        const cover = COVER[l.id];
        const b = ui.el('button', 'ib-card' + (done ? ' done' : ''), `<div class="pic">${cover ? `<img src="${cover}" alt="">` : ''}</div><div class="t">${esc(l.title)}</div><div class="s">${l.pages ? `m/s ${esc(l.pages)}` : `m/s ${l.page}`} · ${have}/${cards.length} kad${done ? ' · <span class="ok">Sudah</span>' : ''}</div>`);
        b.onclick = () => ctx.audio.sfx('klik') || body.parentElement.closePanel(l.id);
        grid.appendChild(b);
      }
    }
    const pick = await ui.panel({ title: 'Papan Pelajaran', body, wide: true, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }] });
    if (!pick) return;
    await runLesson(ctx, lessonById[pick], { speaker });
  }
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
      onUse: async () => { await ui.dialog([{ ...D.hakim_hello, voice: 'hakim_hello' }]); await openBoard(ctx); await ui.dialog([{ ...D.hakim_bye, voice: 'hakim_bye' }]); },
    });
    ctx.kelas = { openBoard: () => openBoard(ctx), runLesson: (id) => runLesson(ctx, lessonById[id]), lessons: LESSONS };
  },
  update(dt, ctx) { ctx.__kelasUpdate?.(dt); },
};
