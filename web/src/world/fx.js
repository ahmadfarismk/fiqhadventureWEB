// Small life: dust puffs, birds, butterflies by day, fireflies by night. Two instanced meshes and one Points cloud in total.
import * as THREE from 'three';
import { time } from './mats.js';
import { rng, radialTexture } from './util.js';

export function createFx(scene) {
  const N = 48, puffs = Array.from({ length: N }, () => ({ t: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0, s: 0 })), m4 = new THREE.Matrix4(); let next = 0, alive = 0;
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xf3ead2, transparent: true, opacity: 0.55, depthWrite: false }), N); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);

  // birds and butterflies: a two-triangle wing pair flapping in the vertex shader, circling a home point
  const R = rng(404), fly = (n, size, colors, make) => {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.5, 0, 0, -0.5, 1, 0, -0.1, 0, 0, -0.5, 0, 0, 0.5, -1, 0, -0.1], 3));
    const a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 3), col = new THREE.Color();
    for (let i = 0; i < n; i++) { const o = make(i); a.set([o.x, o.y, o.z, o.r], i * 4); b.set([R() * 6.28, o.speed, o.flap, size * (0.8 + R() * 0.5)], i * 4); col.set(colors[i % colors.length]).toArray(c, i * 3); }
    g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('c', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: time, uDay: { value: 1 } },
      vertexShader: `attribute vec4 a, b; attribute vec3 c; uniform float uTime, uDay; varying vec3 vC; void main(){ float t = uTime * b.y + b.x; vec3 p = position * b.w; p.y += abs(position.x) * sin(uTime * b.z + b.x) * b.w * 0.8;
        float yaw = -t; float cs = cos(yaw), sn = sin(yaw); p = vec3(p.x * cs + p.z * sn, p.y, -p.x * sn + p.z * cs);
        vec3 w = a.xyz + vec3(cos(t) * a.w, sin(t * 2.3) * a.w * 0.08, sin(t) * a.w) + p; vC = c; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); if (uDay < 0.3) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: 'uniform float uDay; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * mix(0.4, 1.0, uDay), 1.0);\n#include <colorspace_fragment>\n}' });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; scene.add(o); return o;
  };
  const birds = fly(16, 0.75, ['#26323f', '#3b4654', '#f4f1ea'], (i) => ({ x: (i % 4) * 5 - 30 + R() * 8, y: 24 + R() * 10, z: -20 + R() * 40, r: 34 + R() * 26, speed: 0.13, flap: 7 + R() * 3 }));
  const flutter = fly(46, 0.13, ['#ffd23f', '#ff8fb8', '#ffffff', '#ff9a3d', '#7fc8ff'], () => ({ x: (R() - 0.5) * 220, y: 0.8 + R() * 0.7, z: (R() - 0.5) * 200, r: 1 + R() * 2, speed: 0.6 + R() * 0.5, flap: 16 + R() * 8 }));

  const fp = []; for (let i = 0; i < 260; i++) fp.push((R() - 0.5) * 240, 0.5 + R() * 1.8, (R() - 0.5) * 240);
  const fireflies = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)), new THREE.PointsMaterial({ map: radialTexture(), color: 0xe6ff7a, size: 0.34, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  fireflies.material.onBeforeCompile = (s) => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += vec3(sin(uTime * 0.6 + position.z), sin(uTime * 0.9 + position.x) * 0.4, cos(uTime * 0.5 + position.x)) * 0.9;').replace('gl_PointSize = size;', 'gl_PointSize = size * max(0.0, sin(uTime * 1.4 + position.x * 3.0 + position.z));'); };
  fireflies.frustumCulled = false; fireflies.visible = false; scene.add(fireflies);

  // confetti: small coloured cards thrown up from a spot (a chapter, a goal, a good result)
  const CN = 90, cards = Array.from({ length: CN }, () => ({ t: 9 })), cm = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.11, 0.17), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CN), dummy = new THREE.Object3D(); cm.frustumCulled = false; cm.visible = false; scene.add(cm);
  for (let i = 0; i < CN; i++) cm.setColorAt(i, new THREE.Color(['#ffd23f', '#2c8f5f', '#2c6bd6', '#e85d8a', '#ffffff', '#f08a24'][i % 6]));
  return {
    confetti(p) { for (const c of cards) { const a = Math.random() * 6.28, v = 0.6 + Math.random() * 2.2; Object.assign(c, { t: 0, x: p.x, y: p.y + 1.2, z: p.z, vx: Math.cos(a) * v, vy: 3.5 + Math.random() * 3, vz: Math.sin(a) * v, r: Math.random() * 6 }); } cm.visible = true; },
    puff(x, y, z, n = 4) { for (let i = 0; i < n; i++) { const p = puffs[next++ % N], a = Math.random() * 6.28, v = 0.5 + Math.random() * 0.9; Object.assign(p, { t: 0, x, y: y + 0.08, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, s: 0.07 + Math.random() * 0.08 }); } alive = 1; },
    update(dt, night) {
      if (alive) { alive = 0; puffs.forEach((p, i) => { if (p.t < 1) { p.t += dt * 2; alive = 1; p.x += p.vx * dt; p.z += p.vz * dt; p.y += dt * 0.35; p.vx *= 1 - dt * 3; p.vz *= 1 - dt * 3; } const s = p.t < 1 ? p.s * (1 + p.t) * (1 - p.t) * 1.6 : 0; mesh.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(p.x, p.y, p.z)); }); mesh.instanceMatrix.needsUpdate = true; mesh.visible = !!alive; }
      if (cm.visible) { let on = false; cards.forEach((c, i) => { c.t += dt; if (c.t < 3) { on = true; c.vy = Math.max(-1.3, c.vy - 9 * dt); c.vx *= 1 - dt; c.vz *= 1 - dt; c.x += c.vx * dt; c.y = Math.max(0.05, c.y + c.vy * dt); c.z += c.vz * dt; } dummy.position.set(c.x, c.y, c.z); dummy.rotation.set(c.r + c.t * 5, c.r + c.t * 3, 0); dummy.scale.setScalar(Math.min(1, Math.max(0, (3 - c.t) * 2))); dummy.updateMatrix(); cm.setMatrixAt(i, dummy.matrix); }); cm.instanceMatrix.needsUpdate = true; cm.visible = on; }
      const day = 1 - night; birds.material.uniforms.uDay.value = flutter.material.uniforms.uDay.value = day; birds.visible = flutter.visible = day > 0.3; fireflies.material.opacity = night * 0.9; fireflies.visible = night > 0.05;
    },
  };
}
