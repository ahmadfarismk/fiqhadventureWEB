// Standing places shared with friends in a room: nobody ends up inside somebody else. Playing alone, every place is free.
// Places are [x, z]. ctx.net.standing(x, z, r) -> ids of friends standing there; ctx.net.older(a, b) -> a joined before b.
let C; const R = 0.7, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
const at = (p) => (C.net?.room ? C.net.standing(p[0], p[1], R) : []);
export const spots = {
  init(ctx) { C = ctx; },
  taken: (p) => at(p).length > 0,
  /** nearest free place to list[want]; the first `main` places are preferred; `skip` leaves that many free ones to others */
  free(list, want, skip = 0, main = 0) {
    const order = list.map((_, i) => i).sort((a, b) => (main && (a < main) !== (b < main) ? (a < main ? -1 : 1) : d2(list[want], list[a]) - d2(list[want], list[b])));
    for (const i of order) if (!at(list[i]).length && skip-- === 0) return i;
    return want;
  },
  /** two children may take one place in the same moment: for 4 s whoever joined later moves on */
  async hold(list, i, still, move, main = 0) {
    for (let t = 0; C.net?.room && t < 14; t++) {
      await sleep(300); if (!C.net?.room || !still()) return;
      const before = at(list[i]).filter((id) => C.net.older(id, C.net.id)); if (!before.length) continue;
      const j = spots.free(list, i, before.length - 1, main); if (j === i) return; i = j; move(i);
    }
  },
  /** stand on the first free place and keep it */
  settle(list, yaw) {
    let k = spots.free(list, 0); const p = C.player, go = (i) => { k = i; p.teleport(list[i][0], list[i][1], yaw); };
    go(k); spots.hold(list, k, () => d2([p.position.x, p.position.z], list[k]) < 0.36, go);
  },
  /** the place itself, then open ground around it */
  around([x, z]) {
    const out = [[x, z]];
    for (const r of [1.2, 2.4]) for (let k = 0; k < 8; k++) { const q = { x: x + Math.cos(k * Math.PI / 4) * r, z: z + Math.sin(k * Math.PI / 4) * r }, a = { ...q }; C.world.grid.push(a, 0.35); if (Math.hypot(a.x - q.x, a.z - q.z) < 0.01) out.push([q.x, q.z]); }
    return out;
  },
};
