// Shared cheap materials. Lambert instead of PBR: on integrated GPUs (school laptops, phones) it costs a fraction and suits the flat look.
import * as THREE from 'three';
export const time = { value: 0 }, walker = { value: new THREE.Vector3() };
export const lit = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...o });

// screen-door cut-out: v = 0 solid .. 1 gone (nothing to sort, no extra material)
const dither = (v) => `if (${v} > 0.01) { ivec2 q = ivec2(gl_FragCoord.xy) & 3; int k = q.x + q.y * 4; const int B[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); if (${v} > (float(B[k]) + 0.5) / 16.0) discard; }`;

/** sway in the wind, stronger with height; instanced plants also lean away from the player */
export function windify(mat, { start = 1.5, k = 0.06, pow = 1, push = 0 } = {}) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time; s.uniforms.uWalker = walker;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uWalker;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 wp = instanceMatrix[3].xz;
      #else
        vec2 wp = vec2(0.0);
      #endif
      float sw = pow(max(position.y - ${start.toFixed(2)}, 0.0), ${pow.toFixed(2)}) * ${k.toFixed(3)};
      float gust = 0.6 + 0.4 * sin(uTime * 0.5 + wp.x * 0.03 + wp.y * 0.02);
      transformed.x += sin(uTime * 1.4 + wp.x * 0.23 + wp.y * 0.19) * sw * gust; transformed.z += cos(uTime * 1.05 + wp.x * 0.3 + wp.y * 0.25) * sw * 0.7 * gust;
      ${push ? `vec2 aw = wp - uWalker.xz; float pd = length(aw); transformed.xz += aw / max(pd, 0.05) * smoothstep(1.1, 0.2, pd) * position.y * ${push.toFixed(2)};` : ''}`);
    // leaves right in front of the lens clear away, so a bush never hides the child
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      float lens = 1.02 * smoothstep(5.0, 3.0, length(vViewPosition)); ${dither('lens')}`);
  };
  mat.customProgramCacheKey = () => `wind${start}_${k}_${pow}_${push}`;
  return mat;
}

/** Open pavilions the player walks into turn see-through (closed rooms stay solid, the camera stays inside them). All of them share one mesh: attribute `sid` = shell index (+0.5 for roofs), fades[index]
 *  drives a dithered cut-out, so nothing needs sorting, extra materials or extra draw calls. */
export const fades = { value: new Float32Array(16) };
const GHOST_V = 'attribute float sid; uniform float uFade[16]; varying float vGhost;\n';
export function ghost(mat) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uFade = fades; s.vertexShader = GHOST_V + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGhost = uFade[int(sid)] * (fract(sid) > 0.25 ? 1.02 : 0.9);');
    s.fragmentShader = 'varying float vGhost;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      ${dither('vGhost')}`);
  };
  mat.customProgramCacheKey = () => 'ghost'; return mat;
}
/** shadow pass: a removed roof lets the daylight in */
export function ghostDepth() {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.uniforms.uFade = fades; s.vertexShader = GHOST_V.replace('varying float vGhost;', '') + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nif (fract(sid) > 0.25 && uFade[int(sid)] > 0.9) transformed *= 0.0;'); };
  return m;
}
