// Keyboard + mouse-drag camera + touch joystick. Read-only state for the player controller.
export const input = {
  move: { x: 0, z: 0 },   // -1..1, x = right, z = forward
  run: false,
  look: { dx: 0, dy: 0 }, // accumulated camera drag, consumed each frame
  zoom: 0,
  enabled: true,          // false while a modal panel is open
};
const keys = new Set();
const isTouch = matchMedia('(pointer: coarse)').matches;
input.isTouch = isTouch;

addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; keys.add(e.code); });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

export function updateInput() {
  if (!input.enabled) { input.move.x = input.move.z = 0; return; }
  if (!joy.active) {
    input.move.x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    input.move.z = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  }
  input.run = keys.has('ShiftLeft') || keys.has('ShiftRight');
}

// --- camera drag (mouse: right or left drag on canvas; touch: right half) ---
let drag = null;
export function bindCanvas(canvas) {
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.4) return; // joystick side
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    input.look.dx += e.clientX - drag.x; input.look.dy += e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const end = (e) => { if (drag?.id === e.pointerId) drag = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => { input.zoom += Math.sign(e.deltaY); }, { passive: true });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  if (isTouch) buildJoystick();
}

// --- virtual joystick (touch only) ---
const joy = { active: false };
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
    input.run = d > R * 0.95;
  };
  zone.addEventListener('pointermove', move);
  const end = (e) => { if (e.pointerId !== id) return; id = null; joy.active = false; knob.style.transform = ''; input.move.x = input.move.z = 0; input.run = false; };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
}
