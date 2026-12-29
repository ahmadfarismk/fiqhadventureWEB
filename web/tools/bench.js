// Dev-only: walk a fixed route and time every frame with a forced GPU sync, so it also works when the tab is hidden.
// In the browser console: (await import('/tools/bench.js')).bench()
export async function bench({ frames = 360, hour = 10, w = 1280, h = 720 } = {}) {
  const c = window.__ctx, { renderer, camera, scene, player, world, input, anchors } = c, gl = renderer.getContext();
  const old = [renderer.domElement.width, renderer.domElement.height, renderer.getPixelRatio(), camera.aspect];
  renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  const [sx, sz] = anchors.POINTS.spawn; player.teleport(sx, sz, 0);
  const px = new Uint8Array(4), cpu = [], all = [], calls = [], tris = [];
  const draw = c.draw ?? (() => renderer.render(scene, camera));
  for (let i = -40; i < frames; i++) {
    const t0 = performance.now();
    input.move.x = 0; input.move.z = 1; input.run = true; input.look.dx = i < 0 ? 0 : 1.5;
    player.update(1 / 60); world.update(1 / 60, hour, c); renderer.info.autoReset = false; renderer.info.reset(); draw(1 / 60);
    const t1 = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (i >= 0) { cpu.push(t1 - t0); all.push(performance.now() - t0); calls.push(renderer.info.render.calls); tris.push(renderer.info.render.triangles); }
    if (i % 60 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  renderer.info.autoReset = true; input.move.z = 0; input.run = false; input.look.dx = 0;
  renderer.setPixelRatio(old[2]); renderer.setSize(old[0] / old[2], old[1] / old[2], false); camera.aspect = old[3]; camera.updateProjectionMatrix();
  const q = (a, p) => +[...a].sort((x, y) => x - y)[Math.floor(a.length * p)].toFixed(1);
  const slow = all.map((v, i) => [i, +v.toFixed(0), +cpu[i].toFixed(0), calls[i], Math.round(tris[i] / 1000)]).sort((a, b) => b[1] - a[1]).slice(0, 14);
  return { slow: JSON.stringify(slow), cpu50: q(cpu, .5), cpu95: q(cpu, .95), frame50: q(all, .5), frame95: q(all, .95), worst: q(all, .999), calls: q(calls, .5), callsMax: q(calls, .999), tris: q(tris, .5) };
}
