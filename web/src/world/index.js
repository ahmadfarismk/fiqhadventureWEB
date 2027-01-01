// Kampung Ilmu web world: low-poly Malaysian kampung, built procedurally and merged for speed.
// buildWorld({THREE, scene, renderer, camera, anchors}) -> {
//   colliders: Box3[], half, groundAt(x,z), update(dt, hour, ctx),
//   npc({id, at, face, name, look, kid, role}) -> {root, setFace, lookAt, walkTo, say, sit, wave, remove},
//   marker([x,z]) / clearMarker(), interior(x,z) -> place key | null, places: {key: {c, door, size}} }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Batch, compose, pack, createWorldCtx, buildSigns, radialTexture } from './util.js';
import { createSky } from './sky.js';
import { buildTerrain, SAWAH, PELATARAN } from './terrain.js';
import { buildMasjidComplex } from './masjid.js';
import { buildBuildings } from './buildings.js';
import { buildNature } from './nature.js';
import { createNpcSystem } from './npc.js';
import { fanGeo } from './detail.js';
import { lit, time, walker, ghost, ghostDepth, fades } from './mats.js';
import { buildGround } from './grass.js';
import { createFx } from './fx.js';
import { SPOT } from '../data/roleplay/warga.js';
import { placeModels } from './models.js';

const C = (h) => new THREE.Color(h);

export function buildWorld({ scene, renderer, camera, anchors }) {
  const W = createWorldCtx(anchors); W.RUMAH = anchors.RUMAH;
  const sky = createSky(scene);
  const terrain = buildTerrain(W, scene);
  // keep-out zones for scattering (footprints are reserved by each builder as well)
  for (const [k, p] of Object.entries(anchors.PLACES)) if (k !== 'tasik' && k !== 'padang') W.reserve(p.c[0], p.c[1], p.size[0], p.size[1], 2.5);
  for (const r of anchors.RUMAH) W.reserve(r.c[0], r.c[1] + 4, 20, 20, 0.5);
  W.reserve(0, -80.5, 46, 54, 1);
  buildMasjidComplex(W);
  buildBuildings(W);
  placeModels(W, scene, () => { sky.shadowDirty = true; });
  for (const s of Object.values(SPOT)) for (const [x, z] of s.path ?? [s.at]) W.reserve(x, z, 1.6, 1.6); W.reserve(-14, 64, 17, 17); // where villagers stand, walk and play tag: no trees
  for (const [x0, z0, x1, z1] of SAWAH) W.reserve((x0 + x1) / 2 - 1.5, (z0 + z1) / 2, x1 - x0 + 3, z1 - z0, 1); for (const [x, z, r] of PELATARAN) W.reserve(x, z, r * 2, r * 2);
  const nature = buildNature(W, scene);
  const ground = buildGround(W, scene), fx = createFx(scene);

  // ---------------- materials + meshes
  const solidMat = lit(), rooms = []; // the furnishing of a closed room is a mesh of its own, drawn only when the player is near enough to see it
  for (const S of W.shells) if (!S.open) {
    const r = S.rect, t = S.t - 0.03, own = [], box = new THREE.Box3(); box.min.set(r.x0 + t, -1, r.z0 + t); box.max.set(r.x1 - t, S.H + 0.01, r.z1 - t);
    for (const b of [W.B, S.B, S.R]) for (const [k, list] of b.cells) { const keep = []; for (const g of list) { if (!g.boundingBox) g.computeBoundingBox(); (box.containsBox(g.boundingBox) ? own : keep).push(g); } if (keep.length) b.cells.set(k, keep); else b.cells.delete(k); }
    if (own.length) { const m = new THREE.Mesh(mergeGeometries(own), solidMat); m.receiveShadow = true; m.visible = false; scene.add(m); rooms.push({ m, r }); }
  }
  const lods = W.B.build(solidMat); scene.add(lods); const thin = [...lods.children];
  const winMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  scene.add(W.G.build(winMat, { cast: false, receive: false }));
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  scene.add(W.L.build(lampMat, { cast: false, receive: false }));
  const wtMat = lit({ transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  scene.add(W.WT.build(wtMat, { cast: false, receive: false }));

  // ceiling fans, turned in the shader
  const fanMat = lit(); fanMat.onBeforeCompile = (s) => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fa = uTime * 4.2 + instanceMatrix[3].x, fc = cos(fa), fs = sin(fa); transformed.xz = vec2(position.x * fc - position.z * fs, position.x * fs + position.z * fc);'); };
  const fans = new THREE.InstancedMesh(fanGeo(new Batch({ chunk: false })), fanMat, W.fans.length); W.fans.forEach(([x, y, z, r], i) => fans.setMatrixAt(i, compose(x, y, z, r, 1, r))); fans.frustumCulled = false; scene.add(fans);

  // every enterable building in one wall+roof mesh and one glass mesh; see mats.js ghost()
  const tag = (b, sid, out) => { for (const l of b.cells.values()) for (const g of l) { g.setAttribute('sid', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(sid), 1)); out.push(g); } };
  const gg = [], shellMat = ghost(lit()), shellDepth = ghostDepth(); for (const S of W.shells) tag(S.G, S.id, gg);
  for (const [a, b] of [[-1e9, -50], [-50, 40], [40, 1e9]]) { // west, middle, east: what is out of view is not drawn
    const sg = []; for (const S of W.shells) { const x = (S.rect.x0 + S.rect.x1) / 2; if (x < a || x >= b) continue; tag(S.B, S.id, sg); tag(S.R, S.id + 0.5, sg); }
    const m = pack(sg, shellMat); thin.push(m); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = shellDepth; scene.add(m);
  }
  const glassMat = ghost(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); scene.add(new THREE.Mesh(mergeGeometries(gg), glassMat));
  const signs = buildSigns(W.signs); ghost(signs.material); scene.add(signs);

  // lamp halos + ground light pools (additive, driven by night factor)
  const halo = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(W.lamps.flat(), 3)),
    new THREE.PointsMaterial({ map: radialTexture(), color: 0xffd596, size: 3.4, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.frustumCulled = false; scene.add(halo);
  const pg = [];
  for (const [x, z, r, y, i] of W.pools) {
    const n = 14, pos = [], col = [], idx = [];
    pos.push(x, y, z); col.push(1 * i, 0.82 * i, 0.5 * i);
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; pos.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r); col.push(0, 0, 0); }
    for (let k = 0; k < n; k++) idx.push(0, 1 + ((k + 1) % n), 1 + k);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); pg.push(g);
  }
  const poolMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const poolMesh = pg.length ? new THREE.Mesh(mergeGeometries(pg), poolMat) : null; if (poolMesh) { poolMesh.frustumCulled = false; poolMesh.renderOrder = 2; scene.add(poolMesh); }

  const npcs = createNpcSystem(W, scene);
  const insideKey = (x, z, m = 0.3) => { for (const S of W.shells) { const r = S.rect; if (x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m) return S; } return null; };

  const NIGHT = C(0x5a6ca8), winDay = C(0x78a9c4), winNight = C(0xffd278), lampDay = C(0xe6dcc4), lampNight = C(0xfff2c0);
  const world = {
    colliders: W.colliders, grid: W.grid, half: 148, groundAt: W.deckAt ?? terrain.groundAt, roadRects: W.roadRects,
    sky, ground, fx, places: {}, shells: W.shells,
    npc: (o) => npcs.npc(o), marker: (at, o) => npcs.marker(at, o), clearMarker: () => npcs.clearMarker(),
    getNpc: (id) => npcs.get(id), npcs: () => npcs.all(), labels(v) { npcs.showLabels = v; }, ambient: npcs.ambient, ball: npcs.ball, set ballFree(v) { npcs.ballFree = v; },
    /** key of the building at x, z, open ones included */
    placeAt(x, z) { return W.shells.find(({ rect: r }) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)?.key ?? null; },
    interior(x, z) { for (const S of W.shells) { if (S.open) continue; const r = S.rect; if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return S.key; } return null; },
    /** the closed room at x, z (the camera stays within it), or null */
    room(x, z) { for (const S of W.shells) { const r = S.rect; if (!S.open && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return S; } return null; },
    /** how far a ray from outside may go before it enters a closed building (or max) */
    wallAhead(o, d, max) { for (const S of W.shells) { if (S.open) continue; const r = S.rect; let a = 0, b = max; for (const [p, v, lo, hi] of [[o.x, d.x, r.x0 - 0.2, r.x1 + 0.2], [o.z, d.z, r.z0 - 0.2, r.z1 + 0.2]]) { if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) b = -1; continue; } const s = (lo - p) / v, e = (hi - p) / v; a = Math.max(a, Math.min(s, e)); b = Math.min(b, Math.max(s, e)); } if (a < b && o.y + d.y * a < S.H + 0.4) max = a; } return max; },
    update(dt, hour, ctx) {
      time.value += dt;
      const pp = ctx?.player?.position ?? camera.position;
      sky.update(dt, hour, camera, pp);
      const n = sky.night; walker.value.copy(pp); fx.update(dt, n);
      W.water.uSky.value.copy(sky.cur.hor); W.water.uLight.value.setRGB(1, 1, 1).lerp(NIGHT, n);
      winMat.color.copy(winDay).lerp(winNight, n); glassMat.color.copy(winMat.color);
      lampMat.color.copy(lampDay).lerp(lampNight, n);
      halo.material.opacity = n * 0.85; halo.visible = n > 0.02;
      if (poolMesh) { poolMat.opacity = n * 0.55 * (1 - 0.75 * (sky.indoor ?? 0)); poolMesh.visible = n > 0.02; }
      let indoor = 0;
      for (const S of W.shells) {
        const r = S.rect, cp = camera.position, inside = (pp.x > r.x0 - 0.1 && pp.x < r.x1 + 0.1 && pp.z > r.z0 - 0.1 && pp.z < r.z1 + 0.1) || (cp.x > r.x0 - 0.3 && cp.x < r.x1 + 0.3 && cp.z > r.z0 - 0.3 && cp.z < r.z1 + 0.3 && cp.y < 10);
        const target = inside ? 1 : 0; S.fade += Math.sign(target - S.fade) * Math.min(Math.abs(target - S.fade), dt * 4);
        const open = S.open && S.fade > 0.9; if (open !== !!S.wasOpen) { S.wasOpen = open; sky.shadowDirty = true; }
        if (S.open) fades.value[S.id] = S.fade; else indoor = Math.max(indoor, S.fade);
      }
      for (const m of thin) m.userData.thin(camera.position);
      for (const { m, r } of rooms) m.visible = Math.max(r.x0 - pp.x, pp.x - r.x1, r.z0 - pp.z, pp.z - r.z1) < 22;
      sky.indoor = indoor; fans.visible = indoor > 0;
      nature.update(camera, pp);
      npcs.update(dt, ctx, camera);
    },
  };
  for (const [k, p] of Object.entries(anchors.PLACES)) world.places[k] = { c: p.c, door: p.door, size: p.size, label: p.label };
  world.debug = { W, renderer };
  return world;
}
