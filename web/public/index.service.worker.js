// The old Godot game registered a worker at this address that kept serving its cached copy. This one clears it and removes itself, so returning players get the new game.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('Fiqh Adventure: -sw-cache-')) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) await c.navigate(c.url).catch(() => {});
})()));
