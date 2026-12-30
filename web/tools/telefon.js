// Dev-only phone layout checker: const t = await import('/tools/telefon.js'); t.cek()
//   t.sentuh()     after resizing wider than 767 px (load narrow first, so the joystick exists): keep the touch CSS and input.isTouch
//   t.takuk(47)    pretend a notch: env(safe-area-inset-*) becomes px in every style sheet, and cek() lists what sits inside it
let notch = 0;
const gaya = (f) => document.querySelectorAll('style').forEach((s) => { const n = f(s.textContent); if (n !== s.textContent) s.textContent = n; });
export function sentuh() { window.__ctx.input.isTouch = true; gaya((c) => c.replaceAll('(pointer: coarse)', '(min-width: 1px)').replaceAll('(pointer: fine)', '(max-width: 1px)')); }
export function takuk(px = 47) { notch = px; gaya((c) => c.replace(/env\(safe-area-inset-(left|right|bottom)\)/g, (_, k) => (k === 'bottom' ? 21 : px) + 'px')); }

const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 0;
const name = (e) => (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : e.tagName.toLowerCase()) + ' "' + (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 24) + '"';
const box = (r) => [r.left, r.top, r.right, r.bottom].map(Math.round).join(',');
const scroller = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll/.test(s.overflowY + s.overflowX) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) return p; } return null; };
// boxes that must never sit on each other
const BLOK = '.joy-base,.t-run,.t-jump,.prompt,.objective,.slot-topLeft,.slot-topRight,.slot-bottomRight,.rp-mini,.toast,.dialog,.panel,.rp-hud,.bj-kad,.rm-bar,.kz-papan,.kz-lab,.kz-bawah,.wz-top,.wz-hint,.wz-niat,.wz-mark span,.sl-hint,.sl-veil-card,.mg-score,.mg-tip,.mg-btn,.mg-power,.pc,.pc-bar,.ck em,.ck-say,.mg-top .btn,.letterbox .btn,.kp b';

export function cek() {
  const W = innerWidth, H = innerHeight, out = { size: `${W}x${H}`, kecil: [], tertutup: [], luar: [], teks: [], potong: [], tindih: [], takuk: [] };
  const all = [...document.body.querySelectorAll('*')].filter((e) => !e.closest('#load,#rotate') && seen(e));
  const modal = document.querySelector('.modal-back:not(.gone)');
  for (const e of all) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), tap = e.matches('button,[role=button],.choice-btn,.drag'), own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (modal && !modal.contains(e) && !e.closest('.toasts,.fk')) continue;   // behind a panel: dimmed on purpose
    if (s.pointerEvents === 'none' && tap) continue;
    const sc = scroller(e);
    if ((tap || own) && !sc && (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)) out.luar.push(name(e) + ' ' + box(r));
    if (own && parseFloat(s.fontSize) > 0 && parseFloat(s.fontSize) < 13) out.teks.push(name(e) + ' ' + s.fontSize);
    if (own && /hidden|clip/.test(s.overflow) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2)) out.potong.push(name(e) + ` ${e.scrollWidth}x${e.scrollHeight} in ${e.clientWidth}x${e.clientHeight}`);
    if (notch && (tap || own) && (r.left < notch - 1 || r.right > W - notch + 1)) out.takuk.push(name(e) + ' ' + box(r));
    if (!tap) continue;
    if (window.__ctx.input.isTouch && (r.width < 43.5 || r.height < 43.5) && !e.closest('.ck')) out.kecil.push(name(e) + ` ${Math.round(r.width)}x${Math.round(r.height)}`);
    let [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    if (sc) { const v = sc.getBoundingClientRect(); if (y < v.top || y > v.bottom || x < v.left || x > v.right) continue; }   // scrolled away: reachable by scrolling
    const hit = document.elementFromPoint(Math.min(W - 1, Math.max(0, x)), Math.min(H - 1, Math.max(0, y)));
    if (hit && hit !== e && !e.contains(hit) && !hit.contains(e)) out.tertutup.push(name(e) + ' under ' + name(hit));
  }
  const b = [...document.querySelectorAll(BLOK)].filter((e) => seen(e) && (!modal || modal.contains(e) || e.matches('.toast')));
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
    if (b[i].contains(b[j]) || b[j].contains(b[i])) continue;
    const p = b[i].getBoundingClientRect(), q = b[j].getBoundingClientRect(), w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (w > 3 && h > 3) out.tindih.push(`${name(b[i])} x ${name(b[j])} ${Math.round(w)}x${Math.round(h)}`);
  }
  for (const k in out) if (Array.isArray(out[k])) { if (!out[k].length) delete out[k]; else out[k] = [...new Set(out[k])].slice(0, 12); }
  return out;
}
/** no transitions, so a hidden pane shows the finished layout */
export function diam() { document.head.append(Object.assign(document.createElement('style'), { textContent: '*, *::before, *::after { transition: none !important; animation-duration: .001s !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; }' })); }
/** after a reload: start the game at an hour, no transitions, and put lihat(fn, ms) on window */
export async function mula(h = 10) {
  diam(); const i = await import('/tools/ibadah.js'); await i.siap(h);
  window.lihat = async (f, ms = 900) => { await f?.(); await new Promise((r) => setTimeout(r, ms)); return JSON.stringify(cek()); };
}
/** tries the style.css / kelas.css media-query patch from the report: the <=700 px rules apply to portrait heights only */
export function tampal() { gaya((c) => c.replace(/@media \(max-width: 700px\) \{(\s*(?:\.slot-topLeft|#ui \.slot-topCenter))/g, '@media (max-width: 700px) and (min-height: 521px) {$1')); }
