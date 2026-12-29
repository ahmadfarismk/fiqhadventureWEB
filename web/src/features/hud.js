// Base HUD: the time board (sky dial, next prayer with countdown, wuduk), the purse (Syiling, mata) with pause, the start menu over the live kampung and
// the pause screen. Emits 'game:start' when play begins. Menus: a list of wooden boards (arrows + Enter, mouse or tap).
import { PRESETS } from '../avatar/presets.js';
import { potret } from '../ui/thumb.js';
const fs = {
  kind() {
    if (navigator.standalone || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches) return 'app';
    if (document.fullscreenEnabled || document.webkitFullscreenEnabled) return 'ok';
    return /iPhone|iPod/.test(navigator.userAgent) ? 'iphone' : 'none';
  },
  get on() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  async set(v) { const d = document.documentElement; try { if (v) { await (d.requestFullscreen || d.webkitRequestFullscreen).call(d, { navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } else await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch {} },
};

export default {
  id: 'hud', order: 0,
  init(ctx) {
    const { ui, bus, state, clock, audio, input, player } = ctx, { ikon } = ui; ctx.fullscreen = fs;
    const angka = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ','), jam = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

    // ---- faces for the dialogue box: the villager standing in the world when there is one, else the look sheet
    const SIAPA = { 'Pustakawan': 'kak_sofia', 'Imam Haji Rahman': 'imam', 'Pak Long Karim': 'pak_long', 'Pak Bilal Osman': 'pak_bilal', 'Pak Bilal': 'pak_bilal' }, buka = (n) => PRESETS[SIAPA[n] ?? n.toLowerCase().replace(/ /g, '_')];
    ui.potret = (name) => { if (!name) return null; try { const n = ctx.world.npcs?.().find((x) => x.name === name), look = n?.avatar?.look ?? buka(name); return look ? potret(ctx.renderer, name, look) : null; } catch (e) { console.error('[potret]', name, e); return null; } };
    /** the child's own face; j = 'lelaki' | 'perempuan' shows the plain uniform instead of what is worn */
    ui.potretAnak = (j) => potret(ctx.renderer, 'anak' + (j ?? JSON.stringify(ctx.kedai.wireLook())), ctx.kedai.lookFor(j ?? ctx.kedai.jantina(), j ? {} : state.get('worn')))[0];

    // ---- time, next prayer and wuduk: one board, top left. The dial is the sky over a day: noon at the top, a notch for each waktu
    const pt = (h, r) => { const a = (h - 12) / 24 * Math.PI * 2; return `${(32 + Math.sin(a) * r).toFixed(1)} ${(32 - Math.cos(a) * r).toFixed(1)}`; };
    const masa = ui.el('div', 'hd hd-masa', `<svg class="hd-dial" viewBox="0 0 64 64" aria-hidden="true"><clipPath id="hdk"><circle cx="32" cy="32" r="23"/></clipPath><g clip-path="url(#hdk)"><rect class="langit" width="64" height="64"/><g class="jarum"><circle cx="32" cy="17" r="6.5" fill="#ffe08a" stroke="#fff6d8" stroke-width="2"/><path d="M36 43.5a6 6 0 1 0 0 11 7 7 0 0 1 0-11z" fill="#f4efe4"/></g><path d="M0 64V40q9-7 18-3 7-8 17-3 8-7 29 2v28z" fill="#1d5a46"/><path d="M27 40l5-5 5 5v6H27z" fill="#0E1A33"/></g><circle class="rel" cx="32" cy="32" r="27"/><circle class="baki" cx="32" cy="32" r="27" pathLength="100" transform="rotate(-90 32 32)"/>${clock.WAKTU.map((w) => `<path data-w="${w.id}" d="M${pt(w.clock, 24)}L${pt(w.clock, 30)}"/>`).join('')}</svg><div class="hd-jam"><div><b></b><small></small></div><div class="hd-nx"></div></div>`);
    const wudukEl = ui.el('div', 'hd-wuduk', `${ikon('titis')}<span></span>`); masa.appendChild(wudukEl); ui.slot('topLeft').appendChild(masa);
    const Q = (s) => masa.querySelector(s), [jamB, hariS, nxt, baki, jarum, langit] = ['.hd-jam b', '.hd-jam small', '.hd-nx', '.baki', '.jarum', '.langit'].map(Q), notch = [...masa.querySelectorAll('[data-w]')]; let shown = '';
    const draw = () => {
      let w = clock.openWindow(); if (w && state.get('solat')?.[clock.day]?.[w.waktu.id]) w = null; // already prayed: stop the countdown
      const nx = w?.waktu ?? clock.next(), h = clock.hour, a = `${clock.hari} · Hari ${clock.day}|${clock.label()}|${w ? `Waktu ${nx.label}|${Math.ceil(w.remaining)}s` : `${nx.label}|${jam(nx.clock)}`}`;
      if (shown === a) return; shown = a; const [d, j, n, s] = a.split('|'); jamB.textContent = j; hariS.textContent = d; nxt.innerHTML = `<span>${n}</span> <i>${s}</i>`; masa.classList.toggle('kini', !!w); masa.setAttribute('aria-label', `${d}, ${j}. ${w ? '' : 'Seterusnya: '}${n} ${s}`);
      baki.style.strokeDasharray = w ? `${w.remaining / w.waktu.window * 100} 100` : '0 100'; jarum.style.transform = `rotate(${(h - 12) * 15}deg)`; langit.style.fill = h < 5.6 || h >= 19.4 ? '#1a2a5e' : h < 7.2 || h >= 17.8 ? '#ee9a62' : '#63b9e8'; for (const e of notch) e.classList.toggle('on', e.dataset.w === nx.id);
    };
    bus.on('clock:minute', draw); setInterval(draw, 500); draw();
    const wuduk = () => { const on = !!state.get('wuduk'); wudukEl.classList.toggle('ada', on); wudukEl.lastChild.innerHTML = `Wuduk: ${on ? 'Ada' : 'Tiada'}${on ? ikon('tanda') : ''}`; }; bus.on('state:wuduk', wuduk); wuduk();

    // ---- money, mata and pause: one board, top right (the map hangs under it: features/peta.js)
    const top = ui.el('div', 'hud-row'); ui.slot('topRight').appendChild(top);
    const dompet = ui.el('div', 'hd hd-dompet', `<span class="w"><i class="coin"></i><b></b></span><span class="m">${ikon('bintang')}<b></b></span>`); top.appendChild(dompet);
    const pauseBtn = ui.el('button', 'hd pause-btn', ikon('jeda')); pauseBtn.onclick = () => { audio.sfx('klik'); pauseBtn.blur(); pause(); }; pauseBtn.setAttribute('aria-label', 'Pause'); pauseBtn.dataset.tip = 'Pause'; top.appendChild(pauseBtn);
    const count = { wang: state.get('wang'), mata: state.get('mata') }, cell = { wang: dompet.children[0], mata: dompet.children[1] }; let ticking = 0;
    const show = () => { for (const k of ['wang', 'mata']) cell[k].querySelector('b').textContent = angka(count[k]); dompet.setAttribute('aria-label', `${count.wang} Syiling, ${count.mata} mata`); dompet.dataset.tip = `${count.wang} Syiling · ${count.mata} mata · ${state.rank().name}`; };
    const money = () => { cancelAnimationFrame(ticking); const go = () => { let more = false; for (const k of ['wang', 'mata']) { const d = state.get(k) - count[k]; if (d) { count[k] += Math.sign(d) * Math.max(1, Math.round(Math.abs(d) * 0.18)); more = true; } } show(); if (more) ticking = requestAnimationFrame(go); }; go(); };
    const naik = (k) => (n) => { money(); if (!n) return; const c = cell[k]; c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); const f = ui.el('em', n > 0 ? '' : 'turun', (n > 0 ? '+' : '') + angka(Math.round(n))); c.appendChild(f); setTimeout(() => f.remove(), 1300); };
    bus.on('wang:delta', naik('wang')); bus.on('mata:delta', naik('mata')); bus.on('state:wang', money); bus.on('state:mata', money); show();
    bus.on('ilmu:naik', (r) => { audio.sfx('betul'); ui.toast(`Naik pangkat ilmu: ${r.name}!`, 'gold', 4000); });

    // ---- a keyboard + touch menu list
    function menuList(parent) {
      const box = ui.el('div', 'menu-list'); parent.appendChild(box); let at = 0, btns = [];
      const pick = (i, quiet) => { at = (i + btns.length) % btns.length; btns.forEach((b, k) => b.classList.toggle('on', k === at)); if (!quiet) audio.sfx('pilih'); };
      const key = (e) => {
        if (!box.isConnected) { removeEventListener('keydown', key, true); return; } if (box.closest('.asleep, .tunggu') || document.querySelector('.modal-back')) return;
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code];
        if (d) { pick(at + d); btns[at].focus({ preventScroll: true }); e.preventDefault(); } else if (e.code === 'Enter' && !e.repeat) { btns[at]?.click(); e.preventDefault(); e.stopPropagation(); }
      };
      addEventListener('keydown', key, true);
      /** items: [label, onClick, icon]. The first is the main action, full width; then `wide` more full-width ones, the rest in pairs */
      return { set(items, wide = 1) { box.innerHTML = ''; btns = items.map(([label, fn, ic], i) => { const b = ui.el('button', 'menu-item' + (i === 0 ? ' utama' : i > wide ? ' kecil' : ''), `${ikon(ic)}<span>${label}</span>`); b.style.animationDelay = i * 45 + 'ms'; b.onpointerenter = () => pick(i, at === i); b.onfocus = () => pick(i, true); b.onclick = () => { audio.sfx('klik'); fn(); }; box.appendChild(b); return b; }); pick(0, true); } };
    }
    /** who is playing: face, rank and how far to the next one */
    const kadAnak = (extra = '') => { const r = state.rank(), il = state.get('ilmu') || 0; let lo = 0; while (state.rank(lo).i < r.i) lo = state.rank(lo).next; return `<img src="${ui.potretAnak()}" alt=""><div><b>${r.name}</b>${r.next ? `<div class="rp-bar"><i style="width:${Math.min(100, (il - lo) / (r.next - lo) * 100)}%"></i></div>` : ''}<small>Hari ${clock.day} · <i class="coin"></i> ${angka(state.get('wang'))} · ${ikon('bintang')} ${angka(state.get('mata'))}</small>${extra}</div>`; };

    // ---- start menu, over a slow flight around the kampung at golden hour. It waits (class tunggu) until the loading picture has opened
    ui.hud(false); const root = document.getElementById('ui'), t = ui.el('div', 'title-screen tunggu', '<div class="logo"><h1><span>Fiqh</span><span>Adventure</span></h1><div class="logo-sub">Dunia UPKK</div></div>');
    const col = ui.el('div', 'menu-col'), who = ui.el('div', 'menu-who'); col.appendChild(who); t.appendChild(col); const menu = menuList(col);
    if (!input.isTouch) t.appendChild(ui.el('div', 'menu-hint', [['W A S D', 'Jalan'], ['Shift', 'Lari'], ['Space', 'Lompat'], ['E', 'Guna'], ['Esc', 'Pause']].map(([k, l]) => `<span><kbd>${k}</kbd>${l}</span>`).join('')));
    root.appendChild(t);
    let time = 0; ctx.titleHour = 17.4;
    const SHOTS = [ // [camera from, camera to, look at]
      [[-70, 16, 62], [-30, 12, 66], [-20, 4, 10]], [[14, 7, -30], [-14, 9, -34], [0, 8, -80]], [[84, 9, 34], [66, 7, 40], [62, 3, 4]], [[-66, 6, 84], [-74, 9, 46], [-112, 0, 62]]];
    ctx.shot = (dt, cam) => {
      time += dt; const T = 14, i = Math.floor(time / T) % SHOTS.length, k = (time % T) / T, [a, b, l] = SHOTS[i];
      cam.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); cam.lookAt(...l); const edge = Math.min(k, 1 - k) * T; t.style.setProperty('--veil', Math.max(0, 1 - edge / 0.7));
    };
    let going = false;
    ctx.startGame = () => {
      if (going) return; going = true; audio.unlock(); if (input.isTouch && fs.kind() === 'ok') fs.set(true);
      ctx.shot = null; ctx.titleHour = null; player.snap(); t.classList.add('out', 'asleep'); setTimeout(() => t.remove(), 600); ui.hud(true); bus.emit('game:start');
    };
    const back = () => state.get('watak')?.asked; // has played before
    const main = () => {
      who.className = 'menu-who' + (back() ? ' ada' : ''); who.innerHTML = back() ? kadAnak() : 'Selamat datang ke kampung!';
      menu.set([['Main Sendiri', ctx.startGame, 'main'], ...(ctx.net ? [['Main Bersama', async () => { await ctx.kedai?.pilihJantina(); multi(); }, 'kawan']] : []), ['Setting', () => ctx.tetapan.open(), 'tetapan'], ['Kredit', () => ctx.tetapan.kredit(), 'maklumat']], ctx.net ? 1 : 0);
    };
    const multi = () => { const name = () => { who.className = 'menu-who ada'; who.innerHTML = `<img src="${ui.potretAnak()}" alt=""><div><small>Nama anda:</small><b>${ui.esc(ctx.net.myName())}</b></div>`; }; name(); menu.set([['Buat Bilik', () => ctx.net.create(), 'rumah'], ['Masuk Bilik', () => ctx.net.joinByCode(), 'masuk'], ['Tukar Nama', async () => { await ctx.net.pickName(); name(); }, 'nama'], ['Kembali', main, 'kiri']]); };
    ctx.menuReady = () => { t.classList.remove('tunggu'); main(); };

    // ---- pause
    let paused = null, hudWas = true;
    function pause() {
      if (paused || !going || (ui.modalOpen && !ui.onlyDialog)) return;
      hudWas = ui.hudShown; ui.hud(false); ui.block(true); if (!ctx.net?.room) clock.pause('jeda');
      paused = ui.el('div', 'title-screen pause', `<div class="logo pause-head"><h1><span>Pause</span></h1><div class="logo-sub">Permainan sudah disimpan</div></div>`); const goal = ctx.cerita?.cur?.text ?? document.querySelector('.objective:not(.hidden) .t')?.textContent, c = ui.el('div', 'menu-col', `<div class="menu-who ada">${kadAnak(goal ? `<p>${ikon('bendera')} ${ui.esc(goal)}</p>` : '')}</div>`); paused.appendChild(c); root.appendChild(paused); state.flush();
      const items = [['Sambung', resume, 'main']];
      if (ctx.net && !player.frozen && !ui.onlyDialog) items.push([ctx.net.room ? 'Pemain' : 'Main Bersama', () => { resume(); ctx.net.open(); }, 'kawan']);
      const wide = items.length - 1; items.push(['Setting', () => ctx.tetapan.open(), 'tetapan'], ['Kredit', () => ctx.tetapan.kredit(), 'maklumat'], ['Menu Utama', async () => {
        if (ctx.net?.room && await ui.panel({ title: 'Keluar bilik?', body: 'Menu Utama akan membawa kamu keluar daripada bilik ini.', buttons: [{ label: 'Tidak', value: false, kind: 'ghost' }, { label: 'Ya, keluar', value: true, kind: 'gold' }] }) !== true) return;
        ctx.net?.leave(); state.flush(); location.reload();
      }, 'keluar']);
      menuList(c).set(items, wide);
    }
    function resume() { if (!paused) return; const p = paused; paused = null; p.classList.add('out', 'asleep'); setTimeout(() => p.remove(), 200); ui.hud(hudWas); ui.block(false); clock.resume('jeda'); }
    ctx.pauseGame = pause;
    addEventListener('keydown', (e) => { if (e.code !== 'Escape' || e.repeat) return; if (document.querySelector('.modal-back')) ui.escape(); else if (paused) resume(); else pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && !ctx.net?.room) pause(); });
  },
};
