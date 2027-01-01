// Games around the village: congkak at the Balai Raya, fishing off the jetty, and the bicycle race.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from './kit.js';
import { kira } from './bersama.js';
import { baru, boleh, main as sow, pilih, tamat } from './congkak-logik.js';
import { buildVehicle, SEAT, box, paint } from '../world/vehicles.js';
import { lit } from '../world/mats.js';
import { joran } from '../avatar/pose-kerja.js';
import { pandu } from '../features/kenderaan.js';
const { sin, cos, abs, hypot, min, max, PI, atan2, floor } = Math, sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// ---- congkak: a real board on the table of the Balai Raya; the child sits on the south side, Pak Long opposite
const AT = [15.4, 0.7, 10], SEEDC = [0xffd25e, 0xff8fb8, 0x8fd6ff, 0xa6e08a, 0xfff6e0], RIM = 0.126;
/** centre of hole i on the board: my houses 0..6 run right to left in front of me, 7 is my store (left), 8..14 theirs, 15 their store */
const lubang = (i) => (i === 7 ? [-0.66, 0] : i === 15 ? [0.66, 0] : i < 7 ? [0.48 - i * 0.16, 0.1] : [-0.48 + (i - 8) * 0.16, -0.1]);
/** how seed k lies in a hole */
const susun = (i, k, out) => { const st = i % 8 === 7, [x, z] = lubang(i), n = st ? 9 : 6, l = floor(k / n), a = k * 2.4 + i + l, r = (k % n ? (st ? 0.05 : 0.036) : 0.012) * (1 - l * 0.1); return out.set(AT[0] + x + cos(a) * r * (st ? 0.8 : 1), AT[1] + RIM + 0.012 + l * 0.026, AT[2] + z + sin(a) * r * (st ? 1.7 : 1)); };
export function papanCongkak() {
  const W = 0x8a4f28, L = 0xa8683a, D = 0x4a2a12, disc = (r, x, z, c, y, k = 1) => paint(new THREE.CircleGeometry(r, 20).rotateX(-PI / 2).scale(1, 1, k).translate(x, y, z), c), ring = (r, x, z, k = 1) => paint(new THREE.TorusGeometry(r, 0.008, 6, 22).rotateX(PI / 2).scale(1, 1, k).translate(x, RIM, z), L);
  const g = [box(1.36, 0.1, 0.42, W, 0, 0.075, 0), box(1.3, 0.03, 0.34, 0x6d3c1c, 0, 0.015, 0)]; for (const s of [-1, 1]) g.push(paint(new THREE.CylinderGeometry(0.21, 0.17, 0.1, 24).translate(s * 0.68, 0.075, 0), W), paint(new THREE.SphereGeometry(0.035, 8, 6).translate(s * 0.9, 0.09, 0), L));
  for (let i = 0; i < 16; i++) { const [x, z] = lubang(i), st = i % 8 === 7; g.push(disc(st ? 0.088 : 0.066, x, z, D, RIM + 0.0012, st ? 1.7 : 1), ring(st ? 0.09 : 0.068, x, z, st ? 1.7 : 1)); }
  return mergeGeometries(g.map((q) => (q.index ? q.toNonIndexed() : q)));
}
/** the seeds of a fresh game, for when nobody plays */
export function bijiCongkak() { const v = new THREE.Vector3(), g = []; for (let i = 0; i < 16; i++) if (i % 8 !== 7) for (let k = 0; k < 5; k++) { susun(i, k, v); g.push(paint(new THREE.SphereGeometry(0.0175, 6, 5).translate(v.x - AT[0], v.y - AT[1], v.z - AT[2]), SEEDC[(k + i) % 5])); } return mergeGeometries(g); }
/** a cartoon hand with its sleeve; the origin is just under the fingertips and the arm runs back towards +z */
function tangan(skin, baju) {
  const S = (r, x, y, z, k = [1, 1, 1], c = skin) => paint(new THREE.SphereGeometry(r, 12, 9).scale(...k).translate(x, y, z), c), g = [S(0.05, 0, 0.072, 0.055, [0.95, 0.72, 1.1])]; for (const [x, z, l] of [[-0.033, 0.012, 1.5], [-0.011, 0.002, 1.75], [0.012, 0.002, 1.75], [0.034, 0.014, 1.45]]) g.push(S(0.0145, x, 0.042, z, [0.95, l, 1])); g.push(S(0.017, 0.044, 0.044, 0.045, [0.9, 1.5, 1]));
  const tube = (r1, r2, a, b, c) => { const h = hypot(b[1] - a[1], b[2] - a[2]), q = new THREE.CylinderGeometry(r2, r1, h, 14).translate(0, h / 2, 0).rotateX(atan2(b[2] - a[2], b[1] - a[1])); return paint(q.translate(...a), c); };
  g.push(tube(0.031, 0.034, [0, 0.082, 0.085], [0, 0.15, 0.2], skin), tube(0.046, 0.054, [0, 0.128, 0.165], [0, 0.62, 1.0], baju), tube(0.054, 0.052, [0, 0.122, 0.155], [0, 0.137, 0.18], 0xf6f1e4)); return mergeGeometries(g.map((q) => (q.index ? q.toNonIndexed() : q)));
}
export const congkak = {
  id: 'congkak', nama: 'Congkak', ikon: '🥥', cara: ['Pilih satu lubang di baris bawah. Biji ditabur satu-satu ikut arah jam. Habis di rumah kamu, main lagi! Siapa paling banyak biji, menang.'],
  async main(ctx, lv, g) {
    const { ui, audio, player, world, scene } = ctx, layer = ui.el('div', 'ck'), say = ui.el('div', 'ck-say'), cells = [], up = new THREE.Vector3(), [ax, ay, az] = AT; g.box.prepend(layer); g.box.appendChild(say); g.tip(''); player.freeze(); ui.hud(false);
    // both players on their stools
    const pl = world.getNpc('karim'), old = pl && [pl.root.position.x, pl.root.position.z, pl.root.rotation.y]; player.teleport(ax, az + 0.9, PI); player.setSeated('congkak'); player.avatar.fig.position.y = 0.03;
    // with a friend, Pak Long steps aside. Both games show their own child on the south side, so each sends the far stool as its position
    const mp = g.mp, dia = mp?.ids.find((q) => q !== mp.me), lawan = mp ? mp.nama(dia) : 'Pak Long', duduk = mp ? null : pl;
    if (mp) { const l = ctx.net.peers.get(dia)?.look ?? {}; mp.kawanAv = { look: ctx.kedai.lookFor(l.gender === 'P' ? 'perempuan' : 'lelaki', l) }; mp.samar(() => ({ x: ax, z: az - 0.9, r: 0, a: 'sit' })); if (pl) { pl.stop(); pl.root.position.set(ax + 1.9, pl.root.position.y, az - 1.7); pl.setFace(-0.8); } }
    else if (pl) { pl.stop(); pl.root.position.set(ax, pl.root.position.y, az - 0.9); pl.setFace(0); pl.pose = 'congkak'; pl.avatar.P.main = { k: 0, side: 1, up: 0, x: 0, y: 0.6, z: 0.4 }; }
    const n0 = [4, 5, 7][lv], N = n0 * 14, seeds = [], isi = Array.from({ length: 16 }, () => []), v = new THREE.Vector3(), m4 = new THREE.Matrix4(), geo = new THREE.SphereGeometry(0.0175, 9, 7), mat = new THREE.MeshLambertMaterial({ emissive: 0x3a3a3a }), biji = new THREE.InstancedMesh(geo, mat, N), col = new THREE.Color(); biji.frustumCulled = false; biji.castShadow = false; scene.add(biji);
    let id = 0; for (let i = 0; i < 16; i++) if (i % 8 !== 7) for (let k = 0; k < n0; k++) { susun(i, k, v); seeds.push({ x: v.x, y: v.y, z: v.z, t: 1 }); biji.setColorAt(id, col.setHex(SEEDC[(k + i) % 5])); isi[i].push(id++); }
    const skinOf = (av, d) => new THREE.Color(av?.look.skin ?? d).getHex(), bajuOf = (av, d) => new THREE.Color(av?.look.baju ?? d).getHex(), arm = [[player.avatar, 0xf4efe4], [mp ? mp.kawanAv : pl?.avatar, 0x6b8e5a]].map(([av, d], s) => { const m = new THREE.Mesh(tangan(skinOf(av, 0xd9a07a), bajuOf(av, d)), lit()); m.visible = false; scene.add(m); return { m, x: ax + (s ? -0.2 : 0.2), y: ay + 0.5, z: az + (s ? -0.75 : 0.75), tx: 0, ty: 0, tz: 0, hold: [] }; });
    const rehat = (s) => { const q = arm[s]; q.tx = ax + (s ? -0.3 : 0.3); q.ty = ay + 0.42; q.tz = az + (s ? -0.8 : 0.8); }; rehat(0); rehat(1); if (ctx.mainan.biji) ctx.mainan.biji.visible = false;
    g.onEnd(() => { ctx.shot = null; ui.hud(true); if (ctx.mainan.biji) ctx.mainan.biji.visible = true; biji.removeFromParent(); biji.dispose(); geo.dispose(); mat.dispose(); for (const q of arm) { q.m.removeFromParent(); q.m.geometry.dispose(); } player.avatar.root.visible = true; player.avatar.fig.position.y = 0; player.setSeated(false); player.unfreeze(); if (pl) { pl.pose = null; pl.avatar.P.main = null; pl.root.position.x = old[0]; pl.root.position.z = old[1]; pl.setFace(old[2]); } });
    // camera: a look at both players, then down over the board from the child's eyes
    let dekat = 0, mau = 0, rate = 1.1; const A = new THREE.Vector3(), B = new THREE.Vector3(); ctx.shot = (dt, cam) => { dekat = clamp(dekat + Math.sign(mau - dekat) * min(abs(mau - dekat), dt * rate), 0, 1); const k = sm(dekat), a = innerWidth / innerHeight, d = max(0.96, 1.86 / (1.155 * a)); A.set(ax + 2.3, ay + 1.25, az + 1.5).lerp(B.set(ax, ay + 0.1 + d * 0.86, az + 0.03 + d * 0.5), k); cam.position.copy(A); cam.lookAt(ax, ay + 0.35 - 0.24 * k, az + 0.02 * k); player.avatar.root.visible = k < 0.4; layer.style.opacity = k > 0.97 ? 1 : 0; for (const q of arm) q.m.visible = k > 0.6; if (k > 0.9) letak(cam); };
    let h = baru(n0), turn = 0, tap = null, lama = '';
    for (let i = 0; i < 16; i++) { const st = i % 8 === 7, c = ui.el(st ? 'div' : 'button', st ? 'rumah' : '', '<em></em>'); if (!st) { c.onclick = () => tap?.(i); c.onpointerenter = c.onfocus = () => kesan(i); c.onpointerleave = c.onblur = () => kesan(-1); } cells.push(c); layer.appendChild(c); }
    /** show where the last seed of a house would land */
    function kesan(i) { let at = -1; if (i >= 0 && tap && h[i]) { at = i; for (let n = h[i]; n; ) { at = (at + 1) % 16; if (at !== 15) n--; } } cells.forEach((c, k) => c.classList.toggle('kesan', k === at)); }
    function letak(cam) { const key = `${innerWidth}x${innerHeight}`; if (key === lama && dekat === 1) return; lama = dekat === 1 ? key : ''; cam.updateMatrixWorld(); const R = 0.16, px = (x, y, z) => { up.set(ax + x, ay + y, az + z).project(cam); return [(up.x + 1) / 2 * innerWidth, (1 - up.y) / 2 * innerHeight]; }; cells.forEach((c, i) => { const [x, z] = lubang(i), a = px(x, RIM, z), b = px(x + R, RIM, z), w = b[0] - a[0], st = i % 8 === 7; Object.assign(c.style, { left: a[0] + 'px', top: a[1] + 'px', width: w * (st ? 1.1 : 0.98) + 'px', height: w * (st ? 1.7 : 1) + 'px' }); }); }
    const draw = (q, at = -1) => { q.forEach((n, i) => { const c = cells[i], st = i % 8 === 7; if (c.n !== n) { c.n = n; c.firstChild.textContent = n; } c.classList.toggle('kini', i === at); if (!st) { const can = !!tap && i < 7 && n > 0; c.classList.toggle('boleh', can); c.disabled = !can; c.setAttribute('aria-label', `Lubang ${i % 8 + 1}, ${n} biji`); } }); g.score(`<span>Kamu</span><b>${q[7]} - ${q[15]}</b><span>${ui.esc(lawan)}</span>`); };
    /** a seed flies from where it is to a place in a hole */
    const jatuh = (k, i, n) => { const s = seeds[k]; susun(i, n, v); Object.assign(s, { t: 0, ax: s.x, ay: s.y, az: s.z, bx: v.x, by: v.y, bz: v.z }); };
    g.tick((dt) => {
      const kl = 1 - Math.exp(-dt * laju); for (const q of arm) { q.x += (q.tx - q.x) * kl; q.y += (q.ty - q.y) * kl; q.z += (q.tz - q.z) * kl; q.m.position.set(q.x, q.y, q.z); const w0 = q === arm[1] ? -1 : 1; q.m.rotation.y = atan2(ax + 0.24 * w0 - q.x, az + 0.95 * w0 - q.z); q.hold.forEach((k, i) => { const s = seeds[k], a = i * 2.4, r = 0.008 + 0.0045 * Math.sqrt(i), e = 1 - Math.exp(-dt * 26), w = q === arm[1] ? -1 : 1; s.x += (q.x + cos(a) * r - s.x) * e; s.y += (q.y + 0.026 + (i % 3) * 0.008 - s.y) * e; s.z += (q.z + w * 0.03 + sin(a) * r - s.z) * e; }); }
      seeds.forEach((s, k) => { if (s.t < 1) { s.t = min(1, s.t + dt / 0.17); const e = s.t; s.x = s.ax + (s.bx - s.ax) * e; s.z = s.az + (s.bz - s.az) * e; s.y = s.ay + (s.by - s.ay) * e * e; } biji.setMatrixAt(k, m4.makeTranslation(s.x, s.y, s.z)); }); biji.instanceMatrix.needsUpdate = true;
      if (duduk) { duduk.avatar.P.main.x = 0; duduk.root.rotation.y = 0; }
    });
    let laju = 10; const ke = (q, i, y) => { const [x, z] = lubang(i); q.tx = ax + x; q.ty = ay + y; q.tz = az + z; };
    // with a friend only the chosen house travels (0..6 as its owner sees it; -1 = the turn passed). Move number k is the same in both games.
    const kami = [], mereka = [], detik = () => performance.now() / 1000, luput = [0, 0]; let k = 0, had = 0, sunyi = 0, mati = false;
    const bil = () => { let c = 0; while (kami[c] !== undefined || mereka[c] !== undefined) c++; return c; }, hantar = (v) => { kami[k] = v; mp.n = bil(); mp.kirim('gerak', { n: k, v: [v] }); };
    if (mp) {
      turn = mp.host ? 0 : 1;
      mp.terima = (from, d) => { if (!Number.isInteger(d.n)) return; if (d.k === 'gerak' && kami[d.n] === undefined && mereka[d.n] === undefined) { mereka[d.n] = d.v?.[0]; mp.n = bil(); } else if (d.k === 'skor' && kami[d.n] !== undefined) mp.kirim('gerak', { n: d.n, v: [kami[d.n]] }); }; // they are behind: send it again
      mp.tik((t) => { if (had && t > had && kami[k] === undefined) hantar(-1); else if (had && had - t < 10) say.textContent = `Giliran kamu. Tinggal ${Math.ceil(had - t)} saat.`; if (sunyi && t > sunyi) mati = true; });
      if (!await kira(ctx, g)) return null;
    } else await g.wait(0.9);
    mau = 1; await g.until(() => dekat >= 1); draw(h);
    while (!tamat(h) && !g.over) {
      if (!boleh(h, turn).length) { turn = 1 - turn; continue; } let i; laju = 7; rehat(1 - turn);
      if (mp) {
        if (turn === 0) { say.textContent = 'Giliran kamu. Pilih lubang di bawah.'; had = detik() + 45; tap = (j) => { if (j < 7 && h[j] && kami[k] === undefined) hantar(j); }; draw(h); await g.until(() => kami[k] !== undefined || mp.sorang); tap = null; had = 0; kesan(-1); i = kami[k]; }
        else { say.textContent = `${lawan} sedang berfikir...`; draw(h); sunyi = detik() + 120; await g.until(() => { const v = mereka[k]; if (v !== undefined) { if (v === -1 || (Number.isInteger(v) && v >= 0 && v < 7 && h[v + 8])) return true; delete mereka[k]; } return mp.sorang || mati; }); sunyi = 0; i = mereka[k]; }
        if (g.over) break; if (i === undefined) break; k++;
        if (i < 0) { if (++luput[turn] >= 2) break; g.big('Giliran lepas'); turn = 1 - turn; await g.wait(0.6); continue; }
        luput[turn] = 0; if (turn) i += 8;
      } else if (turn === 0) { say.textContent = 'Giliran kamu. Pilih lubang di bawah.'; const p = new Promise((r) => { tap = (k) => { if (k < 7 && h[k]) r(k); }; }); draw(h); i = await Promise.race([p, g.until(() => false)]); tap = null; kesan(-1); if (g.over) break; } else { say.textContent = 'Pak Long sedang berfikir...'; draw(h); const c = boleh(h, 1); for (const k of [c[0], c[c.length - 1]]) { ke(arm[1], k, 0.32); await g.wait(0.45); } i = pilih(h, 1, lv); }
      const steps = [], r = sow(h, i, turn, (q, at) => steps.push([q.slice(), at])), pace = clamp(7 / steps.length, 0.09, 0.26), q = arm[turn]; say.textContent = turn ? `${lawan} menabur biji...` : 'Kamu menabur biji...'; laju = 5.2 / pace;
      for (const [b, at] of steps) {
        const ambil = b[at] === 0 || b.some((n, k) => n < isi[k].length); ke(q, at, ambil ? RIM + 0.015 : RIM + 0.075); await g.wait(pace * (ambil ? 1.3 : 0.72)); if (g.over) return null;
        for (let k = 0; k < 16; k++) while (isi[k].length > b[k]) { const z = isi[k].pop(); seeds[z].t = 1; q.hold.push(z); } for (let k = 0; k < 16; k++) while (isi[k].length < b[k] && q.hold.length) { const z = q.hold.pop(); jatuh(z, k, isi[k].length); isi[k].push(z); }
        if (ambil) q.ty = ay + RIM + 0.1; draw(b, at); audio.sfx(ambil ? 'pilih' : 'klik', ambil ? 0.05 : 0.06); await g.wait(pace * (ambil ? 0.7 : 0.28)); if (g.over) return null;
      }
      h = r.h; draw(h); if (r.lagi && !tamat(h)) { g.big(turn ? `${lawan} main lagi` : 'Main lagi!', turn ? '' : 'emas'); if (!turn) audio.sfx('betul', 0.06); await g.wait(0.6); } else turn = 1 - turn;
    }
    if (g.over) return null; const d = h[7] - h[15], awal = !!mp && !tamat(h) && Math.max(...luput) < 2; rehat(0); rehat(1); say.textContent = awal ? 'Kawan sudah keluar. Terima kasih kerana bermain!' : d > 0 ? 'Kamu menang!' : d < 0 ? `${lawan} menang. Seronok bermain!` : 'Seri!'; await g.wait(0.9); rate = 0.8; mau = 0; await g.until(() => dekat <= 0.3); if (d > 0 && !awal) { player.setSeated(false); player.emote('sorak', 2); world.fx.confetti({ x: ax, y: ay, z: az }); } if (duduk) duduk.pose = d < 0 ? 'sorak' : 'clap'; await g.wait(1.4);
    const hasil = { skor: d, teks: `${h[7]} - ${h[15]} biji`, bintang: d >= 10 ? 3 : d > 0 ? 2 : d > -12 ? 1 : 0 };
    if (!mp) return hasil;
    if (awal) return { ...hasil, bintang: 0, awal, senarai: ['Permainan tamat awal. Terima kasih kerana bermain!'] };
    return { ...hasil, senarai: [d > 0 ? 'Kamu menang!' : d < 0 ? `${lawan} menang. Seronok bermain!` : 'Seri! Hebat berdua.'] };
  },
};

// ---- fishing
const IKAN = [['Puyu', 0.55, 0.5, 0x7a8a4a, 0xc9b46a], ['Tilapia', 0.75, 0.62, 0xd98a7a, 0xf3d6c4], ['Keli', 0.95, 0.72, 0x4a4a52, 0xb9b2a6], ['Patin', 1.15, 0.85, 0x5f7f9a, 0xe6eef2], ['Toman', 1.45, 1, 0x2f5a44, 0xd9e0b8]];
/** a fish about 0.5 m long at size 1, nose towards +z */
function ikan3d(c, perut) {
  const g = [paint(new THREE.SphereGeometry(0.5, 14, 10).scale(0.17, 0.27, 0.5), c), paint(new THREE.SphereGeometry(0.5, 12, 8).scale(0.15, 0.2, 0.44).translate(0, -0.035, 0.02), perut)], sirip = (pts, x = 0.012) => { const q = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: x, bevelEnabled: false }).rotateY(-PI / 2).translate(x / 2, 0, 0); g.push(paint(q, c)); };
  sirip([[-0.2, 0], [-0.4, 0.14], [-0.36, 0], [-0.4, -0.14]]); sirip([[0.1, 0.11], [-0.02, 0.2], [-0.14, 0.17], [-0.12, 0.09]]); sirip([[0.02, -0.1], [-0.08, -0.18], [-0.11, -0.08]]);
  for (const s of [-1, 1]) g.push(paint(new THREE.SphereGeometry(0.026, 8, 6).translate(s * 0.058, 0.035, 0.17), 0xffffff), paint(new THREE.SphereGeometry(0.014, 6, 5).translate(s * 0.078, 0.036, 0.176), 0x15181f)); return mergeGeometries(g.map((q) => { const n = q.index ? q.toNonIndexed() : q; n.deleteAttribute('uv'); return n; }));
}
export const memancing = {
  id: 'memancing', nama: 'Memancing', ikon: '🎣', cara: ['Bila pelampung tenggelam, tekan Space atau klik. Kemudian tahan untuk naikkan kotak hijau dan kekalkan ikan di dalamnya.', 'Bila pelampung tenggelam, tekan TARIK. Kemudian tahan untuk naikkan kotak hijau dan kekalkan ikan di dalamnya.'],
  async main(ctx, lv, g) {
    const { player, ui, audio, scene, world } = ctx, [jx, jz] = [-106.6, 62], fx = jx - 5.2, AIR = 0.12, kawal = player.avatar.P.main = { k: 0, tarik: 0, gulung: 0, side: 1, up: 0, x: 0, y: 0.6, z: 0.4 }, sudut = () => player.cameraFocus({ x: jx - 1.6, y: 1.0, z: jz }, 5.4, 0.3, PI / 2 - 0.55); ui.hud(false); player.freeze(); player.teleport(jx, jz, -PI / 2); player.holdAnim('joran'); sudut(); player.snap();
    const M = (c, o) => new THREE.MeshLambertMaterial({ color: c, ...o }), own = [], add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); own.push(m); scene.add(m); return m; };
    g.onEnd(() => { ui.hud(true); player.unfreeze(); player.avatar.P.main = null; for (const o of [...own, line]) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } });
    // the rod bends: every ring of the pole moves by (height / length) squared
    const LEN = 2.4, poleG = mergeGeometries([paint(new THREE.CylinderGeometry(0.007, 0.022, LEN, 6, 12).translate(0, LEN / 2, 0), 0x8a5a33), paint(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 8).translate(0, 0.02, 0), 0x24324a), paint(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12).rotateX(PI / 2).translate(-0.065, 0.2, 0), 0xe0a03c), paint(new THREE.BoxGeometry(0.02, 0.1, 0.02).translate(-0.065, 0.24, 0.045), 0x24324a)].map((q) => q.toNonIndexed())), rest = poleG.attributes.position.array.slice(), rod = add(poleG, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); rod.castShadow = true;
    const bob = add(mergeGeometries([paint(new THREE.SphereGeometry(0.1, 12, 8), 0xffffff), paint(new THREE.SphereGeometry(0.103, 12, 6, 0, 6.3, 0, 1.55), 0xe8453c), paint(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 5).translate(0, 0.15, 0), 0xe8453c)]), new THREE.MeshLambertMaterial({ vertexColors: true }));
    const NL = 14, line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(NL * 3), 3)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })); line.frustumCulled = false; scene.add(line);
    const ringG = new THREE.RingGeometry(0.86, 1, 28).rotateX(-PI / 2), riak = Array.from({ length: 5 }, () => { const m = add(ringG, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); m.t = 9; m.position.y = AIR + 0.01; m.renderOrder = 3; return m; }); let ri = 0; const beriak = (x, z, s = 0.9) => { const m = riak[ri++ % 5]; m.t = 0; m.s = s; m.position.x = x; m.position.z = z; };
    const bayang = add(new THREE.CircleGeometry(0.5, 18).rotateX(-PI / 2).scale(0.36, 1, 1), new THREE.MeshBasicMaterial({ color: 0x0c2f45, transparent: true, opacity: 0, depthWrite: false })); bayang.position.set(fx - 3, AIR + 0.006, jz + 2); bayang.renderOrder = 2;
    const btn = g.button('TARIK', 'tengah emas'); let held = false, pressed = false, t = 0, dip = 0, pull = 0, side = 0, lawan = false, udara = 0, detik = 0, tegang = 0, tilt = 0.85, nafas = 0; const dn = () => { held = pressed = true; }, up = () => { held = false; };
    const layer = ui.el('div', 'mg-layer'); layer.style.cursor = 'pointer'; g.box.prepend(layer); for (const e of [btn, layer]) { e.onpointerdown = (q) => { q.preventDefault(); dn(); }; e.onpointerup = e.onpointercancel = e.onpointerleave = up; } g.onKey = (c, on) => { if (c === 'Space' || c === 'KeyE') (on ? dn : up)(); };
    const P = line.geometry.attributes.position, tip = new THREE.Vector3(), B = bob.position, hook = { x: fx, y: AIR, z: jz }; B.set(jx - 1, 1, jz); let bend = 0; const L = { x: 0, y: 0 }; // L: the fish's shadow wants to be here
    let bx = fx - 3, bz = jz + 2;
    g.tick((dt) => {
      t += dt; const s = kawal, e = (r) => 1 - Math.exp(-dt * r); tegang += ((lawan ? (held ? 1 : 0.45) : 0) - tegang) * e(9); s.tarik += (tegang - s.tarik) * e(8); if (lawan && held) { s.gulung += dt * 1.6; detik += dt; if (detik > 0.13) { detik = 0; audio.sfx('klik', 0.025); } }
      const back = sm(s.k / 0.45) * (1 - sm((s.k - 0.5) / 0.2)); tilt += ((s.k > 0 && s.k < 1 ? 0.85 - back * 1.35 + sm((s.k - 0.5) / 0.15) * (1 - sm((s.k - 0.7) / 0.3)) * 0.4 : 0.85 - tegang * 0.45 + dip * 0.08) - tilt) * e(s.k > 0 && s.k < 1 ? 22 : 8);
      bend += ((lawan ? 0.55 + tegang * 0.45 + sin(t * 11) * 0.05 : dip * 0.3 + back * -0.3) - bend) * e(10); rod.position.set(jx - joran.z, joran.y, jz); rod.rotation.z = tilt; const a = poleG.attributes.position; for (let i = 0; i < a.count; i++) { const y = rest[i * 3 + 1], k = (y / LEN) ** 2; a.array[i * 3] = rest[i * 3] - bend * k; a.array[i * 3 + 1] = y - bend * bend * 0.4 * k; } a.needsUpdate = true; tip.set(-bend, LEN - bend * bend * 0.4, 0).applyAxisAngle(Z1, tilt).add(rod.position);
      if (udara <= 0 && !g.naik) { const k = e(lawan ? 7 : 12); hook.x = fx + (jx - 1.6 - fx) * pull; hook.z = jz + side; B.x += (hook.x - B.x) * k; B.z += (hook.z + sin(t * 0.7) * 0.1 * (lawan ? 0 : 1) - B.z) * k; B.y += (AIR + 0.03 + sin(t * 2.2) * 0.02 - dip * 0.24 - B.y) * e(18); bob.rotation.z = sin(t * 1.7) * 0.12 + (lawan ? 0.5 : 0); if ((nafas += dt * (lawan ? 3 : 0.55)) > 1) { nafas = 0; beriak(B.x, B.z, lawan ? 1.1 : 0.6); } }
      const sag = lawan ? 0.02 : 0.35 * (1 - min(1, dip)) * min(1, hypot(B.x - tip.x, B.y - tip.y) / 3); for (let i = 0; i < NL; i++) { const k = i / (NL - 1); P.setXYZ(i, tip.x + (B.x - tip.x) * k, tip.y + (B.y + 0.1 - tip.y) * k - sin(PI * k) * sag, tip.z + (B.z - tip.z) * k); } P.needsUpdate = true;
      for (const m of riak) { m.t += dt; const k = m.t / 1.3; m.visible = k < 1; if (k < 1) { const z = 0.08 + m.s * k; m.scale.set(z, 1, z); m.material.opacity = 0.55 * (1 - k); } }
      const px = bayang.position.x, pz = bayang.position.z; bayang.position.x += (bx - px) * e(2.6); bayang.position.z += (bz - pz) * e(2.6); const vx = bayang.position.x - px, vz = bayang.position.z - pz; if (hypot(vx, vz) > 1e-4) { const d = atan2(vx, vz) + sin(t * 9) * 0.18 - bayang.rotation.y; bayang.rotation.y += atan2(sin(d), cos(d)) * e(8); }
    });
    /** swing the rod back and throw: the float leaves the tip on the forward whip */
    async function lontar() { kawal.k = 0.001; let lepas = false; const a = new THREE.Vector3(); udara = 1; pull = side = dip = 0; await g.until((s, dt) => { kawal.k = min(1, s / 0.95); if (!lepas) { B.copy(tip); B.y -= 0.35; if (kawal.k > 0.6) { lepas = true; a.copy(B); audio.sfx('hantar', 0.04); } return false; } const k = min(1, (s - 0.57) / 0.6); B.set(a.x + (fx - a.x) * k, a.y + (AIR - a.y) * k * k + sin(PI * k) * 1.3, a.z + (jz - a.z) * k); return k >= 1; }); kawal.k = 0; udara = 0; if (g.over) return; audio.sfx('air'); beriak(fx, jz, 1.4); beriak(fx, jz, 0.7); world.fx.puff(fx, AIR, jz, 5); }
    const got = []; let n = 0; const kira = () => g.score(`Ikan ${n} / ${IKAN.length} · Dapat <b>${got.length}</b>`);
    for (const [nama, laju, besar, warna, perut] of IKAN) {
      n++; kira(); btn.style.visibility = ''; g.tip('Tunggu pelampung tenggelam...'); bayang.scale.setScalar(0.7 + besar * 0.9); bx = fx - 2.6; bz = jz + (n % 2 ? 2.2 : -2.2); bayang.position.set(bx - 1, AIR + 0.006, bz); await lontar(); if (g.over) return null; pressed = false; const at = 1.6 + (n * 1.37) % 2.1; let bait = false;
      for (let tries = 0; tries < 3 && !bait && !g.over; tries++) { await g.until((s) => { const k = s / at, near = sm((k - 0.45) / 0.5); bx = fx + cos(s * 1.4 + n) * (1.7 - near * 1.6); bz = jz + sin(s * 1.4 + n) * (1.5 - near * 1.4); bayang.material.opacity = 0.3 * min(1, s * 1.5); const nip = s > at * 0.5 && s < at * 0.5 + 0.12 ? 0.3 : 0; if (nip && !dip) beriak(B.x, B.z, 0.5); dip = nip; if (pressed && s < at) { pressed = false; g.tip('Terlalu awal. Tunggu sampai pelampung tenggelam.'); } return s >= at; }); if (g.over) break; pressed = false; dip = 1; audio.sfx('air'); world.fx.puff(fx, AIR, jz, 5); beriak(fx, jz, 1.3); g.big('Tarik!', 'emas'); await g.until((s) => pressed || s > [1.3, 0.9, 0.6][lv]); bait = pressed; dip = 0; if (!bait) g.tip('Terlepas umpan. Tunggu lagi...'); }
      if (g.over) return null; if (!bait) { g.big('Ikan lari'); bx = fx - 5; await g.wait(0.9); continue; }
      const ui1 = ui.el('div', 'pc', '<div class="zon"></div><div class="ikan">🐟</div>'), ui2 = ui.el('div', 'pc-bar', '<i></i>'); g.box.append(ui1, ui2); g.tip('Tahan untuk naik, lepas untuk turun'); const zon = ui1.firstChild, ikan = ui1.lastChild, H = [0.4, 0.36, 0.32][lv]; let y = 0.2, vy = 0, f = 0.4, prog = 0.4; ikan.style.fontSize = 20 + besar * 16 + 'px'; lawan = true; held = false; player.cameraFocus({ x: jx - 2.4, y: 0.8, z: jz }, 5, 0.34, PI / 2 - 0.42);
      await g.until((s, dt) => { const w = laju * [0.75, 0.8, 0.85][lv]; f = clamp(0.5 + 0.28 * sin(s * w * 2.1 + n) + 0.17 * sin(s * w * 3.7 + n * 2), 0.05, 0.95); vy += (held ? 2.3 : -2.0) * dt; vy *= Math.exp(-dt * 1.5); y += vy * dt; if (y < 0) { y = 0; vy = abs(vy) * 0.25; } if (y > 1 - H) { y = 1 - H; vy = 0; } const inn = f > y && f < y + H; prog = clamp(prog + (inn ? 0.23 : -[0.12, 0.13, 0.14][lv]) * dt, 0, 1); pull = prog * 0.7; side = (f - 0.5) * 2.6 * (1 - prog * 0.5); bx = B.x - 0.35; bz = B.z; dip = 0.35 + 0.3 * sin(s * 9); if (sin(s * 3.1) > 0.995) { world.fx.puff(B.x, AIR, B.z, 3); audio.sfx('air', 0.03); } zon.style.bottom = y * 100 + '%'; zon.style.height = H * 100 + '%'; zon.style.opacity = inn ? 1 : 0.55; ikan.style.bottom = f * 100 + '%'; ui2.firstChild.style.height = prog * 100 + '%'; return prog <= 0 || prog >= 1; });
      ui1.remove(); ui2.remove(); if (g.over) return null; held = lawan = false; dip = 0; bayang.material.opacity = 0; g.tip('');
      if (prog >= 1) { // out of the water, over the jetty and into both hands
        got.push(nama); kira(); btn.style.visibility = 'hidden'; const m = add(ikan3d(warna, perut), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })), sz = 0.62 + besar * 0.55, a = B.clone(); m.castShadow = true; world.fx.puff(a.x, AIR, a.z, 9); beriak(a.x, a.z, 1.8); audio.sfx('air'); g.naik = true; player.cameraFocus({ x: jx - 0.1, y: 0.95, z: jz }, 2.7, 0.12, -PI / 2 + 0.5);
        await g.until((s) => { const k = min(1, s / 0.7); m.position.set(a.x + (jx - 0.38 - a.x) * k, a.y + (0.86 - a.y) * k + sin(PI * k) * 1.1, a.z + (jz - a.z) * k); m.scale.setScalar(sz * (0.5 + 0.5 * k)); m.rotation.set(0, k * 7.85 - PI * 0.5 + PI / 2, sin(s * 26) * 0.3); B.copy(m.position); B.y += 0.15; return k >= 1; }); bob.visible = line.visible = rod.visible = false; player.holdAnim('tunjuk_ikan'); audio.sfx('sorak'); g.big(`Dapat ikan ${nama}!`, 'emas'); world.fx.puff(jx - 0.4, 0.8, jz, 6); player.avatar.setEmote('happy');
        await g.until((s) => { m.position.set(jx - 0.38, 0.88 + sin(s * 5) * 0.01, jz); m.rotation.set(sin(s * 17) * 0.05, 0, sin(s * 13) * 0.12); return s > 1.9; }); m.removeFromParent(); bob.visible = line.visible = rod.visible = true; player.avatar.setEmote('neutral'); player.holdAnim('joran'); sudut(); g.naik = false; pull = 0;
      } else { g.big('Terlepas...'); bx = fx - 6; pull = 0; await g.wait(1.4); sudut(); }
    }
    return { skor: got.length, teks: got.length ? `${got.length} ikan: ${got.join(', ')}` : 'Belum dapat ikan', bintang: got.length >= 5 ? 3 : got.length >= 3 ? 2 : got.length >= 1 ? 1 : 0 };
  },
};
const Z1 = new THREE.Vector3(0, 0, 1);

// the loop follows the roads: start in front of the Balai Raya, round the shops, the lake side, the football field and home
export const LALUAN = [[24, 24], [46, 24], [46, 48], [46, 74], [46, 100], [6, 100], [-28, 100], [-52, 100], [-52, 62], [-52, 24], [-30, 24], [2, 24]];
const PELUMBA = [['Danish', { baju: 0xd6455a, seluar: 0x24324a }, 1.03, 1.7], ['Mira', { baju: 0x7b5bd6, tudung: 0xf4f1ea, seluar: 0x7b5bd6 }, 1.13, -1.7], ['Arif', { baju: 0x2f8f63, seluar: 0x3a4a3a }, 1.26, 0.6]];
export const lumba = {
  id: 'lumba', nama: 'Lumba Basikal', ikon: '🚲', cara: ['Kayuh melalui semua gelung emas sebelum masa tamat. WASD untuk gerak. Ikut rapat di belakang kawan untuk lebih laju.', 'Kayuh melalui semua gelung emas sebelum masa tamat. Guna joystick. Ikut rapat di belakang kawan untuk lebih laju.'],
  async main(ctx, lv, g) {
    const { player, audio, scene, world } = ctx, bike = buildVehicle('basikal'), V = 8, a0 = LALUAN[0], jalan = [[a0[0] - 5, a0[1]], ...LALUAN]; let len = 0; LALUAN.forEach((p, i) => { const q = LALUAN[i + 1]; if (q) len += hypot(q[0] - p[0], q[1] - p[1]); }); const had = Math.round(len / V * [1.6, 1.32, 1.14][lv]);
    const mp = g.mp, sisi = mp ? [-1.7, 0, 1.7, 3.4][mp.ids.indexOf(mp.me)] : 0; // with friends: side by side, and they are the other riders
    player.teleport(a0[0] - 5, a0[1] + sisi, PI / 2); player.camera.dist = 7; player.camera.pitch = 0.32; player.snap(); player.root.add(bike.group); player.ride = { mul: V / 4.2, ...SEAT.basikal }; const naik = pandu(ctx, bike); g.onEnd(() => { naik.end(); bike.dispose(); player.ride = null; });
    // the whole way, as [x, z, distance from the start]
    let jauh = 0; const titik = jalan.map(([x, z], k) => { if (k) jauh += hypot(x - jalan[k - 1][0], z - jalan[k - 1][1]); return [x, z, jauh]; }), pada = (d, out) => { let k = 1; while (k < titik.length - 1 && titik[k][2] < d) k++; const a = titik[k - 1], b = titik[k], f = (d - a[2]) / (b[2] - a[2]); out.x = a[0] + (b[0] - a[0]) * f; out.z = a[1] + (b[1] - a[1]) * f; out.yaw = atan2(b[0] - a[0], b[1] - a[1]); return out; };
    // arrows painted on the way
    const cv = new THREE.Shape([[-0.55, -0.35], [0, 0.15], [0.55, -0.35], [0.55, 0.05], [0, 0.55], [-0.55, 0.05]].map(([x, y]) => new THREE.Vector2(x, y))), NA = floor(jauh / 7), panah = new THREE.InstancedMesh(new THREE.ShapeGeometry(cv).rotateX(PI / 2).scale(1, -1, 1), new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }), NA), D = new THREE.Object3D(), o = { x: 0, z: 0, yaw: 0 }; for (let k = 0; k < NA; k++) { pada(k * 7 + 4, o); D.position.set(o.x, world.grid.floor(o.x, o.z, 0.3) + 0.1, o.z); D.rotation.y = o.yaw; D.updateMatrix(); panah.setMatrixAt(k, D.matrix); } panah.frustumCulled = false; panah.renderOrder = 2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.14, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffc23a })), ring2 = new THREE.Mesh(ring.geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })), arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 4).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc23a, depthTest: false })); arrow.renderOrder = 9; scene.add(ring, ring2, arrow, panah); g.onEnd(() => { for (const q of [ring, ring2, arrow, panah]) { q.removeFromParent(); q.geometry.dispose(); q.material.dispose(); } });
    // three friends: on their own pace the first one just misses the three-star time
    const kawan = (mp ? [] : PELUMBA).map(([nama, look, m, lane], k) => { const n = world.npc({ id: 'lumba_' + k, at: [a0[0] - 5 - k * 0.4, a0[1] + lane], face: PI / 2, look: { ...look, skinIdx: k }, kid: true }), b = buildVehicle('basikal'); n.root.add(b.group); n.pose = 'kayuh'; n.avatar.P.kend = b.state; n.avatar.fig.position.y = SEAT.basikal.y; return { n, b, d: -k * 0.4, v: 0, V: jauh / (had * m), lane, off: lane, w: 0, yaw: PI / 2 }; }); g.onEnd(() => { for (const q of kawan) { q.b.dispose(); q.n.remove(); } });
    let i = 0, time = 0, go = false, ekor = 0, kata = false, sudah = 0; const set = (q, k) => { const p = LALUAN[k], r = LALUAN[k - 1] ?? jalan[0]; q.visible = !!p; if (p) { q.position.set(p[0], 1.7, p[1]); q.rotation.y = atan2(p[0] - r[0], p[1] - r[1]); } }; set(ring, 0); set(ring2, 1);
    const jarak = (k, p) => { const n = LALUAN[k]; return n && p ? titik[k + 1][2] - hypot(n[0] - p.x, n[1] - p.z) : jauh; }, maju = () => jarak(i, player.position);
    // with friends: each game counts its own rings and reports them; their places come from the reports and their positions
    const teman = (id) => ctx.net.peers.get(id), lapor = (id) => mp.data.get(id) ?? { n: 0 }; let t0 = 0, habis = null;
    const depanku = () => (mp ? mp.lawan().filter((id) => (teman(id)?.x != null ? jarak(lapor(id).n, teman(id)) : 0) > maju()).length : kawan.filter((q) => q.d > maju()).length);
    if (mp) { mp.lapor = () => { if (habis) mp.kirim('habis', { v: habis }); return [i, Math.round(time * 10) / 10]; }; mp.terima = (from, d) => { const o = lapor(from), [n, t] = d.v ?? []; if (!(n >= 0 && n <= LALUAN.length) || o.habis) return; mp.data.set(from, { n: n | 0, t, habis: d.k === 'habis' }); };
      mp.samar(() => ({ v: 'basikal', a: 'sit' })); }
    const show = () => g.score(`Gelung <b>${i} / ${LALUAN.length}</b> · ${time.toFixed(1)}s / ${had}s · Tempat ${1 + depanku()}`); show();
    let diberitahu = false;
    g.tick((dt) => {
      if (mp?.sorang && !diberitahu) { diberitahu = true; g.tip('Kawan sudah keluar. Teruskan sampai habis!'); setTimeout(() => g.tip(''), 3500); }
      const p = player.position, v = player.velocity, sp = hypot(v.x, v.z), yaw = player.root.rotation.y; naik.update(dt, hypot(ctx.input.move.x, ctx.input.move.z) > 0.1); let tarik = false;
      const aku = maju(), cepat = [7.4, 7.9, 8.5][lv];
      for (const [k, q] of kawan.entries()) {
        // company for most of the way (one just ahead to ride behind), then each at an own steady pace; stars only look at the time
        const mahu = aku < jauh * 0.7 ? clamp(q.V + (aku + [4, -1.5, -5][k] - q.d) * 1.2, 3.5, cepat) : q.V; q.v += ((go ? mahu : 0) - q.v) * (1 - Math.exp(-dt * 1.6)); q.d = min(jauh + 6, q.d + q.v * dt); pada(q.d, o); const r = q.n.root; q.off += (q.lane - q.off) * (1 - Math.exp(-dt * 1.2)); let dy = o.yaw - q.yaw; dy = atan2(sin(dy), cos(dy)); q.yaw += dy * (1 - Math.exp(-dt * 5)); const s = sin(q.yaw), c = cos(q.yaw); r.position.set(o.x + c * q.off, 0, o.z - s * q.off); r.rotation.y = q.yaw; q.b.roll(q.v * dt, q.v > 0.3, dt); q.w *= Math.exp(-dt * 3); q.b.set(clamp(dy * 0.8, -0.4, 0.4) + sin(time * 17) * q.w, dt); q.n.avatar.root.rotation.z = clamp(-dy * 0.35, -0.25, 0.25) + sin(time * 13) * q.w * 0.3; q.b.group.rotation.z = q.n.avatar.root.rotation.z;
        const dx = r.position.x - p.x, dz = r.position.z - p.z, d = hypot(dx, dz) || 1, depan = (dx * sin(yaw) + dz * cos(yaw)) / d; if (go && d < 0.8) { const k = (0.8 - d) / d; p.x -= dx * k; p.z -= dz * k; if (q.w < 0.1) { audio.sfx('klik', 0.1); world.fx.puff(p.x + dx / 2, 0.4, p.z + dz / 2, 4); v.x *= 0.85; v.z *= 0.85; } q.w = 0.5; q.off += (dx * cos(o.yaw) - dz * sin(o.yaw) > 0 ? 1 : -1) * dt * 5; }
        if (go && d > 0.9 && d < 5 && depan > 0.86 && sp > 4) tarik = true;
      }
      for (const id of mp?.lawan() ?? []) { const q = teman(id); if (!go || q?.x == null) continue; const dx = q.x - p.x, dz = q.z - p.z, d = hypot(dx, dz); if (d > 0.9 && d < 5 && (dx * sin(yaw) + dz * cos(yaw)) / d > 0.86 && sp > 4) tarik = true; }
      ekor = clamp(ekor + (tarik ? dt * 1.6 : -dt * 0.9), 0, 1); player.ride.mul = V / 4.2 * (1 + 0.14 * ekor); if (ekor > 0.6) { if (!kata) { kata = true; g.tip('Ikut rapat di belakang: lebih laju!'); setTimeout(() => g.tip(''), 2500); } if ((sudah += dt) > 0.22) { sudah = 0; world.fx.puff(p.x - sin(yaw) * 0.9, 0.5, p.z - cos(yaw) * 0.9, 1); } }
      const s = 1 + sin(performance.now() / 160) * 0.05; ring.scale.setScalar(s); const n = LALUAN[i]; arrow.visible = !!n; if (n) { arrow.position.set(p.x, p.y + 2.3, p.z); arrow.rotation.y = atan2(n[0] - p.x, n[1] - p.z); } if (!go) return; time = mp ? (performance.now() - t0) / 1000 : time + dt; show(); // wall clock with friends, so a hidden tab does not stop it
      if (n && hypot(p.x - n[0], p.z - n[1]) < 2.4) { i++; audio.sfx('kad'); world.fx.puff(p.x, 1, p.z, 8); set(ring, i); set(ring2, i + 1); }
    });
    player.freeze(); g.onEnd(() => { if (!mula) player.unfreeze(); }); let mula = false; if (!await kira(ctx, g)) return null; mula = true; player.unfreeze(); go = true; t0 = performance.now();
    await g.until(() => i >= LALUAN.length || time > had * 1.6); if (g.over) return null; go = false;
    const sampai = i >= LALUAN.length, hasil = sampai ? { skor: -time, teks: `${time.toFixed(1)} saat`, bintang: time <= had ? 3 : time <= had * 1.2 ? 2 : 1 } : { skor: -999, teks: `${i} / ${LALUAN.length} gelung`, bintang: 0 };
    if (mp) { habis = [i, Math.round((sampai ? time : had * 1.6) * 10) / 10]; mp.kirim('habis', { v: habis }); }
    if (sampai) { g.big('Tamat!', 'emas'); audio.sfx('sorak'); world.fx.confetti(player.position); player.freeze(); player.cameraFocus(player.root, 4.6, 0.2, player.root.rotation.y + 0.5); await g.wait(1.6); player.unfreeze(); player.cameraRelease(); if (g.over) return null; }
    if (!mp) return hasil;
    // wait for the others, until all are in or the time is up (a little extra for the last message)
    g.tip('Menunggu kawan habis...'); await g.until(() => mp.lawan().every((id) => lapor(id).habis) || (performance.now() - t0) / 1000 > had * 1.6 + 4); if (g.over) return null;
    const semua = [[mp.me, habis[0], habis[1]], ...mp.ids.filter((id) => id !== mp.me).map((id) => [id, lapor(id).n, lapor(id).habis ? lapor(id).t : had * 1.6])].sort((a, b) => b[1] - a[1] || a[2] - b[2]), ke = 1 + semua.findIndex((q) => q[0] === mp.me);
    return { ...hasil, teks: `${ke === 1 ? 'Kamu di depan!' : 'Seronok berlumba!'} ${hasil.teks}`, senarai: semua.map(([id, n, t], k) => `${k + 1}. ${id === mp.me ? 'Kamu' : mp.nama(id)} · ${n >= LALUAN.length ? `${t.toFixed(1)} saat` : `${n} gelung`}${mp.gone.has(id) ? ' (keluar)' : ''}`) };
  },
};
