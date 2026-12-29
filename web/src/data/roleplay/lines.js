// Every spoken line of the roleplay NPCs. Ids are stable; `node agent-context/web-roleplay/gen-voice.mjs`
// writes them to data/voice/roleplay.json for the ElevenLabs pass. Flavour only - no fiqh content here.
export const LINES = {
  // Mak (guide intro + chat)
  'mak.intro1': { who: 'Mak', text: 'Assalamualaikum, sayang! Selamat datang ke kampung kita. Mak dah sediakan sarapan.' },
  'mak.intro2': { who: 'Mak', text: 'Hari ini kamu akan belajar banyak benda baharu. Jom Mak tunjukkan.' },
  'mak.intro3': { who: 'Mak', text: 'Mula-mula, cuba berjalan sekeliling. Guna butang W A S D atau joystick.' },
  'mak.tips': { who: 'Mak', text: 'Tengok bulatan emas di atas kepala kamu, itu tempat yang Mak mahu kamu pergi.' },
  'mak.done1': { who: 'Mak', text: 'Wah, pandainya anak Mak! Semua dah kamu cuba.' },
  'mak.done2': { who: 'Mak', text: 'Sekarang kamu bebas. Kerja, belajar, dan jaga solat. Mak bangga dengan kamu.' },
  'mak.chat1': { who: 'Mak', text: 'Jangan lupa makan dan jaga solat, ya. Kalau penat, balik rumah dan tidur.' },
  'mak.chat2': { who: 'Mak', text: 'Kalau nak tahu apa nak buat, buka telefon dan tengok app Harian.' },
  'mak.tidur': { who: 'Mak', text: 'Dah lewat malam ni. Pergilah tidur, esok kita bangun awal.' },
  'mak.sejuk': { who: 'Mak', text: 'Masih siang lagi. Tunggu sampai malam, baru boleh tidur.' },
  // Guide step hints (Mak, short)
  'guide.jalan': { who: 'Mak', text: 'Cuba berjalan dulu. Tahan W A S D atau gerakkan joystick.' },
  'guide.wuduk': { who: 'Mak', text: 'Bila azan berkumandang, pergi ke Tempat Wuduk dan ambil wuduk.' },
  'guide.solat': { who: 'Mak', text: 'Dah ambil wuduk? Pergi ke masjid dan solat bersama-sama.' },
  'guide.kelas': { who: 'Mak', text: 'Jom ke Sekolah KAFA. Ustaz Hakim sedang menunggu di kelas.' },
  'guide.kerja': { who: 'Mak', text: 'Nak dapat Syiling? Pergi ke Balai Raya, jumpa Pak Long Karim di papan kerja.' },
  'guide.kedai': { who: 'Mak', text: 'Dah ada Syiling? Pergi ke Kedai Baju dan beli pakaian baharu.' },
  // Pak Long Karim (boss, job board at Balai Raya)
  'karim.hello': { who: 'Pak Long Karim', text: 'Assalamualaikum! Pak Long Karim ni ketua kebersihan kampung. Ada kerja untuk budak rajin.' },
  'karim.ask': { who: 'Pak Long Karim', text: 'Mahu kerja apa hari ini? Pilih di papan kerja ni.' },
  'karim.sapu': { who: 'Pak Long Karim', text: 'Daun kering bertaburan di halaman masjid. Ambil penyapu dan bersihkan, ya.' },
  'karim.pustaka': { who: 'Pak Long Karim', text: 'Kak Sofia perlukan bantuan di perpustakaan. Susun buku ikut rak yang betul.' },
  'karim.baju': { who: 'Pak Long Karim', text: 'Abang Faiz perlukan pembantu di Kedai Baju. Bantu pelanggan pilih pakaian yang sesuai.' },
  'karim.bye': { who: 'Pak Long Karim', text: 'Kerja elok-elok. Gaji kamu akan dikira ikut siapa kerja kamu.' },
  'karim.sapuselesai': { who: 'Pak Long Karim', text: 'Bersih sungguh halaman masjid sekarang. Terima kasih!' },
  // Abang Faiz (Kedai Baju)
  'faiz.hello': { who: 'Abang Faiz', text: 'Selamat datang ke Kedai Baju! Tengoklah pakaian yang kamu suka.' },
  'faiz.beli': { who: 'Abang Faiz', text: 'Pilihan yang cantik! Terima kasih kerana membeli.' },
  'faiz.tak': { who: 'Abang Faiz', text: 'Syiling belum cukup lagi. Pergi bekerja dulu, nanti datang semula.' },
  'faiz.job1': { who: 'Abang Faiz', text: 'Pelanggan datang! Tolong pilihkan pakaian yang sesuai untuk mereka.' },
  'faiz.job2': { who: 'Abang Faiz', text: 'Bagus! Semua pelanggan dah pakai dengan kemas.' },
  // Kak Sofia (pustakawan)
  'sofia.start': { who: 'Kak Sofia', text: 'Ambil buku di troli, lihat warna kulitnya, dan letak di rak yang sama warna.' },
  'sofia.done': { who: 'Kak Sofia', text: 'Terima kasih! Semua buku dah ada di rak yang betul.' },
  // Rumah
  'rumah.tuntut': { who: 'Mak', text: 'Ini rumah kosong. Kamu boleh tinggal di sini dan hiaskan ikut suka.' },
  'rumah.amaran': { who: 'Mak', text: 'Dah nak pukul sepuluh malam, sayang. Jom balik rumah, ya.' },
  'rumah.balik': { who: 'Mak', text: 'Dah lewat malam. Mak bawa kamu balik. Tidur dulu, esok sambung main.' },
  'karim.naik': { who: 'Pak Long Karim', text: 'Tahniah, kamu naik tahap! Gaji kamu pun bertambah.' },
  'rumah.baru': { who: 'Mak', text: 'Selamat menetap di rumah baharu! Beli perabot di kedai untuk hiaskannya.' },
};
export const line = (id) => ({ ...LINES[id], voice: id });
