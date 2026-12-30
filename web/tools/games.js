// Dev-only: plays the mini-games by itself. const g = await import('/tools/games.js'); g.go('penalti', 0)
import { wait } from './auto.js';
const c = () => window.__ctx; export const log = [];
export async function go(id, lv) { log.length = 0; c().mainan.start(id); await wait(500); document.querySelectorAll('.mg-level')[lv].click(); await wait(400); }
export const state = () => ({ score: document.querySelector('.mg-score')?.innerText, big: document.querySelector('.mg-big')?.innerText, tip: document.querySelector('.mg-tip:not(.hidden)')?.innerText, end: document.querySelector('.mg-end')?.innerText, active: c().mainan.active });
/** look at the player (or an [x, y, z]) from an offset turned with the player, for checking poses; kam() gives the camera back */
export function kam(dx, dy, dz, h = 0.8, at) { const x = c(), v = new x.THREE.Vector3(); x.shot = dx == null ? null : (dt, cam) => { const p = at ? v.set(...at) : v.copy(x.player.position); const o = new x.THREE.Vector3(dx, dy, dz); if (!at) o.applyAxisAngle(new x.THREE.Vector3(0, 1, 0), x.player.root.rotation.y); cam.position.copy(p).add(o); cam.lookAt(p.x, p.y + h, p.z); }; }
/** hold keys for some seconds */
export async function tahan(codes, ms) { for (const k of codes) key(k, true); await wait(ms); for (const k of codes) key(k, false); }
const key = (code, on) => document.body.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, cancelable: true, bubbles: true })); export { key };
const point = (z, y, gx = 38) => { c().camera.updateMatrixWorld(); const v = new (c().THREE.Vector3)(gx, y, z).project(c().camera), l = document.querySelector('.mg-layer'); l?.onpointermove({ clientX: (v.x + 1) / 2 * innerWidth, clientY: (1 - v.y) / 2 * innerHeight }); };
/** shoot at z, or at each of a list of z in turn */
export async function penalti(z = 53.75, y = 1.2, hold = 0.8) { for (let i = 0; c().mainan.active && !document.querySelector('.mg-end'); i++) { point([z].flat()[i % [z].flat().length], y); await wait(150); const r = document.querySelector('.mg-tip'); void r; key('Space', true); await wait(hold * 1000); key('Space', false); await wait(1500); } return state(); }
/** follow the ring as a child with `lag` ms reaction would */
export async function gol(lag = 250) { while (c().mainan.active && !document.querySelector('.mg-end')) { const r = document.querySelector('.mg-ring'); if (r && +r.style.opacity) { const m = r.style.transform.match(/translate\(([\d.-]+)px, ([\d.-]+)px/); if (m) { await wait(lag); document.querySelector('.mg-layer')?.onpointermove({ clientX: +m[1], clientY: +m[2] }); } } await wait(50); } return state(); }
export async function ikan() { let on = false; const set = (v) => { if (v !== on) { on = v; key('Space', v); } }; while (c().mainan.active && !document.querySelector('.mg-end')) { const p = document.querySelector('.pc'); if (p) { const z = parseFloat(p.firstChild.style.bottom) + parseFloat(p.firstChild.style.height) / 2, f = parseFloat(p.lastChild.style.bottom); set(f > z); } else if (document.querySelector('.mg-big')?.innerText === 'Tarik!') { set(false); set(true); set(false); } else set(false); await wait(30); } return state(); }
export async function lumba() { const { LALUAN } = await import('/src/games/kampung.js'), i = c().input; const t = setInterval(() => { const n = +document.querySelector('.mg-score b')?.innerText.split('/')[0], q = LALUAN[n]; if (!q) return; const p = c().player.position; c().player.camera.yaw = Math.atan2(q[0] - p.x, q[1] - p.z) + Math.PI; key('KeyW', true); }, 60); while (c().mainan.active && !document.querySelector('.mg-end')) await wait(200); clearInterval(t); key('KeyW', false); void i; return state(); }
export async function congkak() { while (c().mainan.active && !document.querySelector('.mg-end')) { document.querySelector('.ck button.boleh')?.click(); await wait(120); } return state(); }
/** chase the ball, run at goal, shoot */
export async function bola() { const x = c(), W = x.world; const t = setInterval(() => { const p = x.player.position, b = W.ball.position, mine = Math.hypot(b.x - p.x, b.z - p.z) < 0.8, tx = mine ? 38 : b.x, tz = mine ? 52 : b.z; x.player.camera.yaw = Math.atan2(tx - p.x, tz - p.z) + Math.PI; key('KeyW', true); key('ShiftLeft', true); if (mine && p.x > 30) { key('Space', true); setTimeout(() => key('Space', false), 450); } }, 80); while (x.mainan.active && !document.querySelector('.mg-end')) await wait(200); clearInterval(t); for (const k of ['KeyW', 'ShiftLeft', 'Space']) key(k, false); return state(); }

// ---- the jobs, played with the real controls (walk, E, Space)
const jalan = async (x, z, near = 0.5, ms = 12000) => { const p = c().player, t0 = performance.now(); while (performance.now() - t0 < ms) { const dx = x - p.position.x, dz = z - p.position.z; if (Math.hypot(dx, dz) < near) break; p.camera.yaw = Math.atan2(dx, dz) + Math.PI; key('KeyW', true); await wait(50); } key('KeyW', false); await wait(150); };
const tekanE = async () => { const e = document.querySelector('.prompt:not(.hidden)'), l = e?.innerText.replace(/\n/g, ' '); e?.click(); await wait(120); return l; }, senggang = async (ms = 6000) => { const t0 = performance.now(); while ((c().interact.busy || c().player.frozen) && performance.now() - t0 < ms) await wait(60); };
export { jalan, tekanE, senggang };
/** mow the yard row by row with Space held, then walk to the arrows */
export async function sapu(ms = 24000) {
  const x = c(), t0 = performance.now(), [cx, cz] = x.anchors.POINTS.sapuStesen, hud = () => document.querySelector('.rp-hud .s')?.textContent ?? '', live = () => x.kerja.active && performance.now() - t0 < ms, m = new x.THREE.Matrix4();
  for (sapu.row ??= 0; live() && /Daun/.test(hud()); sapu.row++) { key('Space', true); const r = sapu.row % 6, d = sapu.row % 2 ? 1 : -1; for (const q of [d, -d]) if (live() && /Daun/.test(hud())) await jalan(cx + q * 8.5, cz - 6.5 + r * 2.6, 0.7, 5000); } key('Space', false);
  while (live() && hud()) { const q = x.scene.children.flatMap((g) => g.children ?? []).find((o) => o.isInstancedMesh && o.instanceMatrix.count === 3); if (!q?.count) { await wait(100); continue; } q.getMatrixAt(0, m); await jalan(m.elements[12], m.elements[14], 0.9, 3000); await senggang(); }
  return hud() || 'habis';
}
/** one library book per call: fetch it, read the colour, shelve it */
export async function buku(n = 1) {
  const x = c(), [lx, lz] = x.anchors.POINTS.pustakaKaunter, S = lz + 1.1, R = { hijau: [[lx - 7.2, S], [lx - 7.3, lz - 4.6]], biru: [[lx - 3.4, S], [lx - 3.4, lz - 4.6]], jingga: [[lx - 3.4, S], [lx - 3.4, lz - 4.8], [lx + 3.4, lz - 4.8]], ungu: [[lx + 7.3, S], [lx + 7.4, lz - 4.6]] }, out = [];
  for (let i = 0; i < n && x.kerja.active; i++) { await jalan(lx - 5.5, S, 0.5, 3000); out.push(await tekanE()); await senggang(); const w = document.querySelector('.rp-hud .s')?.textContent.match(/rak (\w+)$/)?.[1]; if (!w) { out.push('no book'); break; } for (const q of R[w]) await jalan(...q, 0.45, 5000); out.push(await tekanE()); await senggang(); for (const q of R[w].slice(0, -1).reverse()) await jalan(...q, 0.45, 5000); } return out;
}
/** serve one customer: try things until the card says done */
export async function layan(order) {
  const x = c(), [kx, kz] = x.anchors.POINTS.kedaiKaunter, C = [kx - 1.6, kz + 4.2], log = []; for (const lab of order) { for (const z of Array.from({ length: 19 }, (_, i) => kz + 2.2 - 2.25 + i * 0.25)) { await jalan(kx - 3.4, z, 0.16, 900); if (document.querySelector('.prompt:not(.hidden)')?.innerText.includes(lab)) break; } log.push(await tekanE()); await senggang(); await jalan(C[0] - 0.9, C[1], 0.7, 4000); log.push(await tekanE()); await wait(900); await senggang(); log.push(document.querySelector('.bj-kad .m')?.textContent); } return log;
}
/** Virtual time for play-tests on a busy machine: frames, timers and performance.now() only move while `main(fn)` or `maju(s)` runs, always at 60 steps
 *  a second, and only the last frame is drawn. Between calls the game stands still, so a screenshot shows that exact moment. */
export function maya() {
  if (window.__maya) return window.__maya; const real = setTimeout.bind(window), ch = new MessageChannel(), wake = []; ch.port1.onmessage = () => wake.shift()?.(); const yieldNow = () => new Promise((r) => { wake.push(r); ch.port2.postMessage(0); });
  let vt = performance.now(), id = 1e6, list = [], frames = []; const add = (f, ms, rep, args) => { list.push({ id: ++id, at: vt + Math.max(0, ms || 0), f, rep, args }); return id; }, del = (i) => { list = list.filter((t) => t.id !== i); };
  window.setTimeout = (f, ms, ...x) => add(f, ms, 0, x); window.setInterval = (f, ms, ...x) => add(f, ms, Math.max(1, ms), x); window.clearTimeout = window.clearInterval = del; performance.now = () => vt; window.requestAnimationFrame = (f) => { frames.push(f); return ++id; };
  const R = c().renderer, draw = R.render.bind(R); let on = false; R.render = (s, k) => { if (on || s !== c().scene) draw(s, k); };
  const step = async () => { vt += 1000 / 60; for (const t of list.filter((q) => q.at <= vt).sort((p, q) => p.at - q.at)) { if (!list.includes(t)) continue; if (t.rep) t.at = vt + t.rep; else del(t.id); try { t.f?.(...t.args); } catch (e) { console.error(e); } } const f = frames; frames = []; for (const q of f) q(vt); await yieldNow(); };
  const last = async () => { on = true; await step(); on = false; };
  return (window.__maya = { async maju(s) { for (let i = 0; i < s * 60; i++) await step(); await last(); }, async main(fn, max = 300) { let done = false, out; fn().then((v) => { out = v; done = true; }, (e) => { out = String(e.stack ?? e); done = true; }); const t0 = Date.now(); for (let i = 0; i < max * 60 && !done && Date.now() - t0 < 30000; i++) await step(); await last(); return done ? out : 'masih jalan'; }, get t() { return vt / 1000; }, get siap() { return frames.length > 0; }, real });
}
/** one call after a reload: await (await import('/tools/games.js')).mula(hour, x, z, yaw, pitch, dist); then M.main(async () => ...), M.maju(seconds) */
export async function mula(h = 10, x, z, yaw, pitch, dist) {
  window.a = await import('./auto.js'); window.g = await import('./games.js'); const M = window.M = maya(); for (let i = 0; i < 150 && !M.siap; i++) await new Promise((r) => M.real(r, 100)); if (!M.siap) return 'no frame yet: take a screenshot, then call again';
  return M.main(async () => { await wait(300); window.__clock.set(h, 1); await window.a.begin(h); window.__state.update('firstDone', (f) => { for (const k of ['karim', 'faiz', 'intro_sapu', 'intro_pustaka', 'intro_baju']) f[k] = true; }); if (x != null) await window.a.stand(x, z, yaw, pitch, dist); await wait(400); return window.a.see(); });
}
