// The furniture for the child's house, one mesh per piece (origin on the floor, sizes as in data/roleplay/rumah.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lit } from './mats.js';
import { box, tube, paint } from './vehicles.js';
const WOOD = 0x8a6a43, DARK = 0x6e4f33, CREAM = 0xf2eee4, BOOKS = [0xb5523b, 0x2c8f5f, 0xe0a03c, 0x2f6fb5, 0x7a3f6e, 0x186a72], cyl = (r1, r2, h, c, x, y, z, n = 12) => paint(new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z), c);
const PARTS = {
  katil: () => [box(1.5, 0.22, 2.2, WOOD, 0, 0.24, 0), box(1.5, 0.95, 0.1, DARK, 0, 0.5, 1.06), box(1.5, 0.5, 0.08, DARK, 0, 0.3, -1.06), box(1.38, 0.2, 2.0, CREAM, 0, 0.43, 0), box(1.42, 0.1, 1.35, 0x186a72, 0, 0.52, -0.33), box(1.42, 0.11, 0.2, 0xe0a03c, 0, 0.525, 0.36), box(0.95, 0.15, 0.4, 0xffffff, 0, 0.58, 0.74)],
  sejadah: () => [box(0.9, 0.03, 1.4, 0x2e6b4f, 0, 0.015, 0), box(0.76, 0.034, 1.24, 0xe0c48a, 0, 0.017, 0), box(0.68, 0.038, 1.16, 0x3a7f60, 0, 0.019, 0), box(0.9, 0.02, 0.05, CREAM, 0, 0.012, 0.73), box(0.9, 0.02, 0.05, CREAM, 0, 0.012, -0.73)],
  meja: () => [box(1.5, 0.07, 0.8, 0xa07850, 0, 0.76, 0), ...[[-0.68, -0.33], [0.68, -0.33], [-0.68, 0.33], [0.68, 0.33]].map(([x, z]) => box(0.07, 0.74, 0.07, DARK, x, 0.37, z)), box(0.5, 0.22, 0.7, DARK, 0.42, 0.62, 0), box(0.42, 0.05, 0.3, CREAM, -0.15, 0.82, 0.02), box(0.2, 0.06, 0.28, 0x2f6fb5, -0.55, 0.825, 0), box(0.2, 0.05, 0.26, 0xb5523b, -0.54, 0.88, 0), tube([0.55, 0.8, 0.2], [0.5, 1.12, 0.1], 0.02, 0x222222), cyl(0.05, 0.13, 0.14, 0xe0a03c, 0.46, 1.13, 0.05)],
  rak_buku: () => { const p = [box(0.06, 1.9, 1.7, DARK, 0.22, 0.95, 0), box(0.5, 1.9, 0.06, DARK, 0, 0.95, 0.82), box(0.5, 1.9, 0.06, DARK, 0, 0.95, -0.82)]; for (let s = 0; s < 5; s++) p.push(box(0.5, 0.05, 1.7, WOOD, 0, 0.05 + s * 0.45, 0)); for (let s = 0; s < 4; s++) for (let i = 0, z = -0.74; z < 0.6 - (s % 2) * 0.3; i++) { const t = 0.07 + ((i * 7 + s * 3) % 4) * 0.02, h = 0.27 + ((i * 5 + s) % 4) * 0.03; p.push(box(0.3, h, t - 0.01, BOOKS[(i + s * 2) % 6], -0.02, 0.08 + s * 0.45 + h / 2, z + t / 2)); z += t; } return p; },
  almari: () => [box(0.66, 1.9, 1.5, 0x7a5a3c, 0, 1.02, 0), box(0.74, 0.08, 1.58, DARK, 0, 1.99, 0), box(0.7, 0.1, 1.54, DARK, 0, 0.05, 0), ...[-0.37, 0.37].flatMap((z) => [box(0.03, 1.7, 0.68, 0x94714c, 0.34, 1.04, z), box(0.02, 0.7, 0.5, 0xa98660, 0.36, 1.45, z), box(0.02, 0.62, 0.5, 0xa98660, 0.36, 0.62, z), box(0.05, 0.16, 0.04, 0xe0a03c, 0.38, 1.05, z * 0.2)])],
  lampu: () => [cyl(0.17, 0.2, 0.06, DARK, 0, 0.03, 0), cyl(0.03, 0.03, 0.8, 0xc9a15c, 0, 0.45, 0), cyl(0.13, 0.08, 0.14, 0xc9a15c, 0, 0.9, 0), cyl(0.05, 0.11, 0.1, 0xc9a15c, 0, 1.27, 0)],
  kusyen: () => [box(1.8, 0.03, 1.2, 0xd8bd84, 0, 0.015, 0), box(1.66, 0.034, 1.06, 0xb5523b, 0, 0.017, 0), box(1.5, 0.038, 0.9, 0xd8bd84, 0, 0.019, 0), box(0.5, 0.15, 0.5, 0x186a72, -0.45, 0.1, 0), box(0.5, 0.15, 0.5, 0xe0a03c, 0.42, 0.1, 0.05)],
};
let mat, glow;
export function buildFurniture(id) {
  mat ??= lit(); const g = new THREE.Group(), m = new THREE.Mesh(mergeGeometries(PARTS[id]()), mat); m.castShadow = m.receiveShadow = true; g.add(m);
  if (id === 'lampu') { glow ??= new THREE.MeshBasicMaterial({ color: 0xffd98a }); const s = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8).translate(0, 1.1, 0), glow); g.add(s); }
  return g;
}
