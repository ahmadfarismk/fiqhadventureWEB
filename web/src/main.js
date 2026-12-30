// Boot: renderer, world, player, then every feature module in src/features/*.js.
// Feature contract: export default { id, order?, init(ctx), update?(dt, ctx) }
// ctx = { THREE, scene, camera, renderer, world, player, bus, state, clock, ui, interact, audio, input, anchors }
import * as THREE from 'three';
import { bus } from './core/bus.js';
import { state } from './core/state.js';
import { clock } from './core/clock.js';
import { input, updateInput, bindCanvas } from './core/input.js';
import { interact } from './core/interact.js';
import { audio } from './core/audio.js';
import { createPlayer } from './core/player.js';
import { ui } from './ui/kit.js';
import { spots } from './core/spots.js';
import * as anchors from './world/anchors.js';
import { createQuality } from './core/quality.js';
import { buildWorld } from './world/index.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.12, 620);
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); const quality = createQuality(renderer, resize);

const breathe = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r); }); }); // lets the loading bar move
fqLoad.set(0.25, 'Membina kampung...', 0.55, 6); await breathe();
ui.mount(document.getElementById('ui'));
interact.mount(document.getElementById('ui'));
bindCanvas(canvas);

const world = buildWorld({ THREE, scene, renderer, camera, anchors });
const player = createPlayer(scene, camera, world);
const [sx, sz] = anchors.POINTS.spawn; player.teleport(sx, sz, Math.PI / 2);

const ctx = { THREE, scene, camera, renderer, world, player, bus, state, clock, ui, interact, audio, input, anchors };
window.__ctx = ctx; ctx.quality = quality; spots.init(ctx);

fqLoad.set(0.6, 'Menjemput penduduk kampung...', 0.7); await breathe(); audio.setPlace(() => world.placeAt(player.position.x, player.position.z));
const mods = Object.values(import.meta.glob('./features/*.js', { eager: true }))
  .map((m) => m.default).filter(Boolean).sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
for (const [i, m] of mods.entries()) { try { m.init?.(ctx); } catch (e) { console.error('[feature init]', m.id, e); } if (i % 8 === 7) { const p = 0.6 + 0.2 * i / mods.length; fqLoad.set(p, '', p + 0.06, 2); await breathe(); } }

fqLoad.set(0.8, 'Menyediakan grafik...', 0.97); await breathe();
world.update(0, 11, ctx); ctx.peta?.lukis(); // the map's picture, in late-morning light
world.update(0, 17.4, ctx); renderer.compile(scene, camera); renderer.render(scene, camera); // build shaders behind the loading screen, not on the first step

let last = performance.now(), started = false, pace = 1 / 60;
bus.on('game:start', () => { started = ctx.started = true; });
function frame(now) {
  if (window.__hold) { last = now; requestAnimationFrame(frame); return; } // tools/shot.js holds a still view
  const raw = Math.max(0, (now - last) / 1000); last = now; quality.frame(raw);
  // browsers report frame times with a little jitter; while the pace is steady, move by the steady pace so motion is even
  pace += (Math.min(raw, 0.05) - pace) * 0.15; const dt = Math.abs(raw - pace) < 0.004 ? pace : Math.min(0.05, raw);
  updateInput();
  if (started) clock.update(dt);
  player.update(dt); ctx.shot?.(dt, camera);
  world.update?.(dt, ctx.titleHour ?? clock.hour, ctx);
  interact.update(player.position, ui.modalOpen || player.frozen || !started);
  for (const m of mods) if (m.update) { try { m.update(dt, ctx); } catch (e) { console.error('[feature update]', m.id, e); } }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
fqLoad.done(() => ctx.menuReady()); // the village is already moving behind the picture when it opens
