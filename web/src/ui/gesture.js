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

// ---- small helpers for games played in the 3D room (library quiz, saf)
export const FIKIR_MS = 1200;
/** the think pause after a wrong try: `box` cannot be pressed and shows a calm filling line, so guessing by spamming does not pay */
export async function fikir(box, ms = FIKIR_MS) {
  const bar = el('div', 'fk', '<i></i>'); bar.style.setProperty('--ms', ms + 'ms'); const f = document.activeElement; box.inert = true; box.classList.add('fk-on'); box.appendChild(bar);
  await new Promise((r) => setTimeout(r, ms)); bar.remove(); box.inert = false; box.classList.remove('fk-on'); if (box.contains(f)) f.focus({ preventScroll: true });
}
/** the floor point [x, z] under a pointer event, or null */
export function lantai(e, camera, y = 0) {
  const o = camera.position, d = o.clone().set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2, 0.5).unproject(camera).sub(o); if (d.y > -1e-3) return null;
  const k = (y - o.y) / d.y; return [o.x + d.x * k, o.z + d.z * k];
}
/** keep a DOM element over a place in the world, always inside the screen (`top` px stay free for the question) */
export const lekat = (node, v, camera, top = 0) => jajar([node], [v], camera, top);
/** the same for a row of labels given left to right: neighbours push each other aside, so none covers another */
export function jajar(nodes, places, camera, top = 0) {
  const P = nodes.map((n, i) => { const p = places[i].clone().project(camera), w = n.offsetWidth / 2 + 5; return { w, x: (p.x + 1) / 2 * innerWidth, y: Math.max(top + n.offsetHeight, Math.min(innerHeight - 8, (1 - p.y) / 2 * innerHeight)) }; });
  for (let k = 0; k < 8; k++) { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], o = a.x + a.w - (b.x - b.w); if (o > 0) { a.x -= o / 2; b.x += o / 2; } } for (const p of P) p.x = Math.max(p.w, Math.min(innerWidth - p.w, p.x)); }
  nodes.forEach((n, i) => { n.style.transform = `translate(${P[i].x.toFixed(1)}px, ${P[i].y.toFixed(1)}px) translate(-50%, -100%)`; });
}
