// Dev-only: what does each part of the scene cost? Times a fixed view with parts switched off. (await import('/tools/cost.js')).cost()
export async function cost({ n = 50, w = 1280, h = 720, hour = 10 } = {}) {
  const c = window.__ctx, { renderer: r, scene, camera } = c, gl = r.getContext(), px = new Uint8Array(4); r.setPixelRatio(1); r.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  for (let i = 0; i < 60; i++) { c.player.update(1 / 60); c.world.update(1 / 60, hour, c); }
  const time = async (f) => { const a = []; for (let i = 0; i < n; i++) { const t = performance.now(); f(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - t); } await new Promise((q) => setTimeout(q)); return +a.sort((x, y) => x - y)[n >> 1].toFixed(2); };
  const draw = () => r.render(scene, camera), out = { all: await time(draw) };
  const groups = { grass: [c.world.ground.grass], ground: [c.world.ground.ground], skinned: [], instanced: [], lines: [], transparent: [], static: [] };
  scene.traverse((o) => { if (o.isSkinnedMesh) groups.skinned.push(o); else if (o.isInstancedMesh) groups.instanced.push(o); else if (o.isMesh && o.material.transparent) groups.transparent.push(o); else if (o.isMesh && !groups.grass.includes(o) && !groups.ground.includes(o)) groups.static.push(o); });
  for (const [k, l] of Object.entries(groups)) { const was = l.map((o) => o.visible); l.forEach((o) => { o.visible = false; }); out['-' + k] = await time(draw); l.forEach((o, i) => { o.visible = was[i]; }); }
  const sm = r.shadowMap.enabled; c.world.sky.sun.castShadow = false; for (let i = 0; i < 3; i++) draw(); out['-shadowSample'] = await time(draw); c.world.sky.sun.castShadow = sm;
  for (let i = 0; i < 3; i++) draw(); out.shadowRedraw = await time(() => { c.world.sky.sun.shadow.needsUpdate = true; draw(); });
  r.setSize(w / 4, h / 4, false); out.tiny = await time(draw); r.setSize(w, h, false); out.empty = await time(() => { gl.clear(gl.COLOR_BUFFER_BIT); });
  out.playerUpd = await time(() => c.player.update(1 / 60)); out.worldUpd = await time(() => c.world.update(1 / 60, hour, c)); out.all2 = await time(draw); return out;
}
