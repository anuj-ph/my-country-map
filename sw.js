// Keeps the website's home page and web app working offline. Newest files come first whenever there is internet.
// The links and the name below are filled in by tests/hash.mjs
const CACHE = 'country-map-f58bbf84', APP = 'app/src/main/assets/';
const HOME = ['./', 'site/home.css?ea574e62', 'site/home.js?9cedd78d', 'site/desktop.webp', 'site/phone.webp', 'site/desktop-dark.webp', 'site/phone-dark.webp', 'site/google-play.png', 'site/app-store.svg', 'site/web-app.svg', 'site/globe.json?bac3f16a', 'map/', 'map/icon-192.png'];
const FILES = [...HOME, ...['index.html', 'app.css?483c6261', 'web.js?2e79348d', 'app.js?b82dfc79', 'old.js?4a5ea614', 'names.js?a666f56b', 'travel.js?47312712', 'city.js?6865c5ab', 'sights.js?9f36c50a', 'film.js?79cf1543', 'atlas.js?1280081f', 'snaps.js?286a7278', 'trips.js?8a55af67', 'stamps.js?e406693d', 'medals.js?c7987885', 'lib/d3-array.min.js?468f7b9e', 'lib/d3-geo.min.js?1ea4c960', 'lib/topojson-client.min.js?25cd02ae', 'lib/overpass-latin-400-normal.woff2', 'lib/overpass-latin-600-normal.woff2', 'lib/overpass-latin-800-normal.woff2', 'lib/flags.woff2', 'data/countries.json?5320c263', 'data/world.json?49f82dcc', 'data/cities.json?7f779c85', 'data/places.json?d0041884', 'data/info.json?2d4f8cff', 'data/flags.json?5e779354', 'data/flags-wide.json?fcd91fca', 'data/travel.json?1618f786', 'data/cityinfo.json?81ace6cf', 'data/guide.json?ecf41fc2', 'LICENSES.txt'].map(f => APP + f)];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'no-cache'}))))) });
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('country-map-') && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
let slow = 0; // after a wait with no answer, saved files come first for a while
addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', location).href, coded = /^\?[0-9a-f]{8}$/.test(u.search);
  const at = {[base + 'index.html']: base, [base + 'map']: base + 'map/', [base + 'map/index.html']: base + 'map/'}[u.href.split(/[?#]/)[0]] || u.href.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !(at === base || ['site/', APP, 'map/'].some(p => at.startsWith(base + p)))) return;
  // Map tiles, roads and railways are kept once a trip has used them. They change only with a new name here
  if (at.startsWith(base + APP + 'globe/')) return e.respondWith((async () => { const c = await caches.open('globe-1'), hit = await c.match(at); if (hit) return hit; const r = await fetch(at); if (r.ok) e.waitUntil(c.put(at, r.clone())); return r })());
  e.respondWith((async () => {
    // A coded link is that exact file, so a saved one is always right
    const c = await caches.open(CACHE), key = coded ? u.href : at, hit = coded && await c.match(key); if (hit) return hit;
    const live = fetch(e.request.url, {cache: 'no-cache'}).then(r => { if (r.ok) c.put(key, r.clone()); return r }).catch(() => null);
    e.waitUntil(live);
    const wait = Date.now() < slow ? 0 : 3000, r = await Promise.race([live, new Promise(done => setTimeout(done, wait, 'late'))]);
    if (r === 'late') slow = Date.now() + 30000; else if (r?.ok) return r;
    return await c.match(key) || (r === 'late' ? await live : r) || await c.match(at, {ignoreSearch: true}) || Response.error();
  })());
});
