// Tetapan: sound on/off, guide on/off, change watak (once), reset save (with confirm), credits. All buttons, no text input.
import './telefon.css';
import { modal, closeOf } from '../data/roleplay/util.js';

const CREDIT = '<p class="lead">Fiqh Adventure: Dunia UPKK</p><p>Permainan pendidikan untuk murid KAFA, berdasarkan buku <b>UPKK Itu Mudah: Skor 9A — Ibadah</b>.</p><p>Semua teks Arab ialah imej daripada buku. Kandungan hukum diambil terus daripada buku, tidak dikarang oleh AI.</p><p>Dibangunkan oleh D_Blox untuk FlyHigh.</p><p class="small">Versi browser: Three.js. Suara watak: ElevenLabs.<br>Muzik (CC0, OpenGameArt): Brandon75689, cynicmusic, Cal McEachern, Kistol, Fupi, Cleyton Kauffman, Écrivain.</p>';

export default {
  id: 'tetapan', order: 30,
  init(ctx) {
    const { ui, state, bus } = ctx;
    const st = () => state.get('settings');
    const set = (k, v) => state.update('settings', (s) => { s[k] = v; });

    async function open() {
      const body = ui.el('div', 'rp-list');
      const toggle = (key, label, icon, def = true) => {
        const on = st()[key] ?? def, r = ui.el('div', 'rp-row');
        r.innerHTML = `<div class="rp-ico">${icon}</div><div class="rp-grow"><div class="rp-name">${label}</div></div>`;
        r.appendChild(ui.button(on ? 'Hidup' : 'Mati', () => { set(key, !on); bus.emit('tetapan:' + key, !on); render(); }, { kind: on ? 'sah' : 'ghost' }));
        return r;
      };
      const act = (icon, label, sub, btn, value) => {
        const r = ui.el('div', 'rp-row'); r.innerHTML = `<div class="rp-ico">${icon}</div><div class="rp-grow"><div class="rp-name">${label}</div><div class="rp-sub">${sub}</div></div>`;
        r.appendChild(ui.button(btn, () => closeOf(r, value), { kind: 'ghost' })); return r;
      };
      function render() {
        body.innerHTML = '';
        const k = ctx.fullscreen.kind(); if (k === 'ok') { const on = ctx.fullscreen.on, r = ui.el('div', 'rp-row', '<div class="rp-ico">⛶</div><div class="rp-grow"><div class="rp-name">Skrin penuh</div><div class="rp-sub">Sorok bar browser</div></div>'); r.appendChild(ui.button(on ? 'Hidup' : 'Mati', async () => { await ctx.fullscreen.set(!on); setTimeout(render, 300); }, { kind: on ? 'sah' : 'ghost' })); body.appendChild(r); }
        else if (k === 'iphone') body.appendChild(act('⛶', 'Skrin penuh', 'iPhone: guna Tambah ke Skrin Utama', 'Cara', 'skrin'));
        body.append(
          toggle('suara', 'Suara watak', '🔊'), toggle('muzik', 'Muzik & bunyi', '🎵'), toggle('panduan', 'Panduan (penanda & objektif)', '🧭'),
          act('🧒', 'Tukar watak', (state.get('watak')?.changed || 0) >= 1 ? 'Sudah ditukar sekali' : 'Boleh ditukar sekali sahaja', 'Tukar', 'watak'),
          act('🔁', 'Ulang panduan permulaan', 'Mak tunjuk langkah pertama semula', 'Ulang', 'panduan'),
          act('ℹ️', 'Tentang permainan', 'Kredit', 'Lihat', 'kredit'),
          act('🗑️', 'Mula semula', 'Padam semua dan main dari awal', 'Padam…', 'reset'),
        );
      }
      render();
      const r = await modal(ctx, { title: 'Setting', body, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }], wide: true });
      if (r === 'skrin') await modal(ctx, { title: 'Skrin penuh di iPhone', body: '<p>Safari di iPhone tidak membenarkan skrin penuh untuk laman web. Caranya:</p><p>1. Tekan butang Kongsi (kotak dengan anak panah ke atas).<br>2. Pilih "Tambah ke Skrin Utama".<br>3. Buka Fiqh Adventure dari ikon baharu di skrin utama.</p>', buttons: [{ label: 'Faham', value: true }] });
      else if (r === 'watak') await ctx.kedai?.tukarJantina();
      else if (r === 'panduan') { state.set('firstDone', {}); ctx.guide?.restart?.(); }
      else if (r === 'kredit') {
await kredit();
        await open();
      } else if (r === 'reset') {
        const i = await ui.choice('Mula semula?', 'Semua (Syiling, pakaian, rumah, kelas) akan dipadam dan permainan bermula semula.', [{ text: 'Tidak, batalkan' }, { text: 'Ya, padam semua' }], { closable: true });
        if (i === 1) { localStorage.removeItem('dunia-upkk-clock'); state.reset(); }
        else await open();
      }
    }
    ctx.telefon?.register({ id: 'tetapan', label: 'Setting', emoji: '⚙️', warna: '#cfd6e2', open });
    const kredit = () => modal(ctx, { title: 'Kredit', body: CREDIT, buttons: [{ label: 'Tutup', value: true, kind: 'ghost' }] });
    ctx.tetapan = { open, kredit };
  },
};
