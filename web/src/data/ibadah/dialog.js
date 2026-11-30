// NPC / narrator lines written AROUND the verified content (never the content itself). Every line has a voice id.
// web/src/data/voice/ibadah.json is generated from this file + the lessons' own ustazLine (agent-context/web-ibadah/convert/voice.mjs).
export const D = {
  // Wuduk (Pak Bilal Osman)
  bilal_wuduk_intro: { who: 'Pak Bilal Osman', text: 'Wuduk ada enam rukun. Pilih langkah satu demi satu, ikut susunan ya.' },
  bilal_wuduk_sah: { who: 'Pak Bilal Osman', text: 'Wuduk kamu sudah sah. Bila azan berbunyi, terus ke masjid.' },
  // Solat
  bilal_noWuduk: { who: 'Pak Bilal Osman', text: 'Ambil wuduk dahulu, ya. Tempat wuduk ada berhampiran masjid.' },
  bilal_talk: { who: 'Pak Bilal Osman', text: 'Bila azan berbunyi, ambil wuduk dan datang ke masjid.' },
  bilal_talk_open: { who: 'Pak Bilal Osman', text: 'Sudah masuk waktu. Jom solat.' },
  imam_greet: { who: 'Imam Haji Rahman', text: 'Selamat datang, adik. Pintu masjid sentiasa terbuka untuk kamu.' },
  imam_waktu: { who: 'Imam Haji Rahman', text: 'Solatlah pada awal waktu dan jangan melengahkannya.' },
  solat_selesai: { who: 'Pak Bilal Osman', text: 'Terima kasih sudah datang ke masjid. Jumpa lagi pada waktu seterusnya.' },
  // Kelas
  hakim_hello: { who: 'Ustaz Hakim', text: 'Selamat datang ke Sekolah KAFA! Mari pilih pelajaran kamu.' },
  hakim_bye: { who: 'Ustaz Hakim', text: 'Bagus. Ulang kaji bila-bila masa ya.' },
  hakim_selesai: { who: 'Ustaz Hakim', text: 'Pelajaran ini sudah selesai. Tahniah!' },
  aminah_hello: { who: 'Ustazah Aminah', text: 'Pilih pelajaran yang kamu suka. Kad Ilmu sedang menunggu kamu.' },
  // Kuiz
  sofia_hello: { who: 'Kak Sofia', text: 'Selamat datang ke Perpustakaan! Mahu uji ilmu kamu dengan kuiz?' },
  sofia_bye: { who: 'Kak Sofia', text: 'Terima kasih sudah bermain. Cuba lagi bila-bila masa ya.' },
};
