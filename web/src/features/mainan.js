// Mini-games: where each one is played, its sign and the "Mainan" phone app with every star won so far. The games are in src/games/.
import { mainkan, tickGames, rekod, bintang, TAHAP } from '../games/kit.js';
import { penalti, jagagol, perlawanan } from '../games/padang.js';
import { congkak, memancing, lumba } from '../games/kampung.js';
import { CylinderGeometry, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, paint } from '../world/vehicles.js';
import { lit } from '../world/mats.js';
import { signPost } from '../data/roleplay/util.js';
const papanCongkak = () => { const g = [box(1.5, 0.12, 0.42, 0x8a4f28, 0, 0.06, 0)], hole = (r, x, z) => g.push(paint(new CylinderGeometry(r, r, 0.012, 12).translate(x, 0.122, z), 0x4d2b12)); for (let i = 0; i < 7; i++) for (const z of [-0.1, 0.1]) { hole(0.065, -0.48 + i * 0.16, z); g.push(paint(new SphereGeometry(0.024, 6, 4).translate(-0.48 + i * 0.16, 0.14, z), [0xffd25e, 0xff8fb8, 0x8fd6ff][i % 3])); } hole(0.09, -0.65, 0); hole(0.09, 0.65, 0); return mergeGeometries(g); };
const AT = { penalti: [29, 40.2], jagagol: [34, 40.2], perlawanan: [15, 40.2], congkak: [17, 10], memancing: [-105.6, 62], lumba: [11, 19] };
export const GAMES = [penalti, jagagol, perlawanan, congkak, memancing, lumba];

export default {
  id: 'mainan', order: 45,
  init(ctx) {
    const { interact, ui } = ctx; let active = null;
    const start = async (G) => { if (active) return; active = G.id; try { await mainkan(ctx, G); } finally { active = null; } };
    for (const G of GAMES) { const at = AT[G.id]; interact.add({ id: 'mainan_' + G.id, at, radius: 2.4, label: `Main ${G.nama}`, enabled: () => !ctx.kerja?.active, onUse: () => start(G) }); if (G.id !== 'congkak') signPost(ctx, { at: G.id === 'memancing' ? [-96.4, 60.2] : at, text: G.nama, colour: 0xE0A03C }); }
    const papan = new ctx.THREE.Mesh(papanCongkak(), lit()); papan.position.set(15.4, 0.7, 10); papan.rotation.y = Math.PI / 2; papan.castShadow = true; ctx.scene.add(papan); // on the table in the Balai Raya
    async function open() {
      const body = ui.el('div', 'rp-list'), all = GAMES.reduce((n, G) => n + TAHAP.reduce((m, _, i) => m + (rekod(ctx, G.id)[i]?.b ?? 0), 0), 0); body.appendChild(ui.el('p', 'lead', `Bintang dikumpul: ${all} / ${GAMES.length * 9}`));
      for (const G of GAMES) { const r = rekod(ctx, G.id), row = ui.el('div', 'rp-row', `<div class="rp-ico">${G.ikon}</div><div class="rp-grow"><div class="rp-name">${G.nama}</div><div class="rp-sub">${TAHAP.map((t, i) => `${t} <span class="mg-mini">${bintang(r[i]?.b ?? 0)}</span>`).join(' · ')}</div></div>`); row.appendChild(ui.button('Tunjuk', () => row.closest('.panel').close(G.id), { kind: 'ghost' })); body.appendChild(row); }
      const id = await ui.panel({ title: 'Mainan', body, wide: true, buttons: [{ label: 'Tutup', value: null, kind: 'ghost' }] }); if (id) { ctx.peta.pin = { at: AT[id], label: GAMES.find((G) => G.id === id).nama }; ui.toast('Ikut anak panah emas di jalan.', 'gold'); }
    }
    ctx.mainan = { open, start: (id) => interact.run(() => start(GAMES.find((G) => G.id === id))), get active() { return active; } }; ctx.telefon?.register({ id: 'mainan', label: 'Mainan', emoji: '🎮', warna: '#7b5bd6', open });
  },
  update(dt) { tickGames(dt); },
};
