// Main Bersama games: invite, accept, start, quit, drop and clean up. One relay event 'main' (numbers and known ids only, see server/README.md).
// The inviter is the first of `ids`. A session `s` is one round; "Main lagi" starts a new one with the same players. Stars only, nothing to win or lose.
import { jalankan, simpan, bintang, TAHAP } from './kit.js';

export const MAKS = { lumba: 4, congkak: 2, penalti: 2 };
const JEMPUT = 30, TUNGGU = 120, DIAM = 60, BEAT = 1000, now = () => performance.now() / 1000;
const baruS = () => Math.floor(Math.random() * 2000); // it also travels in v, where the relay allows up to 2000

export function createBersama(ctx, GAMES, masuk) {
  const { ui, bus, clock, player, interact, audio } = ctx, G_ = (id) => GAMES.find((G) => G.id === id);
  let cur = null, lama = false, undangan = [], kad = null;   // cur = my session, undangan = invites not answered yet

  const net = () => ctx.net, ramai = () => !!net()?.room?.joined && net().peers.size > 0;
  const kirim = (S, k, extra) => net()?.broadcast('main', { g: S.g, k, s: S.s, ...extra });
  const nama = (id) => net()?.peers?.get(id)?.name;
  const bebas = () => ctx.started && !cur && !ui.modalOpen && ui.hudShown && !interact.busy && !player.frozen && !clock.paused && !ctx.kerja?.active && !ctx.mainan.active;

  // ---- a session
  function sesi(g, s, ids, lv) {
    const S = {
      g, s, ids, lv, me: net().id, names: new Map(), gone: new Set(), data: new Map(), seen: new Map(), votes: new Set(), ticks: new Set(), dengar: null, state: 'tunggu', n: 0, lapor: null, undo: null,
      get host() { return S.ids.find((i) => !S.gone.has(i)) === S.me; }, lawan: () => S.ids.filter((i) => i !== S.me && !S.gone.has(i)), get sorang() { return !S.lawan().length; },
      nama: (id) => S.names.get(id) ?? 'Kawan', kirim: (k, extra) => kirim(S, k, extra),
      /** fn(seconds now) about once a second, also in a hidden tab */
      tik(fn) { S.ticks.add(fn); return () => S.ticks.delete(fn); },
      /** what friends see of me during the game, until the round ends */
      samar(fn) { const c = net().client; if (!c) return; const asal = c.broadcast, ganti = (e, d) => asal(e, e === 'pos' ? { ...d, ...fn(d) } : d); c.broadcast = ganti; S.undo = () => { if (c.broadcast === ganti) c.broadcast = asal; }; },
    };
    for (const id of ids) S.names.set(id, nama(id) ?? (id === S.me ? net().myName() : 'Kawan'));
    return S;
  }
  function pergi(S, id) { if (S.ids.includes(id) && id !== S.me) S.gone.add(id); }
  const tamatSesi = () => { if (cur) { cur.undo?.(); cur = null; } };

  // ---- playing one round, then the shared result
  async function main(G) {
    let S = cur;
    while (S) {
      S.state = 'main'; const t0 = now(); for (const id of S.ids) S.seen.set(id, t0);
      const hb = setInterval(() => {
        const t = now(); const v = S.lapor?.(); S.kirim('skor', v ? { n: S.n, v } : { n: S.n });
        for (const id of S.lawan()) if (t - S.seen.get(id) > DIAM) pergi(S, id);
        for (const f of [...S.ticks]) f(t);
        if (S.state === 'habis' && S.votes.has(S.me)) S.kirim('sertai', { n: 1 });
      }, BEAT);
      let next = null;
      try {
        const r = await jalankan(ctx, G, S.lv, S); S.undo?.(); S.ticks.clear(); S.lapor = null;
        if (!r) S.kirim('keluar'); else next = await keputusan(G, S, r);
      } finally { clearInterval(hb); }
      if (cur === S) cur = next; S = next;
    }
    tamatSesi();
  }

  /** places or score, "Main lagi" (needs everybody still here) and "Tutup". -> the next session, or null */
  async function keputusan(G, S, r) {
    S.state = 'habis'; if (!r.awal) { simpan(ctx, G, S.lv, r); bus.emit('mainan:tamat', { id: G.id, lv: S.lv, ...r }); }
    audio.sfx(r.bintang ? 'betul' : 'kad'); if (r.bintang > 1) ctx.world.fx.confetti(player.position);
    const body = ui.el('div', 'mg-end', `<div class="mg-stars big">${bintang(r.bintang)}</div><h2>${ui.esc(r.teks)}</h2>${(r.senarai ?? []).map((t) => `<p class="mg-baris">${ui.esc(t)}</p>`).join('')}<p class="mg-nota"></p>`), nota = body.lastChild;
    const lagi = ui.button('Main lagi', () => { S.votes.add(S.me); S.kirim('sertai', { n: 1 }); lagi.disabled = true; semak(); }, { kind: 'gold' }), row = ui.el('div', 'panel-btns'); // own row: "Main lagi" must not close the card
    row.append(ui.button('Tutup', () => tutup(null), { kind: 'ghost' }), lagi); body.appendChild(row);
    let next = null;
    const tutup = (v) => body.closest('.panel')?.close(v);
    function semak() {
      if (next) return;
      if (S.sorang) { lagi.disabled = true; nota.textContent = r.awal ? '' : 'Kawan sudah keluar.'; return; }
      const mahu = S.lawan().filter((id) => S.votes.has(id));
      nota.textContent = S.votes.has(S.me) ? 'Menunggu kawan...' : mahu.length ? `${S.nama(mahu[0])} mahu main lagi!` : '';
      if (S.host && S.votes.has(S.me) && mahu.length === S.lawan().length) { const ids = [S.me, ...S.lawan()], s = baruS(); kirim({ g: S.g, s }, 'mula', { to: ids.slice(1), v: [S.lv, S.s] }); lanjut(s, ids); }
    }
    function lanjut(s, ids) { next = sesi(S.g, s, ids, S.lv); for (const id of ids) next.names.set(id, S.nama(id)); tutup('lagi'); }
    S.dengar = { semak, lanjut };
    const pr = ui.panel({ title: r.bintang ? 'Syabas!' : 'Seronok bermain!', body, buttons: [] }), t = setInterval(semak, 400);
    semak(); await pr; clearInterval(t); S.dengar = null;
    if (!next) S.kirim('keluar');
    return next;
  }

  // ---- the inviter
  async function ajak(G) {
    if (!ramai() || cur) return;
    const ids = [...net().peers.keys()].filter((id) => !net().muted(id)); if (!ids.length) return ui.toast('Semua kawan disenyapkan.', 'info');
    const S = cur = sesi(G.id, baruS(), [net().id], 1), body = ui.el('div', 'mg-tunggu', '<p class="lead">Menunggu kawan menyertai...</p><div class="mg-kawan"></div><div class="mg-pilih"></div>'), [, list, pilih] = body.children;
    TAHAP.forEach((t, i) => { const b = ui.button(t, () => { S.lv = i; isi(); }, { kind: 'ghost' }); pilih.appendChild(b); });
    const t0 = now(); let mula = null;
    function isi() {
      if (!body.isConnected) return;
      [...pilih.children].forEach((b, i) => { b.classList.toggle('dipilih', i === S.lv); b.setAttribute('aria-pressed', i === S.lv); });
      for (const id of S.ids.slice(1)) if (S.gone.has(id)) S.ids.splice(S.ids.indexOf(id), 1);
      list.innerHTML = S.ids.slice(1).map((id) => `<span class="mg-nama">✓ ${ui.esc(S.nama(id))}</span>`).join('') || '<span class="mg-nama kosong">Belum ada</span>';
      mula ??= body.closest('.panel').querySelector('.btn-gold'); mula.disabled = S.ids.length < 2;
      if (now() - t0 > TUNGGU || !ramai()) body.closest('.panel').close(null);
      else if (S.ids.length === 1 && undangan.some((u) => net().older(u.from, S.me))) body.closest('.panel').close('kalah'); // two invited at once: the one who joined the room first stays
    }
    S.dengar = { isi, lama: () => { lama = true; body.closest('.panel')?.close('lama'); } };
    const pr = ui.panel({ title: `${G.nama} dengan kawan`, body, buttons: [{ label: 'Batal', value: null, kind: 'ghost' }, { label: 'Mula', value: 'mula', kind: 'gold' }] });
    S.kirim('ajak', { to: ids }); S.dihantar = now(); isi(); const t = setInterval(isi, 300), v = await pr; clearInterval(t); S.dengar = null;
    const serta = S.ids.slice(1).filter((id) => !S.gone.has(id));
    if (v === 'mula' && serta.length) {
      S.ids = [S.me, ...serta]; S.kirim('mula', { to: serta, v: [S.lv] }); const lain = ids.filter((id) => !serta.includes(id)); if (lain.length) S.kirim('batal', { to: lain });
      return main(G);
    }
    S.kirim('batal', { to: ids }); if (cur === S) cur = null;
    if (v === 'kalah') ui.toast('Kawan pun ajak main. Jom sertai!', 'info');
    if (v === 'lama' && await ui.panel({ title: 'Belum tersedia', body: '<p class="lead">Main dengan kawan belum tersedia di server ini. Jom main sendiri!</p>', buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }, { label: 'Main Sendiri', value: true, kind: 'gold' }] })) return 'sendiri';
  }

  // ---- the invited: a small notice that never covers or stops anything
  function notis() {
    const t = now(); undangan = undangan.filter((u) => t < u.tamat && nama(u.from));
    const u = undangan[0], boleh = u && (u.terima || bebas());
    if (kad && kad.u !== u) { kad.remove(); kad = null; }
    if (u && !kad) {
      kad = ui.el('div', 'mg-ajak', `<p></p><div></div>`); kad.u = u; kad.setAttribute('role', 'status'); document.getElementById('ui').appendChild(kad); audio.sfx('kad');
    }
    if (!kad) return;
    if (kad.terima !== !!u.terima) {
      kad.terima = !!u.terima; const [p, row] = kad.children; row.innerHTML = '';
      p.textContent = u.terima ? `Menunggu ${nama(u.from)} mula ${G_(u.g).nama}...` : `${G_(u.g).ikon} ${nama(u.from)} ajak kamu main ${G_(u.g).nama}!`;
      const tolak = () => { kirim(u, u.terima ? 'keluar' : 'tolak', { to: [u.from] }); undangan.shift(); notis(); };
      row.appendChild(ui.button(u.terima ? 'Batal' : 'Tidak', tolak, { kind: 'ghost' }));
      if (!u.terima) row.appendChild(ui.button('Sertai', () => { u.terima = true; u.tamat = now() + TUNGGU; kirim(u, 'sertai', { to: [u.from] }); notis(); }, { kind: 'gold' }));
    }
    kad.classList.toggle('hidden', !boleh || ui.modalOpen);
  }
  setInterval(notis, 400);

  async function mulaTetamu(u, ids, lv) {
    if (!bebas()) { kirim(u, 'keluar', { to: [u.from] }); ui.toast('Kawan sudah mula. Lain kali, ya!', 'info'); return; }
    const S = cur = sesi(u.g, u.s, ids, lv); if (!await masuk(u.g, () => main(G_(u.g)))) { S.kirim('keluar'); if (cur === S) cur = null; }
  }

  // ---- messages
  bus.on('net:main', ({ from, data: d }) => {
    if (!G_(d.g) || !net()?.room) return;
    const S = cur, u = undangan.find((q) => q.from === from && q.s === d.s);
    if (d.k === 'ajak') {
      if (net().muted(from) || u) return;
      undangan = undangan.filter((q) => q.from !== from); undangan.push({ from, g: d.g, s: d.s, tamat: now() + JEMPUT }); return notis();
    }
    if (u) {
      if (d.k === 'batal') { undangan.splice(undangan.indexOf(u), 1); notis(); }
      else if (d.k === 'mula' && u.terima && d.to?.includes(net().id)) { undangan.splice(undangan.indexOf(u), 1); notis(); mulaTetamu(u, [from, ...d.to], Math.min(2, Math.max(0, d.v?.[0] | 0))); }
      return;
    }
    if (!S || d.g !== S.g) return;
    if (d.k === 'mula' && S.state === 'habis' && d.v?.[1] === S.s && S.votes.has(S.me) && d.to?.includes(S.me)) return S.dengar?.lanjut(d.s, [from, ...d.to]);
    if (d.s !== S.s) return;
    if (S.state === 'tunggu') {
      if (d.k === 'sertai' && !S.ids.includes(from)) { if (S.ids.length >= MAKS[S.g]) return S.kirim('batal', { to: [from] }); S.ids.push(from); S.names.set(from, nama(from) ?? 'Kawan'); audio.sfx('pilih'); }
      else if (d.k === 'keluar') pergi(S, from);
      return S.dengar?.isi();
    }
    if (!S.ids.includes(from)) return;
    S.seen.set(from, now());
    if (d.k === 'keluar') pergi(S, from);
    else if (d.k === 'sertai' && d.n === 1) S.votes.add(from);
    else S.terima?.(from, d);
    S.dengar?.semak();
  });
  bus.on('net:peer_leave', ({ id }) => { undangan = undangan.filter((u) => u.from !== id); if (cur) { pergi(cur, id); cur.dengar?.isi?.(); cur.dengar?.semak?.(); } notis(); });
  const putus = () => { undangan = []; if (cur) for (const id of cur.ids) pergi(cur, id); notis(); };
  bus.on('net:left', () => { lama = false; putus(); }); bus.on('net:back', () => { if (cur && net().id !== cur.me) putus(); });
  bus.on('net:error', (e) => { if ((e?.code ?? e) === 'tidak_sah' && cur?.state === 'tunggu' && cur.ids.length === 1 && now() - cur.dihantar < 4) cur.dengar?.lama?.(); }); // a relay from before this event

  return { boleh: (id) => !!MAKS[id] && !lama && ramai() && !cur, ajak };
}

/** 3-2-1 for everyone; false = the child stopped */
export async function kira(ctx, g) {
  for (const w of ['3', '2', '1']) { if (g.over) break; g.big(w); ctx.audio.sfx('klik'); await g.wait(0.75); }
  if (g.over) return false; g.big('Mula!', 'emas'); ctx.audio.sfx('wisel'); return true;
}
