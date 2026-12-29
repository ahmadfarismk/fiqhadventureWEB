// Kerja: Papan Kerja + Pak Long Karim, and three jobs - Tukang Sapu, Pustakawan, Pembantu Kedai Baju.
// Pay only via state.addWang with the fixed formula (data/roleplay/jobs.js). Money comes from work only.
import './telefon.css';
import { rng } from '../world/util.js';
import { garmentIcon, customerLook } from './baju.js';
import { JOBS, jobLevel, payFor, SAPU, PUSTAKA, PELANGGAN, WARDROBE, garmentsFor, judge } from '../data/roleplay/jobs.js';
import { modal, say, makeNpc, signPost, shuffle, hex, closeOf } from '../data/roleplay/util.js';

export default {
  id: 'kerja', order: 20,
  init(ctx) {
    const { THREE, scene, ui, state, bus, interact, anchors, player, audio } = ctx;
    const P = anchors.POINTS, PL = anchors.PLACES;
    let active = null;                       // { job, t0 }
    const secs = () => (performance.now() - active.t0) / 1000;
    const row = (id) => state.get('kerja')[id] || { shifts: 0, earned: 0 };
    const gy = (x, z) => (ctx.world.groundAt ? ctx.world.groundAt(x, z) : 0);
    const blocked = (x, z, m = 0.3) => (ctx.world.colliders || []).some((b) => b.min.y < 1.5 && b.max.y > 0.2 && x > b.min.x - m && x < b.max.x + m && z > b.min.z - m && z < b.max.z + m);

    // ── sites (where each job starts) ──────────────────────────────────
    const SITE = {
      sapu: { at: P.sapuStesen, label: 'Stesen Sapu (halaman masjid)' },
      pustaka: { at: [P.pustakaKaunter[0] - 3, P.pustakaKaunter[1]], label: 'Troli buku, Perpustakaan' },
      baju: { at: [P.kedaiKaunter[0] - 4, P.kedaiKaunter[1] + 2], label: 'Kaunter kerja, Kedai Baju' },
    };
    const mark = (j) => { ctx.peta?.setObjective(SITE[j].at, SITE[j].label); ctx.world.marker?.(SITE[j].at); ui.toast('Tempat kerja ditanda di peta', 'info'); };

    // ── finish a shift: fixed formula, paid once, levels by shift count ──
    async function finish(job, done, total) {
      const el = secs(), J = JOBS[job], r = row(job), before = jobLevel(job, r.shifts).level;
      active = null; ui.slot('bottomCenter').querySelector('.rp-hud')?.remove();
      let pay = payFor(job, r.shifts, done, total);
      const tooFast = el < J.minSeconds;     // a shift faster than minSeconds is refused (client claims aren't facts)
      if (tooFast) pay = 0;
      if (!tooFast) {   // a refused shift is not counted at all
        state.update('kerja', (k) => { const x = (k[job] ||= { shifts: 0, earned: 0 }); x.shifts += 1; x.earned += pay; });
        state.update('firstDone', (f) => { f['kerja_' + job] = true; f.kerja = true; });
        if (pay > 0) { state.addWang(pay, 'kerja'); audio.sfx('syiling'); }
      }
      const after = jobLevel(job, row(job).shifts);
      if (!tooFast && after.level > before) await say(ctx, ['karim.naik']);
      if (!tooFast && done) bus.emit('kerja:selesai', { job, pay, done, total, shifts: row(job).shifts });
      const body = ui.el('div', '');
      body.innerHTML = `<p class="lead">${ui.esc(J.label)}: ${done}/${total} siap</p>
        <div class="rp-note ${pay ? 'sah' : ''}">${tooFast ? 'Syif ini terlalu singkat, jadi tidak dikira. Cuba lagi dengan tenang.' : `Gaji: <b>${pay} Syiling</b>`}</div>
        <p>Syif ${row(job).shifts} · Tahap ${after.level}: <b>${ui.esc(after.title)}</b></p>
        ${after.level > before ? `<div class="rp-note sah">Naik tahap! Gaji kamu kini ×${after.mult}.</div>` : ''}
        <p class="small">Jumlah Syiling: ${state.get('wang')}</p>`;
      await modal(ctx, { title: 'Kerja Selesai', body, buttons: [{ label: 'Bagus!', value: true, kind: 'sah' }] });
    }
    function cancel(job) {
      if (job === 'sapu') endSapuProps();
      if (job === 'pustaka') endPustaka();
      active = null; ui.slot('bottomCenter').querySelector('.rp-hud')?.remove(); ui.toast('Kerja dihentikan. Tiada gaji.', 'batal');
      bus.emit('kerja:henti', { job });
    }
    const busy = () => { if (active) { ui.toast('Habiskan kerja semasa dahulu.', 'batal'); return true; } return false; };
    const hud = (title, sub) => {
      const h = ui.el('div', 'rp-hud'); h.innerHTML = `<div class="rp-hud-row"><span class="t">${title}</span><span class="clk">0:00</span></div><div class="rp-bar"><i style="width:0%"></i></div><div class="rp-hud-row"><span class="s small">${sub}</span></div>`;
      const stop = ui.button('Berhenti', () => { if (active) cancel(active.job); }, { kind: 'ghost' }); h.querySelector('.rp-hud-row:last-child').appendChild(stop);
      ui.slot('bottomCenter').appendChild(h);
      return { el: h, set(p, s) { h.querySelector('.rp-bar i').style.width = p * 100 + '%'; if (s) h.querySelector('.s').textContent = s; }, clock() { const t = Math.floor(secs()); h.querySelector('.clk').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; } };
    };
    const intro = async (job, lineId) => { if (!state.get('firstDone')['intro_' + job]) { state.update('firstDone', (f) => { f['intro_' + job] = true; }); await say(ctx, [lineId]); } };

    // ═══ PAPAN KERJA + Pak Long Karim ═══════════════════════════════════
    makeNpc(ctx, { id: 'karim', at: [P.balaiPapan[0] + 2.4, P.balaiPapan[1] + 1.2], face: -2.2, name: 'Pak Long Karim', look: { baju: 0x6B8E5A, seluar: 0x3F4A5C, kopiah: true, kopiahCol: 0xF2F2F2 }, role: 'bos' });
    async function openBoard(fromPhone = false) {
      const body = ui.el('div', 'rp-list');
      body.appendChild(ui.el('p', 'lead', 'Pilih kerja. Gaji = kadar tetap × bahagian siap × pengganda tahap.'));
      for (const J of Object.values(JOBS)) {
        const r = row(J.id), lv = jobLevel(J.id, r.shifts), nxt = lv.next;
        const prog = nxt ? Math.min(1, (r.shifts - lv.shifts) / (nxt.shifts - lv.shifts)) : 1;
        const d = ui.el('div', 'rp-row');
        d.innerHTML = `<div class="rp-ico">${J.icon}</div><div class="rp-grow"><div class="rp-name">${ui.esc(J.label)}</div>
          <div class="rp-sub">Tahap ${lv.level}: ${ui.esc(lv.title)} · ${r.shifts} syif · gaji syif seterusnya ${payFor(J.id, r.shifts, 1, 1)}</div>
          <div class="rp-bar"><i style="width:${prog * 100}%"></i></div>
          <div class="rp-sub">${nxt ? `${nxt.shifts - r.shifts} syif lagi untuk “${ui.esc(nxt.title)}”` : 'Tahap tertinggi!'}</div></div>`;
        d.appendChild(ui.button('Pergi ke sana', () => closeOf(d, J.id), { kind: 'primary' }));
        body.appendChild(d);
      }
      const pick = await modal(ctx, { title: 'Papan Kerja', body, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }], wide: true });
      if (pick) { mark(pick); if (!fromPhone) await say(ctx, ['karim.' + pick]); }
    }
    interact.add({ id: 'kerja-papan', at: P.balaiPapan, radius: 4.5, label: 'Papan Kerja · Pak Long Karim', onUse: async () => {
      if (!state.get('firstDone').karim) { state.update('firstDone', (f) => { f.karim = true; }); await say(ctx, ['karim.hello']); }
      await say(ctx, ['karim.ask']); await openBoard();
    } });
    ctx.kerja = { jobs: JOBS, board: () => openBoard(true), get active() { return active; } };
    ctx.telefon?.register({ id: 'kerja', label: 'Kerja', icon: 'img/app_kerja.webp', open: () => openBoard(true) });

    // ═══ 1. TUKANG SAPU ════════════════════════════════════════════════
    // 40 dry leaves on the masjid courtyard. Each sweep pushes the leaves in front of the child into small heaps.
    // In a shared room the floor is shared: a leaf a friend swept is gone here too and counts for the group; pay needs MIN_OWN of
    // your own. Leaf id = round * 40 + leaf, and the server remembers the round (see server/index.js). Placement is cosmetic only.
    const LEAVES = SAPU.TOTAL_LEAVES, MIN_OWN = 5, JOIN_MIN = 10, BROOM = [0x8A6A43, 0xB8863B, 0xC9A15C, 0xE0A03C, 0x2C8F5F];
    const sapu = { on: false, leaves: [], heaps: [], cd: 0, auto: false, own: 0, others: 0, round: 0, shared: false, gone: new Set() }, M4 = new THREE.Matrix4(), DUM = new THREE.Object3D();
    const roundOf = () => (sapu.gone.size ? Math.floor(sapu.gone.values().next().value / LEAVES) : -1);
    signPost(ctx, { at: P.sapuStesen, text: 'Stesen Sapu', colour: 0xB4802E });
    function startSapu() {
      if (busy()) return;
      active = { job: 'sapu', t0: performance.now() };
      sapu.shared = !!ctx.net?.room; sapu.round = Math.max(0, roundOf()); if (sapu.shared && LEAVES - sapu.gone.size < JOIN_MIN) sapu.round++;
      const R = rng(sapu.shared ? 7001 + sapu.round * 97 : (Math.random() * 1e9) | 0), [cx, cz] = P.sapuStesen, [hx, hz] = SAPU.AREA_HALF, g = sapu.group = new THREE.Group(); scene.add(g);
      const im = sapu.im = new THREE.InstancedMesh(new THREE.CircleGeometry(0.24, 5).scale(1, 0.62, 1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), LEAVES); im.frustumCulled = false; g.add(im);
      const hm = sapu.hm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1).scale(1, 0.5, 1), new THREE.MeshLambertMaterial({ color: SAPU.COLOURS[0], flatShading: true }), LEAVES); hm.count = 0; hm.frustumCulled = false; g.add(hm);
      sapu.marks = new THREE.InstancedMesh(new THREE.ConeGeometry(0.16, 0.3, 8).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffc83d }), 3); sapu.marks.count = 0; sapu.marks.frustumCulled = false; g.add(sapu.marks);
      sapu.leaves = []; sapu.heaps = []; let tries = 0; const col = new THREE.Color();
      while (sapu.leaves.length < LEAVES && tries++ < 2000) {
        const x = cx + (R() - 0.5) * 2 * hx, z = cz + (R() - 0.5) * 2 * hz; if (blocked(x, z, 0.5) || Math.hypot(x - cx, z - cz) < 1.2) continue;
        const i = sapu.leaves.length; im.setColorAt(i, col.set(SAPU.COLOURS[(R() * SAPU.COLOURS.length) | 0])); sapu.leaves.push({ x, z, y: gy(x, z) + 0.06, r: R() * 6.28, state: 0, t: 0 }); drawLeaf(i);
      }
      Object.assign(sapu, { on: true, own: 0, others: 0, cd: 0, auto: false });
      player.avatar.work('sweep', BROOM[Math.min(4, jobLevel('sapu', row('sapu').shifts).level - 1)]);
      sapu.hud = hud('Tukang Sapu', 'Tekan Sapu sekali, kemudian jalan di atas daun');
      const btn = ui.button('Sapu', () => { sapu.auto = !sapu.auto; btn.lastChild.textContent = sapu.auto ? 'Henti Sapu' : 'Sapu'; btn.blur(); }, { kind: 'gold' }); btn.classList.add('rp-sweep-btn'); sapu.hud.el.lastChild.insertBefore(btn, sapu.hud.el.lastChild.lastChild);
      count(); if (sapu.shared) takeGone();
      ui.toast('Sapu semua daun kering di halaman!', 'info'); audio.hold('kerja', 'kerja'); bus.emit('kerja:mula', { job: 'sapu' });
    }
    function drawLeaf(i) {
      const l = sapu.leaves[i], k = l.state === 1 ? Math.min(1, l.t) : 0; DUM.position.set(l.x + (l.dx || 0) * k, l.y + Math.sin(k * Math.PI) * 0.25, l.z + (l.dz || 0) * k); DUM.rotation.set(0, l.r + k * 5, k * 4); DUM.scale.setScalar(l.state === 2 ? 0 : 1);
      DUM.updateMatrix(); sapu.im.setMatrixAt(i, DUM.matrix); sapu.im.instanceMatrix.needsUpdate = true;
    }
    function heap(x, z) {
      let i = sapu.heaps.findIndex((h) => Math.hypot(h.x - x, h.z - z) < 1); if (i < 0) i = sapu.heaps.push({ x, z, n: 0 }) - 1;
      const h = sapu.heaps[i], s = Math.min(1.6, 0.35 + 0.1 * ++h.n); sapu.hm.count = sapu.heaps.length; sapu.hm.setMatrixAt(i, M4.makeScale(s, s * 0.8, s).setPosition(h.x, gy(h.x, h.z) + 0.05, h.z)); sapu.hm.instanceMatrix.needsUpdate = true;
    }
    const count = () => { const n = sapu.own + sapu.others; sapu.hud?.set(n / Math.max(1, sapu.leaves.length), `Daun: ${n}/${sapu.leaves.length}`); };
    function endSapuProps() { sapu.on = false; audio.release('kerja'); player.avatar.work(''); sapu.group?.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); }); sapu.group?.removeFromParent(); sapu.group = null; }
    function netGone(ids) { for (const i of ids) { const r = Math.floor(i / LEAVES), c = roundOf(); if (r > c) sapu.gone.clear(); if (r >= c) sapu.gone.add(i); } if (sapu.on && sapu.shared) takeGone(); }
    function takeGone() { const over = roundOf() > sapu.round; sapu.leaves.forEach((l, i) => { if (!l.state && (over || sapu.gone.has(sapu.round * LEAVES + i))) { l.state = 2; drawLeaf(i); sapu.others++; } }); count(); }
    bus.on('net:sapu_leaf', (d) => netGone(d.data.ids)); bus.on('net:sapu_all', (d) => netGone(d.ids)); bus.on('net:left', () => sapu.gone.clear());
    interact.add({ id: 'kerja-sapu', at: P.sapuStesen, radius: 2.6, label: 'Mula Kerja · Tukang Sapu', enabled: () => !active, onUse: async () => { await intro('sapu', 'karim.sapu'); startSapu(); } });
    function updateSapu(dt) {
      if (!sapu.on) return;
      sapu.cd -= dt;
      if (sapu.auto && sapu.cd <= 0 && !ui.modalOpen) {
        sapu.cd = SAPU.SWEEP_COOLDOWN; const yaw = player.root.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw), p = player.position, hx = p.x + fx * SAPU.SWEEP_REACH, hz = p.z + fz * SAPU.SWEEP_REACH;
        const rad = SAPU.SWEEP_RADIUS * (1 + 0.08 * (jobLevel('sapu', row('sapu').shifts).level - 1)), got = [];
        sapu.leaves.forEach((l, i) => { if (!l.state && Math.hypot(l.x - hx, l.z - hz) <= rad) { l.state = 1; l.t = 0; l.dx = fx * SAPU.LEAF_MOVE; l.dz = fz * SAPU.LEAF_MOVE; got.push(sapu.round * LEAVES + i); } });
        if (got.length) { audio.sfx('klik', 0.03); ctx.world.fx?.puff(hx, gy(hx, hz), hz, 3); if (sapu.shared && ctx.net?.room) { ctx.net.broadcast('sapu_leaf', { ids: got }); netGone(got); } }
      }
      sapu.leaves.forEach((l, i) => { if (l.state !== 1) return; l.t += dt / (SAPU.LEAF_FADE + 0.25); if (l.t >= 1) { l.state = 2; sapu.own++; heap(l.x + l.dx, l.z + l.dz); count(); } drawLeaf(i); });
      const left = sapu.leaves.filter((l) => !l.state); sapu.marks.count = left.length <= 3 ? left.length : 0;   // arrows over the last few, so nobody hunts for a hidden leaf
      if (sapu.marks.count) { left.forEach((l, i) => sapu.marks.setMatrixAt(i, M4.makeTranslation(l.x, l.y + 1.2 + Math.sin(performance.now() / 250) * 0.12, l.z))); sapu.marks.instanceMatrix.needsUpdate = true; }
      sapu.hud?.clock();
      if (sapu.own + sapu.others >= sapu.leaves.length) {
        const n = sapu.own >= MIN_OWN ? sapu.own + sapu.others : sapu.own, total = sapu.leaves.length; endSapuProps(); ui.toast(SAPU.COPY.done.replace('✓ ', ''), 'sah');
        finish('sapu', n, total).then(() => say(ctx, ['karim.sapuselesai']));
      }
    }

    ctx.kerja.tick = (dt) => { if (active?.job === 'sapu') updateSapu(dt); else if (active?.job === 'pustaka') pk.hud?.clock(); };

    // ═══ 2. PUSTAKAWAN ═════════════════════════════════════════════════
    const [lcx, lcz] = P.pustakaKaunter, TROLI = [lcx - 5.5, lcz + 1];   // 5+ m from the Kuiz counter so the two prompts never overlap
    const RAK_AT = { fiqh: [lcx - 7.5, lcz - 6], tauhid: [lcx - 3.5, lcz - 6], sirah: [lcx + 3.5, lcz - 6], akhlak: [lcx + 7.5, lcz - 6] };
    signPost(ctx, { at: TROLI, text: 'Troli Buku', colour: 0x6B5A44 });
    // Kak Sofia's NPC is built by kuiz.js (same library); we only borrow her voice lines.
    const pk = { books: [], i: 0, carry: null, done: 0, hud: null, group: null, stack: [], placed: {} };
    function startPustaka() {
      if (busy()) return;
      const rak = PUSTAKA.RAK;
      pk.books = Array.from({ length: JOBS.pustaka.units }, () => { const r = rak[Math.floor(Math.random() * rak.length)], t = PUSTAKA.TAJUK[r.id]; return { rak: r.id, tajuk: t[Math.floor(Math.random() * t.length)] }; });
      pk.i = 0; pk.carry = null; pk.done = 0; active = { job: 'pustaka', t0: performance.now() };
      const g = new THREE.Group(); scene.add(g); pk.group = g;
      for (const r of rak) {
        const [x, z] = RAK_AT[r.id], y = gy(x, z);
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.7, 0.5), new THREE.MeshLambertMaterial({ color: r.colour }));
        box.position.set(x, y + 0.85, z); g.add(box);
        for (let k = 0; k < 2; k++) { const sh = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.68, 0.3), new THREE.MeshLambertMaterial({ color: 0xf0e2c4 })); sh.position.set(x, y + 0.5 + k * 0.76, z + 0.13); g.add(sh); }
        g.add(signPost(ctx, { at: [x, z - 0.1], text: 'Rak ' + r.nama, colour: r.colour, h: 1.9 }));
      }
      const [tx, tz] = TROLI, ty = gy(tx, tz), box = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
      box(1.5, 0.08, 0.7, 0x8a5a33, tx, ty + 0.72, tz - 0.9); box(1.5, 0.08, 0.7, 0x8a5a33, tx, ty + 0.25, tz - 0.9); for (const a of [-0.7, 0.7]) for (const b of [-0.3, 0.3]) box(0.06, 0.95, 0.06, 0x5e3b22, tx + a, ty + 0.47, tz - 0.9 + b);
      pk.stack = pk.books.map((b, n) => box(0.3, 0.09, 0.4, rak.find((r) => r.id === b.rak).colour, tx - 0.5 + (n % 4) * 0.33, ty + 0.81 + 0.1 * Math.floor(n / 4), tz - 0.9)); pk.placed = {}; audio.hold('kerja', 'kerja');
      pk.hud = hud('Pustakawan', 'Ambil buku di troli');
      pk.hud.set(0, `Buku: 0/${pk.books.length}`);
      say(ctx, ['sofia.start']);
      bus.emit('kerja:mula', { job: 'pustaka' });
    }
    const rakOf = (id) => PUSTAKA.RAK.find((r) => r.id === id);
    function setCarry(b) { pk.carry = b; player.avatar.work(b ? 'carry' : '', b && rakOf(b.rak).colour); }
    function endPustaka() { setCarry(null); audio.release('kerja'); pk.group?.removeFromParent(); pk.group = null; }
    function shelve(id) { const n = pk.placed[id] = (pk.placed[id] || 0) + 1, [x, z] = RAK_AT[id], m = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.5, 0.3), new THREE.MeshLambertMaterial({ color: new THREE.Color(rakOf(id).colour).lerp(new THREE.Color(0xffffff), 0.2) })); m.position.set(x - 0.7 + 0.2 * ((n - 1) % 8), gy(x, z) + 0.45 + 0.76 * Math.floor((n - 1) / 8), z + 0.22); pk.group.add(m); }
    const carryInfo = () => { const b = pk.carry; if (!b) return 'Ambil buku di troli'; return `“${b.tajuk}” · kulit ${PUSTAKA.COLOUR_NAME[b.rak]}, letak di rak ${PUSTAKA.COLOUR_NAME[b.rak]}`; };
    interact.add({ id: 'kerja-pustaka-mula', at: TROLI, radius: 2.4, label: 'Mula Kerja · Pustakawan', enabled: () => !active, onUse: async () => { await intro('pustaka', 'karim.pustaka'); startPustaka(); } });
    interact.add({ id: 'kerja-pustaka-ambil', at: TROLI, radius: 2.4, label: 'Ambil buku dari troli', enabled: () => active?.job === 'pustaka' && !pk.carry && pk.i < pk.books.length,
      onUse: async () => { pk.stack[pk.i].visible = false; setCarry(pk.books[pk.i]); audio.sfx('buka'); pk.hud?.set(pk.done / pk.books.length, carryInfo()); } });
    for (const r of PUSTAKA.RAK) interact.add({ id: 'kerja-rak-' + r.id, at: RAK_AT[r.id], radius: 2.2, label: `Letak buku di Rak ${r.nama}`, enabled: () => active?.job === 'pustaka' && !!pk.carry,
      onUse: async () => {
        if (pk.carry.rak !== r.id) { audio.sfx('salah'); ui.toast('Bukan rak ini. Lihat warna kulit buku.', 'batal'); return; }   // neutral, free retry
        audio.sfx('betul'); setCarry(null); shelve(r.id); pk.i++; pk.done++; pk.hud.set(pk.done / pk.books.length, `Buku: ${pk.done}/${pk.books.length}`);
        if (pk.done >= pk.books.length) { const n = pk.books.length; endPustaka(); await finish('pustaka', n, n); await say(ctx, ['sofia.done']); }
      } });

    // ═══ 3. PEMBANTU KEDAI BAJU ════════════════════════════════════════
    signPost(ctx, { at: SITE.baju.at, text: 'Kerja: Kedai Baju', colour: 0x2E8B57 });
    // the card sits on the left, the camera frames the customer on the right and they put on each garment at once
    async function runCustomer(c, n, total) {
      const eq = {}, W = WARDROBE, at = SITE.baju.at, cx = at[0] + 2.2, cz = at[1];
      const cust = ctx.world.npc({ id: 'pelanggan', at: [cx, cz], face: -1.5, name: c.nama, look: { preset: c.frame === 'lelaki' ? 'extra_1' : 'extra_2' } }), base = { ...cust.avatar.look };
      player.faceTowards(cx, cz); cust.wave(1.6);
      await say2([{ who: c.nama, text: `Assalamualaikum. Saya ${c.sebab}. Boleh tolong pilihkan pakaian?` }]);
      const wrap = ui.el('div', 'bj'), opts = ui.el('div', ''), zones = ui.el('div', 'rp-chips'), props = ui.el('div', 'rp-chips'), msg = ui.el('div', 'rp-note');
      const go = ui.button('Sudah Kemas', () => closeOf(go, 'ok'), { kind: 'sah' }), quit = ui.button('Berhenti', () => closeOf(quit, 'quit'), { kind: 'ghost' }), brow = ui.el('div', 'panel-btns rp-sticky'); brow.append(quit, go);
      wrap.append(ui.el('div', 'rp-sub', `${ui.esc(c.nama)} ${ui.esc(c.sebab)}. Pilih pakaian yang sesuai.`), opts, ui.el('b', '', 'Mesti ditutup:'), zones); if (c.frame === 'perempuan') wrap.append(ui.el('b', '', 'Pakaian mesti:'), props); wrap.append(msg, brow);
      const chip = (ok, t) => `<span class="rp-chip ${ok ? 'ok' : ''}">${ok ? '✓' : '·'} ${ui.esc(t)}</span>`;
      function refresh() {
        const j = judge(c.frame, eq);
        zones.innerHTML = W.ZONES[c.frame].map((z) => chip(j.covered[z.id] === 'ok', z.label)).join(''); props.innerHTML = W.PROPERTIES.map((p) => chip(!j.unmet[p.id], p.label)).join('');
        msg.className = 'rp-note ' + (j.done ? 'sah' : ''); msg.textContent = j.message || ''; go.toggleAttribute('disabled', !j.done);
        opts.querySelectorAll('.bj-tile').forEach((b) => { const on = eq[b.dataset.slot]?.id === b.dataset.id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
        cust.avatar.applyLook(customerLook(base, eq, c.frame));
      }
      for (const s of W.SLOTS) {
        const gs = garmentsFor(c.frame, s.id); if (!gs.length) continue;
        const r = ui.el('div', 'bj-row', `<b>${s.label}</b>`);
        for (const g of gs) { const b = ui.el('button', 'bj-tile', garmentIcon(g.id, hex(g.warna)) + `<span>${ui.esc(g.label)}</span>`); b.dataset.slot = s.id; b.dataset.id = g.id; b.onclick = () => { audio.sfx('klik'); eq[s.id] = eq[s.id]?.id === g.id ? null : g; refresh(); }; r.appendChild(b); }
        opts.appendChild(r);
      }
      refresh();
      const yaw = -1.5 - 0.45, w = innerWidth, card = Math.min(620, Math.max(360, w * 0.54)), shift = ((card + w) / 2 / w - 0.5) * 2 * 2.6 * 0.577 * (w / innerHeight);
      ui.hud(false); player.cameraFocus({ x: cx - Math.cos(yaw) * shift, y: 0.95, z: cz + Math.sin(yaw) * shift }, 2.6, 0.12, yaw);
      const r = await modal(ctx, { title: `Pelanggan · ${c.nama} (${n}/${total})`, body: wrap, buttons: [], closable: false, cls: 'bj-panel' });
      ui.hud(true); player.cameraRelease();
      if (r === 'ok') { audio.sfx('betul'); ui.toast(`${c.nama} dah kemas!`, 'sah'); cust.wave(1.4); await new Promise((f) => setTimeout(f, 1500)); }
      cust.remove(); return r;
    }
    const say2 = async (lines) => { ctx.clock.pause('kerja:say'); try { await ui.dialog(lines); } finally { ctx.clock.resume('kerja:say'); } };
    async function startBaju() {
      if (busy()) return;
      active = { job: 'baju', t0: performance.now() }; bus.emit('kerja:mula', { job: 'baju' });
      await say(ctx, ['faiz.job1']);
      const list = shuffle(PELANGGAN).slice(0, JOBS.baju.units); let done = 0;
      for (let i = 0; i < list.length; i++) {
        const r = await runCustomer(list[i], i + 1, list.length);
        if (r !== 'ok') { cancel('baju'); return; }
        done++;
      }
      await finish('baju', done, list.length); await say(ctx, ['faiz.job2']);
    }
    interact.add({ id: 'kerja-baju', at: SITE.baju.at, radius: 2.6, label: 'Mula Kerja · Kedai Baju', enabled: () => !active, onUse: async () => { await intro('baju', 'karim.baju'); audio.hold('kerja', 'kerja'); try { await startBaju(); } finally { audio.release('kerja'); } } });
  },
  update(dt, ctx) { ctx.kerja?.tick?.(dt); },
};
