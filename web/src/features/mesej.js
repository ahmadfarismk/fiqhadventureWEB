// Mesej: chats with the village friends (every line on both sides comes from data/foto.js) and photos from friends in a shared room.
import { KAWAN, BALAS_FOTO, BALAS_TEMPAT, JAWAB, JAWAB_MAK, MAK_BALAS, KHABAR } from '../data/foto.js';
import { modal, closeOf } from '../data/roleplay/util.js';
const KEEP = 24, COL = ['#e85d8a', '#2c6bd6', '#8a4fd3', '#f08a24', '#1f8a8a', '#c9524a'];

export default {
  id: 'mesej', order: 47,
  init(ctx) {
    const { ui, state, clock, bus, audio, telefon } = ctx, { el, esc } = ui, typing = new Set(), bilik = []; let view = null, turn = 0;
    const all = () => state.get('mesej') ?? {}, name = (id) => KAWAN.find((k) => k[0] === id)?.[1] ?? '', unread = (id) => (all()[id] ?? []).filter((m) => !m.s && !m.b).length;
    function push(id, m) { const d = { ...all() }; d[id] = [...(d[id] ?? []), { j: clock.label(), d: clock.day, ...m }].slice(-KEEP); state.set('mesej', d); view?.(id); telefon.tanda(); }
    const quiet = () => !ui.hudShown || ctx.mainan?.active || document.querySelector('.kb-ov, .bl-ov, .letterbox');
    function terima(id, t) { typing.delete(id); push(id, { t }); if (view?.id === id) { audio.sfx('mesej'); return; } if (!quiet()) { audio.sfx('mesej'); ui.toast(`${name(id)}: ${t}`, 'info', 3600); } }
    function balas(id, t) { setTimeout(() => { typing.add(id); view?.(id); }, 900); setTimeout(() => terima(id, t), 2600 + (turn++ % 3) * 500); }
    function kirimFoto(id, f) { push(id, { s: 1, f: f.id }); const L = BALAS_FOTO[id], n = (all()[id] ?? []).length; balas(id, n % 3 === 2 && f.t !== 'Kampung' ? BALAS_TEMPAT.replace('{t}', f.t) : L[n % L.length]); }
    /** a friend's face, or their first letter */
    const muka = (n, i) => { const f = ui.potret(n); return `<div class="ms-muka" style="background:${COL[i % 6]}">${f ? `<img src="${f[0]}" alt="">` : n[0]}</div>`; };
    const gambar = (f) => { const p = ctx.kamera?.cari(f); return p ? `<img src="${p.src}" alt="Gambar kamu">` : 'Gambar ini telah dipadam.'; };

    async function sembang(id) {
      const body = el('div', 'ms'), mak = id === 'mak'; let stay = true;
      const draw = (who) => { if (who !== id) return; const L = all()[id] ?? []; if (L.some((m) => !m.s && !m.b)) { const d = { ...all() }; d[id] = L.map((m) => (m.s ? m : { ...m, b: 1 })); state.set('mesej', d); telefon.tanda(); } let day = 0; body.innerHTML = L.length ? '' : ''; if (!L.length) body.appendChild(ui.kosong('mesej', 'Belum ada mesej. Hantar sesuatu!')); for (const m of L) { if (m.d !== day) { day = m.d; body.appendChild(el('div', 'hari', `Hari ${day}`)); } body.appendChild(el('p', m.s ? 'aku' : '', `${m.f ? gambar(m.f) : esc(m.t)}<small>${m.j}${m.s ? ' ' + ui.ikon('tanda') : ''}</small>`)); } if (typing.has(id)) body.appendChild(el('p', 'taip', 'sedang menaip'));
        const row = el('div', 'ms-jawab'), add = (t, f) => { const b = el('button', '', t); b.onclick = () => { audio.sfx('hantar'); f(b); }; row.appendChild(b); }; add(ui.ikon('kamera') + ' Kamera', (b) => { stay = false; closeOf(b, 'kamera'); }); if (mak) JAWAB_MAK.forEach((t, i) => add(t, () => { push(id, { s: 1, t }); balas(id, MAK_BALAS[i]); })); else JAWAB.forEach(([t, r]) => add(t, () => { push(id, { s: 1, t }); balas(id, r[turn % r.length]); })); body.appendChild(row); requestAnimationFrame(() => { const p = body.parentElement; if (p) p.scrollTop = 1e6; }); };
      view = Object.assign(draw, { id }); draw(id); const r = await modal(ctx, { title: name(id), body, buttons: [] }); view = null; void stay; return r;
    }
    async function open() {
      for (;;) {
        const body = el('div', 'rp-list'); if (bilik.length) { const b = el('button', 'rp-row', `<div class="ms-muka" style="background:#186A72">${ui.ikon('kawan')}</div><div class="rp-grow"><div class="rp-name">Gambar dari bilik</div><div class="rp-sub">${esc(bilik[0].n)}</div></div>`); b.onclick = () => closeOf(b, '#bilik'); body.appendChild(b); }
        KAWAN.map(([id, n], i) => ({ id, n, i, L: all()[id] ?? [] })).sort((a, b) => unread(b.id) - unread(a.id) || b.L.length - a.L.length).forEach(({ id, n, i, L }) => { const m = L.at(-1), u = unread(id), b = el('button', 'rp-row', `${muka(n, i)}<div class="rp-grow"><div class="rp-name">${n}</div><div class="rp-sub ms-akhir">${m ? (m.s ? 'Kamu: ' : '') + (m.f ? ui.ikon('kamera') + ' Gambar' : esc(m.t)) : 'Mula berbual'}</div></div>${u ? `<div class="ms-baru">${u}</div>` : ''}`); b.onclick = () => { audio.sfx('klik'); closeOf(b, id); }; body.appendChild(b); });
        const id = await modal(ctx, { title: 'Mesej', body, buttons: [] }); if (!id) return;
        if (id === '#bilik') { await modal(ctx, { title: 'Gambar dari bilik', body: `<div class="ms">${bilik.map((f) => `<p>${esc(f.n)}<img src="${f.src}" alt="Gambar ${esc(f.n)}" style="width:200px"><small>${f.j}</small></p>`).reverse().join('')}</div>`, buttons: [] }); continue; }
        if (await sembang(id) === 'kamera') { setTimeout(() => ctx.kamera.open(), 450); return; }
      }
    }
    // a friend writes every few hours of the game day
    bus.on('clock:minute', () => { if (!ctx.started || clock.hour < 8.5 || clock.hour > 20 || quiet() || ui.modalOpen) return; const k = state.get('khabar') ?? { n: 0, at: clock.day * 24 + clock.hour - 2.5 }, t = clock.day * 24 + clock.hour; if (!state.get('khabar')) state.set('khabar', k); if (k.n >= KHABAR.length || t - k.at < 3) return; state.set('khabar', { n: k.n + 1, at: t }); terima(...KHABAR[k.n]); });
    bus.on('net:foto', ({ from, data }) => { const p = ctx.net?.peers?.get(from); if (!p || ctx.net.muted?.(from)) return; try { bilik.unshift({ n: p.name, src: ctx.kamera.lukis(data, p.look), j: clock.label() }); bilik.length = Math.min(bilik.length, 8); } catch (e) { return console.error('[foto kawan]', e); } if (!quiet()) { audio.sfx('mesej'); ui.toast(`${p.name} hantar gambar! Buka Mesej.`, 'gold', 3600); } });
    ctx.mesej = { muka, kirimFoto, terima, open, unread: () => KAWAN.reduce((n, [id]) => n + unread(id), 0), bilik }; telefon.register({ id: 'mesej', label: 'Mesej', pokok: true, badge: () => ctx.mesej.unread(), open }); bus.on('game:start', () => telefon.tanda());
  },
};
