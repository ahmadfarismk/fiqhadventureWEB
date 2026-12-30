// Pictures of the job's garments (inline SVG, 100 x 100) and how a customer looks wearing them. Data: WARDROBE in data/roleplay/jobs.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, tube } from '../world/vehicles.js';
const SKIN = '#D9A07A';
const shade = (hex, k) => '#' + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k).toString(16).padStart(2, '0'); }).join('');

export function garmentIcon(id, col) {
  const line = shade(col, -0.45), P = (pts, fill = col, edge = line, o = 1) => `<polygon points="${pts}" fill="${fill}" fill-opacity="${o}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>`;
  const L = (x1, y1, x2, y2, c = line, w = 2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`, face = `<circle cx="50" cy="34" r="12" fill="${SKIN}"/>`;
  const kurung = (o) => P('36,10 24,14 8,64 19,68 33,34', col, line, o) + P('64,10 76,14 92,64 81,68 67,34', col, line, o) + P('36,8 64,8 73,94 27,94', col, line, o);
  const art = {
    songkok: () => P('28,70 72,70 69,36 31,36') + L(31, 46, 69, 46, shade(col, 0.25)),
    tudung_labuh: () => P('50,6 70,12 79,30 94,94 6,94 21,30 30,12') + face,
    tudung_pendek: () => P('26,64 74,64 90,94 10,94', '#D5D7DB', '#A8ACB3') + P('50,6 70,12 77,32 73,60 27,60 23,32 30,12') + face,
    baju_kurung: () => kurung(1) + L(44, 8, 50, 18) + L(56, 8, 50, 18),
    baju_ketat: () => P('41,10 34,13 22,62 29,64 41,28') + P('59,10 66,13 78,62 71,64 59,28') + P('41,8 59,8 58,30 61,50 60,82 40,82 39,50 42,30') + [36, 46, 56].map((y) => L(43, y, 57, y - 4, line, 1.5)).join(''),
    baju_nipis: () => P('40,8 60,8 62,88 38,88', SKIN, shade(SKIN, -0.2)) + kurung(0.45),
    baju_pendek: () => L(22, 40, 15, 74, SKIN, 9) + L(78, 40, 85, 74, SKIN, 9) + P('36,12 20,20 14,40 30,44 36,32') + P('64,12 80,20 86,40 70,44 64,32') + P('36,10 64,10 67,84 33,84'),
    kemeja_longgar: () => P('33,12 21,16 8,66 20,70 32,36') + P('67,12 79,16 92,66 80,70 68,36') + P('32,10 68,10 73,90 27,90') + P('40,8 50,20 44,26', '#fff') + P('60,8 50,20 56,26', '#fff') + [34, 50, 66, 80].map((y) => `<circle cx="50" cy="${y}" r="2.2" fill="${line}"/>`).join(''),
    kain_labuh: () => P('34,6 66,6 82,94 18,94') + L(42, 12, 35.6, 90, line, 1.5) + L(58, 12, 64.4, 90, line, 1.5),
    seluar_panjang: () => P('29,6 71,6 74,94 55,94 50,32 45,94 26,94'),
    seluar_ketat: () => P('38,6 62,6 60,94 52,94 50,32 48,94 40,94'),
    seluar_pendek: () => L(37, 52, 37, 92, SKIN, 11) + L(63, 52, 63, 92, SKIN, 11) + P('29,6 71,6 74,54 54,54 50,30 46,54 26,54'),
  }[id];
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${art ? art() : P('25,25 75,25 75,75 25,75')}</svg>`;
}

/** the same garment as a real thing on a hanger, about 0.5 m wide, hung at the origin: the picture's shapes cut out of thick cloth */
export function garmentMesh(id, col) {
  const parts = [], K = 0.0062, re = /<polygon points="([^"]+)" fill="([^"]+)"/g; let m, n = 0;
  for (const svg = garmentIcon(id, col); (m = re.exec(svg));) {
    if (m[2] === SKIN) continue; const s = new THREE.Shape(m[1].split(' ').map((q) => { const [x, y] = q.split(',').map(Number); return new THREE.Vector2((x - 50) * K, -y * K); })), d = 0.05 + n * 0.012;
    parts.push(paint(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 1 }).translate(0, -0.03, -d / 2), m[2])); n++;
  }
  parts.push(tube([0, -0.05, 0], [0, 0.05, 0], 0.007, 0xd3dae2, 6), tube([-0.13, -0.075, 0], [0, -0.04, 0], 0.011, 0x8a6a43, 6), tube([0.13, -0.075, 0], [0, -0.04, 0], 0.011, 0x8a6a43, 6)); return mergeGeometries(parts);
}

const css = (n) => (typeof n === 'number' ? '#' + n.toString(16).padStart(6, '0') : n);
const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

/** the customer's own look with the picked garments on: length, fit and colour, so the choice shows on the character */
export function customerLook(base, eq, frame) {
  const L = { ...base }, fem = frame === 'perempuan', { kepala, atas, bawah } = eq;
  for (const k of ['sleeve', 'pants', 'fit_atas', 'fit_bawah', 'tudung_len', 'skirt']) delete L[k];
  if (!fem) L.headwear = 'none';
  if (kepala) { L.headwear = fem ? 'tudung' : 'songkok'; L.headwear_color = css(kepala.warna); if (fem) L.tudung_len = kepala.id === 'tudung_labuh' ? 'labuh' : 'pendek'; }
  if (atas) {
    let c = css(atas.warna); const id = atas.id;
    L.style = id === 'baju_kurung' || id === 'baju_nipis' ? 'kurung' : id === 'baju_pendek' ? 'tshirt' : 'kemeja';
    if (id === 'baju_ketat') L.fit_atas = 'ketat'; if (id === 'baju_nipis') c = mix(c, css(L.skin ?? SKIN), 0.45); if (id === 'baju_pendek') L.sleeve = 'pendek'; L.baju = c;
  }
  if (bawah) { L.seluar = L.kain = css(bawah.warna); L.skirt = bawah.id === 'kain_labuh'; if (bawah.id === 'seluar_pendek') L.pants = 'pendek'; if (bawah.id === 'seluar_ketat') L.fit_bawah = 'ketat'; } else if (fem) L.skirt = true;
  return L;
}
