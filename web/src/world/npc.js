// Villagers (avatar/avatar.js figures), name labels, the objective marker, and ambient life (walkers, cats, chickens, footballers).
// RED LINE 1: NPCs only ever stand, walk, sit or wave. There is no ruku'/sujud/prayer pose anywhere in this file.
import * as THREE from 'three';
import { Batch, rng, clamp } from './util.js';
import { Avatar, blobs } from '../avatar/avatar.js';

const SKINS = [0xf1c9a0, 0xe0ac7e, 0xc98e5e, 0xa66a42, 0x8a5434];
const BAJU = [0x2f8f63, 0x2c6bd6, 0xd6455a, 0xf2c200, 0x8a4fd3, 0xf4f0e6, 0x3a8fc4, 0xf08a24, 0x1f8a8a];
const SELUAR = [0x24324a, 0x3a3a3a, 0x6b5a3a, 0x2c3e5a];
const TUDUNG = [0xf4f0e6, 0xd6455a, 0x2c6bd6, 0x8a4fd3, 0x2f8f63, 0xe85d8a, 0xf2c200, 0x1f3a8f];

const npcMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const _v = new THREE.Vector3();

export function label(text, { bg = 'rgba(20,32,48,0.78)', fg = '#fff', size = 40, wrap = 0 } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const font = `bold ${size}px "Trebuchet MS","Segoe UI",sans-serif`; g.font = font;
  let lines = [text];
  if (wrap) { lines = []; let cur = ''; for (const w of text.split(' ')) { if ((cur + ' ' + w).trim().length > wrap) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } if (cur) lines.push(cur); }
  const tw = Math.max(...lines.map((l) => g.measureText(l).width)), pad = 22, lh = size * 1.2;
  c.width = Math.ceil(tw + pad * 2); c.height = Math.ceil(lh * lines.length + pad * 0.8);
  g.font = font; g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 18); g.fill();
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => g.fillText(l, c.width / 2, pad * 0.4 + lh * (i + 0.5)));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  const k = 0.0072 * (size / 40); s.scale.set(c.width * k, c.height * k, 1); s.renderOrder = 5; return s;
}

// feature modules give plain colours; known villagers use their look-sheet preset
const PRESET = { 'abang faiz': 'abang_faiz', hakim: 'ustaz_hakim', aminah: 'ustazah_aminah', sofia: 'kak_sofia', faiz: 'encik_faiz', long: 'pak_long', hamid: 'pak_hamid', bilal: 'pak_bilal', imam: 'imam', mak: 'mak', abah: 'abah', iman: 'adik_iman', aisyah: 'aisyah', hafiz: 'hafiz' };
const WORN = ['melayu', 'kemeja', 'tshirt'];
function toLook(o, look, kid, female) {
  if (look.preset) return look.preset;
  const key = Object.entries(PRESET).find(([k]) => o.name?.toLowerCase().includes(k))?.[1] ?? PRESET[o.id]; if (key) return key;
  const skin = look.skin ?? SKINS[look.skinIdx ?? 1], age = kid ? 'kanak' : 'dewasa';
  if (female) return { gender: 'P', age, skin, baju: look.baju, kain: look.kain ?? look.seluar ?? look.baju, headwear_color: look.tudung };
  return { gender: 'L', age, skin, style: look.style ?? WORN[(look.baju ?? 0) % 3], baju: look.baju, seluar: look.seluar, headwear: look.kopiah ? 'kopiah' : 'none', headwear_color: look.kopiahCol ?? (typeof look.kopiah === 'number' ? look.kopiah : undefined), hair_color: look.hair };
}

export function createNpcSystem(W, scene) {
  const npcs = new Map(), critters = [], R = rng(555), all = [];
  const pick = (a) => a[Math.floor(R() * a.length)];
  scene.add(blobs.mesh);

  function make(o) {
    const look = o.look || {}, female = !!(o.female ?? (look.tudung != null)), kid = !!o.kid;
    const a = new Avatar(toLook(o, look, kid, female)), f = a, root = a.root; scene.add(root);
    const [x, z] = o.at; root.position.set(x, 0, z); root.rotation.y = o.face || 0;
    const n = { id: o.id, root, avatar: a, f, kid, female, name: o.name, role: o.role, phase: Math.random() * 6, swing: 0, walk: null, sitting: false, waveT: 0, lookT: null, speed: o.speed ?? 1.5, bubble: null, bubbleT: 0, ambient: !!o.ambient, t: Math.random() * 10 };
    if (o.name) { n.label = label(o.name, { size: 36 }); n.label.position.set(0, f.height + 0.45, 0); root.add(n.label); }
    n.setFace = (yaw) => { root.rotation.y = yaw; n.lookT = null; };
    n.lookAt = (tx, tz) => { n.lookT = Math.atan2(tx - root.position.x, tz - root.position.z); };
    n.walkTo = (tx, tz, speed) => new Promise((resolve) => {
      if (n.walk) n.walk.resolve(false);
      if (n.sitting) n.sit(false);
      n.walk = { x: tx, z: tz, resolve, speed: speed ?? n.speed, stuck: 0 };
    });
    n.stop = () => { if (n.walk) { n.walk.resolve(false); n.walk = null; } };
    n.sit = (v = true) => { n.sitting = !!v; if (v) n.stop(); };
    n.wave = (sec = 2.2) => { n.waveT = sec; };
    n.say = (text, sec = 3.6) => new Promise((resolve) => {
      if (n.bubble) { root.remove(n.bubble); n.bubble.material.map.dispose(); n.bubble.material.dispose(); }
      n.bubble = label(text, { bg: 'rgba(255,255,255,0.95)', fg: '#1b2733', size: 30, wrap: 26 }); n.bubble.position.set(0, f.height + 0.95, 0); root.add(n.bubble); n.bubbleT = sec; n._sayRes = resolve;
    });
    n.remove = () => {
      n.stop(); scene.remove(root); npcs.delete(n.id); const i = all.indexOf(n); if (i >= 0) all.splice(i, 1);
      for (const l of [n.label, n.bubble]) if (l) { l.material.map.dispose(); l.material.dispose(); } a.dispose();
    };
    all.push(n); if (o.id != null) npcs.set(o.id, n);
    return n;
  }

  const api = {
    showLabels: true,
    npc(o) { if (o.id != null && npcs.has(o.id)) npcs.get(o.id).remove(); return make(o); },
    get: (id) => npcs.get(id), all: () => all,
  };

  // ------------------------------------------------ marker
  let marker = null;
  const arrowGeo = new THREE.ConeGeometry(0.55, 1.1, 4).rotateX(Math.PI).rotateY(Math.PI / 4);
  api.marker = (at, o = {}) => {
    api.clearMarker();
    const col = o.color ?? 0xffc83d, g = new THREE.Group();
    const arrow = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: col, fog: false })); arrow.castShadow = false;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 46, 14, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.position.y = 23;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.3, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false, fog: false })); ring.position.y = 0.1;
    g.add(arrow, beam, ring); g.position.set(at[0], 0, at[1]); scene.add(g);
    marker = { g, arrow, beam, ring, t: 0, col };
    return { remove: api.clearMarker, moveTo(x, z) { g.position.set(x, 0, z); } };
  };
  api.clearMarker = () => { if (!marker) return; scene.remove(marker.g); marker.g.traverse((m) => { m.geometry !== arrowGeo && m.geometry?.dispose(); m.material?.dispose(); }); marker = null; };

  // ------------------------------------------------ ambient life
  const adultLook = (female) => female
    ? { tudung: pick(TUDUNG), baju: pick(BAJU), kain: pick([0x3a3a5a, 0x6b4a3a, 0x2c3e5a, 0x5a3a5a]), skinIdx: R() * 4 | 0 }
    : { baju: pick(BAJU), seluar: pick(SELUAR), kopiah: R() < 0.4, kopiahCol: R() < 0.5 ? 0x1a1a22 : 0xf4f0e6, skinIdx: R() * 4 | 0 };
  function walker(pts, kid, female, speed = 1.3) {
    const n = make({ at: pts[0], face: 0, look: adultLook(female), kid, female, ambient: true, speed });
    (async () => {
      await new Promise((r) => setTimeout(r, R() * 4000)); let i = 0, dir = 1;
      for (;;) {
        i += dir; if (i >= pts.length || i < 0) { dir = -dir; i += dir * 2; await new Promise((r) => setTimeout(r, 1500 + R() * 4000)); }
        await n.walkTo(pts[i][0], pts[i][1]); await new Promise((r) => setTimeout(r, 200 + R() * 800));
      }
    })();
    return n;
  }
  const { PLACES } = W.anchors, lc = PLACES.tasik.c;
  const lakePts = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; lakePts.push([lc[0] + Math.cos(a) * 21.5, lc[1] + Math.sin(a) * 15.5]); }
  const loopPts = [...lakePts, lakePts[0]];
  walker([[-60, 19.2], [-30, 19.2], [-8, 19.2]], false, false);
  walker([[32, 19.4], [70, 19.4], [100, 19.4]], false, true);
  walker([[-49, 36], [-49, 70], [-49, 96]], true, true, 1.5);
  walker([[43, 30], [43, 66], [43, 96]], false, false);
  walker([[-90, 97], [-30, 97], [40, 97]], false, true);
  walker([[-12, -57.5], [12, -57.5], [12, -53]], false, false, 1.1);
  walker(loopPts, false, true, 1.2);
  walker([[6, 29], [24, 29], [24, 45]], true, false, 1.6);
  // footballers on the padang
  const pc = PLACES.padang.c;
  for (let k = 0; k < 2; k++) {
    const n = make({ at: [pc[0] - 4 + k * 8, pc[1] + (k ? 3 : -3)], look: { baju: k ? 0xd6455a : 0x2c6bd6, seluar: 0xffffff, hair: 0x1c1c24 }, kid: true, ambient: true, speed: 3.2 });
    (async () => { for (;;) { await n.walkTo(pc[0] + (R() - 0.5) * 24, pc[1] + (R() - 0.5) * 14); await new Promise((r) => setTimeout(r, 300 + R() * 900)); } })();
  }
  const ballB = new Batch({ chunk: false }); ballB.ball(0xffffff, 0, 0.13, 0, 0.13, 0.13, 0.13, 1, 0); ballB.ball(0x222222, 0.1, 0.17, 0.05, 0.05, 0.05, 0.05, 0, 0); ballB.ball(0x222222, -0.07, 0.2, -0.06, 0.05, 0.05, 0.05, 0, 0);
  const ball = new THREE.Mesh(ballB.merged(), npcMat); ball.castShadow = true; ball.position.set(pc[0], 0, pc[1]); scene.add(ball);
  api.ball = ball; api.ballFree = true; // false while a football game moves it

  // cats + chickens
  const parts = {};
  for (const kind of ['cat', 'hen']) {
    const b = new Batch({ chunk: false }), head = new Batch({ chunk: false }), tail = new Batch({ chunk: false }), W1 = 0xffffff;
    if (kind === 'cat') {
      b.box(W1, 0, 0.14, 0, 0.18, 0.2, 0.46, 0, 0.03); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(W1, sx * 0.06, 0, sz * 0.16, 0.06, 0.15, 0.06, 0, 0);
      head.box(W1, 0, 0, 0, 0.17, 0.15, 0.15, 0, 0.02); for (const k of [-1, 1]) { head.box(W1, k * 0.06, 0.15, 0, 0.05, 0.07, 0.04, 0, 0); head.box(0x1c1c24, k * 0.04, 0.07, 0.08, 0.03, 0.03, 0.01, 0, 0); }
      tail.box(W1, 0, 0, -0.02, 0.05, 0.05, 0.3, 0, 0);
    } else {
      b.ball(W1, 0, 0.2, 0, 0.14, 0.14, 0.2, 1, 0.03); for (const k of [-1, 1]) b.box(0xf2a31a, k * 0.03, 0, 0, 0.02, 0.1, 0.02, 0, 0);
      head.ball(W1, 0, 0, 0, 0.06, 0.07, 0.06, 0, 0); head.box(0xf2a31a, 0, -0.01, 0.07, 0.04, 0.025, 0.05, 0, 0); head.box(0xd33b3b, 0, 0.07, 0, 0.02, 0.05, 0.05, 0, 0); tail.box(W1, 0, 0.06, 0, 0.05, 0.16, 0.12, 0, 0);
    }
    parts[kind] = [b, head, tail].map((q) => { const m = new THREE.InstancedMesh(q.merged(), npcMat, 20); m.count = 0; m.frustumCulled = false; scene.add(m); return m; });
  }
  const critterCol = new THREE.Color();
  function critter(kind, x, z) {
    const g = new THREE.Group(), hm = new THREE.Object3D(), tm = new THREE.Object3D(), cat = kind === 'cat', i = parts[kind][0].count++;
    hm.position.set(0, cat ? 0.3 : 0.36, cat ? 0.27 : 0.2); tm.position.set(0, 0.2, cat ? -0.24 : -0.2); g.add(hm, tm); g.position.set(x, 0, z); g.rotation.y = R() * 6.28;
    critterCol.set(pick(cat ? [0xe8943a, 0x9aa0a8, 0xf4f0e6, 0x3a3a42, 0xc9a06a] : [0xf4f0e6, 0xb5623f, 0x8a5a33, 0xf2c200])); for (const m of parts[kind]) { m.count = i + 1; m.setColorAt(i, critterCol); }
    const c = { kind, g, hm, tm, sync() { g.updateMatrixWorld(); [g, hm, tm].forEach((o, k) => { parts[kind][k].setMatrixAt(i, o.matrixWorld); parts[kind][k].instanceMatrix.needsUpdate = true; }); }, home: [x, z], tx: x, tz: z, state: 'idle', t: R() * 5, ph: R() * 6 };
    c.sync(); critters.push(c); return c;
  }
  const catSpots = [[-56, 29], [30, 28.5], [-30, 12], [56, 22], [4, -58], [-90, 24], [-45, 64], [60, 102]];
  catSpots.slice(0, 5).forEach(([x, z]) => critter('cat', x, z));
  [[-52, 46], [-34, 30], [-24, 12], [-60, -16], [88, 98]].forEach(([x, z]) => { for (let k = 0; k < 3; k++) critter('hen', x + (R() - 0.5) * 3, z + (R() - 0.5) * 3); });

  // ------------------------------------------------ per-frame
  const tmp = new THREE.Vector3();
  api.update = (dt, ctx, camera) => {
    const cp = camera.position;
    for (const n of all) {
      const r = n.root, dx = r.position.x - cp.x, dz = r.position.z - cp.z, far = dx * dx + dz * dz > 120 * 120;
      r.visible = !far && !n.hidden; if (far && !n.walk) continue;
      n.t += dt;
      let moving = false; if (n.pauseT > 0) n.pauseT -= dt; // stops for a moment to greet someone
      if (n.walk && !(n.pauseT > 0)) {
        const w = n.walk, px = r.position.x, pz = r.position.z, ddx = w.x - px, ddz = w.z - pz, dist = Math.hypot(ddx, ddz);
        if (dist < 0.12) { n.walk = null; w.resolve(true); }
        else {
          const step = Math.min(dist, w.speed * dt); tmp.set(px + (ddx / dist) * step, 0, pz + (ddz / dist) * step);
          W.grid.push(tmp, 0.28);
          const moved = Math.hypot(tmp.x - px, tmp.z - pz);
          r.position.x = tmp.x; r.position.z = tmp.z; moving = true;
          let d = Math.atan2(ddx, ddz) - r.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); r.rotation.y += d * Math.min(1, dt * 9);
          if (moved < step * 0.25) { w.stuck += dt; if (w.stuck > 1.6) { n.walk = null; w.resolve(dist < 1.5); } } else w.stuck = 0;
        }
      } else if (n.lookT != null) { let d = n.lookT - r.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); r.rotation.y += d * Math.min(1, dt * 7); }
      n.swing += ((moving ? 1 : 0) - n.swing) * Math.min(1, dt * 8); if (n.waveT > 0) n.waveT -= dt;
      const want = n.sitting ? 'sit' : n.waveT > 0 ? 'wave' : n.bubble ? 'talk' : n.pose ?? 'idle'; if (want !== n.avatar.anim) n.avatar.play(want);
      n.avatar.move((n.walk?.speed ?? n.speed) * n.swing, dt);
      n.lag = (n.lag ?? 0) + dt; n.skip = ((n.skip ?? 0) + 1) % (dx * dx + dz * dz > 45 * 45 ? 3 : 1); if (!n.skip) { n.avatar.update(n.lag); n.lag = 0; } // far villagers animate every third frame
      if (n.bubble) { n.bubbleT -= dt; if (n.bubbleT <= 0) { r.remove(n.bubble); n.bubble.material.map.dispose(); n.bubble.material.dispose(); n.bubble = null; n._sayRes?.(); } }
      if (n.label) n.label.visible = api.showLabels && dx * dx + dz * dz < 38 * 38;
    }
    // ball follows the nearest footballer loosely
    const fb = all.filter((n) => n.ambient && n.kid && n.speed > 3);
    if (fb.length && api.ballFree) { const k = fb[Math.floor(performance.now() / 6000) % fb.length]; const bx = k.root.position.x + Math.sin(k.root.rotation.y) * 0.7, bz = k.root.position.z + Math.cos(k.root.rotation.y) * 0.7; ball.position.x += (bx - ball.position.x) * Math.min(1, dt * 6); ball.position.z += (bz - ball.position.z) * Math.min(1, dt * 6); ball.rotation.x += dt * 5; }
    // critters
    for (const c of critters) {
      const dx = c.g.position.x - cp.x, dz = c.g.position.z - cp.z; if (dx * dx + dz * dz > 60 * 60) continue;
      c.t -= dt; c.ph += dt * 6;
      if (c.state === 'idle') {
        if (c.kind === 'hen') c.hm.position.y = 0.36 - (Math.sin(c.ph * 1.3) > 0.6 ? 0.18 : 0), c.hm.rotation.x = Math.sin(c.ph * 1.3) > 0.6 ? 0.9 : 0;
        else { c.tm.rotation.y = Math.sin(c.ph * 0.4) * 0.5; c.hm.position.y = 0.3; }
        if (c.t <= 0) { c.state = 'walk'; const a = R() * 6.28, r = 1 + R() * 4; c.tx = c.home[0] + Math.cos(a) * r; c.tz = c.home[1] + Math.sin(a) * r; if (rectsHit(W, c.tx, c.tz)) { c.tx = c.home[0]; c.tz = c.home[1]; } c.t = 6; }
      } else {
        const ddx = c.tx - c.g.position.x, ddz = c.tz - c.g.position.z, dist = Math.hypot(ddx, ddz), spd = c.kind === 'cat' ? 0.9 : 0.7;
        if (dist < 0.1 || c.t <= 0) { c.state = 'idle'; c.t = 2 + R() * 6; }
        else { tmp.set(c.g.position.x + ddx / dist * spd * dt, 0, c.g.position.z + ddz / dist * spd * dt); W.grid.push(tmp, 0.15); c.g.position.x = tmp.x; c.g.position.z = tmp.z; let d = Math.atan2(ddx, ddz) - c.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); c.g.rotation.y += d * Math.min(1, dt * 8); c.g.position.y = Math.abs(Math.sin(c.ph)) * 0.02; c.hm.rotation.x = 0; if (c.kind === 'cat') c.tm.rotation.y = Math.sin(c.ph) * 0.3; }
      }
      c.sync();
    }
    blobs.update();
    if (marker) {
      marker.t += dt; const g = marker.g, d = Math.hypot(g.position.x - cp.x, g.position.z - cp.z);
      marker.arrow.position.y = 3.4 + Math.sin(marker.t * 3.2) * 0.38; marker.arrow.rotation.y += dt * 1.8;
      const sc = clamp(d / 24, 1, 4); marker.arrow.scale.setScalar(sc); marker.arrow.position.y += (sc - 1) * 0.9;
      const rs = 1 + Math.sin(marker.t * 3) * 0.12; marker.ring.scale.set(rs, 1, rs); marker.beam.material.opacity = 0.2 + Math.sin(marker.t * 2.4) * 0.06;
    }
  };
  api.ambient = { critters, walkers: all };
  return api;
}
function rectsHit(W, x, z) { return W.grid.near(x, z, 0.5).some((b) => x > b.min.x - 0.3 && x < b.max.x + 0.3 && z > b.min.z - 0.3 && z < b.max.z + 0.3 && b.max.y >= 0.3); }
