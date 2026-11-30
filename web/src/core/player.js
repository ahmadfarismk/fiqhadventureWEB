// Third-person kid avatar + camera. Collision = XZ circle vs world AABBs (world.colliders: THREE.Box3[]).
// Red line 1: this rig only ever walks/idles/sits. No prayer poses exist in this file, and none may be added.
import * as THREE from 'three';
import { input } from './input.js';

const RADIUS = 0.35, WALK = 4.2, RUN = 7;

export function createPlayer(scene, camera, world) {
  const root = new THREE.Group();
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true });
  const skin = mat(0xd9a07a), baju = mat(0x2c8f5f), seluar = mat(0x24324a), songkok = mat(0x16202f);
  const part = (geo, m, x, y, z, parent = root) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const body = part(new THREE.BoxGeometry(0.5, 0.55, 0.28), baju, 0, 0.95, 0);
  const head = part(new THREE.BoxGeometry(0.38, 0.38, 0.36), skin, 0, 1.42, 0);
  const hat = part(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12), songkok, 0, 1.66, 0);
  // eyes so facing is readable
  part(new THREE.BoxGeometry(0.06, 0.06, 0.02), mat(0x16202f), -0.08, 1.45, 0.19);
  part(new THREE.BoxGeometry(0.06, 0.06, 0.02), mat(0x16202f), 0.08, 1.45, 0.19);
  const limb = (m, w, h, x, y) => { const pivot = new THREE.Group(); pivot.position.set(x, y, 0); root.add(pivot); part(new THREE.BoxGeometry(w, h, w), m, 0, -h / 2, 0, pivot); return pivot; };
  const armL = limb(baju, 0.15, 0.5, -0.33, 1.2), armR = limb(baju, 0.15, 0.5, 0.33, 1.2);
  const legL = limb(seluar, 0.18, 0.68, -0.12, 0.68), legR = limb(seluar, 0.18, 0.68, 0.12, 0.68);
  // blob shadow (cheap, always readable)
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; root.add(blob);
  scene.add(root);

  const mats = { baju, seluar, songkok, skin };
  const cam = { yaw: Math.PI, pitch: 0.35, dist: 6.5 };
  const vel = new THREE.Vector3();
  let phase = 0, frozen = 0, seated = false;
  const tmp = new THREE.Vector3();

  const player = {
    root, mats, head, hat,
    get position() { return root.position; },
    get frozen() { return frozen > 0; },
    freeze() { frozen++; }, unfreeze() { frozen = Math.max(0, frozen - 1); },
    teleport(x, z, faceYaw) { root.position.set(x, 0, z); if (faceYaw != null) { root.rotation.y = faceYaw; cam.yaw = faceYaw + Math.PI; } },
    faceTowards(x, z) { root.rotation.y = Math.atan2(x - root.position.x, z - root.position.z); },
    setSeated(v) { seated = v; },
    setColors({ baju: b, seluar: s, songkok: k } = {}) { if (b != null) baju.color.set(b); if (s != null) seluar.color.set(s); if (k != null) songkok.color.set(k); },
    showHat(v) { hat.visible = v; },
    camera: cam,
    update(dt) {
      // camera input
      cam.yaw -= input.look.dx * 0.006; cam.pitch = THREE.MathUtils.clamp(cam.pitch + input.look.dy * 0.004, 0.05, 1.2);
      cam.dist = THREE.MathUtils.clamp(cam.dist + input.zoom * 0.6, 3, 14);
      input.look.dx = input.look.dy = input.zoom = 0;

      // movement relative to camera
      const mx = frozen ? 0 : input.move.x, mz = frozen ? 0 : input.move.z;
      const len = Math.min(1, Math.hypot(mx, mz));
      const speed = (input.run ? RUN : WALK) * len;
      if (len > 0.05) {
        const fwdYaw = cam.yaw + Math.PI; // camera looks along -dir
        const ang = fwdYaw - Math.atan2(mx, mz);
        tmp.set(Math.sin(ang), 0, Math.cos(ang));
        vel.lerp(tmp.multiplyScalar(speed), Math.min(1, dt * 12));
        const targetYaw = ang;
        let d = targetYaw - root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        root.rotation.y += d * Math.min(1, dt * 12);
      } else vel.multiplyScalar(Math.max(0, 1 - dt * 14));

      const p = root.position;
      p.x += vel.x * dt; resolve(p, world.colliders);
      p.z += vel.z * dt; resolve(p, world.colliders);
      const lim = world.half ?? 158; p.x = THREE.MathUtils.clamp(p.x, -lim, lim); p.z = THREE.MathUtils.clamp(p.z, -lim, lim);
      p.y = world.groundAt ? world.groundAt(p.x, p.z) : 0;

      // walk cycle
      const v = Math.hypot(vel.x, vel.z);
      phase += dt * v * 2.4;
      const sw = seated ? 0 : Math.sin(phase) * Math.min(0.7, v * 0.12);
      armL.rotation.x = sw; armR.rotation.x = -sw; legL.rotation.x = seated ? -1.4 : -sw; legR.rotation.x = seated ? -1.4 : sw;
      body.position.y = 0.95 + (seated ? -0.35 : Math.abs(Math.sin(phase)) * 0.04 * Math.min(1, v));
      head.position.y = body.position.y + 0.47; hat.position.y = head.position.y + 0.24;

      // camera follow
      const target = tmp.set(p.x, p.y + 1.3, p.z);
      const off = new THREE.Vector3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(cam.dist);
      // pull the camera in front of solid things (trees, walls) between it and the player
      let dist = cam.dist;
      if (world.colliders) {
        const dir = off.clone().normalize(), pt = new THREE.Vector3();
        for (let s = 0.8; s < cam.dist; s += 0.4) {
          pt.copy(target).addScaledVector(dir, s);
          if (world.colliders.some((b) => b.max.y > 2 && b.containsPoint(pt)) && !world.interior?.(pt.x, pt.z)) { dist = Math.max(1.2, s - 0.3); break; }
        }
      }
      off.setLength(dist);
      camera.position.lerp(target.clone().add(off), Math.min(1, dt * 10));
      camera.lookAt(target);
    },
  };
  return player;
}

function resolve(p, boxes) {
  if (!boxes) return;
  for (const b of boxes) {
    if (b.max.y < 0.3 || b.min.y > 1.6) continue; // steps/overhead don't block
    const cx = Math.max(b.min.x, Math.min(p.x, b.max.x)), cz = Math.max(b.min.z, Math.min(p.z, b.max.z));
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= RADIUS * RADIUS) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), push = (RADIUS - d) / d; p.x += dx * push; p.z += dz * push; }
    else { // centre inside box: push out the shortest way
      const opts = [[b.min.x - RADIUS - p.x, 0], [b.max.x + RADIUS - p.x, 0], [0, b.min.z - RADIUS - p.z], [0, b.max.z + RADIUS - p.z]];
      opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1])); p.x += opts[0][0]; p.z += opts[0][1];
    }
  }
}
