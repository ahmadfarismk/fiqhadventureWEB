// The football field: penalty kicks, goalkeeping, and a three-a-side match.
import { clamp, pergi } from './kit.js';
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
const dive = (n, dz, k) => { n.avatar.fig.rotation.z = clamp(dz, -1, 1) * 1.15 * k; n.avatar.fig.position.y = 0.25 * k * abs(clamp(dz, -1, 1)); };

export const penalti = {
  id: 'penalti', nama: 'Sepakan Penalti', ikon: '⚽', cara: ['Halakan tetikus ke gawang, tekan dan tahan untuk kuasa, kemudian lepas. Atau guna WASD dan Space.', 'Sentuh gawang, tahan untuk kuasa, kemudian lepas.'],
  async main(ctx, lv, g) {
    const { player, ui, audio, world } = ctx, F = pinjam(ctx, g), gx = F.cx + 16, sx = gx - 8, { cz, ball } = F, N = 5, hits = [], aim = sasaran(ctx, g, gx, cz);
    const K = [{ react: 0.36, v: 2.6, sway: 0, reach: 0.62 }, { react: 0.24, v: 3.6, sway: 0.5, reach: 0.72 }, { react: 0.14, v: 4.6, sway: 0.9, reach: 0.8 }][lv];
    const kp = F.npc([gx - 0.35, cz], { ...KIT.gol, preset: undefined }, -PI / 2); kp.pose = 'sedia';
    const mark = ui.el('div', 'mg-aim'), bar = ui.el('div', 'mg-power', '<i></i>'); g.box.append(mark, bar); let charge = -1, shot = null, t = 0;
    player.teleport(sx - 1.1, cz + 0.75, PI / 2); aim.shot(); player.snap();
    aim.press = () => { if (!shot && charge < 0) charge = 0; }; aim.release = () => { if (charge > 0.08 && !shot) { const p = tri(charge); shot = { p, z: ax(), y: aim.y }; } charge = -1; };
    const tri = (c) => { const x = c % 2; return x < 1 ? x : 2 - x; }, ax = () => clamp(aim.z + sin(t * (2.1 + lv * 0.6)) * [0, 0.18, 0.34][lv], cz - 3.2, cz + 3.2);
    g.tick((dt) => { t += dt; if (charge >= 0) charge += dt * [0.95, 1.2, 1.5][lv]; bar.firstChild.style.bottom = (charge >= 0 ? tri(charge) * 100 : 0) + '%'; mark.style.opacity = shot ? 0.25 : 1; aim.px(mark, shot ? shot.z : ax(), shot ? shot.y : aim.y); });
    for (let i = 0; i < N && !g.over; i++) {
      g.score(`Penalti ${pips(N, hits)}`); g.tip(i ? '' : 'Lepas ketika garis putih di bahagian hijau'); shot = null; ball.position.set(sx, 0, cz); kp.root.position.set(gx - 0.35, 0, cz); kp.root.rotation.y = -PI / 2; dive(kp, 0, 0); player.teleport(sx - 1.1, cz + 0.75, PI / 2); aim.shot();
      await g.until(() => { kp.root.position.z = cz + sin(t * 1.9) * K.sway; return shot; }); if (g.over) break; g.tip('');
      player.emote('tendang0', 0.22); await g.wait(0.2); player.emote('tendang', 0.4); audio.sfx('sepak');
      const { p } = shot, soft = p < 0.45, tz = shot.z, ty = shot.y + max(0, p - 0.82) * 7, T = 8 / (soft ? 7 + p * 6 : 11 + p * 9), kz0 = kp.root.position.z; let res = null;
      await g.until((s, dt) => {
        const k = min(1, s / T); ball.position.set(sx + (gx - sx) * k, (ty - R) * k + sin(PI * k) * 0.35, cz + (tz - cz) * k); roll(ball, dt * 16, 0);
        const go = clamp(tz, cz - 1.9, cz + 1.9) - kz0, move = clamp(max(0, s - K.react) * K.v, 0, abs(go)); kp.root.position.z = kz0 + sign(go) * move; dive(kp, go / 1.4, clamp((s - K.react) / 0.25, 0, 1)); return k >= 1;
      }); if (g.over) break;
      const off = abs(tz - cz), dk = abs(tz - kp.root.position.z), inside = off < HALF_W - 0.1 && ty < TALL - 0.08, post = !inside && off < HALF_W + 0.16 && ty < TALL + 0.16;
      if (post) res = 'Kena tiang!'; else if (!inside) res = ty > TALL ? 'Terlalu tinggi!' : 'Tersasar!'; else if (dk < K.reach && ty < 1.95) res = 'Diselamatkan!'; hits.push(!res);
      g.score(`Penalti ${pips(N, hits)}`); g.big(res ?? 'GOL!', res ? '' : 'emas'); audio.sfx(res ? 'pilih' : 'sorak'); player.emote(res ? 'think' : 'sorak', 1.3); if (!res) world.fx.confetti({ x: gx - 0.5, y: 0, z: tz });
      const back = res && !/Ter/.test(res), vz = (tz - cz) * 0.5; await g.until((s, dt) => { ball.position.x += (back ? -3.2 : res ? 7 : 1.6 * max(0, 1 - s * 2)) * dt * max(0, 1 - s); ball.position.z += vz * dt * max(0, 1 - s); ball.position.y = max(0, ball.position.y - 5 * s * dt); return s > 1.35; });
    }
    if (g.over) return null; const n = hits.filter(Boolean).length; return { skor: n, teks: `${n} / ${N} gol`, bintang: n >= 5 ? 3 : n >= 4 ? 2 : n >= 2 ? 1 : 0 };
  },
};

const GLOVE = `<svg viewBox="0 0 84 84"><g fill="#fff" stroke="#0E1A33" stroke-width="5" stroke-linejoin="round"><path d="M10 40V20a6 6 0 0 1 11 0v-6a6 6 0 0 1 11 0v24l6 4v22H14z"/><path d="M74 40V20a6 6 0 0 0-11 0v-6a6 6 0 0 0-11 0v24l-6 4v22h24z"/></g><path d="M14 66h24v9H14zM46 66h24v9H46z" fill="#E0A03C" stroke="#0E1A33" stroke-width="5"/></svg>`;
export const jagagol = {
  id: 'jagagol', nama: 'Jaga Gol', ikon: '🧤', cara: ['Bawa sarung tangan ke bulatan emas sebelum bola sampai. Guna tetikus atau WASD.', 'Seret sarung tangan ke bulatan emas sebelum bola sampai.'],
  async main(ctx, lv, g) {
    const { player, ui, audio, world } = ctx, F = pinjam(ctx, g), gx = F.cx + 16, sx = gx - 8.5, { cz, ball } = F, N = 10, hits = [], aim = sasaran(ctx, g, gx, cz), glove = ui.el('div', 'mg-glove', GLOVE), ring = ui.el('div', 'mg-ring'); g.box.append(ring, glove); ring.style.opacity = 0;
    const st = F.npc([sx - 1.6, cz + 0.5], KIT.merah, PI / 2), G = { z: cz, y: 1 }, reach = [0.72, 0.56, 0.46][lv]; player.teleport(gx - 0.5, cz, -PI / 2); aim.shot(); player.snap(); player.holdAnim('sedia'); aim.shot();
    g.onEnd(() => { player.avatar.fig.rotation.z = 0; player.avatar.fig.position.y = 0; });
    g.tick((dt) => { const k = 1 - Math.exp(-dt * 13); G.z += (aim.z - G.z) * k; G.y += (aim.y - G.y) * k; aim.px(glove, G.z, G.y); const p = player.root.position, tz = clamp(G.z, cz - 1.9, cz + 1.9); p.z += clamp(tz - p.z, -5 * dt, 5 * dt); const l = clamp((G.z - p.z) * 1.6, -1, 1); player.avatar.fig.rotation.z += (l * 0.9 - player.avatar.fig.rotation.z) * k; player.avatar.fig.position.y = abs(player.avatar.fig.rotation.z) * 0.18; });
    // a fixed sequence of corners, so every child gets the same ten shots on a level
    const S = [[0.2, 0.9], [-1.4, 0.5], [1.5, 0.7], [-0.6, 1.7], [1.7, 1.6], [-1.8, 1.5], [0.9, 0.3], [-1.9, 0.4], [1.9, 1.8], [-1.6, 1.8]];
    for (let i = 0; i < N && !g.over; i++) {
      g.score(`Jaga Gol ${pips(N, hits)}`); g.tip(i ? '' : 'Bola pertama datang... sedia!'); ball.position.set(sx, 0, cz); st.stop(); st.root.position.set(sx - 1.6, 0, cz + 0.5); st.root.rotation.y = PI / 2; ring.style.opacity = 0; await g.wait(0.75); if (g.over) break;
      const [dz, y] = S[i], side = lv === 1 && i % 2 ? -1 : 1, z = cz + dz * side, T = [1.5, 1.08, 0.82][lv] * (1 - i * 0.025), bend = lv === 2 ? (i % 2 ? 1 : -1) * 1.3 : lv ? (i % 3 - 1) * 0.6 : 0;
      st.pose = 'tendang0'; pergi(st, sx - 0.5, cz + 0.2, 4); await g.wait(0.3); st.stop(); st.pose = 'tendang'; audio.sfx('sepak'); g.tip(''); ring.style.opacity = 1;
      await g.until((s, dt) => { const k = min(1, s / T); ball.position.set(sx + (gx - 0.3 - sx) * k, (y - R) * k + sin(PI * k) * 0.45, cz + (z - cz) * k + sin(PI * k) * bend); roll(ball, dt * 14, 0); aim.px(ring, z, y, 2.6 - 1.6 * k); return k >= 1; }); st.pose = null; if (g.over) break;
      const ok = hypot(G.z - z, G.y - y) < reach; hits.push(ok); ring.style.opacity = 0; g.score(`Jaga Gol ${pips(N, hits)}`); g.big(ok ? 'Tangkap!' : 'Masuk!', ok ? 'emas' : ''); audio.sfx(ok ? 'betul' : 'pilih'); if (ok) world.fx.puff(gx - 0.5, y, z, 6);
      await g.until((s, dt) => { ball.position.x += (ok ? -4 : 1.4) * dt * max(0, 1 - s); ball.position.y = max(0, ball.position.y - 5 * s * dt); return s > 0.7; });
    }
    if (g.over) return null; const n = hits.filter(Boolean).length; return { skor: n, teks: `${n} / ${N} tangkapan`, bintang: n >= 9 ? 3 : n >= 7 ? 2 : n >= 4 ? 1 : 0 };
  },
};

export const perlawanan = {
  id: 'perlawanan', nama: 'Perlawanan 3 Lawan 3', ikon: '🏆', cara: ['Kamu pasukan Biru, serang gawang kanan. WASD gerak, Shift lari, tahan Space untuk sepak, E untuk hantar.', 'Kamu pasukan Biru, serang gawang kanan. Tahan SEPAK untuk kuasa, HANTAR kepada kawan.'],
  async main(ctx, lv, g) {
    const { player, audio, world, THREE } = ctx, F = pinjam(ctx, g), { cx, cz, ball } = F, X = 16, Z = 10.8, L = [{ v: 4.1, take: 0.42, err: 1.3, far: 7, kp: 2.8, reach: 0.75 }, { v: 4.45, take: 0.34, err: 1.1, far: 8, kp: 3.35, reach: 0.84 }, { v: 4.65, take: 0.3, err: 1, far: 8.5, kp: 3.6, reach: 0.88 }][lv];
    const me = { p: player.position, tim: 0, saya: true, get yaw() { return player.root.rotation.y; } }, mk = (tim, x, z, gk) => { const n = F.npc([cx + x, cz + z], { ...(gk ? KIT.gol : tim ? KIT.merah : KIT.biru), skinIdx: (abs(x) + tim) % 4 | 0 }, tim ? -PI / 2 : PI / 2); return { n, p: n.root.position, tim, gk, get yaw() { return n.root.rotation.y; } }; };
    const all = [me, mk(0, -4, 4), mk(0, -X + 0.7, 0, true), mk(1, 4, -3), mk(1, 6, 4), mk(1, X - 0.7, 0, true)], home = [[-2.5, 0], [-4, 4.5], [-X + 0.7, 0], [3, -3], [6, 4], [X - 0.7, 0]];
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.54, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd25e, transparent: true, opacity: 0.9, depthWrite: false })); ring.renderOrder = 3; ctx.scene.add(ring); g.onEnd(() => { player.pace = 1; ring.removeFromParent(); ring.geometry.dispose(); ring.material.dispose(); });
    const b = { x: cx, z: cz, y: 0, vx: 0, vy: 0, vz: 0, own: null, last: null, cool: 0 }; let time = 90, sc = [0, 0], live = false, power = -1, press = 0;
    const kickB = g.button('SEPAK', 'a emas'), passB = g.button('HANTAR', 'b');
    const kick = (o, tx, tz, v, up = 0) => { const d = hypot(tx - b.x, tz - b.z) || 1; Object.assign(b, { vx: (tx - b.x) / d * v, vz: (tz - b.z) / d * v, vy: up, own: null, last: o, cool: 0.35 }); audio.sfx('sepak'); if (o.saya) player.emote('tendang', 0.3); else { o.n.pose = 'tendang'; setTimeout(() => { o.n.pose = null; }, 300); } };
    const down = () => { if (power < 0) power = 0; }, up = () => { if (power < 0) return; const p = min(1, power / 0.7); power = -1; if (!live || b.own !== me) return; const goalX = cx + X, aim = cos(me.yaw - PI / 2) > 0.2 ? b.z + (goalX - b.x) / Math.tan(me.yaw) : cz, gz = clamp(aim, cz - 2.6, cz + 2.6), to = Math.atan2(cx + X - b.x, gz - b.z), off = abs(Math.atan2(sin(to - me.yaw), cos(to - me.yaw))); if (off < 0.9) kick(me, goalX + 0.5, gz, 9 + p * 8, p * 2.6); else kick(me, b.x + sin(me.yaw) * 5, b.z + cos(me.yaw) * 5, 7 + p * 9, p * 2.5); };
    const pass = () => { if (live && b.own === me) { const m = all[1], v = m.n.walk; kick(me, m.p.x + (v ? 1.2 : 0), m.p.z, 5 + hypot(m.p.x - b.x, m.p.z - b.z) * 0.75); } };
    kickB.onpointerdown = (e) => { e.preventDefault(); down(); }; kickB.onpointerup = kickB.onpointerleave = up; passB.onpointerdown = (e) => { e.preventDefault(); pass(); }; g.onKey = (c, on) => { if (c === 'Space') (on ? down : up)(); else if (on && (c === 'KeyE' || c === 'KeyQ')) pass(); };
    const show = () => g.score(`<span class="biru">Biru</span><b>${sc[0]} - ${sc[1]}</b><span class="merah">Merah</span><span>${Math.floor(time / 60)}:${String(Math.ceil(time % 60) % 60).padStart(2, '0')}</span>`);
    async function kickoff(first, tim = 0) {
      live = false; Object.assign(b, { x: cx, z: cz, y: 0, vx: 0, vy: 0, vz: 0, own: null, cool: 0 }); all.forEach((o, i) => { const [x, z] = home[i]; if (o.saya) { player.teleport(cx + x, cz + z, PI / 2); player.camera.dist = 8; player.camera.pitch = 0.5; player.snap(); } else { o.n.stop(); o.p.set(cx + x, 0, cz + z); o.n.setFace(o.tim ? -PI / 2 : PI / 2); } });
      if (!first && tim) { b.x = cx + 3; b.z = cz - 3; b.own = all[3]; } // whoever let the goal in starts with the ball
      show(); player.freeze(); for (const w of first ? ['3', '2', '1'] : []) { if (g.over) break; g.big(w); audio.sfx('klik'); await g.wait(0.75); } if (!g.over) { g.big('Mula!', 'emas'); audio.sfx('wisel'); } player.unfreeze(); live = true;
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
    g.tick((dt) => {
      if (power >= 0) power += dt; kickB.classList.toggle('on', power >= 0); ring.position.set(me.p.x, 0.05, me.p.z); kickB.style.opacity = passB.style.opacity = b.own === me ? 1 : 0.55; if (!live) { ball.position.set(b.x, b.y, b.z); return; }
      player.pace = b.own === me ? 0.68 : 1; time -= dt; show(); for (const o of all) if (!o.saya) ai(o, dt); me.p.x = clamp(me.p.x, cx - X - 0.6, cx + X + 0.6); me.p.z = clamp(me.p.z, cz - Z - 0.8, cz + Z + 0.8);
      b.cool -= dt; const px = b.x, pz = b.z;
      if (b.own) {
        const o = b.own, k = 1 - Math.exp(-dt * 16), d = o.gk ? 0.4 : 0.55; b.x += (o.p.x + sin(o.yaw) * d - b.x) * k; b.z += (o.p.z + cos(o.yaw) * d - b.z) * k; b.y += ((o.gk ? 0.7 : 0) - b.y) * k;
        const f = o.gk ? null : all.find((q) => q.tim !== o.tim && (!q.gk || q.tim) && hypot(q.p.x - b.x, q.p.z - b.z) < 1); press = f ? press + dt : press - sign(press) * min(abs(press), dt); if (f && press > (f.saya ? 0.45 : o.saya ? L.take : 0.6)) { b.own = f; press = -0.5; if (f.saya) { g.big('Rampas!'); audio.sfx('pilih'); } }
      } else {
        const fr = Math.exp(-dt * (b.y > 0.05 ? 0.15 : 0.9)); b.vx *= fr; b.vz *= fr; b.vy -= 9.8 * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; if (b.y < 0) { b.y = 0; b.vy = b.vy < -1 ? -b.vy * 0.45 : 0; }
        const dx = b.x - cx, dz = b.z - cz; if (abs(dz) > Z) { b.z = cz + sign(dz) * Z; b.vz *= -0.6; }
        if (abs(dx) > X) { if (abs(dz) < HALF_W && b.y < TALL) { const t = dx > 0 ? 0 : 1; sc[t]++; live = false; show(); g.big(t ? 'Gol Merah' : 'GOLLL!', t ? '' : 'emas'); audio.sfx(t ? 'pilih' : 'sorak'); if (!t) { ctx.bus.emit('padang:gol'); world.fx.confetti({ x: b.x, y: 0, z: b.z }); player.emote('sorak', 1.4); for (const o of all) if (o.tim === 0 && !o.saya) { o.n.stop(); o.n.pose = 'sorak'; setTimeout(() => { o.n.pose = null; }, 1400); } } b.vx *= 0.1; b.vz *= 0.1; g.wait(1.6).then(() => { if (!g.over && time > 0) kickoff(false, 1 - t); }); } else { b.x = cx + sign(dx) * X; b.vx *= -0.6; } }
        if (live) for (const o of all) { const r = o.gk ? (o.tim ? L.reach : 0.95) : 0.62; if ((o !== b.last || b.cool < -0.4) && (b.cool < 0.2 || o.tim !== b.last?.tim) && b.y < (o.gk ? 1.9 : 1.1) && hypot(o.p.x - b.x, o.p.z - b.z) < r) { b.own = o; b.vx = b.vz = b.vy = 0; press = 0; o.hold = 0; if (o.gk) g.big('Tangkap!'); break; } }
      }
      ball.position.set(b.x, b.y, b.z); roll(ball, b.x - px, b.z - pz);
    });
    await kickoff(true); await g.until(() => time <= 0); if (g.over) return null; live = false; audio.sfx('wisel'); g.big('Tamat!'); await g.wait(1.3);
    const d = sc[0] - sc[1]; return { skor: d * 10 + sc[0], teks: `Biru ${sc[0]} - ${sc[1]} Merah`, bintang: d >= 2 ? 3 : d === 1 ? 2 : d === 0 ? 1 : 0 };
  },
};
