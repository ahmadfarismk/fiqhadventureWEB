// Shared frame for every mini-game: level choice, on-screen strip, per-frame ticks, a clean way out, and the result card.
// A game = { id, nama, ikon, at, radius?, cara, main(ctx, lv, g) -> { skor, teks, bintang 0..3 } | null when the child stopped }.
// Rewards are stars and personal bests only: no Syiling (money comes from work) and nothing is left to luck (red lines 2 and 3).
import './mainan.css';
export const TAHAP = ['Mudah', 'Sederhana', 'Sukar'];
export const bintang = (n) => '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n);
const live = new Set();
export const tickGames = (dt) => { for (const f of [...live]) f(dt); };
export const rekod = (ctx, id) => ctx.state.get('mainan')?.[id] ?? {};

export async function pilihTahap(ctx, G) {
  const { ui } = ctx, r = rekod(ctx, G.id), body = ui.el('div', 'mg-pick', `<p class="lead">${ui.esc(ctx.input.isTouch ? G.cara[1] ?? G.cara[0] : G.cara[0])}</p>`), row = ui.el('div', 'mg-levels'); body.appendChild(row);
  TAHAP.forEach((t, i) => { const b = ui.el('button', `mg-level lv${i}`, `<b>${t}</b><span class="mg-stars" aria-label="${r[i]?.b ?? 0} daripada 3 bintang">${bintang(r[i]?.b ?? 0)}</span><small>${ui.esc(r[i]?.t ?? 'Belum cuba')}</small>`); b.onclick = () => { ctx.audio.sfx('pilih'); body.closest('.panel').close(i); }; row.appendChild(b); });
  return ui.panel({ title: G.nama, body, buttons: [{ label: 'Tidak jadi', value: null, kind: 'ghost' }, ...(ctx.bersama?.boleh(G.id) ? [{ label: 'Main dengan kawan', value: 'kawan', kind: 'sah' }] : [])] });
}

/** one round: borrow the screen, play, give everything back. -> the game's result, or null when the child stopped. `mp` = the session with friends */
export async function jalankan(ctx, G, lv, mp) {
  const { ui, clock, audio, player, world } = ctx;
  ctx.kenderaan?.dismount(); const from = [player.position.x, player.position.z, player.root.rotation.y], root = document.getElementById('ui');
  clock.pause('mainan'); audio.hold('mainan', 'kerja'); root.classList.add('mg-on'); world.labels(false);
  const box = ui.el('div', 'mg', '<div class="mg-top"><div class="mg-score"></div></div><div class="mg-tip" aria-live="polite"></div>'), top = box.firstChild, score = top.firstChild, tip = box.lastChild, ticks = new Set(), clean = [];
  const g = {
    over: false, box, keys: new Set(), score(h) { score.innerHTML = h; }, tip(t) { tip.textContent = t; tip.classList.toggle('hidden', !t); },
    big(t, cls = '') { const e = ui.el('div', 'mg-big ' + cls, ui.esc(t)); box.appendChild(e); setTimeout(() => e.remove(), 1300); },
    /** fn(dt) every frame while the game is not paused; remove with the returned function */
    tick(fn) { ticks.add(fn); return () => ticks.delete(fn); }, wait(s) { return g.until((t) => t >= s); },
    until(fn) { return new Promise((res) => { let t = 0; const off = g.tick((dt) => { t += dt; if (g.over || fn(t, dt)) { off(); res(); } }); }); },
    mp, onEnd(fn) { clean.push(fn); }, button(label, cls = '') { const b = ui.el('button', 'mg-btn ' + cls, label); box.appendChild(b); return b; },
  };
  top.appendChild(ui.button('Berhenti', () => { g.over = true; }, { kind: 'ghost' })); root.appendChild(box);
  const run = (dt) => { if (!ui.modalOpen) for (const f of [...ticks]) f(dt); }; live.add(run);
  const kd = (e) => { if (ui.modalOpen) return; if (e.code === 'Space') e.preventDefault(); if (e.code === 'KeyP' || e.code === 'KeyM') e.stopImmediatePropagation(); // no phone or map in the middle of a game
    if (!e.repeat) { g.keys.add(e.code); g.onKey?.(e.code, true); } }, ku = (e) => { if (g.keys.delete(e.code)) g.onKey?.(e.code, false); }, blur = () => { for (const k of [...g.keys]) ku({ code: k }); };
  addEventListener('keydown', kd, true); addEventListener('keyup', ku, true); addEventListener('blur', blur);
  let r = null; try { r = await G.main(ctx, lv, g); } catch (e) { console.error('[mainan]', G.id, e); } finally {
    live.delete(run); removeEventListener('keydown', kd, true); removeEventListener('keyup', ku, true); removeEventListener('blur', blur); g.over = true; for (const f of clean) f();
    box.remove(); root.classList.remove('mg-on'); world.labels(true); player.cameraRelease(); player.releaseAnim(); audio.release('mainan'); clock.resume('mainan');
    if (!G.stay) player.teleport(from[0], from[1], from[2]);
  }
  return r;
}
/** keep the best stars and result of a level */
export function simpan(ctx, G, lv, r) {
  const { state } = ctx, old = rekod(ctx, G.id)[lv], best = !old || r.skor > old.s || r.bintang > old.b;
  if (best) { const all = { ...(state.get('mainan') || {}) }; all[G.id] = { ...all[G.id], [lv]: { b: Math.max(r.bintang, old?.b ?? 0), s: Math.max(r.skor, old?.s ?? -1e9), t: r.teks } }; state.set('mainan', all); }
  return { old, best };
}
export async function mainkan(ctx, G) {
  const { ui, audio, player, world, bus } = ctx; let lv = await pilihTahap(ctx, G);
  while (lv != null) {
    if (lv === 'kawan') { if (await ctx.bersama.ajak(G) !== 'sendiri') return; lv = await pilihTahap(ctx, G); continue; }
    const r = await jalankan(ctx, G, lv);
    if (!r) return; const { old, best } = simpan(ctx, G, lv, r);
    audio.sfx(r.bintang ? 'betul' : 'kad'); if (r.bintang > 1) world.fx.confetti(player.position); bus.emit('mainan:tamat', { id: G.id, lv, ...r });
    const body = `<div class="mg-end"><div class="mg-stars big">${bintang(r.bintang)}</div><h2>${ui.esc(r.teks)}</h2><p>${TAHAP[lv]}${best && old ? ' · Rekod baharu!' : old ? ` · Terbaik: ${ui.esc(old.t)}` : ''}</p></div>`;
    const next = r.bintang >= 2 && lv < 2, a = await ui.panel({ title: r.bintang ? 'Syabas!' : 'Cuba lagi, boleh!', body, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }, { label: 'Main lagi', value: 'lagi', kind: next ? 'ghost' : 'gold' }, ...(next ? [{ label: `Tahap ${TAHAP[lv + 1]}`, value: 'naik', kind: 'gold' }] : [{ label: 'Tukar tahap', value: 'tukar', kind: 'ghost' }])] });
    lv = a === 'lagi' ? lv : a === 'naik' ? lv + 1 : a === 'tukar' ? await pilihTahap(ctx, G) : null;
  }
}
/** move an NPC every frame towards a changing spot */
export const pergi = (n, x, z, speed) => { if (n.walk) Object.assign(n.walk, { x, z, speed, stuck: 0 }); else n.walk = { x, z, speed, stuck: 0, resolve() {} }; };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
