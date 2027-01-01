// Kompas: gold arrows on the ground that show the way along the roads and through doors, plus one small marker on screen with the distance.
// Follows ctx.peta.objective, or the place the child tapped on the big map.
import * as THREE from 'three';
const HALF = 156, N = HALF * 2 + 1, GOAL = 1.8, HIDE = 4, COUNT = 6, GAP = 1.9, FROM = 1.7;
const DIR = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

/** A* on a 1 m grid over the collision world; free(i) is remembered per cell. Returns [[x, z]...] or null. */
export function createPather(grid, roads = []) {
  const cost = new Float32Array(N * N).fill(roads.length ? 1.7 : 1); for (const r of roads) for (let z = Math.ceil(r.z0); z <= r.z1; z++) for (let x = Math.ceil(r.x0); x <= r.x1; x++) if (Math.abs(x) <= HALF && Math.abs(z) <= HALF) cost[(z + HALF) * N + x + HALF] = 1;   // roads are preferred to grass
  const solid = new Uint8Array(N * N), g = new Float32Array(N * N), from = new Int32Array(N * N), stamp = new Uint32Array(N * N); let run = 0; const q = { x: 0, z: 0 };
  const free = (i) => { if (!solid[i]) { const x = q.x = i % N - HALF, z = q.z = Math.floor(i / N) - HALF; grid.push(q, 0.42); solid[i] = Math.hypot(q.x - x, q.z - z) < 0.05 ? 1 : 2; } return solid[i] === 1; };
  const cell = (x, z) => Math.max(0, Math.min(N - 1, Math.round(z) + HALF)) * N + Math.max(0, Math.min(N - 1, Math.round(x) + HALF));
  /** the cost of walking straight from a to b, Infinity when something is in the way */
  function line(a, b) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l * 2); let c = 0; for (let i = 0; i <= n; i++) { const j = cell(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); if (!free(j)) return Infinity; c += cost[j]; } return c * l / (n + 1); }
  return function path(ax, az, bx, bz) {
    run++; const heap = [], push = (i, f) => { let k = heap.push([f, i]) - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const r = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } } return r[1]; };
    const h = (i) => Math.hypot(i % N - HALF - bx, Math.floor(i / N) - HALF - bz), s = cell(ax, az); g[s] = 0; from[s] = -1; stamp[s] = run; push(s, 0); const done = new Set(); let end = -1;
    for (let k = 0; heap.length && k < 60000; k++) {
      const i = pop(); if (done.has(i)) continue; done.add(i); if (h(i) < GOAL) { end = i; break; } const x = i % N, z = Math.floor(i / N);
      for (const [dx, dz, w] of DIR) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue; const j = nz * N + nx; if (done.has(j) || !free(j) || (dx && dz && !(free(z * N + nx) && free(nz * N + x)))) continue; const c = g[i] + w * cost[j]; if (stamp[j] === run && c >= g[j]) continue; stamp[j] = run; g[j] = c; from[j] = i; push(j, c + h(j)); }
    }
    if (end < 0) return null; const p = []; for (let i = end; i >= 0; i = from[i]) p.push([i % N - HALF, Math.floor(i / N) - HALF]); p.reverse(); p[0] = [ax, az];
    const out = [p[0]]; for (let i = 0; i < p.length - 1;) { let j = Math.min(p.length - 1, i + 24); while (j > i + 1 && line(p[i], p[j]) > g[cell(...p[j])] - g[cell(...p[i])] + 0.4) j--; out.push(p[j]); i = j; } out.push([bx, bz]); return out;   // pull the string tight
  };
}
/** the point and heading `d` metres along a polyline */
export function along(p, d) { for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (d <= l && l > 0) { const k = d / l; return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k, Math.atan2(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])]; } d -= l; } return null; }
/** where (x, z) is on a polyline: [metres along it, metres away from it] */
export function near(p, x, z) { let best = [0, Infinity], sum = 0; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], dx = p[i][0] - ax, dz = p[i][1] - az, l = Math.hypot(dx, dz) || 1e-6, t = Math.max(0, Math.min(l, ((x - ax) * dx + (z - az) * dz) / l)), d = Math.hypot(ax + dx / l * t - x, az + dz / l * t - z); if (d < best[1]) best = [sum + t, d]; sum += l; } return best; }

export default {
  id: 'kompas', order: 95,
  init(ctx) {
    const { scene, player, world, ui, camera } = ctx, find = createPather(world.grid, world.roadRects), s = new THREE.Shape([[0, 0.5], [0.5, -0.1], [0.5, -0.42], [0, 0.14], [-0.5, -0.42], [-0.5, -0.1]].map((p) => new THREE.Vector2(...p)));
    const mesh = new THREE.InstancedMesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2).scale(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, fog: false }), COUNT); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.count = 0; scene.add(mesh);
    const m = new THREE.Matrix4(), v = new THREE.Vector3(), tip = ui.el('div', 'kp', '<i></i><b></b>'), arrow = tip.firstChild, dist = tip.lastChild; document.getElementById('ui').prepend(tip);
    let path = null, key = '', next = 0, slide = 0, was = '';
    const hide = () => { if (mesh.count) mesh.count = 0; if (was !== 'off') { was = 'off'; tip.style.display = 'none'; } };
    ctx.kompas = {
      get path() { return path; },
      update(dt) {
        const o = ctx.peta?.pin ?? ctx.peta?.objective, p = player.position; if (!ctx.started || !o || ctx.kerja?.active || ctx.mainan?.active || ctx.kamera?.active || ui.modalOpen || player.shot || !ui.hudShown) return hide(); const [x, z] = o.at, d = Math.hypot(x - p.x, z - p.z); if (d < HIDE) { if (ctx.peta.pin === o) ctx.peta.pin = null; return hide(); }
        const k = x + ',' + z; next -= dt; let on = path && near(path, p.x, p.z);
        if (k !== key || (next < 0 && on[1] > 1.6)) { key = k; path = find(p.x, p.z, x, z); next = path ? 0.4 : 3; path ??= [[p.x, p.z], [x, z]]; on = [0, 0]; }   // a new route only when the child leaves this one
        slide = (slide + dt * 1.6) % GAP; let n = 0; const off = on[0];
        for (let i = 0; i < COUNT; i++) { const q = along(path, off + FROM + i * GAP + slide); if (!q) break; const e = Math.min(1, (i * GAP + slide) / 1.2, (COUNT * GAP - i * GAP - slide) / 2.5) * 0.95; mesh.setMatrixAt(n++, m.makeRotationY(q[2]).scale(v.set(e, 1, e)).setPosition(q[0], world.groundAt(q[0], q[1]) + 0.24, q[1])); }
        mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
        // on screen: above the place when it is in view, else on the edge, pointing to it
        v.set(x, 3.2, z).project(camera); const behind = v.z > 1, W = innerWidth / 2, H = innerHeight / 2; let sx = v.x * W, sy = -v.y * H; if (behind) { sx = -sx; sy = Math.abs(sy) + H; } const R = [W - 70, H - (H < 260 ? 118 : 150)], out = Math.max(Math.abs(sx) / R[0], Math.abs(sy) / R[1]); if (out > 1) { sx /= out; sy /= out; }
        if (was !== 'on') { was = 'on'; tip.style.display = ''; } tip.style.transform = `translate(${(W + sx).toFixed(1)}px,${(H + sy).toFixed(1)}px)`; tip.classList.toggle('atas', !(out > 1 || behind)); arrow.style.transform = `rotate(${out > 1 || behind ? Math.atan2(sy, sx) + Math.PI / 2 : Math.PI}rad)`; const t = `${Math.round(d)} m`; if (dist.textContent !== t) dist.textContent = t;
      },
    };
  },
  update(dt, ctx) { ctx.kompas?.update(dt); },
};
