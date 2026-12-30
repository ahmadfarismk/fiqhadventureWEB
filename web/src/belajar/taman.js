// The class garden: one pot for every lesson on a shelf in the classroom. The plant grows with what the child still remembers (belajar/ingatan.js).
import * as THREE from 'three';
import { lit } from '../world/mats.js';
import { Batch } from '../world/util.js';
import { LESSONS } from '../data/ibadah/kelas.js';
import { plan, points, calm } from './rancang.js';
import { grown } from './ingatan.js';
const ids = {}, idsOf = (l) => (ids[l.id] ??= [...new Set(plan(l).items.flatMap((i) => i.pool ?? []))].concat(points(l).filter((p) => !calm(p) && p.dalil).map((p) => p.id)).filter((v, i, a) => a.indexOf(v) === i));
export const tumbuh = (state, l) => grown(state, l.id, idsOf(l));
const POT = [0xc8744a, 0x2f8f8a, 0xe0a03c, 0x4a78c2, 0x9a5fa8], BUNGA = [0xf2c200, 0xe85d8a, 0xffffff, 0x8a6fd3, 0xf08a24];
const AT = [70.7, 1.98], W = 4.5; let mesh = null, key = '';
export function taman(ctx) {
  const lv = LESSONS.map((l) => tumbuh(ctx.state, l)), k = lv.join(); if (k === key) return; key = k; const b = new Batch({ chunk: false }), wood = 0xa87440, dark = 0x7a5232;
  for (const x of [-W / 2, 0, W / 2]) { b.box(dark, x, 0, -0.17, 0.07, 1.02, 0.07); b.box(dark, x, 0, 0.17, 0.07, 0.5, 0.07); }
  b.box(wood, 0, 0.44, 0.02, W + 0.14, 0.05, 0.46); b.box(wood, 0, 1.0, -0.1, W + 0.14, 0.05, 0.3); b.box(dark, 0, 0.12, -0.17, W, 0.05, 0.05);
  lv.forEach((g, i) => {
    const up = i > 8, x = up ? (i - 12.5) * 0.52 : (i - 4) * 0.5, y = up ? 1.05 : 0.49, z = up ? -0.1 : 0.08; b.cyl(POT[i % 5], x, y, z, 0.105, 0.075, 0.15, 10); b.cyl(POT[i % 5], x, y + 0.13, z, 0.12, 0.12, 0.03, 10); b.cyl(0x5a3d28, x, y + 0.135, z, 0.095, 0.095, 0.028, 10); const t = y + 0.16; if (g < 0) return;
    if (g === 0) return b.ball(0xd9b26a, x, t + 0.012, z, 0.04, 0.028, 0.032, 1); const h = [0, 0.12, 0.19, 0.22][g], leaf = 0x4f9a48; b.cyl(0x3f7f3a, x, t, z, 0.014, 0.018, h, 5);
    for (let j = 0; j < [0, 2, 5, 5][g]; j++) { const a = j * 2.4 + i, ly = t + h * (g === 1 ? 0.95 : 0.35 + j * 0.13); b.ball(leaf, x + Math.cos(a) * 0.075, ly, z + Math.sin(a) * 0.075, 0.078, 0.022, 0.045, 1); }
    if (g === 3) { const c = BUNGA[i % 5]; for (let j = 0; j < 5; j++) { const a = j * 1.257; b.ball(c, x + Math.cos(a) * 0.042, t + h + 0.03 + Math.sin(a) * 0.042, z + 0.02, 0.032, 0.032, 0.014, 1); } b.ball(c === 0xf2c200 ? 0x8a5a33 : 0xf2c200, x, t + h + 0.03, z + 0.034, 0.024, 0.024, 0.014, 1); }
  });
  const g = b.merged(); if (mesh) { mesh.geometry.dispose(); mesh.geometry = g; return; }
  mesh = new THREE.Mesh(g, lit()); mesh.castShadow = false; mesh.receiveShadow = true; mesh.position.set(AT[0], 0, AT[1]); ctx.scene.add(mesh); ctx.world.colliders.push(new THREE.Box3(new THREE.Vector3(AT[0] - W / 2 - 0.1, 0, AT[1] - 0.3), new THREE.Vector3(AT[0] + W / 2 + 0.1, 1.2, AT[1] + 0.27)));
}
/** only drawn while the child is at the school */
export const tamanNampak = (p) => { if (mesh) mesh.visible = Math.hypot(p.x - 64, p.z - 8) < 26; };
/** the same four stages as a small picture for the lesson cards */
export const ikon = (g) => `<svg class="bl-pokok" viewBox="0 0 24 28" aria-hidden="true"><path d="M6 19h12l-1.6 8H7.6z" fill="#c8744a"/><path d="M5 17h14v3H5z" fill="#a85c38"/>${g === 0 ? '<ellipse cx="12" cy="15.6" rx="2.4" ry="1.6" fill="#d9b26a"/>' : ''}${g > 0 ? `<path d="M12 17V${g > 1 ? 6 : 11}" stroke="#3f7f3a" stroke-width="1.8"/><ellipse cx="8.8" cy="12" rx="3.2" ry="1.7" fill="#4f9a48" transform="rotate(25 8.8 12)"/><ellipse cx="15.2" cy="12" rx="3.2" ry="1.7" fill="#4f9a48" transform="rotate(-25 15.2 12)"/>` : ''}${g > 1 ? '<ellipse cx="9" cy="8" rx="2.8" ry="1.5" fill="#5aab52" transform="rotate(30 9 8)"/><ellipse cx="15" cy="8" rx="2.8" ry="1.5" fill="#5aab52" transform="rotate(-30 15 8)"/>' : ''}${g > 2 ? '<g fill="#e85d8a"><circle cx="12" cy="2.6" r="2"/><circle cx="9.6" cy="4.6" r="2"/><circle cx="14.4" cy="4.6" r="2"/><circle cx="10.6" cy="7" r="2"/><circle cx="13.4" cy="7" r="2"/></g><circle cx="12" cy="5" r="1.7" fill="#f2c200"/>' : ''}</svg>`;
