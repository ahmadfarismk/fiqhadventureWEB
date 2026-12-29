// Collision against the world's AABBs through a uniform grid, so a query looks at a handful of boxes instead of all ~600.
const CELL = 6;
export const STEP = 0.3, CLIMB = 0.75; // step up without jumping / highest top a jump may land on (never fences or the lake edge)

export function createGrid(boxes) {
  const cells = new Map(); let count = 0, stamp = 0; const seen = new WeakMap(), out = [];
  const key = (x, z) => (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;
  const sync = () => { // boxes only ever get appended
    for (; count < boxes.length; count++) { const b = boxes[count];
      for (let x = Math.floor(b.min.x / CELL); x <= Math.floor(b.max.x / CELL); x++) for (let z = Math.floor(b.min.z / CELL); z <= Math.floor(b.max.z / CELL); z++) { const k = key(x * CELL, z * CELL); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(b); } }
  };
  /** boxes near (x, z); the returned array is reused */
  const near = (x, z, r) => {
    sync(); stamp++; out.length = 0;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const b of cells.get(key(i * CELL, j * CELL)) ?? []) if (seen.get(b) !== stamp) { seen.set(b, stamp); out.push(b); }
    return out;
  };
  return {
    near,
    /** push a circle at p out of every box that blocks at foot height y */
    push(p, R = 0.3, y = 0) {
      for (const b of near(p.x, p.z, R + 0.5)) {
        if ((b.max.y <= CLIMB ? b.max.y <= y + STEP : b.max.y < 0.3) || b.min.y > y + 1.6) continue;
        const cx = Math.max(b.min.x, Math.min(p.x, b.max.x)), cz = Math.max(b.min.z, Math.min(p.z, b.max.z)), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= R * R) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (R - d) / d; p.x += dx * k; p.z += dz * k; continue; }
        const l = p.x - b.min.x, r = b.max.x - p.x, n = p.z - b.min.z, s = b.max.z - p.z, m = Math.min(l, r, n, s); // centre inside: shortest way out
        if (m === l) p.x = b.min.x - R; else if (m === r) p.x = b.max.x + R; else if (m === n) p.z = b.min.z - R; else p.z = b.max.z + R;
      }
    },
    /** highest thing to stand on under foot height y */
    floor(x, z, y, R = 0.18) {
      let f = 0; for (const b of near(x, z, R)) if (b.max.y <= CLIMB && b.max.y <= y + STEP && b.max.y > f && x > b.min.x - R && x < b.max.x + R && z > b.min.z - R && z < b.max.z + R) f = b.max.y;
      return f;
    },
    /** distance along a unit ray to the first box taller than minTop (slab test), or max; boxes narrower than `thin` (posts, pillars) are ignored */
    ray(o, d, maxD, pad = 0.15, minTop = 2, thin = 0) {
      let best = maxD; const ex = o.x + d.x * maxD, ez = o.z + d.z * maxD;
      for (const b of near((o.x + ex) / 2, (o.z + ez) / 2, Math.max(Math.abs(ex - o.x), Math.abs(ez - o.z)) / 2 + pad)) {
        if (b.max.y <= minTop || (thin && b.max.x - b.min.x < thin && b.max.z - b.min.z < thin)) continue; let t0 = 0, t1 = best, ok = true;
        for (const a of ['x', 'y', 'z']) { const lo = b.min[a] - pad - o[a], hi = b.max[a] + pad - o[a], v = d[a]; if (Math.abs(v) < 1e-6) { if (lo > 0 || hi < 0) { ok = false; break; } continue; } const p = lo / v, q = hi / v; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 > t1) { ok = false; break; } }
        if (ok && t0 > 0) best = t0;
      }
      return best;
    },
  };
}
