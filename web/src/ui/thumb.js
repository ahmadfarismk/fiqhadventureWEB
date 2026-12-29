// Little 3D pictures of things (clothes on the child, vehicles, furniture) for the shop and house lists. Drawn once each, then remembered.
import * as THREE from 'three';
const made = new Map(); let scene, cam;
/** build() returns an Object3D (disposed by the caller's done()); key names the picture */
export function thumb(renderer, key, build, { yaw = 0.6, pitch = 0.22, crop, w = 144, h = 144, zoom = 0.92 } = {}) {
  if (made.has(key)) return made.get(key);
  if (!scene) { scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0xb9ad94, 2.4)); const d = new THREE.DirectionalLight(0xfff2dd, 2.2); d.position.set(2, 4, 3); scene.add(d); cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50); }
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, colorSpace: THREE.SRGBColorSpace }); cam.aspect = w / h; cam.updateProjectionMatrix();
  const { object, done } = build(); scene.add(object); object.updateMatrixWorld(true);
  const b = crop ? new THREE.Box3(new THREE.Vector3(-0.4, crop[0], -0.3), new THREE.Vector3(0.4, crop[1], 0.3)) : new THREE.Box3().setFromObject(object), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2, d = r / Math.sin(12 * Math.PI / 180) * (crop ? 0.8 : zoom);
  cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(c);
  const px = new Uint8Array(w * h * 4), a = renderer.getClearAlpha(), was = renderer.getClearColor(new THREE.Color()), auto = renderer.shadowMap.autoUpdate, tone = renderer.toneMapping; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0);
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); renderer.setRenderTarget(null); renderer.setClearColor(was, a); renderer.shadowMap.autoUpdate = auto; renderer.toneMapping = tone;
  rt.dispose(); scene.remove(object); done?.();
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); g.putImageData(im, 0, 0);
  const url = cv.toDataURL(); made.set(key, url); return url;
}
