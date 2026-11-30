// Tiny event bus. Every module talks through this instead of importing each other.
const map = new Map();
export const bus = {
  on(ev, fn) { (map.get(ev) || map.set(ev, new Set()).get(ev)).add(fn); return () => map.get(ev)?.delete(fn); },
  once(ev, fn) { const off = bus.on(ev, (...a) => { off(); fn(...a); }); return off; },
  emit(ev, ...args) { for (const fn of [...(map.get(ev) || [])]) { try { fn(...args); } catch (e) { console.error(`[bus] ${ev}`, e); } } },
  wait(ev) { return new Promise((r) => bus.once(ev, r)); },
};
