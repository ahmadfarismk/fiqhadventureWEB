// Gesture pad (mouse, touch, or Space / Enter): 'line' = rub from the start marker to the end marker, 'hold' = keep pressing, 'tap'.
// Letting go early never costs anything. pad.set(cfg) starts a gesture; onRep fires per finished stroke, onPress(true|false) while touching.
import { el, ui } from './kit.js';
const clamp = (v) => Math.max(0, Math.min(1, v));
export function gesturePad({ onRep, onPress = () => {} }) {
  const pad = el('div', 'gp', '<div class="gp-track"><i></i></div><div class="gp-a"></div><div class="gp-b"></div><div class="gp-ring"><span></span></div><div class="gp-knob"></div>');
  pad.tabIndex = 0; pad.setAttribute('role', 'button'); const $ = (s) => pad.querySelector(s);
  let c = null, id = null, prog = 0, armed = false, raf = 0, last = 0;
  const paint = () => { pad.style.setProperty('--p', prog); if (c?.mode === 'line') { const k = $('.gp-knob'); k.style.left = (c.from[0] + (c.to[0] - c.from[0]) * prog) * 100 + '%'; k.style.top = (c.from[1] + (c.to[1] - c.from[1]) * prog) * 100 + '%'; } };
  const rep = () => { armed = false; pad.classList.remove('flash'); void pad.offsetWidth; pad.classList.add('flash'); setTimeout(() => { if (c && !armed) { prog = 0; paint(); } }, 180); onRep(); };
  const along = (e) => { const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, dx = c.to[0] - c.from[0], dy = c.to[1] - c.from[1]; return clamp(((x - c.from[0]) * dx + (y - c.from[1]) * dy) / (dx * dx + dy * dy)); };
  const tick = (now) => { if (id === null || c?.mode !== 'hold') return; if (armed) { prog = clamp(prog + (now - last) / 1000 / c.time); paint(); if (prog >= 1) rep(); } last = now; raf = requestAnimationFrame(tick); };
  pad.onpointerdown = (e) => {
    if (!c || id !== null) return; id = e.pointerId; pad.setPointerCapture(id); onPress(true);
    if (c.mode === 'line') { const t = along(e); armed = t < 0.45; prog = armed ? t : 0; paint(); } else if (c.mode === 'hold') { armed = true; last = performance.now(); raf = requestAnimationFrame(tick); } else rep();
  };
  pad.onpointermove = (e) => { if (e.pointerId !== id || c?.mode !== 'line') return; const t = along(e); if (!armed) { if (t < 0.25) { armed = true; prog = t; paint(); } return; } prog = Math.max(prog, t); paint(); if (prog > 0.93) rep(); }; // rubbing back and forth works too
  const up = (e) => { if (e.pointerId !== id) return; id = null; cancelAnimationFrame(raf); if (c?.mode === 'line') { armed = false; prog = 0; paint(); } onPress(false); };
  pad.onpointerup = pad.onpointercancel = up;
  const key = (e) => { if (c && !e.repeat && pad.isConnected && ['Space', 'Enter'].includes(e.code)) { e.preventDefault(); rep(); } }; addEventListener('keydown', key);
  return {
    el: pad,
    /** { mode, from, to, a, b, text, time } with positions 0..1 */
    set(cfg) {
      c = cfg; prog = 0; armed = false; pad.dataset.mode = c.mode; paint(); const txt = $('.gp-ring span');
      txt.textContent = c.text ?? ''; pad.setAttribute('aria-label', c.text ?? '');
      if (c.mode === 'line') {
        for (const [q, p, t] of [['.gp-a', c.from, c.a], ['.gp-b', c.to, c.b]]) { const m = $(q); m.style.left = p[0] * 100 + '%'; m.style.top = p[1] * 100 + '%'; m.innerHTML = `<b>${ui.esc(t)}</b>`; }
        const tr = $('.gp-track'), v = c.from[0] === c.to[0]; pad.classList.toggle('vert', v); pad.classList.toggle('back', v ? c.to[1] < c.from[1] : c.to[0] < c.from[0]);
        tr.style.left = Math.min(c.from[0], c.to[0]) * 100 + '%'; tr.style.top = Math.min(c.from[1], c.to[1]) * 100 + '%'; tr.style.width = Math.abs(c.to[0] - c.from[0]) * 100 + '%'; tr.style.height = Math.abs(c.to[1] - c.from[1]) * 100 + '%';
      }
    },
    off() { c = null; }, pulse() { pad.classList.remove('nudge'); void pad.offsetWidth; pad.classList.add('nudge'); }, get pressing() { return id !== null; },
    dispose() { c = null; cancelAnimationFrame(raf); removeEventListener('keydown', key); pad.remove(); },
  };
}
