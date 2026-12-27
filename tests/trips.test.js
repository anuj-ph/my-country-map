import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

// Trips: routes, stops, photos, backups and the video file
const ASSETS = new URL('../app/src/main/assets/', import.meta.url), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', webp: 'image/webp' };
let server, browser, url;
before(async () => {
  server = createServer(async (q, a) => { const p = q.url === '/' ? 'index.html' : q.url.slice(1).split('?')[0]; try { a.setHeader('content-type', TYPES[p.split('.').pop()] ?? 'text/plain'); a.end(await readFile(new URL(p, ASSETS))) } catch { a.statusCode = 404; a.end() } }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r)); url = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
});
after(async () => { await browser?.close(); server?.close() });

const stop = (n, at, c, by, more = {}) => ({ n, at, c, id: '', pics: [], ...(by ? { by } : {}), ...more });
const PARIS = stop('Paris', [2.35, 48.86], 'FR', '', { id: 1159151613 }), LYON = stop('Lyon', [4.83, 45.76], 'FR', 'train'), file = trips => JSON.stringify({ app: 'country-map', v: 6, places: {}, towns: [], seen: [], goal: { n: 50, y: 2030, c: 'un' }, trips });
async function app(t, stored = '') {
  const cx = await browser.newContext({ viewport: { width: 400, height: 860 }, hasTouch: true, isMobile: true }), g = await cx.newPage(), errors = [], asked = []; g.setDefaultTimeout(9000); g.on('pageerror', e => errors.push(e.message));
  await g.route(u => !u.href.startsWith(url) && !u.href.startsWith('blob:'), r => { asked.push(r.request().url()); return r.abort() });
  await g.addInitScript(s => { if (!sessionStorage.on) { sessionStorage.on = 1; localStorage.hello = '1'; localStorage.sharp = 'off'; if (s) localStorage['country-map'] = s } }, stored);
  await g.addLocatorHandler(g.locator('#wnX'), () => g.click('#wnX')); // a new badge can appear at any moment
  await g.goto(url); await g.waitForFunction(() => document.querySelector('#hb')?.children.length); t.after(async () => { await cx.close(); assert.deepEqual(errors, [], 'no script errors') });
  return { g, asked, saved: () => g.evaluate(() => JSON.parse(localStorage['country-map'] || '{}')), tab: () => g.click('#nav [data-v=trips]'), add: async q => { if (!await g.isVisible('#tfd')) await g.click('#tpA'); await g.fill('#tfQ', q); await g.click('#tfR [data-f="0"]') } };
}

test('a trip is made from a search, saved, and comes back after a restart', async t => {
  const a = await app(t), g = a.g; await a.tab(); await g.click('#tNew'); assert.equal(await g.inputValue('#nwY'), String(new Date().getFullYear())); await g.fill('#nwN', 'Spring'); await g.fill('#nwY', '2019'); await g.click('#nwG'); await a.add('paris'); await a.add('lyon'); await a.add('tokyo');
  const [trip] = (await a.saved()).trips; assert.deepEqual([trip.name, trip.y], ['Spring', 2019]); assert.deepEqual(trip.stops.map(s => [s.n, s.c, s.by]), [['Paris', 'FR', undefined], ['Lyon', 'FR', 'car'], ['Tokyo', 'JP', 'plane']]);
  await g.click('#tpL [data-way="1"]'); await g.click('#tsM [data-by=train]'); await g.click('#tsX'); assert.equal((await a.saved()).trips[0].stops[1].by, 'train');
  await g.reload(); await a.tab(); await g.click('.trip'); assert.equal(await g.inputValue('#tpN'), 'Spring'); assert.equal(await g.inputValue('#tpY'), '2019'); assert.equal(await g.locator('.tstop').count(), 3); await g.fill('#tpY', '99'); await g.press('#tpY', 'Enter'); assert.equal((await a.saved()).trips[0].y, undefined, 'a year that makes no sense is left out');
});

test('stops can be moved, renamed and removed, with undo', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON, stop('Nice', [7.27, 43.7], 'FR', 'bus')] }])), g = a.g, names = async () => (await a.saved()).trips[0].stops.map(s => s.n); await a.tab(); await g.click('.trip');
  await g.click('[data-stop="2"]'); await g.click('#tsU'); assert.deepEqual(await names(), ['Paris', 'Nice', 'Lyon']); await g.fill('#tsN', 'Nice beach'); await g.press('#tsN', 'Enter'); assert.deepEqual(await names(), ['Paris', 'Nice beach', 'Lyon']);
  await g.click('#tsR'); assert.deepEqual(await names(), ['Paris', 'Lyon']); await g.click('#tU'); assert.deepEqual(await names(), ['Paris', 'Nice beach', 'Lyon']);
  await g.click('#tpZ'); await g.click('#kY'); assert.equal((await a.saved()).trips, undefined); assert.equal((await a.saved()).v, 5); assert.ok(await g.isVisible('#tNew'));
});

test('a new trip closed without stops leaves nothing behind', async t => {
  const a = await app(t); await a.tab(); await a.g.click('#tNew'); await a.g.click('#nwX'); assert.equal((await a.saved()).trips, undefined); await a.g.click('#tNew'); await a.g.click('#nwG'); await a.g.click('#tfX'); assert.equal((await a.saved()).trips, undefined); assert.equal(await a.g.isVisible('#trp'), false);
});

test('back closes one trip window at a time', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }])), g = a.g, back = () => g.evaluate(() => appBack()); await a.tab(); await g.click('.trip'); await g.click('#tpA'); await g.click('[data-pin]');
  for (const k of ['#tpn', '#tfd', '#trp']) { assert.ok(await g.isVisible(k), k); await back(); assert.equal(await g.isVisible(k), false, k) } await back(); assert.ok(await g.isVisible('#home')); assert.equal(await back(), false);
});

test('marking a trip as been adds its countries and cities once, with undo', async t => {
  const a = await app(t, file([{ id: 'a', name: '', stops: [PARIS, stop('Lagos', [3.39, 6.45], 'NG', 'plane')] }])), g = a.g; await a.tab(); await g.click('.trip'); await g.click('#tpM');
  let s = await a.saved(); assert.deepEqual(Object.keys(s.places).sort(), ['FR', 'NG']); assert.deepEqual(s.towns, [1159151613]); assert.equal(s.places.FR.y, undefined); assert.equal(await g.isVisible('#tpM'), false); await g.click('#tU'); s = await a.saved(); assert.deepEqual([s.places, s.towns, s.trips.length], [{}, [], 1]);
});

test('a backup keeps trips, and drops anything unsafe in them', async t => {
  const a = await app(t), g = a.g, bad = file([{ id: '"><img src=x>', name: '<img src=x onerror=alert(1)>'.repeat(9), stops: [stop('<b>x</b>', [2, 48], 'FR'), stop('Far', [999, 1], 'FR', 'car'), stop('Rocket', [3, 49], 'constructor', 'rocket', { pics: ['ok1', '../x', 5] }), null, 7] }, null, 'x']);
  await g.evaluate(x => { window.onBackup(x) }, bad); assert.match(await g.innerText('#kB'), /1 trip/); await g.click('#kY'); const [trip, ...more] = (await a.saved()).trips; assert.equal(more.length, 0); assert.match(trip.id, /^\w+$/); assert.equal(trip.name.length, 60);
  assert.deepEqual(trip.stops.map(s => [s.n, s.c, s.by, s.pics]), [['<b>x</b>', 'FR', undefined, []], ['Rocket', '', 'plane', ['ok1']]]); await a.tab(); assert.equal(await g.locator('#trips img').count(), 0); await g.click('.trip'); assert.equal(await g.locator('#tpL b').count(), 0);
});

test('roads, railways and sea lanes are followed, and straight lines used where there are none', async t => {
  const { g, asked } = await app(t), go = (a, b, by) => g.evaluate(async ([a, b, by]) => { const r = await Film.route(a, b, by); return [Math.round(r.km), Math.round(r.direct), r.real] }, [a, b, by]); await g.click('#nav [data-v=trips]'); await g.click('#tNew'); await g.click('#nwG'); await g.click('[data-pin]');
  const near = ([km, , real], want, why) => assert.ok(real && Math.abs(km - want) < want * .12, `${why}: ${km}`);
  near(await go([144.96, -37.81], [151.21, -33.87], 'car'), 840, 'Melbourne to Sydney by road'); near(await go([5.37, 43.3], [7.27, 43.7], 'bus'), 190, 'Marseille to Nice by road'); near(await go([-.13, 51.51], [2.35, 48.86], 'train'), 450, 'London to Paris by rail'); near(await go([72.86, 19.02], [4.48, 51.92], 'boat'), 11650, 'Mumbai to Rotterdam through Suez'); near(await go([103.85, 1.29], [100.33, 5.42], 'boat'), 690, 'Singapore to Penang around the coast');
  assert.deepEqual((await go([98.98, 18.8], [102.14, 19.88], 'boat')).slice(2), [false], 'a river trip'); assert.deepEqual((await go([-21.9, 64.15], [-18.1, 65.68], 'train')).slice(2), [false], 'Iceland has no railway'); const fly = await go([144.96, -37.81], [-122.42, 37.77], 'plane'); assert.equal(fly[0], fly[1]); assert.ok(Math.abs(fly[0] - 12640) < 60);
  assert.deepEqual(asked, [], 'nothing is fetched from the internet with the sharper map off');
});

test('photos are added to a stop, kept after a restart, and removed with it', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }])), g = a.g, pic = await readFile(new URL('../play-store/icon-512.png', import.meta.url)), kept = () => g.evaluate(() => new Promise(ok => { const q = indexedDB.open('trip-photos', 1); q.onsuccess = () => { const r = q.result.transaction('p').objectStore('p').count(); r.onsuccess = () => { ok(r.result); q.result.close() } } }));
  await a.tab(); await g.click('.trip'); await g.click('[data-stop="1"]'); await g.setInputFiles('#tsI', [{ name: 'a.png', mimeType: 'image/png', buffer: pic }, { name: 'b.png', mimeType: 'image/png', buffer: pic }]); await g.waitForFunction(() => document.querySelectorAll('#tsP img[src]').length === 2); assert.equal((await a.saved()).trips[0].stops[1].pics.length, 2); assert.equal(await kept(), 2);
  await g.setInputFiles('#tsI', [{ name: 'c.png', mimeType: 'image/png', buffer: Buffer.from('no') }]); await g.waitForFunction(() => /could not be added/.test(document.querySelector('#tT').textContent));
  await g.reload(); await a.tab(); await g.click('.trip'); await g.click('[data-stop="1"]'); await g.waitForFunction(() => document.querySelectorAll('#tsP img[src]').length === 2); await g.click('[data-off="0"]'); await g.waitForFunction(() => document.querySelectorAll('#tsP img').length === 1); assert.equal(await kept(), 1);
  await g.click('#tsX'); await g.click('#tpZ'); await g.click('#kY'); await g.waitForTimeout(200); assert.equal(await kept(), 0);
});

test('the video is a complete MP4 of the whole trip', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }])), g = a.g; await g.evaluate(() => { localStorage.speed = '4'; const was = Film.recorder; Film.recorder = async () => { const c = await was(); return c && { ...c, codec: 'avc1.42e01e', width: 180, height: 320, bitrate: 4e5 } } });
  await a.tab(); await g.click('.trip'); await g.click('#tpP'); await g.waitForSelector('#plM', { state: 'hidden' }); if (!await g.evaluate(async () => !!await Film.recorder())) return t.skip('this Chrome has no H.264'); await g.click('#plV'); await g.waitForSelector('#plG:not([hidden])', { timeout: 120000 });
  const [d] = await Promise.all([g.waitForEvent('download'), g.click('#plD')]); assert.equal(d.suggestedFilename(), 'Trip.mp4'); const f = await readFile(await d.path()), boxes = []; for (let i = 0; i < f.length; i += f.readUInt32BE(i)) boxes.push(f.toString('latin1', i + 4, i + 8)); assert.equal(boxes[0], 'ftyp'); assert.equal(boxes.at(-1), 'moov'); assert.ok(boxes.slice(1, -1).every(b => b === 'mdat'));
  const w0 = await g.context().newPage(); // the app's own page may not play video
  await w0.evaluate(b => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'video/mp4' })); document.body.append(v) }, f.toString('base64'));
  const [len, w, h] = await w0.evaluate(() => new Promise((ok, no) => { const v = document.querySelector('video'); v.onerror = () => no(Error(v.error.message)); v.onseeked = () => ok([v.duration, v.videoWidth, v.videoHeight]); v.onloadeddata = () => { v.currentTime = v.duration - .2 } })), said = (await g.innerText('#plZ')).match(/(\d+):(\d+)/); assert.deepEqual([w, h], [180, 320]); assert.ok(Math.abs(len - (said[1] * 60 + +said[2])) < 1.1, `${len}`);
});

test('marking a trip adds its year to the countries, but not a year still to come', async t => {
  const next = new Date().getFullYear() + 1, a = await app(t, file([{ id: 'a', name: '', y: 2019, stops: [PARIS] }, { id: 'b', name: '', y: next, stops: [stop('Lagos', [3.39, 6.45], 'NG')] }])), g = a.g; await a.tab(); await g.click('[data-trip=a]'); await g.click('#tpM'); await g.click('#tpX'); await g.click('[data-trip=b]'); await g.click('#tpM');
  const s = await a.saved(); assert.deepEqual([s.places.FR, s.places.NG], [{ s: 'been', y: [2019] }, { s: 'been' }]);
});

test('small and remote places are found on the device, without the internet', async t => {
  const a = await app(t), g = a.g; await a.tab(); await g.click('#tNew'); await g.click('#nwG'); await g.evaluate(() => Atlas.open());
  const first = async q => { await g.fill('#tfQ', q); return g.locator('#tfR [data-f="0"]').innerText().then(x => x.replace(/\s+/g, ' ')) };
  for (const [q, want] of [['boracay', /^🇵🇭 Boracay Island, Western Visayas/], ['papaya beach in el nido', /^🇵🇭 Papaya Beach Beach/], ['papaya beach el nido', /Papaya Beach/], ['cloud 9', /Cloud 9 .*Philippines/], ['kayangan lake', /Kayangan Lake/], ['halong bay', /H. Long Bay/], ['bombay', /Mumbai/], ['merzouga', /Merzouga .*Morocco/], ['ny alesund', /Ny-Ålesund/], ['beechey island', /Beechey Island .*Canada/], ['burj khalifa', /Burj Khalifa/], ['mount rinjani', /Mount Rinjani .*Indonesia/]]) assert.match(await first(q), want, q);
  for (const q of ['Marguerite Bay', 'Jenny Island', 'Bongrain Point', 'Stonington Island', 'Neny Island', 'Horseshoe Island', 'Prospect Point', 'Fish Islands', 'Petermann Island', 'Lemaire Channel', 'Port Charcot', 'Cierva Cove', 'Mikkelsen Harbour', 'Deception Island', 'Whalers Bay', 'Elephant Point']) { await g.fill('#tfQ', q); const all = (await g.locator('#tfR').innerText()).replace(/\s+/g, ' '); assert.ok(new RegExp(`${q} [^🇦]*Antarctic`).test(all), `${q}: ${all.slice(0, 160)}`) }
  assert.deepEqual(a.asked, [], 'nothing was asked online');
});

test('the online search asks once, only when tapped, and shows its answers safely', async t => {
  const a = await app(t), g = a.g, asks = []; await g.route('https://nominatim.openstreetmap.org/**', r => { asks.push(new URL(r.request().url()).searchParams.get('q')); return r.fulfill({ json: [{ name: '<img src=x onerror=alert(1)>', lat: '11.17', lon: '119.38', address: { town: 'El Nido', country_code: 'ph' } }, { name: 'Nowhere', lat: 'x', lon: '1' }], headers: { 'access-control-allow-origin': '*' } }) });
  await a.tab(); await g.click('#tNew'); await g.click('#nwG'); await g.fill('#tfQ', 'zzqx cove'); await g.waitForTimeout(300); assert.deepEqual(asks, [], 'typing asks nothing');
  await g.click('[data-net]'); await g.waitForSelector('#tfR [data-f="0"]'); assert.deepEqual(asks, ['zzqx cove']); assert.equal(await g.locator('#tfR img').count(), 0); assert.equal(await g.locator('#tfR [data-f]').count(), 1);
  await g.fill('#tfQ', 'zzqx'); await g.fill('#tfQ', 'zzqx cove'); await g.click('#tfR [data-f="0"]'); assert.deepEqual(asks, ['zzqx cove'], 'the answer is kept'); const [s] = (await a.saved()).trips[0].stops; assert.deepEqual([s.n, s.c, s.at], ['<img src=x onerror=alert(1)>', 'PH', [119.38, 11.17]]); assert.equal(await g.locator('#tpL img').count(), 0);
});

test('planes are quickest, then trains, cars and boats, and every speed only changes the clock', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', y: 2026, stops: [PARIS, LYON] }])), g = a.g; const k = await g.evaluate(() => Film.GAIT); assert.ok(k.plane < k.train && k.train < k.car && k.car < k.bus && k.bus < k.boat && k.walk < k.boat);
  await a.tab(); await g.click('.trip'); await g.click('#tpP'); await g.waitForSelector('#plM', { state: 'hidden' }); if (await g.getAttribute('#plP', 'aria-label') === 'Pause') await g.click('#plP'); assert.deepEqual(await g.locator('#plS button').allInnerTexts(), ['0.5x', '1x', '2x', '4x', '8x']); assert.equal(await g.innerText('#plS [aria-pressed=true]'), '1x');
  const long = async () => { const [, m, s] = (await g.innerText('#plN')).match(/\/ (\d+):(\d+)/); return m * 60 + +s }, one = await long(); await g.click('#plS [data-p="0.5"]'); assert.ok(Math.abs(await long() - one * 2) <= 1); await g.click('#plS [data-p="8"]'); assert.ok(await long() <= Math.ceil(one / 8)); assert.equal(await g.evaluate(() => localStorage.speed), '8');
});

test('a trip file brings a trip and its photos back, and other files are refused', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', y: 2026, stops: [PARIS, LYON] }])), g = a.g, pic = await readFile(new URL('../play-store/icon-512.png', import.meta.url)); await a.tab(); await g.click('.trip'); await g.click('[data-stop="1"]'); await g.setInputFiles('#tsI', { name: 'a.png', mimeType: 'image/png', buffer: pic }); await g.waitForSelector('#tsP img[src]'); await g.click('#tsX'); const was = (await a.saved()).trips;
  const [d] = await Promise.all([g.waitForEvent('download'), g.click('#tpE')]); assert.equal(d.suggestedFilename(), 'Trip trip.json'); const buffer = await readFile(await d.path()), box = { name: 'x.json', mimeType: 'application/json', buffer }; await g.click('#tpZ'); await g.click('#kY'); assert.equal((await a.saved()).trips, undefined);
  await g.setInputFiles('#tF', box); await g.waitForSelector('.trip'); assert.deepEqual((await a.saved()).trips, was); await g.click('.trip'); await g.click('[data-stop="1"]'); await g.waitForSelector('#tsP img[src]'); await g.click('#tsX'); await g.fill('#tpN', 'Mine'); await g.press('#tpN', 'Enter'); await g.click('#tpX');
  await g.setInputFiles('#tF', box); await g.waitForSelector('#ask:not([hidden])'); assert.equal(await g.innerText('#kN'), 'Keep mine'); await g.click('#kN'); assert.equal((await a.saved()).trips[0].name, 'Mine'); await g.setInputFiles('#tF', box); await g.click('#kY'); await g.waitForFunction(() => JSON.parse(localStorage['country-map']).trips[0].name === 'Trip'); assert.equal((await a.saved()).trips.length, 1);
  for (const x of ['no', '[]', '{"app":"other","trips":[{}]}', 'null']) { await g.setInputFiles('#tF', { ...box, buffer: Buffer.from(x) }); await g.waitForFunction(() => /not a trip file|no trips in/.test(document.querySelector('#tT').textContent)); await g.evaluate(() => { document.querySelector('#tT').textContent = '' }) } assert.equal((await a.saved()).trips.length, 1);
});

test('the map asks only for pictures in view, and Sentinel only close up and only when the sharper map is on', async t => {
  const { g } = await app(t), n = await g.evaluate(() => { const G = Film.Globe(), at = (lon, lat, km) => Film.camera(Film.vec([lon, lat]), km / 6371, .5, 1080, 1920), out = {}; for (const [k, ...c] of [['far', 122, 12, 9000], ['mid', 122, 12, 600], ['near', 122, 12, 60], ['polar', 10, 78, 300], ['south', -64, -65, 60]]) out[k] = [G.tiles(at(...c)).length, G.close(at(...c)).length]; G.sharp = false; out.off = [G.tiles(at(122, 12, 60)).every(t => t[0] < 5), G.close(at(122, 12, 60)).length]; return out });
  for (const k of ['far', 'mid', 'near', 'polar', 'south']) assert.ok(n[k][0] > 8 && n[k][0] < 180, `${k}: ${n[k]}`); assert.equal(n.far[1] + n.mid[1] + n.polar[1] + n.south[1], 0); assert.ok(n.near[1] > 20 && n.near[1] < 200, `${n.near}`); assert.deepEqual(n.off, [true, 0]);
});

test('well-known places come first in the search, and Enter only closes the keyboard', async t => {
  const a = await app(t), g = a.g; await a.tab(); await g.click('#tNew'); await g.click('#nwG'); await g.evaluate(() => Atlas.open());
  for (const [q, want] of [['goa', /^🇮🇳 Goa/], ['bali', /^🇮🇩 Bali/], ['nara', /^🇯🇵 Nara/], ['cancun', /^🇲🇽 Cancún/], ['sapa', /^🇻🇳 Sa Pa/], ['disneyland', /^🇺🇸 Disneyland/], ['big ben', /^🇬🇧 Big Ben/], ['eiffel tower', /^🇫🇷 Eiffel Tower/], ['yosemite', /^🇺🇸 Yosemite/], ['k2', /^🇵🇰 K2/], ['hobart', /^🇦🇺 Hobart/], ['oxford', /^🇬🇧 Oxford United Kingdom/], ['stonehenge', /Stonehenge .*(England|United Kingdom)/], ['port of spain', /^🇹🇹 Port-of-Spain/], ['koh lanta', /^🇹🇭 Ko Lanta/], ['hunza valley', /^🇵🇰 Hunza Valley/], ['zion national park', /^🇺🇸 Zion/], ['graceland', /^🇺🇸 Graceland/], ['lake mansarovar', /Manasarovar .*China/]]) { await g.fill('#tfQ', q); assert.match((await g.locator('#tfR [data-f="0"]').innerText()).replace(/\s+/g, ' '), want, q) }
  await g.fill('#tfQ', 'zzqx cove'); await g.press('#tfQ', 'Enter'); await g.waitForTimeout(200); assert.deepEqual(a.asked, [], 'Enter sends nothing'); assert.notEqual(await g.evaluate(() => document.activeElement.id), 'tfQ');
});

test('the online search can be switched off from the website', async t => {
  const a = await app(t), g = a.g; await g.route('**/find.json', r => r.fulfill({ json: { url: '' } })); await a.tab(); await g.click('#tNew'); await g.click('#nwG'); await g.fill('#tfQ', 'zzqx cove'); await g.click('[data-net]');
  await g.waitForFunction(() => /switched off/.test(document.querySelector('#tT').textContent)); assert.equal(await g.locator('[data-net]').count(), 0); assert.ok(await g.isVisible('[data-pin]')); assert.deepEqual(a.asked, []);
});

test('photos from the phone go to the stop they were picked for, even after moving on', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON, stop('Nice', [7.27, 43.7], 'FR', 'bus')] }])), g = a.g, pic = await readFile(new URL('../play-store/icon-512.png', import.meta.url)); await g.route('**/picked/*/*', r => r.request().url().endsWith('/77/0') ? r.fulfill({ body: pic, contentType: 'image/png' }) : r.fulfill({ status: 404 }));
  await a.tab(); await g.click('.trip'); await g.click('[data-stop="1"]'); await Promise.all([g.waitForEvent('filechooser'), g.click('[data-add]')]); await g.click('#tsX'); await g.click('[data-stop="2"]'); await g.click('#tsU'); await g.evaluate(() => onPhotos(2, '77', 1));
  const S = (await a.saved()).trips[0].stops; assert.deepEqual(S.map(s => [s.n, (s.pics || []).length]), [['Paris', 0], ['Nice', 0], ['Lyon', 1]]); assert.match(await g.innerText('#tT'), /2 photos could not be added/);
  await g.click('#tsX'); await g.click('[data-stop="2"]'); await g.click('#tsR'); await g.evaluate(() => onPhotos(1, '77', 0)); assert.match(await g.innerText('#tT'), /no longer there/);
});

test('two trips in one file never share an id, and there is a limit to both trips and stops', async t => {
  const many = Array.from({ length: 230 }, () => PARIS), a = await app(t, file([{ id: 'a', name: 'One', stops: many }, { id: 'a', name: 'Two', stops: [LYON] }, { id: '<b>', name: 'Three', stops: [LYON] }])), T = await a.g.evaluate(() => JSON.parse(localStorage['country-map']).trips), g = a.g;
  await a.tab(); assert.equal(await g.locator('.trip').count(), 3); assert.equal(new Set(await g.locator('.trip').evaluateAll(l => l.map(e => e.dataset.trip))).size, 3); await g.locator('.trip').nth(1).click(); assert.equal(await g.inputValue('#tpN'), 'Two'); await g.click('#tpX'); await g.locator('.trip').first().click(); await g.waitForFunction(() => document.querySelectorAll('.tstop').length === 200); await g.click('#tpA'); assert.match(await g.innerText('#tT'), /up to 200 stops/); assert.ok(T);
});

test('the map says where it comes from, and the sharper map can be turned off on the trip', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }])), g = a.g; await g.evaluate(() => { localStorage.sharp = 'on' }); await g.reload(); await a.tab(); await g.click('.trip'); await g.waitForFunction(() => /NASA/.test(document.querySelector('#tpG').textContent)); assert.ok(await g.isChecked('#tpH'));
  await g.locator('label:has(#tpH)').click(); assert.equal(await g.evaluate(() => localStorage.sharp), 'off'); await g.waitForTimeout(400); a.asked.length = 0; await g.click('#tpP'); await g.waitForSelector('#plM', { state: 'hidden' }); assert.equal(await g.isChecked('#plH'), false); await g.waitForTimeout(500); assert.deepEqual(a.asked, [], 'nothing is loaded from the internet');
});

test('a video survives a double tap, and the film comes back after the phone takes the graphics away', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }])), g = a.g; await g.evaluate(() => { const make = Film.record; window.runs = 0; Film.record = (...x) => { window.runs++; return make(...x) } });
  await a.tab(); await g.click('.trip'); await g.click('#tpP'); await g.waitForSelector('#plM', { state: 'hidden' }); if (await g.getAttribute('#plP', 'aria-label') === 'Pause') await g.click('#plP');
  await g.evaluate(() => { document.querySelector('#plV').click(); document.querySelector('#plV').click() }); await g.waitForTimeout(700); assert.ok(await g.evaluate(() => window.runs) < 2); await g.evaluate(() => document.querySelector('#plY').click()); await g.waitForSelector('#plV', { state: 'visible' });
  const lit = () => g.evaluate(() => { const c = document.querySelector('#plU canvas:not(#plC)'), k = document.createElement('canvas'); if (!c) return 0; k.width = k.height = 8; const x = k.getContext('2d'); document.querySelector('#plR').dispatchEvent(new Event('input')); x.drawImage(c, 0, 0, 8, 8); return x.getImageData(0, 0, 8, 8).data.reduce((s, v, i) => i % 4 < 3 ? s + v : s, 0) }); assert.ok(await lit() > 500);
  await g.evaluate(() => { const c = document.querySelector('#plU canvas:not(#plC)'); (c.getContext('webgl2') || c.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext() }); await g.waitForTimeout(600); await g.waitForSelector('#plM', { state: 'hidden' }); await g.waitForTimeout(400); assert.equal(await g.locator('#plU canvas').count(), 2); assert.ok(await lit() > 500);
});
