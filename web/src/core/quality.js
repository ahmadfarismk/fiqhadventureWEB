// Keeps the frame rate steady: lowers the render resolution when frames run long, raises it again when there is room to spare.
// Changes are rare and stepped, because every change reallocates the canvas.
const STEPS = [0.55, 0.65, 0.75, 0.85, 1, 1.25, 1.5];
export function createQuality(renderer, resize) {
  const cap = Math.min(devicePixelRatio || 1, 1.5); let max = STEPS.findLastIndex((s) => s <= cap + 0.01), i = Math.min(max, 4), acc = 0, n = 0, slow = 0, good = 0, wait = 2;
  const apply = () => { renderer.setPixelRatio(Math.min(STEPS[i], cap)); resize(); }; apply();
  let pace = 1 / 60, before = 0; // pace: the frame time this browser really aims for (Energy Saver and unfocused windows are held at 30 fps)
  return {
    get ratio() { return renderer.getPixelRatio(); }, get pace() { return pace; },
    frame(dt) {
      if (document.hidden || dt > 0.2) return; if (wait > 0) { wait -= dt; return; }
      acc += dt; n++; if (dt > pace * 1.35) slow++; if (acc < 1.5) return;
      const mean = acc / n, bad = slow / n; good = bad < 0.04 ? good + 1 : 0; acc = n = slow = 0;
      if (before) { const was = before; before = 0; if (mean > was * 0.92) { pace = mean; i++; apply(); wait = 1; good = 0; return; } max = Math.min(max, i + 1); } // fewer pixels did not help: the browser is the limit, so give the sharpness back
      if (mean < pace * 0.8) pace = Math.max(1 / 60, mean);
      if (bad > 0.3 && i > 0) { before = mean; i--; apply(); wait = 1; good = 0; } else if (good >= 6 && i < max) { i++; apply(); wait = 1; good = 0; }
    },
  };
}
