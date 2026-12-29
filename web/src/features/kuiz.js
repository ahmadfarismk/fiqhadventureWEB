// Kuiz Perpustakaan (port of KuizConfig / KuizBank / KuizService). A round = 5 MCQ + 2 Eja (spelling tiles, NO text input) + 1 Padan (match).
// Score = questions right at the FIRST try. A wrong reply is only "Cuba lagi". Reward is mata only, never Syiling (red line 3),
// fixed (red line 2): +1 per first-try right, +5 for a full round, once per bab per real day. Questions are the book's (each carries its m/s).
import './kelas.css';
import { BAB, BANK, ROUND, EJA_DECOYS, EJA_HINT_AFTER, MATA_BETUL, MATA_PENUH } from '../data/ibadah/kuiz.js';
import { react } from '../ui/learn.js';
import { D } from '../data/ibadah/dialog.js';

const ABORT = Symbol('abort');
const ABJAD = 'ABCDEFGHIJKLMNOPRSTUWY'; // decoys: common Malay letters
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const bintang = (betul, jumlah) => { const f = betul / Math.max(jumlah, 1); return f >= 1 ? 3 : f >= 0.75 ? 2 : f >= 0.5 ? 1 : 0; };
const today = () => new Date().toDateString();

const pool = (bab, kind) => Object.entries(BANK).filter(([id]) => bab === 'campuran' || id === bab).flatMap(([, b]) => b[kind] || []);
/** n distinct items; `key` skips a second item with the same answer */
function draw(list, n, key) {
  const out = [], seen = new Set();
  for (const it of shuffle(list)) { if (out.length >= n) break; const k = key?.(it); if (k && seen.has(k)) continue; if (k) seen.add(k); out.push(it); }
  return out;
}
function buildRound(bab) {
  const items = [
    ...draw(pool(bab, 'mcq'), ROUND.mcq, (i) => i[0]).map((it) => ({ jenis: 'mcq', it })),
    ...draw(pool(bab, 'eja'), ROUND.eja, (i) => i[1]).map((it) => ({ jenis: 'eja', it })),
    ...draw(pool(bab, 'padan'), ROUND.padan).map((it) => ({ jenis: 'padan', it })),
  ];
  return shuffle(items);
}

export default {
  id: 'kuiz', order: 56,
  init(ctx) {
    const { ui, state, bus, clock, audio, interact, player, anchors } = ctx;
    const esc = ui.esc;
    const rec = (id) => state.get('kuiz')?.[id] || {};

    async function picker() {
      const body = ui.el('div', 'ib-flow');
      body.appendChild(ui.el('p', 'lead', 'Pilih bab. Setiap bab ada soalan daripada buku.'));
      const grid = ui.el('div', 'ib-grid'); body.appendChild(grid);
      for (const b of BAB) {
        const r = rec(b.id);
        const star = r.bintang ? '★'.repeat(r.bintang) + '☆'.repeat(3 - r.bintang) : 'belum main';
        const c = ui.el('button', 'ib-card' + (r.kali ? ' done' : ''), `<div class="t">${esc(b.nama)}</div><div class="s">m/s ${esc(b.ms)} · ${star}</div>`);
        c.onclick = () => { audio.sfx('klik'); body.parentElement.closePanel(b.id); };
        grid.appendChild(c);
      }
      return ui.panel({ title: 'Kuiz Perpustakaan', body, wide: true, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }] });
    }

    async function round(babId) {
      const bab = BAB.find((b) => b.id === babId);
      const items = buildRound(babId);
      const body = ui.el('div', 'ib-flow');
      const pr = ui.panel({ title: bab.nama, body, buttons: [], wide: true, closable: true });
      const aborted = pr.then(() => ABORT);
      const race = (p) => Promise.race([p, aborted]).then((v) => { if (v === ABORT) throw ABORT; return v; });
      let betul = 0;
      try {
        for (let i = 0; i < items.length; i++) {
          const { jenis, it } = items[i];
          body.innerHTML = `<div class="ib-head"><span class="ib-who">Kak Sofia</span><span class="ib-tag">${jenis === 'mcq' ? 'Pilih jawapan' : jenis === 'eja' ? 'Eja jawapan' : 'Padankan'}</span><span class="ib-prog">Soalan ${i + 1} / ${items.length}</span></div>`;
          const first = await race(jenis === 'mcq' ? mcq(body, it) : jenis === 'eja' ? eja(body, it) : padan(body, it));
          if (first) betul++;
          await race(sleep(350));
        }
        const res = finish(babId, betul, items.length);
        body.innerHTML = '';
        const sum = ui.el('div', 'ib-sum'); body.appendChild(sum);
        audio.sfx('kad');
        sum.appendChild(ui.el('div', 'lead', esc(bab.nama)));
        sum.appendChild(ui.el('div', 'ib-stars', '★'.repeat(res.bintang) + '☆'.repeat(3 - res.bintang)));
        sum.appendChild(ui.el('div', 'lead', `${betul} / ${items.length} betul pada cubaan pertama`));
        sum.appendChild(ui.el('div', 'ib-badge', res.mata ? `+${res.mata} mata` : 'Latihan'));
        if (res.sudah) sum.appendChild(ui.el('p', 'small', 'Mata bab ini sudah diambil hari ini. Cuba bab lain atau datang esok!'));
        if (res.baru) { sum.appendChild(ui.el('p', 'small', 'Rekod terbaik baharu!')); audio.voice('reaksi.rekod', 'Rekod baharu! Kamu makin pandai.'); }
        const ok = ui.button('Teruskan', () => body.parentElement.closePanel(true), { kind: 'sah' });
        const row = ui.el('div', 'ib-row'); row.appendChild(ok); body.appendChild(row);
        await pr;
        return true;
      } catch (e) { if (e !== ABORT) throw e; return false; }
    }

    // ── question kinds; each resolves true when answered right at the FIRST try ────────────────
    function mcq(body, it) {
      const [soalan, betulTeks, s1, s2, ms] = it;
      body.appendChild(ui.el('div', 'ib-say', esc(soalan)));
      if (ms) body.appendChild(ui.el('div', 'ib-extra', `m/s ${esc(ms)}`));
      const list = ui.el('div', 'ib-opts'); const hint = ui.el('div', 'ib-hint'); body.append(list, hint);
      let pertama = null;
      return new Promise((res) => {
        shuffle([[betulTeks, true], [s1], [s2]]).forEach(([t, ok], oi) => {
          const b = ui.el('button', 'ib-opt', `<span class="n">${'ABC'[oi]}</span><span>${esc(t)}</span>`);
          b.onclick = async () => {
            if (pertama === null) pertama = !!ok;
            if (ok) { audio.sfx('betul'); b.classList.add('sah'); hint.className = 'ib-hint sah'; hint.textContent = react(ctx, true); await sleep(900); res(pertama); }
            else { audio.sfx('salah'); b.classList.remove('batal'); void b.offsetWidth; b.classList.add('batal'); hint.textContent = react(ctx, false); }
          };
          list.appendChild(b);
        });
      });
    }

    function eja(body, it) {
      const [petunjuk, jawapan, ms] = it;
      const word = jawapan.toUpperCase().replace(/[^A-Z]/g, '');
      const tiles = shuffle([...word, ...Array.from({ length: EJA_DECOYS }, () => ABJAD[Math.floor(Math.random() * ABJAD.length)])]);
      body.appendChild(ui.el('div', 'ib-say', esc(petunjuk)));
      if (ms) body.appendChild(ui.el('div', 'ib-extra', `m/s ${esc(ms)}`));
      const slots = ui.el('div', 'ib-slots'); const tray = ui.el('div', 'ib-tiles'); const hint = ui.el('div', 'ib-hint');
      const undo = ui.button('Padam', null, { kind: 'ghost' });
      body.append(slots, tray, hint, ui.el('div', 'ib-row')); body.lastChild.appendChild(undo);
      let typed = [], salah = 0, pertama = null, hintN = 0;
      const btns = tiles.map((h) => { const b = ui.el('button', 'ib-tile', h); tray.appendChild(b); return b; });
      const draw = () => {
        slots.innerHTML = '';
        for (let k = 0; k < word.length; k++) {
          const ch = typed[k] != null ? tiles[typed[k]] : k < hintN ? word[k] : '';
          slots.appendChild(ui.el('div', 'ib-slot' + (typed[k] != null ? ' fill' : k < hintN ? ' hint' : ''), ch));
        }
      };
      draw();
      return new Promise((res) => {
        undo.onclick = () => { const i = typed.pop(); if (i != null) btns[i].classList.remove('used'); draw(); };
        const add = (i) => {
          if (typed.length >= word.length) return;
          typed.push(i); btns[i].classList.add('used'); audio.sfx('klik'); draw();
          if (typed.length < word.length) return;
          const said = typed.map((k) => tiles[k]).join('');
          if (pertama === null) pertama = said === word;
          if (said === word) { audio.sfx('betul'); hint.className = 'ib-hint sah'; hint.textContent = react(ctx, true); setTimeout(() => res(pertama), 600); return; }
          salah++; audio.sfx('salah'); hint.className = 'ib-hint'; hint.textContent = react(ctx, false);
          if (salah >= EJA_HINT_AFTER) hintN = Math.min(salah - EJA_HINT_AFTER + 1, word.length - 1);
          setTimeout(() => { typed = []; btns.forEach((b) => b.classList.remove('used')); draw(); }, 500);
        };
        btns.forEach((b, i) => { b.onclick = () => add(i); });
      });
    }

    function padan(body, it) {
      const [tajuk, ms, ...pairs] = it;
      body.appendChild(ui.el('div', 'ib-say', esc(`${tajuk}: padankan kiri dengan kanan`)));
      if (ms) body.appendChild(ui.el('div', 'ib-extra', `m/s ${esc(ms)}`));
      const cols = ui.el('div', 'ib-cols'); const L = ui.el('div', 'ib-opts'); const R = ui.el('div', 'ib-opts'); cols.append(L, R);
      const hint = ui.el('div', 'ib-hint'); body.append(cols, hint);
      let sel = null, salah = 0, done = 0;
      return new Promise((res) => {
        const mk = (box, text, p, side) => {
          const b = ui.el('button', 'ib-opt', `<span>${esc(text)}</span>`); box.appendChild(b);
          b.onclick = () => {
            if (b.classList.contains('sah')) return;
            if (side === 'k') { [...L.children].forEach((x) => x.classList.remove('pick')); sel = { p, b }; b.classList.add('pick'); audio.sfx('klik'); return; }
            if (!sel) { hint.textContent = 'Pilih yang kiri dahulu'; return; }
            if (sel.p === p) { audio.sfx('betul'); sel.b.classList.remove('pick'); sel.b.classList.add('sah'); b.classList.add('sah'); sel = null; hint.textContent = ''; if (++done === pairs.length) setTimeout(() => res(salah === 0), 600); }
            else { salah++; audio.sfx('salah'); b.classList.remove('batal'); void b.offsetWidth; b.classList.add('batal'); hint.textContent = react(ctx, false); }
          };
        };
        shuffle(pairs.map((p, i) => [p[0], i])).forEach(([t, i]) => mk(L, t, i, 'k'));
        shuffle(pairs.map((p, i) => [p[1], i])).forEach(([t, i]) => mk(R, t, i, 'n'));
      });
    }

    /** points once per bab per real day; record the best (KuizService.tamat) */
    function finish(babId, betul, jumlah) {
      const r = { ...rec(babId) };
      const sudah = r.hari === today();
      let mata = 0;
      if (!sudah) { mata = betul * MATA_BETUL + (betul === jumlah ? MATA_PENUH : 0); r.hari = today(); }
      const baru = betul > (r.best ?? -1), b = bintang(betul, jumlah);
      r.best = Math.max(r.best || 0, betul); r.bintang = Math.max(r.bintang || 0, b); r.kali = (r.kali || 0) + 1;
      state.update('kuiz', (k) => { k[babId] = r; });
      if (mata > 0) state.addMata(mata, 'kuiz');
      bus.emit('kuiz:selesai', { bab: babId, betul, jumlah, bintang: b, mata });
      return { bintang: b, mata, sudah, baru };
    }

    async function play() {
      clock.pause('kuiz'); player.freeze(); player.setSeated(true);
      try {
        for (;;) { const bab = await picker(); if (!bab) break; await round(bab); }
      } finally { player.setSeated(false); player.unfreeze(); clock.resume('kuiz'); }
    }

    const P = anchors.POINTS.pustakaKaunter;
    const npc = { done: false };
    const spawn = () => {
      if (npc.done || !ctx.world.npc) return;
      try { ctx.world.npc({ id: 'sofia', at: [P[0] - 2.5, P[1] + 1.5], face: 0, name: 'Kak Sofia', role: 'pustakawan', look: { baju: 0x7a3f6e, seluar: 0x24324a, tudung: 0xf4efe4 } }); npc.done = true; } catch (e) { console.warn('[kuiz] npc', e); }
    };
    spawn(); bus.on('game:start', spawn);
    let acc = 0; ctx.__kuizUpdate = (dt) => { if (!npc.done && (acc += dt) > 1) { acc = 0; spawn(); } };

    interact.add({
      id: 'kuiz_kaunter', at: P, radius: 3.2, label: 'Kuiz Perpustakaan',
      onUse: async () => {
        await ui.dialog([{ ...D.sofia_hello, voice: 'sofia_hello' }]);
        for (;;) {
          const opts = ['Main Kuiz', 'Kamus Ibadah', 'Tutup'];
          const i = await ui.choice('Perpustakaan', 'Apa kamu mahu buat?', opts);
          if (i === 0) await play();
          else if (i === 1 && ctx.kamus) await ctx.kamus.open();
          else break;
        }
        await ui.dialog([{ ...D.sofia_bye, voice: 'sofia_bye' }]);
      },
    });
    ctx.kuiz = { play };
  },
  update(dt, ctx) { ctx.__kuizUpdate?.(dt); },
};
