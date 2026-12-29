// Stylised lake surface: depth colour, drifting light cells, foam at the shore. One draw call, all in the shader.
import * as THREE from 'three';
import { time } from './mats.js';

export function lakeSurface(a, b) {
  const g = new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    transparent: true, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: time, uSize: { value: new THREE.Vector2(a, b) }, uLight: { value: new THREE.Color(1, 1, 1) }, uSky: { value: new THREE.Color(0.7, 0.9, 1) } },
    vertexShader: `#include <fog_pars_vertex>
      varying vec2 vP; varying vec3 vV; void main(){ vP = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vV = cameraPosition - w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      varying vec2 vP; varying vec3 vV; uniform float uTime; uniform vec2 uSize; uniform vec3 uLight, uSky;
      vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
      float cells(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 1.0, b = 1.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); vec2 q = o + 0.5 + 0.42 * sin(uTime * 0.8 + 6.283 * h2(i + o)) - f; float d = dot(q, q); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
      void main(){
        vec2 p = vP * uSize; float r = length(vP), c = cells(p * 0.42 + vec2(uTime * 0.12, 0.0));
        vec3 col = mix(vec3(0.03, 0.34, 0.52), vec3(0.12, 0.66, 0.72), smoothstep(0.35, 1.0, r));
        col += smoothstep(0.1, 0.0, c) * vec3(0.08, 0.13, 0.12) * (0.6 + 0.4 * sin(uTime * 0.6 + p.x * 0.5 + p.y * 0.3)); float g1 = cells(p * vec2(1.5, 2.6) + vec2(uTime * 0.25, uTime * 0.1)); col += smoothstep(0.62, 0.8, g1) * vec3(0.16, 0.2, 0.18); // drifting net, small glints
        float fres = pow(1.0 - clamp(normalize(vV).y, 0.0, 1.0), 2.2); col = mix(col * uLight, uSky, fres * 0.55);
        float shore = (1.0 - r) * min(uSize.x, uSize.y), w = 0.42 + 0.16 * sin(uTime * 1.3 + atan(vP.y, vP.x) * 9.0) + 0.1 * sin(uTime * 0.7 + atan(vP.y, vP.x) * 23.0);
        float foam = smoothstep(w, w - 0.08, shore) + 0.6 * smoothstep(0.07, 0.02, abs(shore - w - 0.45)); col = mix(col, vec3(0.95, 1.0, 1.0) * uLight, clamp(foam, 0.0, 1.0) * 0.85);
        gl_FragColor = vec4(col, mix(0.94, 0.8, smoothstep(0.7, 1.0, r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.scale.set(a, 1, b); return mesh;
}
