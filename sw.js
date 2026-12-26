// Keeps the browser version working offline. Newest files come first whenever there is internet.
const CACHE = 'country-map-1', APP = 'app/src/main/assets/';
const FILES = ['map/', 'map/icon-192.png', 'index.html', 'app.css', 'web.js', 'app.js', 'old.js', 'sights.js', 'stamps.js', 'lib/d3-array.min.js', 'lib/d3-geo.min.js', 'lib/topojson-client.min.js', 'lib/overpass-latin-400-normal.woff2', 'lib/overpass-latin-600-normal.woff2', 'lib/overpass-latin-800-normal.woff2', 'data/countries.json', 'data/world.json', 'data/cities.json', 'data/places.json', 'data/info.json', 'data/flags.json', 'data/flags-wide.json'].map(f => f.startsWith('map/') ? f : APP + f);
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))) });
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('country-map-') && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', location).href;
  if (e.request.method !== 'GET' || !(u.href.startsWith(base + APP) || u.href.startsWith(base + 'map/'))) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(e.request.url, {cache: 'no-cache'}); if (r.ok) c.put(e.request, r.clone()); return r }
    catch { return await c.match(e.request, {ignoreSearch: true}) || Response.error() }
  })());
});
