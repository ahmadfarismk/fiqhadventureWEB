// Third-person kid + camera. Everything runs on frame time with exponential smoothing (the same feel at 30, 60 or 144 fps) and long
// frames are split into small steps, so movement never stutters or tunnels.
// Red line 1: the player only ever walks, runs, hops, sits or plays the wuduk / lesson gestures in avatar/pose.js. No prayer poses.
import * as THREE from 'three';
import { input } from './input.js';
import { Avatar } from '../avatar/avatar.js';

const NEAR = 1.7, RADIUS = 0.3, WALK = 4.2, RUN = 7, GRAVITY = 22, JUMP = 6.5;
const damp = (r, dt) => 1 - Math.exp(-r * dt), { clamp } = THREE.MathUtils;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createPlayer(scene, camera, world) {
  const root = new THREE.Group(); scene.add(root);
  const avatar = new Avatar('pemain_L'); root.add(avatar.root);
  const cam = { yaw: Math.PI, pitch: 0.35, dist: 6.5 };            // where the player wants the camera
  const eye = { yaw: Math.PI, pitch: 0.35, dist: 6.5, fov: 60, x: 0, y: 1.3, z: 0, room: 0, near: 1, lift: 0, px: 0, py: 0, pz: 0 }; // where it is
  const vel = new THREE.Vector3(), dir = new THREE.Vector3(), pivot = new THREE.Vector3(), aim = new THREE.Vector3(), inn = new THREE.Vector3(), ray = new THREE.Vector3(), grid = world.grid;
  let frozen = 0, seated = null, vy = 0, air = false, hold = '', emote = '', emoteT = 0, focus = null, auto = null, ride = null, wind = 0, hop = false, steps = 0, room = null; // wind: the short crouch before a hop

  let L = 0, short = 0; // slide(): length of the camera arm, and how much the walls cut off it
  const slide = (lift, free) => { // puts the indoor camera spot in `inn`; -> how much of the way from the child to it is free (metres)
    const r = room.rect, m = room.t + 0.25, a = Math.min(1.4, eye.pitch + lift), h = Math.cos(a) * eye.dist, cx = pivot.x + Math.sin(eye.yaw) * h, cz = pivot.z + Math.cos(eye.yaw) * h, cy = Math.max(0.35, pivot.y + Math.sin(a) * eye.dist), x = clamp(cx, r.x0 + m, r.x1 - m), z = clamp(cz, r.z0 + m, r.z1 - m);
    short = Math.hypot(cx - x, cz - z); const q = free ? Math.min(1, short / (h || 1)) : 0; inn.set(x, Math.min(room.H - 0.3, cy + (pivot.y + 0.85 - cy) * q * (1 - lift / 1.2)), z); // back to a wall: over the shoulder
    L = inn.distanceTo(pivot); ray.copy(inn).sub(pivot).divideScalar(L || 1); return grid.ray(pivot, ray, L, 0.12, 1.3, 0);
  };

  const free = (lift) => { // outdoors: aims `dir` from the child to the camera; -> how far it may back off before a wall
    const a = Math.min(1.4, eye.pitch + lift), cp = Math.cos(a); dir.set(Math.sin(eye.yaw) * cp, Math.sin(a), Math.cos(eye.yaw) * cp); const d = focus ? focus.dist : cam.dist;
    return Math.min(grid.ray(pivot, dir, d, 0.15, 2, 0.8) - 0.15, world.wallAhead(inn.copy(pivot).addScaledVector(dir, 0.3), dir, d - 0.3) + 0.3); // 0.3: on a doorstep, looking away from the house, its own wall is not in the way
  };

  const player = {
    root, avatar, camera: cam, velocity: vel, pace: 1, // pace: slower while dribbling a ball
    get position() { return root.position; },
    get frozen() { return frozen > 0; }, get seated() { return !!seated; }, get airborne() { return air; },
    freeze() { frozen++; }, unfreeze() { frozen = Math.max(0, frozen - 1); },
    teleport(x, z, faceYaw) { root.position.set(x, 0, z); vel.set(0, 0, 0); vy = 0; if (faceYaw != null) { root.rotation.y = faceYaw; cam.yaw = faceYaw + Math.PI; } player.snap(); },
    snap() { Object.assign(eye, { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist, x: root.position.x, y: root.position.y + 1.3, z: root.position.z, room: world.room?.(root.position.x, root.position.z) ? 1 : 0, near: 1, lift: 0, px: 0, py: 0, pz: 0 }); room = world.room?.(root.position.x, root.position.z) ?? room; },
    faceTowards(x, z) { root.rotation.y = Math.atan2(x - root.position.x, z - root.position.z); },
    setSeated(v) { seated = v ? (typeof v === 'string' ? v : 'sit') : null; },
    /** on a vehicle: { mul, anim, y }, or null */
    get ride() { return ride; }, set ride(v) { ride = v; avatar.fig.position.y = v?.y ?? 0; },
    /** cutscene walk (works while frozen); resolves on arrival or when stopWalk() is called */
    walkTo(x, z, speed = 3) { player.stopWalk(); return new Promise((res) => { auto = { x, z, speed, res, t: 0 }; }); }, stopWalk() { auto?.res(); auto = null; },
    /** hold a gesture (talk, read, wuduk_*...) while standing still, until releaseAnim() */
    holdAnim(a) { hold = a; }, releaseAnim() { hold = ''; },
    emote(a, sec = 2.4) { emote = a; emoteT = sec; },
    setLook(look) { avatar.applyLook(look); },
    setColors({ baju, seluar, songkok } = {}) { const L = { ...avatar.look }; if (baju != null) L.baju = baju; if (seluar != null) L.seluar = L.kain = seluar; if (songkok != null) L.headwear_color = songkok; avatar.applyLook(L); },
    showHat(v) { if (avatar.look.gender !== 'P') avatar.setHeadwear(v ? 'songkok' : 'none'); },
    /** cinematic shot: target = {x,y,z} or an Object3D; cameraRelease() ends it */
    cameraFocus(target, dist = 5, pitch = 0.3, yaw) { focus = { target, dist, pitch }; if (yaw != null) cam.yaw = eye.yaw + wrap(yaw - eye.yaw); }, cameraRelease() { focus = null; }, get shot() { return !!focus; },
    update(dt) {
      cam.yaw -= input.look.dx * 0.006; cam.pitch = clamp(cam.pitch + input.look.dy * 0.004, 0.05, 1.2); cam.dist = clamp(cam.dist + input.zoom * 0.6, 3, 14);
      input.look.dx = input.look.dy = input.zoom = 0;

      const mx = frozen ? 0 : input.move.x, mz = frozen ? 0 : input.move.z; let len = Math.min(1, Math.hypot(mx, mz)); if (len < 0.05) len = 0;
      if (seated === 'sit') { if (len > 0.5 && !frozen) seated = null; else len = 0; }
      let ang = cam.yaw + Math.PI - Math.atan2(mx, mz), speed = (ride ? WALK * ride.mul : input.run ? RUN : WALK) * len * player.pace;
      if (auto) { const ax = auto.x - root.position.x, az = auto.z - root.position.z, d = Math.hypot(ax, az); auto.t += dt; if (d < 0.25 || auto.t > 25) player.stopWalk(); else { ang = Math.atan2(ax, az); speed = Math.min(auto.speed, 1 + d * 2); len = 1; } }
      dir.set(Math.sin(ang) * speed, 0, Math.cos(ang) * speed);
      const jump = input.jump && !frozen && !seated && !ride; input.jump = false; if (jump && !air && !wind) wind = 0.07; if (wind && (wind = Math.max(0, wind - dt)) === 0 && !air) { vy = JUMP; air = hop = true; }

      const p = root.position, n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n, yaw0 = root.rotation.y;
      for (let i = 0; i < n; i++) {
        const k = damp(ride ? (len ? 5 : 7) : len ? 12 : 15, h); vel.x += (dir.x - vel.x) * k; vel.z += (dir.z - vel.z) * k;
        const px = p.x, pz = p.z; p.x += vel.x * h; p.z += vel.z * h; grid.push(p, RADIUS, p.y);
        const lim = world.half ?? 158; p.x = clamp(p.x, -lim, lim); p.z = clamp(p.z, -lim, lim);
        if (Math.hypot(p.x - px, p.z - pz) < Math.hypot(vel.x, vel.z) * h * 0.3) { vel.x = (p.x - px) / h; vel.z = (p.z - pz) / h; } // pressed against a wall: stop running on the spot
        const floor = grid.floor(p.x, p.z, p.y);
        if (air || p.y > floor + 0.32) { air = true; vy -= GRAVITY * h; p.y += vy * h; if (p.y <= floor && vy <= 0) { p.y = floor; air = hop = false; avatar.thud(-vy); vy = 0; world.fx?.puff(p.x, p.y, p.z, 7); } }
        else p.y += (floor - p.y) * damp(18, h); // stairs and kerbs glide
        if (len) root.rotation.y += wrap(ang - root.rotation.y) * damp(12, h);
      }

      // body language
      const v = Math.hypot(vel.x, vel.z), turn = wrap(root.rotation.y - yaw0) / Math.max(dt, 1e-3);
      emoteT -= dt; avatar.move(seated || air || ride ? 0 : v, dt);
      const want = seated ?? (ride ? (ride.anim === 'idle' ? 'skuter' : ride.anim) : air && (hop || vy < -1.5) ? 'jump' : v > 0.3 ? 'idle' : emoteT > 0 ? emote : hold || 'idle'); if (want !== avatar.anim) avatar.play(want, want === 'jump' ? 0.09 : 0.2);
      avatar.lean += (clamp(-turn * v * 0.45, -9, 9) - avatar.lean) * damp(8, dt);
      avatar.vy = vy; avatar.duck = wind ? 1 : 0;
      avatar.blobY = 0.055 - p.y + grid.floor(p.x, p.z, p.y); avatar.blobK = clamp(1 - p.y * 0.35, 0.5, 1);
      avatar.update(dt);
      if (avatar.steps !== steps) { steps = avatar.steps; if (!air && !seated && !ride && v > 5) world.fx?.puff(p.x, p.y, p.z, 2); } // dust under each running footfall

      // camera
      const f = focus && (focus.target.isObject3D ? focus.target.getWorldPosition(pivot) : pivot.copy(focus.target)); const tx = f ? f.x : p.x, ty = f ? f.y + (focus.target.isObject3D ? 1.2 : 0) : p.y + 1.3, tz = f ? f.z : p.z;
      const kf = damp(f ? 5 : 14, dt); eye.x += (tx - eye.x) * kf; eye.z += (tz - eye.z) * kf; eye.y += (ty - eye.y) * damp(f ? 5 : 9, dt);
      const ka = damp(f ? 5 : 24, dt); eye.yaw += (cam.yaw - eye.yaw) * ka; eye.pitch += ((f ? focus.pitch : cam.pitch) - eye.pitch) * ka;
      pivot.set(eye.x, eye.y, eye.z);
      let want2 = f ? focus.dist : cam.dist;
      const R = world.room?.(eye.x, eye.z); if (R) room = R;
      if (R) { const cp = Math.cos(eye.pitch); dir.set(Math.sin(eye.yaw) * cp, Math.sin(eye.pitch), Math.cos(eye.yaw) * cp); } else {
        let lift = 0; if (!f) for (let best = 0, a = 0; a < 1.3; a += 0.3) { const d = free(a); if (d > best + 0.15) { best = d; lift = a; } if (best > 1.7) break; } // back against a wall outside: look down from under the eaves
        eye.lift += (lift - eye.lift) * damp(9, dt); want2 = Math.max(0.05, Math.min(free(eye.lift), lift ? 2.5 : want2));
      }
      eye.dist += (want2 - eye.dist) * damp(want2 < eye.dist ? (eye.room > 0 ? 7 : 18) : 4, dt); // duck in fast (softer through a door), ease back out
      const c = camera.position.copy(pivot).addScaledVector(dir, eye.dist); if (c.y < 0.35) c.y = 0.35; aim.copy(pivot);
      eye.room = clamp(eye.room + (R ? dt : -dt) * 4, 0, 1);
      if (eye.room > 0) { // indoors the camera slides along the walls and ceiling instead of leaving the room, and climbs over a shelf or wardrobe right behind the child
        const k = eye.room * eye.room * (3 - 2 * eye.room);
        let lift = R || f ? 0 : eye.lift; if (R && !f) for (let best = 0, a = 0; a < 1.3; a += 0.3) { const d = slide(a, true); if (d > best + 0.15) { best = d; lift = a; } if (best >= Math.min(1.7, L)) break; }
        eye.lift += (lift - eye.lift) * damp(9, dt); const hit = slide(eye.lift, !f), want3 = Math.max(0.05, hit < L ? hit - 0.12 : L) / (L || 1);
        eye.near += (want3 - eye.near) * damp(want3 < eye.near ? 28 : 4, dt); inn.copy(pivot).addScaledVector(ray, L * eye.near);
        c.lerp(inn, k); if (!f) { const a = Math.min(short * 0.1, 0.35) * k; aim.x -= Math.sin(eye.yaw) * a; aim.z -= Math.cos(eye.yaw) * a; }
      } else eye.near = 1;
      const ox = c.x, oy = c.y, oz = c.z; if (!R && !f) for (const S of world.shells) { const q = S.rect; if (!S.open && c.x > q.x0 - 1.2 && c.x < q.x1 + 1.2 && c.z > q.z0 - 1.2 && c.z < q.z1 + 1.2) c.y = Math.min(c.y, S.H - 1); } // under the eaves, not in the roof
      for (const b of grid.near(c.x, c.z, 0.2)) { // never inside a post, and eased around it so that a door frame does not jolt the view
        const x0 = b.min.x - 0.16, x1 = b.max.x + 0.16, z0 = b.min.z - 0.16, z1 = b.max.z + 0.16; if (c.x <= x0 || c.x >= x1 || c.z <= z0 || c.z >= z1 || c.y > b.max.y + 0.12 || c.y < b.min.y - 0.12 || x1 - x0 > 1.6 || z1 - z0 > 1.6) continue;
        const l = c.x - x0, e = x1 - c.x, n1 = c.z - z0, s1 = z1 - c.z, w = Math.min(l, e, n1, s1); if (w === l) c.x = x0; else if (w === e) c.x = x1; else if (w === n1) c.z = z0; else c.z = z1;
      }
      const kp = damp(16, dt); eye.px += (c.x - ox - eye.px) * kp; eye.py += (c.y - oy - eye.py) * kp; eye.pz += (c.z - oz - eye.pz) * kp; c.y = oy + eye.py; c.x = ox + eye.px; c.z = oz + eye.pz;
      const jauh = Math.hypot(c.x - pivot.x, c.z - pivot.z), dekat = f ? 0 : NEAR - Math.hypot(jauh, c.y - pivot.y); // squeezed (corner, wardrobe, wall): never hide the child or fill the screen with the head
      if (dekat > 0) { // go up and look down past the child
        c.y = Math.min(R ? R.H - 0.15 : Infinity, pivot.y + Math.sqrt(NEAR * NEAR - jauh * jauh)); const sx = Math.sin(eye.yaw), sz = Math.cos(eye.yaw), lalu = Math.max(0, -((c.x - pivot.x) * sx + (c.z - pivot.z) * sz)), w = Math.min(1, dekat / 0.4);
        aim.x += (pivot.x - sx * (0.35 + lalu) - aim.x) * w; aim.z += (pivot.z - sz * (0.35 + lalu) - aim.z) * w;
      }
      camera.lookAt(aim);
      const fov = 60 + clamp((v - 4.6) / 2.4, 0, ride ? 1.6 : 1) * 5; if (Math.abs(fov - eye.fov) > 0.01) { eye.fov += (fov - eye.fov) * damp(5, dt); camera.fov = eye.fov; camera.updateProjectionMatrix(); }
    },
  };
  return player;
}
