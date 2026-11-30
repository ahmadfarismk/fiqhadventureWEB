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
import * as anchors from './world/anchors.js';
import { buildWorld } from './world/index.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 800);
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

ui.mount(document.getElementById('ui'));
interact.mount(document.getElementById('ui'));
bindCanvas(canvas);

const world = buildWorld({ THREE, scene, renderer, camera, anchors });
const player = createPlayer(scene, camera, world);
const [sx, sz] = anchors.POINTS.spawn; player.teleport(sx, sz, 0);

const ctx = { THREE, scene, camera, renderer, world, player, bus, state, clock, ui, interact, audio, input, anchors };
window.__ctx = ctx;

const mods = Object.values(import.meta.glob('./features/*.js', { eager: true }))
  .map((m) => m.default).filter(Boolean).sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
for (const m of mods) { try { m.init?.(ctx); } catch (e) { console.error('[feature init]', m.id, e); } }

let last = performance.now(), started = false;
bus.on('game:start', () => { started = true; });
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  updateInput();
  if (started) clock.update(dt);
  player.update(dt);
  world.update?.(dt, clock.hour, ctx);
  interact.update(player.position, ui.modalOpen || player.frozen || !started);
  for (const m of mods) if (m.update) { try { m.update(dt, ctx); } catch (e) { console.error('[feature update]', m.id, e); } }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
