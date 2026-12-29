// Dev-only: set a view and draw it, for checking looks. (await import('/tools/shot.js')).view([x,y,z],[tx,ty,tz],hour)
export function view(at, to, hour = 10, { settle = 30 } = {}) {
  const c = window.__ctx, p = c.player; document.querySelector('.title-screen')?.style.setProperty('display', 'none'); window.__hold = true;
  p.root.position.set(to[0], 0, to[2]); for (let i = 0; i < settle; i++) { p.avatar.update(1 / 60); c.camera.position.set(...at); c.world.update(1 / 60, hour, c); }
  c.camera.position.set(...at); c.camera.lookAt(...to); c.camera.updateMatrixWorld(); c.world.update(0, hour, c); c.renderer.render(c.scene, c.camera); return 'ok';
}
