// Dev-only pose sheet for the solat movements: await (await import('/tools/solat.js')).lembar('girl', 'sisi')
import * as THREE from 'three';
import { Avatar } from '../src/avatar/avatar.js';
import '../src/avatar/pose-solat.js';
export const POSES = ['takbir', 'qiyam', 'rukuk', 'iktidal', 'lutut', 'tangan', 'sujud', 'duduk', 'akhir_t', 'tunjuk_t', 'salam_kanan_t', 'salam_kiri_i'];
export const LOOKS = { boy: { gender: 'L', age: 'kanak', solat: true, headwear: 'songkok', baju: '#2C6BD6', seluar: '#24324A' }, girl: { gender: 'P', age: 'kanak', solat: true }, imam: { gender: 'L', age: 'dewasa', solat: true, headwear: 'kopiah', baju: '#F2ECE0', seluar: '#F2ECE0' } };
let r, canvas;
/** arah: 'sisi' (from the worshipper's right), 'kiri', 'punggung' (straight behind), 'depan', 'belakang' (three-quarter from behind); satu: one pose, large */
export function lembar(who, arah = 'sisi', satu = null) {
  if (!canvas) { canvas = document.createElement('canvas'); canvas.style.cssText = 'position:fixed;inset:0;z-index:9999'; document.body.appendChild(canvas); r = new THREE.WebGLRenderer({ canvas, antialias: true }); }
  const W = innerWidth, H = innerHeight, list = satu ? [satu].flat() : POSES, cols = Math.min(4, list.length), rows = Math.ceil(list.length / cols); r.setSize(W, H); r.setScissorTest(true);
  list.forEach((n, i) => {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x9fc4b8); s.add(new THREE.HemisphereLight(0xffffff, 0x556655, 2.2)); const d = new THREE.DirectionalLight(0xffffff, 1.2); d.position.set(-2, 4, 2); s.add(d);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(4, 0.04, 4), new THREE.MeshLambertMaterial({ color: 0x8a3b3b })); floor.position.y = -0.021; s.add(floor);
    const a = new Avatar(LOOKS[who]); a.snap = true; a.play('solat_' + n); for (let k = 0; k < 30; k++) a.update(0.05); s.add(a.root);
    const w = W / cols, h = H / rows, cam = new THREE.PerspectiveCamera(28, w / h, 0.1, 30), c = new THREE.Vector3(0, 0.66, arah === 'depan' ? 0 : 0.22), dist = 3.6 * Math.max(1, 1.1 * h / w);
    const yaw = { sisi: -Math.PI / 2, kiri: Math.PI / 2, depan: 0, belakang: -2.45, punggung: Math.PI }[arah]; cam.position.set(c.x + Math.sin(yaw) * dist, c.y + (arah === 'belakang' || arah === 'punggung' ? 1.6 : 0.35), c.z + Math.cos(yaw) * dist); cam.lookAt(c);
    const x = (i % cols) * w, y = H - (Math.floor(i / cols) + 1) * h; r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.render(s, cam);
  });
  return list.join(' ');
}
