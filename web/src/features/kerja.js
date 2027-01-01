// Kerja: Papan Kerja + Pak Long Karim, and three jobs - Tukang Sapu, Pustakawan, Pembantu Kedai Baju.
// Pay only via state.addWang with the fixed formula (data/roleplay/jobs.js). Money comes from work only.
// Every job is done with the hands: the body reaches the real spot, the thing changes hands on the frame of contact, and the tasks follow a
// fixed rotation by shift number (red line 2: no luck).
import './telefon.css';
import './kerja.css';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../world/util.js';
import { label, kecilkan } from '../world/npc.js';
import { box, rbox, tube, paint } from '../world/vehicles.js';
import { kerja as K, genggam } from '../avatar/pose-kerja.js';
import { garmentMesh, customerLook } from './baju.js';
import { JOBS, jobLevel, payFor, SAPU, PUSTAKA, PELANGGAN, WARDROBE, garmentsFor, judge } from '../data/roleplay/jobs.js';
import { modal, say, makeNpc, signPost, sleep, hex, closeOf } from '../data/roleplay/util.js';
const { sin, cos, min, max, PI, hypot, atan2 } = Math, sm = (x) => { x = max(0, min(1, x)); return x * x * (3 - 2 * x); };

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

    // ── one body action at a time: walk to the spot, turn to the thing, play the pose while onK(0..1) moves the thing ──
    let aksi = null; const V = new THREE.Vector3(), lit = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    /** target = [x, y, z] in the world for the hands. false = the job was stopped meanwhile */
    async function buat(anim, sec, target, onK, stand) {
      const me = active, p = player.position; player.freeze();
      try {
        if (stand && hypot(p.x - stand[0], p.z - stand[1]) > 0.12) { const t = setTimeout(player.stopWalk, 1500); await player.walkTo(stand[0], stand[1], 2.6); clearTimeout(t); if (active !== me) return false; }
        await new Promise((res) => { aksi = { t: -0.22, sec, onK, res, target }; K.k = 0; if (target) aim(target); player.holdAnim(anim); }); return active === me;
      } finally { player.releaseAnim(); player.unfreeze(); }
    }
    function aim([x, y, z]) { const p = player.position, d = min(0.52, hypot(x - p.x, z - p.z)); aksi.yaw = atan2(x - p.x, z - p.z); K.x = 0; K.y = y - p.y; K.z = d; }
    function tickAksi(dt) {
      if (!aksi) return; const a = aksi, r = player.root; if (a.yaw != null) { const d = a.yaw - r.rotation.y; r.rotation.y += atan2(sin(d), cos(d)) * min(1, dt * 14); }
      a.t += dt; K.k = max(0, min(1, a.t / a.sec)); a.onK?.(K.k); if (a.t >= a.sec) { aksi = null; a.res(); }
    }
    const henti = () => { const a = aksi; aksi = null; a?.res(); player.stopWalk(); };
    /** where the pose holds its thing, in the world */
    const pegangan = (out) => { const q = player.avatar.prop; q.updateWorldMatrix(true, false); return q.getWorldPosition(out); };

    // ── finish a shift: fixed formula, paid once, levels by shift count ──
    async function finish(job, done, total) {
      const el = secs(), J = JOBS[job], r = row(job), before = jobLevel(job, r.shifts).level;
      active = null; document.querySelector('.rp-hud')?.remove();
      let pay = payFor(job, r.shifts, done, total);
      const tooFast = el < J.minSeconds;     // a shift faster than minSeconds is refused (client claims aren't facts)
      if (tooFast) pay = 0;
      if (!tooFast) {   // a refused shift is not counted at all
        state.update('kerja', (k) => { const x = (k[job] ||= { shifts: 0, earned: 0 }); x.shifts += 1; x.earned += pay; });
        state.update('firstDone', (f) => { f['kerja_' + job] = true; f.kerja = true; });
        if (pay > 0) { state.addWang(pay, 'kerja'); audio.sfx('syiling'); }
      }
      const after = jobLevel(job, row(job).shifts);
      if (!tooFast && done) { audio.sfx('sorak'); ctx.world.fx?.confetti(player.position); player.emote('sorak', 1.5); player.freeze(); await sleep(1500); player.unfreeze(); }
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
      if (job === 'baju') endBaju();
      active = null; henti(); document.querySelector('.rp-hud')?.remove(); ui.toast('Kerja dihentikan. Tiada gaji.', 'batal');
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
    const LEAVES = SAPU.TOTAL_LEAVES, MIN_OWN = 5, JOIN_MIN = 10, BROOM = [0x8A6A43, 0xB8863B, 0xC9A15C, 0xE0A03C, 0x2C8F5F], STROKE = 0.52, PILE = 4.2;
    const sapu = { on: false, leaves: [], heaps: [], own: 0, others: 0, round: 0, shared: false, gone: new Set(), press: false, s: -1, hit: false, fase: 0 }, M4 = new THREE.Matrix4(), DUM = new THREE.Object3D();
    const roundOf = () => (sapu.gone.size ? Math.floor(sapu.gone.values().next().value / LEAVES) : -1), TONG = [P.sapuStesen[0] + 1.6, P.sapuStesen[1] + 0.4];
    const papan = {}; papan.sapu = signPost(ctx, { at: P.sapuStesen, text: 'Stesen Sapu', colour: 0xB4802E }); papan.sapu.children[1].onBeforeRender = kecilkan;
    const broomGeo = (c) => mergeGeometries([tube([0, -0.7, 0], [0, 0.24, 0], 0.017, 0x8a6a43, 8), tube([0, 0.2, 0], [0, 0.26, 0], 0.022, 0x24324a, 8), rbox(0.15, 0.08, 0.07, 0.02, 0xb5523b, 0, -0.7, 0), ...[-3, -2, -1, 0, 1, 2, 3].map((i) => tube([i * 0.018, -0.72, 0], [i * 0.048, -0.965, i % 2 ? 0.018 : -0.012], 0.021, i % 2 ? c : new THREE.Color(c).multiplyScalar(0.82).getHex(), 5))]);
    const basketGeo = () => { const c = 0xc99a5c, d = 0xa87a40, out = [paint(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 12).translate(0, -0.11, 0), d)]; for (let i = 0; i < 4; i++) out.push(paint(new THREE.CylinderGeometry(0.155 + i * 0.012, 0.145 + i * 0.012, 0.05, 12, 1, true).translate(0, -0.085 + i * 0.055, 0), i % 2 ? d : c)); out.push(paint(new THREE.TorusGeometry(0.193, 0.014, 5, 14).rotateX(PI / 2).translate(0, 0.108, 0), d), tube([-0.19, 0.1, 0], [-0.21, 0.02, 0.02], 0.012, d), tube([0.19, 0.1, 0], [0.21, 0.02, 0.02], 0.012, d)); return mergeGeometries(out); };
    /** a dry leaf: a pointed oval, folded along the middle */
    const leafGeo = () => { const w = 0.12, l = 0.24, g = new THREE.BufferGeometry(), pt = [[0, 0, -l], [w * 0.8, 0.018, -l * 0.35], [w, 0.024, l * 0.2], [0, 0, l], [-w, 0.024, l * 0.2], [-w * 0.8, 0.018, -l * 0.35]], v = []; for (const [a, b, c] of [[0, 3, 1], [1, 3, 2], [0, 5, 3], [5, 4, 3]]) v.push(...pt[a], ...pt[b], ...pt[c]); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; };
    function startSapu() {
      if (busy()) return;
      active = { job: 'sapu', t0: performance.now() };
      sapu.shared = !!ctx.net?.room; sapu.round = Math.max(0, roundOf()); if (sapu.shared && LEAVES - sapu.gone.size < JOIN_MIN) sapu.round++;
      const n = row('sapu').shifts, R = rng(sapu.shared ? 7001 + sapu.round * 97 : 301 + n * 13), [cx, cz] = P.sapuStesen, [hx, hz] = SAPU.AREA_HALF, g = sapu.group = new THREE.Group(); scene.add(g);
      const pola = sapu.shared ? 0 : n % 3;   // where the wind left them: all over / in five drifts / in two winding lines. A shared floor keeps pattern 0 so all children see the same leaves
      const im = sapu.im = new THREE.InstancedMesh(leafGeo(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true }), LEAVES); im.frustumCulled = false; im.castShadow = true; g.add(im);
      sapu.marks = new THREE.InstancedMesh(new THREE.ConeGeometry(0.16, 0.3, 8).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffc83d }), 3); sapu.marks.count = 0; sapu.marks.frustumCulled = false; g.add(sapu.marks);
      const ty = gy(...TONG), tong = new THREE.Mesh(mergeGeometries([paint(new THREE.CylinderGeometry(0.34, 0.27, 0.72, 14, 1, true).translate(0, 0.38, 0), 0x2c8f5f), paint(new THREE.CylinderGeometry(0.31, 0.25, 0.7, 14, 1, true).scale(-1, 1, 1).translate(0, 0.38, 0), 0x1e5e40), paint(new THREE.TorusGeometry(0.34, 0.03, 6, 16).rotateX(PI / 2).translate(0, 0.74, 0), 0x24724c), paint(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 14).translate(0, 0.03, 0), 0x1e5e40), ...[0.25, 0.52].map((y) => paint(new THREE.TorusGeometry(0.275 + y * 0.1, 0.014, 5, 16).rotateX(PI / 2).translate(0, y, 0), 0x24724c))]), lit()); tong.position.set(TONG[0], ty, TONG[1]); tong.castShadow = true; g.add(tong);
      sapu.leaves = []; sapu.heaps = []; let tries = 0; const col = new THREE.Color(), knot = Array.from({ length: 5 }, () => [(R() - 0.5) * 1.6 * hx, (R() - 0.5) * 1.6 * hz]);
      while (sapu.leaves.length < LEAVES && tries++ < 4000) {
        const i = sapu.leaves.length; let x = cx + (R() - 0.5) * 2 * hx, z = cz + (R() - 0.5) * 2 * hz;
        if (pola === 1 && tries < 3000) { const q = knot[i % 5]; x = cx + max(-hx, min(hx, q[0] + (R() - 0.5) * 4)); z = cz + max(-hz, min(hz, q[1] + (R() - 0.5) * 4)); } else if (pola === 2 && tries < 3000) z = cz + (i % 2 ? 0.45 : -0.45) * hz + sin((x - cx) * 0.6) * 1.8 + (R() - 0.5) * 1.6;
        if (blocked(x, z, 0.5) || Math.hypot(x - cx, z - cz) < 1.2 || Math.hypot(x - TONG[0], z - TONG[1]) < 0.9) continue;
        im.setColorAt(i, col.set(SAPU.COLOURS[(R() * SAPU.COLOURS.length) | 0])); sapu.leaves.push({ x, z, y: gy(x, z) + 0.055, r: R() * 6.28, s: 0.8 + R() * 0.4, state: 0, t: 0 }); drawLeaf(i);
      }
      Object.assign(sapu, { on: true, own: 0, others: 0, press: false, s: -1, fase: 0, n: 0 }); K.s = 0;
      genggam(player.avatar, 'sapuan', broomGeo(BROOM[Math.min(4, jobLevel('sapu', n).level - 1)]));
      sapu.hud = hud('Tukang Sapu', `Daun: 0/${sapu.leaves.length}`);
      const btn = sapu.btn = ui.button('Sapu', () => { if (!sapu.held) sapu.press = 'once'; sapu.held = false; }, { kind: 'gold' }); btn.classList.add('rp-sweep-btn');
      btn.addEventListener('pointerdown', () => { sapu.press = sapu.held = true; }); for (const e of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(e, () => { if (sapu.press === true) sapu.press = false; });
      sapu.hud.el.lastChild.insertBefore(btn, sapu.hud.el.lastChild.lastChild);
      count(); if (sapu.shared) takeGone();
      ui.toast(ctx.input.isTouch ? 'Tahan butang Sapu sambil jalan ke arah daun.' : 'Tahan Space (atau butang Sapu) sambil jalan ke arah daun.', 'info', 4500); audio.hold('kerja', 'kerja'); bus.emit('kerja:mula', { job: 'sapu' });
    }
    // Space sweeps while the broom is out (it must not jump as well); a tap is one stroke, holding keeps going
    addEventListener('keydown', (e) => { if (e.code !== 'Space' || !sapu.on || sapu.fase || ui.modalOpen) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) sapu.press = true; }, true);
    addEventListener('keyup', (e) => { if (e.code === 'Space' && sapu.press === true) sapu.press = 'once'; }, true); addEventListener('blur', () => { sapu.press = false; });
    // leaf states: 0 on the ground, 1 swept and tumbling to its heap, 2 gone (a friend's, or in the bin), 3 lying in a heap, 4 hopping into the basket or the bin
    function drawLeaf(i) {
      const l = sapu.leaves[i], k = sm(l.t); DUM.rotation.set(0, l.r, 0); DUM.position.set(l.x, l.y, l.z); DUM.scale.setScalar(l.s);
      if (l.state === 1) { DUM.position.set(l.x + (l.tx - l.x) * k, l.y + (l.ty - l.y) * k + Math.abs(sin(l.t * PI * 2)) * 0.28 * (1 - l.t * 0.6), l.z + (l.tz - l.z) * k); DUM.rotation.set(k * 6.28, l.r + k * 5, sin(l.t * 9) * 0.8 * (1 - l.t)); } else if (l.state === 3) { DUM.position.set(l.tx, l.ty, l.tz); DUM.rotation.set(l.tilt, l.r + 5, l.tilt * 0.7); } else if (l.state === 4) { DUM.position.set(l.fx + (l.tx - l.fx) * k, l.fy + (l.ty - l.fy) * k + sin(l.t * PI) * 0.3, l.fz + (l.tz - l.fz) * k); DUM.rotation.set(k * 9, l.r, k * 5); } else if (l.state === 2) DUM.scale.setScalar(0);
      DUM.updateMatrix(); sapu.im.setMatrixAt(i, DUM.matrix); sapu.im.instanceMatrix.needsUpdate = true;
    }
    /** sweep leaf i ahead of the broom; it ends on the nearest heap, or starts one */
    function swept(i, fx, fz) {
      const l = sapu.leaves[i], x = l.x + fx * SAPU.LEAF_MOVE, z = l.z + fz * SAPU.LEAF_MOVE; let h = null, d = PILE; for (const q of sapu.heaps) { const e = hypot(q.x - x, q.z - z); if (e < d) { d = e; h = q; } }
      if (!h) { const ok = !blocked(x, z, 0.4); sapu.heaps.push(h = { x: ok ? x : l.x, z: ok ? z : l.z, n: 0, leaves: [] }); }
      const a = h.n * 2.4, r = 0.085 * Math.sqrt(h.n % 14), up = Math.floor(h.n / 14) * 0.09 + max(0, 0.16 - r * 0.42) * min(1, h.n / 8); h.n++; h.leaves.push(i);
      Object.assign(l, { state: 1, t: -hypot(l.x - player.position.x, l.z - player.position.z) * 0.05, tx: h.x + cos(a) * r, tz: h.z + sin(a) * r, ty: gy(h.x, h.z) + 0.06 + up, tilt: sin(a * 3) * 0.35, dur: 0.45 + hypot(h.x - l.x, h.z - l.z) * 0.16 });
    }
    const count = () => { const n = sapu.own + sapu.others, N = Math.max(1, sapu.leaves.length); if (!sapu.fase) sapu.hud?.set(n / N * 0.75, `Daun: ${n}/${sapu.leaves.length}`); };
    function endSapuProps() { sapu.on = false; sapu.press = false; ctx.world.clearMarker?.(); audio.release('kerja'); player.avatar.work(''); sapu.group?.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); }); sapu.group?.removeFromParent(); sapu.group = null; }
    function netGone(ids) { for (const i of ids) { const r = Math.floor(i / LEAVES), c = roundOf(); if (r > c) sapu.gone.clear(); if (r >= c) sapu.gone.add(i); } if (sapu.on && sapu.shared) takeGone(); }
    function takeGone() { const over = roundOf() > sapu.round; sapu.leaves.forEach((l, i) => { if (!l.state && (over || sapu.gone.has(sapu.round * LEAVES + i))) { l.state = 2; drawLeaf(i); sapu.others++; } }); count(); }
    bus.on('net:sapu_leaf', (d) => netGone(d.data.ids)); bus.on('net:sapu_all', (d) => netGone(d.ids)); bus.on('net:left', () => sapu.gone.clear());
    interact.add({ id: 'kerja-sapu', at: P.sapuStesen, radius: 2.6, label: 'Mula Kerja · Tukang Sapu', enabled: () => !active, onUse: async () => { await intro('sapu', 'karim.sapu'); startSapu(); } });
    function stroke(dt) {
      const go = sapu.press && !ui.modalOpen && !player.frozen; if (sapu.s < 0) { if (!go) return; sapu.s = 0; sapu.hit = false; K.side = -K.side; if (sapu.press === 'once') sapu.press = false; }
      sapu.s = min(1, sapu.s + dt / STROKE); K.s = sapu.s;
      if (!sapu.hit && sapu.s >= 0.4) {
        sapu.hit = true; const yaw = player.root.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw), p = player.position, hx = p.x + fx * SAPU.SWEEP_REACH, hz = p.z + fz * SAPU.SWEEP_REACH;
        const rad = SAPU.SWEEP_RADIUS * (1 + 0.08 * (jobLevel('sapu', row('sapu').shifts).level - 1)), got = [];
        sapu.leaves.forEach((l, i) => { if (!l.state && Math.hypot(l.x - hx, l.z - hz) <= rad) { swept(i, fx, fz); got.push(sapu.round * LEAVES + i); } });
        ctx.world.fx?.puff(p.x + fx * 0.8, gy(p.x, p.z), p.z + fz * 0.8, got.length ? 4 : 1); audio.sfx('klik', got.length ? 0.05 : 0.02);
        if (got.length && sapu.shared && ctx.net?.room) { ctx.net.broadcast('sapu_leaf', { ids: got }); netGone(got); }
      }
      if (sapu.s >= 1) { sapu.s = -1; K.s = 0; }
    }
    /** a heap goes into the basket, or the basket into the bin: leaves hop to `to` one after another */
    function hop(list, from, to, gap) { list.forEach((i, n) => { const l = sapu.leaves[i], f = from ?? [l.tx, l.ty, l.tz]; Object.assign(l, { state: 4, t: -n * gap, fx: f[0], fy: f[1], fz: f[2], tx: to[0], ty: to[1], tz: to[2], dur: 0.32 }); }); }
    async function kutip(h) {
      sapu.sibuk = true; const p = player.position, dx = p.x - h.x, dz = p.z - h.z, d = max(0.01, hypot(dx, dz)); let taken = false;
      const ok = await buat('kutip', 1.05, [h.x, gy(h.x, h.z) + 0.1, h.z], (k) => { if (k > 0.42 && !taken) { taken = true; const b = pegangan(V); hop(h.leaves, null, [b.x, b.y, b.z], 0.012); audio.sfx('buka', 0.08); ctx.world.fx?.puff(h.x, gy(h.x, h.z), h.z, 4); } }, [h.x + dx / d * 0.55, h.z + dz / d * 0.55]);
      sapu.sibuk = false; if (!ok) return; h.done = true; sapu.n++; const left = sapu.heaps.filter((q) => !q.done).length; sapu.hud.set(0.75 + 0.2 * sapu.n / sapu.heaps.length, left ? `Timbunan: ${sapu.n}/${sapu.heaps.length}` : 'Buang ke dalam tong hijau');
    }
    async function buang() {
      sapu.sibuk = true; const p = player.position, d = max(0.01, hypot(p.x - TONG[0], p.z - TONG[1])), y = gy(...TONG); let poured = false;
      const ok = await buat('tuang', 1.5, [TONG[0], y + 0.8, TONG[1]], (k) => { if (k > 0.36 && !poured) { poured = true; const b = pegangan(V); hop(sapu.heaps.flatMap((h) => h.leaves), [b.x, b.y, b.z], [TONG[0], y + 0.4, TONG[1]], 0.014); audio.sfx('hantar', 0.1); } }, [TONG[0] + (p.x - TONG[0]) / d * 0.72, TONG[1] + (p.z - TONG[1]) / d * 0.72]);
      sapu.sibuk = false; if (!ok) return; ctx.world.fx?.puff(TONG[0], y + 0.7, TONG[1], 6); sapu.hud.set(1, 'Siap!'); siapSapu();
    }
    function siapSapu() { const n = sapu.own >= MIN_OWN ? sapu.own + sapu.others : sapu.own, total = sapu.leaves.length; endSapuProps(); ui.toast(SAPU.COPY.done.replace('✓ ', ''), 'sah'); finish('sapu', n, total).then(() => say(ctx, ['karim.sapuselesai'])); }
    function updateSapu(dt) {
      if (!sapu.on) return; sapu.hud?.clock();
      for (let i = 0; i < sapu.leaves.length; i++) { const l = sapu.leaves[i]; if (l.state !== 1 && l.state !== 4) continue; l.t = min(1, l.t + dt / l.dur); if (l.t >= 1) { if (l.state === 1) { l.state = 3; sapu.own++; count(); } else l.state = 2; } if (l.t >= 0) drawLeaf(i); }
      const p = player.position; let near = null;
      if (!sapu.fase) {
        stroke(dt); const left = sapu.leaves.filter((l) => !l.state); mark3(left.length <= 3 ? left : []);   // arrows over the last few, so nobody hunts for a hidden leaf
        if (sapu.own + sapu.others < sapu.leaves.length) return; if (!sapu.heaps.length) return siapSapu();
        sapu.fase = 1; sapu.press = false; K.s = 0; sapu.btn.remove(); genggam(player.avatar, 'bakul', basketGeo()); sapu.hud.set(0.75, `Timbunan: 0/${sapu.heaps.length}`); audio.sfx('betul'); ui.toast('Bagus! Sekarang kutip timbunan daun dengan bakul.', 'info', 3500);
      } else {
        const left = sapu.heaps.filter((h) => !h.done); mark3(left.length ? left.sort((a, b) => hypot(a.x - p.x, a.z - p.z) - hypot(b.x - p.x, b.z - p.z)).slice(0, 3) : [{ x: TONG[0], z: TONG[1], y: gy(...TONG) + 0.3 }]);
        near = left[0]; if (sapu.sibuk || ui.modalOpen || player.frozen || player.airborne) return; if (near) { if (hypot(near.x - p.x, near.z - p.z) < 1) kutip(near); } else if (hypot(TONG[0] - p.x, TONG[1] - p.z) < 1.25) buang();
      }
    }
    function mark3(list) { const m = sapu.marks; m.count = list.length; list.forEach((l, i) => m.setMatrixAt(i, M4.makeTranslation(l.x, (l.y ?? gy(l.x, l.z)) + 1.1 + Math.sin(performance.now() / 250) * 0.12, l.z))); if (m.count) m.instanceMatrix.needsUpdate = true; }

    ctx.kerja.tick = (dt) => { tickAksi(dt); for (const k in papan) papan[k].visible = active?.job !== k; if (active?.job === 'sapu') updateSapu(dt); else if (active?.job === 'pustaka') updatePustaka(dt); else if (active?.job === 'baju') updateBaju(dt); };

    // ═══ 2. PUSTAKAWAN ═════════════════════════════════════════════════
    const [lcx, lcz] = P.pustakaKaunter, TROLI = [lcx - 5.5, lcz + 1], TZ = TROLI[1] - 0.9;   // 5+ m from the Kuiz counter so the two prompts never overlap
    const RAK_AT = { fiqh: [lcx - 6.9, lcz - 6], tauhid: [lcx - 3.5, lcz - 6], sirah: [lcx + 3.5, lcz - 6], akhlak: [lcx + 6.9, lcz - 6] };
    papan.pustaka = signPost(ctx, { at: TROLI, text: 'Troli Buku', colour: 0x6B5A44 }); papan.pustaka.children[1].onBeforeRender = kecilkan;
    // Kak Sofia's NPC is built by kuiz.js (same library); we only borrow her voice lines.
    // Order of the shelves in a shift: every shelf twice, never the same one twice running; each shift starts one further along.
    const GILIR = [0, 2, 1, 3, 2, 0, 3, 1], pk = { books: [], i: 0, carry: null, done: 0, hud: null, group: null }, BM = new THREE.Matrix4(), BP = new THREE.Vector3(), BQ = new THREE.Quaternion(), BE = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
    const rakOf = (id) => PUSTAKA.RAK.find((r) => r.id === id), solid = [];   // the job's shelves and trolley are only solid while they stand there
    const wall = (x, z, w, d, h) => { const b = { min: { x: x - w / 2, y: 0, z: z - d / 2 }, max: { x: x + w / 2, y: 0, z: z + d / 2 } }; ctx.world.colliders.push(b); solid.push([b, h]); };
    for (const [x, z] of Object.values(RAK_AT)) wall(x, z, 1.9, 0.5, 1.8); wall(TROLI[0], TZ, 1.5, 0.6, 0.95);
    /** open bookcase, front at +z: coloured frame, two boards of cream and brown books with a gap for the new ones */
    function rakGeo(c) {
      const dark = new THREE.Color(c).multiplyScalar(0.72).getHex(), out = [box(1.8, 1.72, 0.04, dark, 0, 0.9, -0.22), rbox(0.07, 1.8, 0.46, 0.02, c, -0.9, 0.9, 0), rbox(0.07, 1.8, 0.46, 0.02, c, 0.9, 0.9, 0), rbox(1.87, 0.09, 0.5, 0.02, c, 0, 1.8, 0), rbox(1.73, 0.12, 0.44, 0.02, c, 0, 0.06, 0), rbox(1.73, 0.05, 0.42, 0.015, 0xf0e2c4, 0, 0.62, 0.01), rbox(1.73, 0.05, 0.42, 0.015, 0xf0e2c4, 0, 1.18, 0.01)];
      const tones = [0xe9dcc0, 0xb98d5e, 0xd9c7a2, 0x9a7650, 0xefe6d2]; [[0.12, 0], [0.645, 1], [1.205, 2]].forEach(([y, s]) => { for (let i = 0; i < 17; i++) { const x = -0.82 + i * 0.1; if (s < 2 && x > -0.12 && x < 0.5) continue; const h = 0.3 + ((i * 7 + s * 3) % 5) * 0.024; out.push(rbox(0.085, h, 0.26, 0.008, tones[(i * 3 + s) % 5], x, y + h / 2 + 0.002, 0.04)); } }); return mergeGeometries(out);
    }
    /** where book number n (0, 1) of a shelf stands: low board, then the middle one */
    const slot = (id, n) => { const [x, z] = RAK_AT[id], y = gy(x, z); return [x + 0.1 + n * 0.1, y + (n % 2 ? 0.645 : 0.12) + 0.19, z + 0.07]; };
    const setBook = (i, x, y, z, rx, ry, rz) => { pk.im.setMatrixAt(i, BM.compose(BP.set(x, y, z), BQ.setFromEuler(BE.set(rx, ry, rz)), ONE)); pk.im.instanceMatrix.needsUpdate = true; };
    const inTroli = (i) => [TROLI[0] - 0.48 + (i % 4) * 0.32, gy(...TROLI) + 0.785 + 0.078 * (1 - Math.floor(i / 4)), TZ + 0.08];
    function startPustaka() {
      if (busy()) return;
      const rak = PUSTAKA.RAK, n = row('pustaka').shifts, N = JOBS.pustaka.units, seen = {};
      pk.books = Array.from({ length: N }, (_, i) => { const r = rak[(GILIR[i % 8] + n) % 4], t = PUSTAKA.TAJUK[r.id], k = seen[r.id] = (seen[r.id] ?? -1) + 1; return { rak: r.id, k, tajuk: t[(n + k * 2) % t.length] }; });
      pk.i = 0; pk.carry = null; pk.done = 0; pk.fly = null; active = { job: 'pustaka', t0: performance.now() };
      const g = new THREE.Group(); scene.add(g); pk.group = g; const parts = [], add = (geo, x, z) => parts.push(geo.translate(x, gy(x, z), z));
      for (const r of rak) { const [x, z] = RAK_AT[r.id]; add(rakGeo(r.colour), x, z); const t = label('Rak ' + r.nama, { bg: hex(r.colour), size: 44 }), l = new THREE.Mesh(new THREE.PlaneGeometry(t.scale.x * 0.8, t.scale.y * 0.8), new THREE.MeshBasicMaterial({ map: t.material.map, transparent: true })); t.material.dispose(); l.position.set(x, gy(x, z) + 2.02, z + 0.02); g.add(l); }
      const m = 0x8a5a33, d = 0x5e3b22; add(mergeGeometries([rbox(1.5, 0.05, 0.6, 0.02, m, 0, 0.72, 0), rbox(1.5, 0.05, 0.6, 0.02, m, 0, 0.25, 0), box(1.5, 0.09, 0.03, d, 0, 0.77, -0.29), ...[-0.7, 0.7].flatMap((a) => [...[-0.26, 0.26].flatMap((b) => [rbox(0.05, 0.86, 0.05, 0.012, d, a, 0.51, b), paint(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 10).rotateZ(PI / 2).translate(a, 0.056, b), 0x2b2f36)]), tube([a, 0.92, -0.26], [a, 0.92, 0.26], 0.018, d)])]), TROLI[0], TZ);
      const mesh = pk.mesh = new THREE.Mesh(mergeGeometries(parts), lit()); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
      // one closed book, 0.38 tall, spine to +z: the cover takes the shelf's colour from the instance, the pages stay cream
      const cover = [rbox(0.075, 0.38, 0.27, 0.012, 0xffffff, 0, 0, 0)], im = pk.im = new THREE.InstancedMesh(mergeGeometries([...cover, box(0.077, 0.03, 0.272, 0xe8c66a, 0, 0.11, 0), box(0.055, 0.384, 0.24, 0xd8d8d8, 0, 0, -0.018)]), lit(), N); im.frustumCulled = false; im.castShadow = true; g.add(im);
      pk.books.forEach((b, i) => { im.setColorAt(i, new THREE.Color(rakOf(b.rak).colour).multiplyScalar(0.9)); const [x, y, z] = inTroli(i); setBook(i, x, y, z, 0, PI / 2, PI / 2); });
      pk.gap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.29), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.5, depthWrite: false })); pk.gap.visible = false; g.add(pk.gap);
      for (const [b, h] of solid) b.max.y = h; const p = player.position; ctx.world.grid.push(p, 0.3, p.y); audio.hold('kerja', 'kerja');
      pk.pitch = player.camera.pitch; player.camera.yaw = 0; player.camera.pitch = 0.75; pk.hud = hud('Pustakawan', 'Ambil buku di troli'); ctx.world.marker?.([TROLI[0], TROLI[1] - 0.3]);
      say(ctx, ['sofia.start']);
      bus.emit('kerja:mula', { job: 'pustaka' });
    }
    function endPustaka() { if (pk.group) player.camera.pitch = pk.pitch; pk.carry = null; pk.fly = null; player.avatar.work(''); audio.release('kerja'); ctx.world.clearMarker?.(); for (const [b] of solid) b.max.y = 0; pk.group?.traverse((m) => { m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose(); }); pk.group?.removeFromParent(); pk.group = null; }
    const carryInfo = () => { const b = pk.carry; return b ? `“${b.tajuk}” · kulit ${PUSTAKA.COLOUR_NAME[b.rak]}, letak di rak ${PUSTAKA.COLOUR_NAME[b.rak]}` : `Buku: ${pk.done}/${pk.books.length} · ambil lagi di troli`; };
    /** the held book lies on the forearms; while it changes hands it glides from / to its place */
    function updatePustaka() {
      pk.hud?.clock(); if (!pk.group) return; const f = pk.fly; pk.gap.visible = !!pk.carry && !f; if (pk.gap.visible) { pk.gap.position.set(...slot(pk.carry.rak, pk.carry.k)); pk.gap.material.opacity = 0.35 + 0.25 * sin(performance.now() / 180); }
      if (!pk.carry && !f) return; const i = pk.i, h0 = player.root.rotation.y + PI / 2, hy = atan2(sin(h0), cos(h0)), q = pegangan(V); let k = 0, a = null; if (f) { k = f.k; a = f.at; } const [x, y, z, , r2, rz] = a ?? [0, 0, 0, 0, 0, 0], mixv = (u, v) => u + (v - u) * k;
      setBook(i, a ? mixv(q.x, x) : q.x, a ? mixv(q.y, y) + sin(k * PI) * 0.05 : q.y, a ? mixv(q.z, z) : q.z, 0, a ? mixv(hy, r2) : hy, a ? mixv(PI / 2, rz) : PI / 2);
    }
    async function ambilBuku() {
      const b = pk.books[pk.i], [x, y, z] = inTroli(pk.i); let got = false; ctx.world.clearMarker?.();
      const ok = await buat('ambil', 0.8, [x, y, z], (k) => { if (k > 0.45 && !got) { got = true; pk.carry = b; player.avatar.arms = 'carry'; audio.sfx('buka'); } pk.fly = got ? { k: 1 - sm((k - 0.45) / 0.45), at: [x, y, z, 0, PI / 2, PI / 2] } : null; }, [x, TZ + (player.position.z < TZ ? -0.63 : 0.63)]);
      pk.fly = null; if (!ok) return; genggam(player.avatar, 'carry', null); player.avatar.arms = 'carry'; pk.hud.set(pk.done / pk.books.length, carryInfo()); ctx.world.marker?.([RAK_AT[b.rak][0], RAK_AT[b.rak][1] + 0.9]);
    }
    async function letakBuku() {
      const b = pk.carry, [x, y, z] = slot(b.rak, b.k), i = pk.i; let hit = false; ctx.world.clearMarker?.();
      const ok = await buat('letak', 0.95, [x, y, z], (k) => { pk.fly = { k: sm((k - 0.08) / 0.42), at: [x, y, z, 0, 0, 0] }; if (k > 0.5 && !hit) { hit = true; pk.carry = null; audio.sfx('betul'); ctx.world.fx?.puff(x, y - 0.1, z + 0.2, 4); } if (hit) { pk.fly = null; setBook(i, x, y, z, 0, 0, 0); } }, [x, RAK_AT[b.rak][1] + 0.62]);
      pk.fly = null; if (!ok) return; player.avatar.work(''); pk.i++; pk.done++; pk.hud.set(pk.done / pk.books.length, carryInfo());
      if (pk.done < pk.books.length) return void ctx.world.marker?.([TROLI[0], TROLI[1] - 0.3]);
      const n = pk.books.length; ctx.world.clearMarker?.(); await finish('pustaka', n, n); endPustaka(); await say(ctx, ['sofia.done']);
    }
    interact.add({ id: 'kerja-pustaka-mula', at: TROLI, radius: 2.4, label: 'Mula Kerja · Pustakawan', enabled: () => !active, onUse: async () => { await intro('pustaka', 'karim.pustaka'); startPustaka(); } });
    interact.add({ id: 'kerja-pustaka-ambil', at: TROLI, radius: 2.4, label: 'Ambil buku dari troli', enabled: () => active?.job === 'pustaka' && !pk.carry && pk.i < pk.books.length, onUse: ambilBuku });
    for (const r of PUSTAKA.RAK) interact.add({ id: 'kerja-rak-' + r.id, at: [RAK_AT[r.id][0], RAK_AT[r.id][1] + 0.6], radius: 1.7, label: `Letak buku di Rak ${r.nama}`, enabled: () => active?.job === 'pustaka' && !!pk.carry,
      onUse: async () => {
        if (pk.carry.rak !== r.id) { audio.sfx('salah'); ui.toast('Bukan rak ini. Lihat warna kulit buku.', 'batal'); return; }   // neutral, free retry
        await letakBuku();
      } });

    // ═══ 3. PEMBANTU KEDAI BAJU ════════════════════════════════════════
    // The clothes hang on a rail; the child takes one, carries it to the customer and holds it out. They put it on, and the card at the top says
    // (in the book's own words, judge()) what is still missing. Handing over another one for the same place swaps it.
    papan.baju = signPost(ctx, { at: SITE.baju.at, text: 'Kerja: Kedai Baju', colour: 0x2E8B57 }); papan.baju.children[1].onBeforeRender = kecilkan;
    const RX = SITE.baju.at[0] - 0.1, RZ = SITE.baju.at[1] + 0.2, CUST = [SITE.baju.at[0] + 2.4, SITE.baju.at[1] + 2.2], bj = { items: [], cust: null, eq: {}, carry: null, i: 0, done: 0 };
    const RAIL = { min: { x: RX - 0.18, y: 0, z: RZ - 2.5 }, max: { x: RX + 0.18, y: 0, z: RZ + 2.5 } }; ctx.world.colliders.push(RAIL);
    const say2 = async (lines) => { ctx.clock.pause('kerja:say'); try { await ui.dialog(lines); } finally { ctx.clock.resume('kerja:say'); } };
    const buang3 = (o) => { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); };
    function kad() {
      const c = bj.list[bj.i], W = WARDROBE, j = judge(c.frame, bj.eq), chip = (ok, t) => `<span class="rp-chip ${ok ? 'ok' : ''}">${ok ? '✓' : '·'} ${ui.esc(t)}</span>`, q = (s) => bj.kad.querySelector(s);
      q('.t').textContent = `Pelanggan · ${c.nama} (${bj.i + 1}/${bj.list.length})`; q('.z').innerHTML = W.ZONES[c.frame].map((z) => chip(j.covered[z.id] === 'ok', z.label)).join('') + (c.frame === 'perempuan' ? W.PROPERTIES.map((p) => chip(!j.unmet[p.id], p.label)).join('') : '');
      q('.m').className = 'rp-note m ' + (j.done ? 'sah' : ''); q('.m').textContent = j.message || ''; return j;
    }
    async function startBaju() {
      if (busy()) return;
      active = { job: 'baju', t0: performance.now() }; bus.emit('kerja:mula', { job: 'baju' }); const me = active;
      await say(ctx, ['faiz.job1']); if (active !== me) return;
      const n = JOBS.baju.units, from = (row('baju').shifts * n) % PELANGGAN.length; bj.list = Array.from({ length: n }, (_, i) => PELANGGAN[(from + i) % PELANGGAN.length]); bj.i = bj.done = 0; audio.hold('kerja', 'kerja');
      const g = bj.group = new THREE.Group(), y = gy(RX, RZ); scene.add(g); const rail = new THREE.Mesh(mergeGeometries([tube([0, 1.42, -2.45], [0, 1.42, 2.45], 0.022, 0xd3dae2, 8), ...[-2.35, 0, 2.35].flatMap((z) => [tube([0, 0.03, z], [0, 1.42, z], 0.022, 0x24324a, 8), rbox(0.36, 0.04, 0.08, 0.015, 0x24324a, 0, 0.02, z)])]), lit()); rail.position.set(RX, y, RZ); rail.castShadow = true; g.add(rail);
      RAIL.max.y = 1.4; const p = player.position; ctx.world.grid.push(p, 0.3, p.y);
      const k = bj.kad = ui.el('div', 'bj-kad'); k.innerHTML = '<div class="r"><span class="t"></span></div><div class="rp-chips z"></div><div class="rp-note m"></div>'; k.firstChild.appendChild(ui.button('Berhenti', () => { if (active?.job === 'baju') cancel('baju'); }, { kind: 'ghost' })); ui.slot('topCenter').appendChild(k);
      await pelanggan();
    }
    async function pelanggan() {
      const me = active, c = bj.list[bj.i]; bj.eq = {}; bj.siap = false;
      const n = bj.cust = ctx.world.npc({ id: 'pelanggan', at: [CUST[0] + 1.6, CUST[1] + 1.6], face: -1.5, name: c.nama, look: { preset: c.frame === 'lelaki' ? 'extra_1' : 'extra_2' } }); bj.base = { ...n.avatar.look }; n.avatar.applyLook(customerLook(bj.base, bj.eq, c.frame));
      const gs = WARDROBE.SLOTS.flatMap((s) => garmentsFor(c.frame, s.id)), step = min(0.95, 4.5 / gs.length), y = gy(RX, RZ);
      bj.items = gs.map((gm, i) => { const m = new THREE.Mesh(garmentMesh(gm.id, hex(gm.warna)), lit()); m.castShadow = true; const home = [RX, y + 1.38, RZ + (i - (gs.length - 1) / 2) * step]; m.position.set(...home); m.rotation.y = PI / 2; m.scale.setScalar(1.12); bj.group.add(m); return { g: gm, m, home, t: 1, from: null, off: interact.add({ id: 'kerja-baju-' + gm.id, at: [RX + 0.65, home[2]], radius: 0.85, label: `Ambil ${gm.label}`, enabled: () => active?.job === 'baju' && !bj.carry && !bj.siap && Object.values(bj.eq).every((e) => e?.id !== gm.id), onUse: () => ambilBaju(gm.id) }) }; });
      kad(); await n.walkTo(CUST[0], CUST[1], 1.8); if (active !== me) return; n.setFace(-PI / 2); n.lookAt(player.position.x, player.position.z); n.wave(1.6);
      await say2([{ who: c.nama, text: `Assalamualaikum. Saya ${c.sebab}. Boleh tolong pilihkan pakaian?` }]); if (active !== me) return; n.setFace(-PI / 2);
      if (!bj.told) { bj.told = true; ui.toast('Ambil pakaian di palang, kemudian beri kepada pelanggan.', 'info', 4500); }
    }
    async function ambilBaju(id) {
      const it = bj.items.find((q) => q.g.id === id); let got = false;
      await buat('ambil', 0.7, [it.home[0], it.home[1] - 0.3, it.home[2]], (k) => { if (k > 0.45 && !got) { got = true; glide(it, null, 0.25); bj.carry = it; player.avatar.arms = 'hulur'; audio.sfx('kad', 0.1); } }, [RX + 0.62, it.home[2]]);
    }
    /** move a garment: to = [x, y, z] in the world, or null = into the hands */
    function glide(it, to, dur) { it.from = it.m.position.clone(); it.to = to; it.t = 0; it.dur = dur; }
    async function beri() {
      const it = bj.carry, n = bj.cust, c = bj.list[bj.i], me = active, q = n.root.position; let gave = false; n.lookAt(player.position.x, player.position.z);
      const d = max(0.01, hypot(player.position.x - q.x, player.position.z - q.z)), ok = await buat('hulur', 0.75, [q.x, q.y + 0.9, q.z], (k) => { if (k > 0.35 && !gave) { gave = true; bj.carry = null; n.pose = 'hulur'; glide(it, [q.x, q.y + 1.15, q.z], 0.3); audio.sfx('hantar', 0.08); } }, [q.x + (player.position.x - q.x) / d * 0.85, q.z + (player.position.z - q.z) / d * 0.85]);
      if (!ok) return; player.avatar.work(''); n.pose = null; it.m.visible = false; ctx.world.fx?.puff(q.x, q.y + 0.6, q.z, 7);
      const old = bj.eq[it.g.slot]; if (old) { const o = bj.items.find((x) => x.g.id === old.id); o.m.position.set(q.x, q.y + 1.1, q.z); o.m.visible = true; glide(o, o.home, 0.6); }
      bj.eq[it.g.slot] = it.g; n.avatar.applyLook(customerLook(bj.base, bj.eq, c.frame)); const j = kad(); bj.spin = 1; audio.sfx(j.done ? 'betul' : 'kad');
      if (!j.done) return; bj.siap = true; await sleep(750); if (active !== me) return; n.avatar.playOnce?.('sorak', 1); n.wave(1.4); ui.toast(`${c.nama} dah kemas!`, 'sah'); await sleep(1300); if (active !== me) return;
      bj.done++; bj.i++; n.walkTo(CUST[0] + 1.2, CUST[1] + 5.2, 2); await sleep(900); if (active !== me) return; buangSet(); if (bj.i < bj.list.length) return pelanggan();
      const total = bj.list.length; endBaju(); await finish('baju', total, total); await say(ctx, ['faiz.job2']);
    }
    function buangSet() { bj.cust?.remove(); bj.cust = null; for (const it of bj.items) { it.off(); buang3(it.m); } bj.items = []; bj.carry = null; }
    function endBaju() { if (bj.group) { buangSet(); bj.group.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); }); bj.group.removeFromParent(); bj.group = null; } bj.kad?.remove(); RAIL.max.y = 0; player.avatar.work(''); ctx.world.clearMarker?.(); audio.release('kerja'); }
    function updateBaju(dt) {
      for (const it of bj.items) {
        const m = it.m, held = bj.carry === it; if (held || it.to === null) { const q = player.avatar.root.localToWorld(V.set(0, 1.02, 0.4)), k = it.t = min(1, it.t + dt / (it.dur || 1)); if (it.from) m.position.lerpVectors(it.from, q, sm(k)); m.rotation.y = player.root.rotation.y; m.rotation.z = sin(performance.now() / 260) * 0.03; if (!held) it.to = undefined; } else if (it.to && it.t < 1) { it.t = min(1, it.t + dt / it.dur); const k = sm(it.t); m.position.set(it.from.x + (it.to[0] - it.from.x) * k, it.from.y + (it.to[1] - it.from.y) * k + sin(k * PI) * 0.15, it.from.z + (it.to[2] - it.from.z) * k); if (it.to === it.home) m.rotation.set(0, PI / 2, 0); }
      }
      if (bj.spin > 0 && bj.cust) { bj.spin = max(0, bj.spin - dt / 0.8); bj.cust.avatar.fig.rotation.y = -sm(1 - bj.spin) * PI * 2; }
    }
    interact.add({ id: 'kerja-baju-beri', at: CUST, radius: 1.9, priority: 1, label: 'Beri kepada pelanggan', enabled: () => active?.job === 'baju' && !!bj.carry && !!bj.cust, onUse: beri });
    interact.add({ id: 'kerja-baju', at: SITE.baju.at, radius: 2.6, label: 'Mula Kerja · Kedai Baju', enabled: () => !active, onUse: async () => { await intro('baju', 'karim.baju'); await startBaju(); } });
  },
  update(dt, ctx) { ctx.kerja?.tick?.(dt); },
};
