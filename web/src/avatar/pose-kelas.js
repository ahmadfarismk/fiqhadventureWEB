// Classroom gestures. Red line 1: objects lie on stools so nobody bows or kneels to reach them; throws are underhand, hands stay below the shoulders.
import { registerPose, set, grab, palm, grip } from './pose.js';
const both = (p, x, y, z, buka = 6) => { for (const [n, k] of [['r', -1], ['l', 1]]) { grab(p, n, k * x, y, z, k, -0.6, -0.2); palm(p, n, -78); grip(p, n, buka, buka + 2, -20); } }; // palms towards each other, on the sides of the piece
export const pegang = { w: 0.135 }; // half the width of the piece in the player's hands: the palms lie on its two sides
export function ready() {
  registerPose('kelas_bawa', (p, t) => { both(p, pegang.w, 0.8, 0.36); set(p.torso, -3, 0, 0); p.br = Math.sin(t * 2); });
  registerPose('kelas_ambil', (p) => { p.y = -0.05; for (const n of ['r', 'l']) { p['leg_' + n][0] = -16; p['shin_' + n][0] = 30; p['foot_' + n][0] = -14; } both(p, pegang.w, 0.6, 0.5); set(p.torso, 15, 0, 0); set(p.head, 12, 0, 0); });
  registerPose('kelas_letak', (p) => { both(p, pegang.w, 0.74, 0.52); set(p.torso, 14, 0, 0); set(p.head, 8, 0, 0); });
  registerPose('kelas_ayun', (p) => { p.y = -0.05; p.leg_r[0] = 14; p.shin_r[0] = 26; p.leg_l[0] = -20; p.shin_l[0] = 24; both(p, pegang.w, 0.6, 0.26); set(p.torso, 8, 10, 0); set(p.head, -4, -6, 0); });
  registerPose('kelas_lempar', (p) => { p.leg_r[0] = 18; p.shin_r[0] = 8; p.foot_r[0] = 14; p.leg_l[0] = -10; both(p, pegang.w + 0.04, 0.9, 0.4, -8); set(p.torso, -5, -4, 0); set(p.head, -10, 0, 0); p.mouth = 0.3; });
}
