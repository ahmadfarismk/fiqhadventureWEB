// Base HUD: day/clock tag, next-prayer tag with countdown, Syiling + mata tags, pause button, start menu (over the live kampung) and pause screen.
// Emits 'game:start' when play begins. Menu look: slanted panel at the left, frameless list (arrows + Enter, or tap).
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
    const { ui, bus, state, clock, audio, input, player } = ctx; ctx.fullscreen = fs;
    const chip = (slot, cls) => { const c = ui.el('div', 'chip tag ' + cls); ui.slot(slot).appendChild(c); return c; };
    const clk = chip('topLeft', 'teal'), nxt = chip('topLeft', ''), top = ui.el('div', 'hud-row'); ui.slot('topRight').appendChild(top);
    const wang = ui.el('div', 'chip tag gold'); top.appendChild(wang); const pauseBtn = ui.button('II', () => pause(), { kind: 'primary' }); pauseBtn.classList.add('pause-btn', 'tag'); pauseBtn.setAttribute('aria-label', 'Pause'); top.appendChild(pauseBtn);
    const mata = chip('topRight', ''); let shown = '';
    const draw = () => {
      let w = clock.openWindow(); if (w && state.get('solat')?.[clock.day]?.[w.waktu.id]) w = null; // already prayed: stop the countdown
      const a = `${clock.hari} · Hari ${clock.day} · ${clock.label()}`, b = w ? `Waktu ${w.waktu.label} · ${Math.ceil(w.remaining)}s` : `Seterusnya: ${clock.next().label}`;
      if (shown === a + b) return; shown = a + b; clk.textContent = a; nxt.textContent = b; nxt.classList.toggle('gold', !!w);
    };
    bus.on('clock:minute', draw); setInterval(draw, 500); draw();
    const count = { wang: state.get('wang'), mata: state.get('mata') }; let ticking = 0;
    const show = () => { wang.textContent = `${count.wang} Syiling`; mata.textContent = `${count.mata} mata · ${state.rank().name}`; };
    const money = () => { cancelAnimationFrame(ticking); const go = () => { let more = false; for (const k of ['wang', 'mata']) { const d = state.get(k) - count[k]; if (d) { count[k] += Math.sign(d) * Math.max(1, Math.round(Math.abs(d) * 0.18)); more = true; } } show(); if (more) ticking = requestAnimationFrame(go); }; go(); };
    bus.on('state:wang', () => { money(); wang.classList.remove('bump'); void wang.offsetWidth; wang.classList.add('bump'); }); bus.on('state:mata', money); show();
    bus.on('ilmu:naik', (r) => { audio.sfx('betul'); ui.toast(`Naik pangkat ilmu: ${r.name}!`, 'gold', 4000); });

    // ---- a keyboard + touch menu list
    function menuList(parent) {
      const box = ui.el('div', 'menu-list'); parent.appendChild(box); let at = 0, btns = [];
      const pick = (i, quiet) => { at = (i + btns.length) % btns.length; btns.forEach((b, k) => b.classList.toggle('on', k === at)); if (!quiet) audio.sfx('pilih'); };
      const key = (e) => {
        if (!box.isConnected) { removeEventListener('keydown', key, true); return; } if (box.closest('.asleep') || document.querySelector('.modal-back')) return;
        if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { pick(at + (e.code === 'ArrowDown' ? 1 : -1)); e.preventDefault(); } else if (e.code === 'Enter' && !e.repeat) { btns[at]?.click(); e.preventDefault(); e.stopPropagation(); }
      };
      addEventListener('keydown', key, true);
      return { set(items) { box.innerHTML = ''; btns = items.map(([label, fn], i) => { const b = ui.el('button', 'menu-item', `<span>${label}</span>`); b.style.animationDelay = i * 50 + 'ms'; b.onpointerenter = () => pick(i, at === i); b.onclick = () => { audio.sfx('klik'); fn(); }; box.appendChild(b); return b; }); pick(0, true); } };
    }

    // ---- start menu, over a slow flight around the kampung at golden hour
    ui.hud(false); const root = document.getElementById('ui'), t = ui.el('div', 'title-screen', '<div class="side"></div><div class="logo"><h1>FIQH ADVENTURE</h1><div class="logo-sub">DUNIA UPKK</div></div>');
    const col = ui.el('div', 'menu-col'), who = ui.el('div', 'menu-who'); col.appendChild(who); t.appendChild(col); const menu = menuList(col);
    t.appendChild(ui.el('div', 'menu-hint', input.isTouch ? 'Sentuh skrin untuk bergerak dan pusing kamera' : 'Anak panah + Enter untuk memilih · WASD berjalan · Shift lari · Space lompat · E untuk guna · Esc pause'));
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
    const main = () => {
      who.textContent = '';
      menu.set([['Main Sendiri', ctx.startGame], ...(ctx.net ? [['Main Bersama', async () => { await ctx.kedai?.pilihJantina(); multi(); }]] : []), ['Setting', () => ctx.tetapan.open()], ['Kredit', () => ctx.tetapan.kredit()]]);
    };
    const multi = () => { const name = () => { who.textContent = `Nama anda: ${ctx.net.myName()}`; }; name(); menu.set([['Buat Bilik', () => ctx.net.create()], ['Masuk Bilik', () => ctx.net.joinByCode()], ['Tukar Nama', async () => { await ctx.net.pickName(); name(); }], ['Kembali', main]]); };
    ctx.menuReady = main;

    // ---- pause
    let paused = null, hudWas = true;
    function pause() {
      if (paused || !going || (ui.modalOpen && !ui.onlyDialog)) return;
      hudWas = ui.hudShown; ui.hud(false); ui.block(true); if (!ctx.net?.room) clock.pause('jeda');
      paused = ui.el('div', 'title-screen pause', '<div class="side"></div><div class="pause-head"><h1>PAUSE</h1><div>Permainan anda sudah disimpan.</div></div>'); const c = ui.el('div', 'menu-col'); paused.appendChild(c); root.appendChild(paused); state.flush();
      const items = [['Sambung', resume]];
      if (ctx.net && !player.frozen && !ui.onlyDialog) items.push([ctx.net.room ? 'Pemain' : 'Main Bersama', () => { resume(); ctx.net.open(); }]);
      items.push(['Setting', () => ctx.tetapan.open()], ['Kredit', () => ctx.tetapan.kredit()], ['Menu Utama', async () => {
        if (ctx.net?.room && await ui.panel({ title: 'Keluar bilik?', body: 'Menu Utama akan membawa kamu keluar daripada bilik ini.', buttons: [{ label: 'Tidak', value: false, kind: 'ghost' }, { label: 'Ya, keluar', value: true, kind: 'gold' }] }) !== true) return;
        ctx.net?.leave(); state.flush(); location.reload();
      }]);
      menuList(c).set(items);
    }
    function resume() { if (!paused) return; paused.remove(); paused = null; ui.hud(hudWas); ui.block(false); clock.resume('jeda'); }
    ctx.pauseGame = pause;
    addEventListener('keydown', (e) => { if (e.code !== 'Escape' || e.repeat) return; if (document.querySelector('.modal-back')) ui.escape(); else if (paused) resume(); else pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && !ctx.net?.room) pause(); });
  },
};
