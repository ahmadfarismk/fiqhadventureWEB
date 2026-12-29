// Dev-only play-test helpers: const a = await import('/tools/auto.js')
const c = () => window.__ctx; export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** click through dialogues (and chapter cards) until nothing is open for a moment */
export async function talk(max = 20000) { const seen = [], t0 = performance.now(); let idle = 0; while (performance.now() - t0 < max && idle < 6) { const d = document.querySelector('.dialog'), b = document.querySelector('.bab-card:not(.out)'); if (b) { seen.push('CARD ' + b.innerText.replace(/\n+/g, ' | ')); b.click(); idle = 0; } else if (d) { const x = d.querySelector('.dlg-who')?.textContent; d.click(); await wait(40); const s = x + ': ' + d.querySelector('.dlg-text')?.textContent; if (seen.at(-1) !== s && s.length > 6) seen.push(s); d.click(); idle = 0; } else idle++; await wait(120); } return seen; }
/** stand at a place and press E */
export async function use(at) { const p = c().player; p.teleport(at[0], at[1], 0); await wait(250); const el = document.querySelector('.prompt:not(.hidden)'), label = el?.innerText.replace(/\n/g, ' '); el?.click(); await wait(300); return label ?? null; }
export const btn = (t) => { const b = [...document.querySelectorAll('.modal-back:not(.gone) button, .km-kaki button, .menu-item, .letterbox button')].find((x) => x.innerText.trim().includes(t)); b?.click(); return !!b; };
export const see = () => ({ panel: [...document.querySelectorAll('.modal-back:not(.gone) .panel')].map((p) => p.innerText.slice(0, 300)), dialog: document.querySelector('.dialog')?.innerText, objective: document.querySelector('.objective:not(.hidden)')?.innerText, prompt: document.querySelector('.prompt:not(.hidden)')?.innerText, toasts: [...document.querySelectorAll('.toast')].map((t) => t.innerText), at: [c().player.position.x, c().player.position.z].map((v) => +v.toFixed(1)), hour: +c().clock.hour.toFixed(2), frozen: c().player.frozen, modal: c().ui.modalOpen, music: c().audio.track });
/** wuduk: choose the right card and finish each gesture with Space. upTo = steps to do, then stop */
export async function wuduk(upTo = 6) {
  const { STEPS } = await import('/src/data/ibadah/wuduk.js');
  for (let i = 0; i < upTo; i++) {
    for (let k = 0; k < 40 && !document.querySelector('.wz-card'); k++) await wait(100);
    [...document.querySelectorAll('.wz-card')].find((b) => b.querySelector('b').textContent === STEPS[i].label && b.querySelector('small').textContent === STEPS[i].subtitle)?.click();
    for (const a of STEPS[i].actions) { await wait(700); for (let r = 0; r < a.reps; r++) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); await wait(350); } await wait(500); }
    await wait(400);
  }
}
/** start the game after a reload, optionally at an hour / on a new day */
export async function begin(h, day) { c().startGame(); await wait(1800); if (h != null) { c().clock.set(h, day ?? c().clock.day); await wait(400); } }
/** play the open lesson to its end; right answers come from the button that works */
export async function lesson(max = 400) {
  const log = [];
  for (let i = 0; i < max && document.querySelector('.kb'); i++) {
    const kb = document.querySelector('.kb'), tag = kb.querySelector('.kb-tag').textContent; if (log.at(-1) !== tag) log.push(tag);
    const pad = kb.querySelector('.gp'), card = kb.querySelector('.drag'), next = kb.querySelector('.kb-next');
    if (pad) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); await wait(700); }
    else if (next) { next.click(); await wait(60); }
    else { for (const b of kb.querySelectorAll('.ib-opt:not(.sah)')) { if (!b.isConnected) break; b.click(); await wait(20); } await wait(card ? 620 : 1000); }
  }
  return log;
}
/** put the player somewhere looking along `yaw` and let the camera settle */
export async function stand(x, z, yaw = 0, pitch = 0.35, dist = 6.5) { const p = c().player; p.teleport(x, z, yaw); p.camera.pitch = pitch; p.camera.dist = dist; p.snap(); await wait(1200); return c().camera.position.toArray().map((v) => +v.toFixed(2)); }
