// Games around the village: congkak at the Balai Raya, fishing off the jetty, and the bicycle time trial.
import { clamp } from './kit.js';
import { baru, boleh, main as sow, pilih, tamat } from './congkak-logik.js';
import { buildVehicle, SEAT } from '../world/vehicles.js';

const HUE = ['#ffd25e', '#ff8fb8', '#8fd6ff', '#a6e08a', '#fff'];
export const congkak = {
  id: 'congkak', nama: 'Congkak', ikon: '🥥', cara: ['Pilih satu lubang di baris bawah. Biji ditabur satu-satu ikut arah jam. Habis di rumah kamu, main lagi! Siapa paling banyak biji, menang.'],
  async main(ctx, lv, g) {
    const { ui, audio, player, world } = ctx, wrap = ui.el('div', 'ck-wrap'), say = ui.el('div', 'ck-say'), board = ui.el('div', 'ck'), cells = []; wrap.append(say, board); g.box.prepend(wrap); g.tip(''); player.freeze(); g.onEnd(() => player.unfreeze());
    // top row: their houses left to right 8..14; bottom: mine right to left, so sowing runs clockwise
    const place = (i) => (i === 15 ? '1 / 9 / 3 / 10' : i === 7 ? '1 / 1 / 3 / 2' : i < 7 ? `2 / ${8 - i}` : `1 / ${i - 6}`); let h = baru([4, 5, 7][lv]), turn = 0, tap = null;
    for (let i = 0; i < 16; i++) { const st = i % 8 === 7, c = ui.el(st ? 'div' : 'button', st ? 'rumah' : ''); c.style.gridArea = place(i); if (!st) c.onclick = () => tap?.(i); cells.push(c); board.appendChild(c); }
    const draw = (q, at = -1) => { q.forEach((n, i) => { const c = cells[i], st = i % 8 === 7; if (c.n !== n) { c.n = n; c.innerHTML = Array.from({ length: Math.min(n, st ? 26 : 12) }, (_, k) => { const a = k * 2.4, r = Math.sqrt(k / (st ? 26 : 12)) * 30; return `<s style="left:${(st ? 40 : 38) + Math.cos(a) * r}%;top:${(st ? 44 : 34) + Math.sin(a) * r * (st ? 1.1 : 0.9)}%;background:${HUE[(k + i) % 5]}"></s>`; }).join('') + `<em>${n}</em>`; } c.classList.toggle('kini', i === at); if (!st) { const can = !!tap && i < 7 && n > 0; c.classList.toggle('boleh', can); c.disabled = !can; c.setAttribute('aria-label', `Lubang ${i % 8 + 1}, ${n} biji`); } }); g.score(`<span>Kamu</span><b>${q[7]} - ${q[15]}</b><span>Pak Long</span>`); };
    world.getNpc('karim')?.lookAt(player.position.x, player.position.z);
    while (!tamat(h) && !g.over) {
      if (!boleh(h, turn).length) { turn = 1 - turn; continue; } let i;
      if (turn === 0) { say.textContent = 'Giliran kamu. Pilih lubang di bawah.'; const p = new Promise((r) => { tap = (k) => { if (k < 7 && h[k]) r(k); }; }); draw(h); i = await Promise.race([p, g.until(() => false)]); tap = null; if (g.over) break; } else { say.textContent = 'Pak Long sedang berfikir...'; draw(h); await g.wait(0.9); i = pilih(h, 1, lv); }
      const steps = [], r = sow(h, i, turn, (q, at) => steps.push([q.slice(), at])), pace = Math.max(0.05, Math.min(0.2, 5 / steps.length)); say.textContent = turn ? 'Pak Long menabur biji...' : 'Kamu menabur biji...';
      for (const [q, at] of steps) { draw(q, at); audio.sfx('klik', 0.05); await g.wait(pace); if (g.over) return null; } h = r.h; draw(h); if (r.lagi && !tamat(h)) { g.big(turn ? 'Pak Long main lagi' : 'Main lagi!', turn ? '' : 'emas'); await g.wait(0.5); } else turn = 1 - turn;
    }
    if (g.over) return null; const d = h[7] - h[15]; say.textContent = d > 0 ? 'Kamu menang!' : d < 0 ? 'Pak Long menang. Seronok bermain!' : 'Seri!'; await g.wait(1.6);
    return { skor: d, teks: `${h[7]} - ${h[15]} biji`, bintang: d >= 10 ? 3 : d > 0 ? 2 : d > -12 ? 1 : 0 };
  },
};

const IKAN = [['Puyu', 0.55, 0.5], ['Tilapia', 0.75, 0.62], ['Keli', 0.95, 0.72], ['Patin', 1.15, 0.85], ['Toman', 1.45, 1]];
export const memancing = {
  id: 'memancing', nama: 'Memancing', ikon: '🎣', cara: ['Bila pelampung tenggelam, tekan Space atau klik. Kemudian tahan untuk naikkan kotak hijau dan kekalkan ikan di dalamnya.', 'Bila pelampung tenggelam, tekan TARIK. Kemudian tahan untuk naikkan kotak hijau dan kekalkan ikan di dalamnya.'],
  async main(ctx, lv, g) {
    const { THREE, player, ui, audio, scene, world } = ctx, [jx, jz] = [-106.6, 62], fx = jx - 5.2; ui.hud(false); g.onEnd(() => ui.hud(true)); player.freeze(); g.onEnd(() => player.unfreeze());
    player.teleport(jx, jz, -Math.PI / 2); player.holdAnim('pancing'); player.cameraFocus({ x: jx - 1.6, y: 1.0, z: jz }, 5.4, 0.3, Math.PI / 2 - 0.55); player.snap();
    const M = (c) => new THREE.MeshLambertMaterial({ color: c }), rod = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 2.4, 6).translate(0, 1.2, 0), M(0x8a5a33)), bob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), M(0xe8453c)), top = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 8, 0, 6.3, 0, 1.5), M(0xffffff)); bob.add(top); rod.add(pole); rod.rotation.z = 0.85; rod.position.set(jx - 0.32, 0.74, jz);
    const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.LineBasicMaterial({ color: 0xffffff })); line.frustumCulled = false; scene.add(rod, bob, line); g.onEnd(() => { for (const o of [rod, bob, line]) { o.removeFromParent(); o.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); }); } });
    const btn = g.button('TARIK', 'tengah emas'); let held = false, pressed = false, t = 0, dip = 0, pull = 0; const dn = () => { held = pressed = true; }, up = () => { held = false; };
    const layer = ui.el('div', 'mg-layer'); layer.style.cursor = 'pointer'; g.box.prepend(layer); for (const e of [btn, layer]) { e.onpointerdown = (q) => { q.preventDefault(); dn(); }; e.onpointerup = e.onpointercancel = e.onpointerleave = up; } g.onKey = (c, on) => { if (c === 'Space' || c === 'KeyE') (on ? dn : up)(); };
    const P = line.geometry.attributes.position, tip = new THREE.Vector3();
    g.tick((dt) => { t += dt; const water = -0.02; bob.position.set(fx + (jx - 1.2 - fx) * pull, water + Math.sin(t * 2.2) * 0.03 - dip * 0.22, jz + Math.sin(t * 0.7) * 0.12); rod.rotation.z += (0.85 - pull * 0.35 + dip * 0.12 - rod.rotation.z) * Math.min(1, dt * 8); tip.set(-Math.sin(rod.rotation.z) * 2.4, Math.cos(rod.rotation.z) * 2.4, 0).add(rod.position); P.setXYZ(0, tip.x, tip.y, tip.z); P.setXYZ(1, (tip.x + bob.position.x) / 2, (tip.y + bob.position.y) / 2 - 0.25 * (1 - dip), (tip.z + bob.position.z) / 2); P.setXYZ(2, bob.position.x, bob.position.y + 0.1, bob.position.z); P.needsUpdate = true; });
    const got = []; let n = 0;
    for (const [nama, laju, besar] of IKAN) {
      g.score(`Ikan ${++n} / ${IKAN.length} · Dapat <b>${got.length}</b>`); g.tip('Tunggu pelampung tenggelam...'); pressed = false; pull = dip = 0; const at = 1.6 + (n * 1.37) % 2.1; let bait = false;
      for (let tries = 0; tries < 3 && !bait && !g.over; tries++) { await g.until((s) => { dip = s > at * 0.5 && s < at * 0.5 + 0.12 ? 0.3 : 0; if (pressed && s < at) { pressed = false; g.tip('Terlalu awal. Tunggu sampai pelampung tenggelam.'); } return s >= at; }); if (g.over) break; pressed = false; dip = 1; audio.sfx('air'); world.fx.puff(fx, 0, jz, 5); g.big('Tarik!', 'emas'); await g.until((s) => pressed || s > [1.3, 0.9, 0.6][lv]); bait = pressed; dip = 0; if (!bait) g.tip('Terlepas umpan. Tunggu lagi...'); }
      if (g.over) return null; if (!bait) { g.big('Ikan lari'); await g.wait(0.9); continue; }
      const ui1 = ui.el('div', 'pc', '<div class="zon"></div><div class="ikan">🐟</div>'), ui2 = ui.el('div', 'pc-bar', '<i></i>'); g.box.append(ui1, ui2); g.tip('Tahan untuk naik, lepas untuk turun'); const zon = ui1.firstChild, ikan = ui1.lastChild, H = [0.4, 0.36, 0.32][lv]; let y = 0.2, vy = 0, f = 0.4, prog = 0.4, s0 = 0; ikan.style.fontSize = 20 + besar * 16 + 'px';
      await g.until((s, dt) => { s0 = s; const w = laju * [0.75, 0.8, 0.85][lv]; f = clamp(0.5 + 0.28 * Math.sin(s * w * 2.1 + n) + 0.17 * Math.sin(s * w * 3.7 + n * 2), 0.05, 0.95); vy += (held ? 2.3 : -2.0) * dt; vy *= Math.exp(-dt * 1.5); y += vy * dt; if (y < 0) { y = 0; vy = Math.abs(vy) * 0.25; } if (y > 1 - H) { y = 1 - H; vy = 0; } const inn = f > y && f < y + H; prog = clamp(prog + (inn ? 0.23 : -[0.12, 0.13, 0.14][lv]) * dt, 0, 1); pull = prog * 0.7; dip = 0.4 + 0.3 * Math.sin(s * 9); zon.style.bottom = y * 100 + '%'; zon.style.height = H * 100 + '%'; zon.style.opacity = inn ? 1 : 0.55; ikan.style.bottom = f * 100 + '%'; ui2.firstChild.style.height = prog * 100 + '%'; return prog <= 0 || prog >= 1; });
      ui1.remove(); ui2.remove(); if (g.over) return null; void s0; held = false; if (prog >= 1) { got.push(nama); g.big(`Dapat ikan ${nama}!`, 'emas'); audio.sfx('sorak'); player.emote('sorak', 1.2); world.fx.puff(fx, 0.1, jz, 8); } else g.big('Terlepas...'); pull = 0; await g.wait(1.4);
    }
    return { skor: got.length, teks: got.length ? `${got.length} ikan: ${got.join(', ')}` : 'Belum dapat ikan', bintang: got.length >= 5 ? 3 : got.length >= 3 ? 2 : got.length >= 1 ? 1 : 0 };
  },
};

// the loop follows the roads: start in front of the Balai Raya, round the shops, the lake side, the football field and home
export const LALUAN = [[24, 24], [46, 26], [46, 48], [46, 74], [42, 100], [6, 100], [-28, 100], [-52, 92], [-52, 62], [-52, 34], [-30, 24], [2, 24]];
export const lumba = {
  id: 'lumba', nama: 'Lumba Basikal', ikon: '🚲', cara: ['Kayuh melalui semua gelung emas sebelum masa tamat. WASD untuk gerak. Basikal dipinjamkan.', 'Kayuh melalui semua gelung emas sebelum masa tamat. Guna joystick. Basikal dipinjamkan.'],
  async main(ctx, lv, g) {
    const { THREE, player, audio, scene, ui, world } = ctx, bike = buildVehicle('basikal'), V = 8, a0 = LALUAN[0]; let len = 0; LALUAN.forEach((p, i) => { const q = LALUAN[i + 1]; if (q) len += Math.hypot(q[0] - p[0], q[1] - p[1]); }); const had = Math.round(len / V * [1.6, 1.32, 1.14][lv]);
    player.teleport(a0[0] - 5, a0[1], Math.PI / 2); player.camera.dist = 7; player.camera.pitch = 0.32; player.snap(); player.root.add(bike.group); player.ride = { mul: V / 4.2, ...SEAT.basikal }; g.onEnd(() => { bike.dispose(); player.ride = null; });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.14, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffc23a })), ring2 = new THREE.Mesh(ring.geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })), arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc23a, depthTest: false })); arrow.renderOrder = 9; scene.add(ring, ring2, arrow); g.onEnd(() => { for (const o of [ring, ring2, arrow]) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } });
    let i = 0, time = 0, go = false; const set = (o, k) => { const p = LALUAN[k], q = LALUAN[k - 1] ?? [a0[0] - 5, a0[1]]; o.visible = !!p; if (p) { o.position.set(p[0], 1.7, p[1]); o.rotation.y = Math.atan2(p[0] - q[0], p[1] - q[1]); } }; set(ring, 0); set(ring2, 1);
    const show = () => g.score(`Gelung <b>${i} / ${LALUAN.length}</b> · ${time.toFixed(1)}s / ${had}s`); show();
    g.tick((dt) => { const p = player.position, v = player.velocity; bike.roll(Math.hypot(v.x, v.z) * dt); const s = 1 + Math.sin(performance.now() / 160) * 0.05; ring.scale.setScalar(s); const n = LALUAN[i]; arrow.visible = !!n; if (n) { arrow.position.set(p.x, p.y + 2.3, p.z); arrow.rotation.y = Math.atan2(n[0] - p.x, n[1] - p.z); } if (!go) return; time += dt; show(); if (n && Math.hypot(p.x - n[0], p.z - n[1]) < 2.4) { i++; audio.sfx('kad'); world.fx.puff(p.x, 1, p.z, 8); set(ring, i); set(ring2, i + 1); } });
    player.freeze(); for (const w of ['3', '2', '1']) { if (g.over) break; g.big(w); audio.sfx('klik'); await g.wait(0.75); } player.unfreeze(); if (g.over) return null; g.big('Mula!', 'emas'); audio.sfx('wisel'); go = true; void ui;
    await g.until(() => i >= LALUAN.length || time > had * 1.6); if (g.over) return null; go = false; if (i < LALUAN.length) return { skor: -999, teks: `${i} / ${LALUAN.length} gelung`, bintang: 0 };
    return { skor: -time, teks: `${time.toFixed(1)} saat`, bintang: time <= had ? 3 : time <= had * 1.2 ? 2 : 1 };
  },
};
