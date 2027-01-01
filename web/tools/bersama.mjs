// Two real headless browsers play the games with friends. Needs the dev server only; it runs its own relay.
//   GAME=http://localhost:5175/ node tools/bersama.mjs lumba|congkak|penalti|jemput|putus|mati|lama      (PORT=9182, LAMA=old relay file for "lama")
import { spawn } from 'node:child_process'; import net from 'node:net'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { launch, closeAll, createRoom, joinRoom, bot, sleep, SAVE } from './mp.mjs';
const PORT = Number(process.env.PORT ?? 9182), RELAY = `ws://localhost:${PORT}`, PROXY = `ws://localhost:${PORT + 1}`, mana = process.argv[2] ?? 'lumba';
const here = path.dirname(fileURLToPath(import.meta.url)), server = path.join(here, '../../server');
let relay = null, gagal = 0; const cek = (ok, apa, lagi) => { if (!ok) gagal++; console.log(ok ? 'ok  ' : 'FAIL', apa, lagi ? JSON.stringify(lagi) : ''); };
async function hidupRelay(file = path.join(server, 'index.js')) { relay = spawn(process.execPath, [file], { env: { ...process.env, PORT, NODE_PATH: path.join(server, 'node_modules') }, stdio: 'ignore' }); await sleep(700); }
const matiRelay = async () => { relay?.kill(); relay = null; await sleep(500); };
// a wire to the relay that can be cut, so one player can drop and come back
const wayar = new Set(); let putusSampai = 0;
const proxy = net.createServer((c) => { if (Date.now() < putusSampai) return c.destroy(); const r = net.connect(PORT, 'localhost'); wayar.add(c).add(r); c.pipe(r).pipe(c); for (const s of [c, r]) s.on('error', () => {}).on('close', () => { c.destroy(); r.destroy(); wayar.delete(s); }); });
const cabut = (saat) => { putusSampai = Date.now() + saat * 1000; for (const s of wayar) s.destroy(); };

const ajak = async (P, id) => { await P.ev(`x.mainan.start('${id}')`); await sleep(500); await P.click('Main dengan kawan'); };
const sertai = async (P) => { if (!await P.until(`return !!document.querySelector('.mg-ajak:not(.hidden) .btn-gold')`, 8)) throw new Error(P.name + ': no invite'); await P.click('.mg-ajak .btn-gold'); };
const mula = async (P) => { await P.until(`const b=document.querySelector('.mg-tunggu')?.closest('.panel').querySelector('.panel-btns .btn-gold'); return !!b && !b.disabled`, 8); await P.click('Mula'); };
const notis = (P) => P.ev(`return document.querySelector('.mg-ajak:not(.hidden)')?.innerText ?? ''`);
const panel = (P) => P.ev(`return document.querySelector('.modal-back:not(.gone) .panel')?.innerText ?? ''`);
const tamat = (P, s = 90) => P.until(`return !!document.querySelector('.modal-back:not(.gone) .mg-end')`, s);
const tutup = async (P) => { if (await panel(P)) await P.click('Tutup'); await sleep(400); };
/** nobody left behind: no game, no card, can walk, camera and HUD free */
async function bebas(P, apa) {
  await sleep(600); const a = await P.ev(`const p=x.player.position; return {aktif:x.mainan.active, beku:x.player.frozen, shot:!!x.shot, mg:!!document.querySelector('.mg'), modal:x.ui.modalOpen, hud:x.ui.hudShown, jam:x.clock.paused, sibuk:x.interact.busy, p:[p.x,p.z]}`);
  await P.ev(`x.player.camera.yaw+=0.3`); let jalan = 0;
  for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) { await P.key(k, true); await sleep(500); await P.key(k, false); jalan = await P.ev(`return Math.hypot(x.player.position.x-(${a.p[0]}), x.player.position.z-(${a.p[1]}))`); if (jalan > 0.5) break; }
  cek(!a.aktif && !a.beku && !a.shot && !a.mg && !a.modal && a.hud && !a.jam && !a.sibuk && jalan > 0.5, `${apa}: ${P.name} free`, { ...a, p: undefined, jalan: +jalan.toFixed(1) });
}
async function dua({ lamaRelay, simpanB = 'perempuan', relayB = RELAY } = {}) {
  await hidupRelay(lamaRelay);
  const A = await launch('A', { relay: RELAY, save: SAVE() }), B = await launch('B', { relay: relayB, save: SAVE(simpanB), w: 844, h: 390, mobile: true });
  const code = await createRoom(A); cek(await joinRoom(B, code), 'B joined'); await sleep(800); return { A, B, code };
}
const main = async (A, B, id) => { await ajak(A, id); await sertai(B); await mula(A); cek(await B.until(`return x.mainan.active==='${id}'`, 6) && await A.until(`return x.mainan.active==='${id}'`, 6), id + ': both started'); };
const teks = (P) => P.ev(`return document.querySelector('.mg-end')?.closest('.panel').innerText ?? ''`);

const UJI = {
  async lumba() {
    const { A, B, code } = await dua(); const dari = await Promise.all([A, B].map((P) => P.ev(`return [x.player.position.x,x.player.position.z]`)));
    await ajak(A, 'lumba'); await sleep(900); await B.shot('lumba-notis-B'); await sertai(B); await sleep(700); await A.shot('lumba-tunggu-A'); await B.shot('lumba-menunggu-B'); await mula(A);
    await sleep(1500); await A.shot('lumba-kira-A');
    const pandu = (P, j) => P.ev(`await new Promise(r=>setTimeout(r,${j})); const g=await import('/tools/games.js'); g.lumba(); return 1`);
    await sleep(1500); await pandu(A, 0); await pandu(B, 1500);
    const C = await bot({ relay: RELAY, code, n: 4, a: 2 }); // a friend joins in the middle
    await sleep(7000); await A.shot('lumba-race-A'); await B.shot('lumba-race-B');
    cek(await B.ev(`return !document.querySelector('.mg-ajak')`) && !C.msgs.some((m) => m.e === 'main' && m.d.k !== 'skor' && m.d.k !== 'habis'), 'late joiner is not invited');
    cek(await B.ev(`const q=[...x.net.peers.values()].find(p=>p.v); return q?.v`) === 'basikal', 'friend is seen on a bicycle');
    cek(await tamat(A) && await tamat(B), 'both got a result'); await sleep(500); await A.shot('lumba-hasil-A'); await B.shot('lumba-hasil-B');
    console.log(await teks(A), '\n---\n', await teks(B)); C.close();
    // Main lagi needs both
    await A.click('Main lagi'); await sleep(1200); cek(!await A.ev(`return !!document.querySelector('.mg')`) && /mahu main lagi/.test(await teks(B)), 'one vote is not enough');
    await B.click('Main lagi'); cek(await A.until(`return !!document.querySelector('.mg')`, 6) && await B.until(`return !!document.querySelector('.mg')`, 6), 'rematch started');
    await sleep(4000); await B.click('Berhenti'); cek(await A.until(`return /sudah keluar/.test(document.querySelector('.mg-tip')?.innerText)`, 5), 'the one left is told'); await A.shot('lumba-keluar-A');
    await bebas(B, 'quit lumba'); await A.click('Berhenti'); await bebas(A, 'after the other quit');
    const kini = await Promise.all([A, B].map((P) => P.ev(`return [x.player.position.x,x.player.position.z]`))); console.log('places', JSON.stringify({ dari, kini }));
    cek(!A.logs.concat(B.logs).some((l) => /EXC|^error/.test(l)), 'no page errors', A.logs.concat(B.logs).slice(0, 5));
  },
  async congkak() {
    const { A, B } = await dua();
    await main(A, B, 'congkak'); await sleep(5200); await A.shot('congkak-A'); await B.shot('congkak-B');
    const klik = (P) => P.ev(`window.__k=setInterval(()=>document.querySelector('.ck button.boleh')?.click(),250); return 1`);
    const papan = (P) => P.ev(`return [...document.querySelectorAll('.ck em')].map(e=>+e.textContent)`);
    await klik(A); await sleep(2500); await B.ev(`window.__hold=true; return 1`); await sleep(2500); await B.ev(`window.__hold=false; return 1`); await klik(B); // B's tab hidden for a while
    await sleep(3000); await A.shot('congkak-main-A'); await B.shot('congkak-main-B');
    cek(await tamat(A, 150) && await tamat(B, 30), 'both got a result'); await sleep(400); await A.shot('congkak-hasil-A'); await B.shot('congkak-hasil-B');
    const ta = await teks(A), tb = await teks(B), na = ta.match(/(\d+) - (\d+)/), nb = tb.match(/(\d+) - (\d+)/); console.log(ta, '\n---\n', tb);
    cek(na && nb && na[1] === nb[2] && na[2] === nb[1], 'boards agree'); await A.ev(`clearInterval(window.__k)`); await B.ev(`clearInterval(window.__k)`);
    await tutup(A); cek(await B.until(`return /sudah keluar/.test(document.querySelector('.mg-end')?.closest('.panel').innerText)`, 5), 'Main lagi off when the friend closed'); await tutup(B); await bebas(A, 'congkak end'); await bebas(B, 'congkak end');
    cek(!A.logs.concat(B.logs).some((l) => /EXC|^error/.test(l)), 'no page errors', A.logs.concat(B.logs).slice(0, 5));
  },
  async penalti() {
    const { A, B } = await dua();
    await main(A, B, 'penalti'); await sleep(3500); await A.shot('penalti-kicker-A'); await B.shot('penalti-keeper-B');
    const tekan = (P) => P.ev(`window.__k=setInterval(()=>{const l=document.querySelector('.mg-layer'); if(!l) return; const k=(c,d)=>document.body.dispatchEvent(new KeyboardEvent(d,{code:c,bubbles:true,cancelable:true})); l.onpointermove?.({clientX:innerWidth*(0.36+Math.random()*0.28),clientY:innerHeight*(0.35+Math.random()*0.2)}); k('Space','keydown'); setTimeout(()=>k('Space','keyup'),550);},1400); return 1`);
    await tekan(A); await tekan(B); await sleep(1900); await A.shot('penalti-sepak-A'); await B.shot('penalti-sepak-B'); await sleep(7000); await A.shot('penalti-kick2-A'); await B.shot('penalti-kick2-B');
    cek(await tamat(A, 120) && await tamat(B, 30), 'both got a result'); await sleep(400); await A.shot('penalti-hasil-A'); await B.shot('penalti-hasil-B');
    const ta = await teks(A), tb = await teks(B); console.log(ta, '\n---\n', tb); const g = (t) => t.match(/Kamu (\d) gol .* (\d) gol/)?.slice(1).map(Number) ?? [];
    cek(g(ta).length === 2 && String(g(ta)) === String([...g(tb)].reverse()), 'same goals on both', { a: g(ta), b: g(tb) });
    await A.ev(`clearInterval(window.__k)`); await B.ev(`clearInterval(window.__k)`); await tutup(B); await tutup(A); await bebas(A, 'penalti end'); await bebas(B, 'penalti end');
    cek(!A.logs.concat(B.logs).some((l) => /EXC|^error/.test(l)), 'no page errors', A.logs.concat(B.logs).slice(0, 5));
  },
  async jemput() {
    const { A, B } = await dua();
    await ajak(A, 'penalti'); await sleep(800); cek(/ajak kamu/.test(await notis(B)), 'invite shown'); await A.click('Batal'); await sleep(900); cek(!await notis(B), 'cancel closes the notice'); await bebas(A, 'cancel');
    await ajak(A, 'congkak'); await sleep(600); await sertai(B); await sleep(500); await A.click('Batal'); await sleep(900); cek(!await notis(B), 'cancel after Sertai'); await bebas(B, 'cancelled after Sertai');
    await ajak(A, 'congkak'); await sleep(800); await B.click('.mg-ajak .btn-ghost'); await sleep(500); cek(!await notis(B) && !/✓/.test(await panel(A)), 'Tidak: nobody joined'); await A.click('Batal');
    await B.ev(`x.ui.panel({title:'Pelajaran',body:'x',buttons:[{label:'Siap',value:1}]}); return 1`); await ajak(A, 'congkak'); await sleep(1000); cek(!await notis(B), 'busy: not shown over a panel'); await B.click('Siap'); await sleep(800); cek(!!await notis(B), 'shown once free'); await A.click('Batal'); await sleep(600);
    // two invite at once: one waiting card stays, the other child gets the notice
    await Promise.all([A, B].map((P) => P.ev(`x.mainan.start('congkak'); return 1`))); await sleep(600); await A.click('Main dengan kawan'); await B.click('Main dengan kawan'); await sleep(2000);
    const pa = await panel(A), pb = await panel(B); cek(/Menunggu kawan/.test(pa) !== /Menunggu kawan/.test(pb), 'two invites: one waiting card', { pa: pa.slice(0, 40), pb: pb.slice(0, 40) });
    const [H, T] = /Menunggu kawan/.test(pa) ? [A, B] : [B, A]; await sertai(T); await mula(H); cek(await T.until(`return x.mainan.active==='congkak'`, 6), 'then they play');
    await sleep(1500); await H.click('Berhenti'); cek(await tamat(T, 10), 'quit: the other gets a result'); console.log(await teks(T)); await T.shot('jemput-keluar'); await tutup(T); await bebas(H, 'inviter quits'); await bebas(T, 'friend quit');
    // muted
    await B.click('.nt-room'); await B.click('Senyapkan'); await B.click('Tutup'); await sleep(400); await ajak(A, 'congkak'); await sleep(1500); cek(!await notis(B), 'muted friend: no notice'); await A.click('Batal'); await B.click('.nt-room'); await B.click('Dengar'); await B.click('Tutup'); await sleep(400);
    await ajak(A, 'penalti'); await sleep(1000); cek(!!await notis(B), 'invite back after unmute'); await sleep(30500); cek(!await notis(B), 'notice closes itself after 30 s'); await A.click('Batal'); await bebas(A, 'jemput end'); await bebas(B, 'jemput end');
    cek(!A.logs.concat(B.logs).some((l) => /EXC|^error/.test(l)), 'no page errors', A.logs.concat(B.logs).slice(0, 5));
  },
  async putus() {
    await new Promise((r) => proxy.listen(PORT + 1, r));
    const { A, B, code } = await dua({ relayB: PROXY });
    // short drop in a turn game: B comes back with the same place and the game goes on
    await main(A, B, 'congkak'); await sleep(5000); const klik = (P) => P.ev(`clearInterval(window.__k); window.__k=setInterval(()=>document.querySelector('.ck button.boleh')?.click(),250); return 1`);
    await klik(A); await klik(B); await sleep(2000); cabut(4); await sleep(12000);
    const n = () => Promise.all([A, B].map((P) => P.ev(`return document.querySelector('.ck-say')?.innerText + ' | ' + [...document.querySelectorAll('.ck em')].map(e=>e.textContent).join()`)));
    cek(await A.ev(`return !!document.querySelector('.mg')`) && await B.ev(`return !!document.querySelector('.mg')`), 'short drop: still playing', await n());
    cek(await tamat(A, 120) && await tamat(B, 30), 'short drop: finished'); const ta = await teks(A), tb = await teks(B), na = ta.match(/(\d+) - (\d+)/), nb = tb.match(/(\d+) - (\d+)/); cek(na && nb && na[1] === nb[2], 'short drop: same score', { ta: na?.[0], tb: nb?.[0] });
    await B.ev(`clearInterval(window.__k)`); await A.ev(`clearInterval(window.__k)`); await tutup(A); await tutup(B);
    // inviter leaves the room while the friend waits
    await ajak(A, 'lumba'); await sertai(B); await A.ev(`x.net.leave(); return 1`); await sleep(1500); cek(!await notis(B), 'inviter left: notice gone'); await tutup(A); await bebas(B, 'inviter left');
    cek(!A.logs.some((l) => /EXC|^error/.test(l)), 'no page errors', A.logs.slice(0, 5)); proxy.close();
  },
  async mati() {
    const { A, B } = await dua();
    // relay restart during a game
    await main(A, B, 'penalti'); await sleep(3000); await matiRelay(); await sleep(1500); await hidupRelay();
    cek(await tamat(A, 25) && await tamat(B, 25), 'relay restart: both get a result'); console.log(await teks(B)); await sleep(2000); await tutup(A); await tutup(B); await bebas(A, 'relay restart'); await bebas(B, 'relay restart');
    // gone for good: the browser closes
    if (await A.until(`return x.net.peers?.size>0`, 10)) { await main(A, B, 'lumba'); await sleep(4000); await B.close(); cek(await A.until(`return x.net.peers.size===0 && /sudah keluar/.test(document.querySelector('.mg-tip')?.innerText ?? '')`, 28), 'friend gone for good (the relay keeps the place 20 s)'); await A.click('Berhenti'); await bebas(A, 'friend gone for good'); } else cek(false, 'room did not come back after restart');
    cek(!A.logs.some((l) => /EXC|^error/.test(l)), 'no page errors', A.logs.slice(0, 5));
  },
  async lama() {
    const { A, B } = await dua({ lamaRelay: process.env.LAMA });
    await ajak(A, 'congkak'); cek(await A.until(`return /belum tersedia/.test(document.querySelector('.modal-back:not(.gone)')?.innerText)`, 8), 'old relay: says not available'); await A.shot('lama'); cek(!await notis(B), 'no notice');
    await A.click('Main Sendiri'); await sleep(500); const p = await panel(A); cek(/Mudah/.test(p) && !/dengan kawan/.test(p), 'offers solo'); await A.click('Tidak jadi'); await bebas(A, 'old relay'); await bebas(B, 'old relay');
  },
};
setTimeout(async () => { console.log('FAIL out of time'); await closeAll(); await matiRelay(); process.exit(1); }, Number(process.env.HAD ?? 170) * 1000).unref();
try { await UJI[mana](); } catch (e) { console.log('FAIL', e.message); gagal++; } finally { await closeAll(); await matiRelay(); }
console.log(mana, gagal ? `${gagal} FAILED` : 'all passed'); process.exit(gagal ? 1 : 0);
