// Kenderaan: ride a basikal / skuter you own. Riding = a speed multiplier + a simple model on the player.
// No crashes or physics (KenderaanConfig). Put away at the masjid compound (adab: walk in). Dismount: Shift / Turun button.
import './telefon.css';
import { ITEMS } from '../data/roleplay/kedai.js';
import { modal, closeOf } from '../data/roleplay/util.js';

// KenderaanConfig.JENIS speeds 24/32/40 studs vs 16 walking -> x1.5 / x2 / x2.5. seated = rider sits.
const JENIS = {
  basikal: { nama: 'Basikal', mul: 1.5, ikon: '🚲', seated: true },
  skuter: { nama: 'Skuter Elektrik', mul: 2, ikon: '🛴', seated: false },
  skuter_klasik: { nama: 'Skuter Klasik', mul: 2.5, ikon: '🛵', seated: true },
};

export default {
  id: 'kenderaan', order: 25,
  init(ctx) {
    const { THREE, ui, state, bus, anchors, player, audio } = ctx, { PLACES } = anchors;
    let riding = null, model = null, last = null, btn = null;
    const owns = (id) => !!state.get('owned')[id];
    // no riding inside the masjid compound or the wuduk area (KenderaanConfig.NO_RIDE)
    const noRide = (x, z) => ['masjid', 'wuduk'].some((k) => { const p = PLACES[k], m = k === 'masjid' ? 8 : 4; return Math.abs(x - p.c[0]) < p.size[0] / 2 + m && Math.abs(z - p.c[1]) < p.size[1] / 2 + m; });

    function build(id) {
      const g = new THREE.Group(), mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, flatShading: true });
      const box = (w, h, l, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat(c)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
      const wheel = (r, z, c = 0x222222) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.22, 8, 16), mat(c)); m.rotation.y = Math.PI / 2; m.position.set(0, r, z); g.add(m); };
      if (id === 'basikal') { wheel(0.34, 0.55); wheel(0.34, -0.55); box(0.05, 0.05, 1.1, 0x3465A4, 0, 0.6, 0); box(0.05, 0.5, 0.05, 0x3465A4, 0, 0.75, 0.5); box(0.5, 0.04, 0.04, 0x222222, 0, 1.0, 0.5); box(0.22, 0.06, 0.3, 0x222222, 0, 0.78, -0.3); }
      else if (id === 'skuter') { wheel(0.14, 0.55); wheel(0.14, -0.55); box(0.3, 0.07, 1.1, 0x2B2B2B, 0, 0.2, 0); box(0.05, 0.95, 0.05, 0x2B2B2B, 0, 0.7, 0.55); box(0.5, 0.04, 0.04, 0x2B2B2B, 0, 1.15, 0.55); }
      else { wheel(0.22, 0.6, 0x111111); wheel(0.22, -0.6, 0x111111); box(0.45, 0.35, 1.0, 0xE8541E, 0, 0.45, -0.1); box(0.4, 0.12, 0.5, 0x222222, 0, 0.72, -0.25); box(0.4, 0.6, 0.08, 0xE8541E, 0, 0.6, 0.45); box(0.5, 0.04, 0.04, 0x222222, 0, 1.0, 0.5); }
      return g;
    }
    function dismount(why) {
      if (!riding) return;
      model?.removeFromParent(); model = null; player.setSeated(false); const id = riding; riding = null; btn?.remove(); btn = null;
      if (why) ui.toast(why, 'info'); bus.emit('kenderaan:turun', { id });
    }
    function mount(id) {
      if (riding) dismount();
      if (!owns(id)) return ui.toast('Kamu belum ada kenderaan ini. Beli di Kedai Baju.', 'batal');
      const p = player.position; if (noRide(p.x, p.z)) return ui.toast('Tidak boleh menunggang di kawasan masjid. Berjalan kaki, ya.', 'batal');
      riding = id; model = build(id); player.root.add(model); player.setSeated(JENIS[id].seated); last = null;
      btn = ui.button('Turun', () => dismount(), { kind: 'gold', icon: undefined }); ui.slot('bottomLeft').appendChild(btn);
      audio.sfx('buka'); ui.toast(`Menunggang ${JENIS[id].nama}. Tekan Shift atau butang Turun untuk turun.`, 'info'); bus.emit('kenderaan:naik', { id });
    }
    addEventListener('keydown', (e) => { if (riding && !e.repeat && (e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !ui.modalOpen) dismount(); });

    async function open() {
      const body = ui.el('div', 'rp-list');
      body.appendChild(ui.el('p', 'lead', 'Kenderaan membuat kamu bergerak lebih laju. Tidak boleh di kawasan masjid.'));
      let any = false;
      for (const it of ITEMS.filter((i) => i.kedai === 'kenderaan')) {
        const has = owns(it.id), J = JENIS[it.id]; if (has) any = true;
        const r = ui.el('div', 'rp-row' + (riding === it.id ? ' sah' : has ? '' : ' dim'));
        r.innerHTML = `<div class="rp-ico">${J.ikon}</div><div class="rp-grow"><div class="rp-name">${ui.esc(J.nama)}</div><div class="rp-sub">Kelajuan ×${J.mul}${has ? '' : ` · 🪙 ${it.harga} di Kedai Baju`}</div></div>`;
        if (has) r.appendChild(ui.button(riding === it.id ? 'Turun' : 'Naik', () => closeOf(r, riding === it.id ? 'turun' : it.id), { kind: riding === it.id ? 'ghost' : 'sah' }));
        body.appendChild(r);
      }
      if (!any) body.appendChild(ui.el('div', 'rp-note', 'Belum ada kenderaan. Bekerja untuk dapat Syiling, lalu beli di Kedai Baju › Kenderaan.'));
      const r = await modal(ctx, { title: '🚲 Kenderaan', body, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }], wide: true });
      if (r === 'turun') dismount(); else if (r) mount(r);
    }
    ctx.kenderaan = { mount, dismount, get riding() { return riding; }, open, update };
    ctx.telefon?.register({ id: 'kenderaan', label: 'Kenderaan', icon: 'img/app_kenderaan.png', open });

    function update() {
      const p = player.position;
      if (!riding) { last = null; return; }
      if (noRide(p.x, p.z)) { dismount('Kenderaan disimpan di pintu masjid. Masuk dengan berjalan kaki.'); return; }
      if (last) {   // extra distance on top of the player's own walk (core/player.js has no speed hook)
        const dx = p.x - last.x, dz = p.z - last.z, step = Math.hypot(dx, dz), k = JENIS[riding].mul - 1;
        if (step > 1e-4 && step < 2) {
          const nx = p.x + dx * k, nz = p.z + dz * k;
          if (!(ctx.world.colliders || []).some((b) => b.min.y < 1.6 && b.max.y > 0.3 && nx > b.min.x - 0.4 && nx < b.max.x + 0.4 && nz > b.min.z - 0.4 && nz < b.max.z + 0.4)) { p.x = nx; p.z = nz; }
        }
      }
      last = { x: p.x, z: p.z };
    }
  },
  update(dt, ctx) { ctx.kenderaan?.update(); },
};
