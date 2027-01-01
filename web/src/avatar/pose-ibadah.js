// Ordinary actions around the library and before prayer (see pose.js for the conventions).
// None of these is a prayer pose (those are in pose-solat.js): only reaching for a book, looking at your clothes and turning on the spot. Hands reach forward to a thing or hang low, never folded or raised; nobody bows.
import { registerPose, set, ik, grab, palm, grip } from './pose.js';
const { sin, max } = Math;

const buku = (p, y) => { for (const [n, k] of [['r', -1], ['l', 1]]) { grab(p, n, k * 0.185, y, 0.4, k, -0.6, -0.2); palm(p, n, 0); grip(p, n, 10, 12, 10); } };   // the hands hold the book by its two sides, never open and raised (that would look like a doa)

registerPose('ambil_buku', (p, t) => { // both hands reach the book on the stand
  buku(p, 0.76); set(p.torso, 7, 0, 0); set(p.head, 12, 0, 0); p.leg_r[0] = -9; p.leg_l[0] = 5; p.br = sin(t * 2);
});
registerPose('letak_buku', (p, t) => { // the trolley top
  buku(p, 0.8); set(p.torso, 9, 0, 0); set(p.head, 14, 0, 0); p.leg_r[0] = 5; p.leg_l[0] = -9; p.br = sin(t * 2);
});
registerPose('semak_baju', (p, t) => { // one hand smooths the hem at the side, the eyes follow it
  ik(p, 'r', -0.23, 0.6 + sin(t * 5) * 0.05, 0.12, -1, -0.4, -0.4); grip(p, 'r', 34, 38, 24); p.arm_l[2] = 14; set(p.torso, 2, -7, 0); set(p.head, 17, -14, 0); p.br = sin(t * 2);
});
registerPose('semak_badan', (p, t) => { // looks at one forearm held out low, then the other side
  const k = sin(t * 2.4) > 0; ik(p, k ? 'r' : 'l', k ? -0.2 : 0.2, 0.74, 0.3, k ? -1 : 1, -0.6, -0.3); palm(p, k ? 'r' : 'l', sin(t * 1.2) * 60); set(p.head, 15, k ? -14 : 14, 0); p.br = sin(t * 2);
});
registerPose('semak_tempat', (p, t) => { // looks over the floor in front
  set(p.head, 20, sin(t * 2.6) * 24, 0); set(p.torso, 2, sin(t * 2.6) * 6, 0); p.arm_r[2] = -9; p.arm_l[2] = 9; p.br = sin(t * 2);
});
registerPose('pusing', (p, t) => { // small steps while turning on the spot
  const s = sin(t * 11); p.leg_r[0] = -14 * max(0, s); p.shin_r[0] = 26 * max(0, s); p.leg_l[0] = -14 * max(0, -s); p.shin_l[0] = 26 * max(0, -s); p.arm_r[2] = -9; p.arm_l[2] = 9; p.br = 0.3;
});
// standing still in the saf: arms at the sides, breathing only. The ordinary 'idle' now and then scratches the head, and a hand beside the ear must never be seen there (these are for before and after, not part of the solat).
registerPose('tenang', (p, t) => { p.br = sin(t * 1.6); p.head[0] = 3; p.head[1] = sin(t * 0.4) * 2; });
