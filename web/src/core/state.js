// Save state in localStorage. Mirrors the Roblox save shape (GameContract) loosely.
// Rule (R1.3): money (wang) only comes from work. Prayer gives mata/streak, never wang.
import { bus } from './bus.js';

const KEY = 'dunia-upkk-save-v1';
// Ilmu rank: counts only mata from learning, never from solat (red line 3)
const RANKS = [[0, 'Murid Baru'], [40, 'Pelajar Rajin'], [120, 'Bintang Kelas'], [250, 'Pelajar Cemerlang'], [450, 'Pakar Ilmu']], ILMU_FROM = ['kelas', 'kuiz', 'latihan', 'cerita'];
// A shared room has its own days: the child's own prayer record is put aside on joining and comes back on leaving.
const ROOM_OWN = ['solat', 'sunat', 'streak', 'solatBest', 'wuduk', 'wudukSebab'];

const fresh = () => ({
  v: 1,
  mode: 'open',
  wang: 0,
  mata: 0,            // points from prayer / learning
  streak: 0,
  ilmu: 0,            // mata from learning only (rank)
  wuduk: false,       // has valid wuduk right now
  solatBayar: {},     // { 'day:waktu': 1 } prayers already paid with mata, at home or in a room
  solat: {},          // { [day]: { subuh: 'awal'|'lewat'|'tertinggal' } }
  kad: {},            // unlocked Kad Ilmu ids
  kelas: {},          // { lessonId: { done:true, best:n } }
  kuiz: {},
  kerja: {},          // { sapu: { shifts } }
  owned: {},          // shop items
  worn: {},           // slot -> itemId
  daily: {},
  rumah: null,        // claimed house id
  perabot: {},
  watak: { jantina: 'lelaki' },
  firstDone: {},      // guide steps
  story: { beat: 0 },
  settings: { suara: true, muzik: true },
});

let data;
try { data = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { data = fresh(); }

function takeBack() { const own = data.bilik; delete data.bilik; if (own) for (const k of ROOM_OWN) { if (own[k] === undefined || own[k] === null) delete data[k]; else data[k] = own[k]; } }
takeBack();  // the page was closed while in a room

let t;
const save = () => { clearTimeout(t); t = setTimeout(() => localStorage.setItem(KEY, JSON.stringify(data)), 200); };

export const state = {
  get data() { return data; },
  get(k) { return data[k]; },
  set(k, v) { data[k] = v; save(); bus.emit('state:' + k, v); bus.emit('state:change', k, v); },
  // mutate a nested object in place then announce it
  update(k, fn) { fn(data[k]); save(); bus.emit('state:' + k, data[k]); bus.emit('state:change', k, data[k]); },
  addWang(n, sebab) { state.set('wang', Math.max(0, data.wang + Math.round(n))); bus.emit('wang:delta', n, sebab); },
  rank(v = data.ilmu || 0) { let i = 0; while (i + 1 < RANKS.length && v >= RANKS[i + 1][0]) i++; return { i, name: RANKS[i][1], next: RANKS[i + 1]?.[0] ?? null }; },
  addMata(n, sebab = '') {
    if (n > 0 && ILMU_FROM.includes(sebab.split(/[ :_-]/)[0])) { const was = state.rank().i; data.ilmu = (data.ilmu || 0) + n; if (state.rank().i > was) bus.emit('ilmu:naik', state.rank()); }
    state.set('mata', data.mata + Math.round(n)); bus.emit('mata:delta', n, sebab);
  },
  /** true the first time only for this prayer on the child's own day. A room has its own empty record, so what was paid is kept outside it. */
  bayarSolat(day, id) {
    const k = day + ':' + id, own = data.bilik ?? data; if (data.solatBayar?.[k] || own.solat?.[day]?.[id] === 'awal' || (id === 'dhuha' && own.sunat?.dhuha === day)) return false;
    state.set('solatBayar', { ...data.solatBayar, [k]: 1 }); return true;
  },
  roomEnter() { if (data.bilik) return; data.bilik = Object.fromEntries(ROOM_OWN.map((k) => [k, data[k] ?? null])); Object.assign(data, { solat: {}, sunat: {}, streak: 0, wuduk: false }); state.flush(); bus.emit('state:solat', data.solat); },
  roomExit() { if (!data.bilik) return; takeBack(); state.flush(); for (const k of ROOM_OWN) bus.emit('state:' + k, data[k]); },
  flush() { clearTimeout(t); try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {} },
  reset() { clearTimeout(t); state.flush = () => {}; localStorage.removeItem(KEY); localStorage.removeItem('dunia-upkk-galeri-v1'); location.reload(); },
};
addEventListener('pagehide', () => state.flush());
window.__state = state; // debug handle
