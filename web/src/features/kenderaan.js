// Kenderaan: ride a basikal / skuter you own. Riding = a speed multiplier + a simple model on the player.
// No crashes or physics (KenderaanConfig); models in world/vehicles.js. Put away at the masjid compound (adab: walk in). Dismount: Shift / Turun button.
import './telefon.css';
import { buildVehicle, SEAT } from '../world/vehicles.js';
import { thumb } from '../ui/thumb.js';
import { ITEMS } from '../data/roleplay/kedai.js';
import { modal, closeOf } from '../data/roleplay/util.js';

// KenderaanConfig.JENIS speeds 24/32/40 studs vs 16 walking -> x1.5 / x2 / x2.5. seated = rider sits.
const JENIS = {
  basikal: { nama: 'Basikal', mul: 1.5 },
  skuter: { nama: 'Skuter Elektrik', mul: 2 },
  skuter_klasik: { nama: 'Skuter Klasik', mul: 2.5 },
};

export default {
  id: 'kenderaan', order: 25,
  init(ctx) {
    const { THREE, ui, state, bus, anchors, player, audio } = ctx, { PLACES } = anchors;
    let riding = null, model = null, btn = null;
    const owns = (id) => !!state.get('owned')[id];
    // no riding inside the masjid compound or the wuduk area (KenderaanConfig.NO_RIDE)
    const noRide = (x, z) => ['masjid', 'wuduk'].some((k) => { const p = PLACES[k], m = k === 'masjid' ? 8 : 4; return Math.abs(x - p.c[0]) < p.size[0] / 2 + m && Math.abs(z - p.c[1]) < p.size[1] / 2 + m; });

    function dismount(why) {
      if (!riding) return;
      model?.dispose(); model = null; player.ride = null; const id = riding; riding = null; btn?.remove(); btn = null;
      if (why) ui.toast(why, 'info'); bus.emit('kenderaan:turun', { id });
    }
    function mount(id) {
      if (riding) dismount();
      if (!owns(id)) return ui.toast('Kamu belum ada kenderaan ini. Beli di Kedai Baju.', 'batal');
      const p = player.position; if (noRide(p.x, p.z)) return ui.toast('Tidak boleh naik kenderaan di kawasan masjid. Berjalan kaki, ya.', 'batal');
      riding = id; model = buildVehicle(id); player.root.add(model.group); player.ride = { mul: JENIS[id].mul, ...SEAT[id] };
      btn = ui.button('Turun', () => dismount(), { kind: 'gold', icon: undefined }); ui.slot('bottomLeft').appendChild(btn);
      audio.sfx('buka'); ui.toast(`Naik ${JENIS[id].nama}. Tekan ${ctx.input.isTouch ? '' : 'Shift atau '}butang Turun untuk turun.`, 'info'); bus.emit('kenderaan:naik', { id });
    }
    addEventListener('keydown', (e) => { if (riding && !e.repeat && (e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !ui.modalOpen) dismount(); });

    async function open() {
      const body = ui.el('div', 'rp-list');
      body.appendChild(ui.el('p', 'lead', 'Kenderaan membuat kamu bergerak lebih laju. Tidak boleh di kawasan masjid.'));
      let any = false;
      for (const it of ITEMS.filter((i) => i.kedai === 'kenderaan')) {
        const has = owns(it.id), J = JENIS[it.id]; if (has) any = true;
        const r = ui.el('div', 'rp-row' + (riding === it.id ? ' sah' : has ? '' : ' dim'));
        r.innerHTML = `<div class="rp-ico"><img src="${thumb(ctx.renderer, it.id, () => ({ object: buildVehicle(it.id).group }), { yaw: 1.1 })}" alt=""></div><div class="rp-grow"><div class="rp-name">${ui.esc(J.nama)}</div><div class="rp-sub">Kelajuan ×${J.mul}${has ? '' : ` · ${it.harga} Syiling di Kedai Baju`}</div></div>`;
        if (has) r.appendChild(ui.button(riding === it.id ? 'Turun' : 'Naik', () => closeOf(r, riding === it.id ? 'turun' : it.id), { kind: riding === it.id ? 'ghost' : 'sah' }));
        body.appendChild(r);
      }
      if (!any) body.appendChild(ui.el('div', 'rp-note', 'Belum ada kenderaan. Bekerja untuk dapat Syiling, lalu beli di Kedai Baju, tab Kenderaan.'));
      const r = await modal(ctx, { title: 'Kenderaan', body, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }], wide: true });
      if (r === 'turun') dismount(); else if (r) mount(r);
    }
    ctx.kenderaan = { mount, dismount, get riding() { return riding; }, open, update };
    ctx.telefon?.register({ id: 'kenderaan', label: 'Kenderaan', icon: 'img/app_kenderaan.webp', open });

    function update(dt) {
      if (!riding) return; const p = player.position, v = player.velocity;
      if (noRide(p.x, p.z)) return dismount('Kenderaan disimpan di pintu masjid. Masuk dengan berjalan kaki.');
      model.roll(Math.hypot(v.x, v.z) * dt);
    }
  },
  update(dt, ctx) { ctx.kenderaan?.update(dt); },
};
