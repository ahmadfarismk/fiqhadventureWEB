// THE map layout. Single source of truth for where places are (metres; +x east, +z south, y up).
// World builders build AROUND these points; features use them for prompts, NPCs and the minimap.
// Child avatar is ~1.4 m tall (the Roblox 5.2-stud child). Size buildings to the child.
export const MAP = { size: 320, half: 160 }; // playable square: -160..160

export const PLACES = {
  //            centre [x, z]     footprint [w, d]   door [x, z] (outside the door, where the prompt sits)
  rumahSaya:   { c: [-38, 40],   size: [12, 10], door: [-38, 34], label: 'Rumah Saya' },
  masjid:      { c: [0, -78],    size: [36, 30], door: [0, -61],  label: 'Masjid Kampung Ilmu' },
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
  masjidSaf: [0, -76],            // where the player stands to start solat (inside)
  masjidMimbar: [0, -90],
  surauSaf: [-62, -26],
  kelasPapan: [64, 4],            // whiteboard inside sekolah
  pustakaKaunter: [64, -36],
  kedaiKaunter: [-84, 10],
  sapuStesen: [10, -40],          // broom station (masjid courtyard cleaning job)
  rumahKatil: [-41, 43],
  balaiPapan: [18, 10],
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
