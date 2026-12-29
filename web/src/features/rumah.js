// Rumah: Mak at Rumah Saya, claim one of the 9 row houses, place bought furniture, sleep at night.
// Sleep window = GameContract.OPEN_CLOCK night (21:30-05:30); you wake at 05:30, before Subuh (06:00).
import './telefon.css';
import { buildFurniture } from '../world/furniture.js';
import { thumb } from '../ui/thumb.js';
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
    const placed = (id) => PERABOT[id].percuma || !!state.get('perabot')[id], pieces = {};
    for (const [id, d] of Object.entries(PERABOT)) {
      if (!d.di) continue; const [x, z, turn] = d.di, [w, h, l] = d.size, m = buildFurniture(id); m.position.set(x, 0.045, z); m.rotation.y = turn; scene.add(m);
      const box = h < 0.3 ? null : { min: { x: x - w / 2, y: 0, z: z - l / 2 }, max: { x: x + w / 2, y: h, z: z + l / 2 } }; if (box) ctx.world.colliders.push(box); pieces[id] = { m, box, h };
    }
    const renderFurniture = () => { for (const [id, q] of Object.entries(pieces)) { q.m.visible = placed(id); if (q.box) q.box.max.y = placed(id) ? q.h : 0; } ctx.world.sky.shadowDirty = true; };
    bus.on('state:perabot', renderFurniture); renderFurniture();

    // ── sleeping ───────────────────────────────────────────────────────
    let sleeping = false;
    async function tidur() {
      if (sleeping) return;
      if (ctx.net?.room) { ui.toast('Dalam bilik bersama, masa berjalan untuk semua. Tidur boleh bila main sendiri.', 'info'); return; }
      if (!isNight(clock.hour)) { ui.toast('Belum masa tidur. Tunggu malam (selepas 21:30).', 'batal'); return; }
      sleeping = true; clock.pause('tidur'); player.freeze(); clock.expire();   // a prayer still open is recorded as missed, as the clock would have done
      const d = clock.day, beforeMidnight = clock.hour >= TIDUR_FROM;
      await ui.fade(true, 700); await sleep(600);
      const nd = beforeMidnight ? d + 1 : d;
      clock.set(BANGUN_AT, nd); if (beforeMidnight) bus.emit('clock:day', nd);
      clock.resume('tidur');
      bus.emit('rumah:tidur', { day: nd });
      await sleep(400); await ui.fade(false, 700); player.unfreeze();
      ui.toast(`Selamat pagi! ${clock.hari}, Hari ${clock.day}. Sekejap lagi Subuh.`, 'gold');
      sleeping = false;
    }

    /** a picture of the room with everything that is out */
    const roomPicture = () => `<img class="rp-room" alt="" src="${thumb(ctx.renderer, 'bilik' + Object.keys(PERABOT).filter(placed), () => {
      const g = new THREE.Group(), slab = (c, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); g.add(m); };
      slab(0xc79a66, 12, 0.2, 8.6, 0, -0.1, 0); slab(0xe9d3a8, 12, 2.6, 0.15, 0, 1.3, -4.3); slab(0xdfc596, 0.15, 2.6, 8.6, -6, 1.3, 0);
      for (const [id, d] of Object.entries(PERABOT)) if (placed(id)) { const m = buildFurniture(id); m.position.set(d.off[0], 0, d.off[1]); g.add(m); }
      return { object: g };
    }, { yaw: 0.62, pitch: 0.62, w: 480, h: 264, zoom: 0.74 })}">`;

    // ── house panel: furniture + sleep ─────────────────────────────────
    async function openRumah(title) {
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
          if (has && !d.percuma) r.appendChild(ui.button(on ? 'Simpan' : 'Letak', () => { state.update('perabot', (p) => { p[id] = !p[id]; }); audio.sfx('kad'); render(); }, { kind: on ? 'ghost' : 'sah' }));
          body.appendChild(r);
        }
      };
      render();
      const r = await modal(ctx, { title, body, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }], wide: true });
      if (r === 'tidur') await tidur();
    }

    // ── Rumah Saya (the family home) and the bed ───────────────────────
    interact.add({ id: 'rumah-saya', at: PLACES.rumahSaya.door, radius: 2.8, label: 'Rumah Keluarga (perabot & tidur)', onUse: () => openRumah('Rumah Keluarga') });
    interact.add({ id: 'rumah-katil', at: POINTS.rumahKatil, radius: 2.4, label: 'Tidur', onUse: tidur });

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
    function update() {
      if (!ctx.started || ctx.net?.room) return; const h = clock.hour;
      if (h >= BANGUN_AT && h < 21.75) { warned = sent = false; return; }
      if (h >= 21.75 && h < 22 && !warned) { warned = true; ui.toast('Sudah hampir pukul 10 malam. Sila balik rumah.', 'gold', 4000); if (!ui.modalOpen) audio.voice('rumah.amaran', line('rumah.amaran').text); }
      if ((h >= 22 || h < BANGUN_AT) && !sent && !going && !sleeping && !storyOn() && !ui.modalOpen && !interact.busy && !player.frozen && !clock.paused) balik();
    }
    ctx.rumah = { update, tidur, open: openRumah, get claimed() { return mine(); }, get sleeping() { return sleeping; } };
  },
  update(dt, ctx) { ctx.rumah?.update(); },
};
