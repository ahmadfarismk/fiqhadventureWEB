// Keyboard + mouse-drag camera + touch joystick. Read-only state for the player controller.
export const input = {
  move: { x: 0, z: 0 },   // -1..1, x = right, z = forward
  run: false,
  jump: false,            // set on press, consumed by the player
  look: { dx: 0, dy: 0 }, // accumulated camera drag, consumed each frame
  zoom: 0,
  enabled: true,          // false while a modal panel is open
};
const keys = new Set();
const isTouch = matchMedia('(pointer: coarse)').matches;
input.isTouch = isTouch;

addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat && input.enabled && !e.defaultPrevented && !/BUTTON|INPUT/.test(e.target.tagName)) input.jump = true; keys.add(e.code); });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
// the browser's own right-click menu, picture dragging and text selection would cut a held mouse button short, on every screen of the game
for (const t of ['contextmenu', 'dragstart', 'selectstart']) addEventListener(t, (e) => e.preventDefault());

export function updateInput() {
  if (!input.enabled) { input.move.x = input.move.z = 0; input.jump = false; return; }
  if (!joy.active) {
    input.move.x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    input.move.z = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  }
  input.run = joy.run || keys.has('ShiftLeft') || keys.has('ShiftRight');
}

// --- camera drag (mouse: right or left drag on canvas; touch: right half) ---
let drag = null; const fingers = new Map(); let pinch = 0;
export function bindCanvas(canvas) {
  canvas.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId);
    if (fingers.size === 2) { drag = null; pinch = spread(); } else if (fingers.size === 1) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const d = spread(); input.zoom += (pinch - d) / 40; pinch = d; return; }
    if (!drag || drag.id !== e.pointerId) return;
    input.look.dx += e.clientX - drag.x; input.look.dy += e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const end = (e) => { fingers.delete(e.pointerId); if (drag?.id === e.pointerId) drag = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => { input.zoom += Math.sign(e.deltaY); }, { passive: true });
  if (isTouch) buildJoystick();
}
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };

// --- virtual joystick (touch only) ---
const joy = { active: false, run: false };
function buildJoystick() {
  const zone = document.createElement('div');
  zone.className = 'joy-zone';
  zone.innerHTML = '<div class="joy-base"><div class="joy-knob"></div></div>';
  document.body.appendChild(zone);
  const base = zone.firstChild, knob = base.firstChild;
  let id = null, cx = 0, cy = 0;
  zone.addEventListener('pointerdown', (e) => {
    id = e.pointerId; joy.active = true; zone.setPointerCapture(id);
    const r = base.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    move(e);
  });
  const move = (e) => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - cx, dy = e.clientY - cy; const R = 50, d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    if (input.enabled) { input.move.x = dx / R; input.move.z = -dy / R; }
  };
  zone.addEventListener('pointermove', move);
  const end = (e) => { if (e.pointerId !== id) return; id = null; joy.active = false; knob.style.transform = ''; input.move.x = input.move.z = 0; };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  const btns = document.createElement('div'); btns.className = 'touch-btns'; btns.innerHTML = '<button class="t-run" aria-pressed="false">Lari</button><button class="t-jump">Lompat</button>'; document.body.appendChild(btns);
  const [run, jump] = btns.children; run.onpointerdown = (e) => { e.preventDefault(); joy.run = !joy.run; run.classList.toggle('on', joy.run); run.setAttribute('aria-pressed', joy.run); }; jump.onpointerdown = (e) => { e.preventDefault(); if (input.enabled) input.jump = true; };
}
