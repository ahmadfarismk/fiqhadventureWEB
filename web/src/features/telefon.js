// Telefon: a real phone that slides up in the child's hand. Apps are added with ctx.telefon.register({id,label,icon|emoji,open,badge?}).
// While an app runs, every ui.panel it opens is shown on the phone's screen (ui.host). Leaving an app with a null value goes back to the
// home screen; any other value (go there, ride, start a drill) puts the phone away. Key P or the dock button.
import './telefon.css';
import { ikon, appIkon } from '../ui/ikon.js';
const LEBAR = new Set(['kadilmu', 'pakaian', 'latihan', 'kamus', 'peta']);   // these turn the phone on its side
const KELUAR = new Set(['latihan', 'mainan', 'kerja', 'kenderaan']);  // a choice here means: put the phone away first
const DOK = ['kamera', 'mesej', 'galeri', 'peta'];
const UTAMA = ['harian', 'mainan', 'kerja', 'kadilmu', 'latihan', 'kamus', 'solat', 'pakaian', 'kenderaan', 'tetapan'];

export default {
  id: 'telefon', order: 5,
  init(ctx) {
    const { ui, clock, state, player, audio, bus } = ctx, { el } = ui, apps = [], find = (id) => apps.find((a) => a.id === id);
    let isOpen = false, tf = null, scr, home, bar, running = null, held = false, back;
    const wall = () => { const h = clock.hour, s = document.documentElement.style; s.setProperty('--tf-a', h < 6 || h >= 19.6 ? '#101b46' : h < 8 ? '#f5a86a' : h < 17.5 ? '#3fa3dd' : '#d9655d'); s.setProperty('--tf-b', h < 6 || h >= 19.6 ? '#3b4a86' : h < 8 ? '#ffe2b0' : h < 17.5 ? '#c4ecf4' : '#ffc988'); };
    const tick = () => {
      if (!bar) return; const batt = Math.round(100 - Math.min(1, Math.max(0, (clock.hour - 6) / 16)) * 82), n = ctx.net?.room ? 4 : 3;
      bar.innerHTML = `<b>${clock.label()}</b><span class="tf-sig" aria-label="Isyarat">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span><span class="tf-bat" aria-label="Bateri ${batt}%"><i style="width:${batt}%"></i></span>`;
      const t = home?.querySelector('.tf-jam'); if (t) t.textContent = clock.label();
    };
    const icon = (a) => { const b = el('button', 'tf-app', `${appIkon(a.id) || (a.icon ? `<img src="${a.icon}" alt="">` : `<div class="tf-emoji" style="background:${a.warna ?? '#fff'}">${a.emoji || ikon('telefon')}</div>`)}<span>${ui.esc(a.label)}</span>`), n = a.badge?.() || 0; if (n) b.appendChild(el('em', '', String(Math.min(n, 9)))); b.onclick = () => run(a, b); return b; };
    function drawHome() {
      home.innerHTML = ''; const nx = clock.next(), goal = document.querySelector('.objective:not(.hidden)')?.textContent.trim(), foto = ctx.kamera?.dinding(); home.style.backgroundImage = foto ? `linear-gradient(rgba(14,26,51,.15), rgba(14,26,51,.45)), url(${foto})` : '';
      home.appendChild(el('div', 'tf-masa', `<div class="tf-jam">${clock.label()}</div><div>${clock.hari} · Hari ${clock.day}</div>`));
      const w = el('div', 'tf-wid'), chip = (html, id) => { const b = el('button', '', html); b.onclick = () => find(id) && run(find(id), b); w.appendChild(b); };
      chip(`${ikon('waktu')}<small>Seterusnya</small><b>${nx.label}</b>`, 'solat'); chip(`${ikon('kerja')}<small>Syiling</small><b><i class="coin"></i> ${state.get('wang')}</b>`, 'kerja'); if (goal) { chip(`${ikon('bendera')}<small>Sekarang</small><b>${ui.esc(goal)}</b>`, 'harian'); w.lastChild.classList.add('penuh'); } home.appendChild(w);
      const g = el('div', 'tf-grid'), d = el('div', 'tf-dok'), rest = [...UTAMA.map(find).filter(Boolean), ...apps.filter((a) => !UTAMA.includes(a.id) && !DOK.includes(a.id))]; rest.forEach((a, i) => { const b = icon(a); b.style.setProperty('--i', i); g.appendChild(b); }); for (const id of DOK) if (find(id)) d.appendChild(icon(find(id))); home.append(g, d);
    }
    async function run(a, from) {
      if (running) return; running = a.id; audio.sfx('klik'); const s = scr.getBoundingClientRect(), r = (from ?? scr).getBoundingClientRect(); tf.style.setProperty('--ox', (r.left + r.width / 2 - s.left) / s.width * 100 + '%'); tf.style.setProperty('--oy', (r.top + r.height / 2 - s.top) / s.height * 100 + '%');
      if (a.luar) { await hide(); running = null; return a.open(); }
      tf.classList.add('app'); tf.classList.toggle('land', LEBAR.has(a.id)); ui.host = scr; ui.hostValue = null; let away = false;
      ui.onHostValue = (v) => { if (v != null && v !== true && KELUAR.has(a.id)) { away = true; hide(); } };
      try { await a.open(); } catch (e) { console.error('[telefon app]', a.id, e); }
      ui.onHostValue = null; running = null; if (away || !isOpen) return;
      if (ui.hostValue != null && ui.hostValue !== true) return hide();
      ui.host = null; tf.classList.remove('app', 'land'); drawHome(); tick();
    }
    function show() {
      isOpen = true; wall(); clock.pause('telefon'); ui.block(true); held = !ctx.kenderaan?.riding && !player.avatar.arms && !player.frozen; if (held) player.avatar.work('telefon');
      back = el('div', 'tf-back'); back.onclick = () => { if (!running) hide(); }; tf = el('div', 'tf'); tf.setAttribute('role', 'dialog'); tf.setAttribute('aria-label', 'Telefon'); scr = el('div', 'tf-scr'); bar = el('div', 'tf-bar'); home = el('div', 'tf-home'); scr.append(home, bar);
      const h = el('button', 'tf-h', '<i></i>'); h.setAttribute('aria-label', 'Skrin utama'); h.onclick = goHome; tf.append(scr, h, el('div', 'tf-kam')); document.getElementById('ui').append(back, tf); drawHome(); tick(); void tf.offsetWidth; back.classList.add('in'); tf.classList.add('in'); audio.sfx('buka');
    }
    function hide() {
      if (!isOpen) return Promise.resolve(); isOpen = false; for (const p of scr.querySelectorAll('.modal-back:not(.gone) .panel')) p.close(null); ui.host = null; const a = tf, b = back; tf = back = null; a.classList.remove('in'); b.classList.remove('in'); if (held) player.avatar.work(''); clock.resume('telefon'); ui.block(false); audio.sfx('pilih'); return new Promise((r) => setTimeout(() => { a.remove(); b.remove(); r(); }, 330));
    }
    const top = () => [...(scr?.querySelectorAll('.modal-back:not(.gone) .panel') ?? [])].at(-1);
    function goHome() { audio.sfx('klik'); const p = top(); if (p) { if (p.closable) p.close(null); } else hide(); }
    const t = ctx.telefon = {
      register(a) { const i = apps.findIndex((x) => x.id === a.id); if (i >= 0) apps[i] = a; else apps.push(a); }, get apps() { return apps; }, get isOpen() { return isOpen; },
      close: hide, open() { if (!isOpen && !ui.modalOpen) show(); }, async openApp(id) { if (!isOpen) t.open(); if (isOpen && find(id)) await run(find(id)); },
      /** the red dot on the dock button */
      tanda() { const n = apps.reduce((m, a) => m + (a.pokok ? a.badge?.() || 0 : 0), 0); dot.textContent = n || ''; dot.classList.toggle('hidden', !n); if (n) { b.classList.remove('getar'); void b.offsetWidth; b.classList.add('getar'); } },
    };
    bus.on('clock:minute', tick);
    const b = el('button', 'dock-btn rp-dock', `<span class="ap rp-dock-ico" style="--ap:#24324A">${ikon('telefon')}</span><span>Telefon</span>`), dot = el('em', 'tf-dot hidden'); b.appendChild(dot); b.dataset.kunci = 'P'; b.onclick = () => { b.blur(); audio.sfx('klik'); t.open(); }; ui.slot('bottomRight').appendChild(b);
    addEventListener('keydown', (e) => {
      if (isOpen && e.code === 'Escape') { e.stopImmediatePropagation(); if (!e.repeat) goHome(); return; }
      if (e.code !== 'KeyP' || e.repeat || !ctx.started) return; if (!isOpen) t.open(); else if (!running) hide();
    }, true);
  },
};
