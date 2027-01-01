// Solat: azan -> wuduk gate -> niat panel -> the solat itself in the saf, with a Langkau button (port of SolatConfig / SolatClient / SolatService).
// The movements are shown (red line 1 is lifted for the browser edition, decisions.md 2027-01-01): avatar/pose-solat.js, only here in the saf.
// Friends in a room see a praying child standing still (the relay does not know the solat_ names).
// Before it the child gets ready: the book's syarat sah are things to check, then a gap in the saf, then turning to the kiblat. No sounds, nothing can fail.
// Prayer pays mata + a streak, NEVER wang (red line 3). Wuduk is consumed after every prayer (Roblox rule: wuduk per prayer).
import './kelas.css';
import './solat.css';
import '../avatar/pose-ibadah.js';
import { urutan } from '../avatar/pose-solat.js';
import { NIAT, LABEL, TIMING, COPY } from '../data/ibadah/solat.js';
import { D } from '../data/ibadah/dialog.js';
import { LESSONS, HEADING } from '../data/ibadah/kelas.js';
import { batalCopy } from './wuduk.js';
import { spots } from '../core/spots.js';
import { SAF } from '../world/anchors.js';
import { shuffle } from '../data/roleplay/util.js';
import { fikir } from '../ui/gesture.js';
import { Batch } from '../world/util.js';

const FARDHU = LESSONS.find((l) => l.id === 'd2_kelas_solat_fardhu') ?? {}, RUKUN = FARDHU.rukun ?? [], SYARAT = FARDHU.syaratSah ?? [];   // the book's lists, word for word
const syarat = (k) => SYARAT.find((t) => t.toLowerCase().includes(k)) ?? '', AURAT = LESSONS.find((l) => l.batasLelaki && l.batasPerempuan) ?? {}, teks = (v) => [v].flat().join(' ');
const PERIKSA = ['waktu', 'najis', 'aurat', 'kiblat'];   // two of these a prayer, in turn; all of them the first time
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const NIAT_DHUHA = LESSONS.find((l) => l.id === 'silibus_sunat_1')?.niatDhuha?.[0];
const AZAN_SEC = 30;   // the opening of the call, then it fades
const IKUT = 0.45;     // seconds the makmum move after the imam

const POINTS_PER_PRAYER = 10;   // SolatService.POINTS_PER_PRAYER
const JUMAAT_BONUS = 10;        // SolatService.JUMAAT_BONUS
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default {
  id: 'solat', order: 60,
  init(ctx) {
    const { ui, state, bus, clock, audio, interact, player, anchors, THREE, scene, camera, world } = ctx;
    const esc = ui.esc;
    const { WAKTU } = clock;
    const P = anchors.POINTS, PL = anchors.PLACES;
    const pausedSec = {};           // waktu id -> seconds the clock was paused (wuduk, kelas...) while its window was open
    let owed = null;                // { waktu, left }: a waktu that ended while the child was busy is still owed to them
    let praying = false, myObjective = false, shownNoWuduk = false, mark = null;

    const rec = () => state.get('solat')?.[clock.day] || {};
    const prayed = (id) => ['awal', 'lewat'].includes(rec()[id]);
    const hasWuduk = () => !!state.get('wuduk');
    const ownDay = () => (ctx.net?.room ? JSON.parse(localStorage.getItem('dunia-upkk-clock') || '{}').day ?? 1 : clock.day);   // the child's own day: a room's clock never moves it

    /** which prayer the child may pray right now, and whether it counts as on time */
    function target() {
      const win = clock.openWindow();
      if (win && !prayed(win.waktu.id)) return { w: win.waktu, status: 'awal' };
      if (owed && !prayed(owed.waktu.id)) return { w: owed.waktu, status: 'awal' };
      if (win) return null;
      const missed = WAKTU.filter((w) => rec()[w.id] === 'tertinggal');
      return missed.length ? { w: missed[missed.length - 1], status: 'lewat' } : null;
    }

    // ── objective + marker ──────────────────────────────────────────────────────
    function showObjective() {
      const t = target();
      if (!t || t.status !== 'awal') return;
      ui.objective(`Azan ${t.w.label}! ${hasWuduk() ? 'Pergi ke masjid dan solat' : 'Ambil wuduk dan pergi ke masjid'}`);
      myObjective = true;
      const to = hasWuduk() ? PL.masjid.door : PL.wuduk.door;
      if (ctx.world.marker) { ctx.world.clearMarker?.(); ctx.world.marker(to); mark = to; }
    }
    function clearObjective() {
      const ada = myObjective || mark;
      if (myObjective) { ui.objective(null); myObjective = false; }
      if (mark) { ctx.world.clearMarker?.(); mark = null; }
      if (ada && !ctx.net?.room) { if (ctx.cerita?.cur) ctx.cerita.tunjuk(); else ctx.guide?.refresh(); }   // the story's or guide's objective comes back
    }

    // ── prompts inside the masjid / surau ───────────────────────────────────────
    const perempuan = () => state.get('watak')?.jantina === 'perempuan';
    const tempat = () => [['solat_masjid', P.masjidSaf, 'masjid', 'lelaki'], ['solat_masjid_wanita', P.masjidSafWanita, 'masjid', 'wanita'], ['solat_surau', P.surauSaf, 'surau', null]];
    /** the wrong room in the masjid: a friendly line and an arrow to the right one; nothing is refused for good */
    function salahRuang(ruang) {
      const mahu = perempuan() ? 'wanita' : 'lelaki'; if (!ruang || ruang === mahu) return false;
      const to = mahu === 'wanita' ? P.masjidSafWanita : P.masjidSaf, nama = mahu === 'wanita' ? 'Ruang Solat Wanita' : 'ruang solat utama (lelaki)';
      ui.toast(`Tempat kamu di ${nama}. Ikut anak panah, ya.`, 'info', 4000);
      ui.objective(`Pergi ke ${nama}`); myObjective = true;
      if (ctx.world.marker) { ctx.world.clearMarker?.(); ctx.world.marker(to); mark = to; }
      return true;
    }
    function refresh() {
      const t = target();
      const label = t ? `Solat ${LABEL[t.w.id] || t.w.label}${t.status === 'lewat' ? ' (lewat)' : ''}` : 'Solat';
      for (const [id, at, where, ruang] of tempat()) {
        interact.add({ id, at, radius: ruang ? 2 : 3.2, label, enabled: () => !!target() && !praying, onUse: () => (salahRuang(ruang) ? undefined : pray(where)) });
        interact.add({
          id: id + '_sudah', at, radius: ruang ? 2 : 3.2, label: 'Solat sudah ditunaikan',
          enabled: () => { const w = clock.openWindow(); return !!w && prayed(w.waktu.id) && !praying; },
          onUse: async () => { const w = clock.openWindow(); ui.toast(`Kamu sudah solat ${w?.waktu.label || ''}. Teruskan hari kamu.`, 'info'); },
        });
      }
    }

    // ── events ──────────────────────────────────────────────────────────────────
    let call = null, callT = 0;
    function azan() {
      hush(); if (state.get('settings')?.muzik === false) return; audio.hold('azan', ''); const a = call = audio.play('music/azan.mp3', { volume: 0.5 });
      callT = setTimeout(() => { let v = a.volume; const f = setInterval(() => { v -= 0.02; if (v <= 0 || call !== a) { clearInterval(f); if (call === a) hush(); } else a.volume = v; }, 120); }, (AZAN_SEC - 3) * 1000);
    }
    function hush() { clearTimeout(callT); call?.pause(); call = null; audio.release('azan'); }
    document.addEventListener('visibilitychange', () => { if (call) document.hidden ? call.pause() : call.play().catch(() => {}); });
    bus.on('waktu:azan', (w) => {
      pausedSec[w.id] = 0;
      ui.toast(`Azan ${w.label}! Ambil wuduk dan pergi ke masjid.`, 'gold', 4200); azan();
      refresh(); showObjective();
    });
    bus.on('waktu:tamat', (w) => {
      if (prayed(w.id) || rec()[w.id] === 'tertinggal') { clearObjective(); refresh(); return; }
      const credit = pausedSec[w.id] || 0;
      if (credit > 1 && !praying) {
        if (owed) missed(owed.waktu);
        owed = { waktu: w, left: credit };
        ui.toast(`Solat ${w.label} masih boleh. ${ctx.net?.room ? 'Waktunya tamat' : 'Masa berhenti'} semasa kamu belajar atau berwuduk, jadi solat ${w.label} masih dikira tepat waktu untuk kamu. Pergi solat sekarang.`, 'info', 6500);
        refresh(); return;
      }
      missed(w);
    });
    bus.on('wuduk:sah', () => { if (myObjective) showObjective(); });
    bus.on('wuduk:batal', () => { if (myObjective && target()) showObjective(); });

    /** a waktu passed unprayed: noted neutrally. Nothing is taken away; the streak pauses, best is kept (§K1). */
    function missed(w) {
      if (rec()[w.id]) return;
      state.update('solat', (s) => { (s[clock.day] ??= {})[w.id] = 'tertinggal'; });
      state.set('streak', 0);
      clearObjective(); refresh();
      ui.toast(`Solat ${w.label} terlepas. Solat wajib walau dalam apa keadaan. Solatlah pada awal waktu dan jangan melengahkannya (m/s 7). Waktu seterusnya peluang baharu, ambil wuduk awal.`, 'batal', 7000);
      bus.emit('solat:tertinggal', { waktu: w.id });
    }

    // ── the prayer ──────────────────────────────────────────────────────────────
    async function pray(where) {
      const t = target(); if (!t || praying) return;
      const { w, status } = t;
      if (!hasWuduk()) {
        const c = batalCopy(state.get('wudukSebab') || 'default');
        ui.toast(`${c.title}. ${c.body}`, 'batal', 5000);
        if (ctx.world.marker) { ctx.world.clearMarker?.(); ctx.world.marker(PL.wuduk.door); mark = PL.wuduk.door; }
        ui.objective(COPY.noWuduk + ' Pergi ke Tempat Wuduk'); myObjective = true;
        if (!shownNoWuduk) { shownNoWuduk = true; await ui.dialog([{ ...D.bilal_noWuduk, voice: 'bilal_noWuduk' }]); }
        return; // retry on re-entry: the prompt simply comes back, nothing is stuck
      }
      const jumaat = status === 'awal' && w.id === 'zohor' && clock.hari === 'Jumaat' && state.get('watak')?.jantina === 'lelaki';
      const niat = NIAT[jumaat ? 'jumaat' : w.id];
      const nama = jumaat ? LABEL.jumaat : `Solat ${LABEL[w.id] || w.label}`;
      const rakaat = jumaat ? 2 : w.rakaat; // the niat itself says dua rakaat
      const room = ctx.net?.room; praying = true; hush(); clock.pause('solat'); player.freeze(); clearObjective();
      try {
        pakai();
        if (!await flow(where, nama, niat, rakaat, false, status === 'awal' && !jumaat && clock.openWindow()?.waktu.id === w.id ? w : null) || ctx.net?.room !== room) return;   // backed out, or the room was lost meanwhile: that day is not this child's own

        tanggal();   // the solat is over: she wears again what she wore

        // 3. record + rewards (mata and streak only)
        const bayar = status === 'awal' && state.bayarSolat(ownDay(), w.id);   // asked before the record below is written
        state.update('solat', (s) => { (s[clock.day] ??= {})[w.id] = status; });
        let mata = 0, streak = state.get('streak') || 0;
        if (status === 'awal') {
          if (bayar) { mata = POINTS_PER_PRAYER + (jumaat ? JUMAAT_BONUS : 0); ctx.state.addMata(mata, 'solat'); }
          streak += 1; state.set('streak', streak); state.set('solatBest', Math.max(state.get('solatBest') || 0, streak));
          if (jumaat) bus.emit('kad:give', { id: 'acara_islam_01' });
        }
        owed = null;
        ctx.wuduk?.set(false, 'selesai solat');
        clearObjective();
        refresh();
        bus.emit('solat:selesai', { waktu: w.id, status, jumaat });

        // 4. done card
        const c = batalCopy('selesai solat');
        const sum = ui.el('div', 'ib-sum');
        sum.appendChild(ui.el('div', 'ib-badge', mata ? `+${mata} mata` : 'Sudah solat'));
        if (status === 'awal') sum.appendChild(ui.el('p', 'lead', `Hari berturut-turut ke masjid (dalam permainan sahaja): ${streak}`));
        else sum.appendChild(ui.el('p', 'lead', 'Mata dan kiraan hari hanya untuk solat tepat waktu.'));
        if (status === 'awal' && !bayar) sum.appendChild(ui.el('p', 'small', 'Mata untuk solat ini sudah diterima tadi.'));
        sum.appendChild(ui.el('p', 'small', `${esc(c.title)}. ${esc(c.body)}`));
        await ui.panel({ title: `${nama} selesai!`, body: sum, buttons: [{ label: 'Teruskan', value: true, kind: 'sah' }], closable: false });
        await ui.dialog([{ ...D.solat_selesai, voice: 'solat_selesai' }]);
      } finally { leaveSaf(); tanggal(); praying = false; clock.resume('solat'); player.unfreeze(); }
    }

    // ---- dressed for solat (a girl: telekung; no shop item needed). Only the figure changes: nothing is written to the save
    const solatLook = (a) => a.applyLook({ ...a.look, solat: true });
    let asal = null;
    const pakai = () => { asal = player.avatar.look; solatLook(player.avatar); };
    const tanggal = () => { if (asal && player.avatar.look.solat) player.setLook(asal); asal = null; };

    // ---- the saf: footprints on the carpet between neighbours who stand still; the child walks into a gap (or taps one) facing the mihrab
    let slots = [], jemaah = [], tanda = null, turun = null, saf = null;
    /** a neighbour: stands in the saf facing the kiblat, dressed for solat (the women in telekung) */
    function ahli(id, at, y, girl, i) {
      const n = world.npc({ id, at, face: Math.PI, look: girl ? { baju: [0x2f8f63, 0x8a4fd3, 0x2c6bd6][i % 3], tudung: [0xf4f0e6, 0x1f3a8f, 0xe85d8a][i % 3], skinIdx: i % 4 } : { baju: [0xf4f0e6, 0x2f8f63, 0x2c6bd6][i % 3], seluar: 0x24324a, kopiah: true, kopiahCol: [0xffffff, 0xe6d9b8, 0xdfe8ee][i % 3], style: 'melayu', skinIdx: i % 4 } });
      n.pose = 'tenang'; n.root.position.y = y; solatLook(n.avatar); jemaah.push(n); return n;
    }
    const leaveSaf = () => { turun?.(); player.releaseAnim(); player.avatar.fig.position.y = 0; saf = null; world.labels(true); player.cameraRelease(); player.camera.yaw = 0; tanda?.removeFromParent(); tanda?.dispose(); tanda = null; jemaah.forEach((n) => n.remove()); slots = []; jemaah = []; };
    const kaki = new Batch({ chunk: false }); for (const x of [-0.12, 0.12]) { for (const [z, r] of [[-0.17, 0.08], [-0.1, 0.095], [-0.03, 0.085], [0.05, 0.07], [0.13, 0.075]]) kaki.cyl(0xffffff, x, 0, z, r, r, 0.012, 12); } for (const [x, z, w, d] of [[0, -0.42, 0.9, 0.05], [0, 0.42, 0.9, 0.05], [-0.43, 0, 0.05, 0.8], [0.43, 0, 0.05, 0.8]]) kaki.box(0xffffff, x, 0, z, w, 0.012, d, 0, 0);
    const kakiGeo = kaki.merged(), kakiMat = new THREE.MeshBasicMaterial({ color: 0xffd466 }), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q0 = new THREE.Quaternion(), sc = new THREE.Vector3();
    /** a card at the bottom over the live world. `keys` get key codes; Esc is always "Batal". Resolves with whatever done() gets */
    function lapis(html, build, keys) {
      const ov = ui.el('div', 'sl-saf'), card = ui.el('div', 'sl-hint', html), root = document.getElementById('ui'); ov.appendChild(card); ui.hud(false); ui.block(true); let stop = null, keyFn = null;
      const pr = new Promise((res) => { stop = res; keyFn = (e) => { if (document.querySelector('.modal-back')) return; if (e.code === 'Escape') { e.stopImmediatePropagation(); res(false); } else if (e.code === 'KeyP' || e.code === 'KeyM') e.stopImmediatePropagation(); else keys?.(e); }; addEventListener('keydown', keyFn, true); build(card, res, ov); });
      root.appendChild(ov); const off = () => { if (!keyFn) return; removeEventListener('keydown', keyFn, true); keyFn = null; turun = null; ov.remove(); ui.block(false); ui.hud(true); }; turun = () => { stop(false); off(); };
      return pr.finally(off);
    }
    const batal = (res) => ui.button('Batal', () => res(false), { kind: 'ghost' });

    async function chooseSaf(where, sendiri = false) {   // sendiri: a sunat prayed on one's own, no imam and no jemaah
      ctx.kenderaan?.dismount?.(); player.holdAnim('tenang'); const surau = where === 'surau', girl = perempuan(), room = !!ctx.net?.room, S = SAF[where][girl ? 'wanita' : 'lelaki'], { xs, rows, y } = S;
      const baris = room ? rows : [rows[0]], bx = (Math.min(...xs) + Math.max(...xs)) / 2, bz = (Math.min(...baris) + Math.max(...baris)) / 2, lebar = Math.max(...xs) - Math.min(...xs), panjang = Math.max(...baris) - Math.min(...baris);   // alone: the front row only, shoulder to shoulder
      saf = { where, S, girl };
      for (const r of baris) for (const x of xs) {
        const q = { x, z: r }, c = { ...q }; world.grid.push(c, 0.35, y - 0.085); if (Math.hypot(c.x - q.x, c.z - q.z) > 0.01) continue; // a pillar or a wall is there
        slots.push({ at: [q.x, q.z], y: y + 0.005, taken: false, p: 0, armed: false });
      }
      // alone: the jemaah fill the row but for two places, one of them in the middle
      if (!room && !sendiri) { const n = slots.length, mid = slots.reduce((b, s, i) => (Math.abs(s.at[0] - bx) < Math.abs(slots[b].at[0] - bx) ? i : b), 0), lain = n > 6 ? mid - 3 : (mid + 2) % n; slots.forEach((s, i) => { if (i === mid || i === lain) return; s.taken = true; ahli('jemaah_' + i, s.at, y, girl, i); }); }
      // the other side of the curtain follows the same imam
      if (!room && !surau && !sendiri) { const L = SAF.masjid[girl ? 'lelaki' : 'wanita']; L.xs.slice((L.xs.length >> 1) - 1, (L.xs.length >> 1) + 2).forEach((x, i) => ahli('seberang_' + i, [x, L.rows[0]], L.y, !girl, i + 1)); }
      tanda = new THREE.InstancedMesh(kakiGeo, kakiMat, slots.length); tanda.frustumCulled = false; scene.add(tanda);
      const lukis = (t = 0) => { slots.forEach((s, i) => tanda.setMatrixAt(i, m4.compose(v3.set(s.at[0], s.y, s.at[1]), q0, sc.setScalar(s.taken ? 0.0001 : 1 + s.p * 0.18 + Math.sin(t * 2.4) * 0.03)))); tanda.instanceMatrix.needsUpdate = true; }; lukis();
      world.labels(false); player.cameraFocus({ x: bx, y: y + 0.9, z: bz - 0.5 }, Math.max(8, lebar * 0.75, panjang + 3), girl && !surau ? 0.6 : 0.75, 0);   // the whole block, looking towards the kiblat
      const near = (x, z, max) => { let b = -1, bd = max; slots.forEach((s, i) => { const d = Math.hypot(s.at[0] - x, s.at[1] - z); if (!s.taken && d < bd) { bd = d; b = i; } }); return b; }, ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(y + 0.015)), hit = new THREE.Vector3();
      let tick = 0, bar; player.unfreeze(); player.camera.yaw = 0;
      const i = await lapis('<div>Cari ruang kosong dalam saf. Berdiri di atas tapak kaki, atau tekan tapak kaki itu.</div><div class="sl-isi"><i></i></div>', (card, res, ov) => {
        bar = card.querySelector('.sl-isi i'); const row = ui.el('div', 'ib-row'); card.appendChild(row); ctx.input.enabled = true; ov.classList.add('jalan');
        row.append(batal(() => res(-1)), ui.button('Isi mana-mana', () => res(near(player.position.x, player.position.z, 1e9)), { kind: 'gold' }));
        const klik = (e) => { ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); if (!ray.ray.intersectPlane(plane, hit)) return; const k = near(hit.x, hit.z, 1.3); if (k >= 0) res(k); }; ctx.renderer.domElement.addEventListener('click', klik);
        let last = performance.now(); tick = setInterval(() => { // standing still on the footprints fills the line, then the place is yours
          const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), p = player.position; last = now; let best = 0;
          slots.forEach((s, k) => { if (room) s.taken = spots.taken(s.at); const d = Math.hypot(p.x - s.at[0], p.z - s.at[1]); if (d > 0.75) s.armed = true; s.p = !s.taken && s.armed && d < 0.5 ? s.p + (player.velocity.length() < 1.2 ? dt : 0) : 0; best = Math.max(best, s.p); if (s.p >= 1) res(k); }); bar.style.width = Math.min(1, best) * 100 + '%'; lukis(now / 1000);
        }, 33); ov.selesai = () => { clearInterval(tick); ctx.renderer.domElement.removeEventListener('click', klik); };
        turunSaf = ov.selesai;
      }).finally(() => { turunSaf?.(); turunSaf = null; player.freeze(); player.stopWalk(); });
      if (i === false || i < 0) return false;
      const list = slots.map((s) => s.at), go = async (k) => { if (tanda) tanda.visible = false; const [x, z] = list[k]; if (Math.hypot(player.position.x - x, player.position.z - z) > 0.3) await Promise.race([player.walkTo(x, z, 3.5), sleep(TIMING.WALK_TIMEOUT * 1000)]); player.stopWalk(); player.position.x = x; player.position.z = z; player.velocity.set(0, 0, 0); player.root.rotation.y = Math.PI; };
      await go(i); const k = spots.free(list, i); if (k !== i) await go(k); spots.hold(list, k, () => praying, go); return true;
    }
    let turunSaf = null;

    // ---- getting ready: each syarat sah is checked by doing it; its line from the book appears once it is done. false = backed out
    const jam = () => { const m = Math.floor(clock.hour * 60) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'pagi' : h < 14 ? 'tengah hari' : h < 19 ? 'petang' : 'malam'}`; };
    async function sedia(w, set) {
      const p = player.position; const telefon = innerHeight <= 520; player.cameraFocus({ x: p.x + (telefon ? 1.15 : 0), y: p.y + (telefon ? 0.75 : 0.12), z: p.z }, telefon ? 3.4 : 4.1, 0.16, 0);   // on a phone the card is beside the child, not over them
      const from = player.root.rotation.y; for (let k = 1; k <= 12; k++) { player.root.rotation.y = from - wrap(from) * k / 12; await sleep(16); } // looks at the player to be checked
      try {
        return await lapis('<div class="sl-tajuk">Sedia untuk solat</div><div class="sl-kerja"></div><div class="sl-baris" aria-live="polite"></div>', async (card, res, ov) => {
          ov.classList.add('sedia'); const kerja = card.querySelector('.sl-kerja'), baris = card.querySelector('.sl-baris'), kaki2 = ui.el('div', 'ib-row'); card.appendChild(kaki2); kaki2.appendChild(batal(res));
          const sah = (t, extra = '') => { baris.innerHTML = `<b>✓ ${esc(t)}</b>${extra ? `<span>${esc(extra)}</span>` : ''}`; };
          const pilih = (soalan, ops) => new Promise((ok) => { kerja.innerHTML = `<div class="lead">${esc(soalan)}</div>`; const row = ui.el('div', 'sl-pilih'); kerja.appendChild(row); for (const [t, betul] of ops) { const b = ui.button(t, async () => { if (betul) { b.classList.add('ya'); row.inert = true; return ok(); } b.disabled = true; await fikir(row); }, { kind: 'ghost' }); row.appendChild(b); } });
          const lagi = () => new Promise((ok) => { const b = ui.button('Teruskan', () => { b.remove(); ok(); }, { kind: 'sah' }); kaki2.appendChild(b); b.focus({ preventScroll: true }); });
          sah(syarat('hadath')); // the wuduk gate has already seen to this one
          for (const k of set) {
            if (k === 'waktu') { const lain = shuffle(WAKTU.filter((x) => x.id !== w.id)).slice(0, 2); await pilih(`Jam ${jam()}. Solat apa sekarang?`, shuffle([[w.label, true], ...lain.map((x) => [x.label])])); sah(syarat('masuk waktu'), `${w.label}: ${FARDHU.waktu?.find((x) => x.id === w.id)?.tanda ?? ''}`); await lagi(); }
            if (k === 'aurat') { const l = state.get('watak')?.jantina !== 'perempuan', L = teks(AURAT.batasLelaki), R = teks(AURAT.batasPerempuan); player.holdAnim('semak_baju'); await pilih('Batas aurat kamu ialah...', shuffle([[L, l], [R, !l]])); player.holdAnim('tenang'); sah(syarat('aurat'), `${l ? HEADING.batasLelaki : HEADING.batasPerempuan}: ${l ? L : R}`); await lagi(); }
            if (k === 'najis') await new Promise((ok) => {
              kerja.innerHTML = '<div class="lead">Semak badan, pakaian dan tempat solat kamu.</div>'; const row = ui.el('div', 'sl-pilih'); kerja.appendChild(row); let n = 0;
              for (const [t, pose] of [['Badan', 'semak_badan'], ['Pakaian', 'semak_baju'], ['Tempat', 'semak_tempat']]) { const b = ui.button(t, async () => { row.inert = true; b.classList.add('ya'); player.holdAnim(pose); await sleep(1300); player.holdAnim('tenang'); b.disabled = true; row.inert = false; if (++n === 3) { sah(syarat('najis')); await lagi(); ok(); } }, { kind: 'ghost' }); row.appendChild(b); }
            });
            kerja.innerHTML = '';
          }
          res(true);
        });
      } finally { player.holdAnim('tenang'); }
    }
    /** turn on the spot until the child faces the kiblat */
    async function kiblat(n) {
      const root = player.root, p = player.position, a0 = Math.PI + (n % 2 ? 1 : -1) * (1.3 + (n % 3) * 0.45); player.cameraFocus({ x: p.x, y: p.y + (innerHeight <= 520 ? 0.55 : 1.1), z: p.z - 0.6 }, 5, 0.26, 0); let dir = 0, held = 0, v = 0, still = 0, drag = null, timer = 0; player.holdAnim('pusing');
      for (let k = 1; k <= 24; k++) { root.rotation.y = Math.PI + (a0 - Math.PI) * k / 24; await sleep(16); } player.holdAnim('tenang');
      const up = () => { held = 0; }, keyUp = (e) => { if (/Arrow|Key[AD]/.test(e.code)) dir = 0; }; addEventListener('pointerup', up); addEventListener('keyup', keyUp);
      try {
        return await lapis('<div class="lead">Pusing sehingga kamu menghadap kiblat.</div><div class="sl-baris" aria-live="polite"></div>', (card, res, ov) => {
          const row = ui.el('div', 'ib-row'), mk = (t, d, nama) => { const b = ui.button(t, null, { kind: 'gold' }); b.setAttribute('aria-label', nama); b.onpointerdown = () => { held = d; }; return b; }; row.append(mk('⟲', 1, 'Pusing ke kiri'), batal(res), mk('⟳', -1, 'Pusing ke kanan')); card.appendChild(row); let t = 0, sudah = false;
          ov.onpointerdown = (e) => { if (e.target === ov) drag = e.clientX; }; ov.onpointermove = (e) => { if (drag == null || sudah) return; if (!e.buttons) { drag = null; return; } root.rotation.y += (e.clientX - drag) * 0.012; drag = e.clientX; still = 0; };
          timer = setInterval(() => {
            if (sudah) return; const d = dir || held; v += (d * 2 - v) * 0.2; if (Math.abs(v) < 0.02) v = 0; root.rotation.y += v * 0.033; player.holdAnim(v ? 'pusing' : 'tenang'); const off = Math.abs(wrap(root.rotation.y - Math.PI)); still = !d && off < 0.24 ? still + 0.033 : 0; t += 0.033;
            if (t > 7 && !card.dataset.h) { card.dataset.h = 1; card.querySelector('.sl-baris').innerHTML = '<span>Petunjuk: lihat mihrab di hadapan.</span>'; }
            if (still > 0.35) { sudah = true; const f = root.rotation.y, g = wrap(Math.PI - f); let k = 0; const z = setInterval(() => { k = Math.min(1, k + 0.1); root.rotation.y = f + g * k; if (k === 1) { clearInterval(z); row.remove(); card.querySelector('.sl-baris').innerHTML = `<b>✓ ${esc(syarat('kiblat'))}</b>`; setTimeout(() => res(true), 1600); } }, 16); }
          }, 33);
        }, (e) => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') dir = 1; else if (e.code === 'ArrowRight' || e.code === 'KeyD') dir = -1; });
      } finally { clearInterval(timer); removeEventListener('pointerup', up); removeEventListener('keyup', keyUp); player.holdAnim('tenang'); }
    }

    /** everything before the reward: getting ready, saf, kiblat, niat, what comes next in the rukun, the solat, one question (not after Langkau). false = backed out */
    async function flow(where, nama, niat, rakaat, sunat = false, w = null) {
      const n = state.get('solatSedia') || 0, set = sunat || !SYARAT.length ? [] : (n ? [PERIKSA[n % 4], PERIKSA[(n + 1) % 4]] : PERIKSA).filter((k) => k !== 'waktu' || w);   // the book's list is for solat fardhu
      if (!sunat && !await sedia(w, set.filter((k) => k !== 'kiblat'))) return false;
      if (!await chooseSaf(where, sunat)) return false;
      if (set.includes('kiblat') && !await kiblat(n)) return false;
      if (!sunat && !n && SYARAT.length && await ui.panel({ title: 'Syarat Sah Solat', body: `<div class="sl-senarai">${SYARAT.map((t) => `<div>${esc(t)}</div>`).join('')}</div>`, buttons: [{ label: 'Teruskan', value: true, kind: 'sah' }] }) !== true) return false;
      if (set.length) state.set('solatSedia', n + 1);
      const body = ui.el('div', 'ib-sum', `<div class="ib-badge">${esc(nama)} · ${rakaat} rakaat</div>`); body.appendChild(ui.arab(niat.arab)); if (niat.rumi) body.appendChild(ui.el('div', 'ib-rumi', esc(niat.rumi))); body.appendChild(ui.el('div', 'lead', esc(niat.makna)));
      const go = ui.button('Saya sudah berniat', () => body.parentElement.closePanel(true), { kind: 'sah' }); go.disabled = true; setTimeout(() => { go.disabled = false; }, TIMING.NIAT_HOLD * 1000); body.append(ui.el('div', 'ib-hint', 'Baca niat perlahan-lahan.'), go);
      if (!await ui.panel({ title: COPY.niatTitle, body, buttons: [] })) return false;
      if (!sunat && RUKUN.length > 4) { const seen = state.get('solatRukun') || 0; await ingatRukun(seen); state.set('solatRukun', seen + 1); }
      const akhir = await solat(nama, rakaat, nama === `Solat ${LABEL.subuh}`, sunat);
      if (akhir === 'batal') return false;
      if (!sunat && akhir === 'habis') await askRakaat(nama, rakaat); return true;
    }
    /** what comes next? Chosen from cards in the book's order: the whole list the first time, then four in a row, a different four each prayer */
    async function ingatRukun(kali) {
      const body = ui.el('div', 'ib-flow sl-rukun'), pr = ui.panel({ title: 'Ingat Rukun', body, buttons: [], closable: false }), dari = kali ? 1 + ((kali - 1) * 4) % (RUKUN.length - 4) : 0, giliran = Array.from({ length: kali ? 4 : RUKUN.length }, (_, k) => dari + k); let habis = false; pr.then(() => { habis = true; });
      const ulang = [], tutup = () => body.parentElement?.closePanel(true);
      const tanya = (i, lagi) => new Promise((ok) => {
        const lain = shuffle(RUKUN.map((_, k) => k).filter((k) => k !== i && k !== i - 1)).sort((a, b) => (b > i) - (a > i)).slice(0, 2); let salah = 0;   // steps still to come first, so a card already used is rarely offered
        body.innerHTML = `<div class="ib-tag">Rukun solat · ${i + 1} / ${RUKUN.length}${lagi ? ' · sekali lagi' : ''}</div><div class="sl-jalan">${i ? `<span><b>${i}</b>${esc(RUKUN[i - 1])}</span><i>→</i>` : ''}<span class="kosong"><b>${i + 1}</b>?</span></div><div class="lead">${i ? 'Apa seterusnya?' : 'Apa yang pertama?'}</div>`;
        const row = ui.el('div', 'ib-opts'), kosong = body.querySelector('.kosong'); body.append(row); for (const k of shuffle([i, ...lain])) { const b = ui.el('button', 'ib-opt', `<span>${esc(RUKUN[k])}</span>`); b.onclick = async () => {
          if (k === i) { row.inert = true; b.classList.add('sah'); kosong.classList.add('isi'); kosong.innerHTML = `<b>${i + 1}</b>${esc(RUKUN[i])}`; setTimeout(ok, 750); return; }
          b.classList.add('batal'); b.disabled = true; if (!lagi && !salah++) ulang.push(i); await fikir(row); }; row.appendChild(b); }
        body.appendChild(ui.button('Langkau', () => { tutup(); ok(); }, { kind: 'ghost' }));
      });
      for (const i of giliran) { if (habis) return; await tanya(i); } for (const i of ulang) { if (habis) return; await tanya(i, true); }
      tutup(); await pr;
    }
    async function askRakaat(nama, rakaat) {
      const body = ui.el('div', 'ib-opts'), info = ui.el('div', 'ib-hint'), on = ui.button('Teruskan', () => body.parentElement.closePanel(true), { kind: 'sah' }); on.style.display = 'none'; let done = false;
      const btn = shuffle([2, 3, 4]).map((n) => { const b = ui.el('button', 'ib-opt', `<span>${n} rakaat</span>`); b.n = n; b.onclick = () => { if (done) return; done = true; if (n === rakaat) { b.classList.add('sah'); setTimeout(() => body.parentElement.closePanel(true), 700); } else { b.classList.add('batal'); btn.find((q) => q.n === rakaat).classList.add('sah'); info.textContent = `Jawapan: ${rakaat} rakaat.`; on.style.display = ''; } }; return b; });
      body.append(...btn, info, on); await ui.panel({ title: `Berapa rakaat ${nama}?`, body, buttons: [] });
    }

    // ---- solat sunat Dhuha: after sunrise until Zohor, once a day, mata only, wuduk kept, nothing recorded when missed
    // shortcut: Tarawih, Witir, Raya and Gerhana are in the book data but need an Islamic calendar in the game; add them here when it exists.
    const dhuha = () => { const w = WAKTU[0]; return NIAT_DHUHA && !praying && !target() && clock.hour >= w.clock + w.window / 60 + 28 / 60 && clock.hour < WAKTU[1].clock && state.get('sunat')?.dhuha !== clock.day; };
    for (const [id, at, w, ruang] of tempat()) interact.add({ id: 'sunat_dhuha_' + id, at, radius: ruang ? 2 : 3.2, label: 'Solat Sunat Dhuha', enabled: dhuha, onUse: async () => {
      if (salahRuang(ruang)) return;
      if (!hasWuduk()) { const c = batalCopy(state.get('wudukSebab') || 'default'); return ui.toast(`${c.title}. ${c.body}`, 'batal', 5000); }
      const room = ctx.net?.room; praying = true; clock.pause('solat'); player.freeze(); clearObjective(); let ok = false;
      try { pakai(); ok = await flow(w, 'Solat Sunat Dhuha', { arab: NIAT_DHUHA.arab, makna: NIAT_DHUHA.label }, 2, true) && ctx.net?.room === room; } finally { leaveSaf(); tanggal(); praying = false; clock.resume('solat'); player.unfreeze(); }
      if (!ok) return; const bayar = state.bayarSolat(ownDay(), 'dhuha'); state.set('sunat', { ...state.get('sunat'), dhuha: clock.day }); if (bayar) state.addMata(5, 'sunat'); bus.emit('solat:sunat', { jenis: 'dhuha' }); ui.toast(`Alhamdulillah. Solat Sunat Dhuha selesai.${bayar ? ' +5 mata.' : ''}`, 'sah', 4000);
    } });

    // ---- the solat: the imam leads, the jemaah and the child move a moment later. 'habis' = prayed through, 'langkau' = skipped, 'batal' = taken down (room lost)
    let adegan = null;
    const gerak = (o, s) => { if (o === player) { player.holdAnim(s.anim); player.avatar.play(s.anim, s.blend); } else { o.pose = s.anim; o.avatar.play(s.anim, s.blend); } };
    const diam = (o) => { o.avatar.snap = true; gerak(o, { anim: 'tenang', blend: 0.01 }); };   // upright at once, no movement played through
    async function solat(nama, rakaat, subuh, sendiri) {
      const { S, where } = saf, y = S.y, steps = urutan(rakaat, { subuh, rukun: RUKUN, awal: FARDHU.sunatAbad?.[0], qunut: FARDHU.sunatAbad?.[3] });
      const L = SAF[where].lelaki, di = L.imam ?? [(Math.min(...L.xs) + Math.max(...L.xs)) / 2, Math.min(...L.rows) - 1.8];
      // the masjid has its own imam; the surau borrows one for the length of the prayer
      let imam = where === 'masjid' && !sendiri ? npcs.imam : null; if (sendiri && npcs.imam) npcs.imam.hidden = true;   // he would stand in front as if leading
      const asalImam = imam?.avatar.look;   // taken before dressing him
      if (imam) { imam.root.position.set(di[0], L.y, di[1]); imam.setFace(Math.PI); solatLook(imam.avatar); }
      else if (!sendiri) { imam = ahli('imam_solat', di, L.y, false, 0); const a = imam.avatar; a.applyLook({ ...a.look, age: 'dewasa', headwear: 'kopiah', headwear_color: 0xffffff, baju: 0xf2ece0, seluar: 0xf2ece0 }); }
      const ikut = [player, ...jemaah.filter((n) => n !== imam)];
      const ov = ui.el('div', 'sl-saf'), card = ui.el('div', 'sl-hint sl-solat', `<div class="sl-tajuk">${esc(nama)}</div><div class="lead">Rakaat <b>1</b> / ${rakaat}</div><div class="sl-gerak" aria-live="polite"></div>`), rak = card.querySelector('b'), teks2 = card.querySelector('.sl-gerak');
      ov.appendChild(card);
      const hasil = await new Promise((res) => {
        const tombol = ui.button('Langkau', () => res('langkau'), { kind: 'gold' }); card.appendChild(tombol);
        // Escape skips; no other key reaches the game meanwhile (an emote in sujud, the phone)
        const keyFn = (e) => { if (document.querySelector('.modal-back')) return; e.stopImmediatePropagation(); if (e.code === 'Escape' && !e.repeat) res('langkau'); };
        addEventListener('keydown', keyFn, true); ui.hud(false); ui.block(true); document.getElementById('ui').appendChild(ov);
        turun = () => res('batal');
        const masa = steps.reduce((a, s) => (a.push(a.at(-1) + s.sec), a), [0]), tamat = masa.at(-1), kira = (t) => { let i = -1; while (i + 1 < steps.length && t >= masa[i + 1]) i++; return i; };
        let t = -0.8, iImam = -1, iIkut = -1;   // a moment standing still first
        adegan = {
          tick(dt) {
            t += Math.min(dt, 0.05);   // a slow or hidden tab waits; movements are never run through fast
            const a = kira(t), b = kira(t - IKUT);
            if (imam && a !== iImam && a >= 0) gerak(imam, steps[iImam = a]);
            if (b !== iIkut && b >= 0) { iIkut = b; const s = steps[b]; ikut.forEach((o) => gerak(o, s)); rak.textContent = s.r; teks2.textContent = s.label ?? ''; }
            player.avatar.fig.position.y = y - player.position.y;   // on top of the carpet, not in it
            kamera(t);
            if (t - IKUT > tamat + 0.6) res('habis');
          },
          off() { removeEventListener('keydown', keyFn, true); ov.remove(); ui.block(false); ui.hud(true); turun = null; adegan = null; },
        };
        // from behind and to one side, drifting slowly, never outside the saf's room. With the imam in sight (not through the women's curtain) the view reaches to him
        const p = player.position, nampak = !!imam && !(where === 'masjid' && saf.girl) && Math.abs(di[0] - p.x) < 5, tengah = (Math.min(...S.xs) + Math.max(...S.xs)) / 2, sisi = nampak ? (p.x > di[0] - 0.1 ? 1 : -1) : (p.x > tengah + 0.1 ? -1 : 1);   // the imam beyond the child, or the room beyond
        const x0 = Math.min(...S.xs) - 1.1, x1 = Math.max(...S.xs) + 1.4, z1 = Math.max(...S.rows) + 2.6, pitch = nampak ? 0.56 : 0.54;   // high enough to look over the neighbour to the child
        const T = nampak ? { x: p.x * 0.65 + di[0] * 0.35, y: y + 0.5, z: p.z - 1 } : { x: p.x, y: y + 0.45, z: p.z - 0.25 };
        function kamera(t2) {
          const yaw = sisi * (0.52 + 0.06 * Math.sin(t2 * 0.11)), sz = Math.abs(Math.sin(yaw)) * Math.cos(pitch), cz = Math.cos(yaw) * Math.cos(pitch), mahu = (innerHeight <= 520 ? 3.5 : 4.1) - (nampak ? 0 : 0.5);
          player.cameraFocus(T, Math.max(2.8, Math.min(mahu, (sisi > 0 ? x1 - T.x : T.x - x0) / sz, (z1 - T.z) / cz)), pitch, yaw);
        }
        kamera(0);
      });
      adegan?.off();
      ikut.forEach((o) => diam(o)); if (imam) diam(imam); if (npcs.imam) npcs.imam.hidden = false; player.avatar.fig.position.y = 0;
      if (asalImam) { imam.avatar.applyLook(asalImam); imam.root.position.set(di[0], L.y - 0.085, di[1]); imam.setFace(0); }
      return hasil;
    }

    // ── the people of the masjid (standing; they pray only in the saf, with the child) ──
    const npcs = {};
    function spawnNpcs() {
      if (npcs.done || !ctx.world.npc) return;
      const L = SAF.masjid.lelaki, lantai = L.y - 0.085, di = L.imam, tepi = [Math.min(...L.xs) - 2, L.rows[1]];   // the imam at his place, the bilal at the side of the hall
      const mk = (id, at, name, role, look, lines) => {
        try { const n = npcs[id] = ctx.world.npc({ id, at, face: 0, name, role, look }); n.avatar.applyLook({ ...n.avatar.look, kaki: true }); n.pose = 'tenang'; n.root.position.y = lantai; } catch (e) { console.warn('[solat] npc', id, e); return; }
        interact.add({ id: 'npc_' + id, at, radius: 2.4, label: `Bual dengan ${name.split(' ')[0]} ${name.split(' ')[1] || ''}`.trim(), onUse: () => ui.dialog(lines()) });
      };
      mk('imam', di, 'Imam Haji Rahman', 'imam', { baju: 0xf2ece0, seluar: 0xf2ece0, kopiah: 0xffffff },
        () => [{ ...D.imam_greet, voice: 'imam_greet' }, { ...D.imam_waktu, voice: 'imam_waktu' }]);
      mk('bilal', tepi, 'Pak Bilal Osman', 'bilal', { baju: 0x186a72, seluar: 0x24324a, kopiah: 0x16202f },
        () => { const t = target(); return [t ? (hasWuduk() ? { ...D.bilal_talk_open, voice: 'bilal_talk_open' } : { ...D.bilal_noWuduk, voice: 'bilal_noWuduk' }) : { ...D.bilal_talk, voice: 'bilal_talk' }]; });
      npcs.done = true;
    }

    const otherDays = () => { owed = null; for (const k in pausedSec) delete pausedSec[k]; clearObjective(); refresh(); showObjective(); };   // in or out of a shared room: another clock, another record
    bus.on('net:joined', otherDays); bus.on('net:alone', otherDays);
    refresh(); spawnNpcs();
    bus.on('game:start', () => { spawnNpcs(); const w = clock.openWindow(); if (w && !prayed(w.waktu.id)) showObjective(); });
    let acc = 0;
    ctx.__solatUpdate = (dt) => {
      adegan?.tick(dt);
      const w = clock.openWindow();
      if (w && clock.paused && !ctx.rumah?.sleeping) pausedSec[w.waktu.id] = (pausedSec[w.waktu.id] || 0) + dt;
      if (owed && !clock.paused) { owed.left -= dt; if (owed.left <= 0) { const o = owed.waktu; owed = null; missed(o); } }
      if (!npcs.done && (acc += dt) > 1) { acc = 0; spawnNpcs(); }
    };
    ctx.solat = { target, pray, owed: () => owed };
    ctx.telefon?.register?.({ id: 'solat', label: 'Solat', icon: 'img/app_solat.webp', order: 21, open: async () => {
      const r = rec();
      const rows = WAKTU.map((w) => `<div class="ib-opt ${['awal', 'lewat'].includes(r[w.id]) ? 'sah' : r[w.id] === 'tertinggal' ? 'batal' : ''}" style="pointer-events:none"><span class="n">${w.rakaat}</span>${esc(w.label)} <span class="small" style="margin-left:auto">${{ awal: 'tepat waktu', lewat: 'lewat', tertinggal: 'terlepas' }[r[w.id]] || 'belum'}</span></div>`).join('');
      await ui.panel({ title: `Rekod Solat · Hari ${clock.day}`, body: `<div class="ib-opts">${rows}</div><p class="small">Rekod kehadiran di masjid dalam permainan sahaja.</p>`, buttons: [{ label: 'Tutup', value: true, kind: 'ghost' }] });
    } });
  },
  update(dt, ctx) { ctx.__solatUpdate?.(dt); },
};
