// Peta: minimap (top-right, north-up, tap to open) + full map app. Drawn from world/anchors.js.
// The Roblox game had NO fast-travel (PetaConfig is only places + a picture), so neither does this.
import './telefon.css';
import { modal } from '../data/roleplay/util.js';

// letter + colour per place (PetaConfig.TEMPAT huruf/warna, extended to the web map's places)
const MARK = {
  masjid: ['M', '#2E8B57'], wuduk: ['W', '#3A8FC7'], sekolah: ['S', '#D89B2B'], perpustakaan: ['B', '#804CA0'],
  kedai: ['K', '#C0392B'], padang: ['P', '#6FA83A'], surau: ['U', '#186A72'], rumahSaya: ['R', '#E0A03C'],
  balai: ['J', '#8A6A43'], kedaiRuncit: ['C', '#C86E28'],
};

const ABOVE = new Set(['wuduk', 'sekolah']);

export default {
  id: 'peta', order: 10,
  init(ctx) {
    const { ui, anchors, player, state, bus } = ctx;
    const { PLACES, RUMAH, ROADS, MAP } = anchors;
    let objective = null;   // { at:[x,z], label }
    const peta = { setObjective(at, label) { objective = at ? { at, label } : null; }, get objective() { return objective; }, pin: null, open };
    ctx.peta = peta;

    function draw(cv, { cx, cz, radius, labels }) {
      const S = cv.width, g = cv.getContext('2d'), s = S / (2 * radius);
      const px = (x, z) => [(x - cx) * s + S / 2, (z - cz) * s + S / 2];
      g.fillStyle = '#8bc769'; g.fillRect(0, 0, S, S);
      g.lineCap = 'round';
      // water (tasik) first, then roads
      const t = PLACES.tasik; if (t) { const [x, y] = px(...t.c); g.fillStyle = '#5fb3e6'; g.beginPath(); g.ellipse(x, y, t.size[0] / 2 * s, t.size[1] / 2 * s, 0, 0, 7); g.fill(); }
      for (const [x1, z1, x2, z2, w] of ROADS) {
        const a = px(x1, z1), b = px(x2, z2);
        g.strokeStyle = '#d8ccb0'; g.lineWidth = Math.max(2, w * s); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      }
      const fs = Math.round(S * (labels ? 0.034 : 0.075));
      for (const [id, p] of Object.entries(PLACES)) {
        if (id === 'tasik') continue;
        const [x, y] = px(...p.c), w = p.size[0] * s, h = p.size[1] * s, m = MARK[id] || ['•', '#666'];
        g.fillStyle = id === 'padang' ? '#a8d86a' : '#f4efe4'; g.strokeStyle = m[1]; g.lineWidth = Math.max(2, s * 0.5);
        g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 4); g.fill(); g.stroke();
        if (labels || radius < 60) {
          g.fillStyle = m[1]; g.font = `900 ${fs}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m[0], x, y);
        }
        if (labels) { g.fillStyle = '#0E1A33'; g.font = `800 ${Math.round(S * 0.026)}px sans-serif`; g.fillText(p.label, x, ABOVE.has(id) ? y - h / 2 - S * 0.018 : y + h / 2 + S * 0.022); }   // above: keeps neighbours' labels apart
      }
      const mine = state.get('rumah');
      for (const r of RUMAH) {
        const [x, y] = px(...r.c), q = 10 * s, own = r.id === mine;
        g.fillStyle = own ? '#E0A03C' : '#e9dcc4'; g.strokeStyle = own ? '#a8752a' : '#b49a74'; g.lineWidth = 1.5;
        g.fillRect(x - q / 2, y - q * 0.4, q, q * 0.8); g.strokeRect(x - q / 2, y - q * 0.4, q, q * 0.8);
      }
      // objective marker (clamped to the edge when off-map)
      const target = peta.pin ?? objective;
      if (target) {
        let [x, y] = px(...target.at); const e = S * 0.06;
        
        x = Math.min(S - e, Math.max(e, x)); y = Math.min(S - e, Math.max(e, y));
        const pulse = 1 + 0.2 * Math.sin(performance.now() / 250), r = S * 0.04 * pulse;
        g.fillStyle = '#E0A03C'; g.strokeStyle = '#0E1A33'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill(); g.stroke();
      }
      for (const f of ctx.net?.peers?.values() ?? []) if (f.x != null) { const [fx, fy] = px(f.x, f.z); g.fillStyle = '#804CA0'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(fx, fy, S * (labels ? 0.014 : 0.035), 0, 7); g.fill(); g.stroke(); }
      // player arrow
      const [x, y] = px(player.position.x, player.position.z), a = player.root.rotation.y, r = S * (labels ? 0.03 : 0.07);
      g.save(); g.translate(x, y); g.rotate(Math.PI - a);
      g.fillStyle = '#186A72'; g.strokeStyle = '#fff'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.8, r * 0.8); g.lineTo(0, r * 0.4); g.lineTo(-r * 0.8, r * 0.8); g.closePath(); g.fill(); g.stroke(); g.restore();
    }

    // minimap
    const mini = ui.el('canvas', 'rp-mini'); mini.width = mini.height = 300;
    mini.title = 'Peta'; mini.onclick = () => { ctx.audio.sfx('klik'); open(); };
    ui.slot('topRight').appendChild(mini);
    let acc = 0;
    peta.update = (dt) => { acc += dt; if (acc < 0.1) return; acc = 0; if (!document.querySelector('.title-screen')) draw(mini, { cx: player.position.x, cz: player.position.z, radius: 45 }); };

    async function open() {
      if (ui.modalOpen && !ui.host) return;
      const body = ui.el('div', '');
      const cv = ui.el('canvas', 'rp-bigmap'); cv.width = cv.height = 800; body.appendChild(cv);
      const leg = ui.el('div', 'rp-legend'); body.appendChild(leg);
      leg.innerHTML = `<span>Anak panah teal = kamu.</span><span>Berlian emas = tempat yang kamu nak pergi.</span><span>Rumah emas = Rumah Saya.</span>${ctx.net?.room ? '<span>Bulatan ungu = kawan.</span>' : ''}<span><b>Tekan satu tempat untuk ditunjukkan jalan.</b></span>`;
      cv.style.cursor = 'pointer'; cv.onclick = (e) => {
        const r = cv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width * 2 - 1) * MAP.half, z = ((e.clientY - r.top) / r.height * 2 - 1) * MAP.half; let best = null, bd = 16;
        for (const p of [...Object.values(PLACES).map((q) => ({ at: q.door ?? q.c, c: q.c, label: q.label })), ...RUMAH.map((q) => ({ at: q.door ?? q.c, c: q.c, label: q.id === state.get('rumah') ? 'Rumah Saya' : 'Rumah' }))]) { const d = Math.hypot(p.c[0] - x, p.c[1] - z); if (d < bd) { bd = d; best = p; } }
        if (!best) return; ctx.audio.sfx('klik'); const same = peta.pin && peta.pin.at[0] === best.at[0] && peta.pin.at[1] === best.at[1]; peta.pin = same ? null : { at: best.at, label: best.label }; ui.toast(same ? 'Tanda dibuang.' : `${best.label} ditanda. Ikut anak panah emas di jalan.`, 'gold');
      };
      if (objective?.label) body.appendChild(ui.el('div', 'rp-note', ui.esc(objective.label)));
      let raf = 0; const loop = () => { draw(cv, { cx: 0, cz: 0, radius: MAP.half, labels: true }); raf = requestAnimationFrame(loop); }; loop();
      try { await modal(ctx, { title: 'Peta Kampung', body, buttons: [{ label: 'Tutup', value: true, kind: 'ghost' }], wide: true }); } finally { cancelAnimationFrame(raf); }
    }
    ctx.telefon?.register({ id: 'peta', label: 'Peta', icon: 'img/app_peta.webp', open });
    addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat && ctx.started && !ui.modalOpen && !document.querySelector('.title-screen')) open(); });
  },
  update(dt, ctx) { ctx.peta?.update?.(dt); },
};
