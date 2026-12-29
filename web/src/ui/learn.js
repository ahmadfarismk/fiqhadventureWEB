// Shared bits for lessons, quizzes and drills: the teacher's spoken reactions and drag-a-card-to-a-place (tapping always works too).
// texts match the recordings reaksi.betul.1-4 / reaksi.cuba.1-3
const BETUL = ['Betul! Bagus, teruskan.', 'Tepat sekali! Kamu pandai.', 'Hebat! Ingatan kamu kuat.', 'Ya, betul! Syabas.'], CUBA = ['Hampir! Cuba fikir sekali lagi.', 'Tidak apa-apa. Cuba lagi, ya.', 'Belum lagi. Baca soalan perlahan-lahan.'];
let n = 0;
/** says one of the recorded reactions and returns its text; a wrong answer is only ever encouraged */
export function react(ctx, ok) { const l = ok ? BETUL : CUBA, i = n++ % l.length; ctx.audio.voice(`reaksi.${ok ? 'betul' : 'cuba'}.${i + 1}`, l[i]); return l[i]; }
/** drag `card` onto one of targets(); drop(target). onTap fires when it was pressed without moving. */
export function dragTo(card, targets, drop, onTap) {
  card.style.touchAction = 'none'; let id = null, x0, y0, moved, over = null;
  const find = (e) => targets().find((t) => { const r = t.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; });
  card.onpointerdown = (e) => { if (id !== null) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; moved = false; card.setPointerCapture(id); card.classList.add('lift'); };
  card.onpointermove = (e) => { if (e.pointerId !== id) return; const dx = e.clientX - x0, dy = e.clientY - y0; if (Math.hypot(dx, dy) > 6) moved = true; card.style.transform = `translate(${dx}px,${dy}px) rotate(1.5deg)`; const t = find(e); if (t !== over) { over?.classList.remove('over'); t?.classList.add('over'); over = t; } };
  card.onpointerup = card.onpointercancel = (e) => { if (e.pointerId !== id) return; id = null; card.classList.remove('lift'); card.style.transform = ''; const t = over ?? null; over?.classList.remove('over'); over = null; if (e.type === 'pointercancel') return; if (!moved) onTap?.(); else if (t) drop(t); };
}
