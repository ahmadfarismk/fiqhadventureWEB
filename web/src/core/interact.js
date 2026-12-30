// Proximity prompts ("E - Ambil wuduk") and enter/exit zones.
// interact.add({ id, at:[x,z], radius, label, key?, enabled?(), onUse() }) -> remove()
// interact.zone({ id, at:[x,z], radius | box:[minX,minZ,maxX,maxZ], onEnter(), onExit() }) -> remove()
import { bus } from './bus.js';

const prompts = new Map(), zones = new Map();
let current = null, shown, el, busy = false;

export const interact = {
  add(p) { prompts.set(p.id, { radius: 2.2, key: 'E', ...p }); return () => prompts.delete(p.id); },
  remove(id) { prompts.delete(id); zones.delete(id); },
  zone(z) { zones.set(z.id, { ...z, inside: false }); return () => zones.delete(z.id); },
  get busy() { return busy; },
  /** run an async action with prompts hidden; prevents double triggers */
  async run(fn) { if (busy) return; busy = true; hide(); try { await fn(); } finally { busy = false; } },
  mount(root) {
    el = document.createElement('button');
    el.className = 'prompt hidden';
    root.appendChild(el);
    el.addEventListener('click', use);
    addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat) use(); });
  },
  update(pos, blocked) {
    for (const z of zones.values()) {
      const inside = z.box ? pos.x >= z.box[0] && pos.x <= z.box[2] && pos.z >= z.box[1] && pos.z <= z.box[3]
        : Math.hypot(pos.x - z.at[0], pos.z - z.at[1]) <= z.radius;
      if (inside !== z.inside) { z.inside = inside; try { (inside ? z.onEnter : z.onExit)?.(); } catch (e) { console.error(e); } bus.emit(inside ? 'zone:enter' : 'zone:exit', z.id); }
    }
    let best = null, bd = Infinity;
    if (!busy && !blocked) for (const p of prompts.values()) {
      const d = Math.hypot(pos.x - p.at[0], pos.z - p.at[1]);
      const a = p.priority || 0, b = best ? best.priority || 0 : -Infinity;
      if (d <= p.radius && (a > b || (a === b && d < bd)) && (!p.enabled || p.enabled())) { best = p; bd = d; }
    }
    if (best !== current || (best && best.label !== shown)) {
      current = best; shown = best?.label;
      if (best) { el.innerHTML = `<span class="key">${best.key}</span>${best.label}`; el.classList.remove('hidden'); } else hide();
    }
  },
};
function hide() { current = null; el?.classList.add('hidden'); }
function use() { if (!current || busy) return; const p = current; interact.run(async () => { await p.onUse(); }); }
