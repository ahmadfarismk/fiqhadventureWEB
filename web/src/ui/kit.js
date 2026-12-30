// UI kit: the only place DOM widgets are styled/built. Brand book: teal 186A72, navy 0E1A33,
// lamp gold E0A03C, sah green 2C8F5F, batal grey-blue 7A879B (NEVER red for wrong answers), cream F4EFE4.
// Type scale is four sizes only: 22 / 16 / 16 bold / 13.
// Red line 4: no <input type=text>/<textarea> anywhere. Red line 5: Arabic only via ui.arab() images.
import './style.css';
import { input } from '../core/input.js';
import { audio } from '../core/audio.js';
import { bus } from '../core/bus.js';
import { ikon, adaIkon, appIkon } from './ikon.js';

let root, slots = {}, modalDepth = 0, cut = null, hudOn = true, inDialog = false, toastBox, objEl;
const TOAST = { info: 'maklumat', sah: 'tanda', gold: 'bintang', batal: 'maklumat' };

export const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const ui = {
  el, esc, ikon,
  /** (name) -> [rest, talking, blink] picture addresses of a speaker, or null. Set by features/hud.js, which knows the villagers */
  potret: null,
  mount(r) {
    root = r;
    for (const s of ['topLeft', 'topCenter', 'topRight', 'left', 'right', 'bottomLeft', 'bottomCenter', 'bottomRight']) root.appendChild(slots[s] = el('div', 'slot slot-' + s));
    toastBox = el('div', 'toasts'); root.appendChild(toastBox);
    objEl = el('button', 'objective hidden'); slots.topCenter.appendChild(objEl);
  },
  slot(name) { return slots[name]; },
  /** where panels are shown: null = over the game, or the phone's screen while one of its apps runs (features/telefon.js) */
  host: null, hostValue: null, onHostValue: null,
  get modalOpen() { return modalDepth > 0; },
  /** true when the only thing open is a dialogue box (pause may open over it) */
  get onlyDialog() { return inDialog && modalDepth === 1; },
  /** show / hide every HUD slot (cutscenes, menus) */
  hud(v) { hudOn = v; root.classList.toggle('hud-off', !v); }, get hudShown() { return hudOn; },
  /** hold gameplay input without a panel (pause menu) */
  block(v) { modalDepth += v ? 1 : -1; input.enabled = !modalDepth; if (modalDepth === (v ? 1 : 0)) bus.emit('ui:modal', v); },
  /** Esc closes the top panel when it may be closed */
  escape() { const p = [...root.querySelectorAll('.modal-back:not(.gone) .panel')].at(-1); if (p?.closable) p.close(null); },

  button(label, onClick, { kind = 'primary', icon } = {}) {
    const b = el('button', 'btn btn-' + kind, (icon ? (adaIkon(icon) ? ikon(icon) : `<img class="ico" src="${icon}" alt="">`) : '') + `<span>${label}</span>`);
    b.addEventListener('click', (e) => { audio.sfx('klik'); onClick?.(e); });
    return b;
  },

  toast(text, kind = 'info', ms = 2600) {
    const t = el('div', 'toast toast-' + kind, `${ikon(TOAST[kind] ?? 'maklumat')}<span>${esc(text)}</span>`); t.setAttribute('role', 'status'); toastBox.appendChild(t);
    const live = [...toastBox.children].filter((x) => !x.classList.contains('out')); if (live.length > 3) live[0].classList.add('out'); // never a wall of messages
    setTimeout(() => t.classList.add('out'), ms); setTimeout(() => t.remove(), ms + 300);
  },

  onObjective(fn) { objEl.onclick = () => { objEl.blur(); audio.sfx('klik'); fn(); }; },
  objective(text) {
    if (!text) { objEl.classList.add('hidden'); return; }
    const same = objEl.textContent === text && !objEl.classList.contains('hidden'); if (same) return;
    objEl.innerHTML = `<span class="dot">${ikon('bendera')}</span><span class="t">${esc(text)}</span>`; objEl.classList.remove('hidden', 'pop'); void objEl.offsetWidth; objEl.classList.add('pop');
  },

  /** Modal panel. body: html string or Node. buttons: [{label, value, kind}] -> resolves value. */
  panel({ title, body = '', image, buttons = [{ label: 'OK', value: true }], closable = true, wide = false, cls = '' } = {}) {
    return new Promise((resolve) => {
      modalDepth++; input.enabled = false; bus.emit('ui:modal', true);
      const back = el('div', 'modal-back'), was = document.activeElement;
      const p = el('div', `panel ${wide ? 'wide' : ''} ${cls}`); p.tabIndex = -1; p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); if (title) p.setAttribute('aria-label', title);
      if (title) p.appendChild(el('div', 'panel-head', `<h2>${esc(title)}</h2>`));
      if (closable) { const x = el('button', 'panel-x', '✕'); x.setAttribute('aria-label', 'Tutup'); x.onclick = () => { audio.sfx('pilih'); done(null); }; p.querySelector('.panel-head')?.appendChild(x) || p.appendChild(x); }
      const content = el('div', 'panel-body');
      if (image) content.appendChild(el('img', 'panel-img')).src = image;
      if (typeof body === 'string') content.insertAdjacentHTML('beforeend', body); else if (body) content.appendChild(body);
      p.appendChild(content);
      if (buttons?.length) {
        const row = el('div', 'panel-btns');
        for (const b of buttons) row.appendChild(ui.button(b.label, () => done(b.value), { kind: b.kind || (b.primary === false ? 'ghost' : 'primary') }));
        p.appendChild(row);
      }
      const host = ui.host; back.appendChild(p); (host ?? root).appendChild(back);
      requestAnimationFrame(() => back.classList.add('in')); p.focus({ preventScroll: true });
      p.addEventListener('keydown', (e) => { // Tab stays inside the panel
        if (e.code !== 'Tab') return; const f = [...p.querySelectorAll('button:not([disabled]), [tabindex="0"]')].filter((b) => b.offsetParent), i = f.indexOf(document.activeElement); if (!f.length) return e.preventDefault();
        if (e.shiftKey ? i <= 0 : i === f.length - 1) { f.at(e.shiftKey ? -1 : 0).focus(); e.preventDefault(); }
      });
      let closed = false;
      function done(v) {
        if (closed) return; closed = true;
        back.classList.remove('in'); back.classList.add('gone'); setTimeout(() => back.remove(), 180);
        modalDepth--; if (!modalDepth) { input.enabled = true; bus.emit('ui:modal', false); }
        if (was?.isConnected && was.closest?.('.panel, .title-screen, .tf')) was.focus({ preventScroll: true }); else document.activeElement?.blur?.(); // never back onto a HUD button: Space is for jumping
        if (host) { ui.hostValue = v; ui.onHostValue?.(v); }
        resolve(v);
      }
      p.closable = closable; p.close = done; // allow custom bodies to resolve: panelEl.close(value)
      content.closePanel = done;
    });
  },

  /** Multiple choice. Returns chosen index (or null if closed). options: strings or {text, img} */
  choice(title, prompt, options, { image, closable = false } = {}) {
    const body = el('div', 'choice');
    if (prompt) body.appendChild(el('p', 'lead', esc(prompt)));
    const list = el('div', 'choice-list' + (options.every((o) => o.img) ? ' gambar' : ''));
    let resolveIdx;
    options.forEach((o, i) => {
      const b = el('button', 'choice-btn', (o.img ? `<img src="${o.img}" alt="">` : `<span class="n">${i + 1}</span>`) + `<span>${esc(o.text ?? o)}</span>`);
      b.onclick = () => { audio.sfx('klik'); resolveIdx(i); };
      list.appendChild(b);
    });
    body.appendChild(list);
    const pr = ui.panel({ title, body, image, buttons: [], closable }), all = [...list.children];
    body.closest('.panel').addEventListener('keydown', (e) => { // 1-9 picks, arrows move
      const n = /^(Digit|Numpad)([1-9])$/.exec(e.code)?.[2]; if (n && !e.repeat) return all[n - 1]?.click();
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code]; if (d) { all[(all.indexOf(document.activeElement) + d + all.length + (d < 0 && !all.includes(document.activeElement) ? 1 : 0)) % all.length].focus(); e.preventDefault(); }
    });
    return new Promise((res) => { resolveIdx = (i) => { body.parentElement.closePanel(i); }; pr.then(res); });
  },

  /** Dialogue: lines [{who, text, voice?, face?}] - typewriter, voice, tap/E to continue. */
  async dialog(lines) {
    modalDepth++; input.enabled = false; bus.emit('ui:modal', true);
    document.activeElement?.blur?.(); const box = el('div', 'dialog'), over = inDialog; inDialog = true; root.appendChild(box); let ended = false, now = null; cut = () => { ended = true; box.onclick?.(); box.onclick?.(); };
    try {
      for (const line of lines) {
        if (ended) break; now = line;
        const muka = line.face ? [line.face] : ui.potret?.(line.who) ?? null, text = String(line.text ?? '');
        box.innerHTML = `${muka ? `<div class="dlg-face">${muka.map((u) => `<img src="${u}" alt="">`).join('')}</div>` : ''}<div class="dlg-main"><div class="dlg-who">${esc(line.who || '')}</div><div class="dlg-text"><span></span><span class="nanti"></span></div><div class="dlg-next">Teruskan ${ikon('kanan')}</div></div>`;
        const [on, off] = box.querySelector('.dlg-text').children; off.textContent = text; // the rest of the line is there but unseen, so words never jump to a new row
        let skip = false, i = 0; box.classList.add('cakap');
        const voiceDone = line.voice ? audio.voice(line.voice, text) : Promise.resolve();
        await new Promise((res) => {
          const step = () => { if (skip) i = text.length; else i++; on.textContent = text.slice(0, i); off.textContent = text.slice(i); if (i < text.length) setTimeout(step, 22); else { removeEventListener('keydown', key); res(); } };
          const sk = () => { skip = true; }, key = (e) => { if (!e.repeat && !root.querySelector('.pause') && ['KeyE', 'Space', 'Enter'].includes(e.code)) sk(); }; box.onclick = sk; addEventListener('keydown', key); step();
        });
        if (line.voice) voiceDone.then(() => { if (now === line) box.classList.remove('cakap'); }); else box.classList.remove('cakap'); // the mouth follows the voice
        if (ended) break;
        box.classList.add('ready');
        await new Promise((res) => {
          const go = () => { removeEventListener('keydown', key); box.onclick = null; res(); };
          const key = (e) => { if (!e.repeat && !root.querySelector('.pause') && ['KeyE', 'Space', 'Enter'].includes(e.code)) go(); };
          box.onclick = go; addEventListener('keydown', key);
          if (line.auto) voiceDone.then(go);
        });
        box.classList.remove('ready'); audio.stopVoice();
      }
    } finally {
      audio.stopVoice(); cut = null; inDialog = over; box.onclick = null; box.className = 'dialog-out'; setTimeout(() => box.remove(), 160); modalDepth--; if (!modalDepth) { input.enabled = true; bus.emit('ui:modal', false); }
    }
  },

  /** end the running dialogue at once ("Langkau") */
  skipDialog() { cut?.(); },

  /** Verified Arabic (book image). Missing image -> a neutral placeholder, never typed Arabic. */
  arab(key, cls = '') {
    const wrap = el('div', 'arab ' + cls);
    const img = el('img'); img.alt = 'Teks Arab (imej dari buku)'; img.src = `arab/${key}.png`;
    img.onerror = () => { wrap.innerHTML = '<div class="arab-missing">Imej teks Arab dari buku — menyusul</div>'; };
    wrap.appendChild(img); return wrap;
  },

  /** nothing here yet: a big icon and one short line */
  kosong(name, text) { return el('div', 'kosong', `${ikon(name)}<p>${esc(text)}</p>`); },

  fade(on, ms = 400) {
    let f = root.querySelector('.fade'); if (!f) { f = el('div', 'fade'); root.appendChild(f); }
    f.style.transitionDuration = ms + 'ms'; requestAnimationFrame(() => f.classList.toggle('on', on));
    return new Promise((r) => setTimeout(r, ms + 30));
  },

  /** small icon button docked in a slot (phone, map, kad...) */
  dock(slotName, { icon, label, onClick }) {
    const b = el('button', 'dock-btn', `${appIkon(/app_(\w+)\./.exec(icon)?.[1]) || `<img src="${icon}" alt="">`}<span>${esc(label)}</span>`);
    b.onclick = () => { b.blur(); audio.sfx('klik'); onClick(); };
    slots[slotName].appendChild(b); return b;
  },
};
window.__ui = ui;
