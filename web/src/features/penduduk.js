// Village life: people with a day of their own (data/roleplay/warga.js). They walk to the next spot when the hour comes, sit, chat, sweep, fish,
// fly a kite, jog, cycle; they notice the child, greet, can be talked to, and friends may come along. Cats can be patted.
import { WARGA, SPOT, SAPA, SAPA_PETANG, GOSIP, spotFor } from '../data/roleplay/warga.js';
import { buildVehicle, SEAT } from '../world/vehicles.js';
import { pergi } from '../games/kit.js';
import { kerja } from '../avatar/pose-kerja.js';
import { label } from '../world/npc.js';
const { sin, cos, hypot, atan2, PI } = Math, any = (a) => a[Math.floor(Math.random() * a.length)];

export default {
  id: 'penduduk', order: 65,
  init(ctx) {
    const { world, clock, player, interact, ui, scene, THREE, camera, bus, audio } = ctx, list = []; let made = false, ikut = null, quiet = 3, chatN = 0, near = null, cheer = 0;
    const far = (x, z, d = 42) => hypot(camera.position.x - x, camera.position.z - z) > d;
    function leave(w) { const n = w.n; n.stop(); n.sit(false); n.pose = null; n.root.position.y = 0; n.avatar.work(''); if (w.car) { w.car.dispose(); w.car = null; n.avatar.fig.position.y = 0; } if (w.wau) w.wau.visible = false; w.on = false; }
    function arrive(w) {
      const { n, s } = w; w.on = true; w.t = 0; if (s.face != null) n.setFace(s.face);
      if (s.act === 'duduk') { n.root.position.set(s.at[0], 0.09, s.at[1]); n.sit(true); } else if (s.act === 'tonton') { n.root.position.set(s.at[0], s.at[1] < 36 ? 0.8 : 0.4, s.at[1]); n.sit(true); } else if (s.act === 'sapu') n.avatar.work('sweep'); else if (s.act === 'pancing') { n.avatar.work('pancing'); n.pose = 'pancing'; }
      if (s.kend) { w.car = buildVehicle(s.kend); n.root.add(w.car.group); n.pose = SEAT[s.kend].anim; n.avatar.fig.position.y = SEAT[s.kend].y; }
      if (s.act === 'wau') { w.wau ??= kite(); w.wau.visible = true; n.pose = 'pancing'; }
    }
    function go(w, key, jump) {
      leave(w); w.key = key; w.s = SPOT[key]; const n = w.n; if (!w.s) { n.hidden = true; return; } const [x, z] = w.s.at, p = n.root.position, unseen = n.hidden && far(x, z, 22); n.hidden = false;
      if (jump || unseen || (far(p.x, p.z) && far(x, z))) { p.set(x, 0, z); arrive(w); return; }
      n.walkTo(x, z, n.kid ? 2.2 : 1.6).then(() => { if (w.key === key && !w.on) { p.set(x, 0, z); arrive(w); } });
    }
    function kite() { // wau bulan: a diamond with a crescent tail on a line
      const g = new THREE.Group(), s = new THREE.Shape([[0, 1.1], [0.95, 0.1], [0, -0.7], [-0.95, 0.1]].map((p) => new THREE.Vector2(...p))), m = (c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, fog: false }), body = new THREE.Group();
      body.add(new THREE.Mesh(new THREE.ShapeGeometry(s), m(0xd6455a)), new THREE.Mesh(new THREE.CircleGeometry(0.34, 16).translate(0, 0.15, 0.01), m(0xffd23f)), new THREE.Mesh(new THREE.RingGeometry(0.45, 0.72, 18, 1, PI * 1.05, PI * 0.9).translate(0, -0.75, 0), m(0x2c6bd6))); g.add(body);
      const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })); line.frustumCulled = false; g.add(line); g.body = body; g.line = line; scene.add(g); return g;
    }
    function begin() { if (made) return; made = true; for (const v of WARGA) { const s = SPOT[spotFor(v.plan, clock.hour)], n = world.npc({ id: v.id, name: v.name, at: s?.at ?? SPOT[v.plan[0][1]].at, kid: !!v.kid, female: !!v.female, look: v.look ?? { preset: v.preset }, speed: v.kid ? 2.2 : 1.6 }), w = { v, n, t: Math.random() * 9, hi: Math.random() * 10, k: 0 }; n.warga = w; list.push(w); go(w, spotFor(v.plan, clock.hour), true); } }
    bus.on('game:start', () => setTimeout(begin, 50));

    // ---- talking, following
    const prompt = { id: 'warga_bual', at: [0, 0], radius: 2.4, priority: -1, label: '', enabled: () => !!near && !ctx.kerja?.active, onUse: () => chat(near) }; interact.add(prompt);
    async function chat(w) {
      if (!w) return; const { n, v } = w, sat = n.sitting; n.pauseT = 99; player.faceTowards(n.root.position.x, n.root.position.z); if (!sat) n.lookAt(player.position.x, player.position.z); player.holdAnim('talk'); const was = n.pose; if (!w.car && !sat) n.pose = 'talk';
      try {
        await ui.dialog([{ who: v.name, text: v.cakap[chatN++ % v.cakap.length] }]);
        if (v.kawan && !ctx.net?.room) { const on = ikut === w, i = await ui.choice(v.name, on ? 'Kita nak buat apa?' : 'Nak ajak main?', [on ? 'Tunggu di sini, ya' : 'Jom ikut saya!', 'Ambil gambar sama-sama', 'Jumpa lagi'], { closable: true }); if (i === 0) follow(on ? null : w); if (i === 1) setTimeout(() => ctx.kamera?.open({ selfie: true, kawan: n }), 200); }
      } finally { player.releaseAnim(); n.pauseT = 0; n.pose = was; w.hi = 45; if (w.s?.face != null && w.on && !sat) setTimeout(() => { if (w.on && !n.walk && ikut !== w) n.lookT = w.s.face; }, 2500); }
    }
    function follow(w) { if (ikut) { const o = ikut; ikut = null; ui.toast(`${o.v.name} kembali bermain.`); go(o, spotFor(o.v.plan, clock.hour)); } if (w) { leave(w); w.key = 'ikut'; ikut = w; ui.toast(`${w.v.name} ikut kamu!`, 'gold'); w.n.wave(1.6); } }
    // ---- cats
    let cat = null; const pat = { id: 'kucing', at: [0, 0], radius: 1.7, priority: -2, label: 'Belai kucing', enabled: () => !!cat, onUse: async () => { const c = cat, p = c.g.position; c.state = 'idle'; c.t = 9;
      // go to the cat's side, so the hand strokes along its back
      const r = c.g.rotation.y, k = (player.position.x - p.x) * cos(r) - (player.position.z - p.z) * sin(r) < 0 ? -0.4 : 0.4; await player.walkTo(p.x + cos(r) * k, p.z - sin(r) * k, 2); c.t = 6; player.faceTowards(p.x, p.z); kerja.z = Math.min(0.5, hypot(player.position.x - p.x, player.position.z - p.z)); player.holdAnim('belai'); await new Promise((q) => setTimeout(q, 450)); audio.sfx('mesej'); for (let i = 0; i < 3; i++) { const h = label('♥', { bg: 'rgba(0,0,0,0)', fg: '#ff6f91', size: 60 }), t0 = performance.now(), a = i * 2.1; scene.add(h); const f = () => { const t = (performance.now() - t0) / 1300 - i * 0.18; h.visible = t > 0; h.position.set(p.x + sin(a) * 0.25, 0.5 + t * 0.9, p.z + cos(a) * 0.25); h.material.opacity = 1 - Math.max(0, t); if (t < 1) requestAnimationFrame(f); else { h.removeFromParent(); h.material.map.dispose(); h.material.dispose(); } }; f(); } await new Promise((q) => setTimeout(q, 2300)); player.releaseAnim(); } }; interact.add(pat);
    bus.on('padang:gol', () => { cheer = 3; });

    ctx.penduduk = {
      list, get ikut() { return ikut; }, follow,
      update(dt) {
        if (!made) return; const p = player.position, hour = clock.hour; quiet -= dt; cheer -= dt; let bd = 2.6; near = null;
        for (const w of list) {
          const { n, v } = w, q = n.root.position, d = hypot(q.x - p.x, q.z - p.z), key = spotFor(v.plan, hour); w.t += dt; w.hi -= dt;
          if (w === ikut) { if (key === 'rumah' || ctx.net?.room) { follow(null); continue; } if (d > 26) q.set(p.x - sin(player.root.rotation.y) * 2, 0, p.z - cos(player.root.rotation.y) * 2); const a = player.root.rotation.y, tx = p.x - sin(a - 0.5) * 1.5, tz = p.z - cos(a - 0.5) * 1.5; if (d > (n.walk ? 1.7 : 2.4)) pergi(n, tx, tz, Math.min(11, Math.max(2.4, d * 1.6))); else if (n.walk) { n.stop(); n.lookAt(p.x, p.z); } }
          else if (key !== w.key && !(n.pauseT > 0)) go(w, key);
          if (n.hidden) continue;
          if (d < bd && !n.walk?.resolve?.busy) { bd = d; near = w; }
          const s = w.s; if (w.on && w !== ikut && !(n.pauseT > 0)) {
            if (s.act === 'bual') { const turn = Math.floor(w.t / 3.4) % 2 === (s.face > 0 ? 0 : 1); if (!n.bubble) n.pose = turn ? 'talk' : null; if (turn && d < 16 && quiet < 0 && w.t % 3.4 < dt * 1.5) { quiet = 6; n.say(any(GOSIP), 2.4); } }
            else if (s.act === 'tonton') { const c = cheer > 0; if (c !== !!w.c) { w.c = c; n.sit(!c); n.pose = c ? 'sorak' : null; } else if (!c && w.t % 11 < 2.4 && ctx.mainan?.active === 'perlawanan') { n.sit(false); n.pose = 'clap'; } else if (!c && !n.sitting) { n.sit(true); n.pose = null; } }
            else if (s.act === 'jalan') { if (w.car) w.car.roll(n.walk ? s.v * dt : 0); if (!n.walk) { w.k = (w.k + 1) % s.path.length; pergi(n, ...s.path[w.k], s.v); } }
            else if (s.act === 'kejar') { if (!n.walk || w.t > 1.6) { w.t = Math.random() * 0.5; const o = list.find((e) => e !== w && e.s?.act === 'kejar'), [cx, cz] = s.c; if (w.key === 'kejarA' || !o) { w.a = (w.a ?? 0) + 0.7 + Math.random(); pergi(n, cx + cos(w.a) * s.r, cz + sin(w.a) * s.r, 3.5); } else pergi(n, o.n.root.position.x, o.n.root.position.z, 3.2); } }
            else if (s.act === 'wau') { const t = performance.now() / 1000, g = w.wau, b = g.body, P = g.line.geometry.attributes.position; b.position.set(q.x + 9 + sin(t * 0.5) * 2.5, 13 + sin(t * 0.9) * 1.1, q.z + 11 + cos(t * 0.37) * 1.6); b.rotation.set(-0.5, atan2(q.x - b.position.x, q.z - b.position.z) + PI + sin(t * 1.3) * 0.2, sin(t * 1.7) * 0.22); for (let i = 0; i < 12; i++) { const k = i / 11; P.setXYZ(i, q.x + (b.position.x - q.x) * k, 0.95 + (b.position.y - 0.95) * k - sin(k * PI) * 1.4, q.z + (b.position.z - q.z) * k); } P.needsUpdate = true; }
          }
          if (d < 4.2 && w.hi < 0 && quiet < 0 && w !== ikut && !ui.modalOpen && !ctx.mainan?.active && !ctx.kerja?.active) greet(n, w);
        }
        for (const n of world.npcs()) if (n.ambient && !n.warga && !n.hidden) { n.hi = (n.hi ?? 5) - dt; if (n.hi < 0 && quiet < 0 && !ctx.mainan?.active && hypot(n.root.position.x - p.x, n.root.position.z - p.z) < 3.6) greet(n, n); }
        if (near) { const q = near.n.root.position; prompt.at[0] = q.x; prompt.at[1] = q.z; prompt.label = `Bual dengan ${near.v.name}`; }
        cat = null; let cd = 1.7; for (const c of world.ambient.critters) if (c.kind === 'cat') { const d = hypot(c.g.position.x - p.x, c.g.position.z - p.z); if (d < cd) { cd = d; cat = c; } } if (cat) { pat.at[0] = cat.g.position.x; pat.at[1] = cat.g.position.z; }
      },
    };
    function greet(n, w) { w.hi = 40 + Math.random() * 30; quiet = 5; const p = player.position; if (!n.sitting && n.walk) { n.pauseT = 2.2; n.root.rotation.y = atan2(p.x - n.root.position.x, p.z - n.root.position.z); } else if (!n.sitting && !w.car && w.s?.act !== 'pancing') n.wave(1.8); n.say(any(clock.hour >= 17.5 ? SAPA_PETANG : SAPA), 2.6); }
  },
  update(dt, ctx) { ctx.penduduk?.update(dt); },
};
