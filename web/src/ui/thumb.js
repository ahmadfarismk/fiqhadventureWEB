// Little 3D pictures of things (clothes on the child, vehicles, furniture) for the shop and house lists. Drawn once each, then remembered.
import * as THREE from 'three';
import { Avatar } from '../avatar/avatar.js';
const made = new Map(); let scene, cam;
/** build() returns an Object3D (disposed by the caller's done()); key names the picture */
export function thumb(renderer, key, build, { yaw = 0.6, pitch = 0.22, crop, w = 144, h = 144, zoom = 0.92, near = 0.8 } = {}) {
  if (made.has(key)) return made.get(key);
  if (!scene) { scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0xb9ad94, 2.4)); const d = new THREE.DirectionalLight(0xfff2dd, 2.2); d.position.set(2, 4, 3); scene.add(d); cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50); }
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, colorSpace: THREE.SRGBColorSpace }); cam.aspect = w / h; cam.updateProjectionMatrix();
  const { object, done } = build(); scene.add(object); object.updateMatrixWorld(true);
  const b = crop ? new THREE.Box3(new THREE.Vector3(-0.4, crop[0], -0.3), new THREE.Vector3(0.4, crop[1], 0.3)) : new THREE.Box3().setFromObject(object), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2, d = r / Math.sin(12 * Math.PI / 180) * (crop ? near : zoom);
  cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(c);
  const px = new Uint8Array(w * h * 4), a = renderer.getClearAlpha(), was = renderer.getClearColor(new THREE.Color()), auto = renderer.shadowMap.autoUpdate, tone = renderer.toneMapping; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0);
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); renderer.setRenderTarget(null); renderer.setClearColor(was, a); renderer.shadowMap.autoUpdate = auto; renderer.toneMapping = tone;
  rt.dispose(); scene.remove(object); done?.();
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); g.putImageData(im, 0, 0);
  const url = cv.toDataURL(); made.set(key, url); return url;
}
/** a speaker's face in three pictures: [resting, mouth open, eyes shut]. The dialogue box flips between them, so the portrait talks and blinks */
export function potret(renderer, key, look) {
  if (made.has('potret:' + key)) return made.get('potret:' + key);
  const a = new Avatar(look); a.setEmote('happy'); for (let i = 0; i < 12; i++) { a.blinkAt = a.glanceAt = 9; a.glance = [0, 0]; a.update(0.05); } a.root.updateMatrixWorld(true); const y = a.point('head').getWorldPosition(new THREE.Vector3()).y, s = a.scale;
  const set = [['a'], ['b', () => { a.talk = 0.75; }], ['c', () => { a.talk = 0; a.blink = 1; }]].map(([n, f]) => { f?.(); a.update(0); return thumb(renderer, key + n, () => ({ object: a.root }), { yaw: 0.32, pitch: 0.04, crop: [y - 0.36 * s, y + 0.27 * s], near: 0.56 * s, w: 192, h: 192 }); });
  a.dispose(); made.set('potret:' + key, set); return set;
}
/** the village from straight above, drawn once: the ground of the map (features/peta.js). half = metres from the middle to the edge */
export function dariAtas(renderer, scene, half, px) {
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 90), rt = new THREE.WebGLRenderTarget(px, px, { samples: 4, colorSpace: THREE.SRGBColorSpace }), hidden = [], F = scene.fog, was = [F.near, F.far], suns = [];
  cam.up.set(0, 0, -1); cam.position.set(0, 44, 0); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
  scene.traverseVisible((o) => { if (o.isSprite || o.isPoints || o.isSkinnedMesh) hidden.push(o); if (o.isDirectionalLight && o.castShadow) { suns.push([o.shadow, o.shadow.intensity]); o.shadow.intensity = 0; } }); for (const o of hidden) o.visible = false; F.near = 1e4; F.far = 2e4; // no name tags, people or haze on a map
  const buf = new Uint8Array(px * px * 4), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, px, px, buf); renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = auto; [F.near, F.far] = was; for (const o of hidden) o.visible = true; for (const [s, v] of suns) s.intensity = v; rt.dispose();
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d'), im = g.createImageData(px, px); for (let y = 0; y < px; y++) im.data.set(buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4); g.putImageData(im, 0, 0); return cv;
}
