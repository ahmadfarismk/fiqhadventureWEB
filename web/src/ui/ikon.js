// One icon family for the whole game: 24 px grid, round 2.2 line, soft fill (class d) behind it. ikon(name) returns inline SVG that takes the text colour.
// HUD, phone apps, buttons, toasts and rows all draw from here, so nothing on screen is an emoji from the device's own font.
const P = {
  // controls
  klik_kiri: '<path class="f tekan" d="M11.2 2.5v7.6H5.4V8.8a6.2 6.2 0 0 1 5.8-6.3z" stroke="none"/><rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 2v8.4M5 10.4h14"/>',
  main: '<path class="f" d="M8.2 4.9c0-1 1.1-1.6 2-1.1l10 6.9c.8.5.8 1.7 0 2.2l-10 7c-.9.5-2-.1-2-1.1z" transform="translate(-1.6 .2)"/>',
  jeda: '<rect class="f" x="5.5" y="4" width="4.8" height="16" rx="1.8"/><rect class="f" x="13.7" y="4" width="4.8" height="16" rx="1.8"/>',
  pangkah: '<path d="M6 6l12 12M18 6L6 18" stroke-width="3"/>', tanda: '<path d="M4.5 12.8l5 5L19.5 7" stroke-width="3"/>',
  kiri: '<path d="M14.5 5L7.5 12l7 7" stroke-width="3"/>', kanan: '<path d="M9.5 5l7 7-7 7" stroke-width="3"/>', tambah: '<path d="M12 5v14M5 12h14" stroke-width="3"/>',
  tetapan: '<circle cx="12" cy="12" r="9" stroke-width="3.4" stroke-dasharray="3.55 3.52" stroke-linecap="butt"/><circle class="d" cx="12" cy="12" r="6.6"/><circle cx="12" cy="12" r="6.6"/><circle class="f" cx="12" cy="12" r="2.2"/>',
  maklumat: '<circle class="d" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M12 11v5.4M12 7.4v.1" stroke-width="2.8"/>',
  ulang: '<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5M17.6 2.6v4.3h-4.3"/>', putar: '<path d="M4.5 10a7.8 7.8 0 0 1 14-2.4M19.5 14a7.8 7.8 0 0 1-14 2.4M18.9 3.4v4.4h-4.4M5.1 20.6v-4.4h4.4"/>',
  buang: '<path class="d" d="M6 7h12l-1 13.5H7z"/><path d="M4 7h16M9.5 7V4h5v3M6.2 7l.9 13.5h9.8L17.8 7M10.3 11v5.6M13.7 11v5.6"/>',
  penuh: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" stroke-width="2.8"/>', keluar: '<path class="d" d="M4 3.5h9v17H4z"/><path d="M13 7.5v-4H4v17h9v-4M9.5 12H21M17.5 8.2L21.2 12l-3.7 3.8"/>',
  masuk: '<path class="d" d="M11 3.5h9v17h-9z"/><path d="M11 7.5v-4h9v17h-9v-4M2.8 12h11.4M10.6 8.2l3.7 3.8-3.7 3.8"/>', tangan: '<path class="d" d="M9 13V5.4a1.7 1.7 0 0 1 3.4 0V11l5 1c1.5.3 2.4 1.6 2.2 3l-.6 3.4c-.3 1.6-1.6 2.7-3.2 2.7h-3.2c-1.3 0-2.5-.7-3.2-1.8L6.3 14.7c-.9-1.5.9-2.9 2-1.9z"/><path d="M9 13.5V5.4a1.7 1.7 0 0 1 3.4 0V11l5 1c1.5.3 2.4 1.6 2.2 3l-.6 3.4c-.3 1.6-1.6 2.7-3.2 2.7h-3.2c-1.3 0-2.5-.7-3.2-1.8L6.3 14.7c-.9-1.5.9-2.9 2-1.9zM5.8 7.2A5 5 0 0 1 10.7 1.9a5 5 0 0 1 5 4.4"/>',
  kunci: '<rect class="d" x="5" y="10.5" width="14" height="10" rx="2.5"/><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9M12 14.4v2.3"/>',
  // people and talking
  budak: '<circle class="d" cx="12" cy="12.5" r="8.5"/><circle cx="12" cy="12.5" r="8.5"/><path d="M4.5 9.5c3 1 6.5-.4 8-3.4 1 1.9 3.7 3.3 6.9 3M9 13v.6M15 13v.6M9 16.6c1.8 1.5 4.2 1.5 6 0"/>',
  kawan: '<circle class="d" cx="8.5" cy="8" r="3.8"/><circle cx="8.5" cy="8" r="3.8"/><path class="d" d="M1.9 20c0-4 2.9-6.2 6.6-6.2s6.6 2.2 6.6 6.2z"/><path d="M1.9 20c0-4 2.9-6.2 6.6-6.2s6.6 2.2 6.6 6.2zM15 4.5a3.7 3.7 0 0 1 .3 7M18 14.5c2.5.8 4.1 2.7 4.1 5.5"/>',
  mesej: '<path class="d" d="M3 5.5C3 4.1 4.1 3 5.5 3h13C19.9 3 21 4.1 21 5.5v9c0 1.4-1.1 2.5-2.5 2.5H11l-5 4.2V17h-.5A2.5 2.5 0 0 1 3 14.5z"/><path d="M3 5.5C3 4.1 4.1 3 5.5 3h13C19.9 3 21 4.1 21 5.5v9c0 1.4-1.1 2.5-2.5 2.5H11l-5 4.2V17h-.5A2.5 2.5 0 0 1 3 14.5zM8 10v.1M12 10v.1M16 10v.1" stroke-linecap="round"/>',
  nama: '<path class="d" d="M3 4h8.5l9.2 9.2a1.8 1.8 0 0 1 0 2.6l-5 5a1.8 1.8 0 0 1-2.6 0L3 11.5z"/><path d="M3 4h8.5l9.2 9.2a1.8 1.8 0 0 1 0 2.6l-5 5a1.8 1.8 0 0 1-2.6 0L3 11.5zM7.5 8.4v.1" />',
  wifi: '<path d="M2.5 9.3a14 14 0 0 1 19 0M6 13.2a9 9 0 0 1 12 0M9.3 16.9a4 4 0 0 1 5.4 0M12 20.3v.1" stroke-width="2.6"/>',
  suara: '<path class="d" d="M3.5 9h4L13 4.5v15L7.5 15h-4z"/><path d="M3.5 9h4L13 4.5v15L7.5 15h-4zM16.5 9a4.3 4.3 0 0 1 0 6M19 6.2a8.2 8.2 0 0 1 0 11.6"/>',
  muzik: '<path d="M9 18V5.5l11-2V16"/><circle class="f" cx="6.3" cy="18" r="3"/><circle class="f" cx="17.3" cy="16" r="3"/>',
  // phone apps
  telefon: '<rect class="d" x="6" y="2.5" width="12" height="19" rx="2.8"/><rect x="6" y="2.5" width="12" height="19" rx="2.8"/><path d="M10.5 18.3h3M10.7 5.6h2.6" />',
  kad: '<path class="d" d="M4 7.5l8.5-2.3 3.7 13.5-8.5 2.3z"/><path d="M4 7.5l8.5-2.3 3.7 13.5-8.5 2.3zM14.5 4h4.2a1.3 1.3 0 0 1 1.3 1.3v11.2"/><path class="f" d="M9.2 9.7l1.2 1.9 2.2.1-1.4 1.7.6 2.2-2.1-.8-1.9 1.2.1-2.2-1.7-1.4 2.2-.6z"/>',
  peta: '<path class="d" d="M3 6l6-2.5 6 2.5 6-2.5V18l-6 2.5L9 18l-6 2.5z"/><path d="M3 6l6-2.5 6 2.5 6-2.5V18l-6 2.5L9 18l-6 2.5zM9 3.8V18M15 6v14.2"/>',
  kamera: '<path class="d" d="M3 8.5C3 7.4 3.9 6.5 5 6.5h2.5L9 4h6l1.5 2.5H19c1.1 0 2 .9 2 2V18c0 1.1-.9 2-2 2H5c-1.1 0-2-.9-2-2z"/><path d="M3 8.5C3 7.4 3.9 6.5 5 6.5h2.5L9 4h6l1.5 2.5H19c1.1 0 2 .9 2 2V18c0 1.1-.9 2-2 2H5c-1.1 0-2-.9-2-2z"/><circle cx="12" cy="13" r="3.8"/>',
  galeri: '<rect class="d" x="3" y="4" width="18" height="16" rx="2.8"/><rect x="3" y="4" width="18" height="16" rx="2.8"/><path d="M3.5 16.5l5-5 4.5 4.5 2.5-2.5 5 4.7"/><circle class="f" cx="15.8" cy="8.8" r="1.7"/>',
  harian: '<rect class="d" x="3.5" y="5" width="17" height="15.5" rx="2.8"/><rect x="3.5" y="5" width="17" height="15.5" rx="2.8"/><path d="M8 2.8v4M16 2.8v4M8 13.5l2.9 2.9 5.3-5.5"/>',
  mainan: '<path class="d" d="M7.5 6.5h9c3 0 5 2.3 5.3 5.8l.3 3.6c.2 3-3.1 4-4.9 1.7L15.6 16H8.4l-1.6 1.6C5 19.9 1.7 18.9 1.9 15.9l.3-3.6c.3-3.5 2.3-5.8 5.3-5.8z"/><path d="M7.5 6.5h9c3 0 5 2.3 5.3 5.8l.3 3.6c.2 3-3.1 4-4.9 1.7L15.6 16H8.4l-1.6 1.6C5 19.9 1.7 18.9 1.9 15.9l.3-3.6c.3-3.5 2.3-5.8 5.3-5.8zM8 9.4v3.8M6.1 11.3h3.8M15 12.8v.1M17.7 10v.1"/>',
  kerja: '<rect class="d" x="2.8" y="7.5" width="18.4" height="12.5" rx="2.6"/><rect x="2.8" y="7.5" width="18.4" height="12.5" rx="2.6"/><path d="M8.5 7.3V5.6c0-1 .8-1.8 1.8-1.8h3.4c1 0 1.8.8 1.8 1.8v1.7M3 12.5c5.5 2.4 12.5 2.4 18 0M12 13.2v2"/>',
  latihan: '<path class="d" d="M4 20l1-4.8L15.7 4.5a2 2 0 0 1 2.8 0l1 1a2 2 0 0 1 0 2.8L8.8 19z"/><path d="M4 20l1-4.8L15.7 4.5a2 2 0 0 1 2.8 0l1 1a2 2 0 0 1 0 2.8L8.8 19zM13.7 6.6l3.8 3.8M13.5 20.3h7"/>',
  kamus: '<path class="d" d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v18H7.5A2.5 2.5 0 0 1 5 18.5z"/><path d="M5 18.5V5.5A2.5 2.5 0 0 1 7.5 3H19v13H7.5A2.5 2.5 0 0 0 5 18.5zm0 0A2.5 2.5 0 0 0 7.5 21H19v-5M9.3 12.2L12 6.2l2.7 6M10.2 10.3h3.6"/>',
  buku: '<path class="d" d="M12 6.5C9.8 4.7 6.5 4.2 3 4.5V18c3.5-.3 6.8.2 9 2 2.2-1.8 5.5-2.3 9-2V4.5c-3.5-.3-6.8.2-9 2z"/><path d="M12 6.5C9.8 4.7 6.5 4.2 3 4.5V18c3.5-.3 6.8.2 9 2 2.2-1.8 5.5-2.3 9-2V4.5c-3.5-.3-6.8.2-9 2zM12 6.5V20"/>',
  waktu: '<circle class="d" cx="12" cy="13" r="8"/><circle cx="12" cy="13" r="8"/><path d="M12 8.6V13l3 2.2M4.3 4.7L2.6 6.4M19.7 4.7l1.7 1.7"/>',
  baju: '<path class="d" d="M8.5 3.5L3 6.5l1.7 5L7 10.8V20.5h10v-9.7l2.3.7 1.7-5-5.5-3a3.6 3.6 0 0 1-7 0z"/><path d="M8.5 3.5L3 6.5l1.7 5L7 10.8V20.5h10v-9.7l2.3.7 1.7-5-5.5-3a3.6 3.6 0 0 1-7 0zM12 9.5v3.6"/>',
  basikal: '<circle class="d" cx="6" cy="16" r="4"/><circle cx="6" cy="16" r="4"/><circle class="d" cx="18" cy="16" r="4"/><circle cx="18" cy="16" r="4"/><path d="M6 16l3.5-7.5h6L18 16M9.5 8.5L12.5 16l3-7.5M6 16h6.5M7.8 6.5h3M14 5.3h2.6"/>',
  // status
  bintang: '<path class="f" d="M12 2.6l2.8 5.9 6.5.8-4.8 4.4 1.3 6.4L12 16.9l-5.8 3.2 1.3-6.4L2.7 9.3l6.5-.8z"/>',
  titis: '<path class="d" d="M12 2.8c3.3 4.2 6.3 7.6 6.3 11.5a6.3 6.3 0 0 1-12.6 0c0-3.9 3-7.3 6.3-11.5z"/><path d="M12 2.8c3.3 4.2 6.3 7.6 6.3 11.5a6.3 6.3 0 0 1-12.6 0c0-3.9 3-7.3 6.3-11.5zM9 14.6a3 3 0 0 0 2.6 2.9"/>',
  bendera: '<path class="d" d="M6 4.5c4-2 7.5 2 13 0v9c-5.5 2-9-2-13 0z"/><path d="M6 21.5V4.5c4-2 7.5 2 13 0v9c-5.5 2-9-2-13 0"/>', syiling: '<circle class="f" cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="6" style="stroke:var(--navy);opacity:.35"/>',
  kompas: '<circle class="d" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path class="f" d="M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3z"/>', rumah: '<path class="d" d="M5 10.5V20h14v-9.5L12 4.5z"/><path d="M2.8 12L12 4l9.2 8M5 10.5V20h14v-9.5M10 20v-5.5h4V20"/>',
  lari: '<path class="d" d="M3 9.5c1.8 1.2 3.9.9 5.2-1L10 6l6 6.5c1.4 1 3 1.1 4 1.7.9.5 1.2 1.6 1 3.3H4.5C2.9 14.6 2.6 12 3 9.5z"/><path d="M3 9.5c1.8 1.2 3.9.9 5.2-1L10 6l6 6.5c1.4 1 3 1.1 4 1.7.9.5 1.2 1.6 1 3.3H4.5C2.9 14.6 2.6 12 3 9.5zM11.7 11.4l1.7-1.4M14 13.6l1.5-1.4"/>',
  lompat: '<path d="M12 15V4.5M6.8 9.5L12 4.3l5.2 5.2" stroke-width="3"/><path d="M5 20c4.5-2.3 9.5-2.3 14 0"/>',
  // places on the map
  masjid: '<path class="f" d="M12 3c1 2.2 5.5 3.6 5.5 8h-11c0-4.4 4.5-5.8 5.5-8zM6 12h12v9h-4v-3.5a2 2 0 0 0-4 0V21H6zM2 9.5l1.3-2.5 1.3 2.5V21H2zM19.4 9.5L20.7 7 22 9.5V21h-2.6z"/>',
  sekolah: '<path class="d" d="M3.5 13L12 8.5l8.5 4.5v7.5h-17z"/><path d="M12 8.5V3l5 1.7-5 1.8M3.5 20.5V13L12 8.5l8.5 4.5v7.5zM10 20.5v-4h4v4M6.5 16v.1M17.5 16v.1"/>',
  kedai: '<path class="d" d="M3 9l1.8-5h14.4L21 9zM5 12h14v8.5H5z"/><path d="M3 9l1.8-5h14.4L21 9M3 9c0 3.5 4.5 3.5 4.5 0 0 3.5 4.5 3.5 4.5 0 0 3.5 4.5 3.5 4.5 0 0 3.5 4.5 3.5 4.5 0zM5 12.5v8h14v-8M10 20.5V16h4v4.5"/>',
  bola: '<circle class="d" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path class="f" d="M12 8l3.7 2.7-1.4 4.3H9.7l-1.4-4.3z"/><path d="M12 8V3.5M15.7 10.7l4.5-1.4M14.3 15l2.8 4M9.7 15l-2.8 4M8.3 10.7L3.8 9.3" stroke-width="1.7"/>',
  ombak: '<path d="M2.5 9c2.4-2.7 4.7-2.7 7.1 0s4.8 2.7 7.2 0c1.6-1.8 3.1-2.4 4.7-1.8M2.5 16c2.4-2.7 4.7-2.7 7.1 0s4.8 2.7 7.2 0c1.6-1.8 3.1-2.4 4.7-1.8" stroke-width="2.8"/>',
};
export const ikon = (name, cls = '') => `<svg class="ik ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] ?? P.maklumat}</svg>`;
/** the same glyph as a picture, for drawing on a canvas */
export const ikonImg = (name, colour = '#fff') => { const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(ikon(name).replace('<svg class="ik "', `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" color="${colour}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`).replaceAll('class="d"', 'fill="currentColor" fill-opacity=".28" stroke="none"').replaceAll('class="f"', 'fill="currentColor" stroke="none"')); return i; };
export const adaIkon = (name) => name in P;
/** the phone's apps: glyph and tile colour. The colours are the same as the places on the map (features/peta.js) */
export const APP = {
  kadilmu: ['kad', '#186A72'], pakaian: ['baju', '#B0603C'], latihan: ['latihan', '#2C8F5F'], kamus: ['kamus', '#6A4A94'], kamera: ['kamera', '#24324A'], mesej: ['mesej', '#2C8F5F'], galeri: ['galeri', '#3A7FA8'], peta: ['peta', '#186A72'],
  harian: ['harian', '#A8622E'], mainan: ['mainan', '#6A4A94'], kerja: ['kerja', '#8A5A33'], solat: ['waktu', '#24324A'], kenderaan: ['basikal', '#3A7FA8'], tetapan: ['tetapan', '#5F6B7E'],
};
export const appIkon = (id) => (APP[id] ? `<span class="ap" style="--ap:${APP[id][1]}">${ikon(APP[id][0])}</span>` : '');
