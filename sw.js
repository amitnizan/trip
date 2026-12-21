/* Keeps the site itself on the phone so it opens without internet. Always prefers the network, so updates show at once. */
const C = 'trip-app-1';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'icon-180.png', 'manifest.json']))); });
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  const font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.host);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !font)) return;
  e.respondWith(caches.open(C).then(async c => {
    try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch (err) { const hit = await c.match(e.request) || await c.match(e.request, {ignoreSearch: true}) || (e.request.mode === 'navigate' && await c.match('./')); if (hit) return hit; throw err; }
  }));
});
