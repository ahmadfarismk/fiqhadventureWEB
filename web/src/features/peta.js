// Peta: minimap (top-right, north-up, tap to open) + full map app. The ground is a picture of the real village taken once from straight above
// (ui/thumb.js dariAtas), with a badge for every place in world/anchors.js. The Roblox game had NO fast-travel, so neither does this.
import './telefon.css';
import { modal } from '../data/roleplay/util.js';
import { ikon, ikonImg } from '../ui/ikon.js';
import { dariAtas } from '../ui/thumb.js';

// badge glyph + colour per place, the most looked-for first (a crowded map keeps the first names)
const MARK = {
  rumahSaya: ['rumah', '#B0603C'], masjid: ['masjid', '#1F7A44'], sekolah: ['sekolah', '#A8622E'], wuduk: ['titis', '#2F79AE'], perpustakaan: ['kamus', '#6A4A94'], kedai: ['baju', '#A3423F'],
  balai: ['kerja', '#8A5A33'], padang: ['bola', '#4E7F2C'], surau: ['masjid', '#186A72'], kedaiRuncit: ['kedai', '#A8622E'], tasik: ['ombak', '#2F79AE'],
};
const GLYPH = Object.fromEntries(Object.entries(MARK).map(([id, m]) => [id, ikonImg(m[0])])), HOME = ikonImg('rumah');
const ABOVE = new Set(['wuduk', 'sekolah', 'perpustakaan']);   // name above the badge: keeps neighbours apart

export default {
  id: 'peta', order: 10,
  init(ctx) {
    const { ui, anchors, player, state } = ctx;
    const { PLACES, RUMAH, ROADS, MAP } = anchors;
    let objective = null, tanah = null;   // { at:[x,z], label }, the picture of the ground
    const peta = { setObjective(at, label) { objective = at ? { at, label } : null; }, get objective() { return objective; }, pin: null, open, lukis() { try { tanah = dariAtas(ctx.renderer, ctx.scene, MAP.half, 1024); } catch (e) { console.error('[peta]', e); } } };
    ctx.peta = peta;

    /** u = size of one screen pixel on the canvas */
    function draw(cv, { cx, cz, radius, big, u }) {
      const S = cv.width, g = cv.getContext('2d'), s = S / (2 * radius), px = (x, z) => [(x - cx) * s + S / 2, (z - cz) * s + S / 2], inside = (x, y, m = 0) => x > -m && y > -m && x < S + m && y < S + m;
      g.fillStyle = '#8bc769'; g.fillRect(0, 0, S, S); g.lineCap = 'round'; g.lineJoin = 'round';
      if (tanah) { const k = tanah.width / MAP.size; g.imageSmoothingQuality = 'high'; g.drawImage(tanah, (cx - radius + MAP.half) * k, (cz - radius + MAP.half) * k, 2 * radius * k, 2 * radius * k, 0, 0, S, S); g.fillStyle = 'rgba(244,239,228,.2)'; g.fillRect(0, 0, S, S); } // a little paler than the world, so the badges stand out
      else for (const [x1, z1, x2, z2, w] of ROADS) { g.strokeStyle = '#d8ccb0'; g.lineWidth = Math.max(2, w * s); g.beginPath(); g.moveTo(...px(x1, z1)); g.lineTo(...px(x2, z2)); g.stroke(); }
      // the way to go, along the roads
      const way = ctx.kompas?.path, target = peta.pin ?? objective;
      if (target && way?.length > 1) { g.beginPath(); way.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...px(...p))); for (const [c, w] of [['#0E1A33', 7], ['#ffd25e', 4]]) { g.strokeStyle = c; g.lineWidth = w * u; g.stroke(); } }
      const badge = (x, y, r, colour, img, ring = '#F4EFE4') => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = colour; g.fill(); g.lineWidth = 2.5 * u; g.strokeStyle = ring; g.stroke(); if (img?.complete && img.naturalWidth) g.drawImage(img, x - r * 0.72, y - r * 0.72, r * 1.44, r * 1.44); };
      const mine = state.get('rumah'), R = (big ? 13 : 11) * u; for (const h of RUMAH) { const [x, y] = px(...h.c); if (inside(x, y, R)) badge(x, y, h.id === mine ? R : R * 0.72, h.id === mine ? '#B0603C' : '#6b5a46', HOME, h.id === mine ? '#ffd25e' : '#F4EFE4'); }
      const taken = [], free = (b) => !taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
      for (const id of Object.keys(MARK)) { const [x, y] = px(...PLACES[id].c); if (big) taken.push([x - R, y - R, x + R, y + R]); if (inside(x, y, R)) badge(x, y, R, MARK[id][1], GLYPH[id]); }
      if (big) { // names, where there is room for them
        g.font = `800 ${13 * u}px Nunito, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (const id of Object.keys(MARK)) { const p = PLACES[id], [x0, y0] = px(...p.c), w = g.measureText(p.label).width + 12 * u, x = Math.max(w / 2 + 4 * u, Math.min(S - w / 2 - 4 * u, x0)); for (const up of ABOVE.has(id) ? [-1, 1] : [1, -1]) { const y = y0 + up * (R + 12 * u), b = [x - w / 2, y - 9 * u, x + w / 2, y + 9 * u]; if (!free(b)) continue; taken.push(b); g.fillStyle = 'rgba(14,26,51,.86)'; g.beginPath(); g.roundRect(b[0], b[1], w, 18 * u, 6 * u); g.fill(); g.fillStyle = '#F4EFE4'; g.fillText(p.label, x, y + u); break; } }
      }
      if (target) { // gold diamond, held at the edge when it is off the map
        let [x, y] = px(...target.at); const e = 14 * u; x = Math.min(S - e, Math.max(e, x)); y = Math.min(S - e, Math.max(e, y)); const r = (10 + 1.6 * Math.sin(performance.now() / 250)) * u;
        g.fillStyle = '#E0A03C'; g.strokeStyle = '#0E1A33'; g.lineWidth = 2.5 * u; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill(); g.stroke();
      }
      for (const f of ctx.net?.peers?.values() ?? []) if (f.x != null) { const [fx, fy] = px(f.x, f.z); g.fillStyle = '#804CA0'; g.strokeStyle = '#fff'; g.lineWidth = 2 * u; g.beginPath(); g.arc(fx, fy, 6 * u, 0, 7); g.fill(); g.stroke(); }
      const [x, y] = px(player.position.x, player.position.z), r = 11 * u; // the child
      g.save(); g.translate(x, y); g.fillStyle = 'rgba(244,239,228,.38)'; g.beginPath(); g.arc(0, 0, r * 1.5, 0, 7); g.fill(); g.rotate(Math.PI - player.root.rotation.y); g.fillStyle = '#186A72'; g.strokeStyle = '#fff'; g.lineWidth = 2.5 * u; g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.8, r * 0.8); g.lineTo(0, r * 0.4); g.lineTo(-r * 0.8, r * 0.8); g.closePath(); g.fill(); g.stroke(); g.restore();
    }

    // minimap
    const bingkai = ui.el('button', 'hd rp-mini-b'), mini = ui.el('canvas', 'rp-mini'); mini.width = mini.height = 280; bingkai.append(mini); bingkai.setAttribute('aria-label', 'Peta'); bingkai.dataset.tip = ctx.input.isTouch ? '' : 'Peta (M)';
    bingkai.onclick = () => { bingkai.blur(); ctx.audio.sfx('klik'); open(); }; ui.slot('topRight').appendChild(bingkai);
    let acc = 0;
    peta.update = (dt) => { acc += dt; if (acc < 0.1) return; acc = 0; if (ui.hudShown && !document.querySelector('.title-screen')) draw(mini, { cx: player.position.x, cz: player.position.z, radius: 42, u: 2 }); };

    async function open() {
      if (ui.modalOpen && !ui.host) return;
      const body = ui.el('div', 'pt'), kiri = ui.el('div', 'pt-peta'), cv = ui.el('canvas', 'rp-bigmap'), list = ui.el('div', 'pt-senarai'); kiri.appendChild(cv); body.append(kiri, list);
      kiri.appendChild(ui.el('div', 'rp-legend', `<span><i class="k"></i>Kamu</span><span><i class="t"></i>Tempat dituju</span>${ctx.net?.room ? '<span><i class="f"></i>Kawan</span>' : ''}`));
      const same = (p) => peta.pin && peta.pin.at[0] === p.at[0] && peta.pin.at[1] === p.at[1], mine = state.get('rumah');
      const all = [...Object.keys(MARK).map((id) => ({ id, at: PLACES[id].door ?? PLACES[id].c, c: PLACES[id].c, label: PLACES[id].label })), ...RUMAH.map((q) => ({ id: q.id, at: q.door ?? q.c, c: q.c, label: q.id === mine ? 'Rumah Saya' : 'Rumah' }))];
      function choose(p) { ctx.audio.sfx('klik'); const off = same(p); peta.pin = off ? null : { at: p.at, label: p.label }; ui.toast(off ? 'Tanda dibuang.' : `${p.label} ditanda. Ikut anak panah emas di jalan.`, 'gold'); senarai(); }
      function senarai() {
        const y = list.scrollTop; list.innerHTML = `<p class="lead">Pilih tempat. Kami tunjuk jalan.</p>`;
        for (const p of all.filter((q) => MARK[q.id] || q.id === mine)) { const b = ui.el('button', 'pt-tempat' + (same(p) ? ' on' : ''), `<span class="ap" style="--ap:${MARK[p.id]?.[1] ?? '#B0603C'}">${ikon(MARK[p.id]?.[0] ?? 'rumah')}</span><b>${ui.esc(p.label)}</b><small>${Math.round(Math.hypot(p.at[0] - player.position.x, p.at[1] - player.position.z))} m</small>`); b.setAttribute('aria-pressed', !!same(p)); b.onclick = () => choose(p); list.appendChild(b); } list.scrollTop = y;
      }
      senarai();
      cv.onclick = (e) => {
        const r = cv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width * 2 - 1) * MAP.half, z = ((e.clientY - r.top) / r.height * 2 - 1) * MAP.half; let best = null, bd = Math.max(16, 22 / r.width * MAP.size);
        for (const p of all) { const d = Math.hypot(p.c[0] - x, p.c[1] - z); if (d < bd) { bd = d; best = p; } } if (best) choose(best);
      };
      let raf = 0; const loop = () => { const w = cv.offsetWidth, k = Math.min(2, devicePixelRatio || 1); if (w && Math.abs(cv.width - w * k) > 2) cv.width = cv.height = Math.round(w * k); if (w) draw(cv, { cx: 0, cz: 0, radius: MAP.half, big: true, u: cv.width / w }); raf = requestAnimationFrame(loop); }; loop();
      try { await modal(ctx, { title: 'Peta Kampung', body, buttons: [], wide: true, cls: 'pt-panel' }); } finally { cancelAnimationFrame(raf); }
    }
    ctx.telefon?.register({ id: 'peta', label: 'Peta', icon: 'img/app_peta.webp', open });
    addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat && ctx.started && !ui.modalOpen && !document.querySelector('.title-screen')) open(); });
  },
  update(dt, ctx) { ctx.peta?.update?.(dt); },
};
