// Sky dome (gradient + sun/moon discs), stars, puffy clouds, hemisphere light, sun/moon directional
// light with a shadow box that follows the player, fog and the day/night palette.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, smooth, rng } from './util.js';

const HALF = 46, MAP = matchMedia('(pointer: coarse)').matches ? 1024 : 2048; // the shadow map is cached: redrawn only when the player has walked on or the sun has moved
const RISE = 6.6, SET = 18.6;   // period 12 h => continuous over midnight
const C = (h) => new THREE.Color(h);
const PAL = {
  day:   { top: C(0x2c8df0), hor: C(0xb8e8ff), fog: C(0xbfe6f5), hs: C(0xd8ebff), hg: C(0x9aa86e), hi: 2.35, sun: C(0xffedc8) },
  twi:   { top: C(0x4b5fb8), hor: C(0xffa56a), fog: C(0xf0b59c), hs: C(0xffe0cc), hg: C(0xb08a78), hi: 2.35, sun: C(0xffb070) },
  night: { top: C(0x0a1544), hor: C(0x2f4a8c), fog: C(0x1f2d5c), hs: C(0x90a6ee), hg: C(0x46527c), hi: 1.85, sun: C(0xaec4ff) },
};
const tmpA = C(0), tmpB = C(0);
const mix = (out, a, b, t) => out.copy(a).lerp(b, t);

export function createSky(scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6f9a55, 1.2); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
  sun.shadow.mapSize.set(MAP, MAP); sun.shadow.autoUpdate = false;
  const sc = sun.shadow.camera; sc.left = -HALF; sc.right = HALF; sc.top = HALF; sc.bottom = -HALF; sc.near = 1; sc.far = 240;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.radius = 2.2; sun.shadow.intensity = 0.82; // soft edges, never black
  const room = new THREE.DirectionalLight(0xfff0d6, 0); room.position.set(0.45, 0.8, 0.7); // shapes the walls indoors, off outside
  scene.add(sun, sun.target, room);
  scene.fog = new THREE.Fog(0xb9e0ee, 80, 330);

  // ---- dome
  const uni = {
    uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uBot: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
    uSunCol: { value: new THREE.Color() }, uSunA: { value: 1 }, uMoonA: { value: 0 },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), new THREE.ShaderMaterial({
    uniforms: uni, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 uTop,uHor,uBot,uSunDir,uMoonDir,uSunCol; uniform float uSunA,uMoonA; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD); float h = d.y;
        vec3 col = mix(uHor, uTop, pow(clamp(h,0.0,1.0), 0.5));
        col = mix(col, uBot, smoothstep(0.0,-0.35,h));
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunCol * (pow(sd,40.0)*0.55 + pow(sd,7.0)*0.2) * uSunA;
        col = mix(col, uSunCol*1.25, smoothstep(0.9972,0.9982,sd)*uSunA);
        float md = max(dot(d, normalize(uMoonDir)), 0.0);
        col += vec3(0.55,0.65,1.0) * pow(md,60.0) * 0.35 * uMoonA;
        col = mix(col, vec3(1.0,0.97,0.85), smoothstep(0.9988,0.9992,md)*uMoonA);
        gl_FragColor = vec4(col,1.0);
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);

  // ---- stars
  const R = rng(7), sp = [];
  for (let i = 0; i < 900; i++) { const u = R(), v = R() * Math.PI * 2, y = 0.05 + u * 0.95, r = Math.sqrt(1 - y * y); sp.push(Math.cos(v) * r * 440, y * 440, Math.sin(v) * r * 440); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  stars.frustumCulled = false; stars.renderOrder = -9; scene.add(stars);

  // ---- clouds (low-poly puffs)
  const cloudMat = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
  const all = [], puff = new THREE.IcosahedronGeometry(1, 2); puff.deleteAttribute('uv');
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * 6.283 + R() * 0.2, rad = 170 + R() * 230, cx = Math.cos(a) * rad, cy = 74 + R() * 50, cz = Math.sin(a) * rad, n = 4 + Math.floor(R() * 3), s = 9 + R() * 9;
    for (let k = 0; k < n; k++) {
      const g = puff.clone(); const r = s * (0.5 + R() * 0.5);
      g.scale(r * 1.2, r * 0.7, r); const o = (k - (n - 1) / 2) * s * 0.75; g.translate(o, r * 0.35 - Math.abs(o) * 0.12, (R() - 0.5) * s * 0.6);
      const py = g.attributes.position, c = new Float32Array(py.count * 3); for (let q = 0; q < py.count; q++) { if (py.getY(q) < -s * 0.18) py.setY(q, -s * 0.18); const v = 0.84 + 0.16 * smooth(-s * 0.2, s * 0.5, py.getY(q)); c.set([v, v, Math.min(1, v + 0.03)], q * 3); }
      g.rotateY(-a + Math.PI / 2); g.translate(cx, cy, cz); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); all.push(g);
    }
  }
  const clouds = new THREE.Mesh(mergeGeometries(all), cloudMat); clouds.frustumCulled = false; clouds.renderOrder = -8; // one draw; the whole ring drifts slowly round the map
  scene.add(clouds);

  const dir = new THREE.Vector3(), sd = new THREE.Vector3(), md = new THREE.Vector3(), f = new THREE.Vector3(), rt = new THREE.Vector3(), up2 = new THREE.Vector3(), tgt = new THREE.Vector3();
  const at = new THREE.Vector3(1e6, 0, 0), shadowDir = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const cur = { top: C(0), hor: C(0), fog: C(0), hs: C(0), hg: C(0), sun: C(0), hi: 1 };
  const ROOM = C(0xfff1d8), ROOMG = C(0xf2e2c8), sky = {
    shadowDirty: true, indoor: 0, cur, night: 0, dayF: 1, sunY: 1, dome, hemi, sun,
    update(dt, hour, camera, focus) {
      const ang = Math.PI * (hour - RISE) / (SET - RISE);
      const s = Math.sin(ang);
      sd.set(Math.cos(ang), s, 0.28).normalize(); md.set(-sd.x, -sd.y, 0.2).normalize();
      const dayF = smooth(-0.1, 0.3, s), tw = Math.exp(-(((s - 0.02) / 0.17) ** 2)) * 0.95;
      this.dayF = dayF; this.sunY = s; this.night = 1 - smooth(-0.08, 0.1, s);
      const P = PAL;
      for (const k of ['top', 'hor', 'fog', 'hs', 'hg', 'sun']) {
        mix(tmpA, P.night[k], P.day[k], dayF); mix(cur[k], tmpA, P.twi[k], tw * (k === 'top' ? 0.55 : 1));
      }
      cur.hi = lerp(lerp(P.night.hi, P.day.hi, dayF), P.twi.hi, tw);
      uni.uTop.value.copy(cur.top); uni.uHor.value.copy(cur.hor); uni.uBot.value.copy(cur.fog).multiplyScalar(0.8);
      uni.uSunDir.value.copy(sd); uni.uMoonDir.value.copy(md);
      uni.uSunCol.value.copy(P.twi.sun).lerp(P.day.sun, smooth(0.05, 0.45, s)); uni.uSunA.value = smooth(-0.12, 0.0, s); uni.uMoonA.value = smooth(0.05, -0.2, s);
      scene.fog.color.copy(cur.fog); scene.fog.far = lerp(250, 330, dayF); scene.fog.near = lerp(50, 80, dayF);
      hemi.color.copy(cur.hs); hemi.groundColor.copy(cur.hg); hemi.intensity = cur.hi;
      if (this.indoor > 0) { hemi.color.lerp(ROOM, this.indoor * 0.85); hemi.groundColor.lerp(ROOMG, this.indoor); hemi.intensity = lerp(cur.hi, 2.3 + 0.4 * dayF, this.indoor); }
      room.intensity = this.indoor * 1.1; // lamps and pale walls light a room, day or night
      stars.material.opacity = smooth(0.0, -0.25, s) * 0.95;
      // cloud tint
      mix(tmpB, C(0x6f7fb8), C(0xffffff), dayF); mix(tmpB, tmpB, C(0xffc2a0), tw * 0.7);
      cloudMat.color.copy(tmpB); cloudMat.emissive.copy(tmpB).multiplyScalar(0.42);
      clouds.rotation.y += dt * 0.0045;
      // directional light: sun by day, moon by night
      const day = s >= 0; dir.copy(day ? sd : md); dir.y = Math.max(dir.y, 0.46); dir.normalize();
      sun.intensity = day ? 3.1 * Math.pow(smooth(0, 0.3, s), 0.75) : 0.95 * smooth(0, -0.3, s);
      if (day) sun.color.copy(cur.sun); else sun.color.copy(P.night.sun);
      // shadow box: centred ahead of a coarse grid cell so walking about reuses the same map, texel-snapped so edges never crawl
      if (this.shadowDirty || Math.hypot(focus.x - at.x, focus.z - at.z) > 9 || dir.dot(shadowDir) < 0.99995) {
        this.shadowDirty = false; shadowDir.copy(dir); at.set(focus.x, 0, focus.z);
        f.copy(dir).negate(); rt.crossVectors(f, UP).normalize(); up2.crossVectors(rt, f).normalize();
        const texel = HALF * 2 / MAP, tx = Math.round(at.dot(rt) / texel) * texel, ty = Math.round(at.dot(up2) / texel) * texel;
        tgt.set(0, 0, 0).addScaledVector(rt, tx).addScaledVector(up2, ty).addScaledVector(f, at.dot(f));
        sun.target.position.copy(tgt); sun.position.copy(tgt).addScaledVector(dir, 110); sun.shadow.needsUpdate = true;
      }
      dome.position.copy(camera.position); stars.position.copy(camera.position);
    },
  };
  return sky;
}
