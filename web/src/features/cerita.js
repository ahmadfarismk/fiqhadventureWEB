// Cerita: "Tujuh Hari Menuju Hari Ilmu". Prologue cutscene (skippable), then seven chapters. All chapter content is data in data/cerita/bab.json,
// every line in data/cerita/voice_*.json. Objective types: event | zone | talk | tidur | kuiz. Progress: state 'cerita' {bab, step, done, selesai, prolog}.
// Red lines: villagers only idle/walk/talk/wave; mata is fixed, once per chapter, never for worship; no religious wording is written here
// (Kuiz Kampung reuses the book's quiz bank). In a shared room the story waits until the child is alone again.
import BAB from '../data/cerita/bab.json';
import vc from '../data/cerita/voice_cerita.json';
import vr from '../data/cerita/voice_roleplay.json';
import vi from '../data/cerita/voice_ibadah.json';
import { BANK } from '../data/ibadah/kuiz.js';
import { isNight } from '../data/roleplay/rumah.js';
import { shuffle, sleep } from '../data/roleplay/util.js';

const LINES = Object.fromEntries([...vc, ...vr, ...vi].map((r) => [r.id, r]));
const PRESET = { hakim: 'ustaz_hakim', aminah: 'ustazah_aminah', karim: 'pak_long', faiz: 'abang_faiz', sofia: 'kak_sofia', hamid: 'pak_hamid', bilal: 'pak_bilal' };
const RESIDENT = ['mak', 'faiz', 'karim', 'sofia', 'hakim', 'aminah']; // already stand in the world (see findNpc): talk to that one, never spawn a twin
const evName = (e) => e.replace('_', ':');

export default {
  id: 'cerita', order: 60,
  init(ctx) {
    const { ui, state, bus, clock, player, world, interact, anchors, audio } = ctx, { PLACES, POINTS } = anchors, bab = BAB.bab;
    let cur = null, busy = false, talkTo = null, own = [], handles = [], started = false;
    const st = () => { if (!state.get('cerita')) state.set('cerita', { bab: 0, step: 0, done: {}, selesai: {}, prolog: false }); return state.get('cerita'); }, save = () => state.set('cerita', st());
    const at = (a) => (Array.isArray(a) ? a : a.startsWith('door:') ? PLACES[a.slice(5)].door : POINTS[a]);
    const dlg = (scene) => (scene ? (BAB.scenes[scene] || [scene]).filter((id) => LINES[id]).map((id) => ({ who: LINES[id].who, text: LINES[id].text, voice: id })) : []);
    const look = (key) => PRESET[key] ?? key, nameOf = (key) => BAB.npcs[key]?.name ?? key;
    const say = async (...scenes) => { const l = scenes.flatMap(dlg); if (!l.length) return; clock.pause('rp:cerita'); try { await ui.dialog(l); } finally { clock.resume('rp:cerita'); } };
    const point = (p, label) => { world.marker(p); ctx.peta?.setObjective(p, label); }, unpoint = () => { world.clearMarker(); ctx.peta?.setObjective(null); };

    function cleanup() { handles.forEach((h) => interact.remove(h)); handles = []; own.forEach((n) => n.remove()); own = []; talkTo = null; }
    const running = () => !!cur || busy;

    async function begin() {
      if (ctx.net?.room || busy) return; busy = true;
      try { await ctx.kedai?.pilihJantina(); if (!st().prolog) await prolog(); } finally { busy = false; }
      const s = st(); if (s.bab < 1) { s.bab = 1; s.step = 0; save(); await startBab(1, true); } else await startBab(s.bab, false);
    }

    async function startBab(n, announce) {
      if (n > bab.length) return epilog(); const b = bab[n - 1];
      if (announce) {
        busy = true; await card(`Bab ${n}`, b.title, `${b.hari} · ${b.objectives[0].text}`); bus.emit('cerita:bab', { bab: n }); await say(...(b.mula || [])); busy = false;
      }
      next();
    }

    /** chapter title across the screen; needs no tap */
    async function card(small, big, sub, ms = 2600) {
      const c = ui.el('div', 'bab-card', `<div><small>${ui.esc(small)}</small><h1>${ui.esc(big)}</h1><p>${ui.esc(sub)}</p></div>`); document.getElementById('ui').appendChild(c);
      let done; const p = new Promise((r) => { done = r; }); c.onclick = done; setTimeout(done, ms); audio.sfx('kad'); await p; c.classList.add('out'); setTimeout(() => c.remove(), 450);
    }

    function next() {
      cleanup(); if (ctx.net?.room) return;
      const s = st(), b = bab[s.bab - 1], objs = b.objectives; let i = s.step; while (i < objs.length && (s.done[`${b.id}_${objs[i].id}`] || sebahagian(objs[i]))) i++;
      s.step = i; save(); if (i >= objs.length) return babSelesai();
      cur = objs[i]; const p = at(cur.at); tunjuk(); bus.emit('cerita:objektif', { bab: b.id, id: cur.id });
      ({ zone, talk, tidur, kuiz })[cur.type]?.(p);
    }

    /** the objective chip, marker and map pin of the step in hand (also used to put them back after a prayer notice) */
    function tunjuk() { if (!cur) return; ui.objective(cur.type === 'tidur' && !isNight(clock.hour) ? 'Main dan solat di kampung. Rehat di katil, atau tidur selepas 21:30' : cur.text); point(at(cur.at), cur.text); }
    /** an objective marked `bahagian` needs only one finished part of its lesson */
    const sebahagian = (o) => !!o.bahagian && o.match.lessonId.some((id) => { const r = state.get('kelas')?.[id]; return r?.done || r?.b?.some(Boolean); });
    bus.on('state:kelas', () => { if (!ctx.net?.room && cur && !busy && sebahagian(cur)) complete(); });
    // no prayer opens until the story has taught wuduk (chapter 1, first step)
    clock.quiet = () => { const s = state.get('cerita'); return !ctx.net?.room && (!s || (!s.epilog && s.bab <= 1 && !s.done?.['1_wuduk'])); };

    async function complete(scene = true) {
      if (!cur || busy) return; const o = cur, s = st(); cur = null; busy = true;
      s.done[`${bab[s.bab - 1].id}_${o.id}`] = true; save(); unpoint(); ui.objective(''); audio.sfx('betul');
      // events fire from inside a lesson or shift: wait for its last panel to close before talking
      while (ui.modalOpen || player.frozen) await sleep(200);
      if (scene) await say(o.scene_done); busy = false; next();
    }

    const matches = (o, ev, d) => o.type === 'event' && evName(o.event) === ev && Object.entries(o.match || {}).every(([k, v]) => v.includes(String(d?.[k] ?? '')));
    function onEvent(ev, d) {
      if (ctx.net?.room) return; // a room has its own days: nothing done there moves the story
      if (cur && !busy && matches(cur, ev, d)) { complete(); return; }
      const s = st(), b = bab[s.bab - 1]; if (!b) return; // done ahead of time: remember it so next() skips it
      for (const o of b.objectives) if (o !== cur && matches(o, ev, d)) { s.done[`${b.id}_${o.id}`] = true; save(); }
    }
    for (const ev of new Set(bab.flatMap((b) => b.objectives.filter((o) => o.type === 'event').map((o) => evName(o.event))))) bus.on(ev, (d) => onEvent(ev, d));

    async function babSelesai() {
      const s = st(), n = s.bab, b = bab[n - 1];
      if (!s.selesai[n]) { s.selesai[n] = true; save(); state.addMata(b.mata, 'cerita'); ui.toast(`Bab ${n} selesai! +${b.mata} mata`, 'gold'); world.fx?.confetti?.(player.position); }
      bus.emit('cerita:selesai', { bab: n });
      if (n >= bab.length) { bus.emit('cerita:tamat'); return epilog(); }
      s.bab = n + 1; s.step = 0; save(); await startBab(n + 1, true); // the sleep already moved the clock to the next morning
    }
    async function epilog() { ui.objective(''); unpoint(); const s = st(); if (s.epilog) return; s.epilog = true; save(); await card('Tamat', BAB.epilog.title, BAB.epilog.text, 6000); bus.emit('cerita:tamat'); }

    // ---- objective types
    function zone(p) { const id = 'cerita-zon'; handles.push(id); interact.zone({ id, at: p, radius: cur.radius ?? 4, onEnter: () => complete() }); }
    function findNpc(key, p) {
      if (RESIDENT.includes(key)) { const w = nameOf(key).toLowerCase(), r = world.npcs?.().find((n) => n.name?.toLowerCase() === w && Math.hypot(n.root.position.x - p[0], n.root.position.z - p[1]) < 8); if (r) return r; }
      const n = world.npc({ id: 'cerita-' + key, name: nameOf(key), at: [p[0] + 1.5, p[1]], look: { preset: look(key) } }); own.push(n); return n;
    }
    function talk(p) {
      const o = cur, n = talkTo = findNpc(o.npc, p), id = 'cerita-cakap'; handles.push(id);
      interact.add({ id, priority: 1, at: [n.root.position.x, n.root.position.z], radius: Math.max(3, Math.hypot(n.root.position.x - p[0], n.root.position.z - p[1]) + 1.5), label: `Bercakap dengan ${nameOf(o.npc)}`, onUse: async () => {
        player.faceTowards(n.root.position.x, n.root.position.z); n.lookAt(player.position.x, player.position.z); n.pose = 'talk'; await say(o.lines); n.pose = null; complete();
      } });
    }
    function tidur(p) {
      const o = cur, id = 'cerita-tidur'; handles.push(id);
      interact.add({ id, priority: 1, at: p, radius: 3, label: 'Tidur', onUse: async () => { const night = isNight(clock.hour); if (night) await say(o.lines); await ctx.rumah.tidur(); if (night) complete(false); } });
    }
    bus.on('rumah:tidur', () => { if (cur?.type === 'tidur' && !busy) setTimeout(() => complete(false), 1200); }); // slept from the house panel instead
    function kuiz(p) {
      const id = 'cerita-kuiz'; handles.push(id);
      interact.add({ id, priority: 1, at: p, radius: 4, label: 'Masuk Kuiz Kampung', onUse: async () => {
        const pool = shuffle(Object.values(BANK).flatMap((b) => b.mcq || [])).slice(0, 3); let ok = 0; clock.pause('kuiz');
        for (const [i, q] of pool.entries()) {
          const opts = shuffle([q[1], q[2], q[3]]), k = await ui.choice(`Kuiz Kampung · Soalan ${i + 1} / 3`, q[0], opts);
          if (opts[k] === q[1]) { ok++; audio.sfx('betul'); ui.toast('Betul! Pandainya kamu.', 'sah'); } else { audio.sfx('salah'); ui.toast(`Tak apa. Jawapan: ${q[1]}`, 'batal', 3600); }
          await sleep(900);
        }
        clock.resume('kuiz'); ui.toast(`Kuiz Kampung: ${ok} / 3 betul`, 'gold'); complete();
      } });
    }

    // ---- prologue: Mak and the child walk home at dusk, friends wave from the road
    async function prolog() {
      let skip = false; world.labels(false); const root = document.getElementById('ui'), bars = ui.el('div', 'letterbox', '<i></i><i></i>'), sk = ui.button('Langkau', () => { skip = true; player.stopWalk(); mak?.stop(); ui.skipDialog(); }, { kind: 'ghost' });
      bars.appendChild(sk); root.appendChild(bars); requestAnimationFrame(() => bars.classList.add('in'));
      const wait = async (s) => { for (let t = 0; t < s * 10 && !skip; t++) await sleep(100); }, line = async (sc) => { if (!skip) await say(sc); };
      const d = PLACES.rumahSaya.door, home = world.getNpc?.('mak'); let mak = null;
      clock.pause('cerita'); clock.set(18.83, 1); player.freeze(); ui.hud(false); await ui.fade(true, 250);
      try {
        player.teleport(d[0] - 13, d[1] - 9.5, Math.PI / 2); if (home) home.hidden = true;
        mak = world.npc({ id: 'cerita-mak', name: 'Mak', at: [d[0] - 13, d[1] - 8.1], face: Math.PI / 2, look: { preset: 'mak' }, speed: 2.4 });
        if (!skip) {
          player.cameraFocus({ x: d[0] + 2, y: 2, z: d[1] - 3 }, 15, 0.3, Math.PI * 1.1); player.snap(); await ui.fade(false, 1100); await wait(1.6);
          player.cameraFocus(player.root, 5.5, 0.24, Math.PI * 1.12);
          for (const [x, z] of [[0, -8.5], [0, -1.6]]) if (!skip) await Promise.all([player.walkTo(d[0] + x, d[1] + z, 2.4), mak.walkTo(d[0] + x + 1.3, d[1] + z + (z < -5 ? 1.2 : 0), 2.4)]);
          mak.lookAt(player.position.x, player.position.z); player.faceTowards(mak.root.position.x, mak.root.position.z); player.cameraFocus({ x: d[0] + 0.6, y: 0.9, z: d[1] - 1.6 }, 3, 0.4, Math.PI * 0.86); mak.pose = 'talk';
        }
        if (!skip) { audio.hold('azan', ''); audio.sfx('azan_chime'); await line('prolog'); audio.release('azan'); } // sound only: nobody prays on screen
        mak.pose = null;
        if (!skip) {
          const a = world.npc({ id: 'cerita-aisyah', name: 'Aisyah', at: [d[0] - 3, d[1] - 8.5], look: { preset: 'aisyah' }, face: 0 }), h = world.npc({ id: 'cerita-hafiz', name: 'Hafiz', at: [d[0] - 1.2, d[1] - 8.7], look: { preset: 'hafiz' }, face: 0 });
          own.push(a, h); a.pose = h.pose = 'wave'; player.faceTowards(d[0] - 2, d[1] - 9); player.cameraFocus({ x: d[0] - 2.1, y: 1, z: d[1] - 8.6 }, 4.6, 0.12, 0.25); await wait(0.8); await line('kawan'); await wait(0.4);
        }
        await ui.fade(true, 500);
      } finally {
        world.labels(true); audio.release('azan'); cleanup(); mak?.remove(); if (home) home.hidden = false; player.cameraRelease(); player.stopWalk(); player.teleport(...POINTS.rumahKatil, Math.PI); clock.set(6.0, 1); clock.resume('cerita'); bars.remove(); ui.hud(true); player.unfreeze();
      }
      st().prolog = true; save(); await ui.fade(false, 800);
    }

    // shared room: the story steps aside, and goes on when the child is alone again
    bus.on('net:joined', () => { cur = null; cleanup(); ui.objective(''); unpoint(); }); bus.on('net:alone', () => { if (started && !running()) begin(); });
    bus.on('game:start', () => { started = true; begin(); });
    ctx.cerita = { get running() { return !ctx.net?.room && !st().epilog && !(Object.keys(st().selesai).length >= bab.length); }, skip: () => complete(false), get cur() { return cur; }, tunjuk };
  },
};
