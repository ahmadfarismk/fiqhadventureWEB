// Kedai Baju + Abang Faiz: buy with Syiling (earned from work), wear to change the avatar, pick jantina by buttons.
// Also sells Kenderaan and Perabot (tabs). Wearing = player.setLook. No text input, no real money.
import './telefon.css';
import { Avatar } from '../avatar/avatar.js';
import { buildVehicle } from '../world/vehicles.js';
import { buildFurniture } from '../world/furniture.js';
import { thumb } from '../ui/thumb.js';
import { PRESETS } from '../avatar/presets.js';
import { ITEMS, byId, SLOT_LABEL } from '../data/roleplay/kedai.js';
import { modal, closeOf, say, makeNpc, signPost, hex } from '../data/roleplay/util.js';

export default {
  id: 'kedai', order: 20,
  init(ctx) {
    const { ui, state, bus, interact, anchors, player, audio } = ctx, P = anchors.POINTS;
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
      const i = await ctx.ui.choice('Siapa kamu?', 'Pilih watak kamu. Ini menentukan pakaian asas.', [{ text: 'Budak lelaki' }, { text: 'Budak perempuan' }], { closable: !first });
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
    // ── shop panel ─────────────────────────────────────────────────────
    const TABS = [['baju', 'Baju'], ['kenderaan', 'Kenderaan'], ['perabot', 'Perabot']];
    async function openShop(tab = 'baju') {
      const body = ui.el('div', ''), tabs = ui.el('div', 'rp-tabs'), list = ui.el('div', 'rp-list'), bal = ui.el('div', 'rp-note');
      body.append(bal, tabs, list);
      function render() {
        bal.innerHTML = `Syiling kamu: <i class="coin"></i> <b>${state.get('wang')}</b> <span class="small">(Syiling datang dari bekerja)</span>`;
        tabs.innerHTML = '';
        for (const [id, t] of TABS) { const b = ui.button(t, () => { tab = id; render(); }, { kind: 'ghost' }); if (id === tab) b.classList.add('on'); tabs.appendChild(b); }
        list.innerHTML = '';
        for (const it of ITEMS.filter((i) => i.kedai === tab && (!i.jantina || i.jantina === jantina()))) {
          const has = owned(it.id), r = ui.el('div', 'rp-row' + (has ? ' sah' : ''));
          r.innerHTML = `${picture(it)}<div class="rp-grow"><div class="rp-name">${ui.esc(it.nama)}</div><div class="rp-sub">${it.slot ? SLOT_LABEL[it.slot] + ' · ' : ''}<i class="coin"></i> ${it.harga}</div></div>`;
          if (has && it.slot) r.appendChild(ui.button(wornNow(it.id) ? 'Tanggal' : 'Pakai', () => { wear(it.id); render(); }, { kind: wornNow(it.id) ? 'ghost' : 'sah' }));
          else if (has) r.appendChild(ui.el('span', 'rp-chip ok', '✓ Dimiliki'));
          else {
            const can = state.get('wang') >= it.harga;
            const b = ui.button(can ? 'Beli' : `Kurang ${it.harga - state.get('wang')}`, () => buy(it), { kind: can ? 'gold' : 'ghost' }); if (!can) b.classList.add('rp-cant'); r.appendChild(b);
          }
          list.appendChild(r);
        }
      }
      async function buy(it) {
        if (owned(it.id)) return;
        if (state.get('wang') < it.harga) { audio.sfx('salah'); ui.toast('Syiling belum cukup. Pergi bekerja dahulu.', 'batal'); return; }
        state.addWang(-it.harga, 'beli:' + it.id); state.update('owned', (o) => { o[it.id] = true; });
        state.update('firstDone', (f) => { f.kedai = true; });
        audio.sfx('syiling'); ui.toast(`Dibeli: ${it.nama}`, 'sah');
        bus.emit('kedai:beli', { id: it.id, harga: it.harga });
        if (it.kedai === 'perabot') { state.update('perabot', (p) => { p[it.id] = true; }); ui.toast('Sudah diletak di Rumah Saya.', 'info'); }
        if (it.slot) wear(it.id);   // put it on straight away; can be taken off in Pakaian
        render();
      }
      render();
      await modal(ctx, { title: 'Kedai Baju', body, buttons: [{ label: 'Tutup', value: true, kind: 'ghost' }], wide: true });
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
    interact.add({ id: 'kedai-baju', at: P.kedaiKaunter, radius: 4, label: 'Kedai Baju · Abang Faiz', onUse: async () => {
      if (!state.get('firstDone').faiz) { state.update('firstDone', (f) => { f.faiz = true; }); await say(ctx, ['faiz.hello']); }
      await openShop('baju');
    } });
  },
};
