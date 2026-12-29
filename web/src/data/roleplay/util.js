// Small shared helpers for the roleplay features (kept here: each feature file is standalone).
import { line } from './lines.js';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const rnd = (a, b) => a + Math.random() * (b - a);
export const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const hex = (n) => '#' + n.toString(16).padStart(6, '0');
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** ui.panel that also pauses the game clock while open (lessons/panels paused it in Roblox). */
export async function modal(ctx, opts) {
  const key = 'rp:' + Math.random(); ctx.clock.pause(key);
  try { return await ctx.ui.panel(opts); } finally { ctx.clock.resume(key); }
}
/** close the panel that contains `node` with a value */
export const closeOf = (node, v) => node.closest('.panel')?.close(v);

/** dialogue by line ids (see lines.js) */
export async function say(ctx, ids) {
  const key = 'rp:say'; ctx.clock.pause(key);
  try { await ctx.ui.dialog(ids.map(line)); } finally { ctx.clock.resume(key); }
}

/** world.npc if the world agent built it, else a small stand-in figure with a name tag. */
export function makeNpc(ctx, o) {
  const real = ctx.world.npc?.(o);
  if (real) return real;
  const { THREE, scene } = ctx, g = new THREE.Group();
  const m = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  const part = (geo, c, x, y, z) => { const o2 = new THREE.Mesh(geo, m(c)); o2.position.set(x, y, z); o2.castShadow = true; g.add(o2); };
  const look = o.look || {};
  part(new THREE.BoxGeometry(0.5, 0.55, 0.28), look.baju ?? 0x2c8f5f, 0, 0.95, 0);
  part(new THREE.BoxGeometry(0.38, 0.38, 0.36), 0xd9a07a, 0, 1.42, 0);
  part(new THREE.BoxGeometry(0.18, 0.68, 0.18), look.seluar ?? 0x24324a, -0.12, 0.34, 0);
  part(new THREE.BoxGeometry(0.18, 0.68, 0.18), look.seluar ?? 0x24324a, 0.12, 0.34, 0);
  part(new THREE.BoxGeometry(0.15, 0.5, 0.15), look.baju ?? 0x2c8f5f, -0.33, 0.95, 0);
  part(new THREE.BoxGeometry(0.15, 0.5, 0.15), look.baju ?? 0x2c8f5f, 0.33, 0.95, 0);
  if (look.kopiah || look.tudung != null) part(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12), look.kopiahCol ?? look.tudung ?? 0x16202f, 0, 1.66, 0);
  g.add(tag(THREE, o.name));
  g.position.set(o.at[0], 0, o.at[1]); g.rotation.y = o.face ?? 0; scene.add(g);
  const gy = (x, z) => (ctx.world.groundAt ? ctx.world.groundAt(x, z) : 0);
  g.position.y = gy(o.at[0], o.at[1]);
  return { root: g, setFace(y) { g.rotation.y = y; }, lookAt(x, z) { g.rotation.y = Math.atan2(x - g.position.x, z - g.position.z); }, walkTo: async () => {} };
}
function tag(THREE, text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = 'rgba(14,26,51,.85)'; x.beginPath(); x.roundRect(4, 8, 248, 48, 24); x.fill();
  x.fillStyle = '#fff'; let f = 26; do x.font = `800 ${f--}px sans-serif`; while (f > 13 && x.measureText(text).width > 228); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 33);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false, transparent: true }));
  s.scale.set(1.6, 0.4, 1); s.position.y = 2.1; s.renderOrder = 10; return s;
}

/** a coloured disc + floating label, for work stations / signs */
export function signPost(ctx, { at, text, colour = 0x186A72, h = 1.6 }) {
  const { THREE, scene } = ctx, g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h, 6), new THREE.MeshLambertMaterial({ color: 0x8A6A43 }));
  pole.position.y = h / 2; g.add(pole);
  const s = tag(THREE, text); s.position.y = h + 0.35; s.scale.set(1.7, 0.42, 1); g.add(s);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 20), new THREE.MeshLambertMaterial({ color: colour }));
  disc.position.y = 0.03; g.add(disc);
  g.position.set(at[0], ctx.world.groundAt ? ctx.world.groundAt(at[0], at[1]) : 0, at[1]); scene.add(g); return g;
}
