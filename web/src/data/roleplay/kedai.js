// KedaiConfig ported. Prices are in Syiling (earned from work only). No real-money path (red line 8).
// `warna` / `ikon` are web-only placeholders for the avatar tint + shop icon (Roblox used catalog asset ids).
// Raya seasonal items (musim) are left out: the web build has no Acara calendar yet (see report).

export const ITEMS = [
  // lelaki
  { id: 'songkok_hitam', nama: 'Songkok Hitam', kedai: 'baju', slot: 'kepala', jantina: 'lelaki', harga: 40, warna: { songkok: 0x16202F }, ikon: '🎩' },
  { id: 'kopiah_putih', nama: 'Kopiah Putih', kedai: 'baju', slot: 'kepala', jantina: 'lelaki', harga: 30, warna: { songkok: 0xF2F2F2 }, ikon: '🧢' },
  { id: 'baju_melayu_biru', nama: 'Baju Melayu Biru Tua', kedai: 'baju', slot: 'atas', jantina: 'lelaki', harga: 120, warna: { baju: 0x1E3A6E }, ikon: '👔' },
  { id: 'baju_melayu_hijau', nama: 'Baju Melayu Merah Marun', kedai: 'baju', slot: 'atas', jantina: 'lelaki', harga: 120, warna: { baju: 0x7A1F2B }, ikon: '👔' },
  { id: 'jubah_putih', nama: 'Jubah Putih', kedai: 'baju', slot: 'atas', jantina: 'lelaki', harga: 150, warna: { baju: 0xF4F4F0 }, ikon: '🥼' },
  { id: 'kain_pelikat', nama: 'Kain Pelikat', kedai: 'baju', slot: 'bawah', jantina: 'lelaki', harga: 60, warna: { seluar: 0x3F6B8A }, ikon: '👖' },
  // perempuan
  { id: 'tudung_bawal_biru', nama: 'Tudung Coklat', kedai: 'baju', slot: 'kepala', jantina: 'perempuan', harga: 40, warna: { songkok: 0x7A5230 }, ikon: '🧕' },
  { id: 'tudung_labuh_ungu', nama: 'Tudung Merah Jambu', kedai: 'baju', slot: 'kepala', jantina: 'perempuan', harga: 50, warna: { songkok: 0xE58AA8 }, ikon: '🧕' },
  { id: 'baju_kurung_merah', nama: 'Baju Kurung Merah Jambu Berbunga', kedai: 'baju', slot: 'atas', jantina: 'perempuan', harga: 120, warna: { baju: 0xE58AA8, seluar: 0xE58AA8 }, ikon: '👗' },
  { id: 'baju_kurung_hijau', nama: 'Baju Kurung Merah Marun', kedai: 'baju', slot: 'atas', jantina: 'perempuan', harga: 120, warna: { baju: 0x7A1F2B }, ikon: '👗' },
  { id: 'jubah_hitam', nama: 'Jubah Hitam (Abaya)', kedai: 'baju', slot: 'set', jantina: 'perempuan', harga: 150, warna: { baju: 0x1B1B1F, seluar: 0x1B1B1F }, ikon: '🥻' },
  { id: 'telekung_putih', nama: 'Telekung Putih', kedai: 'baju', slot: 'set', jantina: 'perempuan', harga: 100, warna: { baju: 0xF6F6F6, seluar: 0xF6F6F6, songkok: 0xF6F6F6 }, ikon: '🤍' },
  // kenderaan
  { id: 'basikal', nama: 'Basikal', kedai: 'kenderaan', harga: 400, ikon: '🚲' },
  { id: 'skuter', nama: 'Skuter Elektrik', kedai: 'kenderaan', harga: 1500, ikon: '🛴' },
  { id: 'skuter_klasik', nama: 'Skuter Klasik', kedai: 'kenderaan', harga: 3500, ikon: '🛵' },
  // perabot (appear in your house: data/roleplay/rumah.js)
  { id: 'sejadah', nama: 'Sejadah', kedai: 'perabot', harga: 30, ikon: '🟩' },
  { id: 'lampu', nama: 'Lampu Pelita', kedai: 'perabot', harga: 40, ikon: '🪔' },
  { id: 'kusyen', nama: 'Kusyen & Tikar', kedai: 'perabot', harga: 50, ikon: '🛋️' },
  { id: 'meja', nama: 'Meja Belajar', kedai: 'perabot', harga: 70, ikon: '🪑' },
  { id: 'rak_buku', nama: 'Rak Buku', kedai: 'perabot', harga: 90, ikon: '📚' },
  { id: 'almari', nama: 'Almari Baju', kedai: 'perabot', harga: 110, ikon: '🚪' },
];
export const byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const SLOT_LABEL = { kepala: 'Kepala', atas: 'Atas', bawah: 'Bawah', set: 'Sepasang' };

// What a character wears before buying anything (KedaiConfig.ASAS: covered per jantina).
export const ASAS = {
  lelaki: { baju: 0xF2F2EE, seluar: 0x24324A, songkok: null },   // kemeja longgar + seluar panjang, no hat
  perempuan: { baju: 0xE58AA8, seluar: 0xE58AA8, songkok: 0xF4F1EA }, // baju kurung + kain + tudung
};
