// THE map layout. Single source of truth for where places are (metres; +x east, +z south, y up).
// World builders build AROUND these points; features use them for prompts, NPCs and the minimap.
// Child avatar is ~1.4 m tall (the Roblox 5.2-stud child). Size buildings to the child.
export const MAP = { size: 320, half: 160 }; // playable square: -160..160

export const PLACES = {
  //            centre [x, z]     footprint [w, d]   door [x, z] (outside the door, where the prompt sits)
  rumahSaya:   { c: [-38, 40],   size: [12, 10], door: [-38, 34], label: 'Rumah Saya' },
  masjid:      { c: [0, -80.5],  size: [44, 52], door: [0, -58.5], label: 'Masjid Kampung Ilmu' },
  wuduk:       { c: [26, -54],   size: [12, 8],  door: [26, -49], label: 'Tempat Wuduk' },
  surau:       { c: [-62, -24],  size: [14, 12], door: [-62, -17], label: 'Surau' },
  sekolah:     { c: [64, 8],     size: [22, 14], door: [64, 16],  label: 'Sekolah KAFA' },
  perpustakaan:{ c: [64, -38],   size: [18, 14], door: [64, -30], label: 'Perpustakaan' },
  kedai:       { c: [-84, 12],   size: [14, 10], door: [-84, 18], label: 'Kedai Baju' },
  kedaiRuncit: { c: [-24, 4],    size: [10, 8],  door: [-24, 9],  label: 'Kedai Runcit' },
  padang:      { c: [22, 52],    size: [36, 26], door: [22, 38],  label: 'Padang Riadah' },
  tasik:       { c: [-112, 62],  size: [40, 30], door: [-88, 62], label: 'Tasik' },
  balai:       { c: [18, 8],     size: [10, 10], door: [18, 14],   label: 'Balai Raya' },
};

// The kampung row of houses players can claim (RumahService: 9 per server).
export const RUMAH = Array.from({ length: 9 }, (_, i) => ({
  id: 'rumah_' + (i + 1),
  c: [-100 + i * 24, 112],
  door: [-100 + i * 24, 106],
}));

// Fine-grained points features need.
export const POINTS = {
  spawn: [-38, 30],
  wudukPaip: [[20, -52], [23, -52], [26, -52], [29, -52], [32, -52]], // taps (stand here, face -z)
  masjidSaf: [0, -91.4],           // where the player stands to start solat (inside)
  masjidSafWanita: [15, -91.4],   // the same, in the women's prayer room
  masjidMimbar: [5.4, -99.6],
  surauSaf: [-62, -26],
  kelasPapan: [64, 4],            // whiteboard inside sekolah
  pustakaKaunter: [64, -36],
  kedaiKaunter: [-84, 10],
  sapuStesen: [10, -40],          // broom station (masjid courtyard cleaning job)
  rumahKatil: [-41, 43],
  balaiPapan: [18, 10],
};

// Places in the saf: every z in rows with every x in xs, front row first, all facing -z. y = carpet height. imam = where the imam stands (null: the women follow the same imam).
export const SAF = {
  masjid: {
    lelaki: { imam: [0, -99.4], rows: [-96.6, -94, -91.4, -88.8], xs: [-5.5, -4.4, -3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3, 4.4, 5.5], y: 0.985 }, // the masjid floor is 0.9 m up
    wanita: { imam: null, rows: [-94, -91.4, -88.8, -86.2], xs: [12.6, 13.8, 15, 16.2, 17.4], y: 0.985 },   // behind the imam and the men's first row
  },
  surau: {
    lelaki: { imam: null, rows: [-27, -25, -23, -21], xs: [-67.4, -66.35, -65.3, -64.25, -63.2, -62.15, -61.1], y: 0.085 },
    wanita: { imam: null, rows: [-27, -25, -23, -21], xs: [-58.4, -57.35, -56.3], y: 0.085 },
  },
};

export const ROADS = [
  // [x1, z1, x2, z2, width]
  [-150, 24, 150, 24, 7],     // main east-west road
  [0, 24, 0, -58, 6],         // to masjid
  [-150, 100, 150, 100, 6],   // housing row road
  [-52, 24, -52, 100, 5],     // to rumah row
  [50, 24, 50, -38, 5],       // to school / library
  [-62, 24, -62, -16, 5],     // to surau (kedai sits west of it)
  [46, 24, 46, 100, 5],
];

export const xz = (p, y = 0) => ({ x: p[0], y, z: p[1] });
