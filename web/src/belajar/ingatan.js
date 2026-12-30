// Memory of every point: state.ingat[lessonId][pointId] = [level 0..3, day it is due again]. Remembering on the first try raises the level
// and sends the point 1, 3 or 7 game days ahead; a miss keeps the level and brings it back tomorrow. Nothing is ever taken away.
const GAP = [1, 1, 3, 7];
export const TUMBUH = ['Benih', 'Tunas', 'Pokok', 'Bunga'];
export function record(state, day, lesson, id, ok) {
  const all = state.get('ingat') ?? {}, l = (all[lesson] ??= {}), was = l[id], lv = was?.[0] ?? 0;
  if (!was) l[id] = [ok ? 1 : 0, day + 1]; else if (!ok) l[id] = [lv, day + 1]; else if (was[1] <= day) { const up = Math.min(3, lv + 1); l[id] = [up, day + GAP[up]]; } else if (!lv) l[id] = [1, day + 1]; else return; // remembered again before it was due: too soon to count
  state.set('ingat', all);
}
/** points due today, the weakest first: [{ lesson, id, lv }] (the game day may restart in a shared room: a due day far ahead counts as due) */
export function due(state, day) { const out = []; for (const [lesson, l] of Object.entries(state.get('ingat') ?? {})) if (state.get('kelas')?.[lesson]?.done) for (const [id, [lv, d]] of Object.entries(l)) if (d <= day || d > day + 8) out.push({ lesson, id, lv, d }); return out.sort((a, b) => a.lv - b.lv || a.d - b.d); }
/** how far a group of points has grown: -1 nothing met yet, else 0 seed .. 3 flower */
export function grown(state, lesson, ids) { const l = state.get('ingat')?.[lesson]; if (!l) return -1; const v = ids.map((i) => l[i]?.[0]).filter((x) => x != null); return v.length ? Math.min(3, Math.round(v.reduce((a, b) => a + b, 0) / ids.length)) : -1; }
