// Kedai Baju + Abang Faiz: buy with Syiling (earned from work), wear to change the avatar, pick jantina by buttons.
// Also sells Kenderaan and Perabot (tabs). Wearing = player.setLook. No text input, no real money.
// Shopping happens on a small turning stand: tap a thing and it is on you (or on the stand) at once, turn it by dragging, then decide.
import './telefon.css';
import './kedai.css';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lit } from '../world/mats.js';
import { Avatar } from '../avatar/avatar.js';
import { buildVehicle, paint } from '../world/vehicles.js';
import { buildFurniture } from '../world/furniture.js';
import { thumb } from '../ui/thumb.js';
import { PRESETS } from '../avatar/presets.js';
import { ITEMS, byId, SLOT_LABEL } from '../data/roleplay/kedai.js';
import { modal, closeOf, say, makeNpc, signPost, hex } from '../data/roleplay/util.js';

export default {
  id: 'kedai', order: 20,
  init(ctx) {
    const { THREE, scene, ui, state, bus, interact, anchors, player, audio } = ctx, P = anchors.POINTS, { sin, cos, PI } = Math;
    const jantina = () => state.get('watak')?.jantina || 'lelaki';

    // ── what the avatar wears ──────────────────────────────────────────
    /** the child's look = boy/girl preset + worn items on top; also used to dress friends in a shared room */
    function lookFor(j, worn) {
      const L = { ...PRESETS[j === 'perempuan' ? 'pemain_P' : 'pemain_L'] };
      for (const slot of ['kepala', 'atas', 'bawah', 'set']) {            // a set goes on last, over atas/bawah
        const it = byId[worn?.[slot]], c = it?.warna; if (!c) continue;
        if (c.baju != null) { L.baju = c.baju; if (it.id.startsWith('jubah') && j === 'lelaki') L.style = 'jubah'; }
        if (c.seluar != null) L.seluar = L.kain = c.seluar;
        if (c.songkok != null) { L.headwear = j === 'perempuan' ? 'tudung' : it.id.startsWith('kopiah') ? 'kopiah' : 'songkok'; L.headwear_color = c.songkok; }
      }
      return L;
    }
    const wireLook = () => { const w = state.get('worn') || {}, o = { gender: jantina() === 'perempuan' ? 'P' : 'L', age: 'kanak' }; for (const k of ['kepala', 'atas', 'bawah', 'set']) if (byId[w[k]]) o[k] = w[k]; return o; };
    function apply() { player.setLook(lookFor(jantina(), state.get('worn'))); bus.emit('look', wireLook()); }
    function wear(id) {
      const it = byId[id]; if (!it?.slot) return;
      state.update('worn', (w) => {
        if (it.slot === 'set') { delete w.atas; delete w.bawah; } else if (it.slot !== 'kepala') delete w.set;
        if (w[it.slot] === id) delete w[it.slot]; else w[it.slot] = id;
      });
      apply(); audio.sfx('kad');
    }
    const owned = (id) => !!state.get('owned')[id];
    const wornNow = (id) => Object.values(state.get('worn') || {}).includes(id);
    bus.on('game:start', apply); apply();

    // ── jantina (asked once; may be changed ONCE afterwards) ───────────
    async function pilih(first) {
      const i = await ctx.ui.choice('Siapa kamu?', 'Pilih watak kamu. Ini menentukan pakaian asas.', [{ text: 'Budak lelaki', img: ctx.ui.potretAnak('lelaki') }, { text: 'Budak perempuan', img: ctx.ui.potretAnak('perempuan') }], { closable: !first });
      if (i == null) return false;
      const j = i === 0 ? 'lelaki' : 'perempuan', w = { ...state.get('watak') };
      if (!first && w.jantina === j) return false;
      state.set('watak', { jantina: j, asked: true, changed: (w.changed || 0) + (first ? 0 : 1) });
      state.update('worn', (x) => { for (const s of Object.keys(x)) if (byId[x[s]]?.jantina && byId[x[s]].jantina !== j) delete x[s]; });
      apply(); return true;
    }
    const kedai = {
      jantina,
      async pilihJantina() { if (!state.get('watak')?.asked) await pilih(true); },
      async tukarJantina() { if ((state.get('watak')?.changed || 0) >= 1) { ui.toast('Watak hanya boleh ditukar sekali.', 'batal'); return; } await pilih(false); },
      apply, wear, lookFor, wireLook, open: (tab) => openShop(tab), openPakaian,
    };
    ctx.kedai = kedai;

    /** a real picture of the item: worn by the child, or the thing itself */
    const picture = (it) => {
      const src = it.slot ? thumb(ctx.renderer, it.id + jantina(), () => { const a = new Avatar(lookFor(jantina(), { [it.slot]: it.id })); a.update(0.016); return { object: a.root, done: () => a.dispose() }; }, { yaw: 0.45, pitch: 0.05, crop: it.slot === 'kepala' ? [0.95, 1.5] : [0, 1.45] })
        : thumb(ctx.renderer, it.id, () => ({ object: it.kedai === 'kenderaan' ? buildVehicle(it.id).group : buildFurniture(it.id) }), it.kedai === 'kenderaan' ? { yaw: 1.1 } : it.id === 'rak_buku' ? { yaw: -0.9 } : undefined);
      return `<div class="rp-ico"><img src="${src}" alt=""></div>`;
    };
    // ── the turning stand ──────────────────────────────────────────────
    const ST = [P.kedaiKaunter[0] - 0.6, P.kedaiKaunter[1] + 2.6], TOP = 0.09, disc = (r, h, c, y) => paint(new THREE.CylinderGeometry(r, r + 0.02, h, 28).translate(0, y, 0), c);
    const stand = new THREE.Mesh(mergeGeometries([disc(0.76, 0.05, 0x24324a, 0.025), disc(0.7, 0.04, 0xe0a03c, 0.05), disc(0.64, TOP - 0.02, 0xf4ecd8, (TOP + 0.02) / 2)]), lit()), base = ctx.world.groundAt?.(...ST) ?? 0; stand.position.set(ST[0], base, ST[1]); stand.receiveShadow = true; scene.add(stand);
    ctx.world.colliders.push({ min: { x: ST[0] - 0.55, y: 0, z: ST[1] - 0.55 }, max: { x: ST[0] + 0.55, y: base + TOP, z: ST[1] + 0.55 } });
    let cuba = null;   // while shopping: { it, thing, turn, spin, idle, pop }
    /** the look with `it` tried on over what is worn (same rules as wear) */
    const tryLook = (it) => { const w = { ...state.get('worn') }; if (it.slot === 'set') { delete w.atas; delete w.bawah; } else if (it.slot !== 'kepala') delete w.set; w[it.slot] = it.id; return lookFor(jantina(), w); };
    /** aim the camera so the subject sits in the middle of the space the card leaves free */
    function shot(y, dist) {
      const w = innerWidth, h = innerHeight, r = document.querySelector('.kd-panel')?.getBoundingClientRect(), tall = 2 * dist * 0.577, low = r && r.width > w * 0.8, sx = r && !low ? (w - r.left) / 2 / w * tall * (w / h) : 0, sy = low ? -(h - r.top) / 2 / h * tall : 0;
      player.cameraFocus({ x: ST[0] + sx, y: y + sy, z: ST[1] }, dist, 0.1, 0);
    }
    function show(it) {
      const c = cuba; c.it = it; c.thing?.removeFromParent(); c.thing = null; c.pop = 0;
      if (it.slot) { player.setLook(tryLook(it)); [c.px, c.pz] = ST; const [y, d] = it.slot === 'kepala' ? [1.2, 1.75] : [0.82, 2.35]; shot(base + y, d); } else {
        player.setLook(lookFor(jantina(), state.get('worn'))); c.thing = it.kedai === 'kenderaan' ? buildVehicle(it.id).group : buildFurniture(it.id); c.thing.position.set(ST[0], base + TOP, ST[1]); scene.add(c.thing); [c.px, c.pz] = [ST[0] - 1.45, ST[1] - 0.35]; const tall = new THREE.Box3().setFromObject(c.thing).max.y - base; shot(base + Math.max(0.6, tall * 0.5), tall > 1.5 ? 3.4 : 2.9);
      }
      ctx.world.fx?.puff(ST[0], base + 0.1, ST[1], 6); audio.sfx('kad');
    }
    function update(dt) {
      const c = cuba; if (!c) return; const p = player.position, k = Math.min(1, dt * 7); c.idle += dt; if (c.idle > 1.6) c.spin += (0.5 - c.spin) * Math.min(1, dt * 2); else c.spin *= Math.exp(-dt * 4); c.turn += c.spin * dt; c.pop = Math.min(1, c.pop + dt / 0.35);
      if (!c.masuk) return; p.x += (c.px - p.x) * k; p.z += (c.pz - p.z) * k; const on = Math.hypot(p.x - ST[0], p.z - ST[1]) < 0.6, yaw = on ? c.turn : 1.1, d = yaw - player.root.rotation.y; player.root.rotation.y += Math.atan2(sin(d), cos(d)) * k; stand.rotation.y = c.turn;
      if (c.thing) { const e = 1 - (1 - c.pop) ** 3; c.thing.rotation.y = c.turn + 0.8; c.thing.scale.setScalar(0.4 + 0.6 * e + sin(c.pop * PI) * 0.08); }
    }
    kedai.update = update;
    // ── shop card ──────────────────────────────────────────────────────
    const TABS = [['baju', 'Baju'], ['kenderaan', 'Kenderaan'], ['perabot', 'Perabot']];
    async function openShop(tab = 'baju') {
      if (cuba) return; cuba = { turn: 0, spin: 0, idle: 0, pop: 1, px: ST[0], pz: ST[1] }; player.freeze();
      const body = ui.el('div', ''), top = ui.el('div', 'kd-top'), tabs = ui.el('div', 'rp-tabs'), bal = ui.el('div', 'kd-wang'), grid = ui.el('div', 'kd-grid'), bar = ui.el('div', 'kd-buy'); body.style.display = 'contents'; top.append(tabs, bal); body.append(top, grid, bar);
      const lack = (it) => it.harga - state.get('wang'), list = () => ITEMS.filter((i) => i.kedai === tab && (!i.jantina || i.jantina === jantina()));
      function render() {
        bal.innerHTML = `<i class="coin"></i> ${state.get('wang')}`; tabs.innerHTML = '';
        for (const [id, t] of TABS) { const b = ui.button(t, () => { tab = id; grid.scrollTop = 0; pick(list()[0]); }, { kind: 'ghost' }); if (id === tab) b.classList.add('on'); tabs.appendChild(b); }
        const top0 = grid.scrollTop; grid.innerHTML = '';
        for (const it of list()) {
          const b = ui.el('button', 'kd-tile' + (cuba.it === it ? ' on' : '')), has = owned(it.id); b.dataset.id = it.id; b.setAttribute('aria-pressed', cuba.it === it);
          b.innerHTML = `${picture(it).match(/<img[^>]+>/)[0]}<span>${ui.esc(it.nama)}</span><span class="rp-chip ${has ? 'ok' : ''}">${has ? (wornNow(it.id) ? '✓ Dipakai' : '✓ Sudah ada') : `<i class="coin"></i> ${it.harga}`}</span>`; b.onclick = () => pick(it); grid.appendChild(b);
        }
        grid.scrollTop = top0; const it = cuba.it, has = owned(it.id), r = ui.el('div', 'r', `<div><div class="rp-name">${ui.esc(it.nama)}</div><div class="rp-sub">${it.slot ? SLOT_LABEL[it.slot] : it.kedai === 'kenderaan' ? 'Kenderaan' : 'Untuk Rumah Saya'}</div></div>`); bar.innerHTML = ''; bar.appendChild(r);
        if (has && it.slot) r.appendChild(ui.button(wornNow(it.id) ? 'Tanggal' : 'Pakai', () => { wear(it.id); cuba.pop = 0; if (wornNow(it.id)) player.emote('gaya', 1.6); render(); }, { kind: wornNow(it.id) ? 'ghost' : 'sah' }));
        else if (has) r.appendChild(ui.el('span', 'rp-chip ok', '✓ Sudah ada'));
        else if (lack(it) <= 0) { const b = ui.button('Beli', () => buy(it), { kind: 'gold' }); b.insertAdjacentHTML('beforeend', ` <i class="coin"></i> ${it.harga}`); r.appendChild(b); } else { const b = ui.button('Beli', () => buy(it), { kind: 'ghost' }); b.classList.add('rp-cant'); r.appendChild(b); bar.appendChild(ui.el('div', 'kurang', `Tak cukup Syiling: kurang ${lack(it)}. Dapatkan Syiling dengan bekerja.`)); }
      }
      function pick(it) { cuba.idle = 1; show(it); render(); }
      function buy(it) {
        if (owned(it.id)) return;
        if (state.get('wang') < it.harga) { audio.sfx('salah'); ui.toast('Syiling belum cukup. Pergi bekerja dahulu.', 'batal'); return; }
        state.addWang(-it.harga, 'beli:' + it.id); state.update('owned', (o) => { o[it.id] = true; });
        state.update('firstDone', (f) => { f.kedai = true; });
        audio.sfx('syiling'); ui.toast(`Dibeli: ${it.nama}`, 'sah');
        bus.emit('kedai:beli', { id: it.id, harga: it.harga });
        if (it.kedai === 'perabot') { state.update('perabot', (p) => { p[it.id] = true; }); ui.toast('Sudah diletak di Rumah Saya.', 'info'); }
        if (it.slot) wear(it.id);   // put it on straight away; can be taken off in Pakaian
        ctx.world.fx?.confetti(stand.position); cuba.pop = 0; player.emote('sorak', 1.3); render();
      }
      try {
        ui.hud(false); const t = setTimeout(player.stopWalk, 1300); await player.walkTo(ST[0], ST[1], 3); clearTimeout(t); cuba.masuk = true; cuba.turn = player.root.rotation.y; cuba.turn = Math.atan2(sin(cuba.turn), cos(cuba.turn)); player.holdAnim('gaya'); cuba.it = list()[0];
        const shut = modal(ctx, { title: 'Kedai Baju', body, buttons: [], cls: 'kd-panel' }), back = body.closest('.modal-back'); let x = null;
        back.addEventListener('pointerdown', (e) => { if (e.target !== back) return; x = e.clientX; back.setPointerCapture(e.pointerId); }); back.addEventListener('pointermove', (e) => { if (x == null) return; cuba.turn += (e.clientX - x) * 0.012; cuba.spin = (e.clientX - x) * 0.2; x = e.clientX; cuba.idle = 0; }); for (const e of ['pointerup', 'pointercancel']) back.addEventListener(e, () => { x = null; });
        pick(cuba.it); cuba.turn = cuba.turn * 0.3; await shut;
      } finally {
        cuba.thing?.removeFromParent(); cuba = null; player.releaseAnim(); player.cameraRelease(); player.camera.yaw = 0; apply(); ui.hud(true); const t = setTimeout(player.stopWalk, 900); await player.walkTo(ST[0], ST[1] + 1.2, 2.6); clearTimeout(t); player.unfreeze();
      }
    }

    // ── Pakaian app: only what you own ─────────────────────────────────
    async function openPakaian() {
      const body = ui.el('div', ''), list = ui.el('div', 'rp-list'); body.appendChild(list);
      const render = () => {
        list.innerHTML = '';
        const mine = ITEMS.filter((i) => i.slot && owned(i.id) && (!i.jantina || i.jantina === jantina()));
        list.appendChild(ui.el('div', 'rp-note', `Watak: ${jantina() === 'lelaki' ? 'lelaki' : 'perempuan'}. Pakaian asas yang kemas dipakai secara automatik.`));
        if (!mine.length) list.appendChild(ui.el('div', 'rp-note', 'Belum ada pakaian baharu. Bekerja dapat Syiling, lalu beli di Kedai Baju.'));
        for (const it of mine) {
          const r = ui.el('div', 'rp-row' + (wornNow(it.id) ? ' sah' : '')); r.innerHTML = `${picture(it)}<div class="rp-grow"><div class="rp-name">${ui.esc(it.nama)}</div><div class="rp-sub">${SLOT_LABEL[it.slot]}</div></div>`;
          r.appendChild(ui.button(wornNow(it.id) ? 'Tanggal' : 'Pakai', () => { wear(it.id); render(); }, { kind: wornNow(it.id) ? 'ghost' : 'sah' })); list.appendChild(r);
        }
      };
      render();
      await modal(ctx, { title: 'Pakaian', body, buttons: [{ label: 'Tutup', value: true, kind: 'ghost' }], wide: true });
    }
    ctx.telefon?.register({ id: 'pakaian', label: 'Pakaian', icon: 'img/app_pakaian.webp', open: openPakaian });

    // ── Abang Faiz at the counter ──────────────────────────────────────
    makeNpc(ctx, { id: 'faiz', at: [P.kedaiKaunter[0] + 3.1, P.kedaiKaunter[1] - 1.2], face: 0.6, name: 'Abang Faiz', look: { baju: 0x3465A4, seluar: 0x24324A, kopiah: true, kopiahCol: 0x16202F }, role: 'kedai' });
    const kosong = () => ctx.kerja?.active?.job !== 'baju';   // not while helping customers
    interact.add({ id: 'kedai-baju', at: P.kedaiKaunter, radius: 4, label: 'Kedai Baju · Abang Faiz', enabled: kosong, onUse: async () => {
      if (!state.get('firstDone').faiz) { state.update('firstDone', (f) => { f.faiz = true; }); await say(ctx, ['faiz.hello']); }
      await openShop('baju');
    } });
    for (const z of [2.2, 5]) interact.add({ id: 'kedai-rak-' + z, at: [P.kedaiKaunter[0] + 4.4, P.kedaiKaunter[1] + z], radius: 1.7, priority: 1, label: 'Cuba pakaian', enabled: kosong, onUse: () => openShop('baju') });
  },
  update(dt, ctx) { ctx.kedai?.update(dt); },
};
