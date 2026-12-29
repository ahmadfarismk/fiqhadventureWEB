// RumahConfig ported: furniture pieces, free bed, sleep window (GameContract.OPEN_CLOCK night).
// `off`: where a piece stands in the picture of the room. `di`: x, z, turn inside Rumah Saya (the family home already has a bed).
export const PERABOT = {
  katil:    { nama: 'Katil', off: [-3.0, 2.4], size: [1.5, 0.55, 2.2], colour: 0x8A6A43, top: 0xF2EEE4, percuma: true },
  sejadah:  { nama: 'Sejadah', di: [-40.4, 38.2, 0], off: [2.6, 0.2], size: [0.9, 0.04, 1.4], colour: 0x2E6B4F },
  meja:     { nama: 'Meja Belajar', di: [-39.3, 44.1, Math.PI], off: [3.6, 3.4], size: [1.5, 0.8, 0.8], colour: 0xA07850 },
  rak_buku: { nama: 'Rak Buku', di: [-43.35, 39.2, Math.PI], off: [5.3, -0.8], size: [0.5, 1.9, 1.7], colour: 0x6E4F33 },
  almari:   { nama: 'Almari Baju', di: [-33, 40.85, Math.PI], off: [-5.3, -1.2], size: [0.7, 2.0, 1.5], colour: 0x7A5A3C },
  lampu:    { nama: 'Lampu Pelita', di: [-40.75, 44.2, 0], off: [4.4, -3.2], size: [0.3, 1.3, 0.3], colour: 0xC9A15C, neon: true },
  kusyen:   { nama: 'Kusyen & Tikar', di: [-39.9, 40.8, 0], off: [0, 0.8], size: [1.8, 0.14, 1.2], colour: 0xB5523B },
};
export const TIDUR_FROM = 21.5;   // OPEN_CLOCK.nightFrom
export const BANGUN_AT = 5.5;     // OPEN_CLOCK.nightTo (before Subuh at 6.0)
export const isNight = (h) => h >= TIDUR_FROM || h < BANGUN_AT;
