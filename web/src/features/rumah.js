// Rumah: Mak at Rumah Saya, claim one of the 9 row houses, place bought furniture, sleep at night.
// Sleep window = GameContract.OPEN_CLOCK night (21:30-05:30); you wake at 05:30, before Subuh (06:00).
import './telefon.css';
import { PERABOT, isNight, TIDUR_FROM, BANGUN_AT, KATIL_OFF } from '../data/roleplay/rumah.js';
import { modal, closeOf, say, makeNpc, signPost, sleep } from '../data/roleplay/util.js';

export default {
  id: 'rumah', order: 20,
  init(ctx) {
    const { THREE, scene, ui, state, bus, clock, interact, anchors, player, audio } = ctx;
    const { PLACES, RUMAH, POINTS } = anchors;
    const gy = (x, z) => (ctx.world.groundAt ? ctx.world.groundAt(x, z) : 0);
    const mine = () => RUMAH.find((r) => r.id === state.get('rumah'));
    // Furniture + bed live inside a house you can walk into. The row houses are closed shells in the current world,
    // so they stay on Rumah Saya's interior until world.interior() reports the claimed house as enterable.
    const enterable = () => !!(mine() && ctx.world.interior?.(mine().c[0], mine().c[1]));
    const home = () => (enterable() ? mine().c : PLACES.rumahSaya.c);
    const bedAt = () => (enterable() ? [mine().c[0] + KATIL_OFF[0], mine().c[1] + KATIL_OFF[1]] : POINTS.rumahKatil);

    // ── Mak ────────────────────────────────────────────────────────────
    const [sx, sz] = POINTS.spawn;
    makeNpc(ctx, { id: 'mak', at: [sx + 3.5, sz + 2.4], face: -2.4, name: 'Mak', look: { baju: 0xC0392B, seluar: 0x7A5A3C, tudung: 0xF4F1EA }, role: 'mak' });
    interact.add({ id: 'rumah-mak', at: [sx + 3.5, sz + 2.4], radius: 2.8, label: 'Bual dengan Mak', onUse: async () => {
      await say(ctx, [isNight(clock.hour) ? 'mak.tidur' : Math.random() < 0.5 ? 'mak.chat1' : 'mak.chat2']);
    } });

    // ── furniture (placeholder boxes in the house's own colours) ───────
    let furn = null;
    const placed = (id) => PERABOT[id].percuma || !!state.get('perabot')[id];
    function renderFurniture() {
      furn?.removeFromParent(); furn = null;
      if (!enterable()) return;   // closed shell: furniture shows in the room preview of the house panel instead
      furn = new THREE.Group();
      const [cx, cz] = home(), y = gy(cx, cz);
      for (const [id, d] of Object.entries(PERABOT)) {
        if (!placed(id)) continue;
        const [w, h, l] = d.size;
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), new THREE.MeshStandardMaterial({ color: d.colour, roughness: 0.8, emissive: d.neon ? 0xE0A03C : 0, emissiveIntensity: d.neon ? 0.9 : 0 }));
        m.position.set(cx + d.off[0], y + h / 2 + 0.02, cz + d.off[1]); m.castShadow = true; furn.add(m);
        if (d.top) { const t = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.12, l * 0.7), new THREE.MeshStandardMaterial({ color: d.top })); t.position.set(m.position.x, y + h + 0.08, m.position.z + l * 0.12); furn.add(t); }
      }
      scene.add(furn);
    }
    bus.on('state:perabot', renderFurniture); bus.on('state:rumah', renderFurniture); renderFurniture();

    // ── sleeping ───────────────────────────────────────────────────────
    let sleeping = false;
    async function tidur() {
      if (sleeping) return;
      if (!isNight(clock.hour)) { ui.toast(`Belum masa tidur. Tunggu malam (selepas ${String(Math.floor(TIDUR_FROM))}:30).`, 'batal'); return; }
      sleeping = true; clock.pause('tidur');
      clock.update(1e4);   // clock is paused, so this only expires an open prayer window (else its chip/objective survives into next morning). Proposal: clock.set() should clear windows.
      const d = clock.day, beforeMidnight = clock.hour >= TIDUR_FROM;
      await ui.fade(true, 700); await sleep(600);
      const nd = beforeMidnight ? d + 1 : d;
      clock.set(BANGUN_AT, nd); if (beforeMidnight) bus.emit('clock:day', nd);
      clock.resume('tidur');
      bus.emit('rumah:tidur', { day: nd });
      await sleep(400); await ui.fade(false, 700);
      ui.toast(`Selamat pagi! ${clock.hari}, Hari ${clock.day}. Sekejap lagi Subuh.`, 'gold');
      sleeping = false;
    }

    // top-down picture of the room with the placed pieces (20 px per metre)
    function roomPreview() {
      const cv = ui.el('canvas', ''), k = 28; cv.width = 12 * k; cv.height = 8 * k; cv.style.cssText = 'width:100%;max-width:340px;border-radius:12px;display:block;margin:0 auto 8px;border:3px solid #b49a74';
      const g = cv.getContext('2d'); g.fillStyle = '#e9dcc4'; g.fillRect(0, 0, cv.width, cv.height);
      g.font = '18px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const [id, d] of Object.entries(PERABOT)) {
        if (!placed(id)) continue;
        const x = (6 + d.off[0]) * k, y = (4 + d.off[1] * 0.8) * k, w = Math.max(d.size[0], d.size[2]) * k, h = Math.min(d.size[0] === d.size[2] ? d.size[0] : Math.min(d.size[0], d.size[2]), 1.6) * k;
        g.fillStyle = '#' + d.colour.toString(16).padStart(6, '0'); g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 5); g.fill();
        g.fillStyle = '#fff'; g.fillText({ katil: '🛏️', sejadah: '🟩', meja: '🪑', rak_buku: '📚', almari: '🚪', lampu: '🪔', kusyen: '🛋️' }[id] || '•', x, y);
      }
      return cv;
    }

    // ── house panel: furniture + sleep ─────────────────────────────────
    async function openRumah(title) {
      const body = ui.el('div', 'rp-list');
      const render = () => {
        body.innerHTML = '';
        body.appendChild(ui.el('div', 'rp-note', isNight(clock.hour) ? '🌙 Sudah malam. Boleh tidur.' : '☀️ Masih siang. Tidur hanya pada waktu malam.'));
        body.appendChild(ui.button('🛏️ Tidur', async () => { closeOf(body, 'tidur'); }, { kind: isNight(clock.hour) ? 'gold' : 'ghost' }));
        body.appendChild(roomPreview());
        body.appendChild(ui.el('p', 'lead', 'Perabot'));
        for (const [id, d] of Object.entries(PERABOT)) {
          const has = d.percuma || !!state.get('owned')[id], on = placed(id);
          const r = ui.el('div', 'rp-row' + (on ? ' sah' : has ? '' : ' dim'));
          r.innerHTML = `<div class="rp-ico">${on ? '✅' : has ? '📦' : '🔒'}</div><div class="rp-grow"><div class="rp-name">${ui.esc(d.nama)}</div><div class="rp-sub">${d.percuma ? 'Percuma' : has ? (on ? 'Sedang diletak' : 'Dalam simpanan') : 'Beli di Kedai Baju › Perabot'}</div></div>`;
          if (has && !d.percuma) r.appendChild(ui.button(on ? 'Simpan' : 'Letak', () => { state.update('perabot', (p) => { p[id] = !p[id]; }); audio.sfx('kad'); render(); }, { kind: on ? 'ghost' : 'sah' }));
          body.appendChild(r);
        }
      };
      render();
      const r = await modal(ctx, { title, body, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }], wide: true });
      if (r === 'tidur') await tidur();
    }

    // ── Rumah Saya (the family home) and the bed ───────────────────────
    interact.add({ id: 'rumah-saya', at: PLACES.rumahSaya.door, radius: 2.8, label: 'Rumah Keluarga (perabot & tidur)', onUse: () => openRumah('🏠 Rumah Keluarga') });
    interact.add({ id: 'rumah-katil', at: bedAt(), radius: 2.4, label: 'Tidur', onUse: tidur });
    bus.on('state:rumah', () => { interact.remove('rumah-katil'); interact.add({ id: 'rumah-katil', at: bedAt(), radius: 2.4, label: 'Tidur', onUse: tidur }); });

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
        const ok = await modal(ctx, { title: '🏠 Tuntut rumah ini?', body: 'Kamu boleh tinggal di sini, hiaskan dengan perabot, dan tidur pada waktu malam. Satu rumah sahaja untuk setiap pemain.', buttons: [{ label: 'Tidak, belum', value: false, kind: 'ghost' }, { label: 'Ya, tuntut!', value: true, kind: 'sah' }], closable: true });
        if (!ok) return;
        state.set('rumah', r.id); audio.sfx('kad'); ui.toast('Kamu kini ada rumah sendiri! 🏠', 'sah'); bus.emit('rumah:tuntut', { id: r.id });
        await say(ctx, ['rumah.baru']);
      } });
      interact.add({ id: 'rumah-saya-' + r.id, at: r.door, radius: 3, label: 'Rumah Saya', enabled: () => state.get('rumah') === r.id, onUse: () => openRumah('🏠 Rumah Saya') });
    }
    ctx.rumah = { tidur, open: openRumah, get claimed() { return mine(); }, get sleeping() { return sleeping; } };
  },
};
