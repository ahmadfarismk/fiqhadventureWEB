// Congkak rules, no DOM. State: h[0..6] = my houses, h[7] = my store, h[8..14] = the other side's, h[15] = theirs. side 0 | 1.
// Sowing goes round and skips the other store. Last seed: in your store -> another turn; in a house with seeds -> pick up and go on;
// in an empty house of yours -> take it and the seeds opposite; in an empty house of theirs -> the turn ends.
export const baru = (n) => Array.from({ length: 16 }, (_, i) => (i % 8 === 7 ? 0 : n));
const RUMAH = [7, 15], punya = (i) => (i < 8 ? 0 : 1);
export const boleh = (h, s) => [0, 1, 2, 3, 4, 5, 6].map((i) => i + s * 8).filter((i) => h[i] > 0);
/** play house i for side s on a copy; step(h, at, hand) is called after every seed. -> { h, lagi } */
export function main(h0, i, s, step) {
  const h = h0.slice(); let hand = h[i], at = i; h[i] = 0; step?.(h, at, hand);
  for (let guard = 0; guard < 2000; guard++) {
    while (hand) { at = (at + 1) % 16; if (at === RUMAH[1 - s]) continue; h[at]++; hand--; step?.(h, at, hand); }
    if (at === RUMAH[s]) return { h, lagi: true };
    if (h[at] > 1) { hand = h[at]; h[at] = 0; step?.(h, at, hand); continue; }
    if (punya(at) === s) { const op = 14 - at; if (h[op]) { h[RUMAH[s]] += h[op] + h[at]; h[op] = h[at] = 0; step?.(h, RUMAH[s], 0); } }
    return { h, lagi: false };
  }
  return { h, lagi: false };
}
export const tamat = (h) => !boleh(h, 0).length && !boleh(h, 1).length;
/** the computer: level 0 takes any house, 1 the best one now, 2 also looks at the answer */
export function pilih(h, s, lv, acak = Math.random) {
  const m = boleh(h, s); if (!m.length) return null; if (lv === 0) return m[Math.floor(acak() * m.length)];
  const nilai = (g, d, turn) => { const v = boleh(g, turn); if (!d || !v.length) return g[RUMAH[s]] - g[RUMAH[1 - s]]; const r = v.map((i) => { const q = main(g, i, turn); return nilai(q.h, d - 1, q.lagi ? turn : 1 - turn); }); return turn === s ? Math.max(...r) : Math.min(...r); };
  let best = m[0], bv = -Infinity; for (const i of m) { const q = main(h, i, s), v = nilai(q.h, lv === 1 ? 0 : 3, q.lagi ? s : 1 - s); if (v > bv) { bv = v; best = i; } } return best;
}
