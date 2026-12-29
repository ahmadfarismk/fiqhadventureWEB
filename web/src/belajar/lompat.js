// Games of moving: Batu Loncat (steps), Bakul (sorting by throwing), Lari Jawab (floor pads), Ajar Adik (teach-back), Balang (balls into the
// class jar), Cabaran Kelas (the team round that ends a part) and the hold-to-confirm gate. Same shape as susun.js.
import { shuffle, nama, full, matching, revive, points } from './rancang.js';
import { batu as papan, bakul as raga, kad, pad as petak, bola, balang as balangKelas, isi, titian, tanda, WARNA } from './bentuk.js';
import { ABJAD } from './gelanggang.js';
import { letakkan, kembali, senarai } from './susun.js';
import { gesturePad } from '../ui/gesture.js';
import { PRESETS } from '../avatar/presets.js';
import { ui } from '../ui/kit.js';
const { esc } = ui, { sin, cos } = Math;

/** Batu Loncat: hop on the steps in order */
export async function batu(A, L, it) {
  const list = it.list ?? it.pts, n = list.length, nm = it.tag ?? nama(L.lesson, it.pts[0]), ingat = it.mode === 'ingat', path = []; A.tag(nm + (it.no?.[1] > 1 ? `, bahagian ${it.no[0]}` : '')); let at = null;
  const no = (i) => (list[i].i ?? i) + 1, lepas = (i) => (i ? list[i - 1] : list[0].i > 0 && points(L.lesson).find((p) => p.key === list[0].key && p.i === list[0].i - 1)); // a long list goes on where the part before stopped
  const papar = (i) => A.say(`<p class="bl-ask">${ingat ? 'Lompat ikut susunan, dari ingatan' : 'Teka langkah seterusnya, salah pun tidak apa'} (${i + 1}/${n})</p><h2>${lepas(i) ? `Apa selepas “${esc(lepas(i).text)}”?` : `Apa yang pertama dalam ${esc(nm)}?`}</h2>`);
  const pijak = async (t, i) => { // land, light up, join to the stone before
    A.lose(t.huruf); t.huruf = A.letter(no(i), t.x, t.z, 0.11, 0.6, '#0e1a33'); A.puff(t.x, t.z, 0.1, 6); if (at) { const dx = t.x - at.x, dz = t.z - at.z, d = Math.hypot(dx, dz), m = A.put(titian(Math.max(0.2, d - 0.9)), (t.x + at.x) / 2, (t.z + at.z) / 2, 0.02); m.rotation.y = Math.atan2(dx, dz); } at = t; path.push(list[i]); };
  if (!ingat) { // meeting the steps: a fork at every step, the right one is always next, the other one comes later in the list
    let x = 0;
    for (let i = 0; i < n; i++) {
      papar(i); const later = shuffle(list.slice(i + 1))[0], z = 0.55 - i * (3.4 / Math.max(3, n - 1)) * 0.95, two = shuffle([list[i], ...(later ? [later] : [])]), xs = two.length > 1 ? [Math.max(-2.4, x - 1.15), Math.max(-2.4, x - 1.15) + 2.3] : [x];
      const ts = two.map((p, k) => { const m = A.put(papan(i + k), xs[k], z, 0, k * 0.1); return { p, label: p.text, x: xs[k], z, m, injak: 0.42, ch: ABJAD[k], col: WARNA[k], row: 1, huruf: A.letter(ABJAD[k], xs[k], z, 0.11, 0.62, '#0e1a33') }; }); let miss = false;
      for (;;) { const t = await A.pick(ts, (q) => q.p === list[i]); await A.hop(t); if (t.p === list[i]) { L.rekod(t.p.id, !miss, it.mode); A.betul(t, `Langkah ${no(i)}`); await pijak(t, i); for (const q of ts) if (q !== t) { A.lose(q.m); A.lose(q.huruf); } x = t.x; break; } miss = true; A.gone(t); await A.salah(t, 'Itu langkah yang kemudian. Cuba yang satu lagi.'); }
      A.chips(null); await A.baca(list[i].text, 1.6);
    }
  } else {
    const top = Math.min(4, Math.ceil(n / 2)), low = n - top, spot = [...Array(top)].map((_, i) => ({ x: (i - (top - 1) / 2) * 1.6, z: -2.2 + (i % 2) * 0.5, row: 0 })).concat([...Array(low)].map((_, i) => ({ x: (i - (low - 1) / 2) * 1.7, z: -0.35 + (i % 2) * 0.45, row: 1 })));
    const ts = shuffle(list).map((p, i) => ({ p, label: p.text, ...spot[i], m: A.put(papan(i), spot[i].x, spot[i].z, 0, i * 0.06), injak: 0.42, lama: 0.5, ch: ABJAD[i], col: WARNA[i % 7], huruf: A.letter(ABJAD[i], spot[i].x, spot[i].z, 0.11, 0.62, '#0e1a33') }));
    for (let i = 0, miss = false; i < n;) {
      papar(i); const t = await A.pick(ts, (q) => q.p.text === list[i].text); await A.hop(t);
      if (t.p.text === list[i].text) { L.rekod(t.p.id, !miss, it.mode); miss = false; A.betul(t, `Betul, langkah ${no(i)}`); if (t.chip) t.chip.firstChild.textContent = no(i); A.gone(t); await pijak(t, i); i++; await A.wait(0.3); } else { miss = true; await A.salah(t, 'Yang ini ada tempatnya nanti. Cuba lagi.');}
    }
  }
  A.chips(null); A.sorak(); A.emote('sorak', 1.2); A.say(`<p class="bl-ask">${esc(nm)}</p>${senarai(path.map((p, i) => `${no(i)}. ${p.text}`))}`); A.hint('Laluan siap!', 'sah'); await A.baca(path.map((p) => p.text).join(' '), 5);
}

/** Bakul: throw every card into the basket it belongs to */
export async function bakul(A, L, it) {
  const D = it.lists ? { bins: it.lists.map((k) => ({ id: k, label: nama(L.lesson, points(L.lesson).find((p) => p.key === k)) })), cards: it.pts.map((p) => ({ label: p.text, bin: p.key, id: p.id, full: full(p) })) } : it.bins ? { bins: it.bins, cards: it.cards } : matching(it.pts), rounds = [], sudah = new Set();
  const per = D.bins.length <= 4 ? D.bins.length : D.bins.length === 5 && D.bins.every((b) => b.label.length < 16) ? 5 : 3; for (let i = 0; i < D.bins.length; i += per) { let b = D.bins.slice(i, i + per); if (b.length === 1) b = [D.bins[i - 1], ...b]; rounds.push(b); }
  A.tag(it.tag ?? (it.lists ? 'Bakul: asingkan dua senarai' : nama(L.lesson, it.pts[0])));
  for (const bins of rounds) {
    const n = bins.length, gap = n > 4 ? 1.25 : n > 2 ? 1.8 : 2.6, ts = bins.map((b, i) => { const x = (i - (n - 1) / 2) * gap, z = -2.2 + Math.abs(i - (n - 1) / 2) * 0.22; A.put(raga(WARNA[i]), x, z, 0, i * 0.08); A.solid(x, z, 0.42); A.put(Object.assign(tanda(ABJAD[i], WARNA[i]), { userData: { skala: 0.34 } }), x, z, 0.98); return { b, label: b.label, x, z, r: 1.35, row: 0, col: WARNA[i], ch: ABJAD[i], n: 0 }; });
    const cards = shuffle(D.cards.filter((c) => bins.some((b) => b.id === c.bin) && !sudah.has(c))); A.guru('point', 2);
    for (const [j, c] of cards.entries()) {
      A.say(`<p class="bl-ask">${it.mode === 'teka' ? 'Teka dulu: ke' : 'Ke'} bakul mana kad ini? (${j + 1}/${cards.length})</p><h2>${esc(c.label)}</h2>`); A.chips(ts); const m = A.put(kad(WARNA[5]), A.at().x, Math.min(1.4, A.at().z + 0.35), 0.55); await A.ambil(m); let miss = false;
      for (;;) {
        const t = await A.pick(ts, (q) => q.b.id === c.bin); if (t.b.id === c.bin) { await A.lempar(m, t.x + (t.n % 3 - 1) * 0.12, 0.34 + Math.min(4, t.n) * 0.05, t.z + (t.n % 2) * 0.08); m.rotation.set(-1.2, t.n, 0); t.n++; A.puff(t.x, t.z, 0.5, 4); sudah.add(c); L.rekod(c.id, !miss, it.mode); A.betul(null); t.chip.classList.remove('kena'); void t.chip.offsetWidth; t.chip.classList.add('kena'); if (c.full && c.full !== c.label) { A.say(`<h2 class="bl-ayat siap">${esc(c.full)}</h2>`); A.hint('Betul!', 'sah'); await A.baca(c.full, 2.6); } else await A.wait(0.4); break; }
        miss = true; await A.lempar(m, t.x, 0.72, t.z); A.audioBump(); await A.terbang(m, A.at().x, 0.6, Math.min(1.4, A.at().z + 0.45), 0.4, 0.4); await A.salah(t, 'Bukan bakul ini. Cuba bakul lain.'); m.rotation.set(0, 0, 0); await A.ambil(m); if (n > 2) t.off = true, t.chip.classList.add('off');
      }
      for (const t of ts) if (t.off) { t.off = false; t.chip.classList.remove('off', 'batal'); }
    }
    A.sorak(); A.emote('sorak', 1); if (rounds.length > 1 && bins !== rounds.at(-1)) { A.clear(); await A.wait(0.3); }
  }
  await A.wait(0.8);
}

// ---------------------------------------------------------------- one question, asked in different ways
const tanya = (q, lead) => `<p class="bl-ask">${lead}</p><h2>${esc(q.text)}</h2>${q.quote ? `<p class="bl-petik">“${esc(q.quote)}”</p>` : ''}`;
const sebab = (t, L, wrong) => (t.o.from ? `“${t.o.label}” ada dalam senarai ${t.o.from}.` : '') + (wrong > 1 && L.page ? ` Lihat m/s ${L.page}.` : '') || undefined;
const siap = async (A, q) => { const right = q.options.find((o) => o.correct).label; A.say(`<p class="bl-ask">${esc(q.text)}</p><h2 class="bl-ayat siap">${esc(q.full ?? right)}</h2>${q.rujukan ? `<small>${esc(q.rujukan)}</small>` : ''}`); A.hint('Betul!', 'sah'); await A.baca(q.full ?? right, 2.4); };

/** Lari Jawab: run to the pad with your answer; the classmates run too */
async function lariSatu(A, L, q, lead, mode) {
  A.say(tanya(q, lead)); const os = shuffle(q.options), n = os.length, ts = os.map((o, i) => { const four = n > 3, x = four ? (i % 2 ? 1.4 : -1.4) : (i - (n - 1) / 2) * (n > 2 ? 2.1 : 2.8), z = four ? (i < 2 ? -2.3 : -0.4) : -1.9, m = A.put(petak(WARNA[i]), x, z, 0, i * 0.06); return { o, label: o.label, x, z, m, injak: 0.62, lama: 0.6, lari: true, row: four && i > 1 ? 1 : 0, col: WARNA[i], ch: ABJAD[i], huruf: A.letter(ABJAD[i], x, z, 0.1, 0.9) }; }); let wrong = 0;
  for (;;) {
    const t = await A.pick(ts, (q) => q.o.correct); await A.walk(t.x, t.z, 4); A.kawan.forEach((k, i) => { const to = ts[(ts.indexOf(t) + (wrong ? 0 : i)) % n], a = i * 2.1 + 0.6; A.bangun(k).then(() => k.n.walkTo(A.c.x + to.x + cos(a) * 0.55, A.c.z + to.z + sin(a) * 0.4, 4.4), () => {}); }); await A.wait(A.kawan.length ? 1 : 0.2);
    if (t.o.correct) { L.rekod(q.id, !wrong, mode); A.anim(0.5, (k) => t.m.position.setY(sin(k * Math.PI) * 0.12)).catch(() => {}); A.puff(t.x, t.z, 0.1, 8); A.betul(t); A.emote('sorak', 1.4); A.kawan.forEach((k, i) => k.n.walkTo(A.c.x + t.x + cos(i * 2.1 + 0.6) * 0.9, A.c.z + t.z + 0.2 + sin(i * 2.1 + 0.6) * 0.6, 3.4).then(() => { if (!A.over) k.n.pose = 'clap'; })); break; }
    wrong++; await A.salah(t, sebab(t, L, wrong)); A.gone(t); t.m.position.y = -0.045; A.lose(t.huruf);
  }
  await A.wait(0.5); A.chips(null); for (const t of ts) { A.lose(t.m); A.lose(t.huruf); } await siap(A, q); for (const k of A.kawan) k.n.pose = null;
}
export async function lari(A, L, it) { A.tag(it.tag ?? 'Lari Jawab'); for (const [i, q] of it.qs.entries()) await lariSatu(A, L, q, `Lari ke jawapan kamu (${i + 1}/${it.qs.length})`, it.mode); A.pulang(); }

/** Ajar Adik: a younger pupil forgot and asks. He never says anything wrong, he only asks. */
export async function adik(A, L, it) {
  A.tag('Ajar Adik'); const { world } = A.ctx, X = 0, Z = -1.7; let n = null; if (!A.rata) { n = A.adik = world.npc({ id: 'bl_adik', at: [A.c.x - 2.8, A.c.z - 2.6], face: Math.PI / 2, kid: true, speed: 2.2, look: { preset: { ...PRESETS.pemain_L, size: 0.8, skin: '#DDAA85', bag: undefined, hair_color: '#2A2420' } } }); A.say('<h2>Seorang adik datang kepada kamu…</h2>'); await A.race(Promise.race([n.walkTo(A.c.x + X, A.c.z + Z, 2.4), A.wait(4)])); }
  for (const [i, q] of it.qs.entries()) {
    n?.lookAt(A.ctx.player.position.x, A.ctx.player.position.z); if (n) n.pose = 'think'; A.say(tanya(q, `Adik: “${['Saya terlupa. Boleh ajar saya?', 'Yang ini pula, apa ya?', 'Satu lagi, saya tak ingat.', 'Yang akhir, tolong saya.'][Math.min(i, 3)]}”`)); let wrong = 0; const os = shuffle(q.options), ts = os.map((o, k) => ({ o, label: o.label, x: (k - (os.length - 1) / 2) * 0.5, z: Z, r: 1.3, row: 1, cls: 'kata', ch: ABJAD[k], col: WARNA[k] }));
    for (;;) { const t = await A.pick(ts, (q) => q.o.correct); A.emote('talk', 1.4); await A.wait(0.5); if (t.o.correct) { L.rekod(q.id, !wrong, it.mode); if (n) { n.pose = null; n.pose = 'clap'; } A.betul(t, 'Adik: “Oh, sekarang saya ingat. Terima kasih!”'); await A.wait(0.8); break; } wrong++; await A.salah(t, sebab(t, L, wrong) ?? 'Cuba ingat sekali lagi sebelum ajar adik.'); A.gone(t); }
    A.chips(null); await siap(A, q);
  }
  if (n) { n.pose = null; n.wave(1.6); await A.wait(0.9); const gone = n; A.adik = null; gone.walkTo(A.c.x + 2.9, A.c.z - 2.7, 2.6).then(() => gone.remove()); A.keluarkan(gone); }
}

/** Balang: take the ball with the answer and throw it into the class jar */
async function balangSatu(A, L, q, lead, mode, J) {
  A.say(tanya(q, lead)); const ts = letakkan(A, shuffle(q.options).slice(0, 5).map((o) => ({ o, label: o.label })), bola); let wrong = 0;
  for (;;) {
    const t = await A.pick(ts, (q) => q.o.correct); await A.ambil(t.m); const d = Math.hypot(A.at().x, A.at().z + 2.4) || 1; if (d > 2.3) await A.walk(A.at().x * 2 / d, -2.4 + (A.at().z + 2.4) * 2 / d);
    if (t.o.correct) { L.rekod(q.id, !wrong, mode); const [x, y, z] = isi(J.n++); for (const s of t.m.children) if (s.isSprite) s.visible = false; await A.lempar(t.m, x, y, -2.4 + z); A.puff(0, -2.4, 1.5, 5); A.betul(t); ts.jar = t.m; break; }
    wrong++; await A.lempar(t.m, 0, 1.5, -2.4 + 0.55); A.audioBump(); await kembali(A, t); await A.salah(t, sebab(t, L, wrong)); A.gone(t);
  }
  A.chips(null); A.kosongkan([J.mesh, ts.jar, ...J.isi]); J.isi.push(ts.jar); await siap(A, q);
}
const pasang = (A) => { const J = { n: 0, isi: [], mesh: A.put(balangKelas(), 0, -2.4) }; A.solid(0, -2.4, 0.68); return J; };
export async function balang(A, L, it) { A.tag(it.tag ?? 'Balang Kelas'); const J = pasang(A); for (const [i, q] of it.qs.entries()) { await balangSatu(A, L, q, `Baling bola jawapan ke dalam balang (${i + 1}/${it.qs.length})`, it.mode, J); A.solid(0, -2.4, 0.68); } A.sorak(); }

/** Cabaran Kelas: points missed earlier come first; the classmates fill the same meter. No clock, nothing to lose. */
export async function cabaran(A, L, it, prev) {
  const ids = [...new Set([...L.silap, ...shuffle(it.pool)])], qs = []; for (const id of ids) { const q = revive(L.lesson, id); if (q) qs.push(q); if (qs.length === 6) break; } if (qs.length < 2) return; const jar = prev !== 'balang', goal = qs.length * 2; let m = 0;
  A.tag('Cabaran Kelas'); A.say('<h2>Cabaran Kelas! Penuhkan meter bersama kawan-kawan.</h2><p>Soalan yang kamu tersilap tadi datang dahulu.</p>'); A.ctx.audio.sfx('wisel', 0.05); A.sorak(); const meter = A.meter(goal); await A.button('Mula!', 'gold');
  const J = jar ? pasang(A) : null; for (const [i, q] of qs.entries()) { const lead = `Cabaran ${i + 1}/${qs.length}`; if (jar) { await balangSatu(A, L, q, lead, 'ingat', J); A.solid(0, -2.4, 0.68); } else await lariSatu(A, L, q, lead, 'ingat'); m += 2; meter(m); if (jar && A.kawan.length) { const k = A.kawan[i % A.kawan.length], [x, y, z] = isi(J.n++), b = A.put(bola(WARNA[(i + 3) % 7]), Math.sign(k.x) * 3.3, k.z, 0.9); J.isi.push(b); A.bangun(k).then(() => { k.n.pose = 'sorak'; return A.terbang(b, x, y, -2.4 + z, 0.8, 1.4); }).then(() => { k.n.pose = null; return A.duduk(k); }).catch(() => {}); } }
  if (!jar) A.pulang(); A.say('<h2>Meter kelas penuh. Syabas semua!</h2>'); A.ctx.audio.sfx('sorak'); A.sorak(); A.emote('sorak', 1.8); if (!A.rata) A.ctx.world.fx.confetti({ x: A.c.x, y: 0.6, z: A.c.z - 1.6 }); await A.wait(1.8); meter(null);
}

/** the lesson's own confirmation: keep holding to agree */
export async function gate(A, L, it) {
  const s = it.seg; A.tag(s.isSijilMukallaf ? 'Sijil Mukallaf' : 'Pengesahan'); A.say(`<h2>${esc(s.question)}</h2>`); await A.race(new Promise((res) => { const p = gesturePad({ onRep: () => { p.off(); A.ctx.audio.sfx('betul'); setTimeout(() => { p.dispose(); res(); }, 500); } }); A.body.appendChild(p.el); p.set({ mode: 'hold', time: 1.2, text: `Tahan: ${s.options[0].label}` }); }));
}
