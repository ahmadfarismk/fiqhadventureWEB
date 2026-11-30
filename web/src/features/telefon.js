// Telefon: the phone overlay. Other features add apps with ctx.telefon.register({id,label,icon,open}).
// Dock button bottomRight + key P. Tapping an app closes the phone and runs app.open().
import './telefon.css';
import { modal, closeOf } from '../data/roleplay/util.js';

export default {
  id: 'telefon', order: 5,
  init(ctx) {
    const { ui } = ctx, apps = [];
    let isOpen = false;
    const t = {
      register(a) { const i = apps.findIndex((x) => x.id === a.id); if (i >= 0) apps[i] = a; else apps.push(a); },
      get apps() { return apps; },
      close() { document.querySelector('.rp-phone')?.closest('.panel')?.close(null); },
      async open() {
        if (isOpen || ui.modalOpen) return;
        isOpen = true;
        const body = ui.el('div', 'rp-phone');
        body.appendChild(ui.el('div', 'rp-phone-bar', `<span>${ctx.clock.hari} · ${ctx.clock.label()}</span><span>🪙 ${ctx.state.get('wang')}</span>`));
        const grid = ui.el('div', 'rp-grid'); body.appendChild(grid);
        for (const a of apps) {
          const b = ui.el('button', 'rp-app', `${a.icon ? `<img src="${a.icon}" alt="">` : `<div class="rp-app-emoji">${a.emoji || '📱'}</div>`}<span>${ui.esc(a.label)}</span>`);
          b.onclick = () => { ctx.audio.sfx('klik'); closeOf(b, a.id); };
          grid.appendChild(b);
        }
        let chosen;
        try { chosen = await modal(ctx, { title: '📱 Telefon', body, buttons: [], closable: true, cls: 'rp-phone-panel' }); } finally { isOpen = false; }
        const app = apps.find((x) => x.id === chosen);
        if (app) { try { await app.open(); } catch (e) { console.error('[telefon app]', app.id, e); } }
      },
    };
    ctx.telefon = t;

    const b = ui.el('button', 'dock-btn rp-dock', '<div class="rp-dock-ico">📱</div><span>Telefon</span>');
    b.onclick = () => { ctx.audio.sfx('klik'); t.open(); };
    ui.slot('bottomRight').appendChild(b);
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyP' || e.repeat) return;
      if (isOpen) t.close(); else if (!document.querySelector('.title-screen')) t.open();
    });
  },
};
