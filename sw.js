/* Keeps the site itself on the phone so it opens without internet.
   Prefers the network, so updates show at once; if the network is dead or very slow (airport wifi), uses the saved copy.
   Changed the version in index.html (?v=)? Change V here to the same number. */
const V = '11', C = 'trip-app-' + V;
const SHELL = ['./', `style.css?v=${V}`, `config.js?v=${V}`, `info.js?v=${V}`, `app.js?v=${V}`, 'manifest.json', 'icon.svg', 'icon-180.png',
  'fonts/heebo-hebrew-wght-normal.woff2', 'fonts/heebo-latin-wght-normal.woff2', 'img/japan.svg', 'img/thailand.svg'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'}))))); });
/* only old copies of the site are removed. saved tickets live in "trip-files" and are never touched */
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('trip-app-') && k !== C).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(C), hit = await c.match(q);
    const net = fetch(q).then(r => { if (r.ok) e.waitUntil(c.put(q, r.clone())); return r; });
    net.catch(() => {});
    try { return await (hit ? Promise.race([net, new Promise((_, no) => setTimeout(no, 3000))]) : net); }
    catch (err) {
      const old = hit || await c.match(q, {ignoreSearch: true}) || (q.mode === 'navigate' && await c.match('./'));
      if (old) return old;
      throw err;
    }
  })());
});
