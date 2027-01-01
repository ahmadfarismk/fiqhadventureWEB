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
let room = null; // { hour, day, t0 }: when the shared room opened, on this device's timer
let azanAt = saved?.azan || {}; // waktu id -> real seconds elapsed since azan (null when closed)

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
  pausedFor(reason) { return pauses.has(reason); },
  quiet: null, // () => true while no prayer may open yet (the story's first steps): that azan passes with no countdown and nothing missed
  setSpeed(s) { speed = s; },
  /** jump to a time; open prayer windows are dropped (sleeping, the prologue, joining a room) */
  set(h, d = day) { if (d !== day) fired.clear(); hour = h; day = d; lastMin = Math.floor(h * 60); azanAt = {}; bus.emit('clock:minute', hour); },
  /** end every open prayer window now, as time would have (the record marks it missed) */
  expire() { for (const w of WAKTU) if (azanAt[w.id] != null) { azanAt[w.id] = null; fire(`${day}:${w.id}:tamat`, () => bus.emit('waktu:tamat', w)); } },
  /** current open prayer window, if any: { waktu, remaining } */
  openWindow() {
    for (const w of WAKTU) if (azanAt[w.id] != null) return { waktu: w, remaining: Math.max(0, w.window - azanAt[w.id]) };
    return null;
  },
  /** follow a shared room's time: start = { hour, day, ago (ms) }. Called again on every sync. */
  roomStart(s) {
    const n = { hour: s.hour, day: s.day, t0: performance.now() / 1000 - (s.ago || 0) / 1000 };
    if (room) { if (Math.abs(n.t0 - room.t0) > 0.5 || n.hour !== room.hour || n.day !== room.day) room = n; return; }
    keep(); room = n; fired.clear(); azanAt = {}; [hour, day] = roomNow(); lastMin = Math.floor(hour * 60); bus.emit('clock:minute', hour);
  },
  roomStop() {
    if (!room) return; room = null; const s = JSON.parse(localStorage.getItem(KEY) || '{}'); hour = s.hour ?? hour; day = s.day ?? day; fired.clear(); (s.fired || []).forEach((k) => fired.add(k)); azanAt = s.azan || {}; lastMin = Math.floor(hour * 60); bus.emit('clock:minute', hour);
  },
  /** next waktu after now */
  next() { return WAKTU.find((w) => w.clock > hour) || WAKTU[0]; },
  update(dt) {
    if (room) return roomTick();
    if (modal) return;   // playing alone, reading never costs a prayer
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
      for (const w of WAKTU) if (hour >= w.clock && hour < w.clock + 1.5) fire(`${day}:${w.id}:azan`, () => { if (clock.quiet?.()) return; azanAt[w.id] = 0; bus.emit('waktu:azan', w); });
      keep();
    }
  },
};
const keep = () => localStorage.setItem(KEY, JSON.stringify({ hour, day, fired: [...fired], azan: azanAt }));
let modal = false; bus.on('ui:modal', (v) => { modal = !!v; });
/** the hour and day `sec` real seconds after hour h of day d */
export function advance(h, d, sec) {
  while (sec > 0) {
    const night = h >= NIGHT_FROM || h < NIGHT_TO, until = h >= NIGHT_FROM ? 24 : night ? NIGHT_TO : NIGHT_FROM, per = SPM * 60 / (night ? NIGHT_X : 1);
    if ((until - h) * per > sec) return [h + sec / per, d]; sec -= (until - h) * per; h = until; if (h >= 24) { h = 0; d++; }
  }
  return [h, d];
}
const roomNow = () => advance(room.hour, room.day, performance.now() / 1000 - room.t0);
/** real seconds from azan (hour a) to hour h of the same day */
const since = (a, h) => (Math.min(h, NIGHT_FROM) - a) * SPM * 60 + Math.max(0, h - NIGHT_FROM) * SPM * 60 / NIGHT_X;
function roomTick() {
  const [h, d] = roomNow(); hour = h; if (d !== day) { day = d; fired.clear(); azanAt = {}; bus.emit('clock:day', day); }
  for (const w of WAKTU) {
    const s = hour >= w.clock ? since(w.clock, hour) : -1;
    if (s >= 0 && s < w.window) { azanAt[w.id] = s; fire(`${day}:${w.id}:azan`, () => bus.emit('waktu:azan', w)); } else if (azanAt[w.id] != null) { azanAt[w.id] = null; fire(`${day}:${w.id}:tamat`, () => bus.emit('waktu:tamat', w)); }
  }
  bus.emit('clock:tick', hour); const m = Math.floor(hour * 60); if (m !== lastMin) { lastMin = m; bus.emit('clock:minute', hour); }
}
function fire(k, fn) { if (!fired.has(k)) { fired.add(k); fn(); } }
window.__clock = clock;
