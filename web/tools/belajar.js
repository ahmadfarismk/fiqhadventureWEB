// Dev-only: plays a running lesson by itself. const b = await import('/tools/belajar.js'); await b.main({ salah: 0.2 })
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ctx = () => window.__ctx;
/** salah: share of deliberate wrong picks; until(): stop early; max: seconds. Returns what was played, with the seconds each game took. */
export async function main({ salah = 0, until = () => false, max = 900 } = {}) {
  const log = [], t0 = performance.now(); let n = 0, tag = '';
  while (document.querySelector('.kb') && performance.now() - t0 < max * 1000 && !until()) {
    const A = ctx().kelas.arena, kb = document.querySelector('.kb'), now = (performance.now() - t0) / 1000, t = kb.querySelector('.kb-prog').textContent + ' ' + kb.querySelector('.kb-tag').textContent; if (t !== tag) log.push(`${now.toFixed(0)}s ${tag = t}`);
    const next = kb.querySelector('.kb-next:not([disabled])'), pad = kb.querySelector('.gp');
    if (pad) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); await wait(700); } else if (next) { next.click(); await wait(150); } else if (A?.memilih) {
      const open = A.list.filter((q) => !q.off && q.chip), wrong = open.filter((q) => !A.benar(q)), pick = ++n && wrong.length && (n * 0.618) % 1 < salah ? wrong[n % wrong.length] : open.find(A.benar); if (!pick) { log.push('STUCK ' + kb.innerText.slice(0, 160)); break; } A.go(pick); await wait(120);
      for (let i = 0; i < 80 && A.memilih && !until(); i++) await wait(100);
    } else await wait(60);
  }
  return log;
}
/** keep the game running at full speed in a hidden tab (browsers slow its timers to one per second) */
export function cepat() {
  addEventListener('visibilitychange', (e) => e.stopImmediatePropagation(), true); // no pause menu when another tab is looked at
  const w = new Worker(URL.createObjectURL(new Blob(['onmessage=()=>setTimeout(()=>postMessage(0),12)']))), raf = [], q = new Map(); let id = 1e9; const real = window.setTimeout.bind(window), clear = window.clearTimeout.bind(window);
  w.onmessage = () => { const t = performance.now(); try { for (const f of raf.splice(0)) f(t); for (const [k, o] of [...q]) if (o.t <= t && q.delete(k)) o.f(); } finally { w.postMessage(0); } };
  window.requestAnimationFrame = (f) => raf.push(f); window.setTimeout = (f, ms = 0, ...a) => (typeof f === 'function' ? (q.set(++id, { t: performance.now() + ms, f: () => f(...a) }), id) : real(f, ms)); window.clearTimeout = (k) => q.delete(k) || clear(k); w.postMessage(0);
}
/** start a lesson from the open world: await b.mula('d2_kelas_puasa', { bahagian: 2, item: 3 }) */
export async function mula(id, at) {
  const c = ctx(); window.errs = []; addEventListener('error', (e) => window.errs.push(e.message)); addEventListener('unhandledrejection', (e) => window.errs.push(String(e.reason?.stack || e.reason))); if (at) c.state.update('kelas', (k) => { k[id] = { ...k[id], v: 2, earned: [], ...at }; });
  window.done = null; c.kelas.runLesson(id).then((v) => { window.done = v; }, (e) => { window.done = 'ERR ' + e.stack; }); const { talk } = await import('./auto.js'); for (let i = 0; i < 40 && !document.querySelector('.kb'); i++) { await talk(300); await wait(100); }
}
