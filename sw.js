// Keeps the browser version working offline. Newest files come first whenever there is internet.
const CACHE = 'country-map-2', APP = 'app/src/main/assets/';
const HOME = ['./', 'site/home.css', 'site/home.js', 'site/desktop.webp', 'site/phone.webp', 'site/desktop-dark.webp', 'site/phone-dark.webp'];
const FILES = [...HOME, 'map/', 'map/icon-192.png', 'index.html', 'app.css', 'web.js', 'app.js', 'old.js', 'sights.js', 'names.js', 'stamps.js', 'lib/d3-array.min.js', 'lib/d3-geo.min.js', 'lib/topojson-client.min.js', 'lib/overpass-latin-400-normal.woff2', 'lib/overpass-latin-600-normal.woff2', 'lib/overpass-latin-800-normal.woff2', 'data/countries.json', 'data/world.json', 'data/cities.json', 'data/places.json', 'data/info.json', 'data/flags.json', 'data/flags-wide.json'].map(f => f.startsWith('map/') || HOME.includes(f) ? f : APP + f);
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))) });
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('country-map-') && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
let slow = 0; // after a wait with no answer, saved files come first for a while
addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', location).href, at = u.href.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !(at === base || ['site/', APP, 'map/'].some(p => at.startsWith(base + p)))) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), saved = () => c.match(e.request, {ignoreSearch: true});
    const live = fetch(e.request.url, {cache: 'no-cache'}).then(r => { if (r.ok) c.put(at, r.clone()); return r }).catch(() => null);
    e.waitUntil(live);
    const wait = Date.now() < slow ? 0 : 3000, r = await Promise.race([live, new Promise(done => setTimeout(done, wait, 'late'))]);
    if (r === 'late') slow = Date.now() + 30000; else if (r && r.status < 500) return r;
    return await saved() || (r === 'late' ? await live : r) || Response.error();
  })());
});
