// Jobs: ported from GameContract.JOBS, SapuConfig, KerjaConfig, DuniaConfig.WARDROBE (+ judge).
// Pay is ONLY a fixed formula: pay x fraction done x level multiplier (red line 2 - no chance).
// 1 Roblox stud ~= 0.27 m here (child 5.2 studs = 1.4 m).

export const JOBS = {
  sapu: {
    id: 'sapu', label: 'Tukang Sapu', icon: '🧹', pay: 25, minSeconds: 12,
    levels: [
      { shifts: 0, mult: 1.0, title: 'Pelatih' }, { shifts: 5, mult: 1.1, title: 'Tukang Sapu' },
      { shifts: 12, mult: 1.2, title: 'Tukang Sapu Mahir' }, { shifts: 22, mult: 1.35, title: 'Penyelia Kebersihan' },
      { shifts: 35, mult: 1.5, title: 'Ketua Kebersihan Kampung' },
    ],
  },
  pustaka: {
    id: 'pustaka', label: 'Pustakawan', icon: '📚', pay: 30, minSeconds: 20, units: 8,
    levels: [
      { shifts: 0, mult: 1.0, title: 'Pembantu Perpustakaan' }, { shifts: 5, mult: 1.1, title: 'Pustakawan' },
      { shifts: 12, mult: 1.2, title: 'Pustakawan Kanan' }, { shifts: 22, mult: 1.35, title: 'Penjaga Koleksi' },
      { shifts: 35, mult: 1.5, title: 'Ketua Pustakawan' },
    ],
  },
  baju: {
    id: 'baju', label: 'Pembantu Kedai Baju', icon: '👕', pay: 35, minSeconds: 15, units: 3,
    levels: [
      { shifts: 0, mult: 1.0, title: 'Pelatih Kedai' }, { shifts: 5, mult: 1.1, title: 'Pembantu Kedai Baju' },
      { shifts: 12, mult: 1.2, title: 'Penasihat Pakaian' }, { shifts: 22, mult: 1.35, title: 'Penyelia Kedai' },
      { shifts: 35, mult: 1.5, title: 'Pengurus Kedai Baju' },
    ],
  },
};

export function jobLevel(id, shifts = 0) {
  const j = JOBS[id]; let lv = 1;
  j.levels.forEach((l, i) => { if (shifts >= l.shifts) lv = i + 1; });
  return { level: lv, ...j.levels[lv - 1], next: j.levels[lv] || null };
}
export function payFor(id, shifts, done, total) {
  const j = JOBS[id], { mult } = jobLevel(id, shifts);
  const frac = Math.min(1, Math.max(0, done / Math.max(1, total)));
  return Math.floor(j.pay * frac * mult + 0.5);
}

// ── Tukang Sapu (SapuConfig) ──────────────────────────────────────────
export const SAPU = {
  TOTAL_LEAVES: 40,
  SWEEP_RADIUS: 1.9,      // 7 studs
  SWEEP_COOLDOWN: 0.35,
  LEAF_MOVE: 1.2,         // 4.5 studs
  SWEEP_REACH: 1.1,       // 4 studs
  LEAF_FADE: 0.45,
  AREA_HALF: [8, 7],      // 58 x 51 studs ~ 16 x 14 m, centred on POINTS.sapuStesen
  COLOURS: [0xB4802E, 0x9A4B3A, 0xC9A15C, 0x7A6A34],
  COPY: { done: '✓ Kawasan Bersih!', hint: 'Pegang penyapu dan sapu daun' },
};

// ── Pustakawan (KerjaConfig.PUSTAKA) ──────────────────────────────────
export const PUSTAKA = {
  RAK: [
    { id: 'fiqh', nama: 'Fiqh', colour: 0x2E8B57 },
    { id: 'tauhid', nama: 'Tauhid', colour: 0x3465A4 },
    { id: 'sirah', nama: 'Sirah', colour: 0xC86E28 },
    { id: 'akhlak', nama: 'Akhlak', colour: 0x804CA0 },
  ],
  COLOUR_NAME: { fiqh: 'hijau', tauhid: 'biru', sirah: 'jingga', akhlak: 'ungu' },
  TAJUK: {
    fiqh: ['Panduan Wuduk', 'Solat Fardhu', 'Hukum Puasa', 'Bersuci'],
    tauhid: ['Rukun Iman', 'Sifat 20', 'Mengenal Allah', 'Malaikat'],
    sirah: ['Kisah Nabi Muhammad', 'Hijrah ke Madinah', 'Para Sahabat', 'Perang Badar'],
    akhlak: ['Adab Makan', 'Hormat Ibu Bapa', 'Jujur dan Amanah', 'Adab di Masjid'],
  },
};

// ── Pembantu Kedai Baju (KerjaConfig.BAJU + DuniaConfig.WARDROBE) ─────
export const PELANGGAN = [
  { frame: 'lelaki', nama: 'Pak Hassan', sebab: 'nak ke masjid untuk solat Jumaat' },
  { frame: 'perempuan', nama: 'Kak Aisyah', sebab: 'nak ke kenduri di rumah jiran' },
  { frame: 'lelaki', nama: 'Adik Amir', sebab: 'nak ke kelas mengaji' },
  { frame: 'perempuan', nama: 'Mak Cik Salmah', sebab: 'nak ke pasar pagi' },
  { frame: 'perempuan', nama: 'Nurul', sebab: 'nak ke sekolah agama' },
  { frame: 'lelaki', nama: 'Encik Razak', sebab: 'nak ke majlis ilmu' },
];

// ⚠ Rulings below are read VERBATIM from DuniaConfig.WARDROBE (REVIEW_REQUIRED stays true there:
// the garment catalogue is a ruling applied to objects, pending panel sign-off). `warna` = swatch only.
export const WARDROBE = {
  REQUIRE_PROPERTIES: { lelaki: false, perempuan: true },
  PROPERTIES: [
    { id: 'longgar', label: 'longgar' }, { id: 'labuh', label: 'labuh' },
    { id: 'tidak_jarang', label: 'tidak jarang' }, { id: 'tidak_ketat', label: 'tidak ketat' },
  ],
  ZONES: {
    lelaki: [{ id: 'pusat_lutut', label: 'Pusat hingga lutut' }],
    perempuan: [
      { id: 'kepala_rambut', label: 'Kepala & rambut' }, { id: 'leher_dada', label: 'Leher & dada' },
      { id: 'badan', label: 'Badan' }, { id: 'lengan', label: 'Lengan hingga pergelangan' },
      { id: 'kaki', label: 'Kaki hingga buku lali' },
    ],
  },
  SLOTS: [{ id: 'kepala', label: 'Kepala' }, { id: 'atas', label: 'Atas' }, { id: 'bawah', label: 'Bawah' }],
  REQUIRED_SLOTS: ['atas', 'bawah'],
  SLOT_PROMPT: { atas: 'Pilih baju.', bawah: 'Pilih seluar atau kain.' },
  MESSAGES: {
    tidak_ketat: 'Baju ini terlalu ketat. Pilih yang lebih longgar.',
    longgar: 'Baju ini terlalu ketat. Pilih yang lebih longgar.',
    labuh: 'Baju ini terlalu pendek. Pilih yang lebih labuh.',
    tidak_jarang: 'Kain ini jarang. Pilih yang lebih tebal.',
    uncovered: 'Bahagian %s belum bertutup.',
    ready: 'Sudah kemas. Boleh pergi.',
  },
  GARMENTS: [
    { id: 'tudung_labuh', slot: 'kepala', frames: ['perempuan'], label: 'Tudung labuh', covers: ['kepala_rambut', 'leher_dada'], fails: [], warna: 0xF4F1EA },
    { id: 'tudung_pendek', slot: 'kepala', frames: ['perempuan'], label: 'Tudung pendek', covers: ['kepala_rambut'], fails: ['labuh'], warna: 0xE8E4F0 },
    { id: 'songkok', slot: 'kepala', frames: ['lelaki'], label: 'Songkok', covers: [], fails: [], warna: 0x16202F },
    { id: 'baju_kurung', slot: 'atas', frames: ['perempuan'], label: 'Baju kurung', covers: ['badan', 'lengan'], fails: [], warna: 0xE58AA8 },
    { id: 'baju_ketat', slot: 'atas', frames: ['perempuan'], label: 'Baju ketat', covers: ['badan', 'lengan'], fails: ['longgar', 'tidak_ketat'], warna: 0xD8A84E },
    { id: 'baju_nipis', slot: 'atas', frames: ['perempuan'], label: 'Baju nipis', covers: ['badan', 'lengan'], fails: ['tidak_jarang'], warna: 0xC9D8E8 },
    { id: 'baju_pendek', slot: 'atas', frames: ['perempuan'], label: 'Lengan pendek', covers: ['badan'], fails: ['labuh'], warna: 0x8FB8A0 },
    { id: 'kemeja_longgar', slot: 'atas', frames: ['lelaki'], label: 'Kemeja longgar', covers: [], fails: [], warna: 0x2C6F8F },
    { id: 'kain_labuh', slot: 'bawah', frames: ['perempuan'], label: 'Kain labuh', covers: ['kaki'], fails: [], warna: 0xE58AA8 },
    { id: 'seluar_panjang', slot: 'bawah', frames: ['lelaki', 'perempuan'], label: 'Seluar panjang', covers: ['kaki', 'pusat_lutut'], fails: [], warna: 0x24324A },
    { id: 'seluar_ketat', slot: 'bawah', frames: ['perempuan'], label: 'Seluar ketat', covers: ['kaki', 'pusat_lutut'], fails: ['longgar', 'tidak_ketat'], warna: 0x3A3A44 },
    { id: 'seluar_pendek', slot: 'bawah', frames: ['lelaki'], label: 'Seluar pendek', covers: [], fails: ['labuh'], warna: 0x6B8E5A },
  ],
};

export const garmentsFor = (frame, slot) => WARDROBE.GARMENTS.filter((g) => g.slot === slot && g.frames.includes(frame));

/** Port of DuniaConfig.judge. equipped = { slot: garment }. -> { covered, missing, unmet, message, done } */
export function judge(frame, equipped) {
  const W = WARDROBE, zones = W.ZONES[frame] || [], needProps = W.REQUIRE_PROPERTIES[frame];
  const covered = {}, unmet = {}; let message = null;
  for (const g of Object.values(equipped)) {
    if (!g) continue;
    const clean = g.fails.length === 0;
    for (const z of g.covers) covered[z] = clean ? (covered[z] === 'fail' ? 'fail' : 'ok') : 'fail';
    for (const p of g.fails) if (!unmet[p]) { unmet[p] = true; if (needProps) message = message || W.MESSAGES[p]; }
  }
  let bare = null;
  for (const s of W.REQUIRED_SLOTS) if (!equipped[s]) bare = bare || s;
  if (bare) message = W.SLOT_PROMPT[bare];
  const missing = zones.filter((z) => !covered[z.id]);
  if (!message && missing.length) message = W.MESSAGES.uncovered.replace('%s', missing[0].label.toLowerCase());
  let done = missing.length === 0 && !Object.values(covered).includes('fail') && !bare;
  if (needProps) for (const p of W.PROPERTIES) if (unmet[p.id]) done = false;
  return { covered, missing, unmet, message: done ? W.MESSAGES.ready : message, done };
}
