// Everything the child can pick up, stand on or build in a lesson. One merged mesh per object, three shared materials, no textures except the big letters and numbers.
import * as THREE from 'three';
import { lit } from '../world/mats.js';
import { Batch } from '../world/util.js';
export const MAT = { biasa: lit(), terang: lit({ emissive: 0x8a5a10, emissiveIntensity: 0.55 }), pudar: lit({ color: 0x9aa6b8 }) };
const glass = new THREE.MeshLambertMaterial({ color: 0xcfeef2, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide });
export const WARNA = [0x2f8f8a, 0xe0a03c, 0x4a78c2, 0x9a5fa8, 0xd9774a, 0x5f9e4a, 0xc25f86];
const KAYU = 0xb98452, GELAP = 0x8a5f38, KRIM = 0xf8f0dc, NAVY = 0x22324f;
const mesh = (f, mat = MAT.biasa) => { const b = new Batch({ chunk: false }); f(b); const m = new THREE.Mesh(b.merged(), mat); m.castShadow = m.receiveShadow = true; return m; };
const torus = new Map(), ring = (r, t) => { const k = r + '_' + t; let g = torus.get(k); if (!g) { g = new THREE.TorusGeometry(r, t, 6, 18).rotateX(Math.PI / 2).toNonIndexed(); g.deleteAttribute('uv'); torus.set(k, g); } return g; };

/** the little stools the pieces wait on, all in one mesh; at = [[x, z], ...] */
export const bangku = (at) => mesh((b) => { for (const [x, z] of at) { b.cyl(0xd9a86c, x, 0.4, z, 0.27, 0.25, 0.07, 14); b.cyl(GELAP, x, 0.36, z, 0.2, 0.2, 0.04, 14); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; b.link(KAYU, [x + Math.cos(a) * 0.2, 0, z + Math.sin(a) * 0.2], [x + Math.cos(a) * 0.12, 0.38, z + Math.sin(a) * 0.12], 0.028, 0.032, 6); } } });
export const TINGGI = 0.47;
export const bata = (c) => mesh((b) => { b.box(c, 0, 0, 0, 0.46, 0.12, 0.28, 0, 0.03); b.box(KRIM, 0, 0.12, 0, 0.44, 0.015, 0.26); for (const x of [-0.115, 0.115]) b.box(c, x, 0.135, 0, 0.215, 0.12, 0.28, 0, 0.1); b.box(KRIM, 0, 0.255, 0, 0.44, 0.015, 0.26); b.box(c, 0, 0.27, 0, 0.3, 0.11, 0.26, 0, 0.06); });
export const blok = (c) => mesh((b) => { b.box(c, 0, 0, 0, 0.6, 0.3, 0.24, 0, 0.02); b.box(KRIM, 0, 0.04, 0.125, 0.52, 0.22, 0.012, 0, 0); b.box(KRIM, 0, 0.3, 0, 0.52, 0.012, 0.18, 0, 0); });
export const jalur = (c) => mesh((b) => { b.box(KRIM, 0, 0.03, 0, 0.56, 0.02, 0.26, 0, 0.02); for (const x of [-0.29, 0.29]) { b.box(c, x, 0, 0, 0.05, 0.075, 0.32, 0, 0.02); } for (let i = 0; i < 3; i++) b.box(0xc9b68c, 0, 0.0505, -0.07 + i * 0.07, 0.4, 0.003, 0.018, 0, 0); });
export const kad = (c) => mesh((b) => { b.box(KRIM, 0, 0.02, 0, 0.44, 0.34, 0.03, 0, 0.01); b.box(c, 0, 0.27, 0.017, 0.44, 0.09, 0.012, 0, 0); for (let i = 0; i < 3; i++) b.box(0xc9b68c, i === 2 ? -0.06 : 0, 0.2 - i * 0.055, 0.017, i === 2 ? 0.22 : 0.34, 0.016, 0.008, 0, 0); b.box(c, 0, 0, 0, 0.3, 0.03, 0.12, 0, 0); });
export const bola = (c) => mesh((b) => { b.ball(c, 0, 0.17, 0, 0.17, 0.17, 0.17, 2, 0.03); b.geo(ring(0.168, 0.016), KRIM, 0, 0.17, 0, 1, 1, 1, 0.4, 0.5); });
export const cop = (c) => mesh((b) => { b.cyl(c, 0, 0, 0, 0.15, 0.17, 0.07, 16); b.cyl(KAYU, 0, 0.07, 0, 0.05, 0.08, 0.12, 10); b.ball(GELAP, 0, 0.24, 0, 0.075, 0.075, 0.075, 1); });

/** the round building table with a blueprint on it */
export const meja = () => mesh((b) => { b.cyl(KAYU, 0, 0.42, 0, 0.86, 0.82, 0.07, 26); b.cyl(GELAP, 0, 0.36, 0, 0.7, 0.7, 0.06, 26); b.cyl(GELAP, 0, 0, 0, 0.12, 0.34, 0.36, 12); b.cyl(0x3f6fa8, 0, 0.49, 0, 0.72, 0.72, 0.008, 26, 0, 0); for (let i = -2; i <= 2; i++) { b.box(0x7fa6d4, i * 0.22, 0.4985, 0, 0.012, 0.003, 1.1, 0, 0); b.box(0x7fa6d4, 0, 0.4985, i * 0.22, 1.1, 0.003, 0.012, 0, 0); } });
/** a small house in k pieces, bottom to top; c = its colour */
export function rumah(k, c) {
  const roof = 0xb85a3e, W = 1.0, D = 0.72, y = 0.5;
  const base = (b) => { b.box(0xb9b2a4, 0, y, 0, W + 0.2, 0.08, D + 0.2); b.box(0xd8d0be, 0, y + 0.08, 0, W + 0.08, 0.04, D + 0.08); b.box(0xb9b2a4, 0, y, D / 2 + 0.17, 0.36, 0.05, 0.14); };
  const wall = (b, s) => { b.box(c, s * W / 4, y + 0.12, 0, W / 2, 0.42, D, 0, 0.03); b.box(KRIM, s * W / 4, y + 0.5, 0, W / 2 + 0.03, 0.05, D + 0.04); b.box(KRIM, s * 0.32, y + 0.26, D / 2 + 0.012, 0.2, 0.2, 0.02); b.box(0x9ed3e6, s * 0.32, y + 0.28, D / 2 + 0.024, 0.15, 0.16, 0.012, 0, 0); b.box(KRIM, s * 0.32, y + 0.28, D / 2 + 0.032, 0.02, 0.16, 0.008, 0, 0); };
  const door = (b) => { b.box(KRIM, 0, y + 0.12, D / 2 + 0.014, 0.26, 0.34, 0.024); b.box(GELAP, 0, y + 0.12, D / 2 + 0.03, 0.2, 0.3, 0.016); b.ball(0xe0a03c, 0.06, y + 0.26, D / 2 + 0.045, 0.014, 0.014, 0.014, 0); };
  const top = (b) => { b.prism(roof, 0, y + 0.55, 0, W + 0.26, 0.34, D + 0.3); b.box(0x8a3f2e, 0, y + 0.875, 0, W + 0.3, 0.035, 0.08); };
  const flag = (b) => { b.cyl(KRIM, 0.38, y + 0.7, 0.05, 0.016, 0.02, 0.62, 8); b.ball(0xe0a03c, 0.38, y + 1.34, 0.05, 0.03, 0.03, 0.03, 1); b.box(0xe0a03c, 0.51, y + 1.1, 0.05, 0.24, 0.17, 0.014); b.box(KRIM, 0.51, y + 1.16, 0.05, 0.24, 0.045, 0.02); };
  const all = { 1: [[base, (b) => wall(b, -1), (b) => wall(b, 1), door, top]], 2: [[base, (b) => wall(b, -1), (b) => wall(b, 1), door], [top, flag]], 3: [[base], [(b) => wall(b, -1), (b) => wall(b, 1), door], [top, flag]], 4: [[base], [(b) => wall(b, -1)], [(b) => wall(b, 1), door], [top, flag]], 5: [[base], [(b) => wall(b, -1)], [(b) => wall(b, 1), door], [top], [flag]] }[k];
  return all.map((fs) => mesh((b) => fs.forEach((f) => f(b))));
}
/** a bench with n numbered places; place i sits at relX(i, n) */
export const GAP = 0.86, relX = (i, n) => (i - (n - 1) / 2) * GAP;
export const rel = (n) => mesh((b) => { const w = n * GAP + 0.16; b.box(KAYU, 0, 0.5, 0, w, 0.07, 0.42); b.box(GELAP, 0, 0.44, 0, w - 0.1, 0.06, 0.34); for (const s of [-1, 1]) { b.box(GELAP, s * (w / 2 - 0.14), 0, 0, 0.1, 0.44, 0.34); } for (let i = 0; i < n; i++) { b.box(0x5d4a34, relX(i, n), 0.57, 0, 0.68, 0.006, 0.3, 0, 0); } });
export const batu = (i) => mesh((b) => { b.cyl([0xa9b0b4, 0xb8b2a2, 0xa2adb8][i % 3], 0, 0, 0, 0.47, 0.54, 0.075, 9, i * 0.7); b.cyl([0xc9cfd2, 0xd6d0bf, 0xc4cdd6][i % 3], 0, 0.075, 0, 0.42, 0.46, 0.02, 9, i * 0.7, 0.02); });
export const pad = (c, w = 1.5, d = 1.15) => mesh((b) => { b.box(NAVY, 0, 0.005, 0, w + 0.12, 0.05, d + 0.12, 0, 0); b.box(c, 0, 0.055, 0, w, 0.03, d, 0, 0.02); b.box(KRIM, 0, 0.085, -d / 2 + 0.05, w - 0.1, 0.004, 0.03, 0, 0); b.box(KRIM, 0, 0.085, d / 2 - 0.05, w - 0.1, 0.004, 0.03, 0, 0); });
export const bakul = (c) => mesh((b) => { b.cyl(0x9a6b3c, 0, 0, 0, 0.36, 0.3, 0.05, 16); for (let i = 0; i < 6; i++) b.geo(ring(0.3 + i * 0.021, 0.033), i === 4 ? c : [0xc9975a, 0xb98448][i % 2], 0, 0.06 + i * 0.062, 0); b.geo(ring(0.43, 0.04), 0x9a6b3c, 0, 0.43, 0); for (let i = 0; i < 10; i++) { const a = i * 0.628; b.link(0xa87440, [Math.cos(a) * 0.32, 0.03, Math.sin(a) * 0.32], [Math.cos(a) * 0.43, 0.42, Math.sin(a) * 0.43], 0.018, 0.018, 5); } });
/** the class jar the balls go into */
export function balang() {
  const g = new THREE.Group(), solid = mesh((b) => { b.cyl(KAYU, 0, 0, 0, 0.62, 0.68, 0.16, 24); b.cyl(0xe0a03c, 0, 0.16, 0, 0.6, 0.6, 0.04, 24); b.geo(ring(0.56, 0.035), 0xe0a03c, 0, 1.46, 0); }), wall = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.26, 24, 1, true), glass); wall.position.y = 0.83; wall.renderOrder = 3; g.add(solid, wall); return g;
}
/** where the n-th ball rests in the jar */
export const isi = (n) => { const lap = Math.floor(n / 6), a = n * 1.047 + lap * 0.5; return n % 7 === 6 ? [0, 0.38 + lap * 0.27, 0] : [Math.cos(a) * 0.34, 0.37 + lap * 0.27, Math.sin(a) * 0.34]; };
/** the big scroll: { group, open(k) } with k 0 rolled up .. 1 open */
export function gulungan() {
  const g = new THREE.Group(), post = mesh((b) => { for (const s of [-1, 1]) { b.cyl(GELAP, s * 0.92, 0, 0, 0.045, 0.06, 1.72, 10); b.cyl(GELAP, s * 0.92, 0, 0, 0.2, 0.24, 0.07, 12); b.ball(0xe0a03c, s * 0.92, 1.77, 0, 0.07, 0.07, 0.07, 1); } b.link(KAYU, [-0.98, 1.6, 0], [0.98, 1.6, 0], 0.055, 0.055, 10); });
  const paper = mesh((b) => { b.box(KRIM, 0, -1, 0, 1.56, 1, 0.02, 0, 0); for (const s of [-1, 1]) b.box(0xe0a03c, s * 0.72, -1, 0.012, 0.035, 1, 0.008, 0, 0); for (let i = 0; i < 4; i++) b.box(0xc9b68c, 0, -0.3 - i * 0.16, 0.012, i === 3 ? 0.6 : 1.1, 0.03, 0.006, 0, 0); }), roll = mesh((b) => { b.link(KRIM, [-0.78, 0, 0], [0.78, 0, 0], 0.075, 0.075, 14); for (const s of [-1, 1]) { b.link(0x8a5f38, [s * 0.78, 0, 0], [s * 0.92, 0, 0], 0.045, 0.045, 10); b.ball(0xe0a03c, s * 0.94, 0, 0, 0.06, 0.06, 0.06, 1); } });
  paper.position.set(0, 1.56, 0.075); g.add(post, paper, roll); const open = (k) => { const h = 0.12 + k * 0.98; paper.scale.y = h; roll.position.set(0, 1.56 - h, 0.09); roll.rotation.x = k * 9; }; open(0); return { group: g, open, paper };
}
/** cloth that hides the finished building */
export const kain = () => mesh((b) => { b.cyl(0x186a72, 0, 0.5, 0, 0.5, 0.8, 0.9, 12, 0, 0.12); b.cyl(0xe0a03c, 0, 0.5, 0, 0.81, 0.83, 0.05, 12); b.ball(0x186a72, 0, 1.4, 0, 0.5, 0.12, 0.5, 1, 0.06); });
export const titian = (len) => mesh((b) => { b.box(0xffd98a, 0, 0, 0, 0.16, 0.012, len, 0, 0); }, MAT.terang);

// big letters and numbers: one small canvas each, made once and kept
const glyphs = new Map(), plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export function huruf(t, size = 0.7, col = '#fff8e6') {
  const k = t + col; let m = glyphs.get(k); if (!m) { const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.font = `700 ${String(t).length > 1 ? 62 : 80}px Fredoka, Nunito, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(t, 48, 54); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; m = new THREE.MeshBasicMaterial({ map: x, transparent: true, depthWrite: false }); glyphs.set(k, m); }
  const o = new THREE.Mesh(plane, m); o.scale.setScalar(size); return o;
}
/** the same letter badge as on the answer chip, floating over a piece */
export function tanda(t, col) {
  const k = 'x' + t + col; let m = glyphs.get(k); if (!m) { const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(2, 2, 92, 92, 26); g.fill(); g.fillStyle = '#' + col.toString(16).padStart(6, '0'); g.beginPath(); g.roundRect(9, 9, 78, 78, 20); g.fill(); g.font = '700 58px Fredoka, Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(t, 48, 52); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; m = new THREE.SpriteMaterial({ map: x, depthWrite: false }); glyphs.set(k, m); }
  const s = new THREE.Sprite(m); s.scale.setScalar(0.34); s.renderOrder = 4; return s;
}
const shared = new Set([plane]); export const buang = (o) => { o.removeFromParent(); o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && !shared.has(m.geometry)) m.geometry.dispose(); }); };
