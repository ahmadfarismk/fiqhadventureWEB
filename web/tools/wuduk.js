// Dev-only: takes wuduk the way a child would. const w = await import('/tools/wuduk.js')
//   await w.main({ upTo: 6, by: 'mouse' | 'touch' | 'keys', wrong: false })  plays the open scene; resolves with the seconds each step took
//   await w.sampai('rub' | 'pick')  waits until the scene is there (for screenshots)
//   w.cepat(renderer)  game time runs as fast as the machine can and only draws when asked: await w.gambar() draws one picture and stops there, w.jalan() goes on
const c = () => window.__ctx, frame = () => new Promise((r) => requestAnimationFrame(r)), wait = async (ms) => { const t = await frame(); while (await frame() - t < ms); }, now = () => c().wuduk.now;
const until = async (f, s = 25) => { const t = await frame(); while (!f()) if (await frame() - t > s * 1000) return false; return true; };
let hold = false, draw = false, fast = false;
export async function cepat(renderer) {
  if (fast) return; fast = true;   // in a hidden browser pane the game's own first frame may only come with the next screenshot
  let q = [], t = performance.now(); window.requestAnimationFrame = (cb) => q.push(cb); while (!q.length) await new Promise((s) => setTimeout(s, 20)); const r = renderer.render; renderer.render = function (...a) { if (draw) { r.apply(this, a); draw.call?.(null, this.domElement); return; } a[0].updateMatrixWorld(); a[1].updateMatrixWorld(); c().player.avatar.mesh.skeleton.update(); };
  const ch = new MessageChannel(), loop = () => { if (!hold) { t += 16.7; const l = q; q = []; for (const f of l) f(t); } if (hold) setTimeout(loop, 30); else ch.port2.postMessage(0); }; ch.port1.onmessage = loop; loop();
}
export async function gambar() { draw = true; await frame(); await frame(); draw = false; hold = true; }
/** a contact sheet over the page: await w.petak(i) puts the picture of this moment in cell i of n x n; w.petak(-1) takes the sheet away */
let sheet; export async function petak(i, n = 2) {
  if (i < 0) { sheet?.remove(); sheet = null; return; } if (!sheet) { sheet = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight }); sheet.style.cssText = 'position:fixed;inset:0;z-index:99999;width:100%;height:100%;pointer-events:none'; document.body.append(sheet); }
  const g = sheet.getContext('2d'), W = innerWidth / n, H = innerHeight / n; draw = (cv) => { g.drawImage(cv, (i % n) * W, (i / n | 0) * H, W - 2, H - 2); }; await frame(); await frame(); draw = false;
}
/** starts the game and a fresh wuduk at an hour; pertama = as if never done before */
export async function mula({ jam = 10, pertama = false, paip = 2 } = {}) {
  const x = c(); await cepat(x.renderer); if (!x.started) await wait(2500); x.startGame(); await wait(1500); x.clock.set(jam, x.clock.day); for (let i = 0; i < 40 && document.querySelector('.dialog, .bab-card:not(.out)'); i++) { document.querySelector('.dialog, .bab-card:not(.out)').click(); await wait(200); }
  if (x.wuduk.has()) x.state.set('wuduk', false); x.state.update('firstDone', (f) => { if (pertama) delete f.wuduk; else f.wuduk = true; }); x.player.teleport(26, -48, Math.PI); x.wuduk.start(paip); for (let i = 0; i < 60 && !now(); i++) { document.querySelector('.dialog')?.click(); await wait(150); } return !!now();
}
export const jalan = () => { hold = false; };
const ptr = (type, x, y, by) => document.querySelector('.wz-pad').dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: by === 'touch' ? 'touch' : 'mouse', clientX: x, clientY: y, bubbles: true, cancelable: true, buttons: 1 }));
const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
export const sampai = (what) => until(() => (what === 'rub' ? now()?.rubbing : now()?.choosing));
/** rub until this repetition is done, always towards the next dry spot, at a child's speed */
export async function rub(by = 'mouse', part = 1) {
  let p = now()?.dry(); if (!p) return; let [x, y] = p; const t0 = await frame(); if (by === 'keys') key('keydown', 'Space'); else ptr('pointerdown', x, y, by);
  for (let i = 0; i < 900 && now()?.rubbing && now().wet < part; i++) {
    const q = now().dry(); if (by === 'keys') [x, y] = now().at; if (q) { const dx = q[0] - x, dy = q[1] - y, l = Math.hypot(dx, dy) || 1, s = Math.min(l, innerHeight * 0.022); x += dx / l * s; y += dy / l * s; if (by === 'keys') { for (const [k, on] of [['ArrowLeft', dx < -8], ['ArrowRight', dx > 8], ['ArrowUp', dy < -8], ['ArrowDown', dy > 8]]) key(on ? 'keydown' : 'keyup', k); } else ptr('pointermove', x, y, by); }
    await frame();
  }
  if (by === 'keys') for (const k of ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) key('keyup', k); else if (document.querySelector('.wz-pad')) ptr('pointerup', x, y, by); return (await frame() - t0) / 1000;
}
export async function pick(i, by = 'mouse') {
  const { STEPS } = await import('/src/data/ibadah/wuduk.js'); if (!await sampai('pick')) return false; await wait(120); const b = document.querySelector(`.wz-mark:not(.out)[data-key=${STEPS[i].key}]`); if (!b) return false;
  if (by === 'keys') { for (let q = 0; q < 8 && !b.classList.contains('on'); q++) { key('keydown', 'ArrowDown'); key('keyup', 'ArrowDown'); await wait(30); } key('keydown', 'Enter'); key('keyup', 'Enter'); return true; }
  const r = b.firstChild.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; ptr('pointermove', x, y, by); ptr('pointerdown', x, y, by); await wait(60); if (document.querySelector('.wz-pad')) ptr('pointerup', x, y, by); return true;
}
export async function main({ upTo = 6, by = 'mouse', wrong = false } = {}) {
  const { STEPS } = await import('/src/data/ibadah/wuduk.js'), log = [], t0 = await frame(), sec = async () => ((await frame() - t0) / 1000).toFixed(1);
  for (let i = 0; i < upTo; i++) {
    if (wrong && i < 4) { await pick(i + 1, by); await wait(300); } if (!await pick(i, by)) { log.push('STUCK pick ' + i); return log; } const s = STEPS[i];
    if (s.showNiat) { await until(() => document.querySelector('.wz-tahan')); await wait(300); if (by === 'keys') key('keydown', 'Space'); else document.querySelector('.wz-tahan').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); await until(() => !document.querySelector('.wz-niat.in'), 8); if (by === 'keys') key('keyup', 'Space'); else dispatchEvent(new PointerEvent('pointerup')); }
    else if (!s.isSuccess) for (const a of s.actions) for (let r = 0; r < a.reps; r++) { if (!await sampai('rub')) { log.push(`STUCK ${s.key} ${r}`); return log; } await rub(by); await until(() => !now()?.rubbing); }
    log.push(`${s.key} ${await sec()}`);
  }
  if (upTo === 6) { log.push('sah ' + await until(() => c().wuduk.has() && !now(), 15), await sec()); } return log;
}
