// Game clock, same pacing as GameContract.OPEN_CLOCK:
// 1 game minute = 1.5 real s by day, night (21:30 -> 05:30) runs 3x faster. ~28 real min per day.
// Emits: 'clock:tick' (h float), 'clock:minute', 'waktu:azan' (waktu), 'waktu:tamat' (waktu), 'clock:day' (day)
import { bus } from './bus.js';

export const WAKTU = [
  { id: 'subuh', label: 'Subuh', rakaat: 2, clock: 6.0, window: 105 },
  { id: 'zohor', label: 'Zohor', rakaat: 4, clock: 13.0, window: 150 },
  { id: 'asar', label: 'Asar', rakaat: 4, clock: 16.0, window: 150 },
  { id: 'maghrib', label: 'Maghrib', rakaat: 3, clock: 18.4, window: 112 },
  { id: 'isyak', label: 'Isyak', rakaat: 4, clock: 20.5, window: 150 },
];
const HARI = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'];
const SPM = 1.5, NIGHT_FROM = 21.5, NIGHT_TO = 5.5, NIGHT_X = 3;
const KEY = 'dunia-upkk-clock';

const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
let hour = saved?.hour ?? 5.75;   // start just before Subuh
let day = saved?.day ?? 1;
const pauses = new Set();
let speed = 1;
let lastMin = Math.floor(hour * 60);
const fired = new Set(saved?.fired || []);  // `${day}:${id}:azan|tamat`
let azanAt = {}; // waktu id -> real seconds elapsed since azan (null when closed)

export const clock = {
  WAKTU, HARI,
  get hour() { return hour; },
  get day() { return day; },
  get hari() { return HARI[(day - 1) % 7]; },
  get paused() { return pauses.size > 0; },
  get isNight() { return hour >= 19.6 || hour < 6.3; },
  label() { const h = Math.floor(hour), m = Math.floor((hour - h) * 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; },
  pause(reason) { pauses.add(reason); },
  resume(reason) { pauses.delete(reason); },
  setSpeed(s) { speed = s; },
  set(h, d = day) { hour = h; day = d; lastMin = Math.floor(h * 60); },
  /** current open prayer window, if any: { waktu, remaining } */
  openWindow() {
    for (const w of WAKTU) if (azanAt[w.id] != null) return { waktu: w, remaining: Math.max(0, w.window - azanAt[w.id]) };
    return null;
  },
  /** next waktu after now */
  next() { return WAKTU.find((w) => w.clock > hour) || WAKTU[0]; },
  update(dt) {
    for (const id in azanAt) if (azanAt[id] != null) {
      azanAt[id] += dt;
      const w = WAKTU.find((x) => x.id === id);
      if (azanAt[id] >= w.window) { azanAt[id] = null; fire(`${day}:${id}:tamat`, () => bus.emit('waktu:tamat', w)); }
    }
    if (pauses.size) return;
    const night = hour >= NIGHT_FROM || hour < NIGHT_TO;
    hour += (dt / SPM / 60) * (night ? NIGHT_X : 1) * speed;
    if (hour >= 24) { hour -= 24; day += 1; fired.clear(); bus.emit('clock:day', day); }
    bus.emit('clock:tick', hour);
    const m = Math.floor(hour * 60);
    if (m !== lastMin) {
      lastMin = m; bus.emit('clock:minute', hour);
      for (const w of WAKTU) if (hour >= w.clock && hour < w.clock + 1.5) fire(`${day}:${w.id}:azan`, () => { azanAt[w.id] = 0; bus.emit('waktu:azan', w); });
      localStorage.setItem(KEY, JSON.stringify({ hour, day, fired: [...fired] }));
    }
  },
};
function fire(k, fn) { if (!fired.has(k)) { fired.add(k); fn(); } }
window.__clock = clock;
