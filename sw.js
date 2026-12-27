// Keeps the website's home page and web app working offline. Newest files come first whenever there is internet.
// The links and the name below are filled in by tests/hash.mjs
const CACHE = 'country-map-163262d2', APP = 'app/src/main/assets/';
const HOME = ['./', 'site/home.css?f640df43', 'site/home.js?40d6fd2a', 'site/desktop.webp', 'site/phone.webp', 'site/desktop-dark.webp', 'site/phone-dark.webp', 'site/google-play.png', 'map/', 'map/icon-192.png'];
const FILES = [...HOME, ...['index.html', 'app.css?1f12c213', 'web.js?a03d0dec', 'app.js?be8999df', 'old.js?4a5ea614', 'names.js?a666f56b', 'sights.js?9f36c50a', 'stamps.js?e406693d', 'lib/d3-array.min.js', 'lib/d3-geo.min.js', 'lib/topojson-client.min.js', 'lib/overpass-latin-400-normal.woff2', 'lib/overpass-latin-600-normal.woff2', 'lib/overpass-latin-800-normal.woff2', 'lib/flags.woff2', 'data/countries.json', 'data/world.json', 'data/cities.json', 'data/places.json', 'data/info.json', 'data/flags.json', 'data/flags-wide.json', 'LICENSES.txt'].map(f => APP + f)];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'no-cache'}))))) });
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('country-map-') && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
let slow = 0; // after a wait with no answer, saved files come first for a while
addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', location).href, at = u.href.split(/[?#]/)[0], coded = /^\?[0-9a-f]{8}$/.test(u.search);
  if (e.request.method !== 'GET' || !(at === base || ['site/', APP, 'map/'].some(p => at.startsWith(base + p)))) return;
  e.respondWith((async () => {
    // A coded link is only ever answered with that exact file, unless there is no internet at all
    const c = await caches.open(CACHE), key = coded ? u.href : at, live = fetch(e.request.url, {cache: 'no-cache'}).then(r => { if (r.ok) c.put(key, r.clone()); return r }).catch(() => null);
    e.waitUntil(live);
    const wait = Date.now() < slow ? 0 : 3000, r = await Promise.race([live, new Promise(done => setTimeout(done, wait, 'late'))]);
    if (r === 'late') slow = Date.now() + 30000; else if (r && r.status < 500) return r;
    return await c.match(key) || (r === 'late' ? await live : r) || await c.match(at, {ignoreSearch: true}) || Response.error();
  })());
});
