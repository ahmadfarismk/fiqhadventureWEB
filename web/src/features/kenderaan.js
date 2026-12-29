// Kenderaan: ride a basikal / skuter you own. Riding = a speed multiplier + a model on the player that rolls, steers and leans with the real movement.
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

const { sin, atan2, hypot, max, min, PI } = Math, cl = (v, a, b) => max(a, min(b, v)), ease = (t) => t * t * (3 - 2 * t);
/** makes a vehicle under the player live: wheels, steering, lean, a dip when braking, dust. Also used by Lumba Basikal. -> update(dt, pedalling) */
export function pandu(ctx, car) {
  const { player, world } = ctx, av = player.avatar.root; player.avatar.P.kend = car.state; let yaw = player.root.rotation.y, lean = 0, dip = 0, was = 0, dust = 0;
  return {
    update(dt, pedal) {
      const p = player.position, v = hypot(player.velocity.x, player.velocity.z), d = player.root.rotation.y - yaw, turn = atan2(sin(d), Math.cos(d)) / max(dt, 1e-3), acc = (v - was) / max(dt, 1e-3); yaw = player.root.rotation.y; was = v;
      car.roll(v * dt, pedal, dt); car.set(cl(turn * 1.1 / max(1.6, v), -0.55, 0.55), dt); lean += (cl(-turn * v * 0.022, -0.3, 0.3) - lean) * min(1, dt * 7); dip += (cl(-acc * 0.006, -0.03, 0.07) * min(1, v) - dip) * min(1, dt * 8); player.avatar.lean *= 0.5;
      car.group.rotation.set(dip, 0, lean); av.rotation.set(dip, 0, lean);
      if (v > 4.5 || (acc < -6 && v > 1)) { dust += v * dt; if (dust > (acc < -6 ? 0.5 : 2.6)) { dust = 0; const y = player.root.rotation.y; world.fx?.puff(p.x - sin(y) * 0.6, p.y, p.z - Math.cos(y) * 0.6, acc < -6 ? 3 : 1); } }
    },
    end() { av.rotation.set(0, 0, 0); player.avatar.P.kend = null; },
  };
}

export default {
  id: 'kenderaan', order: 25,
  init(ctx) {
    const { THREE, ui, state, bus, anchors, player, audio } = ctx, { PLACES } = anchors;
    let riding = null, model = null, btn = null, gerak = null, hop = null, parked = null;
    const owns = (id) => !!state.get('owned')[id];
    // no riding inside the masjid compound or the wuduk area (KenderaanConfig.NO_RIDE)
    const noRide = (x, z) => ['masjid', 'wuduk'].some((k) => { const p = PLACES[k], m = k === 'masjid' ? 8 : 4; return Math.abs(x - p.c[0]) < p.size[0] / 2 + m && Math.abs(z - p.c[1]) < p.size[1] / 2 + m; });

    const av = player.avatar.root, STEP = 0.5;
    /** the hop on or off: the child moves STEP to the side in an arc while the vehicle stays where it is */
    function startHop(on, y) { hop?.done(); hop = { on, y, t: 0, k: 0, x: player.position.x, z: player.position.z, done() { av.position.set(0, 0, 0); if (on && model) model.group.position.set(0, 0, 0); hop = null; if (on) player.unfreeze(); } }; if (on) player.freeze(); }
    function clearParked() { parked?.group.removeFromParent(); parked = null; }
    function dismount(why) {
      if (!riding) return; const id = riding, y = SEAT[id].y; hop?.done(); gerak.end(); gerak = null; clearParked();
      parked = model; model = null; const g = parked.group, r = player.root; r.updateMatrixWorld(true); ctx.scene.attach(g); g.rotation.set(0, r.rotation.y, 0.09, 'YXZ'); parked.t = 0; // left standing on its own for a moment
      player.ride = null; riding = null; btn?.remove(); btn = null; startHop(false, y); audio.sfx('klik', 0.06);
      if (why) ui.toast(why, 'info'); bus.emit('kenderaan:turun', { id });
    }
    function mount(id) {
      if (riding) dismount();
      if (!owns(id)) return ui.toast('Kamu belum ada kenderaan ini. Beli di Kedai Baju.', 'batal');
      const p = player.position; if (noRide(p.x, p.z)) return ui.toast('Tidak boleh naik kenderaan di kawasan masjid. Berjalan kaki, ya.', 'batal');
      if (ctx.world.interior(p.x, p.z)) return ui.toast('Keluar dari bangunan dahulu, kemudian naik.', 'batal');
      hop?.done(); clearParked(); riding = id; model = buildVehicle(id); player.root.add(model.group); model.group.position.x = STEP; player.velocity.set(0, 0, 0); player.ride = { mul: JENIS[id].mul, ...SEAT[id] }; gerak = pandu(ctx, model); startHop(true, SEAT[id].y); ctx.world.fx?.puff(p.x + Math.cos(player.root.rotation.y) * STEP, p.y, p.z - sin(player.root.rotation.y) * STEP, 5);
      btn = ui.button('Turun', () => dismount(), { kind: 'gold', icon: undefined }); if (ctx.input.isTouch) btn.classList.add('kr-turun'); ui.slot(ctx.input.isTouch ? 'bottomCenter' : 'bottomLeft').appendChild(btn); // bottom left belongs to the joystick on touch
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
        r.innerHTML = `<div class="rp-ico"><img src="${thumb(ctx.renderer, it.id, () => ({ object: buildVehicle(it.id).group }), { yaw: 1.2 })}" alt=""></div><div class="rp-grow"><div class="rp-name">${ui.esc(J.nama)}</div><div class="rp-sub">Kelajuan ×${J.mul}${has ? '' : ` · ${it.harga} Syiling di Kedai Baju`}</div></div>`;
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
      if (hop) {
        const h = hop, k0 = h.k; if (hypot(player.position.x - h.x, player.position.z - h.z) > 1) h.t = 1; h.t = min(1, h.t + dt / (h.on ? 0.5 : 0.42)); h.k = ease(cl((h.t - 0.12) / 0.88, 0, 1)); const s = h.t >= 1 && k0 < 0.5 ? 0 : (h.k - k0) * STEP * (h.on ? 1 : -1), y = player.root.rotation.y, p = player.position; p.x += Math.cos(y) * s; p.z -= sin(y) * s; ctx.world.grid.push(p, 0.3, p.y); h.x = p.x; h.z = p.z;
        av.position.y = (h.on ? -h.y * (1 - h.k) : h.y * (1 - h.k)) + sin(h.k * PI) * 0.2; if (h.on) model.group.position.x = STEP * (1 - h.k); if (h.t >= 1) { h.done(); audio.sfx('klik', 0.05); ctx.world.fx?.puff(p.x, p.y, p.z, 3); }
      }
      if (parked) { parked.t += dt; const k = cl((parked.t - 1.6) / 0.35, 0, 1); parked.group.scale.setScalar(max(0.001, 1 - ease(k))); if (k >= 1) { const q = parked.group.position; ctx.world.fx?.puff(q.x, q.y, q.z, 5); clearParked(); } }
      if (!riding) return; const p = player.position;
      if (noRide(p.x, p.z)) return dismount('Kenderaan disimpan di pintu masjid. Masuk dengan berjalan kaki.');
      if (ctx.world.interior(p.x, p.z)) return dismount('Kenderaan ditinggalkan di luar.');
      const i = ctx.input.move, go = !player.frozen && hypot(i.x, i.z) > 0.1, v = hypot(player.velocity.x, player.velocity.z); model.state.push += ((riding === 'skuter' && go && v < JENIS.skuter.mul * 4.2 * 0.93 ? 1 : 0) - model.state.push) * min(1, dt * 9); if (!hop) gerak.update(dt, go);
    }
  },
  update(dt, ctx) { ctx.kenderaan?.update(dt); },
};
