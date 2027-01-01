// Rumah: Mak at Rumah Saya, claim one of the 9 row houses, place bought furniture, sleep at night.
// Sleep window = GameContract.OPEN_CLOCK night (21:30-05:30); you wake at 05:30, before Subuh (06:00).
import './telefon.css';
import './rumah.css';
import { buildFurniture } from '../world/furniture.js';
import { thumb } from '../ui/thumb.js';
import { blobs } from '../avatar/avatar.js'; // the round floor shadow stays off while the figure sits or lies away from the player's spot
import { input } from '../core/input.js';
import { PERABOT, isNight, TIDUR_FROM, BANGUN_AT } from '../data/roleplay/rumah.js';
import { line } from '../data/roleplay/lines.js';
import { modal, closeOf, say, makeNpc, signPost, sleep } from '../data/roleplay/util.js';

export default {
  id: 'rumah', order: 20,
  init(ctx) {
    const { THREE, scene, ui, state, bus, clock, interact, anchors, player, audio } = ctx;
    const { PLACES, RUMAH, POINTS } = anchors;
    const gy = (x, z) => (ctx.world.groundAt ? ctx.world.groundAt(x, z) : 0);
    const mine = () => RUMAH.find((r) => r.id === state.get('rumah'));
    let chat = 0;
    // ── Mak ────────────────────────────────────────────────────────────
    const [sx, sz] = POINTS.spawn;
    makeNpc(ctx, { id: 'mak', at: [sx + 3.5, sz + 2.4], face: -2.4, name: 'Mak', look: { baju: 0xC0392B, seluar: 0x7A5A3C, tudung: 0xF4F1EA }, role: 'mak' });
    interact.add({ id: 'rumah-mak', at: [sx + 3.5, sz + 2.4], radius: 2.8, label: 'Bual dengan Mak', onUse: async () => {
      await say(ctx, [isNight(clock.hour) ? 'mak.tidur' : (chat ^= 1) ? 'mak.chat1' : 'mak.chat2']);
    } });

    // ── furniture: what you own stands in Rumah Saya (the row houses are closed, their panel shows a picture of the room) ──
    const { sin, cos, PI, hypot, round, atan2 } = Math, RECT = { x0: -43.7, x1: -32.3, z0: 35.3, z1: 44.7 }; // the free floor inside the walls
    const placed = (id) => PERABOT[id].percuma || !!state.get('perabot')[id], pieces = {}, at = (id) => state.get('perabotPos')?.[id] ?? PERABOT[id].di;
    /** half sizes on the floor for a turn in quarter steps */
    const half = (id, turn) => { const [w, , l] = PERABOT[id].size, q = Math.abs(sin(turn)) > 0.5; return q ? [l / 2, w / 2] : [w / 2, l / 2]; };
    const floorY = (x, z, hx, hz) => (x + hx > -38.15 && x - hx < -33.85 && z + hz > 37.85 && z - hz < 41.15 ? 0.071 : 0.045); // flat things lie on top of the big rug
    for (const [id, d] of Object.entries(PERABOT)) {
      if (!d.di) continue; const m = buildFurniture(id); scene.add(m); const q = pieces[id] = { m, h: d.size[1], box: null, spot: [0, 0] };
      interact.add({ id: 'rumah-alih-' + id, at: q.spot, radius: 1.45, label: 'Alih ' + d.nama, enabled: () => placed(id) && !duduk && !angkat, onUse: () => alih(id) });
    }
    function stand(id) {
      const q = pieces[id], [x, z, turn] = at(id), [hx, hz] = half(id, turn), on = placed(id); q.m.visible = on; q.m.position.set(x, floorY(x, z, hx, hz), z); q.m.rotation.y = turn; q.spot[0] = x; q.spot[1] = z;
      if (q.box && (!on || q.box.at !== `${x},${z},${turn}`)) { q.box.max.y = 0; q.box = null; }
      if (on && !q.box && q.h >= 0.3) ctx.world.colliders.push(q.box = { min: { x: x - hx, y: 0, z: z - hz }, max: { x: x + hx, y: q.h, z: z + hz }, at: `${x},${z},${turn}` });
    }
    const renderFurniture = () => { for (const id in pieces) if (id !== angkat?.id) stand(id); ctx.world.sky.shadowDirty = true; };

    // ── moving a piece: the child carries it, a footprint on the floor shows where it will land ──
    let angkat = null, duduk = null; const hit = (x, z, hx, hz, a, b, c, d) => x + hx > a && x - hx < c && z + hz > b && z - hz < d;
    const LANTAI = [[-37.5, 38.7], [-34.5, 38.7], [-37.5, 40.4], [-34.5, 40.4]]; // the four floor cushions of the family room (no colliders)
    function free(id, x, z, turn) {
      const [hx, hz] = half(id, turn), e = 0.02; if (x - hx < RECT.x0 || x + hx > RECT.x1 || z - hz < RECT.z0 || z + hz > RECT.z1) return 'Terlalu dekat dengan dinding.';
      if (hit(x, z, hx, hz, -39.1, 34, -36.9, 36.6)) return 'Jangan tutup pintu.'; if (hit(x, z, hx, hz, -41.6, 42, -40.9, 43.9)) return 'Jangan tutup tempat naik ke katil.';
      for (const b of ctx.world.grid.near(x, z, Math.max(hx, hz) + 0.1)) if (b.max.y > 0.08 && hit(x, z, hx - e, hz - e, b.min.x, b.min.z, b.max.x, b.max.z)) return 'Sudah ada barang di situ.';
      for (const [a, b] of LANTAI) if (hit(x, z, hx, hz, a - 0.36, b - 0.36, a + 0.36, b + 0.36)) return 'Sudah ada barang di situ.';
      for (const o in pieces) if (o !== id && placed(o) && pieces[o].h < 0.3) { const [ox, oz, ot] = at(o), [a, b] = half(o, ot); if (hit(x, z, hx - e, hz - e, ox - a, oz - b, ox + a, oz + b)) return 'Sudah ada barang di situ.'; }
      return '';
    }
    const tapak = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false })); tapak.visible = false; tapak.renderOrder = 2; scene.add(tapak);
    const dalam = () => ctx.world.room?.(player.position.x, player.position.z)?.rect?.x0 < -40 && player.position.z > 33;
    async function alih(id) {
      if (angkat) return; if (duduk) await bangunDuduk(); const q = pieces[id], d = PERABOT[id], from = at(id), baru = !placed(id), p = player.position;
      if (!dalam()) { player.freeze(); await ui.fade(true, 350); player.teleport(-38, 36.6, 0); await ui.fade(false, 350); player.unfreeze(); }
      if (q.box) { q.box.max.y = 0; q.box = null; }
      const s = angkat = { id, turn: from[2], x: from[0], z: from[1], ok: false, why: '', lift: 0, wy: 0, end: null }; if (baru) q.m.position.set(p.x, 0.1, p.z); q.m.visible = true; tapak.visible = true; tapak.scale.set(d.size[0], 1, d.size[2]);
      player.avatar.arms = 'hulur'; player.pace = 0.7; audio.sfx('kad');
      const bar = ui.el('div', 'rm-bar'), t = ui.el('div', 't'), row = ui.el('div', 'b'), btn = (key, label, fn, kind) => { const b = ui.button(label, fn, { kind }); b.insertAdjacentHTML('afterbegin', `<span class="key">${key}</span>`); row.appendChild(b); return b; };
      const letak = () => { if (!s.ok) { audio.sfx('salah'); ui.toast(s.why, 'batal'); return; } s.end('letak'); }, putar = () => { s.turn += PI / 2; audio.sfx('klik'); };
      const bL = btn('E', 'Letak', letak, 'sah'); btn('R', 'Putar', putar, 'ghost'); btn('X', 'Simpan', () => s.end('simpan'), 'ghost'); bar.append(t, row); document.querySelector('#ui')?.appendChild(bar) ?? document.body.appendChild(bar);
      s.show = () => { t.textContent = s.ok ? `${d.nama}: berjalan untuk memilih tempat` : s.why; bL.classList.toggle('tak', !s.ok); };
      const key = (e) => { if (e.repeat || ui.modalOpen) return; if (e.code === 'KeyE' || e.code === 'Enter') letak(); else if (e.code === 'KeyR') putar(); else if (e.code === 'KeyX') s.end('simpan'); }; const later = setTimeout(() => addEventListener('keydown', key), 0);
      const how = await new Promise((res) => { s.end = res; });
      clearTimeout(later); removeEventListener('keydown', key); bar.remove(); tapak.visible = false; player.avatar.arms = ''; player.pace = 1;
      if (how === 'letak') { // lower it onto the footprint
        const y1 = floorY(s.x, s.z, ...half(id, s.turn)), a = q.m.position.clone(), r0 = q.m.rotation.y, dr = atan2(sin(s.turn - r0), cos(s.turn - r0)); player.emote('letak', 0.4);
        await new Promise((res) => { s.turun = { t: 0, tick(dt) { const k = this.t = Math.min(1, this.t + dt / 0.26), e = 1 - (1 - k) ** 2; q.m.position.set(a.x + (s.x - a.x) * e, a.y + (y1 - a.y) * k * k, a.z + (s.z - a.z) * e); q.m.rotation.y = r0 + dr * e; if (k === 1) res(); } }; });
        for (const o of [-1, 1]) ctx.world.fx?.puff(s.x + o * half(id, s.turn)[0], 0.05, s.z, 4); audio.sfx('hantar');
        const pos = { ...state.get('perabotPos'), [id]: [round(s.x * 100) / 100, round(s.z * 100) / 100, atan2(sin(s.turn), cos(s.turn))] }; angkat = null; state.set('perabotPos', pos); state.update('perabot', (v) => { v[id] = true; });
      } else { ctx.world.fx?.puff(q.m.position.x, 0.4, q.m.position.z, 8); audio.sfx('kad'); angkat = null; if (how === 'simpan') { state.update('perabot', (v) => { v[id] = false; }); ui.toast(d.nama + ' disimpan dalam stor.', 'info'); } else renderFurniture(); }
    }
    function tickAlih(dt) {
      const s = angkat; if (!s?.end) return; if (s.turun) { s.turun.tick(dt); return; } if (!dalam()) { s.end('keluar'); ui.toast('Perabot kekal di dalam rumah.', 'info'); return; }
      const q = pieces[s.id], d = PERABOT[s.id], p = player.position, y = player.root.rotation.y, [hx, hz] = half(s.id, s.turn), out = Math.abs(sin(y)) * hx + Math.abs(cos(y)) * hz + 0.5, x = round((p.x + sin(y) * out) * 4) / 4, z = round((p.z + cos(y) * out) * 4) / 4;
      s.x = x; s.z = z; const why = free(s.id, x, z, s.turn) || (hit(p.x, p.z, 0.25, 0.25, x - hx, z - hz, x + hx, z + hz) && d.size[1] >= 0.3 ? 'Undur sedikit.' : ''); if (why !== s.why || s.ok !== !why) { s.why = why; s.ok = !why; s.show(); }
      const k = 1 - Math.exp(-dt * 12), m = q.m, dr = atan2(sin(s.turn - m.rotation.y), cos(s.turn - m.rotation.y)); s.lift += (0.26 - s.lift) * k; m.position.x += (p.x + sin(y) * out - m.position.x) * k; m.position.z += (p.z + cos(y) * out - m.position.z) * k; m.position.y = 0.05 + s.lift + sin(player.avatar.t * 9) * 0.012 * Math.min(1, hypot(player.velocity.x, player.velocity.z)); m.rotation.y += dr * k;
      tapak.position.set(x, 0.085, z); tapak.rotation.y = s.turn; tapak.material.color.setHex(s.ok ? 0x3fbf7f : 0x8d9bb0); ctx.world.sky.shadowDirty = true;
    }
    bus.on('state:perabot', renderFurniture); renderFurniture();

    // ── sitting down and getting into bed: the figure glides to the seat, nothing jumps ──
    let gerak = null; const { fig } = player.avatar, Q0 = new THREE.Quaternion(), V0 = new THREE.Vector3();
    /** ease the figure to a local offset / turn over `sec` */
    const luncur = (pos, rot, sec) => new Promise((res) => { gerak = { t: 0, sec, a: fig.position.clone(), b: pos, qa: fig.quaternion.clone(), qb: rot, res }; });
    function tickGerak(dt) { const g = gerak; if (!g) return; const k = g.t = Math.min(1, g.t + dt / g.sec), e = k * k * (3 - 2 * k); fig.position.lerpVectors(g.a, g.b, e); fig.position.y += sin(k * PI) * 0.04; fig.quaternion.slerpQuaternions(g.qa, g.qb, e); if (k === 1) { gerak = null; g.res(); } }
    async function pergi(x, z, yaw, sec = 3) { const t = setTimeout(player.stopWalk, sec * 1000); await player.walkTo(x, z, 2.6); clearTimeout(t); if (hypot(player.position.x - x, player.position.z - z) > 0.45) { await ui.fade(true, 250); player.teleport(x, z, yaw); await ui.fade(false, 250); } pusing = yaw; await sleep(260); }
    let pusing = null;
    /** sit at (x, z) facing yaw, coming from a stand point beside the seat (default: a step in front of it) */
    async function dudukDi(x, z, yaw, pose, h, [px, pz] = [x + sin(yaw) * 0.42, z + cos(yaw) * 0.42]) { const dx = x - px, dz = z - pz; player.freeze(); await pergi(px, pz, yaw); player.setSeated(pose); blobs.live.delete(player.avatar); await luncur(new THREE.Vector3(dx * cos(yaw) - dz * sin(yaw), h, dx * sin(yaw) + dz * cos(yaw)), Q0, 0.4); audio.sfx('klik'); player.unfreeze(); duduk = { pose }; }
    async function bangunDuduk() { const d = duduk; duduk = null; if (!d) return; player.setSeated(null); blobs.live.add(player.avatar); await luncur(V0.set(0, 0, 0).clone(), Q0, 0.3); }
    const depan = (a, b) => atan2(b[0] - a[0], b[1] - a[1]);
    for (const [i, x, z, yaw] of [[0, -37.5, 43.4, PI / 2], [1, -35.5, 43.4, -PI / 2]]) interact.add({ id: 'rumah-kerusi-' + i, at: [x, z], radius: 1.1, priority: 1, label: 'Duduk', enabled: () => !duduk && !angkat, onUse: () => dudukDi(x, z, yaw, 'sit', 0.03, [x, z - 0.6]) });
    LANTAI.forEach(([x, z], i) => interact.add({ id: 'rumah-kusyen-' + i, at: [x, z], radius: 1.1, priority: 1, label: 'Duduk di kusyen', enabled: () => !duduk && !angkat, onUse: () => dudukDi(x, z, depan([-36, 39.5], [x, z]), 'santai', 0.1) }));
    interact.add({ id: 'rumah-kusyen-baru', at: pieces.kusyen.spot, radius: 1.1, priority: 1, label: 'Duduk di kusyen', enabled: () => placed('kusyen') && !duduk && !angkat, onUse: () => { const [x, z, t] = at('kusyen'); return dudukDi(x - 0.45 * cos(t), z + 0.45 * sin(t), t, 'santai', 0.07); } });

    // ── sleeping ───────────────────────────────────────────────────────
    let sleeping = false;
    async function tidur() {
      if (sleeping) return;
      if (ctx.net?.room) { ui.toast('Dalam bilik bersama, masa berjalan untuk semua. Tidur boleh bila main sendiri.', 'info'); return; }
      if (!isNight(clock.hour)) { if (ctx.cerita?.cur?.type === 'tidur') await rehat(); else ui.toast('Belum masa tidur. Tunggu malam (selepas 21:30).', 'batal'); return; }
      if (duduk) await bangunDuduk();
      sleeping = true; clock.pause('tidur'); player.freeze(); clock.expire();   // a prayer still open is recorded as missed, as the clock would have done
      const d = clock.day, beforeMidnight = clock.hour >= TIDUR_FROM, katil = dalam(), v = (x, y, z) => new THREE.Vector3(x, y, z);
      try {
        if (katil) { // sit on the edge, lie back, close the eyes
          player.cameraFocus({ x: -41.9, y: 0.75, z: 43 }, 2.9, 0.42, 1.95); await pergi(-41.25, 42.95, PI / 2); player.setSeated('sit'); blobs.live.delete(player.avatar); await luncur(v(0, 0.2, -0.48), Q0, 0.45); audio.sfx('kad'); await sleep(350);
          player.setSeated('baring'); await luncur(v(0.2, 0.7, -1.15), BARING, 0.9); await sleep(1100);
        }
        await ui.fade(true, 700); await sleep(600);
        const nd = beforeMidnight ? d + 1 : d;
        clock.set(BANGUN_AT, nd); if (beforeMidnight) bus.emit('clock:day', nd);
        bus.emit('rumah:tidur', { day: nd });
        await sleep(400); await ui.fade(false, 700);
        if (katil) { await sleep(500); player.setSeated('bangun'); await luncur(v(0, 0.2, -0.48), Q0, 0.8); await sleep(1500); player.setSeated(null); await luncur(v(0, 0, 0), Q0, 0.4); }
      } finally { gerak = null; blobs.live.add(player.avatar); fig.position.set(0, 0, 0); fig.quaternion.identity(); player.setSeated(null); player.cameraRelease(); clock.resume('tidur'); player.unfreeze(); sleeping = false; }
      ui.toast(`Selamat pagi! ${clock.hari}, Hari ${clock.day}. Sekejap lagi Subuh.`, 'gold');
    }
    /** the story waits for night: rest until the next prayer opens (bedtime after Isyak). Never past a prayer that can still be prayed */
    async function rehat() {
      const rec = state.get('solat')?.[clock.day] ?? {}, belum = [ctx.solat?.owed()?.waktu, clock.openWindow()?.waktu].find((w) => w && !['awal', 'lewat'].includes(rec[w.id]));
      if (belum) { ui.toast(`Solat ${belum.label} dahulu, kemudian boleh berehat.`, 'info', 4000); return; }
      const w = clock.WAKTU.find((q) => q.clock > clock.hour), sampai = w ? `waktu ${w.label}` : 'malam';
      if (await ui.choice('Rehat', 'Mahu berehat sebentar?', [`Rehat sampai ${sampai}`, 'Belum'], { closable: true }) !== 0) return;
      sleeping = true; clock.pause('tidur'); player.freeze();
      try { await ui.fade(true, 700); clock.set(w ? w.clock - 1 / 60 : TIDUR_FROM); await sleep(600); await ui.fade(false, 700); }   // one minute early: the azan then sounds by itself
      finally { clock.resume('tidur'); player.unfreeze(); sleeping = false; }
      ctx.cerita?.tunjuk(); ui.toast(w ? `Sudah segar. Sekejap lagi azan ${w.label}.` : 'Sudah malam. Sekarang boleh tidur.', 'gold', 4000);
    }
    // on the back with the head towards the headboard (+z) while the child's root faces +x
    const BARING = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)));

    /** a picture of the room with everything that is out */
    const roomPicture = () => `<img class="rp-room" alt="" src="${thumb(ctx.renderer, 'bilik' + Object.keys(PERABOT).filter(placed), () => {
      const g = new THREE.Group(), slab = (c, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); g.add(m); };
      slab(0xc79a66, 12, 0.2, 8.6, 0, -0.1, 0); slab(0xe9d3a8, 12, 2.6, 0.15, 0, 1.3, -4.3); slab(0xdfc596, 0.15, 2.6, 8.6, -6, 1.3, 0);
      for (const [id, d] of Object.entries(PERABOT)) if (placed(id)) { const m = buildFurniture(id); m.position.set(d.off[0], 0, d.off[1]); g.add(m); }
      return { object: g };
    }, { yaw: 0.62, pitch: 0.62, w: 480, h: 264, zoom: 0.74 })}">`;

    // ── house panel: furniture + sleep ─────────────────────────────────
    async function openRumah(title, susun) {
      const body = ui.el('div', 'rp-list');
      const render = () => {
        body.innerHTML = '';
        body.appendChild(ui.el('div', 'rp-note', isNight(clock.hour) ? 'Sudah malam. Boleh tidur.' : 'Masih siang. Tidur hanya pada waktu malam.'));
        body.appendChild(ui.button('Tidur', async () => { closeOf(body, 'tidur'); }, { kind: isNight(clock.hour) ? 'gold' : 'ghost' }));
        body.insertAdjacentHTML('beforeend', roomPicture());
        body.appendChild(ui.el('p', 'lead', 'Perabot'));
        for (const [id, d] of Object.entries(PERABOT)) {
          const has = d.percuma || !!state.get('owned')[id], on = placed(id);
          const r = ui.el('div', 'rp-row' + (on ? ' sah' : has ? '' : ' dim'));
          r.innerHTML = `<div class="rp-ico"><img src="${thumb(ctx.renderer, id, () => ({ object: buildFurniture(id) }))}" alt=""></div><div class="rp-grow"><div class="rp-name">${ui.esc(d.nama)}</div><div class="rp-sub">${d.percuma ? 'Percuma' : has ? (on ? 'Sedang diletak' : 'Dalam stor') : 'Beli di Kedai Baju › Perabot'}</div></div>`;
          if (has && susun && d.di) r.appendChild(ui.button(on ? 'Alih' : 'Letak', () => closeOf(body, id), { kind: on ? 'ghost' : 'sah' }));
          else if (has && !d.percuma) r.appendChild(ui.button(on ? 'Simpan' : 'Letak', () => { state.update('perabot', (p) => { p[id] = !p[id]; }); audio.sfx('kad'); render(); }, { kind: on ? 'ghost' : 'sah' }));
          body.appendChild(r);
        }
      };
      render();
      const r = await modal(ctx, { title, body, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }], wide: true });
      if (r === 'tidur') await tidur(); else if (pieces[r]) await alih(r);
    }

    // ── Rumah Saya (the family home) and the bed ───────────────────────
    interact.add({ id: 'rumah-saya', at: PLACES.rumahSaya.door, radius: 2.8, label: 'Rumah Keluarga (perabot & tidur)', onUse: () => openRumah('Rumah Keluarga', true) });
    interact.add({ id: 'rumah-katil', at: POINTS.rumahKatil, radius: 2.4, label: 'Tidur', enabled: () => !angkat, onUse: tidur });

    // ── the 9 row houses ───────────────────────────────────────────────
    const posts = [];
    function signs() {
      posts.forEach((p) => p.removeFromParent()); posts.length = 0;
      for (const r of RUMAH) posts.push(signPost(ctx, { at: [r.door[0] + 2.4, r.door[1] - 0.5], text: r.id === state.get('rumah') ? 'Rumah Saya' : 'Rumah Kosong', colour: r.id === state.get('rumah') ? 0xE0A03C : 0x9aa6b8, h: 1.3 }));
    }
    signs(); bus.on('state:rumah', signs);
    for (const r of RUMAH) {
      interact.add({ id: 'rumah-tuntut-' + r.id, at: r.door, radius: 3, label: 'Tuntut Rumah Kosong', enabled: () => !mine(), onUse: async () => {
        await say(ctx, ['rumah.tuntut']);
        const ok = await modal(ctx, { title: 'Tuntut rumah ini?', body: 'Kamu boleh tinggal di sini, hiaskan dengan perabot, dan tidur pada waktu malam. Satu rumah sahaja untuk setiap pemain.', buttons: [{ label: 'Tidak, belum', value: false, kind: 'ghost' }, { label: 'Ya, tuntut!', value: true, kind: 'sah' }], closable: true });
        if (!ok) return;
        state.set('rumah', r.id); audio.sfx('kad'); ui.toast('Kamu kini ada rumah sendiri!', 'sah'); bus.emit('rumah:tuntut', { id: r.id });
        await say(ctx, ['rumah.baru']);
      } });
      interact.add({ id: 'rumah-saya-' + r.id, at: r.door, radius: 3, label: 'Rumah Saya', enabled: () => state.get('rumah') === r.id, onUse: () => openRumah('Rumah Saya') });
    }
    // ---- 22:00: taken home once a night (not in a room, not during the story, never in the middle of something)
    let warned = false, sent = false, going = false;
    const storyOn = () => { const c = state.get('cerita'); return !!c && !c.tamat && Object.keys(c.selesai || {}).length < 7; };
    async function balik() {
      going = sent = true; player.freeze(); clock.pause('balik'); await ui.fade(true, 600); ctx.kenderaan?.dismount();
      const d = (mine() ?? PLACES.rumahSaya).door;
      player.teleport(d[0], d[1] + (mine() ? -1.5 : 1.5), Math.PI); await sleep(400); clock.resume('balik'); await ui.fade(false, 600); player.unfreeze();
      ui.toast('Sudah lewat malam. Kamu dibawa balik rumah. Boleh tidur.', 'gold', 4000); audio.voice('rumah.balik', line('rumah.balik').text); going = false;
    }
    function update(dt) {
      tickGerak(dt); tickAlih(dt); if (pusing != null) { const d = atan2(sin(pusing - player.root.rotation.y), cos(pusing - player.root.rotation.y)); player.root.rotation.y += d * Math.min(1, dt * 12); if (Math.abs(d) < 0.01) pusing = null; }
      if (duduk && !gerak && !player.frozen && hypot(input.move.x, input.move.z) > 0.5) bangunDuduk();
      if (!ctx.started || ctx.net?.room) return; const h = clock.hour;
      if (h >= BANGUN_AT && h < 21.75) { warned = sent = false; return; }
      if (h >= 21.75 && h < 22 && !warned) { warned = true; ui.toast('Sudah hampir pukul 10 malam. Sila balik rumah.', 'gold', 4000); if (!ui.modalOpen) audio.voice('rumah.amaran', line('rumah.amaran').text); }
      if ((h >= 22 || h < BANGUN_AT) && !sent && !going && !sleeping && !storyOn() && !ui.modalOpen && !interact.busy && !player.frozen && !clock.paused) balik();
    }
    ctx.rumah = { update, tidur, open: openRumah, get claimed() { return mine(); }, get sleeping() { return sleeping; } };
  },
  update(dt, ctx) { ctx.rumah?.update(dt); },
};
