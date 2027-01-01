// "Main Bersama": rooms of up to ten children, found by four pictures. Buttons only, no text entry (red line 4); names, phrases and emotes are fixed lists.
// The room is joined before the game starts, so a failed join never leaves the child alone in the village by surprise.
import './net.css';
import { createClient, older, PICTURES, CODE_LEN } from '../net/client.js';
import { createFriends } from '../net/friends.js';
import { pic } from '../net/pics.js';
import { spots } from '../core/spots.js';
import NAMES from '../data/names.json';
import PHRASES from '../data/phrases.json';
import SERVERS from '../data/servers.json';

const SLOW = 4, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const WHY = { tiada_sambungan: 'Tidak dapat sambung ke server. Semak internet, kemudian cuba lagi.', tiada_bilik: 'Bilik itu tidak dijumpai. Semak gambar.', bilik_penuh: 'Bilik sudah penuh (10 orang).', pelan: 'Terlalu banyak cubaan. Tunggu beberapa minit, kemudian cuba lagi.', pelayan_penuh: 'Server sibuk. Tunggu seminit, kemudian cuba lagi.' };

/** the relay to use: ?relay=wss://… (remembered), else the hosted one, or this computer's when developing */
function relay() {
  const q = new URLSearchParams(location.search).get('relay'), home = ['localhost', '127.0.0.1'].includes(location.hostname); if (q && /^wss?:\/\//.test(q)) localStorage.setItem('relay', q);
  const kept = q || localStorage.getItem('relay'); if (kept && /^wss?:\/\//.test(kept)) return kept;
  return SERVERS.find((s) => !s.placeholder && s.url.includes('localhost') === home)?.url;
}

export default {
  id: 'net', order: 90,
  init(ctx) {
    const url = relay(); if (!url) return;
    const { ui, state, bus, clock, player, audio, interact, anchors } = ctx, { el, esc } = ui; let c = null, friends = null, row = null, busy = false, joining = false, lastCode = [], lastAt = null;
    if (!url.includes('localhost')) fetch(url.replace(/^ws/, 'http') + '/health').catch(() => {});   // a free host sleeps when idle; wake it while the child plays

    const fitting = () => { const girl = ctx.kedai.jantina() === 'perempuan'; return NAMES.nama.map((_, i) => i).filter((i) => NAMES.perempuan.includes(i) === girl); };
    function profile() { // random the first time, and again when it no longer fits a boy or girl
      let p = state.get('net_profil'); const f = fitting(); if (!f.includes(p?.n)) { p = { n: f[Math.floor(Math.random() * f.length)], a: p?.a ?? Math.floor(Math.random() * NAMES.haiwan.length) }; state.set('net_profil', p); } return { n: p.n, a: p.a };
    }
    const nameOf = (p) => `${NAMES.nama[p.n]} ${NAMES.haiwan[p.a]}`, codeRow = (code, size) => `<div class="nt-code">${code.map((i) => `<div>${pic(i, size)}<b>${PICTURES[i]}</b></div>`).join('')}</div>`, close = (b, v) => b.parentElement?.closePanel?.(v);

    async function pickName() {
      const p = profile(), body = el('div', 'nt-names'), shown = el('p', 'lead'), draw = () => { shown.innerHTML = `Nama anda: <b>${esc(nameOf(p))}</b>`; body.querySelectorAll('button').forEach((b) => b.classList.toggle('sah', p[b.k] === b.i)); }; body.appendChild(shown);
      for (const [k, title, list, idx] of [['n', 'Nama pertama', NAMES.nama, fitting()], ['a', 'Haiwan', NAMES.haiwan, NAMES.haiwan.map((_, i) => i)]]) { const g = el('div', 'nt-grid'); for (const i of idx) { const b = el('button', 'ib-opt', esc(list[i])); b.k = k; b.i = i; b.onclick = () => { audio.sfx('klik'); p[k] = i; draw(); }; g.appendChild(b); } const col = el('div'); col.append(el('div', 'ib-sec', title), g); body.appendChild(col); }
      draw(); await ui.panel({ title: 'Pilih Nama', body, wide: true, buttons: [{ label: 'Siap', value: true, kind: 'sah' }] }); state.set('net_profil', p);
    }
    async function pickCode(code = []) {
      for (;;) {
        const body = el('div', 'nt-pick', '<p class="lead">Tekan 4 gambar yang kawan kamu beritahu.</p>'), top = el('div', 'nt-slots'), draw = () => { top.innerHTML = Array.from({ length: CODE_LEN }, (_, i) => pic(code[i] ?? -1, 56)).join(''); top.appendChild(ui.button('Padam', () => { code.pop(); draw(); }, { kind: 'ghost' })); }, g = el('div', 'nt-pics'); draw();
        PICTURES.forEach((n, i) => { const b = el('button', 'ib-opt', `${pic(i, 56)}<b>${n}</b>`); b.onclick = () => { audio.sfx('klik'); if (code.length < CODE_LEN) { code.push(i); draw(); } }; g.appendChild(b); }); body.append(top, g);
        if (await ui.panel({ title: 'Masuk Bilik', body, wide: true, buttons: [{ label: 'Batal', value: false, kind: 'ghost' }, { label: 'Masuk', value: true, kind: 'sah' }] }) !== true) return null;
        if (code.length === CODE_LEN) return code; ui.toast('Pilih 4 gambar dahulu.', 'info');
      }
    }
    async function joinByCode() { let code = []; for (;;) { code = await pickCode(code); if (!code) return false; if (await connect('join', code) !== 'tiada_bilik') return true; } }

    /** connect behind a waiting screen, then start the session (and the game, from the start menu). '' = in the room */
    async function connect(mode, code, again) {
      if (joining || c) return 'batal'; joining = true; let why = '';
      try {
        for (;;) {
          let mineC; const p = profile(), body = el('div', 'nt-tunggu', `<span class="anak"><i></i></span><div><p class="lead">Sedang masuk bilik...</p></div>`); body.querySelector('.anak i').style.backgroundImage = `url(loading/jalan_${ctx.kedai.jantina() === 'perempuan' ? 'p' : 'l'}.webp)`;
          mineC = createClient({ url, mode, code, profile: { ...p, look: ctx.kedai.wireLook() }, names: NAMES, clock, again, emit: (e, d) => bus.emit(e, d), onJoined: () => { c = mineC; state.roomEnter(); start(); }, onEnd: ended });
          const t = setInterval(() => { if (mineC.waited > SLOW) body.lastChild.innerHTML = `<p class="lead">Server sedang bangun. Ini boleh ambil masa seminit.<br>Tunggu ya... ${Math.floor(mineC.waited)} saat</p>`; }, 500);
          const pr = ui.panel({ title: 'Main Bersama', body, closable: false, buttons: [{ label: 'Batal', value: 'batal', kind: 'ghost' }] }); pr.then((v) => v === 'batal' && mineC.cancel()); why = await mineC.ready; clearInterval(t); close(body, 'siap'); await pr;
          if (!why) { lastCode = mineC.code; if (!ctx.started) { ctx.startGame(); await wait(50); spots.settle(starts(), Math.PI / 2); } break; }
          if (why === 'batal') break;
          if (why === 'tiada_bilik' && again) { if (await ui.panel({ title: 'Bilik sudah ditutup', body: '<p class="lead">Bilik itu sudah tiada. Buat bilik baharu dan beritahu kawan 4 gambar baharu.</p>', buttons: [{ label: 'Main Sendiri', value: false, kind: 'ghost' }, { label: 'Buat Bilik', value: true, kind: 'gold' }] }) !== true) break; mode = 'create'; code = again = undefined; continue; }
          if (why === 'tiada_bilik') { ui.toast(WHY[why], 'batal', 4000); break; }
          const v = await ui.panel({ title: 'Main Bersama', body: `<p class="lead">${WHY[why] ?? 'Ada masalah. Cuba lagi.'}</p>`, buttons: [{ label: ctx.started ? 'Tutup' : 'Main Sendiri', value: 'sendiri', kind: 'ghost' }, { label: 'Cuba Lagi', value: 'lagi', kind: 'gold' }] });
          if (v !== 'lagi') { if (v === 'sendiri' && !ctx.started) ctx.startGame(); break; }
        }
      } finally { joining = false; }
      if (!why && mode === 'create') await ui.panel({ title: 'Bilik Anda', body: `<p class="lead">Beritahu kawan 4 gambar ini untuk Masuk Bilik:</p>${codeRow(lastCode, 72)}`, buttons: [{ label: 'Faham', value: true, kind: 'sah' }] });
      return why;
    }
    const starts = () => { const [x, z] = anchors.POINTS.spawn; return [[0, 0], [-1.6, 0], [1.6, 0], [0, -1.6], [-1.6, -1.6], [1.6, -1.6], [-3.2, 0], [-3.2, -1.6], [3.2, -1.6], [0, -3.2], [-1.6, -3.2], [1.6, -3.2]].map(([a, b]) => [x + a, z + b]); };

    // ---- the session: a room button (pictures + how many) and Sembang, top left
    const draw = () => { if (row && c) row.querySelector('.nt-n').textContent = c.joined ? `${c.peers.size + 1} orang` : 'Sambung...'; };
    function start() {
      friends = createFriends(ctx, c, PHRASES); friends.spawnAll(); row = el('div', 'hud-row nt-row'); const room = el('button', 'hd nt-room', `${c.code.map((i) => pic(i, 26)).join('')}<span class="nt-n"></span>`); room.setAttribute('aria-label', 'Pemain dalam bilik'); room.onclick = () => { room.blur(); audio.sfx('klik'); open(); };
      row.append(room, ui.button('Sembang', (e) => { e.currentTarget.blur(); chat(); }, { icon: 'mesej' })); ui.slot('topLeft').appendChild(row); draw();
    }
    function ended(why) { lastAt = { hour: Math.round(clock.hour * 1000) / 1000, day: clock.day }; c = null; friends?.dispose(); friends = null; row?.remove(); row = null; document.querySelector('.nt-chat')?.remove(); state.roomExit(); clock.roomStop(); bus.emit('net:left', { lost: !!why }); after(!!why); }
    const calm = async () => { while (ui.modalOpen || interact.busy || player.frozen) await wait(500); };
    async function after(lost) {
      if (lost) { ui.toast('Terputus daripada bilik.', 'info'); await calm(); if (!c && !joining && await ui.panel({ title: 'Terputus daripada bilik', body: '<p class="lead">Masuk semula ke bilik yang sama?</p>', buttons: [{ label: 'Main Sendiri', value: false, kind: 'ghost' }, { label: 'Cuba Lagi', value: true, kind: 'gold' }] }) === true) await connect('join', lastCode, lastAt); }
      await calm(); if (!c && !joining) bus.emit('net:alone');   // the story may go on
    }
    bus.on('net:peers', draw); bus.on('net:lost', () => { ui.toast('Sambungan terputus. Sedang sambung semula...', 'info'); draw(); }); bus.on('net:back', () => { ui.toast('Sudah sambung semula!', 'sah'); draw(); });
    bus.on('look', (l) => c?.broadcast('look', l)); addEventListener('pagehide', () => c?.leave());

    async function open() {
      if (busy || joining || ui.modalOpen) return; busy = true;
      try {
        if (c) return await players(); await ctx.kedai.pilihJantina();
        for (;;) {
          const v = await ui.panel({ title: 'Main Bersama', body: `<p class="lead">Main dengan kawan dalam satu bilik. Pilih <b>Buat Bilik</b> atau <b>Masuk Bilik</b> dengan 4 gambar.<br>Nama anda: <b>${esc(nameOf(profile()))}</b></p>`, buttons: [{ label: 'Tukar Nama', value: 'nama', kind: 'ghost' }, { label: 'Masuk Bilik', value: 'masuk', kind: 'sah' }, { label: 'Buat Bilik', value: 'buat', kind: 'gold' }] });
          if (v === 'nama') { await pickName(); continue; } if (v === 'buat') await connect('create'); else if (v === 'masuk' && !await joinByCode()) continue; return;
        }
      } finally { busy = false; }
    }
    async function players() {
      const me = c, body = el('div', 'nt-main', `<p class="lead">Bilik anda (beritahu kawan 4 gambar ini):</p>${codeRow(c.code, 48)}`), list = el('div', 'rp-list'); body.appendChild(list);
      const row = (img, name, host) => el('div', 'rp-row', `<div class="rp-ico"><img src="${img}" alt=""></div><div class="rp-grow rp-name">${esc(name)}${host ? ' <span class="nt-ketua">Ketua</span>' : ''}</div>`);
      const fill = () => {
        if (c !== me) return close(body, true); list.innerHTML = ''; list.appendChild(row(ui.potretAnak(), me.myName + ' (anda)', me.host === me.id));
        for (const [id, p] of me.peers) { const r = row(friends.face(id), p.name, me.host === id); r.appendChild(ui.button(friends.muted(id) ? 'Dengar' : 'Senyapkan', () => { friends.mute(id); fill(); }, { kind: 'ghost' })); list.appendChild(r); }
        if (!me.peers.size) list.appendChild(ui.kosong('kawan', 'Belum ada kawan lain dalam bilik.'));
      };
      const offs = ['net:peers', 'net:left', 'net:look'].map((e) => bus.on(e, fill) ?? (() => bus.off(e, fill))); fill(); const v = await ui.panel({ title: 'Pemain', body, wide: true, buttons: [{ label: 'Keluar Bilik', value: 'keluar', kind: 'ghost' }, { label: 'Tutup', value: true, kind: 'sah' }] }); offs.forEach((f) => f()); if (v === 'keluar' && c === me) c.leave();
    }
    function chat() {
      const old = document.querySelector('.nt-chat'); if (old) return old.remove(); if (!c) return; const back = el('div', 'nt-chat'), box = el('div', 'nt-box'), g = el('div', 'nt-says'), foot = el('div', 'ib-row'); back.onclick = (e) => { if (e.target === back) back.remove(); };
      for (const p of PHRASES) { const b = ui.button(esc(p.text), () => { friends?.chat(p.id); back.remove(); }); b.classList.add('nt-say'); g.appendChild(b); }
      for (const [e, t] of [['wave', 'Lambai'], ['clap', 'Tepuk']]) foot.appendChild(ui.button(t, () => { friends?.emote(e); back.remove(); }, { kind: 'gold' })); foot.appendChild(ui.button('Tutup', () => back.remove(), { kind: 'ghost' })); box.append(g, foot); back.appendChild(box); document.getElementById('ui').appendChild(back); g.firstChild.focus({ preventScroll: true });
      const tutup = (e) => { if (e.code === 'Escape') { e.stopImmediatePropagation(); back.remove(); } }; addEventListener('keydown', tutup, true); // Escape closes this box, it does not open Pause
      const t = setInterval(() => { if (!back.isConnected) { removeEventListener('keydown', tutup, true); return clearInterval(t); } g.classList.toggle('wait', !friends || friends.chatWait() > 0 || !c?.joined); }, 150);
    }
    ctx.net = {
      get room() { return c; }, get id() { return c?.id; }, get peers() { return c?.peers; }, get isHost() { return !!c && c.host === c.id; }, older, broadcast: (e, d) => c?.broadcast(e, d), standing: (x, z, r) => friends?.standing(x, z, r) ?? [], leave: () => c?.leave(),
      muted: (id) => !!friends?.muted(id), avatars: () => friends?.avatars() ?? [], myName: () => c?.myName ?? nameOf(profile()), create: () => connect('create'), joinByCode, pickName, open, update: (dt) => friends?.update(dt), get client() { return c; },
    };
  },
  update(dt, ctx) { ctx.net?.update(dt); },
};
