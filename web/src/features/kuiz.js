// Kuiz Perpustakaan (port of KuizConfig / KuizBank / KuizService). A round = 5 MCQ + 2 Eja (spelling tiles, NO text input) + 1 Padan (match).
// It is played in the back hall of the library: books on stands to fetch and hand in, big pages to stand on, books to put on the right stand, letter blocks.
// Score and stars = questions right at the FIRST try; right at the second try earns about half the mata. A wrong reply is only "Cuba lagi", a short think pause, and the question comes back once after the round. Reward is mata only, never Syiling (red line 3),
// fixed (red line 2): +1 per first-try right, +5 for a full round, once per bab per real day. Questions are the book's (each carries its m/s).
import './kelas.css';
import './kuiz.css';
import '../avatar/pose-ibadah.js';
import { BAB, BANK, ROUND, EJA_DECOYS, EJA_HINT_AFTER, MATA_BETUL, MATA_PENUH } from '../data/ibadah/kuiz.js';
import { react, dragTo } from '../ui/learn.js';
import { fikir, lantai, lekat, jajar } from '../ui/gesture.js';
import { Batch } from '../world/util.js';
import { lit } from '../world/mats.js';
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

// the back hall behind the counter: the camera looks in from the south, the trolley (z -38.7) is where books are handed in
const HALL = { x0: 60, x1: 68, z0: -43.7, z1: -39.35 }, MEJA = [64, -39.45], TROLI_Y = 0.945;
const TEMPAT = { 3: [[61.2, -42], [64, -42.7], [66.8, -42]], 4: [[60.9, -41.5], [62.9, -42.7], [65.1, -42.7], [67.1, -41.5]] };
const WARNA = [0x2c6bd6, 0xe0803c, 0x8a4fd3, 0x1f8a8a], css = (n) => '#' + n.toString(16).padStart(6, '0');

export default {
  id: 'kuiz', order: 56,
  init(ctx) {
    const { ui, state, bus, clock, audio, interact, player, anchors, THREE, scene, camera, world } = ctx;
    const esc = ui.esc, { el } = ui;
    const rec = (id) => state.get('kuiz')?.[id] || {};
    let S = null;   // the stage while a quiz is open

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

    // ── the stage ──────────────────────────────────────────────────────────────
    function pentas() {
      const g = new THREE.Group(), mat = lit(), y0 = world.groundAt(MEJA[0], MEJA[1]); scene.add(g);
      const b = new Batch({ chunk: false }), geo = {}; // one lectern: foot, post, sloping top with a ledge
      b.box(0x6b4a2f, 0, 0.04, 0, 0.6, 0.07, 0.46); b.box(0x8a5a33, 0, 0.11, -0.02, 0.13, 0.68, 0.13); b.slab(0xb9804a, [0, 0.76, 0.25], [0, 0.97, -0.21], 0.74, 0.05); b.box(0x8a5a33, 0, 0.75, 0.27, 0.74, 0.08, 0.05); geo.rak = b.merged();
      b.box(0xffffff, 0, 0.05, 0, 1.75, 0.02, 1.25, 0, 0); b.box(0xfff6de, 0, 0.075, 0, 1.6, 0.012, 1.1, 0, 0); for (let i = 0; i < 5; i++) b.box(0xd9cba8, 0, 0.09, -0.36 + i * 0.18, 1.2, 0.006, 0.035, 0, 0); geo.helai = b.merged();
      b.box(0xffffff, 0, 0, 0, 0.12, 0.36, 0.26, 0, 0); b.box(0xf4e8c8, 0, 0.27, 0.132, 0.12, 0.04, 0.006, 0, 0); geo.tegak = b.merged();
      const raks = new THREE.InstancedMesh(geo.rak, mat, 4); raks.castShadow = raks.receiveShadow = true; raks.count = 0; raks.frustumCulled = false; g.add(raks);
      const siap = new THREE.InstancedMesh(geo.tegak, mat, 8); siap.count = 0; siap.castShadow = true; siap.frustumCulled = false; g.add(siap); // one book on the trolley for every question done
      const books = WARNA.map((c) => { b.box(c, 0, 0, 0, 0.36, 0.022, 0.44, 0, 0); b.box(c, 0, 0.066, 0, 0.36, 0.022, 0.44, 0, 0); b.box(0xf6f1e4, 0.008, 0.02, 0, 0.33, 0.048, 0.42, 0, 0); b.box(c, -0.172, 0.01, 0, 0.018, 0.07, 0.44, 0, 0); b.box(0xfff0c8, 0, 0.087, -0.06, 0.2, 0.004, 0.1, 0, 0); const m = new THREE.Mesh(b.merged(), mat); m.castShadow = true; m.visible = false; g.add(m); return m; });
      const helai = WARNA.map((c) => { const m = new THREE.Mesh(geo.helai, lit({ color: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.35) })); m.receiveShadow = true; m.visible = false; g.add(m); return m; });
      const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q0 = new THREE.Quaternion(), tws = new Set(); let t = 0, next = null, walkId = 0, auto = false, near = -1, mode = '', items = [], raksK = 0, armed = [], dwell = 0;

      const ov = el('div', 'kz', '<div class="kz-papan"><div class="kz-atas"></div><div class="kz-soal"></div></div><div class="kz-labs"></div><div class="kz-bawah"><div class="kz-hint" aria-live="polite"></div></div>'), $ = (s) => ov.querySelector(s), papan = $('.kz-papan'), labs = $('.kz-labs'), bawah = $('.kz-bawah'), hint = $('.kz-hint');
      let quit; const aborted = new Promise((r) => { quit = () => r(ABORT); }), race = (p) => Promise.race([p, aborted]).then((v) => { if (v === ABORT) throw ABORT; return v; });
      const x = el('button', 'panel-x', '✕'); x.setAttribute('aria-label', 'Berhenti'); x.onclick = () => { audio.sfx('klik'); quit(); }; papan.appendChild(x); document.getElementById('ui').appendChild(ov);
      const wait = (s) => race(new Promise((r) => { let k = 0; const f = (dt) => { if ((k += dt) >= s) { tws.delete(f); r(); } }; tws.add(f); }));
      const tween = (s, fn) => new Promise((r) => { let k = 0; const f = (dt) => { k = Math.min(1, k + dt / s); fn(k * k * (3 - 2 * k)); if (k === 1) { tws.delete(f); r(); } }; tws.add(f); });
      const emit = (e) => { const f = next; if (f) { next = null; f(e); } };
      const front = (i) => (i < 0 ? MEJA : mode === 'helai' ? items[i].p : [items[i].p[0], items[i].p[1] + 0.88]);
      const reach = (i) => { const [a, c] = front(i), p = player.position; return Math.hypot(p.x - a, p.z - c); };
      /** walk to answer i (-1 = the trolley); on arrival it is used */
      async function pergi(i) {
        const my = ++walkId, [a, c] = front(i); if (mode === 'helai') { armed[i] = true; dwell = 0; } auto = true; if (reach(i) > 0.3) await player.walkTo(a, c, 5.4); if (my !== walkId) return; auto = false;
        if (reach(i) < 0.6 && mode === 'rak') emit(i);
      }
      const meja = el('button', 'kz-lab kz-meja hidden', '<span class="k">E</span><span>Serah buku</span>'); meja.onclick = () => pergi(-1); labs.appendChild(meja); const mejaV = new THREE.Vector3(MEJA[0] + 1.05, y0 + 0.62, MEJA[1] + 0.7);
      const place = (m, i, k = 1) => { const [a, c] = items[i].p; m.position.set(a, y0 + 0.9, c + 0.01); m.rotation.set(0.45, 0, 0); m.scale.setScalar(k); m.visible = k > 0.01; };
      const fail = (i) => { const l = items[i].lab; l.classList.add('tutup'); l.disabled = true; };
      const key = (e) => {
        if (e.code === 'KeyP' || e.code === 'KeyM') return e.stopImmediatePropagation(); if (e.code === 'Escape') { e.stopImmediatePropagation(); if (document.querySelector('.modal-back:not(.gone)')) ui.escape(); else quit(); return; }
        if (ui.host || document.querySelector('.modal-back:not(.gone)') || e.repeat) return; if (e.code === 'Space' && !/BUTTON/.test(e.target.tagName)) e.preventDefault();
        if (e.code === 'KeyE' || (e.code === 'Space' && !/BUTTON/.test(e.target.tagName))) { if (mode === 'rak' && near > -2) emit(near); } else if (/^Digit[1-4]$/.test(e.code) && items[+e.code[5] - 1] && !items[+e.code[5] - 1].lab.disabled) pergi(+e.code[5] - 1);
      }, tap = (e) => { if (!items.length || e.button) return; const p = lantai(e, camera, y0); if (!p) return; const i = items.findIndex((o) => !o.lab.disabled && Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < 0.95); if (i >= 0) return pergi(i); if (!meja.classList.contains('hidden') && p[1] > -39.6) return pergi(-1); walkId++; auto = true; player.walkTo(Math.max(HALL.x0, Math.min(HALL.x1, p[0])), Math.max(HALL.z0, Math.min(HALL.z1, p[1])), 5.4).then(() => { auto = false; }); };
      addEventListener('keydown', key, true); const canvas = ctx.renderer.domElement; canvas.addEventListener('click', tap);

      const sofia = world.getNpc?.('sofia'), was = [player.position.x, player.position.z, player.root.rotation.y, player.camera.yaw, player.camera.pitch], sWas = sofia && [sofia.root.position.x, sofia.root.position.z, sofia.root.rotation.y];
      sofia?.stop(); if (sofia) { sofia.root.position.x = 66.9; sofia.root.position.z = -39.5; sofia.setFace(-1.9); }
      world.labels(false); player.teleport(MEJA[0], MEJA[1] - 0.5, 0); player.cameraFocus({ x: 64, y: 1, z: -41.5 }, 6, 0.4, 0); player.camera.yaw = 0; player.snap(); ui.block(true); ctx.input.enabled = true;

      return {
        race, wait, tween, tws, get items() { return items; }, ov, hint, labs, bawah, meja, books, fail, sofia, y0,
        say(t, ok) { hint.textContent = t; hint.classList.toggle('sah', !!ok); },
        soal(tag, prog, html) { $('.kz-atas').innerHTML = `<b>Kak Sofia</b><span>${tag}</span><i>${prog}</i>`; const s = $('.kz-soal'), n = s.cloneNode(false); n.innerHTML = html; s.replaceWith(n); },
        next: () => race(new Promise((r) => { next = r; })),
        /** put answers up: kind 'rak' (stands) or 'helai' (pages on the floor). withBooks: a book lies on every stand */
        async pasang(kind, texts, withBooks = true) {
          mode = kind; ov.classList.toggle('empat', texts.length === 4); armed = []; dwell = 0; near = -2;
          items = texts.map((tx, i) => { const lab = el('button', 'kz-lab', `<span class="k">${kind === 'rak' ? 'E' : i + 1}</span><span>${esc(tx)}</span>`); lab.style.setProperty('--c', withBooks ? css(WARNA[i]) : '#8a5a33'); lab.onclick = () => pergi(i); labs.appendChild(lab); const p = TEMPAT[texts.length][i]; return { p, lab, v: new THREE.Vector3(p[0], y0 + (kind === 'rak' ? 1.28 : 0), p[1] + (kind === 'rak' ? -0.1 : 1.5)) }; });
          audio.sfx('buka'); await race(tween(0.35, (k) => { raksK = k; items.forEach((o, i) => { if (kind === 'helai') { const h = helai[i]; h.visible = true; h.position.set(o.p[0], y0 + (1 - k) * 0.6, o.p[1]); h.scale.setScalar(Math.max(0.01, k)); } else if (withBooks) place(books[i], i, k); }); }));
        },
        async kemas() { meja.classList.add('hidden'); const k0 = mode; for (const o of items) o.lab.remove(); const n = items.length; if (n) await tween(0.25, (k) => { raksK = 1 - k; if (k0 === 'helai') helai.forEach((h, i) => { if (i < n) h.scale.setScalar(Math.max(0.01, 1 - k)); }); else books.forEach((m) => { if (m.visible) m.scale.setScalar(Math.max(0.01, 1 - k)); }); }); for (const m of [...books, ...helai]) m.visible = false; items = []; mode = ''; raks.count = 0; },
        /** the hands go to the thing, `at` happens on contact */
        async tangan(anim, at) { player.velocity.set(0, 0, 0); player.holdAnim(anim); await wait(0.26); at(); await wait(0.16); player.releaseAnim(); },
        hadap(i) { const [a, c] = i < 0 ? [MEJA[0], MEJA[1] + 2] : items[i].p; const to = Math.atan2(a - player.position.x, c - player.position.z), from = player.root.rotation.y, d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); tween(0.16, (k) => { player.root.rotation.y = from + d * k; }); },
        letak: (m, i) => place(m, i),
        /** the book glides back from the trolley to its stand */
        pulang(i) { const m = books[i], [a, c] = items[i].p, p = player.position, x0 = p.x, z0 = p.z; m.visible = true; m.scale.setScalar(1); return tween(0.55, (k) => { m.position.set(x0 + (a - x0) * k, y0 + 0.75 + 0.15 * k + Math.sin(k * Math.PI) * 0.8, z0 + (c + 0.01 - z0) * k); m.rotation.set(0.45 * k, (1 - k) * 2, 0); }); },
        siap(n) { siap.count = n; for (let i = 0; i < n; i++) { siap.setMatrixAt(i, m4.makeTranslation(MEJA[0] - 1.5 + i * 0.16, y0 + TROLI_Y, -38.72)); siap.setColorAt(i, new THREE.Color(WARNA[i % 4])); } siap.instanceMatrix.needsUpdate = true; if (siap.instanceColor) siap.instanceColor.needsUpdate = true; },
        // every frame
        tick(dt) {
          t += dt; for (const f of [...tws]) f(dt); const p = player.position, cam = player.camera; cam.yaw = 0;
          if (auto && (ctx.input.move.x || ctx.input.move.z)) { walkId++; auto = false; player.stopWalk(); }
          if (mode === 'rak') for (const o of items) { const dx = p.x - o.p[0], dz = p.z - o.p[1], d = Math.hypot(dx, dz); if (d < 0.66 && d > 1e-3) { p.x = o.p[0] + dx / d * 0.66; p.z = o.p[1] + dz / d * 0.66; } }
          p.x = Math.max(HALL.x0, Math.min(HALL.x1, p.x)); p.z = Math.max(HALL.z0, Math.min(HALL.z1, p.z));
          if (mode === 'rak') { raks.count = items.length; items.forEach((o, i) => raks.setMatrixAt(i, m4.compose(v3.set(o.p[0], y0, o.p[1]), q0, new THREE.Vector3(1, Math.max(0.01, raksK), 1)))); raks.instanceMatrix.needsUpdate = true; }
          const top = papan.offsetTop + papan.offsetHeight + 6; camera.updateMatrixWorld(); let best = -2, bd = 1.05;
          if (items.length) jajar(items.map((o) => o.lab), items.map((o) => o.v), camera, top); items.forEach((o, i) => { if (!o.lab.disabled) { const d = reach(i); if (d < bd) { bd = d; best = i; } } }); const serah = !meja.classList.contains('hidden'); if (serah) { lekat(meja, mejaV, camera, top); if (reach(-1) < bd) best = -1; }
          if (best !== near) { near = best; items.forEach((o, i) => o.lab.classList.toggle('dekat', i === near && mode === 'rak')); meja.classList.toggle('dekat', near === -1); }
          if (mode === 'helai') { let on = -1; items.forEach((o, i) => { const inn = Math.abs(p.x - o.p[0]) < 0.8 && Math.abs(p.z - o.p[1]) < 0.58; if (!inn) armed[i] = true; else if (armed[i] && !o.lab.disabled && next) on = i; helai[i].position.y = y0 - (inn ? 0.012 : 0); });
            dwell = on < 0 || player.velocity.length() > 1.4 ? 0 : dwell + dt / 1; items.forEach((o, i) => o.lab.style.setProperty('--p', i === on ? Math.min(1, dwell) : 0)); if (dwell >= 1) { dwell = 0; emit(on); } }
          if (sofia && !sofia.waveT) sofia.lookAt(p.x, p.z);
        },
        buang() {
          removeEventListener('keydown', key, true); canvas.removeEventListener('click', tap); player.stopWalk(); player.releaseAnim(); player.avatar.work(''); player.cameraRelease(); world.labels(true); ov.remove(); g.removeFromParent(); g.traverse((m) => m.geometry?.dispose()); mat.dispose(); helai.forEach((h) => h.material.dispose()); raks.dispose(); siap.dispose();
          player.teleport(...was.slice(0, 2)); player.root.rotation.y = was[2]; player.camera.yaw = was[3]; player.camera.pitch = was[4]; player.snap(); if (sofia) { sofia.root.position.x = sWas[0]; sofia.root.position.z = sWas[1]; sofia.setFace(sWas[2]); } ui.block(false);
        },
      };
    }

    // ── one round ──────────────────────────────────────────────────────────────
    async function round(babId) {
      const bab = BAB.find((b) => b.id === babId), items = buildRound(babId), silap = []; let betul = 0, kedua = 0, n = 0, res = null;
      const main = async ({ jenis, it, lain }, tag, prog) => { try { return await ({ mcq: lain ? helai : rak, eja, padan })[jenis](it, tag, prog); } finally { await S?.kemas(); } };
      items.filter((q) => q.jenis === 'mcq').forEach((q, i) => { q.lain = i % 2 === 1; });   // fetch a book, then stand on a page, and so on
      try {
        S.siap(0);
        for (const q of items) { const ok = await main(q, null, `Soalan ${n + 1} / ${items.length}`); if (ok === true) betul++; else { if (ok === 2) kedua++; silap.push(q); } S.siap(++n); await S.wait(0.2); }
        res = finish(babId, betul, items.length, kedua);   // recorded now: leaving during the second look loses nothing
        for (const [i, q] of silap.entries()) await main({ ...q, lain: !q.lain }, 'Soalan ini kembali', `Sekali lagi ${i + 1} / ${silap.length}`);
      } catch (e) { if (e !== ABORT) throw e; if (!res) return false; }
      const body = el('div', 'ib-flow'), sum = el('div', 'ib-sum'); body.appendChild(sum);
      audio.sfx('kad'); if (res.bintang === 3) world.fx?.confetti(player.position);
      sum.append(el('div', 'lead', esc(bab.nama)), el('div', 'ib-stars', '★'.repeat(res.bintang) + '☆'.repeat(3 - res.bintang)), el('div', 'lead', `${betul} / ${items.length} betul pada cubaan pertama`), el('div', 'ib-badge', res.mata ? `+${res.mata} mata` : 'Latihan'));
      if (kedua) sum.insertBefore(el('p', 'small', `${kedua} betul pada cubaan kedua`), sum.lastChild);
      if (res.sudah) sum.appendChild(el('p', 'small', 'Mata bab ini sudah diambil hari ini. Cuba bab lain atau datang esok!'));
      if (res.baru) { sum.appendChild(el('p', 'small', 'Rekod terbaik baharu!')); audio.voice('reaksi.rekod', 'Rekod baharu! Kamu makin pandai.'); }
      if (silap.length) { const r = el('div', 'kz-ulang', '<div class="ib-sec">Baca sekali lagi</div>'); for (const { jenis, it } of silap) r.appendChild(el('div', '', jenis === 'padan' ? it.slice(2).map(([a, b]) => `${esc(a)}<b>${esc(b)}</b>`).join('') : `${esc(it[0])}<b>${esc(it[1])}</b>`)); sum.appendChild(r); }
      await ui.panel({ title: 'Kuiz Perpustakaan', body, buttons: [{ label: 'Teruskan', value: true, kind: 'sah' }] }); ctx.input.enabled = true;
      return true;
    }

    // ── question kinds; each resolves true when answered right at the FIRST try ────────────────
    const tajuk = (soalan, ms) => `${esc(soalan)}${ms ? ` <span class="ib-extra">m/s ${esc(ms)}</span>` : ''}`;
    const susun = ([, betulTeks, s1, s2]) => shuffle([[betulTeks, true], [s1], [s2]]);
    async function salah(i, ms, kali) { audio.sfx('salah'); S.fail(i); S.say(kali > 1 && ms ? `Petunjuk: muka surat ${ms} dalam buku.` : react(ctx, false)); await S.race(fikir(S.labs)); }
    async function tepat(it) { audio.sfx('betul'); S.say(react(ctx, true), true); S.sofia?.wave(1.2); S.soal('Betul', '', `${esc(it[0])}<small>${esc(it[1])}</small>`); player.emote('sorak', 0.8); await S.wait(1.6); }

    /** fetch the right book and hand it in at the trolley; another book may still be taken instead */
    async function rak(it, tag, prog) {
      const o = susun(it), ms = it[4]; let pegang = -1, pertama = null, kali = 0;
      S.soal(tag ?? 'Cari buku jawapan', prog, tajuk(it[0], ms)); S.say('Pergi ke buku yang betul dan ambil.'); await S.pasang('rak', o.map(([t]) => t));
      const lepas = () => { player.avatar.work(''); };
      for (;;) {
        const i = await S.next();
        if (i >= 0 && i !== pegang) {
          S.hadap(i); const lama = pegang; await S.tangan('ambil_buku', () => { S.books[i].visible = false; player.avatar.work('carry', WARNA[i]); audio.sfx('buka'); if (lama >= 0) S.pulang(lama); }); pegang = i;
          S.items.forEach((q, k) => q.lab.classList.toggle('pegang', k === i)); S.meja.classList.remove('hidden'); S.say('Sudah pasti? Serah buku ini di troli, atau ambil buku lain.');
        } else if (i === -1 && pegang >= 0) {
          const k = pegang, ok = !!o[k][1]; pertama ??= ok; S.hadap(-1); await S.tangan('letak_buku', () => { lepas(); if (!ok) S.pulang(k); }); pegang = -1; S.meja.classList.add('hidden'); S.items[k].lab.classList.remove('pegang');
          if (ok) { S.items[k].lab.classList.add('sah'); await tepat(it); return pertama || (kali === 1 && 2); }
          await salah(k, ms, ++kali);
        }
      }
    }

    /** big pages on the floor: stand still on the right one */
    async function helai(it, tag, prog) {
      const o = susun(it), ms = it[4]; let pertama = null, kali = 0;
      S.soal(tag ?? 'Berdiri di halaman yang betul', prog, tajuk(it[0], ms)); S.say('Berdiri di atas halaman jawapan kamu.'); await S.pasang('helai', o.map(([t]) => t));
      for (;;) {
        const i = await S.next(), ok = !!o[i][1]; pertama ??= ok;
        if (ok) { S.items[i].lab.classList.add('sah'); await tepat(it); return pertama || (kali === 1 && 2); }
        await salah(i, ms, ++kali);
      }
    }

    /** a pile of books in the arms: each goes to the stand it belongs to */
    async function padan(it, tag, prog) {
      const [nama, ms, ...pairs] = it, L = shuffle(pairs.map((p, i) => [p[0], i])); let pile = shuffle(pairs.map((p, i) => [p[1], i])), jumlah = 0, kali = 0;
      const kad = el('div', 'kz-buku'), txt = el('div'), tukar = ui.button('Tukar buku', () => { pile = [...pile.slice(1), pile[0]]; kali = 0; tunjuk(); }, { kind: 'ghost' }); kad.append(txt, tukar);
      const tunjuk = () => {
        S.items.forEach((q) => q.lab.classList.remove('tunjuk')); if (!pile.length) { kad.remove(); player.avatar.work(''); return; }
        const c = WARNA[pile[0][1]]; kad.style.setProperty('--c', css(c)); txt.innerHTML = `<small>Buku di tangan</small>${esc(pile[0][0])}`; tukar.style.display = pile.length > 1 ? '' : 'none'; player.avatar.work('carry', c);
        pile.slice(1).forEach(([, k], n) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.065, 0.37), new THREE.MeshLambertMaterial({ color: WARNA[k] })); m.position.set(0.01 * (n % 2 ? 1 : -1), -0.07 * (n + 1), 0); player.avatar.prop.add(m); });
      };
      S.soal(tag ?? 'Padankan', prog, `${esc(nama)}: padankan buku dengan tempatnya${ms ? ` <span class="ib-extra">m/s ${esc(ms)}</span>` : ''}`); S.say('Letak buku di tangan pada tempat yang sepadan.'); await S.pasang('rak', L.map(([t]) => t), false); S.bawah.prepend(kad); tunjuk();
      try {
        while (pile.length) {
          const i = await S.next(); if (i < 0) continue; const [teks, k] = pile[0], ok = L[i][1] === k; S.hadap(i);
          if (ok) { await S.tangan('ambil_buku', () => { S.letak(S.books[k], i); pile.shift(); tunjuk(); }); kali = 0; audio.sfx('betul'); const q = S.items[i].lab; q.disabled = true; q.classList.remove('tunjuk'); q.classList.add('sah'); q.lastChild.innerHTML = `${esc(L[i][0])}<small>${esc(teks)}</small>`; S.say(pile.length ? 'Ya, itu tempatnya. Buku seterusnya.' : react(ctx, true), true); }
          else { jumlah++; audio.sfx('salah'); S.say(react(ctx, false)); await S.race(fikir(S.labs)); if (++kali >= 2) { S.items[L.findIndex((l) => l[1] === k)].lab.classList.add('tunjuk'); S.say('Petunjuk: lihat tempat yang menyala.'); } }
        }
        player.emote('sorak', 0.8); S.sofia?.wave(1.2); await S.wait(1.8); return jumlah === 0 || (jumlah === 1 && 2);
      } finally { kad.remove(); player.avatar.work(''); }
    }

    /** letter blocks: drag them into the tray's gaps, or tap; "Semak" checks. No typing (red line 4) */
    async function eja(it, tag, prog) {
      const [petunjuk, jawapan, ms] = it, word = jawapan.toUpperCase().replace(/[^A-Z]/g, ''), n = word.length;
      const box = el('div', 'kz-eja'), lub = el('div', 'kz-lubang'), dul = el('div', 'kz-dulang'), semak = ui.button('Semak', null, { kind: 'sah' }); box.append(lub, dul, semak);
      const petak = [...word].map((_, i) => { const d = el('div', 'kz-petak'); d.setAttribute('aria-label', `Petak ${i + 1}`); lub.appendChild(d); return d; }); let kunci = 0, salahN = 0, pertama = null;
      const penuh = () => petak.every((d) => d.firstChild), kemas2 = () => { semak.disabled = !penuh(); };
      const pindah = (b, to) => { const from = b.parentElement; if (to === from) return; if (to !== dul && to.firstChild) { if (to.firstChild.classList.contains('kunci')) return; from.appendChild(to.firstChild); } to.appendChild(b); audio.sfx('pilih'); kemas2(); };
      const ketik = (b) => pindah(b, b.parentElement === dul ? petak.find((d) => !d.firstChild) ?? dul : dul);
      const huruf = shuffle([...word, ...Array.from({ length: EJA_DECOYS }, () => ABJAD[Math.floor(Math.random() * ABJAD.length)])]);
      for (const h of huruf) { const b = el('button', 'kz-huruf', h); dragTo(b, () => [...petak, dul], (t) => pindah(b, t), () => ketik(b)); b.onkeydown = (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); if (!e.repeat) { ketik(b); b.focus(); } } }; dul.appendChild(b); }
      kemas2(); S.soal(tag ?? 'Susun blok huruf', prog, tajuk(petunjuk, ms)); S.say('Seret atau tekan huruf untuk mengeja jawapan.'); S.bawah.appendChild(box); player.stopWalk(); player.walkTo(MEJA[0], MEJA[1] - 1.6, 5); player.freeze(); player.holdAnim('think'); const depan = setTimeout(() => S && S.hadap(-1), 900);
      try {
        for (;;) {
          await S.race(new Promise((r) => { semak.onclick = () => { audio.sfx('klik'); r(); }; })); const ok = petak.map((d) => d.firstChild?.textContent).join('') === word; pertama ??= ok;
          if (ok) { box.classList.add('sah'); semak.remove(); player.releaseAnim(); await tepat(it); return pertama || (salahN === 1 && 2); }
          audio.sfx('salah'); S.say(react(ctx, false)); await S.race(fikir(box));
          if (++salahN >= EJA_HINT_AFTER) { // the first letters are put right, one more after every further try
            kunci = Math.min(salahN - EJA_HINT_AFTER + 1, n - 1); for (let k = 0; k < kunci; k++) { let b = petak[k].firstChild; if (b?.textContent !== word[k]) { b = [...box.querySelectorAll('.kz-huruf:not(.kunci)')].find((q) => q.textContent === word[k]); pindah(b, petak[k]); } b.classList.add('kunci'); b.disabled = true; }
            S.say('Petunjuk: huruf biru sudah di tempatnya.');
          }
        }
      } finally { clearTimeout(depan); box.remove(); player.releaseAnim(); player.unfreeze(); }
    }

    /** points once per bab per real day; record the best (KuizService.tamat) */
    function finish(babId, betul, jumlah, kedua = 0) {
      const r = { ...rec(babId) };
      const sudah = r.hari === today();
      let mata = 0;
      if (!sudah) { mata = betul * MATA_BETUL + Math.ceil(kedua / 2) * MATA_BETUL + (betul === jumlah ? MATA_PENUH : 0); r.hari = today(); }
      const baru = betul > (r.best ?? 0), b = bintang(betul, jumlah);
      r.best = Math.max(r.best || 0, betul); r.bintang = Math.max(r.bintang || 0, b); r.kali = (r.kali || 0) + 1;
      state.update('kuiz', (k) => { k[babId] = r; });
      if (mata > 0) state.addMata(mata, 'kuiz');
      bus.emit('kuiz:selesai', { bab: babId, betul, jumlah, bintang: b, mata });
      return { bintang: b, mata, sudah, baru };
    }

    async function play() {
      if (S) return; if (ctx.kerja?.active) return ui.toast('Habiskan kerja kamu dahulu, kemudian datang main kuiz.', 'info', 3600);
      clock.pause('kuiz'); player.freeze(); ctx.kenderaan?.dismount?.();
      try {
        for (let bab; (bab = await picker());) {
          await ui.fade(true, 260); S = pentas(); player.unfreeze(); await ui.fade(false, 260);
          try { await round(bab); } finally { player.freeze(); await ui.fade(true, 260); const s = S; S = null; s.buang(); await ui.fade(false, 260); }
        }
      } finally { player.unfreeze(); clock.resume('kuiz'); }
    }

    const P = anchors.POINTS.pustakaKaunter;
    const npc = { done: false };
    const spawn = () => {
      if (npc.done || !ctx.world.npc) return;
      try { ctx.world.npc({ id: 'sofia', at: [P[0] - 2.5, P[1] + 1.5], face: 0, name: 'Kak Sofia', role: 'pustakawan', look: { baju: 0x7a3f6e, seluar: 0x24324a, tudung: 0xf4efe4 } }); npc.done = true; } catch (e) { console.warn('[kuiz] npc', e); }
    };
    spawn(); bus.on('game:start', spawn);
    let acc = 0; ctx.__kuizUpdate = (dt) => { S?.tick(dt); if (!npc.done && (acc += dt) > 1) { acc = 0; spawn(); } };

    interact.add({
      id: 'kuiz_kaunter', at: P, radius: 3.2, label: 'Kuiz Perpustakaan',
      onUse: async () => {
        await ui.dialog([{ ...D.sofia_hello, voice: 'sofia_hello' }]);
        for (;;) {
          const opts = ['Main Kuiz', 'Kamus Ibadah', 'Tutup'];
          const i = await ui.choice('Perpustakaan', 'Apa kamu mahu buat?', opts, { closable: true });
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
