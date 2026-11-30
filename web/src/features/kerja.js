// Kerja: Papan Kerja + Pak Long Karim, and three jobs - Tukang Sapu, Pustakawan, Pembantu Kedai Baju.
// Pay only via state.addWang with the fixed formula (data/roleplay/jobs.js). Money comes from work only.
import './telefon.css';
import { JOBS, jobLevel, payFor, SAPU, PUSTAKA, PELANGGAN, WARDROBE, garmentsFor, judge } from '../data/roleplay/jobs.js';
import { modal, closeOf, say, makeNpc, signPost, rnd, shuffle, hex, sleep } from '../data/roleplay/util.js';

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
    const mark = (j) => { ctx.peta?.setObjective(SITE[j].at, SITE[j].label); ctx.world.marker?.(SITE[j].at); ui.toast('Tempat kerja ditanda di peta 📍', 'info'); };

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
      if (!tooFast) bus.emit('kerja:selesai', { job, pay, done, total, shifts: row(job).shifts });
      const body = ui.el('div', '');
      body.innerHTML = `<p class="lead">${J.icon} ${ui.esc(J.label)}: ${done}/${total} siap</p>
        <div class="rp-note ${pay ? 'sah' : ''}">${tooFast ? 'Syif ini terlalu singkat, jadi tidak dikira. Cuba lagi dengan tenang.' : `Gaji: 🪙 <b>${pay} Syiling</b>`}</div>
        <p>Syif ${row(job).shifts} · Tahap ${after.level}: <b>${ui.esc(after.title)}</b></p>
        ${after.level > before ? `<div class="rp-note sah">⬆️ Naik tahap! Gaji kamu kini ×${after.mult}.</div>` : ''}
        <p class="small">Jumlah Syiling: 🪙 ${state.get('wang')}</p>`;
      await modal(ctx, { title: 'Kerja Selesai', body, buttons: [{ label: 'Bagus!', value: true, kind: 'sah' }] });
    }
    function cancel(job) {
      if (job === 'sapu') endSapuProps();
      if (job === 'pustaka') { setCarry(null); pk.group?.removeFromParent(); pk.group = null; }
      active = null; ui.slot('bottomCenter').querySelector('.rp-hud')?.remove(); ui.toast('Kerja dihentikan. Tiada gaji.', 'batal');
      bus.emit('kerja:henti', { job });
    }
    const busy = () => { if (active) { ui.toast('Habiskan kerja semasa dahulu.', 'batal'); return true; } return false; };
    const hud = (title, sub) => {
      const h = ui.el('div', 'rp-hud'); h.innerHTML = `<div class="rp-hud-row"><span class="t">${title}</span><span class="clk">⏱ 0:00</span></div><div class="rp-bar"><i style="width:0%"></i></div><div class="rp-hud-row"><span class="s small">${sub}</span></div>`;
      const stop = ui.button('Berhenti', () => { if (active) cancel(active.job); }, { kind: 'ghost' }); h.querySelector('.rp-hud-row:last-child').appendChild(stop);
      ui.slot('bottomCenter').appendChild(h);
      return { el: h, set(p, s) { h.querySelector('.rp-bar i').style.width = p * 100 + '%'; if (s) h.querySelector('.s').textContent = s; }, clock() { const t = Math.floor(secs()); h.querySelector('.clk').textContent = `⏱ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; } };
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
          <div class="rp-sub">Tahap ${lv.level}: ${ui.esc(lv.title)} · ${r.shifts} syif · gaji syif seterusnya 🪙 ${payFor(J.id, r.shifts, 1, 1)}</div>
          <div class="rp-bar"><i style="width:${prog * 100}%"></i></div>
          <div class="rp-sub">${nxt ? `${nxt.shifts - r.shifts} syif lagi untuk “${ui.esc(nxt.title)}”` : 'Tahap tertinggi!'}</div></div>`;
        d.appendChild(ui.button('Pergi ke sana', () => closeOf(d, J.id), { kind: 'primary' }));
        body.appendChild(d);
      }
      const pick = await modal(ctx, { title: '📋 Papan Kerja', body, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }], wide: true });
      if (pick) { mark(pick); if (!fromPhone) await say(ctx, ['karim.' + pick]); }
    }
    interact.add({ id: 'kerja-papan', at: P.balaiPapan, radius: 4.5, label: 'Papan Kerja · Pak Long Karim', onUse: async () => {
      if (!state.get('firstDone').karim) { state.update('firstDone', (f) => { f.karim = true; }); await say(ctx, ['karim.hello']); }
      await say(ctx, ['karim.ask']); await openBoard();
    } });
    ctx.kerja = { jobs: JOBS, board: () => openBoard(true), get active() { return active; } };
    ctx.telefon?.register({ id: 'kerja', label: 'Kerja', icon: 'img/app_kerja.png', open: () => openBoard(true) });

    // ═══ 1. TUKANG SAPU ════════════════════════════════════════════════
    const sapu = { leaves: [], mats: SAPU.COLOURS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, side: THREE.DoubleSide })), cd: 0, held: false, broom: null, swing: 0, hud: null, total: 0 };
    signPost(ctx, { at: P.sapuStesen, text: 'Stesen Sapu', colour: 0xB4802E });
    function startSapu() {
      if (busy()) return;
      active = { job: 'sapu', t0: performance.now() };
      const [cx, cz] = P.sapuStesen, [hx, hz] = SAPU.AREA_HALF, g = new THREE.Group(); scene.add(g); sapu.group = g; sapu.leaves = [];
      let tries = 0;
      while (sapu.leaves.length < SAPU.TOTAL_LEAVES && tries++ < 800) {
        const x = cx + rnd(-hx, hx), z = cz + rnd(-hz, hz);
        if (blocked(x, z, 0.5) || Math.hypot(x - cx, z - cz) < 1.2) continue;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), sapu.mats[Math.floor(Math.random() * 4)]);
        m.rotation.set(-Math.PI / 2, 0, rnd(0, 6.28)); m.position.set(x, gy(x, z) + 0.04, z); g.add(m);
        sapu.leaves.push({ m, x, z, move: 0, dx: 0, dz: 0 });
      }
      sapu.total = sapu.leaves.length; sapu.done = 0; sapu.cd = 0;
      // broom on the player (a walking/sweeping pose only; no prayer pose exists)
      const pivot = new THREE.Group(); pivot.position.set(0.36, 1.0, 0.1);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 6), new THREE.MeshStandardMaterial({ color: 0x8A6A43 })); stick.position.y = -0.1;
      const brush = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.28, 0.12), new THREE.MeshStandardMaterial({ color: 0xC9A15C })); brush.position.y = -0.8;
      pivot.add(stick, brush); pivot.rotation.x = 0.7; pivot.position.z = 0.3; player.root.add(pivot); sapu.broom = pivot;
      sapu.hud = hud('🧹 Tukang Sapu', 'Tahan Space / butang untuk menyapu');
      const btn = ui.el('button', 'btn btn-gold rp-sweep-btn', '🧹 Sapu'); sapu.hud.el.appendChild(btn); sapu.btn = btn;
      const down = (e) => { e.preventDefault(); sapu.held = true; }, up = () => { sapu.held = false; };
      btn.addEventListener('pointerdown', down); btn.addEventListener('pointerup', up); btn.addEventListener('pointerleave', up); btn.addEventListener('pointercancel', up);
      sapu.hud.set(0, `Daun: 0/${sapu.total}`);
      ui.toast('Sapu semua daun kering di halaman!', 'info');
      bus.emit('kerja:mula', { job: 'sapu' });
    }
    function endSapuProps() { sapu.group?.removeFromParent(); sapu.group = null; sapu.broom?.removeFromParent(); sapu.broom = null; sapu.held = false; }
    interact.add({ id: 'kerja-sapu', at: P.sapuStesen, radius: 2.6, label: 'Mula Kerja · Tukang Sapu', enabled: () => !active, onUse: async () => { await intro('sapu', 'karim.sapu'); startSapu(); } });
    addEventListener('keydown', (e) => { if (active?.job === 'sapu' && (e.code === 'Space') && !ui.modalOpen) { e.preventDefault(); sapu.held = true; } });
    addEventListener('keyup', (e) => { if (e.code === 'Space') sapu.held = false; });
    function updateSapu(dt) {
      sapu.cd -= dt;
      const yaw = player.root.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw), p = player.position;
      if (sapu.broom) sapu.broom.rotation.x = 0.7 + (sapu.swing > 0 ? Math.sin((1 - sapu.swing / 0.28) * Math.PI) * 0.7 : 0);
      sapu.swing = Math.max(0, sapu.swing - dt);
      if (sapu.held && sapu.cd <= 0 && !ui.modalOpen) {
        sapu.cd = SAPU.SWEEP_COOLDOWN; sapu.swing = 0.28; audio.sfx('klik', 0.03);
        const hx = p.x + fx * SAPU.SWEEP_REACH, hz = p.z + fz * SAPU.SWEEP_REACH;
        for (const l of sapu.leaves) if (!l.move && Math.hypot(l.x - hx, l.z - hz) <= SAPU.SWEEP_RADIUS) { l.move = 0.0001; l.dx = fx; l.dz = fz; }
      }
      for (let i = sapu.leaves.length - 1; i >= 0; i--) {
        const l = sapu.leaves[i]; if (!l.move) continue;
        l.move += dt / SAPU.LEAF_FADE; const k = Math.min(1, l.move);
        l.m.position.x = l.x + l.dx * SAPU.LEAF_MOVE * k; l.m.position.z = l.z + l.dz * SAPU.LEAF_MOVE * k; l.m.scale.setScalar(1 - k);
        if (k >= 1) { l.m.removeFromParent(); sapu.leaves.splice(i, 1); sapu.done++; sapu.hud?.set(sapu.done / sapu.total, `Daun: ${sapu.done}/${sapu.total}`); }
      }
      sapu.hud?.clock();
      if (sapu.done >= sapu.total && sapu.total > 0 && active?.job === 'sapu') {
        sapu.total = 0; endSapuProps(); ui.toast(SAPU.COPY.done, 'sah');
        finish('sapu', SAPU.TOTAL_LEAVES, SAPU.TOTAL_LEAVES).then(() => say(ctx, ['karim.sapuselesai']));
      }
    }

    ctx.kerja.tick = (dt) => { if (active?.job === 'sapu') updateSapu(dt); else if (active?.job === 'pustaka') pk.hud?.clock(); };

    // ═══ 2. PUSTAKAWAN ═════════════════════════════════════════════════
    const [lcx, lcz] = P.pustakaKaunter, TROLI = [lcx - 5.5, lcz + 1];   // 5+ m from the Kuiz counter so the two prompts never overlap
    const RAK_AT = { fiqh: [lcx - 7.5, lcz - 6], tauhid: [lcx - 3.5, lcz - 6], sirah: [lcx + 3.5, lcz - 6], akhlak: [lcx + 7.5, lcz - 6] };
    signPost(ctx, { at: TROLI, text: 'Troli Buku', colour: 0x6B5A44 });
    // Kak Sofia's NPC is built by kuiz.js (same library); we only borrow her voice lines.
    const pk = { books: [], i: 0, carry: null, done: 0, hud: null, group: null, carryMesh: null };
    function startPustaka() {
      if (busy()) return;
      const rak = PUSTAKA.RAK;
      pk.books = Array.from({ length: JOBS.pustaka.units }, () => { const r = rak[Math.floor(Math.random() * rak.length)], t = PUSTAKA.TAJUK[r.id]; return { rak: r.id, tajuk: t[Math.floor(Math.random() * t.length)] }; });
      pk.i = 0; pk.carry = null; pk.done = 0; active = { job: 'pustaka', t0: performance.now() };
      const g = new THREE.Group(); scene.add(g); pk.group = g;
      for (const r of rak) {
        const [x, z] = RAK_AT[r.id], y = gy(x, z);
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.7, 0.5), new THREE.MeshStandardMaterial({ color: r.colour, roughness: 0.7 }));
        box.position.set(x, y + 0.85, z); g.add(box);
        g.add(signPost(ctx, { at: [x, z + 0.8], text: 'Rak ' + r.nama, colour: r.colour, h: 1.0 }));
      }
      pk.hud = hud('📚 Pustakawan', 'Ambil buku di troli');
      pk.hud.set(0, `Buku: 0/${pk.books.length}`);
      say(ctx, ['sofia.start']);
      bus.emit('kerja:mula', { job: 'pustaka' });
    }
    function setCarry(b) {
      pk.carry = b; pk.carryMesh?.removeFromParent(); pk.carryMesh = null;
      if (!b) return;
      const col = PUSTAKA.RAK.find((r) => r.id === b.rak).colour;
      pk.carryMesh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.44), new THREE.MeshStandardMaterial({ color: col }));
      pk.carryMesh.position.set(0, 2.0, 0); player.root.add(pk.carryMesh);
    }
    const carryInfo = () => { const b = pk.carry; if (!b) return 'Ambil buku di troli'; return `📕 “${b.tajuk}” · kulit ${PUSTAKA.COLOUR_NAME[b.rak]}, letak di rak ${PUSTAKA.COLOUR_NAME[b.rak]}`; };
    interact.add({ id: 'kerja-pustaka-mula', at: TROLI, radius: 2.4, label: 'Mula Kerja · Pustakawan', enabled: () => !active, onUse: async () => { await intro('pustaka', 'karim.pustaka'); startPustaka(); } });
    interact.add({ id: 'kerja-pustaka-ambil', at: TROLI, radius: 2.4, label: 'Ambil buku dari troli', enabled: () => active?.job === 'pustaka' && !pk.carry && pk.i < pk.books.length,
      onUse: async () => { setCarry(pk.books[pk.i]); audio.sfx('buka'); pk.hud?.set(pk.done / pk.books.length, carryInfo()); } });
    for (const r of PUSTAKA.RAK) interact.add({ id: 'kerja-rak-' + r.id, at: RAK_AT[r.id], radius: 2.2, label: `Letak buku di Rak ${r.nama}`, enabled: () => active?.job === 'pustaka' && !!pk.carry,
      onUse: async () => {
        if (pk.carry.rak !== r.id) { audio.sfx('salah'); ui.toast('Bukan rak ini. Lihat warna kulit buku.', 'batal'); return; }   // neutral, free retry
        audio.sfx('betul'); setCarry(null); pk.i++; pk.done++; pk.hud.set(pk.done / pk.books.length, `Buku: ${pk.done}/${pk.books.length}`);
        if (pk.done >= pk.books.length) { const n = pk.books.length; pk.group?.removeFromParent(); pk.group = null; await finish('pustaka', n, n); await say(ctx, ['sofia.done']); }
      } });

    // ═══ 3. PEMBANTU KEDAI BAJU ════════════════════════════════════════
    signPost(ctx, { at: SITE.baju.at, text: 'Kerja: Kedai Baju', colour: 0x2E8B57 });
    async function runCustomer(c, n, total) {
      const eq = {}, W = WARDROBE, wrap = ui.el('div', '');
      const slotsFor = W.SLOTS.filter((s) => garmentsFor(c.frame, s.id).length);
      const hdr = ui.el('div', 'rp-who', `<div class="rp-ico">${c.frame === 'lelaki' ? '🧔' : '🧕'}</div><div><div class="rp-name">${ui.esc(c.nama)} (${n}/${total})</div><div class="rp-sub">${ui.esc(c.nama)} ${ui.esc(c.sebab)}. Pilih pakaian yang sesuai.</div></div>`);
      const doll = ui.el('div', 'rp-doll'), opts = ui.el('div', ''), zones = ui.el('div', 'rp-chips'), props = ui.el('div', 'rp-chips'), msg = ui.el('div', 'rp-note'), go = ui.button('Sudah Kemas ✓', () => closeOf(go, 'ok'), { kind: 'sah' }), quit = ui.button('Berhenti', () => closeOf(quit, 'quit'), { kind: 'ghost' });
      const brow = ui.el('div', 'panel-btns rp-sticky'); brow.append(quit, go);
      wrap.append(hdr, doll, opts, zones, props, msg, brow);
      const col = (g, d) => hex(g ? g.warna : d);
      function refresh() {
        doll.innerHTML = `<i style="width:34px;height:20px;background:${col(eq.kepala, 0xd9a07a)}"></i><i style="width:56px;height:46px;background:${col(eq.atas, 0xdddddd)}"></i><i style="width:46px;height:50px;background:${col(eq.bawah, 0xdddddd)}"></i>`;
        const j = judge(c.frame, eq);
        zones.innerHTML = W.ZONES[c.frame].map((z) => `<span class="rp-chip ${j.covered[z.id] === 'ok' ? 'ok' : ''}">${j.covered[z.id] === 'ok' ? '✓' : '○'} ${ui.esc(z.label)}</span>`).join('');
        props.innerHTML = W.PROPERTIES.map((p) => `<span class="rp-chip ${j.unmet[p.id] ? '' : 'ok'}">${j.unmet[p.id] ? '○' : '✓'} ${ui.esc(p.label)}</span>`).join('');
        msg.className = 'rp-note ' + (j.done ? 'sah' : ''); msg.textContent = j.message || '';
        go.toggleAttribute('disabled', !j.done);
        opts.querySelectorAll('.rp-opt').forEach((b) => b.classList.toggle('on', eq[b.dataset.slot]?.id === b.dataset.id));
      }
      for (const s of slotsFor) {
        opts.appendChild(ui.el('div', 'rp-sub', `<b>${s.label}</b>`));
        const r = ui.el('div', 'rp-slotrow');
        for (const g of garmentsFor(c.frame, s.id)) {
          const b = ui.el('button', 'rp-opt', `<span class="rp-swatch" style="background:${hex(g.warna)}"></span>${ui.esc(g.label)}`); b.dataset.slot = s.id; b.dataset.id = g.id;
          b.onclick = () => { audio.sfx('klik'); eq[s.id] = eq[s.id]?.id === g.id ? null : g; refresh(); }; r.appendChild(b);
        }
        opts.appendChild(r);
      }
      refresh();
      return modal(ctx, { title: '👕 Pelanggan', body: wrap, buttons: [], closable: false });
    }
    async function startBaju() {
      if (busy()) return;
      active = { job: 'baju', t0: performance.now() }; bus.emit('kerja:mula', { job: 'baju' });
      await say(ctx, ['faiz.job1']);
      const list = shuffle(PELANGGAN).slice(0, JOBS.baju.units); let done = 0;
      for (let i = 0; i < list.length; i++) {
        const r = await runCustomer(list[i], i + 1, list.length);
        if (r !== 'ok') { cancel('baju'); return; }
        done++; audio.sfx('betul'); ui.toast(`${list[i].nama} dah kemas! ✓`, 'sah');
      }
      await finish('baju', done, list.length); await say(ctx, ['faiz.job2']);
    }
    interact.add({ id: 'kerja-baju', at: SITE.baju.at, radius: 2.6, label: 'Mula Kerja · Kedai Baju', enabled: () => !active, onUse: async () => { await intro('baju', 'karim.baju'); await startBaju(); } });
  },
  update(dt, ctx) { ctx.kerja?.tick?.(dt); },
};
