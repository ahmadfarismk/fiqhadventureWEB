// Kampung Sah web world: low-poly Malaysian kampung, built procedurally and merged for speed.
// buildWorld({THREE, scene, renderer, camera, anchors}) -> {
//   colliders: Box3[], half, groundAt(x,z), update(dt, hour, ctx),
//   npc({id, at, face, name, look, kid, role}) -> {root, setFace, lookAt, walkTo, say, sit, wave, remove},
//   marker([x,z]) / clearMarker(), interior(x,z) -> place key | null, places: {key: {c, door, size}} }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createWorldCtx, lerp, smooth, radialTexture } from './util.js';
import { createSky } from './sky.js';
import { buildTerrain } from './terrain.js';
import { buildMasjidComplex } from './masjid.js';
import { buildBuildings } from './buildings.js';
import { buildNature } from './nature.js';
import { createNpcSystem } from './npc.js';

const C = (h) => new THREE.Color(h);

export function buildWorld({ scene, renderer, camera, anchors }) {
  const W = createWorldCtx(anchors); W.RUMAH = anchors.RUMAH;
  const sky = createSky(scene);
  const terrain = buildTerrain(W, scene);
  // keep-out zones for scattering (footprints are reserved by each builder as well)
  for (const [k, p] of Object.entries(anchors.PLACES)) if (k !== 'tasik' && k !== 'padang') W.reserve(p.c[0], p.c[1], p.size[0], p.size[1], 2.5);
  for (const r of anchors.RUMAH) W.reserve(r.c[0], r.c[1] + 4, 20, 20, 0.5);
  W.reserve(0, -76, 44, 40, 1);
  buildMasjidComplex(W);
  buildBuildings(W);
  buildNature(W, scene);

  // ---------------- materials + meshes
  const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 });
  scene.add(W.B.build(solidMat));
  const winMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); W.winMats.push(winMat);
  scene.add(W.G.build(winMat, { cast: false, receive: false }));
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  scene.add(W.L.build(lampMat, { cast: false, receive: false }));
  const wtMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  scene.add(W.WT.build(wtMat, { cast: false, receive: false }));

  for (const S of W.shells) {
    S.wallMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 });
    S.roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
    S.glassMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); W.winMats.push(S.glassMat);
    S.grp = new THREE.Group();
    S.wallMesh = S.B.build(S.wallMat); S.roofMesh = S.R.build(S.roofMat); S.glassMesh = S.G.build(S.glassMat, { cast: false, receive: false });
    S.grp.add(S.wallMesh, S.roofMesh, S.glassMesh); scene.add(S.grp);
    for (const m of S.signs || []) scene.add(m);
  }
  for (const m of W.signs) if (!m.parent) scene.add(m);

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

  const winDay = C(0x78a9c4), winNight = C(0xffd278), lampDay = C(0xa59c88), lampNight = C(0xfff2c0);
  let t = 0;
  const world = {
    colliders: W.colliders, half: 158, groundAt: terrain.groundAt,
    sky, places: {}, shells: W.shells,
    npc: (o) => npcs.npc(o), marker: (at, o) => npcs.marker(at, o), clearMarker: () => npcs.clearMarker(),
    getNpc: (id) => npcs.get(id), ambient: npcs.ambient,
    interior(x, z) { for (const S of W.shells) { if (S.open) continue; const r = S.rect; if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return S.key; } return null; },
    update(dt, hour, ctx) {
      t += dt;
      const pp = ctx?.player?.position ?? camera.position;
      sky.update(dt, hour, camera, pp);
      const n = sky.night;
      winMat.color.copy(winDay).lerp(winNight, n);
      lampMat.color.copy(lampDay).lerp(lampNight, n);
      halo.material.opacity = n * 0.85; halo.visible = n > 0.02;
      if (poolMesh) { poolMat.opacity = n * 0.55; poolMesh.visible = n > 0.02; }
      for (const S of W.shells) {
        S.glassMat.color.copy(winDay).lerp(winNight, n);
        const r = S.rect, cp = camera.position, inside = (pp.x > r.x0 - 0.1 && pp.x < r.x1 + 0.1 && pp.z > r.z0 - 0.1 && pp.z < r.z1 + 0.1) || (cp.x > r.x0 - 0.3 && cp.x < r.x1 + 0.3 && cp.z > r.z0 - 0.3 && cp.z < r.z1 + 0.3 && cp.y < 10);
        const target = inside ? 1 : 0; S.fade += Math.sign(target - S.fade) * Math.min(Math.abs(target - S.fade), dt * 4);
        const f = S.fade;
        if (f !== S._f) {
          S._f = f;
          S.wallMat.opacity = 1 - 0.82 * f; S.wallMat.transparent = f > 0.001; S.wallMat.depthWrite = f < 0.2;
          S.roofMat.opacity = 1 - f; S.roofMat.transparent = f > 0.001; S.roofMesh.visible = f < 0.98;
          for (const m of S.fadeables) { m.opacity = 1 - 0.85 * f; m.transparent = true; }
        }
      }
      terrain.update(t);
      npcs.update(dt, ctx, camera);
      nature.update?.(t);
    },
  };
  const nature = W.natureUpdate ? { update: W.natureUpdate } : {};
  for (const [k, p] of Object.entries(anchors.PLACES)) world.places[k] = { c: p.c, door: p.door, size: p.size, label: p.label };
  world.debug = { W, renderer };
  return world;
}
