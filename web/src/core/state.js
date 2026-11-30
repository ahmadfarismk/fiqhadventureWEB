// Save state in localStorage. Mirrors the Roblox save shape (GameContract) loosely.
// Rule (R1.3): money (wang) only comes from work. Prayer gives mata/streak, never wang.
import { bus } from './bus.js';

const KEY = 'dunia-upkk-save-v1';
const fresh = () => ({
  v: 1,
  mode: 'open',
  wang: 0,
  mata: 0,            // points from prayer / learning
  streak: 0,
  wuduk: false,       // has valid wuduk right now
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

let t;
const save = () => { clearTimeout(t); t = setTimeout(() => localStorage.setItem(KEY, JSON.stringify(data)), 200); };

export const state = {
  get data() { return data; },
  get(k) { return data[k]; },
  set(k, v) { data[k] = v; save(); bus.emit('state:' + k, v); bus.emit('state:change', k, v); },
  // mutate a nested object in place then announce it
  update(k, fn) { fn(data[k]); save(); bus.emit('state:' + k, data[k]); bus.emit('state:change', k, data[k]); },
  addWang(n, sebab) { state.set('wang', Math.max(0, data.wang + Math.round(n))); bus.emit('wang:delta', n, sebab); },
  addMata(n, sebab) { state.set('mata', data.mata + Math.round(n)); bus.emit('mata:delta', n, sebab); },
  reset() { data = fresh(); localStorage.removeItem(KEY); location.reload(); },
};
window.__state = state; // debug handle
