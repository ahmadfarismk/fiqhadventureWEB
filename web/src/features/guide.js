// Guide: first-time guidance (GuideConfig/GuideService, no linear story). New save -> pick watak, Mak greets at Rumah Saya,
// then an objective chain: walk -> wuduk -> solat -> KAFA class -> a job -> buy clothes. Steps tick off from bus events in ANY order.
// Marks flags only; pays nothing (rewards stay with work/learning).
import '../features/telefon.css';
import { say } from '../data/roleplay/util.js';
import { LINES } from '../data/roleplay/lines.js';

export default {
  id: 'guide', order: 40,
  init(ctx) {
    const { ui, state, bus, anchors, player, audio } = ctx, { PLACES, POINTS } = anchors;
    const STEPS = [
      { id: 'jalan', label: 'Berjalan sekeliling dengan W A S D / joystick', voice: 'guide.jalan', at: null },
      { id: 'wuduk', label: 'Ambil wuduk di Tempat Wuduk (bila azan)', voice: 'guide.wuduk', at: PLACES.wuduk.door },
      { id: 'solat', label: 'Solat di masjid bila masuk waktu', voice: 'guide.solat', at: PLACES.masjid.door },
      { id: 'kelas', label: 'Masuk kelas di Sekolah KAFA', voice: 'guide.kelas', at: PLACES.sekolah.door },
      { id: 'kerja', label: 'Cari kerja di Papan Kerja, Balai Raya', voice: 'guide.kerja', at: POINTS.balaiPapan },
      { id: 'kedai', label: 'Beli pakaian di Kedai Baju', voice: 'guide.kedai', at: PLACES.kedai.door },
    ];
    const done = (id) => { const f = state.get('firstDone'); return !!f[id] || (id === 'kerja' && ['kerja_sapu', 'kerja_pustaka', 'kerja_baju'].some((k) => f[k])); };
    const on = () => state.get('settings').panduan !== false;
    let started = false, origin = null, lastStep = null;

    function refresh() {
      if (!started || !state.get('firstDone').intro) return;
      const step = on() ? STEPS.find((s) => !done(s.id)) : null;
      if (!step) {
        ui.objective(null); ctx.world.clearMarker?.(); ctx.peta?.setObjective(null);
        if (on() && !state.get('firstDone').semua) { state.update('firstDone', (f) => { f.semua = true; }); say(ctx, ['mak.done1', 'mak.done2']); }
        lastStep = null; return;
      }
      ui.objective(step.label);
      if (step.at) { ctx.world.marker?.(step.at); ctx.peta?.setObjective(step.at, step.label); } else { ctx.world.clearMarker?.(); ctx.peta?.setObjective(null); }
      if (lastStep && lastStep !== step.id && !ui.modalOpen) audio.voice(step.voice, LINES[step.voice].text);   // Mak says the next step
      lastStep = step.id;
    }
    const mark = (id) => { if (!state.get('firstDone')[id]) state.update('firstDone', (f) => { f[id] = true; }); };
    bus.on('wuduk:sah', () => mark('wuduk'));
    bus.on('solat:selesai', () => mark('solat'));
    bus.on('kelas:selesai', () => mark('kelas'));
    bus.on('kedai:beli', () => mark('kedai'));
    bus.on('kerja:selesai', () => mark('kerja'));
    bus.on('state:firstDone', refresh);
    bus.on('tetapan:panduan', refresh);
    bus.on('waktu:azan', refresh);

    async function begin() {
      started = true; origin = [player.position.x, player.position.z];
      await ctx.kedai?.pilihJantina();
      if (!state.get('firstDone').intro) {
        const [mx, mz] = [POINTS.spawn[0] + 3.5, POINTS.spawn[1] + 2.4]; player.faceTowards(mx, mz);
        await say(ctx, ['mak.intro1', 'mak.intro2', 'mak.intro3']);
        state.update('firstDone', (f) => { f.intro = true; });
      }
      refresh();
    }
    bus.on('game:start', begin);
    ctx.guide = { refresh, steps: STEPS, restart() { state.update('firstDone', (f) => { delete f.intro; delete f.semua; }); begin(); } };
  },
  update(dt, ctx) {
    // "walk" step: ticks once the child has actually moved ~5 m from where they started
    const g = ctx.guide; if (!g || ctx.state.get('firstDone').jalan || !ctx.state.get('firstDone').intro) return;
    const o = ctx.anchors.POINTS.spawn, p = ctx.player.position;
    if (Math.hypot(p.x - o[0], p.z - o[1]) > 5) ctx.state.update('firstDone', (f) => { f.jalan = true; });
  },
};
