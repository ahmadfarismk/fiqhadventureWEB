// The football field: penalty kicks, goalkeeping, and a three-a-side match.
import { clamp, pergi } from './kit.js';
import { kira } from './bersama.js';
const { sin, cos, abs, hypot, max, min, PI, sign } = Math;
const R = 0.13, HALF_W = 2.2, TALL = 2.1;
const KIT = { biru: { baju: 0x2c6bd6, seluar: 0xffffff }, merah: { baju: 0xd6455a, seluar: 0xffffff }, gol: { baju: 0xf2c200, seluar: 0x24324a } };

/** borrow the field: the ball is ours, the children playing there step aside */
function pinjam(ctx, g) {
  const { world, anchors } = ctx, [cx, cz] = anchors.PLACES.padang.c, ball = world.ball, away = []; world.ballFree = false;
  for (const n of world.npcs()) { const p = n.root.position; if (n.pemain || (n.ambient && abs(p.x - cx) < 19 && abs(p.z - cz) < 14)) { away.push(n); n.hidden = true; } }
  const own = []; g.onEnd(() => { world.ballFree = true; ball.position.set(cx, 0, cz); for (const n of away) n.hidden = false; for (const n of own) n.remove(); });
  let k = 0; return { cx, cz, ball, npc(at, look, face = 0) { const n = world.npc({ id: 'bola_' + k++, at, face, look, kid: true }); own.push(n); return n; } };
}
const roll = (ball, dx, dz) => { ball.rotation.x += dz / R * 0.5; ball.rotation.z -= dx / R * 0.5; };
const pips = (n, hits) => Array.from({ length: n }, (_, i) => `<i class="${hits[i] == null ? '' : hits[i] ? 'ya' : 'tak'}"></i>`).join('');

/** the real kick: wind-up, boot through the ball, follow-through. Resolves on the frame the foot meets the ball. set(pose | null) puts the pose on */
function rembat(g, av, set, from = 0, sec = 0.5) {
  const m = av.P.main = { k: from, side: 1, up: 0, tarik: 0, x: 0, y: 0.6, z: 0.4 }; set('rembat');
  return new Promise((res) => { let hit = false; const off = g.tick((dt) => { m.k += dt / sec; if (!hit && m.k >= 0.58) { hit = true; res(); } if (m.k >= 1) { off(); if (av.P.main === m) { av.P.main = null; set(null); } } }); g.onEnd(() => { av.P.main = null; res(); }); });
}
const kakiPemain = (player) => (v) => player.setSeated(v ?? false), kakiKawan = (n) => (v) => { n.pose = v; };
/** a keeper's dive: k 0..1 = load the near leg, fly, land. dz > 0 is towards +z, which is a keeper's left */
function terbang(av, dz, k, up = 0) {
  const w = min(1, abs(dz)), m = av.P.main ??= { k: 0, side: 1, up: 0 }; if (w > 0.12) m.side = dz > 0 ? 1 : -1; m.k = k * min(1, w * 1.4); m.up = up;
  const f = max(0, (m.k - 0.25) / 0.75); av.fig.rotation.z = -m.side * 0.95 * f * w; av.fig.position.y = f * w * (0.2 + up * 0.3) + (k > 0 ? sin(min(1, k) * PI) * 0.12 * w : 0);
}
const berdiri = (av) => { av.fig.rotation.z = 0; av.fig.position.y = 0; av.P.main = null; };

/** a loose sheet of net in front of the goal's own one; it only shows while the ball is pushing it */
function jaring(ctx, g, gx, cz, s = 1) {
  const { THREE } = ctx, NZ = 20, NY = 7, seg = []; for (let i = 0; i <= NZ; i++) for (let j = 0; j <= NY; j++) { const z = (i / NZ - 0.5) * 4.36, y = j / NY * 1.5; if (i < NZ) seg.push([z, y, z + 4.36 / NZ, y]); if (j < NY) seg.push([z, y, z, y + 1.5 / NY]); }
  const P = new Float32Array(seg.length * 6), geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(P, 3)), m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })); m.position.set(gx + s * 1.28, 0.02, cz); m.visible = false; m.frustumCulled = false; ctx.scene.add(m);
  g.onEnd(() => { m.removeFromParent(); geo.dispose(); m.material.dispose(); }); let t = 9, z0 = 0, y0 = 0, A = 0;
  g.tick((dt) => { if (t > 1.6) { m.visible = false; return; } t += dt; m.visible = true; const a = A * Math.exp(-t * 3.2) * cos(t * 8.5), f = (z, y) => s * a * Math.exp(-((z - z0) ** 2 + (y - y0) ** 2) / 0.5) * min(1, y * 3); seg.forEach(([z1, y1, z2, y2], i) => { P[i * 6] = f(z1, y1); P[i * 6 + 1] = y1; P[i * 6 + 2] = z1; P[i * 6 + 3] = f(z2, y2); P[i * 6 + 4] = y2; P[i * 6 + 5] = z2; }); geo.attributes.position.needsUpdate = true; });
  return { hit(z, y, v) { t = 0; z0 = z - cz; y0 = min(1.3, y); A = clamp(v * 0.06, 0.25, 0.75); } };
}
/** the ball on its own after a shot: gravity, bounces, stopped by the net */
function bebas(g, ball, v, sec, net, gx, cz) {
  let hit = false; return g.until((t, dt) => {
    const p = ball.position; v.y -= 9.8 * dt; p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt; if (p.y < 0) { p.y = 0; v.y = abs(v.y) > 0.9 ? abs(v.y) * 0.5 : 0; v.x *= 0.8; v.z *= 0.8; }
    if (abs(p.z - cz) < HALF_W && p.x > gx + 1.1) { if (!hit) { hit = true; net?.hit(p.z, p.y, hypot(v.x, v.z)); } p.x = gx + 1.1; v.x *= -0.12; v.z *= 0.35; } roll(ball, v.x * dt, v.z * dt); return t > sec;
  });
}
/** friends watching: they follow the ball with their eyes, jump for a goal and clap for a good try */
function penonton(ctx, g, F, at) {
  const L = [{ baju: 0xf2c200, seluar: 0x2c3e5a }, { baju: 0x2f8f63, tudung: 0xf4f1ea, seluar: 0x2f8f63 }, { baju: 0xd6455a, seluar: 0x3a4a3a }, { baju: 0x7b5bd6, tudung: 0x3a5f8a, seluar: 0x7b5bd6 }, { baju: 0x3a8fc4, seluar: 0x5a4632 }], f = at.map(([x, z, face], i) => F.npc([x, z], { ...L[i % 5], skinIdx: i % 4 }, face)); let mood = null, t = 0;
  g.tick((dt) => { t -= dt; f.forEach((n, i) => { n.pose = t > 0 && t < mood.sec - i * 0.09 ? (mood.p === 'sorak' && i % 2 ? 'clap' : mood.p) : null; if (t <= 0) n.lookAt(F.ball.position.x, F.ball.position.z); }); });
  return (p, sec = 1.6) => { mood = { p, sec }; t = sec; };
}

/** camera on the goal and a pointer (mouse, finger or keys) moving over the goal mouth */
function sasaran(ctx, g, gx, cz) {
  const { THREE, player, camera, ui, input } = ctx, layer = ui.el('div', 'mg-layer'), a = { z: cz, y: 1, down: false }, v = new THREE.Vector3(), ray = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(1, 0, 0), -gx), m = new THREE.Vector2();
  ui.hud(false); g.onEnd(() => ui.hud(true)); g.box.prepend(layer); player.freeze(); g.onEnd(() => player.unfreeze());
  const at = (e) => { m.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(m, camera); if (ray.ray.intersectPlane(pl, v)) { a.z = clamp(v.z, cz - 3, cz + 3); a.y = clamp(v.y, 0.15, 2.7); } };
  layer.onpointermove = at; layer.onpointerdown = (e) => { layer.setPointerCapture(e.pointerId); at(e); a.press?.(); }; layer.onpointerup = layer.onpointercancel = () => a.release?.();
  g.onKey = (c, on) => { if (c === 'Space' || c === 'Enter') (on ? a.press : a.release)?.(); };
  g.tick((dt) => { const k = g.keys, s = 3.6 * dt; a.z = clamp(a.z + ((k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0)) * s, cz - 3, cz + 3); a.y = clamp(a.y + ((k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0)) * s, 0.15, 2.7); });
  a.px = (el, z, y, sc = 1) => { v.set(gx, y, z).project(camera); el.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px) scale(${sc})`; };
  a.shot = () => { player.cameraFocus({ x: gx - 5.4, y: 0.95, z: cz }, 8.2 * max(1, 1.5 / (innerWidth / innerHeight)), 0.24, -PI / 2); };
  void input; return a;
}
// ---- a penalty, shared by the solo game and the game with a friend
/** aim mark and power bar: hold for power, let go to shoot. baru() arms it, shot = the kick once let go */
function pemukul(ctx, g, lv, aim, cz) {
  const { ui, audio } = ctx, mark = ui.el('div', 'mg-aim'), bar = ui.el('div', 'mg-power', '<i></i>'); g.box.append(mark, bar); let charge = -1;
  const tri = (c) => { const x = c % 2; return x < 1 ? x : 2 - x; }, ax = () => clamp(aim.z + sin(P.t * (2.1 + lv * 0.6)) * [0, 0.18, 0.34][lv], cz - 3.2, cz + 3.2);
  const P = {
    t: 0, shot: null, ready: false,
    baru() { P.shot = null; P.ready = true; aim.press = () => { if (!P.shot && P.ready && charge < 0) { charge = 0; audio.sfx('pilih'); } }; aim.release = () => { if (charge > 0.08 && !P.shot) P.shot = { p: tri(charge), z: ax(), y: aim.y }; charge = -1; }; },
    tunjuk(v) { mark.style.display = bar.style.display = v ? '' : 'none'; },
  };
  g.tick((dt) => { P.t += dt; if (charge >= 0) charge += dt * [0.95, 1.2, 1.5][lv]; bar.firstChild.style.bottom = (charge >= 0 ? tri(charge) * 100 : 0) + '%'; bar.style.opacity = P.shot ? 0.35 : 1; mark.style.opacity = P.shot ? 0 : 1; if (!P.shot) aim.px(mark, ax(), aim.y, 1 - (charge >= 0 ? tri(charge) * 0.25 : 0)); });
  return P;
}
/** where the kick goes, how long it flies and how much it swerves */
function arah(cz, { p, z: tz, y }) {
  const soft = p < 0.45, ty = y + max(0, p - 0.82) * 7;
  return { tz, ty, T: 8 / (soft ? 7 + p * 6 : 11 + p * 9), bend: -sign(tz - cz || 1) * min(1, abs(tz - cz)) * (0.35 + p * 0.45), arc: 0.35 + (soft ? 0.35 : 0) };
}
/** the ball to the goal line; jaga(s) moves the keeper. -> its speed at the end */
async function layang({ g, ball, cz, gx, sx }, { tz, ty, T, bend, arc }, jaga) {
  let vy = 0, vz = 0;
  await g.until((s, dt) => {
    const k = min(1, s / T), o = ball.position, y1 = o.y, z1 = o.z; o.set(sx + (gx - sx) * k, max(0, (ty - R) * k + sin(PI * k) * arc), cz + (tz - cz) * k - sin(PI * k) * bend); roll(ball, dt * 16, 0); ball.rotation.y += bend * dt * 14; if (dt) { vy = (o.y - y1) / dt; vz = (o.z - z1) / dt; }
    jaga(s); return k >= 1;
  });
  return { vy, vz };
}
/** null = goal. kz = where the keeper got to */
function nilai(cz, { tz, ty }, kz, reach) {
  const off = abs(tz - cz), inside = off < HALF_W - 0.1 && ty < TALL - 0.08, post = !inside && off < HALF_W + 0.16 && ty < TALL + 0.16;
  return post ? 'Kena tiang!' : !inside ? (ty > TALL ? 'Terlalu tinggi!' : 'Tersasar!') : abs(tz - kz) < reach && ty < 1.95 ? 'Diselamatkan!' : null;
}
/** what the ball, the friends watching and the child do afterwards. K = the keeper: { pos, kz0, peluk() } */
async function sudah(ctx, E, L, res, K, { vy, vz }, aku) {
  const { player, audio, world } = ctx, { g, ball, cz, gx, net, ramai } = E, { tz } = L, gap = tz - K.pos.z, dk = abs(gap), v = 8 / L.T;
  const rasa = (a, sec) => player.emote(aku === 'jaga' ? (res ? 'sorak' : 'think') : a, sec);
  if (!res) { audio.sfx('sorak'); ramai('sorak', 2); rasa('sorak', 1.9); world.fx.confetti({ x: gx - 0.5, y: 0, z: tz }); player.cameraFocus({ x: gx - 0.4, y: 0.85, z: cz + (tz - cz) * 0.6 }, 5, 0.16, -PI / 2 - sign(tz - cz || 1) * 0.42); await bebas(g, ball, { x: v, y: min(0, vy), z: vz * 0.8 }, 1.75, net, gx, cz); }
  else if (res === 'Kena tiang!') { audio.sfx('klik', 0.3); ramai('think', 1.3); rasa('think', 1.3); await bebas(g, ball, { x: -v * 0.45, y: 1.5, z: sign(tz - cz) * 2.2 }, 1.4); }
  else if (res === 'Diselamatkan!') { audio.sfx('pilih'); ramai('clap', 1.3); rasa('think', 1.3); if (dk < 0.3 && abs(K.pos.z - K.kz0) < 0.5) { K.peluk(); await g.until((s, dt) => { const q = K.pos, k = 1 - Math.exp(-dt * 20); ball.position.x += (q.x - 0.24 - ball.position.x) * k; ball.position.y += (0.58 - ball.position.y) * k; ball.position.z += (q.z - ball.position.z) * k; return s > 1.3; }); } else await bebas(g, ball, { x: -v * 0.3, y: 2, z: sign(gap || 1) * 3 }, 1.4); }
  else { audio.sfx('pilih'); ramai('think', 1.3); rasa('think', 1.3); await bebas(g, ball, { x: v * 0.8, y: vy, z: vz }, 1.3); }
}
const WATCH = (gx, cz) => [[gx + 0.6, cz - 3.4, -1.3], [gx + 0.9, cz - 4.4, -1.2], [gx + 0.6, cz + 3.5, -1.8], [gx + 0.9, cz + 4.5, -1.9]];
export const penalti = {
  id: 'penalti', nama: 'Sepakan Penalti', ikon: '⚽', cara: ['Halakan tetikus ke gawang, tekan dan tahan untuk kuasa, kemudian lepas. Atau guna WASD dan Space.', 'Sentuh gawang, tahan untuk kuasa, kemudian lepas.'],
  async main(ctx, lv, g) {
    if (g.mp) return berdua(ctx, lv, g);
    const { player, audio, world } = ctx, F = pinjam(ctx, g), gx = F.cx + 16, sx = gx - 8, { cz, ball } = F, N = 5, hits = [], aim = sasaran(ctx, g, gx, cz), net = jaring(ctx, g, gx, cz), ramai = penonton(ctx, g, F, WATCH(gx, cz)), E = { g, ball, cz, gx, sx, net, ramai };
    const K = [{ react: 0.36, v: 2.6, sway: 0, reach: 0.62 }, { react: 0.24, v: 3.6, sway: 0.5, reach: 0.72 }, { react: 0.14, v: 4.6, sway: 0.9, reach: 0.8 }][lv];
    const kp = F.npc([gx - 0.35, cz], { ...KIT.gol, preset: undefined }, -PI / 2); kp.pose = 'terjun';
    const P = pemukul(ctx, g, lv, aim, cz);
    player.teleport(sx - 2, cz + 0.95, PI / 2); aim.shot(); player.snap();
    for (let i = 0; i < N && !g.over; i++) {
      g.score(`Penalti ${pips(N, hits)}`); g.tip(i ? '' : 'Lepas ketika garis putih di bahagian hijau'); ball.position.set(sx, 0, cz); kp.pose = 'terjun'; kp.root.position.set(gx - 0.35, 0, cz); kp.setFace(-PI / 2); terbang(kp.avatar, 0, 0); player.teleport(sx - 2, cz + 0.95, PI / 2); player.faceTowards(sx, cz); aim.shot(); P.baru();
      await g.until(() => { kp.root.position.z = cz + sin(P.t * 1.9) * K.sway; return P.shot; }); P.ready = false; if (g.over) break; g.tip('');
      const shot = P.shot, late = setTimeout(player.stopWalk, 900); await player.walkTo(sx - 0.46, cz + 0.13, 5); clearTimeout(late); player.faceTowards(gx, shot.z); if (g.over) break; await rembat(g, player.avatar, kakiPemain(player), 0.16, 0.42); if (g.over) break; audio.sfx('sepak'); world.fx.puff(sx - 0.1, 0, cz, 4);
      const L = arah(cz, shot), { tz, ty } = L, kz0 = kp.root.position.z;
      const laju = await layang(E, L, (s) => { const go = clamp(tz, cz - 1.9, cz + 1.9) - kz0, move = clamp(max(0, s - K.react) * K.v, 0, abs(go)); kp.root.position.z = kz0 + sign(go) * move; terbang(kp.avatar, go / 1.2, clamp((s - K.react + 0.1) / 0.42, 0, 1), clamp((ty - 0.9) / 1, 0, 1)); }); if (g.over) break;
      const res = nilai(cz, L, kp.root.position.z, K.reach); hits.push(!res);
      g.score(`Penalti ${pips(N, hits)}`); g.big(res ?? 'GOL!', res ? '' : 'emas');
      await sudah(ctx, E, L, res, { pos: kp.root.position, kz0, peluk() { berdiri(kp.avatar); kp.pose = 'dakap'; } }, laju);
    }
    berdiri(kp.avatar); if (g.over) return null; const n = hits.filter(Boolean).length; return { skor: n, teks: `${n} / ${N} gol`, bintang: bintangGol(n) };
  },
};
const bintangGol = (n) => (n >= 5 ? 3 : n >= 4 ? 2 : n >= 2 ? 1 : 0);

// ---- with a friend: five kicks each, taking turns. The keeper picks a dive before the kick; the kicker's game works the result out once and
// sends it as [z, y, power, dive z, dive y, result] (z from the middle), so both see the same goal or save.
const HASIL = [null, 'Kena tiang!', 'Terlalu tinggi!', 'Tersasar!', 'Diselamatkan!'], SEPAK = 25, JAGA = 12;
async function berdua(ctx, lv, g) {
  const { player, ui, audio, world } = ctx, mp = g.mp, F = pinjam(ctx, g), gx = F.cx + 16, sx = gx - 8, { cz, ball } = F, aim = sasaran(ctx, g, gx, cz), net = jaring(ctx, g, gx, cz), ramai = penonton(ctx, g, F, WATCH(gx, cz)), E = { g, ball, cz, gx, sx, net, ramai }, av = player.avatar;
  const dia = mp.ids.find((q) => q !== mp.me), nama = mp.nama(dia), l = ctx.net.peers.get(dia)?.look ?? {}, rupa = ctx.kedai.lookFor(l.gender === 'P' ? 'perempuan' : 'lelaki', l);
  const kp = F.npc([gx - 0.35, cz], KIT.gol, -PI / 2), st = F.npc([sx - 2.2, cz + 0.8], KIT.merah, PI / 2); for (const n of [kp, st]) n.avatar.applyLook(rupa); // the friend's own clothes
  const P = pemukul(ctx, g, lv, aim, cz);
  const glove = ui.el('div', 'mg-glove', GLOVE), ring = ui.el('div', 'mg-ring'); g.box.append(ring, glove); g.onEnd(() => berdiri(av));
  mp.samar(() => ({ x: -1900 })); // the friend is drawn here by their stand-in, not twice
  // ---- messages, by kick number
  const kicks = [], dives = [], detik = () => performance.now() / 1000, pendek = (v) => Math.round(v * 100) / 100, bil = () => { let c = 0; while (kicks[c]) c++; return c; };
  const sahKick = (v) => v?.length === 6 && v.every(Number.isFinite) && v[5] >= 0 && v[5] < HASIL.length, hantar = (i, v) => mp.kirim('gerak', { n: i, v });
  mp.terima = (from, d) => {
    const i = d.n, v = d.v; if (!Number.isInteger(i) || i > 9) return;
    if (d.k === 'skor') { if (kicks[i] && mp.ids[i % 2] === mp.me) hantar(i, kicks[i]); return; } // they are behind: send it again
    if (d.k !== 'gerak') return;
    if (mp.ids[i % 2] === from) { if (!kicks[i] && sahKick(v)) { kicks[i] = v; mp.n = bil(); } } else if (v?.length === 2) dives[i] ??= v;
  };
  let had = 0, kunci = null, giliran = -1, mati = false;
  mp.tik((t) => { if (had && t > had) kunci?.(); if (giliran >= 0 && dives[giliran] && !kicks[giliran] && mp.ids[giliran % 2] !== mp.me) hantar(giliran, dives[giliran]); });
  const hits = { [mp.me]: [], [dia]: [] }, papan = () => g.score(`<span>Kamu</span>${pips(5, hits[mp.me])}<span>${ui.esc(nama)}</span>${pips(5, hits[dia])}`);
  g.tick((dt) => { const sarung = giliran >= 0 && mp.ids[giliran % 2] !== mp.me && !kicks[giliran]; glove.style.display = sarung && !dives[giliran] ? '' : 'none'; ring.style.display = sarung && dives[giliran] ? '' : 'none'; if (sarung) { const d = dives[giliran]; if (d) aim.px(ring, cz + d[0], d[1]); else aim.px(glove, aim.z, aim.y); } void dt; });
  aim.shot(); player.snap(); if (!await kira(ctx, g)) return null;
  let i = 0;
  for (; i < 10 && !g.over; i++) {
    const tendang = mp.ids[i % 2] === mp.me; giliran = i; papan(); ball.position.set(sx, 0, cz); aim.release = null; player.releaseAnim(); berdiri(av); berdiri(kp.avatar);
    kp.hidden = !tendang; st.hidden = tendang; kp.pose = 'terjun'; kp.root.position.set(gx - 0.35, 0, cz); kp.setFace(-PI / 2); st.stop(); st.pose = null; st.root.position.set(sx - 2.2, 0, cz + 0.8); st.setFace(PI / 2); P.tunjuk(tendang);
    if (tendang) {
      player.teleport(sx - 2, cz + 0.95, PI / 2); player.faceTowards(sx, cz); aim.shot(); g.tip(`Giliran kamu menyepak! ${lv === 0 && i < 2 ? 'Tahan, kemudian lepas.' : ''}`); P.baru();
      const mula = detik(); had = mula + SEPAK; kunci = () => { P.shot ??= { p: 0.45, z: cz, y: 0.6 }; kunci = null; had = 0; };
      // the result is worked out here, once: after the kick is let go and the friend's dive is in (or not coming)
      let siap = false; const hantarHasil = () => { if (siap || kicks[i] || !P.shot) return; const d = dives[i]; if (!d && detik() < mula + JAGA + 2) return; siap = true; const dz = clamp(d?.[0] || 0, -1.9, 1.9), dy = clamp(d?.[1] ?? 1, 0.15, 2.7), L = arah(cz, P.shot); let res = nilai(cz, L, cz + dz, 0.8); if (res === 'Diselamatkan!' && abs(L.ty - dy) > 0.9) res = null; kicks[i] = [L.tz - cz, P.shot.y, P.shot.p, dz, dy, HASIL.indexOf(res)].map(pendek); mp.n = bil(); hantar(i, kicks[i]); };
      const off = mp.tik(hantarHasil); await g.until(() => { if (P.shot) { hantarHasil(); if (!kicks[i]) g.tip('Sedia...'); } return kicks[i] || mp.sorang; }); off(); had = 0; kunci = null; P.ready = false;
    } else {
      player.teleport(gx - 0.5, cz, -PI / 2); player.holdAnim('terjun'); aim.shot(); g.tip('Kamu jaga gol! Pilih tempat untuk terjun.');
      const pilih = () => { if (dives[i] || kicks[i]) return; dives[i] = [clamp(aim.z - cz, -1.9, 1.9), aim.y].map(pendek); hantar(i, dives[i]); audio.sfx('pilih'); g.tip(`Sedia! Menunggu ${nama} menyepak...`); }; aim.press = pilih; kunci = () => { pilih(); had = 0; }; had = detik() + JAGA;
      const mula = detik(); await g.until(() => kicks[i] || mp.sorang || detik() > mula + 90); had = 0; kunci = null; aim.press = null;
    }
    const v = kicks[i]; if (g.over || !v) break; g.tip(''); P.tunjuk(false);
    const shot = { p: clamp(v[2], 0, 1), z: cz + clamp(v[0], -3.2, 3.2), y: clamp(v[1], 0.15, 2.7) }, dz = cz + clamp(v[3], -1.9, 1.9), dy = v[4], res = HASIL[v[5] | 0] ?? null, L = arah(cz, shot), jaga = tendang ? kp.avatar : av, pos = tendang ? kp.root.position : player.position, kz0 = pos.z;
    if (tendang) { const late = setTimeout(player.stopWalk, 900); await player.walkTo(sx - 0.46, cz + 0.13, 5); clearTimeout(late); player.faceTowards(gx, shot.z); if (g.over) break; await rembat(g, av, kakiPemain(player), 0.16, 0.42); }
    else { pergi(st, sx - 0.45, cz + 0.13, 4.6); await g.until((s) => !st.walk || s > 0.7); st.stop(); st.setFace(PI / 2); if (g.over) break; await rembat(g, st.avatar, kakiKawan(st), 0.1, 0.46); }
    if (g.over) break; audio.sfx('sepak'); world.fx.puff(sx - 0.1, 0, cz, 4);
    const laju = await layang(E, L, (s) => { const k = min(1, s / min(L.T, 0.45)); pos.z = kz0 + (dz - kz0) * k; terbang(jaga, (dz - cz) / 1.2, min(1, s / 0.42), clamp(dy - 0.9, 0, 1)); }); if (g.over) break;
    hits[mp.ids[i % 2]].push(!res); papan(); g.big(res ?? 'GOL!', res ? '' : 'emas');
    await sudah(ctx, E, L, res, { pos, kz0, peluk() { berdiri(jaga); if (tendang) kp.pose = 'dakap'; else player.holdAnim('dakap'); } }, laju, tendang ? 'sepak' : 'jaga');
  }
  giliran = -1; berdiri(kp.avatar); player.releaseAnim(); if (g.over) return null;
  const n = hits[mp.me].filter(Boolean).length, m = hits[dia].filter(Boolean).length, awal = i < 10;
  const ayat = awal ? 'Permainan tamat awal. Terima kasih kerana bermain!' : n > m ? 'Kamu menang!' : n < m ? `${nama} menang. Seronok bermain!` : 'Seri! Hebat berdua.';
  g.tip(''); g.big('Tamat!'); audio.sfx('wisel'); if (!awal && n >= m) player.emote('sorak', 1.6); await g.wait(1.4); if (g.over) return null;
  return { skor: n, teks: `${n} / 5 gol`, bintang: awal ? 0 : bintangGol(n), awal, senarai: [`Kamu ${n} gol · ${nama} ${m} gol`, ayat] };
}

const GLOVE = `<svg viewBox="0 0 84 84"><g fill="#fff" stroke="#0E1A33" stroke-width="5" stroke-linejoin="round"><path d="M10 40V20a6 6 0 0 1 11 0v-6a6 6 0 0 1 11 0v24l6 4v22H14z"/><path d="M74 40V20a6 6 0 0 0-11 0v-6a6 6 0 0 0-11 0v24l-6 4v22h24z"/></g><path d="M14 66h24v9H14zM46 66h24v9H46z" fill="#E0A03C" stroke="#0E1A33" stroke-width="5"/></svg>`;
export const jagagol = {
  id: 'jagagol', nama: 'Jaga Gol', ikon: '🧤', cara: ['Bawa sarung tangan ke bulatan emas sebelum bola sampai. Guna tetikus atau WASD.', 'Seret sarung tangan ke bulatan emas sebelum bola sampai.'],
  async main(ctx, lv, g) {
    const { player, ui, audio, world } = ctx, F = pinjam(ctx, g), gx = F.cx + 16, sx = gx - 8.5, { cz, ball } = F, N = 10, hits = [], aim = sasaran(ctx, g, gx, cz), glove = ui.el('div', 'mg-glove', GLOVE), ring = ui.el('div', 'mg-ring'); g.box.append(ring, glove); ring.style.opacity = 0;
    const st = F.npc([sx - 2.2, cz + 0.8], KIT.merah, PI / 2), net = jaring(ctx, g, gx, cz), ramai = penonton(ctx, g, F, [[gx + 0.6, cz - 3.4, -1.3], [gx + 0.9, cz - 4.4, -1.2], [gx + 0.6, cz + 3.5, -1.8], [gx + 0.9, cz + 4.5, -1.9]]), G = { z: cz, y: 1 }, reach = [0.72, 0.56, 0.46][lv], av = player.avatar; let catchT = 0; player.teleport(gx - 0.5, cz, -PI / 2); aim.shot(); player.snap(); player.holdAnim('terjun'); aim.shot();
    g.onEnd(() => berdiri(av)); let l = 0, live = 0;
    g.tick((dt) => { const k = 1 - Math.exp(-dt * 13); G.z += (aim.z - G.z) * k; G.y += (aim.y - G.y) * k; aim.px(glove, G.z, G.y); glove.style.opacity = catchT > 0 ? 0 : 0.85; const p = player.root.position, tz = clamp(G.z, cz - 1.9, cz + 1.9); player.root.rotation.y = -PI / 2; if (catchT > 0) { catchT -= dt; l *= Math.exp(-dt * 10); } else { p.z += clamp(tz - p.z, -5 * dt, 5 * dt); l += (clamp((G.z - p.z) * 1.6 + (tz - cz) * 0.18 * live, -1, 1) - l) * k; } terbang(av, l, min(1, abs(l) * 1.5), clamp((G.y - 0.9), 0, 1)); });
    // a fixed sequence of corners, so every child gets the same ten shots on a level
    const S = [[0.2, 0.9], [-1.4, 0.5], [1.5, 0.7], [-0.6, 1.7], [1.7, 1.6], [-1.8, 1.5], [0.9, 0.3], [-1.9, 0.4], [1.9, 1.8], [-1.6, 1.8]];
    for (let i = 0; i < N && !g.over; i++) {
      g.score(`Jaga Gol ${pips(N, hits)}`); g.tip(i ? '' : 'Bola pertama datang... sedia!'); live = 0; player.holdAnim('terjun'); ball.position.set(sx, 0, cz); st.stop(); st.pose = null; st.root.position.set(sx - 2.2, 0, cz + 0.8); st.setFace(PI / 2); ring.style.opacity = 0; await g.wait(0.6); if (g.over) break;
      const [dz, y] = S[i], side = lv === 1 && i % 2 ? -1 : 1, z = cz + dz * side, T = [1.5, 1.08, 0.82][lv] * (1 - i * 0.025), bend = lv === 2 ? (i % 2 ? 1 : -1) * 1.3 : lv ? (i % 3 - 1) * 0.6 : 0;
      pergi(st, sx - 0.45, cz + 0.13, 4.6); await g.until((s) => !st.walk || s > 0.7); st.stop(); st.setFace(PI / 2); if (g.over) break; await rembat(g, st.avatar, kakiKawan(st), 0.1, 0.46); if (g.over) break; audio.sfx('sepak'); world.fx.puff(sx - 0.1, 0, cz, 4); g.tip(''); ring.style.opacity = 1; live = 1; let vz = 0;
      await g.until((s, dt) => { const k = min(1, s / T), z1 = ball.position.z; ball.position.set(sx + (gx - 0.3 - sx) * k, (y - R) * k + sin(PI * k) * 0.45, cz + (z - cz) * k + sin(PI * k) * bend); if (dt) vz = (ball.position.z - z1) / dt; roll(ball, dt * 14, 0); ball.rotation.y += bend * dt * 10; aim.px(ring, z, y, 2.6 - 1.6 * k); return k >= 1; }); if (g.over) break;
      const ok = hypot(G.z - z, G.y - y) < reach, hug = ok && abs(z - player.position.z) < 0.55; hits.push(ok); ring.style.opacity = 0; g.score(`Jaga Gol ${pips(N, hits)}`); g.big(ok ? 'Tangkap!' : 'Masuk!', ok ? 'emas' : ''); audio.sfx(ok ? 'betul' : 'pilih'); if (ok) { world.fx.puff(gx - 0.5, y, z, 6); ramai(i % 3 === 2 ? 'sorak' : 'clap', 1.2); }
      if (hug) { catchT = 0.9; player.holdAnim('dakap'); await g.until((s, dt) => { const q = player.position, k = 1 - Math.exp(-dt * 22); ball.position.x += (q.x - 0.24 - ball.position.x) * k; ball.position.y += (0.58 - ball.position.y) * k; ball.position.z += (q.z - ball.position.z) * k; return s > 0.85; }); }
      else await bebas(g, ball, ok ? { x: -4, y: 2.2, z: sign(z - cz) * 2.4 } : { x: 8 / T, y: 0, z: vz * 0.6 }, ok ? 0.85 : 0.95, net, gx, cz);
    }
    if (g.over) return null; const n = hits.filter(Boolean).length; return { skor: n, teks: `${n} / ${N} tangkapan`, bintang: n >= 9 ? 3 : n >= 7 ? 2 : n >= 4 ? 1 : 0 };
  },
};

export const perlawanan = {
  id: 'perlawanan', nama: 'Perlawanan 3 Lawan 3', ikon: '🏆', cara: ['Kamu pasukan Biru, serang gawang kanan. WASD gerak, Shift lari, tahan Space untuk sepak, E untuk hantar.', 'Kamu pasukan Biru, serang gawang kanan. Tahan SEPAK untuk kuasa, HANTAR kepada kawan.'],
  async main(ctx, lv, g) {
    const { player, audio, world, THREE } = ctx, F = pinjam(ctx, g), { cx, cz, ball } = F, X = 16, Z = 10.8, L = [{ v: 3.6, take: 0.58, err: 1.9, far: 6.5, kp: 2.5, reach: 0.68 }, { v: 4, take: 0.44, err: 1.4, far: 7, kp: 3.05, reach: 0.78 }, { v: 4.65, take: 0.3, err: 1, far: 8.5, kp: 3.6, reach: 0.88 }][lv];
    const me = { p: player.position, tim: 0, saya: true, get yaw() { return player.root.rotation.y; } }, mk = (tim, x, z, gk) => { const n = F.npc([cx + x, cz + z], { ...(gk ? KIT.gol : tim ? KIT.merah : KIT.biru), skinIdx: (abs(x) + tim) % 4 | 0 }, tim ? -PI / 2 : PI / 2); return { n, p: n.root.position, tim, gk, get yaw() { return n.root.rotation.y; } }; };
    const all = [me, mk(0, -4, 4), mk(0, -X + 0.7, 0, true), mk(1, 4, -3), mk(1, 6, 4), mk(1, X - 0.7, 0, true)], home = [[-2.5, 0], [-4, 4.5], [-X + 0.7, 0], [3, -3], [6, 4], [X - 0.7, 0]];
    const nets = [jaring(ctx, g, cx + X, cz), jaring(ctx, g, cx - X, cz, -1)], ramai = penonton(ctx, g, F, [[cx + 5, cz - Z - 1.3, 0], [cx + 6, cz - Z - 1.5, 0], [cx + 7.1, cz - Z - 1.3, 0], [cx + X + 0.7, cz + 3.5, -1.8], [cx + X + 0.7, cz - 3.5, -1.3]]);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.54, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd25e, transparent: true, opacity: 0.9, depthWrite: false })); ring.renderOrder = 3; ctx.scene.add(ring);
    // help for the child: a dashed way to a free friend, and a spot on the goal line where a shot would go
    const jalur = new THREE.InstancedMesh(new THREE.CircleGeometry(0.09, 10).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x8fc1ff, transparent: true, opacity: 0.85, depthWrite: false }), 9), titik = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 20).rotateY(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd25e, transparent: true, opacity: 0.9, depthTest: false })), M4 = new THREE.Matrix4(); jalur.frustumCulled = false; jalur.renderOrder = 3; ctx.scene.add(jalur, titik);
    g.onEnd(() => { player.pace = 1; player.setSeated(false); for (const o of [ring, jalur, titik]) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } });
    const b = { x: cx, z: cz, y: 0, vx: 0, vy: 0, vz: 0, own: null, last: null, cool: 0 }; let time = 90, sc = [0, 0], live = false, power = -1, press = 0;
    const kickB = g.button('SEPAK', 'a emas'), passB = g.button('HANTAR', 'b');
    const lepas = (o, tx, tz, v, up) => { if (b.own !== o) return; const d = hypot(tx - b.x, tz - b.z) || 1; Object.assign(b, { vx: (tx - b.x) / d * v, vz: (tz - b.z) / d * v, vy: up, own: null, last: o, cool: 0.35 }); audio.sfx('sepak'); world.fx.puff(b.x, 0, b.z, 3); };
    // the leg swings at once; the ball leaves on the frame the boot reaches it (about 0.05 s later)
    const kick = (o, tx, tz, v, up = 0) => { if (o.kicking) return; o.kicking = true; rembat(g, o.saya ? player.avatar : o.n.avatar, o.saya ? kakiPemain(player) : kakiKawan(o.n), 0.42, 0.34).then(() => { o.kicking = false; if (!g.over && live) lepas(o, tx, tz, v, up); }); };
    const halaan = () => { const aim = cos(me.yaw - PI / 2) > 0.2 ? b.z + (cx + X - b.x) / Math.tan(me.yaw) : cz, gz = clamp(aim, cz - 2.6, cz + 2.6), to = Math.atan2(cx + X - b.x, gz - b.z); return { gz, ok: abs(Math.atan2(sin(to - me.yaw), cos(to - me.yaw))) < 0.9 }; };
    const down = () => { if (power < 0) power = 0; }, up = () => { if (power < 0) return; const p = min(1, power / 0.7); power = -1; if (!live || b.own !== me) return; const goalX = cx + X, { gz, ok } = halaan(); if (ok) kick(me, goalX + 0.5, gz, 9 + p * 8, p * 2.6); else kick(me, b.x + sin(me.yaw) * 5, b.z + cos(me.yaw) * 5, 7 + p * 9, p * 2.5); };
    const pass = () => { if (live && b.own === me) { const m = all[1], v = m.n.walk; kick(me, m.p.x + (v ? 1.2 : 0), m.p.z, 5 + hypot(m.p.x - b.x, m.p.z - b.z) * 0.75); } };
    kickB.onpointerdown = (e) => { e.preventDefault(); down(); }; kickB.onpointerup = kickB.onpointerleave = up; passB.onpointerdown = (e) => { e.preventDefault(); pass(); }; g.onKey = (c, on) => { if (c === 'Space') (on ? down : up)(); else if (on && (c === 'KeyE' || c === 'KeyQ')) pass(); };
    const show = () => g.score(`<span class="biru">Biru</span><b>${sc[0]} - ${sc[1]}</b><span class="merah">Merah</span><span>${Math.floor(time / 60)}:${String(Math.ceil(time % 60) % 60).padStart(2, '0')}</span>`);
    /** after a goal the ball runs on into the net */
    const gelongsor = (dt) => { const s = b.gol, x1 = cx + s * (X + 1.1); b.x += b.vx * dt; b.z += b.vz * dt; b.vy -= 9.8 * dt; b.y = max(0, b.y + b.vy * dt); if ((b.x - x1) * s > 0) { if (!b.jaring) { b.jaring = true; nets[s > 0 ? 0 : 1].hit(b.z, b.y, hypot(b.vx, b.vz)); } b.x = x1; b.vx *= -0.1; b.vz *= 0.3; } b.z = clamp(b.z, cz - HALF_W + 0.1, cz + HALF_W - 0.1); roll(ball, b.vx * dt, b.vz * dt); };
    async function kickoff(first, tim = 0) {
      live = false; Object.assign(b, { x: cx, z: cz, y: 0, vx: 0, vy: 0, vz: 0, own: null, cool: 0, gol: 0, jaring: false }); player.cameraRelease(); all.forEach((o, i) => { const [x, z] = home[i]; o.kicking = false; if (o.saya) { player.teleport(cx + x, cz + z, PI / 2); player.camera.dist = 8; player.camera.pitch = 0.5; player.snap(); } else { o.n.stop(); o.p.set(cx + x, 0, cz + z); o.n.setFace(o.tim ? -PI / 2 : PI / 2); } });
      if (!first && tim) { b.x = cx + 3; b.z = cz - 3; b.own = all[3]; } // whoever let the goal in starts with the ball
      show(); player.freeze(); for (const w of first ? ['3', '2', '1'] : []) { if (g.over) break; g.big(w); audio.sfx('klik'); await g.wait(0.75); } if (!g.over) { g.big('Mula!', 'emas'); audio.sfx('wisel'); } player.unfreeze(); live = true;
    }
    /** keepers throw themselves at a shot that comes close */
    function terkam(o, dt) {
      const s = o.tim ? -1 : 1, shot = !b.own && b.vx * -s > 4 && hypot(b.x - o.p.x, b.z - o.p.z) < 3.4; o.d = clamp((o.d ?? 0) + (shot ? dt / 0.28 : -dt / 0.4), 0, 1); if (shot) o.dz = clamp((b.z - o.p.z) * -s, -1, 1);
      if (o.d > 0 && b.own !== o) { o.n.pose = 'terjun'; o.n.setFace(s * PI / 2); terbang(o.n.avatar, o.dz ?? 0, o.d, clamp(b.y - 0.8, 0, 1)); } else if (o.n.pose === 'terjun') { o.n.pose = null; berdiri(o.n.avatar); }
    }
    function ai(o, dt) {
      const s = o.tim ? -1 : 1, gx = cx + s * X, ownX = cx - s * X, mates = all.filter((q) => q.tim === o.tim && !q.gk), foes = all.filter((q) => q.tim !== o.tim && !q.gk), v = o.tim ? L.v : 4.6;
      if (o.gk) { if (b.own === o) { o.hold = (o.hold ?? 0) + dt; if (o.hold > 0.9) { o.hold = 0; const free = (q) => min(...foes.map((f) => hypot(f.p.x - q.p.x, f.p.z - q.p.z))), m = mates.sort((q, w) => free(w) - free(q))[0]; kick(o, m.p.x, m.p.z, 11, 2); } return; } const near = hypot(b.x - o.p.x, b.z - o.p.z); if (near < 5.5 && b.own && b.own.tim !== o.tim) { pergi(o.n, ownX + (b.x - ownX) * 0.45, cz + (b.z - cz) * 0.5, o.tim ? L.kp + 0.6 : 3.4); return; } pergi(o.n, ownX + s * (near < 3 && !b.own ? 1.6 : 0.6), clamp(!b.own && b.vx * s < -3 ? b.z + b.vz * ((ownX - b.x) / b.vx) : cz + (b.z - cz) * 0.35, cz - 1.9, cz + 1.9), o.tim ? L.kp : 3.8); return; }
      if (b.own === o) {
        o.t = (o.t ?? 0) + dt; const d = hypot(gx - o.p.x, cz - o.p.z), hot = min(...foes.map((f) => hypot(f.p.x - o.p.x, f.p.z - o.p.z)));
        if (d < (o.tim ? L.far : 8) && o.t > 0.5) { const e = o.tim ? L.err : 0.8, k = all.find((q) => q.gk && q.tim !== o.tim), z = (k.p.z > cz ? cz - 1.6 : cz + 1.6) + (Math.random() - 0.5) * 2 * e; o.t = 0; return kick(o, gx + s, z, 11 + lv * 1.5, 1.2); }
        const m = mates.find((q) => q !== o); if (m && hot < 1.5 && o.t > 0.6 && (m.p.x - o.p.x) * s > -3 && (o.tim ? lv > 0 : true)) { o.t = 0; return kick(o, m.p.x + s, m.p.z, 5 + hypot(m.p.x - b.x, m.p.z - b.z) * 0.8); }
        const f = foes.find((q) => (q.p.x - o.p.x) * s > 0 && hypot(q.p.x - o.p.x, q.p.z - o.p.z) < 2.6), dodge = f ? (f.p.z > o.p.z ? -2.5 : 2.5) : 0; pergi(o.n, o.p.x + s * 3, clamp(o.p.z + dodge + clamp(cz - o.p.z, -1, 1), cz - Z + 1, cz + Z - 1), v * 0.86); return;
      }
      o.t = 0; const mine = b.own?.tim === o.tim, chase = mates.filter((q) => !q.saya || b.own == null).sort((p, q) => hypot(p.p.x - b.x, p.p.z - b.z) - hypot(q.p.x - b.x, q.p.z - b.z))[0];
      if (mine) pergi(o.n, clamp(b.x + s * 4.5, cx - X + 2, cx + X - 3), clamp(cz + (b.z > cz ? -4 : 4), cz - Z, cz + Z), v); else if (chase === o || (o.tim && lv === 2 && b.own === me)) pergi(o.n, b.x + b.vx * 0.25, b.z + b.vz * 0.25, v); else pergi(o.n, b.x + (ownX - b.x) * 0.35, b.z + (cz - b.z) * 0.35, v);
    }
    function bantu() {
      const mine = b.own === me, m = all[1], d = hypot(m.p.x - b.x, m.p.z - b.z), jelas = mine && d > 2 && !all.some((q) => { if (q.tim === 0) return false; const k = clamp(((q.p.x - b.x) * (m.p.x - b.x) + (q.p.z - b.z) * (m.p.z - b.z)) / (d * d), 0, 1); return hypot(b.x + (m.p.x - b.x) * k - q.p.x, b.z + (m.p.z - b.z) * k - q.p.z) < 0.9; });
      jalur.visible = jelas; if (jelas) { for (let i = 0; i < 9; i++) { const k = (i + 1 + (time * -3 % 1 + 1) % 1) / 10.5; jalur.setMatrixAt(i, M4.makeTranslation(b.x + (m.p.x - b.x) * k, 0.06, b.z + (m.p.z - b.z) * k)); } jalur.instanceMatrix.needsUpdate = true; }
      const h = mine && cx + X - b.x < 11 ? halaan() : null; titik.visible = !!h?.ok; if (h) { titik.position.set(cx + X - 0.05, 0.35 + max(0, power) * 0.9, h.gz); titik.scale.setScalar(1.5 - min(1, max(0, power) / 0.7) * 0.6); }
    }
    g.tick((dt) => {
      if (power >= 0) power += dt; kickB.classList.toggle('on', power >= 0); ring.position.set(me.p.x, 0.05, me.p.z); kickB.style.opacity = passB.style.opacity = b.own === me ? 1 : 0.55; if (!live) { jalur.visible = titik.visible = false; if (b.gol) gelongsor(dt); ball.position.set(b.x, b.y, b.z); return; }
      player.pace = b.own === me ? 0.68 : 1; time -= dt; bantu(); show(); for (const o of all) if (!o.saya) { ai(o, dt); if (o.gk) terkam(o, dt); } me.p.x = clamp(me.p.x, cx - X - 0.6, cx + X + 0.6); me.p.z = clamp(me.p.z, cz - Z - 0.8, cz + Z + 0.8);
      b.cool -= dt; const px = b.x, pz = b.z;
      if (b.own) {
        const o = b.own, k = 1 - Math.exp(-dt * (o.gk ? 16 : 20)), tap = o.gk ? 0 : abs(sin((o.saya ? player.avatar : o.n.avatar).phase)), sp = o.saya ? hypot(player.velocity.x, player.velocity.z) : o.n.walk ? 3 : 0, d = o.gk ? 0.3 : 0.42 + 0.3 * tap * min(1, sp / 2.5); b.x += (o.p.x + sin(o.yaw) * d - b.x) * k; b.z += (o.p.z + cos(o.yaw) * d - b.z) * k; b.y += ((o.gk ? 0.58 : 0) - b.y) * k; if (o.gk && !o.kicking) o.n.pose = 'dakap'; if (!o.gk && tap > 0.92 && sp > 1) { if (!b.sentuh) { b.sentuh = true; if (o.saya) audio.sfx('sepak', 0.025); } } else b.sentuh = false;
        const f = o.gk ? null : all.find((q) => q.tim !== o.tim && (!q.gk || q.tim) && hypot(q.p.x - b.x, q.p.z - b.z) < 1); press = f ? press + dt : press - sign(press) * min(abs(press), dt); if (f && press > (f.saya ? 0.45 : o.saya ? L.take : 0.6)) { b.own = f; press = -0.5; if (f.saya) { g.big('Rampas!'); audio.sfx('pilih'); } }
      } else {
        const fr = Math.exp(-dt * (b.y > 0.05 ? 0.15 : 0.9)); b.vx *= fr; b.vz *= fr; b.vy -= 9.8 * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; if (b.y < 0) { b.y = 0; b.vy = b.vy < -1 ? -b.vy * 0.45 : 0; }
        const dx = b.x - cx, dz = b.z - cz; if (abs(dz) > Z) { b.z = cz + sign(dz) * Z; b.vz *= -0.6; }
        if (abs(dx) > X) { if (abs(dz) < HALF_W && b.y < TALL) { const t = dx > 0 ? 0 : 1; sc[t]++; live = false; b.gol = sign(dx); show(); ramai(t ? 'clap' : 'sorak', 1.6); player.cameraFocus({ x: cx + sign(dx) * (X - 0.8), y: 0.9, z: cz + dz * 0.5 }, 6, 0.24, -sign(dx) * (PI / 2) - sign(dz || 1) * 0.5); g.big(t ? 'Gol Merah' : 'GOLLL!', t ? '' : 'emas'); audio.sfx(t ? 'pilih' : 'sorak'); if (!t) { ctx.bus.emit('padang:gol'); world.fx.confetti({ x: b.x, y: 0, z: b.z }); player.emote('sorak', 1.4); for (const o of all) if (o.tim === 0 && !o.saya) { o.n.stop(); o.n.pose = 'sorak'; setTimeout(() => { o.n.pose = null; }, 1400); } } g.wait(1.9).then(() => { if (!g.over && time > 0) kickoff(false, 1 - t); }); } else { b.x = cx + sign(dx) * X; b.vx *= -0.6; } }
        if (live) for (const o of all) { const r = o.gk ? (o.tim ? L.reach : 0.95) : 0.62; if ((o !== b.last || b.cool < -0.4) && (b.cool < 0.2 || o.tim !== b.last?.tim) && !o.kicking && b.y < (o.gk ? 1.9 : 1.1) && hypot(o.p.x - b.x, o.p.z - b.z) < r) { b.own = o; b.vx = b.vz = b.vy = 0; press = 0; o.hold = 0; if (o.gk) { g.big('Tangkap!'); ramai('clap', 1); } break; } }
      }
      ball.position.set(b.x, b.y, b.z); roll(ball, b.x - px, b.z - pz);
    });
    await kickoff(true); await g.until(() => time <= 0); if (g.over) return null; live = false; audio.sfx('wisel'); g.big('Tamat!'); await g.wait(1.3);
    const d = sc[0] - sc[1]; return { skor: d * 10 + sc[0], teks: `Biru ${sc[0]} - ${sc[1]} Merah`, bintang: d >= 2 ? 3 : d === 1 ? 2 : d === 0 ? 1 : 0 };
  },
};
