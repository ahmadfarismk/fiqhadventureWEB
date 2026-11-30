// Voice lines (ElevenLabs mp3s in /voice/<id>.mp3, listed in /voice/index.json) + soft synth SFX.
// Red line 6: there is NO error/buzzer sound. 'salah' is a soft neutral tick, never harsh.
import { state } from './state.js';

let ctx; const ac = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());
let voiceIndex = null, currentVoice = null;
fetch('voice/index.json').then((r) => r.ok ? r.json() : {}).then((j) => { voiceIndex = j; }).catch(() => { voiceIndex = {}; });

const TONES = {
  klik: [[660, 0.05]],
  betul: [[523, 0.09], [784, 0.14]],
  salah: [[392, 0.12]],               // neutral, not a buzzer
  syiling: [[988, 0.06], [1319, 0.12]],
  buka: [[440, 0.06], [660, 0.08]],
  kad: [[523, 0.08], [659, 0.08], [784, 0.16]],
  air: [[300, 0.05], [260, 0.05], [320, 0.05]],
};

export const audio = {
  sfx(name, vol = 0.12) {
    const seq = TONES[name]; if (!seq) return;
    try {
      const a = ac(); let t = a.currentTime;
      for (const [f, d] of seq) {
        const o = a.createOscillator(), g = a.createGain();
        o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.02); t += d * 0.9;
      }
    } catch {}
  },
  /** play a looping / one-shot file from /sfx */
  play(url, { volume = 0.6, loop = false } = {}) { const a = new Audio(url); a.volume = volume; a.loop = loop; a.play().catch(() => {}); return a; },
  hasVoice(id) { return !!voiceIndex?.[id]; },
  /** speak a voice line; resolves when done (or after a reading-time estimate if no file) */
  voice(id, text = '') {
    audio.stopVoice();
    const fallback = () => new Promise((r) => setTimeout(r, Math.min(6000, 900 + text.length * 45)));
    if (!state.data.settings.suara || !voiceIndex?.[id]) return fallback();
    return new Promise((res) => {
      const a = new Audio('voice/' + voiceIndex[id]); currentVoice = a; a.volume = 0.95;
      a.onended = res; a.onerror = () => fallback().then(res);
      a.play().catch(() => fallback().then(res));
    });
  },
  stopVoice() { if (currentVoice) { currentVoice.pause(); currentVoice = null; } },
  unlock() { try { ac().resume(); } catch {} },
};
addEventListener('pointerdown', () => audio.unlock(), { once: true });
