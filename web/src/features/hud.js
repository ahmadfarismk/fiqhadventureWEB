// Base HUD: clock + day chip, next-prayer chip, Syiling + mata chips, title screen. (orchestrator-owned)
export default {
  id: 'hud', order: 0,
  init({ ui, bus, state, clock, audio }) {
    const clk = ui.el('div', 'chip teal'); ui.slot('topLeft').appendChild(clk);
    const nxt = ui.el('div', 'chip'); ui.slot('topLeft').appendChild(nxt);
    const wang = ui.el('div', 'chip gold'); ui.slot('topRight').appendChild(wang);
    const mata = ui.el('div', 'chip'); ui.slot('topRight').appendChild(mata);
    const draw = () => {
      clk.textContent = `${clock.hari} · Hari ${clock.day} · ${clock.label()}`;
      let w = clock.openWindow();
      if (w && state.get('solat')?.[clock.day]?.[w.waktu.id]) w = null; // already prayed: stop the countdown
      nxt.innerHTML = w ? `🕌 Waktu ${w.waktu.label} — ${Math.ceil(w.remaining)}s` : `Seterusnya: ${clock.next().label}`;
      nxt.style.background = w ? 'var(--lamp)' : ''; nxt.style.color = w ? 'var(--navy)' : '';
    };
    bus.on('clock:minute', draw); setInterval(draw, 500); draw();
    const money = () => { wang.textContent = `🪙 ${state.get('wang')} Syiling`; mata.textContent = `⭐ ${state.get('mata')} mata`; };
    bus.on('state:wang', money); bus.on('state:mata', money); money();

    // Title screen (also unlocks audio on first tap)
    const t = ui.el('div', 'title-screen', `
      <div class="title-card">
        <img class="title-cover" src="img/cover.png" onerror="this.remove()" alt="">
        <h1>Fiqh Adventure</h1><div class="title-sub">Dunia UPKK</div>
        <p class="small">Berdasarkan buku <b>UPKK Itu Mudah: Skor 9A — Ibadah</b></p>
      </div>`);
    const go = ui.button('▶ Main', async () => { audio.unlock(); t.classList.add('out'); setTimeout(() => t.remove(), 500); bus.emit('game:start'); }, { kind: 'gold' });
    t.querySelector('.title-card').appendChild(go);
    t.querySelector('.title-card').appendChild(ui.el('p', 'small', 'WASD / anak panah untuk berjalan · Shift lari · E untuk berinteraksi · seret untuk pusing kamera'));
    document.getElementById('ui').appendChild(t);
  },
};
