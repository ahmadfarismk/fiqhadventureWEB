// Villagers (adult ~1.7 m, kid ~1.4 m), name labels, the objective marker, and ambient life (walkers, cats, chickens, footballers).
// RED LINE 1: NPCs only ever stand, walk, sit or wave. There is no ruku'/sujud/prayer pose anywhere in this file.
import * as THREE from 'three';
import { Batch, pushOut, rng, clamp } from './util.js';

const SKINS = [0xf1c9a0, 0xe0ac7e, 0xc98e5e, 0xa66a42, 0x8a5434];
const BAJU = [0x2f8f63, 0x2c6bd6, 0xd6455a, 0xf2c200, 0x8a4fd3, 0xf4f0e6, 0x3a8fc4, 0xf08a24, 0x1f8a8a];
const SELUAR = [0x24324a, 0x3a3a3a, 0x6b5a3a, 0x2c3e5a];
const TUDUNG = [0xf4f0e6, 0xd6455a, 0x2c6bd6, 0x8a4fd3, 0x2f8f63, 0xe85d8a, 0xf2c200, 0x1f3a8f];

const npcMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
const _v = new THREE.Vector3();

function label(text, { bg = 'rgba(20,32,48,0.78)', fg = '#fff', size = 40, wrap = 0 } = {}) {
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

function figure(look, kid, female) {
  const skin = look.skin ?? SKINS[look.skinIdx ?? 1];
  const baju = look.baju ?? BAJU[0], seluar = look.seluar ?? SELUAR[0];
  const torso = new Batch({ chunk: false }), legL = new Batch({ chunk: false }), legR = new Batch({ chunk: false }), armL = new Batch({ chunk: false }), armR = new Batch({ chunk: false });
  const long = female; // baju kurung: ankle-length skirt
  torso.box(baju, 0, 0.82, 0, 0.46, 0.6, 0.27, 0, 0.03);
  if (long) torso.box(look.kain ?? seluar, 0, 0.12, 0, 0.5, 0.74, 0.3, 0, 0.03); else torso.box(look.sampin ?? baju, 0, 0.78, 0, 0.48, 0.1, 0.29, 0, 0.03);
  torso.box(skin, 0, 1.42, 0, 0.1, 0.07, 0.1, 0, 0);
  torso.ball(skin, 0, 1.58, 0, 0.145, 0.165, 0.145, 1, 0.02);
  torso.box(0x1c1c24, -0.055, 1.6, 0.13, 0.035, 0.045, 0.02, 0, 0); torso.box(0x1c1c24, 0.055, 1.6, 0.13, 0.035, 0.045, 0.02, 0, 0);
  torso.box(0xc2685a, 0, 1.53, 0.14, 0.05, 0.02, 0.02, 0, 0);
  if (female || look.tudung != null) { const tc = look.tudung ?? TUDUNG[0]; torso.ball(tc, 0, 1.6, -0.01, 0.17, 0.2, 0.17, 1, 0.02); torso.box(tc, 0, 1.18, -0.02, 0.4, 0.28, 0.24, 0, 0.02); torso.box(skin, 0, 1.55, 0.115, 0.15, 0.17, 0.05, 0, 0); }
  else if (look.kopiah) { torso.cyl(look.kopiahCol ?? 0x1a1a22, 0, 1.7, 0, 0.145, 0.15, 0.12, 10, 0, 0.0); torso.ball(look.hair ?? 0x2a1c14, 0, 1.64, -0.02, 0.15, 0.1, 0.15, 0, 0); }
  else torso.ball(look.hair ?? 0x2a1c14, 0, 1.66, -0.015, 0.15, 0.09, 0.15, 1, 0.02);
  const limb = (b, c, w, h, handCol) => { b.box(c, 0, -h, 0, w, h, w, 0, 0.02); if (handCol != null) b.box(handCol, 0, -h - 0.07, 0, w * 0.85, 0.09, w * 0.85, 0, 0); };
  limb(armL, baju, 0.11, 0.5, skin); limb(armR, baju, 0.11, 0.5, skin);
  const leg = (b) => { b.box(long ? (look.kain ?? seluar) : seluar, 0, -0.82, 0, 0.17, 0.82, 0.17, 0, 0.02); b.box(0x2a2018, 0, -0.84, 0.04, 0.18, 0.08, 0.27, 0, 0); };
  leg(legL); leg(legR);
  const mk = (b) => { const m = new THREE.Mesh(b.merged(), npcMat); m.castShadow = true; return m; };
  const g = new THREE.Group(), body = new THREE.Group();
  const bm = mk(torso); body.add(bm);
  const aL = new THREE.Group(), aR = new THREE.Group(); aL.position.set(-0.3, 1.38, 0); aR.position.set(0.3, 1.38, 0); aL.add(mk(armL)); aR.add(mk(armR)); body.add(aL, aR);
  const lL = new THREE.Group(), lR = new THREE.Group(); lL.position.set(-0.115, 0.82, 0); lR.position.set(0.115, 0.82, 0); lL.add(mk(legL)); lR.add(mk(legR));
  g.add(body, lL, lR);
  g.scale.setScalar(kid ? 0.82 : 1);
  return { g, body, aL, aR, lL, lR, height: kid ? 1.4 : 1.72 };
}

export function createNpcSystem(W, scene) {
  const npcs = new Map(), critters = [], R = rng(555), all = [];
  const pick = (a) => a[Math.floor(R() * a.length)];
  const inflight = new Set();

  function make(o) {
    const look = o.look || {}, female = !!(o.female ?? (look.tudung != null)), kid = !!o.kid;
    const f = figure(look, kid, female);
    const root = new THREE.Group(); root.add(f.g); scene.add(root);
    const [x, z] = o.at; root.position.set(x, 0, z); root.rotation.y = o.face || 0;
    const n = { id: o.id, root, f, kid, female, name: o.name, role: o.role, phase: Math.random() * 6, swing: 0, walk: null, sitting: false, waveT: 0, lookT: null, speed: o.speed ?? 1.5, bubble: null, bubbleT: 0, ambient: !!o.ambient, t: Math.random() * 10 };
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
      root.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material && m.material !== npcMat) { m.material.map?.dispose(); m.material.dispose(); } });
    };
    all.push(n); if (o.id != null) npcs.set(o.id, n);
    return n;
  }

  const api = {
    npc(o) { if (o.id != null && npcs.has(o.id)) npcs.get(o.id).remove(); return make(o); },
    get: (id) => npcs.get(id),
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
  api.ball = ball;

  // cats + chickens
  function critter(kind, x, z) {
    const b = new Batch({ chunk: false }), head = new Batch({ chunk: false }), tail = new Batch({ chunk: false });
    const col = kind === 'cat' ? pick([0xe8943a, 0x9aa0a8, 0xf4f0e6, 0x3a3a42, 0xc9a06a]) : pick([0xf4f0e6, 0xb5623f, 0x8a5a33, 0xf2c200]);
    if (kind === 'cat') {
      b.box(col, 0, 0.14, 0, 0.18, 0.2, 0.46, 0, 0.03); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(col, sx * 0.06, 0, sz * 0.16, 0.06, 0.15, 0.06, 0, 0);
      head.box(col, 0, 0.0, 0, 0.17, 0.15, 0.15, 0, 0.02); head.box(col, -0.06, 0.15, 0, 0.05, 0.07, 0.04, 0, 0); head.box(col, 0.06, 0.15, 0, 0.05, 0.07, 0.04, 0, 0); head.box(0x1c1c24, -0.04, 0.07, 0.08, 0.03, 0.03, 0.01, 0, 0); head.box(0x1c1c24, 0.04, 0.07, 0.08, 0.03, 0.03, 0.01, 0, 0);
      tail.box(col, 0, 0, -0.02, 0.05, 0.05, 0.3, 0, 0);
    } else {
      b.ball(col, 0, 0.2, 0, 0.14, 0.14, 0.2, 1, 0.03); b.box(col, 0, 0.26, -0.2, 0.05, 0.16, 0.12, 0, 0); b.box(0xf2a31a, -0.03, 0, 0, 0.02, 0.1, 0.02, 0, 0); b.box(0xf2a31a, 0.03, 0, 0, 0.02, 0.1, 0.02, 0, 0);
      head.ball(col, 0, 0, 0, 0.06, 0.07, 0.06, 0, 0); head.box(0xf2a31a, 0, -0.01, 0.07, 0.04, 0.025, 0.05, 0, 0); head.box(0xd33b3b, 0, 0.07, 0, 0.02, 0.05, 0.05, 0, 0);
      tail.box(col, 0, 0, 0, 0.02, 0.0, 0.0, 0, 0);
    }
    const g = new THREE.Group(), bm = new THREE.Mesh(b.merged(), npcMat), hm = new THREE.Mesh(head.merged(), npcMat), tm = new THREE.Mesh(tail.merged(), npcMat);
    bm.castShadow = hm.castShadow = true; hm.position.set(0, kind === 'cat' ? 0.3 : 0.36, kind === 'cat' ? 0.27 : 0.2); tm.position.set(0, 0.2, kind === 'cat' ? -0.24 : -0.2);
    g.add(bm, hm, tm); g.position.set(x, 0, z); g.rotation.y = R() * 6.28; scene.add(g);
    const c = { kind, g, hm, tm, home: [x, z], tx: x, tz: z, state: 'idle', t: R() * 5, ph: R() * 6 };
    critters.push(c); return c;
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
      r.visible = !far; if (far && !n.walk) continue;
      n.t += dt;
      let moving = false;
      if (n.walk) {
        const w = n.walk, px = r.position.x, pz = r.position.z, ddx = w.x - px, ddz = w.z - pz, dist = Math.hypot(ddx, ddz);
        if (dist < 0.12) { n.walk = null; w.resolve(true); }
        else {
          const step = Math.min(dist, w.speed * dt); tmp.set(px + (ddx / dist) * step, 0, pz + (ddz / dist) * step);
          if (!n.ambient || true) pushOut(tmp, W.colliders, 0.28);
          const moved = Math.hypot(tmp.x - px, tmp.z - pz);
          r.position.x = tmp.x; r.position.z = tmp.z; moving = true;
          let d = Math.atan2(ddx, ddz) - r.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); r.rotation.y += d * Math.min(1, dt * 9);
          if (moved < step * 0.25) { w.stuck += dt; if (w.stuck > 1.6) { n.walk = null; w.resolve(dist < 1.5); } } else w.stuck = 0;
        }
      } else if (n.lookT != null) { let d = n.lookT - r.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); r.rotation.y += d * Math.min(1, dt * 7); }
      const f = n.f, sp = n.walk ? n.walk.speed : 0;
      n.phase += dt * sp * 4.2; n.swing += ((moving ? 1 : 0) - n.swing) * Math.min(1, dt * 8);
      const s = Math.sin(n.phase) * 0.75 * n.swing;
      if (n.sitting) {
        f.lL.rotation.x = f.lR.rotation.x = -1.45; f.lL.position.y = f.lR.position.y = 0.46; f.body.position.y = -0.36 + Math.sin(n.t * 1.8) * 0.004; f.aL.rotation.x = f.aR.rotation.x = -0.4;
      } else {
        f.lL.rotation.x = s; f.lR.rotation.x = -s; f.lL.position.y = f.lR.position.y = 0.82; f.aL.rotation.x = -s * 0.8; f.aR.rotation.x = s * 0.8;
        f.body.position.y = Math.abs(Math.sin(n.phase)) * 0.035 * n.swing + Math.sin(n.t * 2.2) * 0.006 * (1 - n.swing);
      }
      f.body.scale.y = 1 + Math.sin(n.t * 2.2) * 0.008;
      f.aL.rotation.z = 0.05; f.aR.rotation.z = -0.05;
      if (n.waveT > 0) { n.waveT -= dt; f.aR.rotation.x = 0; f.aR.rotation.z = -2.5 + Math.sin(n.t * 10) * 0.35; }
      if (n.bubble) { n.bubbleT -= dt; if (n.bubbleT <= 0) { r.remove(n.bubble); n.bubble.material.map.dispose(); n.bubble.material.dispose(); n.bubble = null; n._sayRes?.(); } }
      if (n.label) n.label.visible = dx * dx + dz * dz < 38 * 38;
    }
    // ball follows the nearest footballer loosely
    const fb = all.filter((n) => n.ambient && n.kid && n.speed > 3);
    if (fb.length) { const k = fb[Math.floor(performance.now() / 6000) % fb.length]; const bx = k.root.position.x + Math.sin(k.root.rotation.y) * 0.7, bz = k.root.position.z + Math.cos(k.root.rotation.y) * 0.7; ball.position.x += (bx - ball.position.x) * Math.min(1, dt * 6); ball.position.z += (bz - ball.position.z) * Math.min(1, dt * 6); ball.rotation.x += dt * 5; }
    // critters
    for (const c of critters) {
      const dx = c.g.position.x - cp.x, dz = c.g.position.z - cp.z; if (dx * dx + dz * dz > 90 * 90) { c.g.visible = false; continue; } c.g.visible = true;
      c.t -= dt; c.ph += dt * 6;
      if (c.state === 'idle') {
        if (c.kind === 'hen') c.hm.position.y = 0.36 - (Math.sin(c.ph * 1.3) > 0.6 ? 0.18 : 0), c.hm.rotation.x = Math.sin(c.ph * 1.3) > 0.6 ? 0.9 : 0;
        else { c.tm.rotation.y = Math.sin(c.ph * 0.4) * 0.5; c.hm.position.y = 0.3; }
        if (c.t <= 0) { c.state = 'walk'; const a = R() * 6.28, r = 1 + R() * 4; c.tx = c.home[0] + Math.cos(a) * r; c.tz = c.home[1] + Math.sin(a) * r; if (W.blocked && rectsHit(W, c.tx, c.tz)) { c.tx = c.home[0]; c.tz = c.home[1]; } c.t = 6; }
      } else {
        const ddx = c.tx - c.g.position.x, ddz = c.tz - c.g.position.z, dist = Math.hypot(ddx, ddz), spd = c.kind === 'cat' ? 0.9 : 0.7;
        if (dist < 0.1 || c.t <= 0) { c.state = 'idle'; c.t = 2 + R() * 6; }
        else { tmp.set(c.g.position.x + ddx / dist * spd * dt, 0, c.g.position.z + ddz / dist * spd * dt); pushOut(tmp, W.colliders, 0.15); c.g.position.x = tmp.x; c.g.position.z = tmp.z; let d = Math.atan2(ddx, ddz) - c.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); c.g.rotation.y += d * Math.min(1, dt * 8); c.g.position.y = Math.abs(Math.sin(c.ph)) * 0.02; c.hm.rotation.x = 0; if (c.kind === 'cat') c.tm.rotation.y = Math.sin(c.ph) * 0.3; }
      }
    }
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
function rectsHit(W, x, z) { return W.colliders.some((b) => x > b.min.x - 0.3 && x < b.max.x + 0.3 && z > b.min.z - 0.3 && z < b.max.z + 0.3 && b.max.y >= 0.3); }
