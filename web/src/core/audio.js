// Voice lines (voice/<id>.mp3, listed in voice/index.json), soft synth SFX and background music by activity, place and time
// (rules: docs-web/bgm-plan.md; all tracks CC0). Red line 6: there is NO error/buzzer sound, 'salah' is a soft neutral tick.
import { state } from './state.js';
import { bus } from './bus.js';
import { clock } from './clock.js';

let tap = null; let ctx; const ac = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());
let voiceIndex = null, currentVoice = null, endVoice = null;
fetch('voice/index.json').then((r) => r.ok ? r.json() : {}).then((j) => { voiceIndex = j; }).catch(() => { voiceIndex = {}; });
const on = (k) => state.data.settings[k] !== false;

const TONES = {
  sepak: [[150, 0.05], [90, 0.08]], sorak: [[523, 0.08], [659, 0.08], [784, 0.1], [1047, 0.22]], wisel: [[2100, 0.12], [2300, 0.2]], jepret: [[1900, 0.03], [1200, 0.05]], hantar: [[660, 0.06], [990, 0.1]], mesej: [[880, 0.07], [1175, 0.12]],
  klik: [[660, 0.05]],
  pilih: [[880, 0.025]],
  betul: [[523, 0.09], [784, 0.14]],
  salah: [[392, 0.12]],               // neutral, not a buzzer
  syiling: [[988, 0.06], [1319, 0.12]],
  buka: [[440, 0.06], [660, 0.08]],
  kad: [[523, 0.08], [659, 0.08], [784, 0.16]],
  air: [[300, 0.05], [260, 0.05], [320, 0.05]],
  azan_chime: [[392, 0.4], [523, 0.4], [659, 0.6]],
};

// ---- music: two players, crossfaded through gain nodes (iPhones ignore <audio>.volume)
const VOL = 0.4, REST = new Set(['siang', 'malam']), REST_MS = 30000;   // roaming tracks play once, rest, then play again
const ACTIVITY = [['solat', ''], ['wuduk', ''], ['cerita', 'malam'], ['kuiz', 'kuiz'], ['kelas', 'kelas']];
const QUIET = new Set(['masjid', 'surau', 'wuduk']), SHOP = new Set(['kedai', 'kedaiRuncit']);
const holds = new Map(), pos = {}; let deck = [], cur = 0, track = '', want = '', bed = null, started = false, where = () => null, rest = 0;
bus.on('game:start', () => { started = true; });

function decks() {
  if (deck.length) return; const a = ac(); bed = a.createGain(); bed.gain.value = 1; bed.connect(a.destination);
  deck = [0, 1].map(() => { const el = new Audio(), g = a.createGain(); el.preload = 'none'; g.gain.value = 0; a.createMediaElementSource(el).connect(g).connect(bed); el.addEventListener('ended', () => { if (el === deck[cur].el && track) { if (REST.has(track)) { pos[track] = 0; rest = setTimeout(() => { if (el === deck[cur].el && REST.has(track)) el.play().catch(() => {}); }, REST_MS); } else el.play().catch(() => {}); } }); return { el, g }; });
}
const ramp = (p, v, s) => { const t = ac().currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + s); };
function music(name) {
  if (name === track || !ctx || ctx.state !== 'running') return;
  decks(); clearTimeout(rest); const old = deck[cur]; if (REST.has(track)) pos[track] = old.el.ended ? 0 : old.el.currentTime;
  track = name; ramp(old.g.gain, 0, 1.2); const oe = old.el, src = oe.src; setTimeout(() => { if (oe !== deck[cur].el && oe.src === src) oe.pause(); }, 1300);
  cur = 1 - cur; const d = deck[cur]; d.el.pause(); d.g.gain.cancelScheduledValues(0); d.g.gain.value = 0;
  if (!name) return;
  d.el.src = `music/${name}.mp3`; const at = pos[name] || 0; if (at) d.el.addEventListener('loadedmetadata', () => { d.el.currentTime = at; }, { once: true });
  d.el.play().catch(() => {}); ramp(d.g.gain, VOL, 2);
}
function pick() {
  if (!on('muzik') || document.hidden) return '';
  if (!started) return 'menu';
  if ([...holds.values()].includes('')) return '';
  for (const [reason, t] of ACTIVITY) if (clock.pausedFor(reason)) return t;
  if (holds.size) return [...holds.values()].at(-1);
  const at = where(); if (QUIET.has(at)) return ''; if (SHOP.has(at)) return 'kedai';
  if (at === 'balai') { const c = state.get('cerita'); if (c?.bab === 7 && !c.selesai?.[7]) return 'hari_ilmu'; }
  return clock.isNight ? 'malam' : 'siang';
}
const now = () => { want = pick(); music(want); };
setInterval(() => { const w = pick(); if (w === want) music(w); want = w; }, 500);  // a place / time change must hold for two looks
document.addEventListener('visibilitychange', now); bus.on('tetapan:muzik', now);

export const audio = {
  sfx(name, vol = 0.12) {
    const seq = TONES[name]; if (!seq || !on('muzik')) return;
    try {
      const a = ac(); let t = a.currentTime;
      for (const [f, d] of seq) {
        const o = a.createOscillator(), g = a.createGain();
        o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.02); t += d * 0.9;
      }
    } catch {}
  },
  /** running tap (filtered noise) while the child washes */
  water(v) {
    if (v && !on('muzik')) return;
    try {
      const a = ac();
      if (!tap) { if (!v) return; const n = a.sampleRate * 2, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const s = a.createBufferSource(), f = a.createBiquadFilter(); s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 0.6; tap = a.createGain(); tap.gain.value = 0; s.connect(f).connect(tap).connect(a.destination); s.start(); }
      ramp(tap.gain, v ? 0.05 : 0, 0.15);
    } catch {}
  },
  /** play a looping / one-shot file */
  play(url, { volume = 0.6, loop = false } = {}) { const a = new Audio(url); a.volume = on('muzik') ? volume : 0; a.loop = loop; a.play().catch(() => {}); return a; },
  /** while an activity runs, play `name` ('' = silence) over place and time; the newest hold wins */
  hold(reason, name) { holds.delete(reason); holds.set(reason, name); now(); },
  release(reason) { if (holds.delete(reason)) now(); },
  setPlace(fn) { where = fn; },
  get track() { return track; },
  hasVoice(id) { return !!voiceIndex?.[id]; },
  /** speak a voice line; resolves when done, stopped, or after a reading-time estimate if there is no file */
  voice(id, text = '') {
    audio.stopVoice();
    return new Promise((res) => {
      let t = 0; const done = () => { if (endVoice !== done) return; endVoice = null; clearTimeout(t); if (bed) ramp(bed.gain, 1, 0.8); res(); }; endVoice = done;
      const read = () => { t = setTimeout(done, Math.min(6000, 900 + text.length * 45)); };
      if (!on('suara') || !voiceIndex?.[id]) return read();
      const a = new Audio('voice/' + voiceIndex[id]); currentVoice = a; a.volume = 0.95; a.onended = done; a.onerror = read;
      a.play().then(() => { if (bed) ramp(bed.gain, 0.4, 0.3); }, () => { if (endVoice === done) read(); });
    });
  },
  stopVoice() { if (currentVoice) { currentVoice.onerror = null; currentVoice.pause(); currentVoice = null; } endVoice?.(); },
  unlock() { try { ac().resume().then(now); } catch {} },
};
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (ctx?.state !== 'running') audio.unlock(); }, true);
