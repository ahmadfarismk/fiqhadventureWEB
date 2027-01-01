// The play area of a lesson: pieces you walk to, take, carry, place and throw; stones and pads you step on; the answer chips; the camera.
// Every mechanic asks A.pick(targets) and gets the one the child chose, whatever the input: tap the chip or the object (walks there by
// itself), walk with joystick / WASD and press E, or stand on it. In a phone panel, inside a mosque or where there is no free floor the
// same mechanics run "rata" (flat): only the board and the chips, nothing walks.
import * as THREE from 'three';
import { react } from '../ui/learn.js';
import { spots } from '../core/spots.js';
import { ready, pegang } from '../avatar/pose-kelas.js';
import { PRESETS } from '../avatar/presets.js';
import { ROADS } from '../world/anchors.js';
import { MAT, huruf, buang, bangku, TINGGI, WARNA } from './bentuk.js';

ready();
export const ABORT = Symbol('abort'), ABJAD = 'ABCDEFGH';
const live = new Set(); export const tickKelas = (dt) => { for (const f of [...live]) f(dt); };
export const ease = (k) => k * k * (3 - 2 * k), back = (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
const KELAS = { x: 64, z: 7.4, hx: 3.35, kelas: true }, HOME = [0.95, 1.3], V = new THREE.Vector3();
const { hypot, min, max } = Math, clamp = (v, a, b) => max(a, min(b, v));

/** free floor for the games: the classroom aisle, else open ground close to the player, else flat */
export function cariTempat(ctx) {
  const { world, player, ui } = ctx, p = player.position, at = world.placeAt(p.x, p.z); if (ui.modalOpen) return { rata: true }; if (at === 'sekolah') return KELAS; if (at || ctx.kenderaan?.riding) return { rata: true }; // other buildings (mosque, library, shops) have no room for running about
  const q = new THREE.Vector3(), free = (x, z) => { q.set(x, 0, z); world.grid.push(q, 0.4); return hypot(q.x - x, q.z - z) < 0.01 && world.grid.floor(x, z, 0) < 0.05 && !world.placeAt(x, z); }, jalan = (x, z) => ROADS.some(([a, b, c, d, w]) => { const r = w / 2 + 3.3; return x > min(a, c) - r && x < max(a, c) + r && z > min(b, d) - r && z < max(b, d) + r; }); // never teach children to play on the road
  for (const r of [0, 2, 4, 6, 9, 12]) for (let k = 0; k < (r ? 8 : 1); k++) {
    const x = p.x + Math.cos(k * 0.785) * r, z = p.z + Math.sin(k * 0.785) * r - 0.8; let ok = !jalan(x, z); for (let i = -3; ok && i <= 3; i++) for (let j = -3; ok && j <= 2; j++) ok = free(x + i, z + j);
    if (ok && world.grid.ray(q.set(x, 1.6, z - 0.8), V.set(0, 0.38, 0.925), 8, 0.2, 1) >= 8) return { x, z, hx: 3 };
  }
  return { rata: true };
}

export function gelanggang(ctx, { who, teacher, tempat }) {
  const { ui, audio, player, world, input, camera } = ctx, { el, esc } = ui, rata = !!tempat.rata, c = tempat, group = new THREE.Group(), avatar = player.avatar, root = document.getElementById('ui');
  const ticks = new Set(), solids = [], meshes = new Set(), tamu = new Set(), spare = new THREE.Vector3(); let quit, over = false, active = null, answer = null, goal = null, held = null, still = 0, near = null, chipsOf = null;
  const aborted = new Promise((r) => { quit = () => { over = true; r(ABORT); }; }), race = (p) => Promise.race([p, aborted]).then((v) => { if (v === ABORT) throw ABORT; return v; });
  // ---------------------------------------------------------------- board strip and chips
  const ov = el('div', 'bl-ov' + (rata ? ' rata' : ''), `<div class="kb bl-strip"><div class="kb-head"><span class="kb-who">${esc(who)}</span><span class="kb-tag"></span><span class="kb-prog"></span></div><div class="kb-bar"><i></i></div><div class="kb-body"></div><div class="bl-hint" aria-live="polite"></div></div><div class="bl-row bl-atas"></div><div class="bl-row bl-bawah"></div>`), $ = (s) => ov.querySelector(s), body = $('.kb-body'), rows = [$('.bl-atas'), $('.bl-bawah')], strip = $('.bl-strip');
  const x = el('button', 'panel-x', '✕'); x.setAttribute('aria-label', 'Simpan dan keluar'); x.onclick = () => { audio.sfx('klik'); keluar(); }; $('.kb-head').appendChild(x);
  const loc = () => spare.set(player.position.x - c.x, player.position.y, player.position.z - c.z);
  let sibuk = false, cepat = false, pending = null, last = null, to = null, tanya = false;
  const segera = () => { if (sibuk) cepat = true; }, tiba = ([x, z]) => { to = null; player.position.x = x; player.position.z = z; player.stopWalk(); };
  /** Esc or the close button asks first (kelas.js says where the lesson goes on) */
  const keluar = async () => {
    if (tanya || over) return; tanya = true; player.stopWalk(); goal = null;
    const ya = await ui.panel({ title: 'Keluar dahulu?', body: `<p class="lead">${esc(A.sambung?.() ?? '')}</p>`, buttons: [{ label: 'Keluar', value: true, kind: 'ghost' }, { label: 'Teruskan belajar', value: false }] });
    tanya = false; if (ya) quit();
  };

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc83d })); ring.visible = false;
  const A = {
    ctx, ov, body, rata, group, who, HOME, race, quit, get over() { return over; }, get memilih() { return !!active; }, sempit: () => innerWidth < 900 || innerHeight < 480,
    tag(t) { $('.kb-tag').textContent = t; }, prog(t, k) { $('.kb-prog').textContent = t; if (k != null) $('.kb-bar i').style.width = k * 100 + '%'; },
    say(html) { body.innerHTML = html; body.classList.remove('turn'); void body.offsetWidth; body.classList.add('turn'); A.hint(''); },
    hint(t, cls = '') { const h = $('.bl-hint'); h.className = 'bl-hint ' + cls; h.textContent = t; },
    // ---------------------------------------------------------------- time (stands still while the game is paused)
    tick(fn) { ticks.add(fn); return () => ticks.delete(fn); },
    anim(sec, fn) { return race(new Promise((res) => { let t = 0; const off = A.tick((dt) => { t += dt; const k = min(1, t / sec); fn?.(k); if (k >= 1) { off(); res(); } }); })); }, wait: (sec) => A.anim(sec),
    /** time to read a text; tapping the board goes on at once */
    baca(text = '', most = 5) { return race(Promise.race([A.wait(min(most, 1.1 + text.length * 0.022)), new Promise((r) => strip.addEventListener('click', r, { once: true }))])); },
    button(label, cls = 'gold', { after = 0 } = {}) { sibuk = cepat = false; pending = null; const b = ui.button(label, null, { kind: cls }), r = el('div', 'ib-row'); b.classList.add('kb-next'); if (after) { b.disabled = true; A.wait(after).then(() => { b.disabled = false; }, () => {}); } r.append(b); body.appendChild(r); return race(new Promise((res) => b.addEventListener('click', () => res(r)))); },
    // ---------------------------------------------------------------- objects
    put(m, x = 0, z = 0, y = 0, delay = 0) { m.position.set(x, y, z); meshes.add(m); group.add(m); const S = m.userData.skala ?? 1; m.scale.setScalar(0.001); A.anim(0.32 + delay, (k) => { const q = clamp((k * (0.32 + delay) - delay) / 0.32, 0, 1); m.scale.setScalar(max(0.001, S * back(q))); }).catch(() => {}); return m; },
    solid(x, z, r) { const s = { x, z, r }; solids.push(s); return s; },
    lose(m, quick) { if (!meshes.delete(m)) return; const s = m.scale.x; if (quick) buang(m); else A.anim(0.2, (k) => m.scale.setScalar(max(0.001, s * (1 - k)))).catch(() => {}).then(() => buang(m)); },
    clear() { A.chips(null); held = null; if (!rata) avatar.arms = ''; for (const m of [...meshes]) A.lose(m); solids.length = 0; },
    puff(x, z, y = 0.1, n = 5) { if (!rata) world.fx.puff(c.x + x, y, c.z + z, n); },
    /** a letter lying on (or hovering over) a target */
    letter(ch, x, z, y, size = 0.62, col) { const m = huruf(ch, size, col); m.userData.skala = size; return A.put(m, x, z, y); },
    // ---------------------------------------------------------------- choosing
    /** targets: { label, x, z, row 0 above | 1 below, r reach, injak (step on it), col, ch } */
    chips(list) {
      if (chipsOf === list) return; chipsOf = list; active = null; for (const r of rows) r.innerHTML = ''; if (!list) return;
      for (const t of [...list].sort((a, b) => a.x - b.x)) { const b = t.chip = el('button', 'bl-chip' + (t.cls ? ' ' + t.cls : ''), `${t.ch ? `<b style="background:#${(t.col ?? 0x0e1a33).toString(16).padStart(6, '0')}">${esc(t.ch)}</b>` : ''}<span>${esc(t.label)}</span>`); b.onclick = () => A.go(t); rows[t.row ?? 1].appendChild(b); }
    },
    /** benar(t): which one is right (only the test player tools/belajar.js looks at it) */
    pick(list, benar = () => true) { sibuk = cepat = false; const p = pending; pending = null; if (p && list.includes(p)) queueMicrotask(() => A.go(p)); A.benar = benar; A.list = list; A.chips(list); active = list; still = 0; for (const t of list) { t.on = 0; t.armed = !t.injak || rata || hypot(loc().x - t.x, spare.z - t.z) > t.injak; } ov.classList.add('pilih'); return race(new Promise((res) => { answer = res; })); },
    choose(t) { if (!answer || t.off) return; const r = answer; answer = active = goal = null; sibuk = true; last = t; player.stopWalk(); ov.classList.remove('pilih'); near?.chip?.classList.remove('dekat'); near = null; ring.visible = false; t.chip?.blur(); if (!rata && !t.injak) player.faceTowards(c.x + t.x, c.z + t.z); r(t); },
    go(t) {
      if (!active) { segera(); if (chipsOf?.includes(t) && t !== last && !t.off) pending = t; return; } // tapped while the last answer still plays: hurry, then take this one
      if (!active.includes(t) || t.off) return; if (goal === t) { if (to) tiba(to); A.choose(t); cepat = true; return; } audio.sfx('klik', 0.06); if (rata) return A.choose(t); const p = loc(), r = t.injak ? 0 : t.r ?? 0.6, dx = p.x - t.x, dz = p.z - t.z, d = hypot(dx, dz) || 1; if (d < r + 0.12) return A.choose(t);
      goal = t; still = 0; to = [c.x + t.x + dx / d * r, c.z + t.z + dz / d * r]; player.walkTo(...to, t.lari ? 6.2 : 4.6).then(() => { if (goal === t && !over) A.choose(t); });
    },
    gone(t) { t.off = true; t.chip?.classList.add('off'); },
    /** a wrong try: grey-blue, a hint, a moment to think; nothing is lost */
    async salah(t, why) { audio.sfx('salah'); const say = react(ctx, false); A.hint(why || say); guru('think', 1.8); if (t?.chip) { t.chip.classList.remove('batal'); void t.chip.offsetWidth; t.chip.classList.add('batal'); } ov.classList.add('fikir'); await A.wait(1.2); ov.classList.remove('fikir'); },
    betul(t, text) { audio.sfx('betul'); A.hint(text ?? react(ctx, true), 'sah'); guru('clap', 1.4); if (t?.chip) { t.chip.classList.remove('batal'); t.chip.classList.add('sah'); } },
    // ---------------------------------------------------------------- hands
    async ambil(m) { if (rata) return; m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; pegang.w = clamp(b.max.x + 0.01, 0.1, 0.32); m.userData.my = (b.max.y + b.min.y) / 2; avatar.arms = 'kelas_ambil'; await A.wait(0.18); audio.sfx('pilih', 0.07); const from = m.position.clone(); held = m; m.userData.k = 0; m.userData.from = from; avatar.arms = 'kelas_bawa'; await A.wait(0.14); },
    async letak(m, x, y, z, ry = 0) { if (rata) return; player.faceTowards(c.x + x, c.z + z); avatar.arms = 'kelas_letak'; await A.wait(0.12); held = null; const f = m.position.clone(), r0 = ry + Math.atan2(Math.sin(m.rotation.y - ry), Math.cos(m.rotation.y - ry)); await A.anim(0.24, (k) => { const e = ease(k); m.position.set(f.x + (x - f.x) * e, f.y + (y - f.y) * e + Math.sin(k * Math.PI) * 0.16, f.z + (z - f.z) * e); m.rotation.y = r0 + (ry - r0) * e; }); avatar.arms = ''; },
    async lempar(m, x, y, z, sec = 0.55) { if (rata) return; player.faceTowards(c.x + x, c.z + z); avatar.arms = 'kelas_ayun'; await A.wait(0.22); avatar.arms = 'kelas_lempar'; await A.wait(0.07); held = null; await A.terbang(m, x, y, z, sec); avatar.arms = ''; },
    terbang(m, x, y, z, sec = 0.5, h = 0.9) { const f = m.position.clone(), r0 = m.rotation.y; return A.anim(sec, (k) => { m.position.set(f.x + (x - f.x) * k, f.y + (y - f.y) * k + Math.sin(k * Math.PI) * h, f.z + (z - f.z) * k); m.rotation.y = r0 + k * 5; m.rotation.x = Math.sin(k * Math.PI) * 0.5; if (k === 1) m.rotation.x = 0; }); },
    drop() { held = null; if (!rata) avatar.arms = ''; }, get held() { return held; },
    walk(x, z, speed = 4.4) { if (rata) return A.wait(0.05); if (cepat) { tiba([c.x + x, c.z + z]); return A.wait(0.02); } to = [c.x + x, c.z + z]; return race(Promise.race([player.walkTo(...to, speed).then(() => { to = null; }), A.wait(3)])); },
    hop(t) { if (rata) return A.wait(0.1); input.jump = true; return A.walk(t.x, t.z, 4.2); }, face(x, z) { if (!rata) player.faceTowards(c.x + x, c.z + z); },
    fig: rata ? null : avatar, emote: (a, s) => { if (!rata) player.emote(a, s); }, guru, kawan: [], adik: null, at: loc, c,
    sorak() { for (const k of A.kawan) { k.n.pose = 'clap'; A.wait(1.5 + Math.random() * 0.4).then(() => { k.n.pose = null; }, () => {}); } },
    audio() { audio.sfx('buka'); }, audioBump() { audio.sfx('sepak', 0.08); },
    /** tidy up everything but these */
    kosongkan(keep) { for (const m of [...meshes]) if (!keep.includes(m)) A.lose(m); solids.length = 0; },
    kemas(m) { A.kosongkan([m]); A.solid(m.position.x, m.position.z, 0.95); },
    /** a pupil on the way out is still removed when the lesson is left early */
    keluarkan(n) { tamu.add(n); },
    meter(goal) { const b = el('div', 'bl-meter', '<span>Meter kelas</span><i><b></b></i>'); $('.kb-head').after(b); return (v) => { if (v === null) return b.remove(); b.querySelector('b').style.width = min(1, v / goal) * 100 + '%'; }; },
    /** where the pieces wait: up to 2 far (beside the centre) and 3 near */
    tempatDuduk(n) { const near = [[], [0], [-1.25, 1.25], [-2.1, 0, 2.1], [-1.3, 1.3], [-2.1, 0, 2.1]][n], far = n > 3 ? [-2.55, 2.55] : []; return [...near.map((x) => ({ x, z: x ? 0 : 0.25, row: 1 })), ...far.map((x) => ({ x, z: -1.7, row: 0 }))]; },
    kerusi(at) { const m = bangku(at.map((s) => [s.x, s.z])); A.put(m); for (const s of at) A.solid(s.x, s.z, 0.25); return m; }, TINGGI,
  };
  let gT = 0; function guru(g, sec = 2.5) { if (!teacher) return; teacher.pose = g; gT = sec; }

  // ---------------------------------------------------------------- per frame
  let ringAt = 0;
  const run = (dt) => {
    if (!rata && ui.modalOpen) return; if (gT > 0 && (gT -= dt) <= 0 && teacher) teacher.pose = null; if (cepat && to && !rata) tiba(to); for (const f of [...ticks]) f(cepat ? dt * 8 : dt); if (rata || over) return;
    player.camera.yaw = 0; const p = player.position, l = loc(); // the view is fixed: dragging does nothing here
    for (const s of solids) { const dx = l.x - s.x, dz = l.z - s.z, d = hypot(dx, dz), R = s.r + 0.28; if (d < R && d > 1e-4 && p.y < 0.5) { const k = (R - d) / d; p.x += dx * k; p.z += dz * k; if (goal && hypot(goal.x - s.x, goal.z - s.z) > 0.1) { const side = (goal.x - l.x) * dz - (goal.z - l.z) * dx > 0 ? 1 : -1; p.x += side * dz / d * dt * 3; p.z -= side * dx / d * dt * 3; } } }
    p.x = clamp(p.x, c.x - c.hx, c.x + c.hx); p.z = clamp(p.z, c.z - 3.4, c.z + 2.6);
    if (held) { const a = avatar.point('hand_r').getWorldPosition(V), y = a.y, ax = a.x, az = a.z; avatar.point('hand_l').getWorldPosition(V); const u = held.userData, k = u.k = min(1, (u.k ?? 1) + dt * 6), yaw = player.root.rotation.y, tx = (ax + V.x) / 2 - c.x, ty = (y + V.y) / 2 - group.position.y - u.my, tz = (az + V.z) / 2 - c.z, f = u.from; held.position.set(f.x + (tx - f.x) * k, f.y + (ty - f.y) * k, f.z + (tz - f.z) * k); held.rotation.y = (yaw + Math.PI) * k; }
    if (!active) return;
    if (goal) { if (hypot(input.move.x, input.move.z) > 0.35) { goal = null; player.stopWalk(); } else if (hypot(player.velocity.x, player.velocity.z) < 0.35) { if ((still += dt) > 0.8) return A.choose(goal); } else still = 0; }
    let best = null, bd = 9; for (const t of active) { if (t.off) continue; const d = hypot(l.x - t.x, l.z - t.z); if (t.injak) { if (d > t.injak + 0.1) { t.armed = true; t.on = 0; } else if (d < t.injak && t.armed && !goal && !player.airborne && (t.on += dt) > (t.lama ?? 0.35)) return A.choose(t); } if (d < (t.injak ?? (t.r ?? 0.72) + 0.5) && d < bd) { bd = d; best = t; } }
    if (goal) best = goal; if (best !== near) { near?.chip?.classList.remove('dekat'); best?.chip?.classList.add('dekat'); near = best; ring.visible = !!best && !best.injak; if (best) ring.position.set(best.x, 0.03, best.z); }
    if (ring.visible) { ringAt += dt * 5; ring.scale.setScalar(1 + Math.sin(ringAt) * 0.06); }
  };
  const MOVE = /^(Key[WASD]|Arrow|Shift|Space|Tab|Enter)/, kd = (e) => {
    if (tanya || (!rata && ui.modalOpen)) return; if (e.code === 'Escape') { e.stopImmediatePropagation(); if (!e.repeat) keluar(); return; }
    if (!active && !e.repeat) { const t = chipsOf && [...chipsOf].filter((q) => q.chip).sort((a, b) => (a.row ?? 1) - (b.row ?? 1) || a.x - b.x)[+e.key - 1]; if (t) A.go(t); else if (['KeyE', 'Enter', 'Space'].includes(e.code)) segera(); }
    else if (goal && !e.repeat && ['KeyE', 'Enter', 'Space'].includes(e.code)) A.go(goal);
    if (active && !e.repeat) { const n = +e.key; if (n >= 1 && n <= active.length) { const t = active.filter((q) => q.chip).sort((a, b) => (a.row ?? 1) - (b.row ?? 1) || a.x - b.x)[n - 1]; if (t) A.go(t); } if ((e.code === 'KeyE' || (e.code === 'Enter' && e.target.tagName !== 'BUTTON')) && near && !goal && active) A.choose(near); }
    if ((e.code === 'Enter' || e.code === 'KeyE') && !active && e.target.tagName !== 'BUTTON') body.querySelector('.kb-next:not([disabled])')?.click();
    if (!MOVE.test(e.code)) e.stopImmediatePropagation(); // no phone, map or camera in the middle of a lesson
  };
  // tap the object itself, or a spot on the floor to walk there
  let down = null; const cv = ctx.renderer.domElement, pd = (e) => { down = [e.clientX, e.clientY]; }, pu = (e) => {
    if (!down || !active || hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return; let best = null, bd = 64; for (const t of active) { if (t.off) continue; V.set(c.x + t.x, t.injak ? 0.1 : 0.6, c.z + t.z).project(camera); const d = hypot((V.x + 1) / 2 * innerWidth - e.clientX, (1 - V.y) / 2 * innerHeight - e.clientY); if (d < bd) { bd = d; best = t; } }
    if (best) return A.go(best); V.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2, 0.5).unproject(camera).sub(camera.position); if (V.y < -0.01) { const k = -camera.position.y / V.y; goal = null; player.walkTo(clamp(camera.position.x + V.x * k, c.x - c.hx, c.x + c.hx), clamp(camera.position.z + V.z * k, c.z - 3.2, c.z + 2.4), 4.4); }
  };

  // ---------------------------------------------------------------- in and out
  let was = null, frozen = 0; const frozenGet = Object.getOwnPropertyDescriptor(player, 'frozen'), hud = ui.hudShown;
  const shot = () => { const t = innerWidth / innerHeight; player.cameraFocus({ x: c.x, y: innerHeight < 480 ? 1.85 : 1.55, z: c.z - 0.9 }, (c.kelas ? 7.4 : 7.8) * max(1, min(1.3, 1.5 / t)), c.kelas ? 0.33 : 0.36, 0); };
  A.masuk = async () => {
    root.appendChild(ov); requestAnimationFrame(() => ov.classList.add('in')); addEventListener('keydown', kd, true); addEventListener('pointerdown', segera, true); live.add(run); if (rata) { ui.block(true); ui.hud(false); return; }
    // the child walks freely, but every other feature keeps seeing a busy (frozen) player, as during the old lessons
    while (frozenGet.get.call(player)) { player.unfreeze(); frozen++; } Object.defineProperty(player, 'frozen', { get: () => true, configurable: true, enumerable: true });
    was = { yaw: player.camera.yaw, seat: player.seated }; root.classList.add('bl-on'); ui.hud(true); world.labels(false); player.setSeated(false); cv.addEventListener('pointerdown', pd); cv.addEventListener('pointerup', pu); addEventListener('resize', shot);
    ctx.scene.add(group); group.position.set(c.x, c.kelas ? 0.036 : 0.012, c.z); group.add(ring); const list = [HOME, [-1, 1.4], [0, 1.9], [2.2, 1.4]].map(([x, z]) => [c.x + x, c.z + z]); spots.settle(list, Math.PI); shot();
    const muka = ['#C98F65', '#E0B08A', '#B87A55'], K = c.kelas ? [[-4.225, 0.13], [4.225, 0.13], [-4.225, -0.02 + 2.65]] : [[-2.9, -0.6], [2.9, -0.6]];
    K.forEach(([x, z], i) => { const n = world.npc({ id: 'bl_' + i, at: [c.x + x, c.z + z], face: Math.PI, kid: true, speed: 3, look: { preset: { ...PRESETS[i % 2 ? 'pemain_L' : 'pemain_P'], skin: muka[i], bag: undefined } } }); if (c.kelas) n.sit(true); else n.lookAt(c.x, c.z - 1); A.kawan.push({ n, x, z }); });
  };
  /** a classmate leaves the chair for the aisle and back, without cutting through the desk */
  const geser = (k, x, sec) => { const p = k.n.root.position, f = p.x; return A.anim(sec, (q) => { p.x = f + (c.x + x - f) * ease(q); p.z += (c.z + k.z - p.z) * q; }); };
  A.bangun = async (k) => { if (c.kelas && k.n.sitting) { k.n.sit(false); await geser(k, Math.sign(k.x) * 3.3, 0.3); } };
  A.duduk = async (k) => { if (!c.kelas) return k.n.lookAt(c.x, c.z - 1); k.n.setFace(Math.PI); k.n.sit(true); await geser(k, k.x, 0.3); };
  /** classmates go back to their places */
  A.pulang = () => { for (const k of A.kawan) { k.n.pose = null; k.n.walkTo(c.x + (c.kelas ? Math.sign(k.x) * 3.3 : k.x), c.z + k.z, 3).then((ok) => { if (ok && !over) A.duduk(k).catch(() => {}); }); } };
  A.keluar = () => {
    over = true; live.delete(run); removeEventListener('keydown', kd, true); removeEventListener('pointerdown', segera, true); audio.stopVoice(); if (teacher) teacher.pose = null; ov.classList.remove('in'); setTimeout(() => ov.remove(), 250);
    if (rata) { ui.block(false); ui.hud(hud); return; }
    cv.removeEventListener('pointerdown', pd); cv.removeEventListener('pointerup', pu); removeEventListener('resize', shot); player.stopWalk(); avatar.arms = ''; input.jump = false; Object.defineProperty(player, 'frozen', frozenGet); while (frozen-- > 0) player.freeze();
    for (const m of [...meshes]) A.lose(m, true); group.removeFromParent(); ring.geometry.dispose(); ring.material.dispose(); for (const k of A.kawan) k.n.remove(); A.adik?.remove(); for (const n of tamu) n.remove(); A.kawan.length = 0; root.classList.remove('bl-on'); ui.hud(hud); world.labels(true); player.cameraRelease(); if (was) player.camera.yaw = was.yaw;
  };
  return A;
}
export { MAT, WARNA };
