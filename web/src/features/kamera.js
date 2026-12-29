// Kamera and Galeri: photos of the GAME only (never the device's camera). The phone's screen is a window on the 3D world: a selfie with a pose, a face and a lens,
// or the view in front of the child. Captions and stickers are picked, not typed (red line 4). Photos stay on this device; a friend in a room
// gets the numbers of the photo and their own game draws it again.
import './kamera.css';
import { KAPSYEN, PELEKAT, WARNA, GAYA, MUKA, TEMPAT, KAWAN } from '../data/foto.js';
import { LENSA, buildLensa, buildJari, buangLensa } from '../avatar/lensa.js';
import { Avatar } from '../avatar/avatar.js';
import { modal, closeOf } from '../data/roleplay/util.js';
const KEY = 'dunia-upkk-galeri-v1', MAX = 12, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), r3 = (v) => Math.round(v * 1000) / 1000, { sin, cos, PI, tan, atan } = Math;

export function warnai(g, w, h, i) {
  const [, sat, con, sep, tint] = WARNA[i] ?? []; if (sat == null) return; const im = g.getImageData(0, 0, w, h), d = im.data;
  for (let k = 0; k < d.length; k += 4) { const R = d[k], G = d[k + 1], B = d[k + 2], l = 0.3 * R + 0.59 * G + 0.11 * B; for (let c = 0; c < 3; c++) { let v = l + (d[k + c] - l) * sat; v += (l * [1.12, 0.98, 0.74][c] - v) * sep; d[k + c] = ((v - 128) * con + 128) * tint[c]; } } g.putImageData(im, 0, 0);
}
/** caption strip and stickers, drawn on the photo */
export function hiasi(g, w, h, { c = -1, cy = 0.75, s = [] }) {
  g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [i, x, y] of s) { g.font = `${Math.round(Math.min(w, h) * 0.17)}px sans-serif`; g.fillText(PELEKAT[i] ?? '', x * w, y * h); }
  if (KAPSYEN[c]) { const H = Math.min(w, h) * 0.13; g.fillStyle = 'rgba(14,26,51,.62)'; g.fillRect(0, cy * h - H / 2, w, H); g.fillStyle = '#fff'; g.font = `800 ${Math.round(H * 0.46)}px Nunito, sans-serif`; g.fillText(KAPSYEN[c], w / 2, cy * h + H * 0.04); }
}

export default {
  id: 'kamera', order: 46,
  init(ctx) {
    const { ui, state, clock, player, camera, renderer, scene, world, audio, THREE, telefon } = ctx, { el } = ui; let galeri = [], on = null, sentAt = -99;
    try { galeri = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch {}
    const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(galeri)); return true; } catch { return false; } };
    function simpan(f) { if (galeri.includes(f)) return true; galeri.unshift(f); const out = galeri.length > MAX ? galeri.splice(MAX) : []; if (!keep()) { galeri.shift(); galeri.push(...out); ui.toast('Galeri penuh. Padam gambar lama dahulu.', 'info'); return false; } return true; }
    const tempat = () => { const p = player.position, k = world.placeAt(p.x, p.z); if (TEMPAT[k]) return TEMPAT[k]; let best = 'Kampung', bd = 1e9; for (const [id, P] of Object.entries(ctx.anchors.PLACES)) { const d = Math.max(Math.abs(P.c[0] - p.x) - P.size[0] / 2, Math.abs(P.c[1] - p.z) - P.size[1] / 2); if (d < 12 && d < bd) { bd = d; best = TEMPAT[id] ?? P.label; } } return best; };
    /** run f with name tags and markers out of the picture */
    const tanpaNama = (f) => { const off = []; scene.traverseVisible((o) => { if (o.isSprite) off.push(o); }); for (const o of off) o.visible = false; try { return f(); } finally { for (const o of off) o.visible = true; } };

    // ---- the camera
    async function open({ selfie = true, kawan = null } = {}) {
      if (on || ui.modalOpen || !ctx.started) return; if (ctx.kenderaan?.riding) return ui.toast('Turun dari kenderaan dahulu untuk ambil gambar.'); if (ctx.kerja?.active || ctx.mainan?.active || player.frozen) return ui.toast('Siapkan yang ini dahulu, baru ambil gambar.');
      const av = player.avatar, S = on = { selfie, yaw: player.root.rotation.y, pitch: 0.06, zoom: 1, pose: 0, muka: 0, lensa: 0, l: null, l2: null, j: null, j2: null, foto: null }, yaw0 = S.yaw; kawan ??= ctx.penduduk?.ikut?.n ?? null;
      ui.block(true); ui.hud(false); clock.pause('kamera'); audio.sfx('buka'); if (kawan) { kawan.stop(); kawan.sit(false); kawan.pauseT = 1e9; S.was = { pose: kawan.pose, p: kawan.root.position.clone(), r: kawan.root.rotation.y }; }
      const back = el('div', 'tf-back in'), tf = el('div', 'tf kam'), scr = el('div', 'tf-scr'), view = el('div', 'km-view'), kit = el('div', 'km-alat'); scr.append(view, kit); tf.append(scr, el('div', 'tf-kam')); document.getElementById('ui').append(back, tf); void tf.offsetWidth; tf.classList.add('in');
      const btn = (cls, html, name, f, box = kit) => { const b = el('button', cls, html); b.setAttribute('aria-label', name); b.onclick = () => { audio.sfx('klik'); f(b); }; box.appendChild(b); return b; };
      const dress = () => { for (const n of ['l', 'l2', 'j']) { buangLensa(S[n]); S[n] = null; } if (S.selfie && GAYA[S.pose][0] === 'aman') av.point('hand_l').add(S.j = buildJari(av.look.skin)); if (kawan && !S.j2) kawan.avatar.point('hand_l').add(S.j2 = buildJari(kawan.avatar.look.skin)); const k = S.selfie && LENSA[S.lensa][0]; if (k) { av.point('head').add(S.l = buildLensa(k)); if (kawan) kawan.avatar.point('head').add(S.l2 = buildLensa(k)); } av.setEmote(S.selfie ? MUKA[S.muka][0] : 'neutral'); if (S.selfie) player.holdAnim(GAYA[S.pose][0]); else player.releaseAnim(); };
      function alat() { // viewfinder buttons
        kit.innerHTML = ''; view.style.cursor = 'grab'; btn('km-x', '✕', 'Tutup kamera', () => close()); btn('km-flip', '🔄', S.selfie ? 'Kamera depan' : 'Swafoto', () => { S.selfie = !S.selfie; S.pitch = 0.06; S.zoom = 1; dress(); alat(); });
        if (S.selfie) { const side = el('div', 'km-sisi'); kit.appendChild(side); btn('', `${GAYA[S.pose][1]}<small>Gaya</small>`, 'Tukar gaya', () => { S.pose = (S.pose + 1) % GAYA.length; dress(); alat(); }, side); btn('', `${MUKA[S.muka][1]}<small>Muka</small>`, 'Tukar muka', () => { S.muka = (S.muka + 1) % MUKA.length; dress(); alat(); }, side); const row = el('div', 'km-lensa'); kit.appendChild(row); LENSA.forEach(([, e, n], i) => btn(i === S.lensa ? 'on' : '', e, 'Lensa ' + n, () => { S.lensa = i; dress(); alat(); }, row)); } else kit.appendChild(el('div', 'km-tip', 'Seret untuk pandang. Cubit atau roda tetikus untuk zum.'));
        btn('km-snap', '<i></i>', 'Ambil gambar', snap); btn('km-gal', galeri[0] ? `<img src="${galeri[0].src}" alt="">` : '🖼️', 'Galeri', () => close().then(() => telefon.openApp('galeri')));
      }
      const pts = new Map(); let gap = 0; view.onpointerdown = (e) => { if (S.foto) return; view.setPointerCapture?.(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); };
      view.onpointermove = (e) => { const p = pts.get(e.pointerId); if (!p || S.foto) return; if (pts.size === 1) { const k = S.selfie ? 0.008 : 0.005 / S.zoom; S.yaw -= (e.clientX - p[0]) * k; S.pitch = clamp(S.pitch + (e.clientY - p[1]) * k * (S.selfie ? 0.6 : 1), S.selfie ? -0.25 : -0.9, S.selfie ? 0.7 : 0.9); } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap); gap = d; } };
      view.onpointerup = view.onpointercancel = (e) => { pts.delete(e.pointerId); gap = 0; }; const zoom = (k) => { S.zoom = clamp(S.zoom * k, S.selfie ? 0.75 : 1, S.selfie ? 1.6 : 4); }; view.addEventListener('wheel', (e) => { e.preventDefault(); if (!S.foto) zoom(e.deltaY < 0 ? 1.12 : 0.89); }, { passive: false });
      const key = (e) => { if (e.code === 'Escape') { e.stopImmediatePropagation(); if (ui.host) return ui.escape(); if (S.foto) lepas(); else close(); } else if ((e.code === 'Space' || e.code === 'Enter') && !S.foto && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); snap(); } else if (e.code === 'KeyP') e.stopImmediatePropagation(); }; addEventListener('keydown', key, true);
      dress(); alat();

      ctx.shot = (dt, cam) => {
        const p = player.position, h = av.height; if (S.selfie) {
          player.root.visible = true; player.root.rotation.y = S.yaw; const fx = sin(S.yaw), fz = cos(S.yaw), side = kawan ? 0.24 : 0, d = (kawan ? 2.3 : 1.42) / S.zoom, ty = p.y + h * 0.78; if (kawan) { kawan.root.position.set(p.x + fz * 0.48, p.y, p.z - fx * 0.48); kawan.root.rotation.y = S.yaw; kawan.lookT = null; kawan.pose = 'aman'; }
          // shortcut: no wall test for the selfie arm; turn the child if a room is so tight that the camera meets a wall
          cam.position.set(p.x + fx * d * cos(S.pitch) + fz * side, ty + sin(S.pitch) * d + 0.1, p.z + fz * d * cos(S.pitch) - fx * side); cam.lookAt(p.x + fz * side, ty, p.z - fx * side); cam.fov = 50;
        } else { player.root.visible = false; if (kawan) { kawan.root.position.set(p.x + sin(S.fy ??= S.yaw) * 2.2, p.y, p.z + cos(S.fy) * 2.2); kawan.root.rotation.y = S.fy + PI; kawan.pose = 'aman'; } cam.position.set(p.x, p.y + 1.24 * av.scale, p.z); cam.rotation.set(S.pitch, S.yaw + PI, 0, 'YXZ'); cam.fov = 2 * atan(tan(PI / 6) / S.zoom) * 180 / PI; }
        cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      };
      async function snap() {
        if (S.busy || S.foto) return; S.busy = true; let waved = false;
        if (!S.selfie) for (const n of world.npcs()) { const q = n.root.position, dx = q.x - player.position.x, dz = q.z - player.position.z, d = Math.hypot(dx, dz); if (n !== kawan && !n.hidden && !n.walk && !n.sitting && d < 8 && (dx * sin(S.yaw) + dz * cos(S.yaw)) / d > 0.85 && n.warga) { n.pauseT = 2.5; n.root.rotation.y = Math.atan2(-dx, -dz); n.wave(2); waved = true; } } // people see the camera and wave
        if (waved) await new Promise((r) => setTimeout(r, 650)); if (on !== S) return; S.busy = false; audio.sfx('jepret'); const R = view.getBoundingClientRect(), k = renderer.domElement.width / innerWidth, H = R.height > R.width ? 860 : 480, W = Math.round(H * R.width / R.height), base = document.createElement('canvas'); base.width = W; base.height = H;
        tanpaNama(() => { ctx.shot(0, camera); renderer.render(scene, camera); base.getContext('2d').drawImage(renderer.domElement, R.left * k, R.top * k, R.width * k, R.height * k, 0, 0, W, H); });
        const q = camera.quaternion, c = camera.position, p = player.position; S.foto = { base, W, H, e: { c: -1, cy: W > H ? 0.42 : 0.6, w: 0, s: [] }, r: { k: S.selfie ? 1 : 0, x: r3(p.x), y: r3(p.y), z: r3(p.z), r: r3(Math.atan2(sin(S.yaw), cos(S.yaw))), u: [r3(c.x), r3(c.y), r3(c.z)], q: [q.x, q.y, q.z, q.w].map(r3), f: r3(2 * atan(tan(camera.fov * PI / 360) * R.height / innerHeight) * 180 / PI), a: r3(W / H), g: S.pose, m: S.muka, l: S.lensa } };
        const fl = el('div', 'km-kilat'); scr.appendChild(fl); setTimeout(() => fl.remove(), 400); sunting();
      }
      const lepas = () => { S.foto = null; scr.querySelector('.km-foto')?.remove(); alat(); };
      function sunting() { // the photo is on the screen: colour, caption, stickers
        const F = S.foto, E = F.e, box = el('div', 'km-foto'), cv = el('canvas'); cv.width = F.W; cv.height = F.H; const g = cv.getContext('2d', { willReadFrequently: true }), lay = el('div', 'km-lapis'); box.append(cv, lay); scr.insertBefore(box, kit); let tab = 'c';
        const paint = () => { g.drawImage(F.base, 0, 0); warnai(g, F.W, F.H, E.w); };
        const drag = (n, f, tap) => { n.onpointerdown = (e) => { e.preventDefault(); n.setPointerCapture?.(e.pointerId); const b = box.getBoundingClientRect(); let moved = 0; n.onpointermove = (m) => { moved += Math.abs(m.movementX) + Math.abs(m.movementY); f(clamp((m.clientX - b.left) / b.width, 0.06, 0.94), clamp((m.clientY - b.top) / b.height, 0.08, 0.92)); }; n.onpointerup = n.onpointercancel = () => { n.onpointermove = null; if (moved < 5) tap?.(); }; }; };
        const layers = () => { lay.innerHTML = ''; E.s.forEach((s, i) => { const n = el('div', 'km-lekat', PELEKAT[s[0]]); const at = () => { n.style.left = s[1] * 100 + '%'; n.style.top = s[2] * 100 + '%'; }; at(); drag(n, (x, y) => { s[1] = r3(x); s[2] = r3(y); at(); }, () => { E.s.splice(i, 1); layers(); }); lay.appendChild(n); }); if (E.c >= 0) { const n = el('div', 'km-kap', KAPSYEN[E.c]); n.style.top = E.cy * 100 + '%'; drag(n, (x, y) => { E.cy = r3(y); n.style.top = y * 100 + '%'; }); lay.appendChild(n); } };
        const selesai = () => { if (F.done) return F.done; lay.style.visibility = 'hidden'; paint(); hiasi(g, F.W, F.H, E); const f = { id: 'f' + Date.now().toString(36), src: cv.toDataURL('image/jpeg', 0.78), t: tempat(), d: clock.day, j: clock.label(), r: { ...F.r, ...E } }; return F.done = f; };
        const batal = () => { F.done = null; lay.style.visibility = ''; paint(); };
        const draw = () => {
          kit.innerHTML = ''; btn('km-x', '✕', 'Buang dan ambil semula', lepas); const row = el('div', 'km-pilih ' + tab), tabs = el('div', 'km-tab'), foot = el('div', 'km-kaki');
          if (tab === 'c') KAPSYEN.forEach((t, i) => btn(i === E.c ? 'on' : '', t, t, () => { E.c = E.c === i ? -1 : i; layers(); draw(); }, row)); else if (tab === 's') PELEKAT.forEach((t, i) => btn('', t, 'Pelekat ' + t, () => { if (E.s.length >= 4) return ui.toast('Empat pelekat sudah cukup. Tekan satu untuk buang.'); E.s.push([i, r3(0.3 + (E.s.length % 2) * 0.4), r3(0.24 + (E.s.length >> 1) * 0.16)]); layers(); }, row)); else WARNA.forEach(([t], i) => btn(i === E.w ? 'on' : '', t, 'Warna ' + t, () => { E.w = i; paint(); draw(); }, row));
          for (const [id, t] of [['c', 'Kapsyen'], ['s', 'Pelekat'], ['w', 'Warna']]) btn(id === tab ? 'on' : '', t, t, () => { tab = id; draw(); }, tabs);
          foot.append(ui.button('Simpan', () => { if (simpan(selesai())) { ui.toast('Gambar disimpan dalam Galeri.', 'gold'); lepas(); } else batal(); }, { kind: 'ghost' }), ui.button('Hantar', async () => { const f = selesai(); if (!simpan(f)) return batal(); ui.host = scr; await hantar(f); ui.host = null; if (on === S) lepas(); }, { kind: 'gold' })); kit.append(row, tabs, foot); row.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
        };
        paint(); draw();
      }
      function close() {
        if (on !== S) return Promise.resolve(); on = null; removeEventListener('keydown', key, true); ctx.shot = null; ui.host = null; for (const n of ['l', 'l2', 'j', 'j2']) buangLensa(S[n]); av.setEmote('neutral'); player.releaseAnim(); player.root.visible = true; player.root.rotation.y = S.selfie ? S.yaw : yaw0; camera.fov = 60; camera.updateProjectionMatrix(); player.snap();
        if (kawan) { kawan.pauseT = 0; kawan.pose = S.was.pose; if (ctx.penduduk?.ikut?.n !== kawan) { kawan.root.position.copy(S.was.p); kawan.root.rotation.y = S.was.r; const w = kawan.warga; if (w?.s?.act === 'duduk' || w?.s?.act === 'tonton') kawan.sit(true); } }
        clock.resume('kamera'); ui.hud(true); ui.block(false); tf.classList.remove('in'); back.classList.remove('in'); return new Promise((r) => setTimeout(() => { tf.remove(); back.remove(); r(); }, 330));
      }
      S.close = close;
    }

    // ---- send a photo: village friends, or everyone in the room
    async function hantar(f) {
      const body = el('div', 'rp-list'), row = (nama, warna, f2) => { const r = el('div', 'rp-row', `<div class="ms-muka" style="background:${warna}">${ui.esc(nama[0])}</div><div class="rp-grow rp-name">${ui.esc(nama)}</div>`), b = ui.button('Hantar', () => { if (!f2()) return; audio.sfx('hantar'); b.disabled = true; b.querySelector('span').textContent = 'Dihantar ✓'; }, { kind: 'sah' }); r.appendChild(b); body.appendChild(r); }, N = ctx.net;
      if (N?.room?.joined && N.peers.size) row(`Kawan dalam bilik (${N.peers.size})`, '#186A72', () => { const t = performance.now() / 1000; if (t - sentAt < 6) { ui.toast('Tunggu sekejap sebelum hantar lagi.'); return false; } sentAt = t; N.broadcast('foto', f.r); return true; });
      KAWAN.forEach(([id, nama], i) => row(nama, ['#e85d8a', '#2c6bd6', '#8a4fd3', '#f08a24', '#1f8a8a', '#c9524a'][i % 6], () => { ctx.mesej.kirimFoto(id, f); return true; })); await ui.panel({ title: 'Hantar kepada', body, buttons: [{ label: 'Siap', value: null, kind: 'gold' }] });
    }
    // ---- gallery
    async function bukaGaleri() {
      for (;;) {
        const body = el('div', galeri.length ? 'gl' : 'gl-kosong', galeri.length ? '' : '<p>Belum ada gambar. Buka Kamera dan ambil gambar pertama kamu!</p>'); for (const f of galeri) { const b = el('button', '', `<img src="${f.src}" alt="${ui.esc(f.t)}">${state.get('dinding') === f.id ? '<i>★</i>' : ''}`); b.onclick = () => { audio.sfx('klik'); closeOf(b, f); }; body.appendChild(b); }
        const f = await modal(ctx, { title: `Galeri ${galeri.length}/${MAX}`, body, buttons: galeri.length ? [] : [{ label: 'Buka Kamera', value: 'kamera', kind: 'gold' }] }); if (!f) return; if (f === 'kamera') { setTimeout(() => open(), 450); return; }
        const isWall = state.get('dinding') === f.id, v = await modal(ctx, { title: f.t, body: `<img class="gl-besar" src="${f.src}" alt=""><p class="small">Hari ${f.d} · ${f.j}</p>`, buttons: [{ label: 'Padam', value: 'padam', kind: 'ghost' }, { label: isWall ? 'Buang latar' : 'Jadi latar', value: 'latar', kind: 'ghost' }, { label: 'Hantar', value: 'hantar', kind: 'gold' }] });
        if (v === 'hantar') await hantar(f); if (v === 'latar') { state.set('dinding', isWall ? null : f.id); ui.toast(isWall ? 'Latar telefon asal dipasang semula.' : 'Gambar ini jadi latar telefon kamu!', 'gold'); }
        if (v === 'padam' && await modal(ctx, { title: 'Padam gambar?', body: '<p>Gambar ini akan hilang dari galeri.</p>', buttons: [{ label: 'Jangan', value: null, kind: 'ghost' }, { label: 'Padam', value: true }] })) { galeri = galeri.filter((x) => x !== f); keep(); }
      }
    }
    // ---- a friend's photo: draw it again from its numbers, with their clothes
    function lukis(r, look) {
      const h = innerHeight, a = clamp(+r.a || 0.5, 0.3, 2.4), vh = Math.min(h, innerWidth / a), vw = vh * a, cam = new THREE.PerspectiveCamera(clamp(+r.f || 50, 8, 90), a, 0.12, 620); cam.position.set(...r.u); cam.quaternion.set(...r.q).normalize(); cam.updateMatrixWorld();
      const kid = new Avatar(ctx.kedai.lookFor(look?.gender === 'P' ? 'perempuan' : 'lelaki', look ?? {})), L = r.k ? buildLensa(LENSA[r.l]?.[0]) : null; let hidden = null, best = 1.5, J = null; if (r.k) { kid.root.position.set(r.x, r.y, r.z); kid.root.rotation.y = r.r; kid.play(GAYA[r.g]?.[0] ?? 'selfie', 0.02); kid.setEmote(MUKA[r.m]?.[0] ?? 'happy'); kid.point('head').add(L); if (GAYA[r.g]?.[0] === 'aman') kid.point('hand_l').add(J = buildJari(kid.look.skin)); for (let i = 0; i < 20; i++) kid.update(0.05); scene.add(kid.root); }
      for (const v of ctx.net?.avatars?.() ?? []) { const d = Math.hypot(v.position.x - r.x, v.position.z - r.z); if (d < best) { best = d; hidden = v; } } const was = hidden?.visible; if (hidden) hidden.visible = false;
      const H = 640, W = Math.round(H * a), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), k = renderer.domElement.height / h;
      tanpaNama(() => { renderer.setViewport(0, 0, vw, vh); renderer.setScissor(0, 0, vw, vh); renderer.setScissorTest(true); renderer.render(scene, cam); g.drawImage(renderer.domElement, 0, renderer.domElement.height - vh * k, vw * k, vh * k, 0, 0, W, H); renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, h); });
      buangLensa(L); buangLensa(J); kid.dispose(); if (hidden) hidden.visible = was; renderer.render(scene, camera); warnai(g, W, H, r.w); hiasi(g, W, H, r); return cv.toDataURL('image/jpeg', 0.78);
    }
    ctx.kamera = { open, hantar, lukis, cari: (id) => galeri.find((f) => f.id === id), get galeri() { return galeri; }, dinding: () => galeri.find((f) => f.id === state.get('dinding'))?.src, get active() { return !!on; }, close: () => on?.close(), get S() { return on; } };
    telefon.register({ id: 'kamera', label: 'Kamera', emoji: '📷', warna: '#ffd25e', luar: true, open: () => open() }); telefon.register({ id: 'galeri', label: 'Galeri', emoji: '🖼️', warna: '#d9f0ff', open: bukaGaleri });
  },
};
