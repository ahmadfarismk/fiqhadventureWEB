// Dev-only: plays whole features by itself and reports what happened. const p = await import('/tools/play.js'); await p.pustaka()
import { wait, talk, use, btn, see } from './auto.js';
const c = () => window.__ctx, until = async (f, s = 15) => { for (let i = 0; i < s * 10 && !f(); i++) await wait(100); return !!f(); };
const wang = () => c().state.get('wang'), panel = () => see().panel[0] ?? '';
async function pressPrompt() { document.querySelector('.prompt:not(.hidden)')?.click(); await wait(300); }
export async function sapu() {
  const w = wang(), P = c().anchors.POINTS, [cx, cz] = P.sapuStesen; await use(P.sapuStesen); await talk(8000); if (c().kerja.active?.job !== 'sapu') return 'not started ' + JSON.stringify(see());
  document.querySelector('.rp-sweep-btn')?.click(); const p = c().player, t0 = performance.now();
  outer: for (let pass = 0; pass < 6; pass++) for (let x = -16; x <= 16; x += 1.4) { p.teleport(cx + x, cz - 13, 0); for (let z = -13; z <= 13; z += 1.1) { p.root.position.set(cx + x, 0, cz + z); p.root.rotation.y = 0; await wait(150); if (!c().kerja.active) break outer; } }
  await until(() => panel()); const r = panel(); btn('Bagus'); await wait(500); await talk(5000); return { r, pay: wang() - w, s: (performance.now() - t0) / 1000 | 0 };
}
export async function pustaka() {
  const w = wang(), [x, z] = c().anchors.POINTS.pustakaKaunter, T = [x - 5.5, z + 1], R = { fiqh: [x - 7.5, z - 6], tauhid: [x - 3.5, z - 6], sirah: [x + 3.5, z - 6], akhlak: [x + 7.5, z - 6] }; await use(T); await talk(8000); if (c().kerja.active?.job !== 'pustaka') return 'not started ' + JSON.stringify(see());
  const wrong = []; for (let i = 0; i < 20 && c().kerja.active; i++) { await use(T); await wait(200); for (const k in R) { await use(R[k]); await wait(250); if (see().toasts?.some((t) => /Bukan rak/.test(t))) wrong.push(k); if (!c().player.avatar.arms) break; } await wait(900); }
  await until(() => panel()); const r = panel(); btn('Bagus'); await wait(500); await talk(5000); return { r, pay: wang() - w, wrong: wrong.length };
}
export async function baju() {
  const w = wang(), [x, z] = c().anchors.POINTS.kedaiKaunter; await use([x - 4, z + 2]); const log = [];
  for (let k = 0; k < 14; k++) { await talk(6000); const p = document.querySelector('.bj-panel'); if (!p) { if (/Kerja Selesai/.test(panel())) break; await wait(600); continue; }
    const go = [...p.querySelectorAll('button')].find((b) => /Sudah Kemas/.test(b.innerText)); for (let t = 0; t < 40 && go.disabled; t++) { const rows = [...p.querySelectorAll('.bj-row')]; for (const r of rows) { const l = [...r.querySelectorAll('.bj-tile')]; l[(t * 7 + rows.indexOf(r) * (t >> 1)) % l.length].click(); if (!go.disabled) break; } await wait(20); }
    log.push([p.innerText.slice(0, 40), !go.disabled]); go.click(); await until(() => !p.isConnected || p.closest('.gone'), 5); await wait(1700); }
  const r = panel(); btn('Bagus'); await wait(500); await talk(5000); return { log, r, pay: wang() - w };
}
export { until, pressPrompt, panel };
/** the whole story, objective by objective, the way a child would do it */
export async function story(log = [], max = 40) {
  const { lesson, wuduk } = await import('./auto.js'), x = c(), t0 = performance.now(), now = () => (performance.now() - t0) / 1000 | 0;
  for (let k = 0; k < max; k++) {
    if (!await until(() => { if (document.querySelector('.dialog')) talk(3000); return x.cerita.cur || !x.cerita.running; }, 60)) { log.push('STUCK no objective ' + JSON.stringify(see())); return log; }
    if (!x.cerita.running) { log.push(`END ${now()}s`); return log; }
    const o = x.cerita.cur, s = x.state.get('cerita'), P = x.anchors, at = Array.isArray(o.at) ? o.at : o.at.startsWith('door:') ? P.PLACES[o.at.slice(5)].door : P.POINTS[o.at]; log.push(`${s.bab}.${o.id} ${now()}s`);
    if (o.type === 'event' && o.id === 'wuduk') { log.push('  ' + await use(at)); await wuduk(); }
    else if (o.type === 'event' && o.id === 'sapu') log.push('  ' + JSON.stringify(await sapu()).slice(0, 160));
    else if (o.type === 'event') { x.player.teleport(at[0], at[1], 0); x.kelas.runLesson(o.match.lessonId[0]); for (let q = 0; q < 60 && !document.querySelector('.kb'); q++) { await talk(1500); await wait(300); } await lesson(); }
    else if (o.type === 'zone') { x.player.teleport(at[0], at[1], 0); }
    else if (o.type === 'tidur') { x.clock.set(21.6); await wait(300); log.push('  ' + await use(at)); await talk(8000); }
    else if (o.type === 'kuiz') { log.push('  ' + await use(at)); for (let q = 0; q < 3; q++) { await until(() => document.querySelector('.modal-back:not(.gone) .panel button'), 8); [...document.querySelectorAll('.modal-back:not(.gone) .ib-opt, .modal-back:not(.gone) .choice-btn, .modal-back:not(.gone) .panel-body button')][0]?.click(); await wait(1500); } }
    else log.push('  ' + await use(at));
    await talk(15000); if (!await until(() => { if (document.querySelector('.dialog')) talk(2000); for (const b of ['Teruskan', 'Bagus', 'Tidak, terima kasih']) if (panel()) btn(b); return x.cerita.cur !== o; }, 45)) { log.push('STUCK ' + JSON.stringify(see())); return log; }
  }
  return log;
}
/** short features one after another */
export async function misc() {
  const { BANK } = await import('../src/data/ibadah/kuiz.js');
  const x = c(), out = {}, P = x.anchors.POINTS, st = x.state;
  for (const k of ['wuduk', 'aurat']) { const m = st.get('mata'); x.latihan.run(k); await wait(500); for (let i = 0; i < 200 && document.querySelector('.lt-pool .drag'); i++) { for (const d of [...document.querySelectorAll('.lt-pool .drag')]) for (const t of document.querySelectorAll('.drop:not([disabled])')) { if (!d.isConnected) break; d.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' })); t.click(); await wait(10); } } await wait(1200); out['latihan_' + k] = [panel().replace(/\n+/g, ' | ').slice(0, 90), st.get('mata') - m]; document.querySelector('.panel-x')?.click(); await wait(600); }
  { x.kuiz.play(); await wait(600); document.querySelector('.ib-card')?.click(); await wait(600); let n = 0; for (; n < 500 && !/cubaan pertama/.test(panel()); n++) { const t = [...document.querySelectorAll('.ib-tile:not(.used)')]; if (t.length) { const say = document.querySelector('.ib-say').innerText, w = Object.values(BANK).flatMap((b) => b.eja ?? []).find((q) => q[0] === say)?.[1].toUpperCase().replace(/[^A-Z]/g, ''); out.kuiz_eja = w; if (!w) break; for (const ch of w) [...document.querySelectorAll('.ib-tile:not(.used)')].find((b) => b.innerText === ch)?.click(); await wait(900); continue; } const col = document.querySelectorAll('.ib-cols .ib-opts'); if (col.length) { for (const a of col[0].children) for (const b of col[1].children) { if (a.classList.contains('sah')) break; a.click(); b.click(); } } else for (const b of document.querySelectorAll('.ib-opts .ib-opt:not(.sah)')) b.click(); await wait(300); } out.kuiz = panel().replace(/\n+/g, ' | ').slice(0, 160); for (let i = 0; i < 4; i++) { document.querySelector('.panel-x')?.click(); await wait(500); } }
  return out;
}
/** 21:40 out in the village: the warning, then the trip home at 22:00 and what the next hours look like */
export async function night() { const x = c(), said = []; const o = new MutationObserver(() => { const d = document.querySelector('.dialog .dlg-text')?.innerText, t = [...document.querySelectorAll('.toast')].map((q) => q.innerText); for (const s of [d, ...t]) if (s && !said.includes(s)) said.push(s); }); o.observe(document.body, { childList: true, subtree: true, characterData: true }); x.player.teleport(0, 0, 0); x.clock.set(21.7); for (let i = 0; i < 60; i++) { await wait(400); if (document.querySelector('.dialog')) await talk(3000); if (x.clock.hour > 22.3 || x.clock.hour < 7) break; } o.disconnect(); const p = x.player.position; return { said, at: [p.x, p.z].map(Math.round), hour: x.clock.hour, frozen: x.player.frozen }; }
/** Dhuha: wuduk by state, then the whole flow with the first free place */
export async function dhuha() { const x = c(), m = x.state.get('mata'); x.wuduk.set?.(true); x.clock.set(10); await wait(400); const lab = await use(x.anchors.POINTS.masjidSaf), seen = []; for (let i = 0; i < 90 && x.state.get('sunat')?.dhuha !== x.clock.day; i++) { await wait(500); const t = panel().split('\n')[0]; if (t && seen.at(-1) !== t) seen.push(t); [...document.querySelectorAll('.sl-saf button')].find((b) => /mana-mana/.test(b.innerText))?.click(); btn('Saya sudah berniat'); } return { lab, seen, plus: x.state.get('mata') - m, frozen: x.player.frozen }; }
