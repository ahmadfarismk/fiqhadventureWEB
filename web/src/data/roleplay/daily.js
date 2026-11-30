// DailyConfig ported. Fixed rewards (no chance). The day = REAL date in Malaysia (UTC+8), like Roblox.
// Left out on purpose: the `wuduk` personal objective (wuduk is worship prep -> no Syiling, red lines 2/3)
// and the Acara (Hijri event day) pool - no event calendar in the web build yet.
export const REWARD = 15, BONUS_ALL = 30, PERSONAL_COUNT = 2;

export const TOPIK = [
  { key: 'hadas_besar', lesson: 'd1_kelas_hadas_besar', label: 'Hadas Besar', venue: 'kelas' },
  { key: 'baligh', lesson: 'd1_kelas_baligh', label: 'Baligh', venue: 'kelas' },
  { key: 'aurat', lesson: 'd1_ceramah_aurat', label: 'Aurat', venue: 'ceramah' },
  { key: 'solat_fardhu', lesson: 'd2_kelas_solat_fardhu', label: 'Solat Fardhu', venue: 'kelas' },
  { key: 'puasa', lesson: 'd2_kelas_puasa', label: 'Puasa', venue: 'kelas' },
  { key: 'musafir', lesson: 'd2_ceramah_musafir', label: 'Musafir', venue: 'ceramah' },
  { key: 'hadas', lesson: 'silibus_hadas', label: 'Hadas & Hadas Kecil', venue: 'kelas' },
  { key: 'jumaat', lesson: 'silibus_jumaat', label: 'Solat Jumaat', venue: 'ceramah' },
  { key: 'berjemaah', lesson: 'silibus_berjemaah', label: 'Solat Berjemaah', venue: 'ceramah' },
  { key: 'sunat_1', lesson: 'silibus_sunat_1', label: 'Solat Sunat & Dhuha', venue: 'ceramah' },
  { key: 'sunat_2', lesson: 'silibus_sunat_2', label: 'Solat Hajat & Istikharah', venue: 'ceramah' },
  { key: 'sunat_3', lesson: 'silibus_sunat_3', label: 'Solat Tahajjud & Taubat', venue: 'ceramah' },
  { key: 'sunat_4', lesson: 'silibus_sunat_4', label: 'Solat Tarawih & Witir', venue: 'ceramah' },
  { key: 'sunat_5', lesson: 'silibus_sunat_5', label: 'Solat Hari Raya & Gerhana', venue: 'ceramah' },
  { key: 'jama', lesson: 'silibus_jama', label: "Solat Jama'", venue: 'jeti' },
  { key: 'qasar', lesson: 'silibus_qasar', label: 'Solat Qasar', venue: 'jeti' },
];

// `event` = bus signal that counts it. A pick never shares an `event` with another pick.
export const POOL = [
  { id: 'sapu_1', label: 'Bekerja sebagai Tukang Sapu', event: 'kerja', job: 'sapu', need: 1 },
  { id: 'sapu_2', label: 'Sapu padang 2 kali', event: 'kerja', job: 'sapu', need: 2 },
  { id: 'ulangkaji', label: 'Ulang kaji mana-mana kelas', event: 'kelas_any', need: 1 },
  { id: 'pustaka_1', label: 'Bekerja sebagai Pustakawan', event: 'kerja', job: 'pustaka', need: 1 },
  { id: 'baju_1', label: 'Bantu di Kedai Baju', event: 'kerja', job: 'baju', need: 1 },
  { id: 'kuiz', label: 'Jawab kuiz di perpustakaan', event: 'kuiz', need: 1 },
];

export const dateKey = (t = Date.now()) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);
export function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) % 2147483647; return h; }
export function topikFor(key) {
  const [y, m, d] = key.split('-').map(Number);
  return TOPIK[Math.floor(Date.UTC(y, m - 1, d, 12) / 86400000) % TOPIK.length];
}
// shared topic first, then PERSONAL_COUNT seeded picks (a pure function of date)
export function forDay(key, seed = 'pemain') {
  const t = topikFor(key);
  const list = [{ id: 'topik', label: 'Topik Hari Ini: ' + t.label, event: 'kelas', lesson: t.lesson, need: 1, shared: true, venue: t.venue }];
  const pool = POOL.slice(); let s = hash(seed + ':' + key);
  for (let i = pool.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) % 2147483648; const j = s % (i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const used = new Set();
  for (const o of pool) { if (list.length > PERSONAL_COUNT) break; if (!used.has(o.event)) { used.add(o.event); list.push(o); } }
  return list;
}
