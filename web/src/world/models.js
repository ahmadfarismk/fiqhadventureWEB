// Models from the team's own Roblox place (see godot/roblox/README.md), loaded after the first frame so they never delay the start.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const LIST = [
  { url: 'models/fountain.glb', at: [-22, -32], solid: 0.8 },
  { url: 'models/torre_reloj.glb', at: [24, -18], solid: 1 },
];
export function placeModels(W, scene, onReady) {
  const loader = new GLTFLoader();
  for (const m of LIST) {
    W.reserve(m.at[0], m.at[1], 9, 9, 1);
    loader.load(m.url, ({ scene: o }) => {
      o.position.set(m.at[0], 0, m.at[1]);
      o.traverse((n) => { if (!n.isMesh) return; const s = n.material; n.material = new THREE.MeshLambertMaterial({ color: s.color, map: s.map, vertexColors: s.vertexColors, transparent: s.transparent, opacity: s.opacity, side: s.side }); s.dispose(); n.castShadow = n.receiveShadow = true; });
      scene.add(o); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), sx = (b.max.x - b.min.x) * m.solid, sz = (b.max.z - b.min.z) * m.solid;
      W.collide(m.at[0], 0, m.at[1], sx, b.max.y, sz); onReady();
    }, undefined, (e) => console.warn('[model]', m.url, e?.message));
  }
}
