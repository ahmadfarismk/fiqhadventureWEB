// Dev-only: plays the library quiz, the prayer flow, Kad Ilmu and Kamus by itself.
// const i = await import('/tools/ibadah.js'); await i.siap('lelaki', 10); await i.kuiz('aurat', { salah: 1 })
import { wait, talk, use, btn, see } from './auto.js';
import { BANK, BAB } from '../src/data/ibadah/kuiz.js';
import { ISTILAH } from '../src/data/ibadah/kamus.js';
import { LESSONS } from '../src/data/ibadah/kelas.js';
const c = () => window.__ctx, $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
export const until = async (f, s = 12) => { for (let i = 0; i < s * 20 && !f(); i++) await wait(50); return !!f(); };
export const press = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true })); dispatchEvent(new KeyboardEvent('keyup', { code })); };
const text = (n) => n?.innerText.trim() ?? '', panel = () => $$('.modal-back:not(.gone) .panel').at(-1);
/** a finished-story save, so nothing else opens; reloads once */
export function simpan(jantina = 'lelaki', lagi = {}) {
  localStorage.setItem('dunia-upkk-save-v1', JSON.stringify({ v: 1, watak: { jantina, asked: true, changed: 1 }, cerita: { bab: 1, step: 0, done: {}, selesai: {}, prolog: true, mati: true }, firstDone: { gerak: true }, settings: { suara: false, muzik: false }, ...lagi })); localStorage.removeItem('dunia-upkk-clock');
  c().state.flush = () => {}; location.reload();
}
export async function siap(h = 10) { c().startGame(); await wait(1500); await talk(6000); btn('Langkau'); await talk(3000); c().clock.set(h); await wait(300); return see(); }

const ALL = Object.values(BANK), find = (kind, t) => ALL.flatMap((b) => b[kind] ?? []).find((q) => t.startsWith(q[0]));
const labs = () => $$('.kz-lab:not(.kz-meja)'), said = (l) => (l.querySelector('span:last-child')?.firstChild?.textContent ?? '').trim();
/** one quiz round. salah = wrong tries before each right one; berhenti = leave after that many questions */
export async function kuiz(bab = 'aurat', { salah = 0, berhenti = 99, langkah = 60 } = {}) {
  const log = [], t0 = performance.now(), m0 = c().state.get('mata'); if (!$('.kz')) { if (!panel()) c().kuiz.play(); await until(panel); $$('.ib-card').find((b) => text(b).startsWith(BAB.find((x) => x.id === bab).nama)).click(); }
  await until(() => $('.kz-soal')?.textContent, 6); let last = '';
  for (let q = 0; q < langkah && $('.kz') && !panel(); q++) {
    await until(() => panel() || ($('.kz-soal') && text($('.kz-soal')) !== last && !text($('.kz-atas')).includes('Betul') && ($('.kz-eja') || labs().length)), 8); if (panel()) break; if (q >= berhenti) { $('.kz .panel-x').click(); break; }
    const soal = last = text($('.kz-soal')), tag = text($('.kz-atas')); await wait(450);
    if ($('.kz-eja')) {
      const kotak = $('.kz-eja'), word = find('eja', soal)[1].toUpperCase().replace(/[^A-Z]/g, ''); log.push(['eja', word]);
      const isi = async (w) => { for (const b of $$('.kz-lubang .kz-huruf:not(.kunci)')) b.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' })); for (const [k, h] of [...w].entries()) { if ($$('.kz-petak')[k].firstChild) continue; const b = $$('.kz-dulang .kz-huruf').find((x) => x.textContent === h) ?? $('.kz-dulang .kz-huruf'); b.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' })); await wait(20); } };
      for (let s = 0; s < salah + 1; s++) { await isi(s < salah ? [...word].reverse().join('') : word); if ($$('.kz-lubang .kz-huruf').map((b) => b.textContent).join('') === word && s < salah) break; btn2('.kz-eja .btn'); await wait(1500); }
      if (kotak.isConnected && !kotak.classList.contains('sah')) { await isi(word); btn2('.kz-eja .btn'); } await until(() => !kotak.isConnected, 5);
    } else if ($('.kz-buku')) {
      const row = ALL.flatMap((b) => b.padan).find((p) => soal.startsWith(p[0])), pairs = row.slice(2); log.push(['padan', row[0]]); let s = salah;
      for (let g = 0; g < 24 && $('.kz-buku'); g++) { const t = text($('.kz-buku div')).split('\n').at(-1), left = pairs.find((p) => p[1] === t)[0], good = labs().find((l) => said(l) === left), bad = labs().find((l) => said(l) !== left && !l.disabled), pick = s > 0 && bad ? (s--, bad) : good; pick.click(); await until(() => !$('.kz-buku') || pick.classList.contains('sah') || $('.fk'), 5); await until(() => !$('.fk'), 3); await wait(250); }
    } else {
      const it = find('mcq', soal), kind = $('.kz-hint').textContent.includes('halaman') ? 'helai' : 'rak'; log.push([kind, it[1]]);
      for (let s = 0; s <= salah; s++) { const ls = labs().filter((l) => !l.disabled), l = s < salah ? ls.find((x) => said(x) !== it[1]) : ls.find((x) => said(x) === it[1]); if (!l) break; l.click(); if (kind === 'rak') { await until(() => l.classList.contains('pegang'), 5); await until(() => !$('.kz-meja').classList.contains('hidden'), 3); $('.kz-meja').click(); } await until(() => l.disabled || /^Betul/.test(text($('.kz-atas')).replace('Kak Sofia', '').trim()), 6); await until(() => !$('.fk'), 3); }
    }
    log.at(-1).push(tag.split('\n').at(-1));
  }
  await until(() => panel(), 8); return { log, akhir: text(panel()), mata: c().state.get('mata') - m0, s: (performance.now() - t0) / 1000 | 0, kuiz: c().state.get('kuiz')[bab] };
}
const btn2 = (s) => $(s)?.click();
export { wait, talk, use, btn, see, panel, text, $, $$, ISTILAH, LESSONS };

const tekan = (t) => $$('.sl-hint button').find((b) => text(b) === t)?.click();
const F = LESSONS.find((l) => l.id === 'd2_kelas_solat_fardhu'), A = LESSONS.find((l) => l.batasLelaki);
/** pray at the saf from the prompt to the end. berhenti: leave at 'sedia' | 'saf' | 'kiblat'. foto(name) is awaited at every new screen */
export async function solat(where = 'masjid', { salah = 0, berhenti = '', foto = async () => {}, dhuha = false } = {}) {
  const x = c(), log = [], m0 = x.state.get('mata'), P = x.anchors.POINTS[where === 'masjid' ? 'masjidSaf' : 'surauSaf'], g = x.state.get('watak').jantina, seen = {}; const once = async (k) => { if (seen[k]) return; seen[k] = 1; log.push(k); await foto(k); };
  x.player.teleport(P[0], P[1], Math.PI); await wait(500); let end = false; const run = (dhuha ? use(P).then(() => until(() => x.state.get('sunat')?.dhuha === x.clock.day && !x.player.frozen, 60)) : x.solat.pray(where)); Promise.resolve(run).then(() => { end = true; }, (e) => { end = String(e.stack); });
  const pick = async (sel, good) => { const l = $$(sel).filter((b) => !b.disabled), w = l.find((b) => !good(text(b))); if (salah && w && !w.closest('[data-s]')) { w.parentElement.dataset.s = 1; w.click(); await wait(300); await foto('salah'); await until(() => !$('.fk'), 3); } l.find((b) => good(text(b)))?.click(); };
  for (let k = 0; k < 900 && !end; k++) {
    await wait(120); const t = $('.sl-tajuk'), p = panel();
    if ($('.sl-solat')) { await wait(1500); await once('tirai'); continue; }
    if ($('.dialog')) { await once('dialog'); await talk(4000); continue; }
    if (p) {
      const h = text(p); if ($('.sl-jalan')) { await once('rukun'); const n = +text($('.sl-jalan .kosong b')); if ($('.sl-jalan .isi')) continue; log.push('r' + n); await pick('.sl-rukun .ib-opt', (q) => q === F.rukun[n - 1]); await until(() => !$('.sl-jalan') || +text($('.sl-jalan .kosong b, .sl-jalan .isi b')) !== n || $('.sl-jalan .kosong:not(.isi)') === null, 2); await wait(800); continue; }
      if (/^Berapa rakaat/.test(h)) { await once('rakaat'); const m = +(h.match(/Subuh|Zohor|Asar|Maghrib|Isyak|Jumaat/) && ({ Subuh: 2, Zohor: 4, Asar: 4, Maghrib: 3, Isyak: 4, Jumaat: 2 })[h.match(/Subuh|Zohor|Asar|Maghrib|Isyak|Jumaat/)[0]]); $$('.panel .ib-opt').find((b) => text(b).startsWith(m)).click(); await wait(900); continue; }
      await once(text(p.querySelector('h2, .panel-title') ?? p).split('\n')[0]); const b = [...p.querySelectorAll('.btn')].filter((q) => !q.disabled && q.offsetParent).at(-1); b?.click(); await wait(400); continue;
    }
    if (t) {
      if (berhenti === 'sedia') { press('Escape'); await wait(500); continue; } const lead = text($('.sl-kerja .lead')); if (lead) await once(lead.slice(0, 14));
      if (/Solat apa/.test(lead) && !$('.sl-pilih .ya')) { const w = x.clock.openWindow().waktu.label; await pick('.sl-pilih .btn', (q) => q === w); } else if (/Batas/.test(lead) && !$('.sl-pilih .ya')) { const v = [g === 'perempuan' ? A.batasPerempuan : A.batasLelaki].flat().join(' '); await pick('.sl-pilih .btn', (q) => q === v); } else if (/Semak badan/.test(lead)) $$('.sl-pilih .btn').find((b) => !b.disabled && !b.classList.contains('ya'))?.click();
      const on = $$('.sl-hint > .ib-row .btn').find((b) => text(b) === 'Teruskan'); if (on) { await once('baris'); on.click(); } continue;
    }
    if ($('.sl-saf.jalan')) { await wait(700); await once('saf'); tekan(berhenti === 'saf' ? 'Batal' : 'Isi mana-mana'); await wait(500); continue; }
    if ($('.sl-saf')) { await once('kiblat'); if (berhenti === 'kiblat') { tekan('Batal'); await wait(400); continue; } if (/✓/.test(text($('.sl-baris')))) continue; const r = Math.atan2(Math.sin(x.player.root.rotation.y - Math.PI), Math.cos(x.player.root.rotation.y - Math.PI)); if (Math.abs(r) > 0.15) { dispatchEvent(new KeyboardEvent('keydown', { code: r < 0 ? 'ArrowLeft' : 'ArrowRight' })); await until(() => Math.abs(Math.atan2(Math.sin(x.player.root.rotation.y - Math.PI), Math.cos(x.player.root.rotation.y - Math.PI))) < 0.12, 4); dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' })); } }
  }
  await wait(400); return { log, end, rec: x.state.get('solat')?.[x.clock.day], mata: x.state.get('mata') - m0, streak: x.state.get('streak'), wuduk: x.state.get('wuduk'), sedia: x.state.get('solatSedia'), rukun: x.state.get('solatRukun'), frozen: x.player.frozen, shot: x.player.shot, paused: x.clock.paused, ui: x.ui.modalOpen, hud: x.ui.hudShown, sisa: !!$('.sl-saf') };
}
/** a valid wuduk and the prayer window `h` hours open, without playing the wuduk (test only) */
export async function suci(h) { const x = c(); x.wuduk.set(true); await wait(900); await talk(9000); if (h != null) { x.clock.set(h - 0.01); await until(() => x.clock.openWindow(), 15); } await wait(300); x.wuduk.set(true); return x.clock.openWindow()?.waktu.id; }
/** read the cards: rounds of "Ingat kad", forgetting every `lupa`-th one */
export async function kad(lupa = 0, foto = async () => {}) {
  const x = c(); if (!panel()) x.kad.open(); await until(panel); await foto('kad_grid'); const b = $('.kad-ajak .btn'); if (!b) return { tiada: true }; b.click(); const log = []; let n = 0;
  while ($('.kad-dua')) { const t = text($('.depan b')); await until(() => !$('.depan').disabled, 3); $('.depan').click(); await wait(600); if (!n) await foto('kad_belakang'); const f = lupa && ++n % lupa === 0; log.push([t, !f]); $$('.kad-row .btn').find((q) => text(q) === (f ? 'Belum ingat' : 'Sudah ingat')).click(); await wait(80); } await foto('kad_tamat'); return { log, akhir: text(panel()).slice(0, 200), ulang: x.state.get('kadUlang') };
}
/** Padan Istilah from the open Kamus */
export async function padan(salah = 0, foto = async () => {}) {
  if (!panel()) c().kamus.open(); await until(panel); await foto('kamus'); btn('Padan Istilah'); await until(() => $('.km-dulang')); await foto('padan'); const log = [];
  while ($('.km-dulang')) { const m = text($('.km-maksud')), good = ISTILAH.find((t) => t.maksud.trim() === m).istilah; for (let k = 0; k < salah && text($('.ib-tag')) !== 'KAD INI KEMBALI'; k++) { const w = $$('.km-istilah').find((b) => !b.disabled && text(b) !== good); w?.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' })); await wait(150); await until(() => !$('.fk'), 3); } log.push(good); $$('.km-istilah').find((b) => text(b) === good).dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' })); await until(() => text($('.km-maksud')) !== m, 4); await wait(60); }
  await foto('padan_tamat'); return { log, akhir: text(panel()).slice(0, 160) };
}
