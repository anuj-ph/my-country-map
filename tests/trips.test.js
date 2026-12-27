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
  await g.goto(url); await g.waitForFunction(() => document.querySelector('#hb')?.children.length); t.after(async () => { await cx.close(); assert.deepEqual(errors, [], 'no script errors') });
  return { g, asked, saved: () => g.evaluate(() => JSON.parse(localStorage['country-map'] || '{}')), tab: () => g.click('#nav [data-v=trips]'), add: async q => { if (!await g.isVisible('#tfd')) await g.click('#tpA'); await g.fill('#tfQ', q); await g.click('#tfR [data-f="0"]') } };
}

test('a trip is made from a search, saved, and comes back after a restart', async t => {
  const a = await app(t), g = a.g; await a.tab(); await g.click('#tNew'); await a.add('paris'); await a.add('lyon'); await a.add('tokyo'); await g.fill('#tpN', 'Spring'); await g.press('#tpN', 'Enter');
  const [trip] = (await a.saved()).trips; assert.equal(trip.name, 'Spring'); assert.deepEqual(trip.stops.map(s => [s.n, s.c, s.by]), [['Paris', 'FR', undefined], ['Lyon', 'FR', 'car'], ['Tokyo', 'JP', 'plane']]);
  await g.click('#tpL [data-way="1"]'); await g.click('#tsM [data-by=train]'); await g.click('#tsX'); assert.equal((await a.saved()).trips[0].stops[1].by, 'train');
  await g.reload(); await a.tab(); await g.click('.trip'); assert.equal(await g.inputValue('#tpN'), 'Spring'); assert.equal(await g.locator('.tstop').count(), 3);
});

test('stops can be moved, renamed and removed, with undo', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON, stop('Nice', [7.27, 43.7], 'FR', 'bus')] }])), g = a.g, names = async () => (await a.saved()).trips[0].stops.map(s => s.n); await a.tab(); await g.click('.trip');
  await g.click('[data-stop="2"]'); await g.click('#tsU'); assert.deepEqual(await names(), ['Paris', 'Nice', 'Lyon']); await g.fill('#tsN', 'Nice beach'); await g.press('#tsN', 'Enter'); assert.deepEqual(await names(), ['Paris', 'Nice beach', 'Lyon']);
  await g.click('#tsR'); assert.deepEqual(await names(), ['Paris', 'Lyon']); await g.click('#tU'); assert.deepEqual(await names(), ['Paris', 'Nice beach', 'Lyon']);
  await g.click('#tpZ'); await g.click('#kY'); assert.equal((await a.saved()).trips, undefined); assert.equal((await a.saved()).v, 5); assert.ok(await g.isVisible('#tNew'));
});

test('a new trip closed without stops leaves nothing behind', async t => {
  const a = await app(t); await a.tab(); await a.g.click('#tNew'); await a.g.click('#tfX'); assert.equal((await a.saved()).trips, undefined); assert.equal(await a.g.isVisible('#trp'), false);
});

test('back closes one trip window at a time', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }])), g = a.g, back = () => g.evaluate(() => appBack()); await a.tab(); await g.click('.trip'); await g.click('#tpA'); await g.click('[data-pin]');
  for (const k of ['#tpn', '#tfd', '#trp']) { assert.ok(await g.isVisible(k), k); await back(); assert.equal(await g.isVisible(k), false, k) } await back(); assert.ok(await g.isVisible('#home')); assert.equal(await back(), false);
});

test('marking a trip as been adds its countries and cities once, with undo', async t => {
  const a = await app(t, file([{ id: 'a', name: '', stops: [PARIS, stop('Lagos', [3.39, 6.45], 'NG', 'plane')] }])), g = a.g; await a.tab(); await g.click('.trip'); await g.click('#tpM');
  let s = await a.saved(); assert.deepEqual(Object.keys(s.places).sort(), ['FR', 'NG']); assert.deepEqual(s.towns, [1159151613]); assert.equal(await g.isVisible('#tpM'), false); await g.click('#tU'); s = await a.saved(); assert.deepEqual([s.places, s.towns, s.trips.length], [{}, [], 1]);
});

test('a backup keeps trips, and drops anything unsafe in them', async t => {
  const a = await app(t), g = a.g, bad = file([{ id: '"><img src=x>', name: '<img src=x onerror=alert(1)>'.repeat(9), stops: [stop('<b>x</b>', [2, 48], 'FR'), stop('Far', [999, 1], 'FR', 'car'), stop('Rocket', [3, 49], 'constructor', 'rocket', { pics: ['ok1', '../x', 5] }), null, 7] }, null, 'x']);
  await g.evaluate(x => { window.onBackup(x) }, bad); assert.match(await g.innerText('#kB'), /1 trip/); await g.click('#kY'); const [trip, ...more] = (await a.saved()).trips; assert.equal(more.length, 0); assert.match(trip.id, /^\w+$/); assert.equal(trip.name.length, 60);
  assert.deepEqual(trip.stops.map(s => [s.n, s.c, s.by, s.pics]), [['<b>x</b>', 'FR', undefined, []], ['Rocket', '', 'plane', ['ok1']]]); await a.tab(); assert.equal(await g.locator('#trips img').count(), 0); await g.click('.trip'); assert.equal(await g.locator('#tpL b').count(), 0);
});

test('roads, railways and sea lanes are followed, and straight lines used where there are none', async t => {
  const { g, asked } = await app(t), go = (a, b, by) => g.evaluate(async ([a, b, by]) => { const r = await Film.route(a, b, by); return [Math.round(r.km), Math.round(r.direct), r.real] }, [a, b, by]); await g.click('#nav [data-v=trips]'); await g.click('#tNew'); await g.click('[data-pin]');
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
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }])), g = a.g; await g.evaluate(() => { localStorage.pace = 'fast'; const was = Film.recorder; Film.recorder = async () => { const c = await was(); return c && { ...c, codec: 'avc1.42e01e', width: 180, height: 320, bitrate: 4e5 } } });
  await a.tab(); await g.click('.trip'); await g.click('#tpP'); await g.waitForSelector('#plM', { state: 'hidden' }); if (!await g.evaluate(async () => !!await Film.recorder())) return t.skip('this Chrome has no H.264'); await g.click('#plV'); await g.waitForSelector('#plG:not([hidden])', { timeout: 120000 });
  const [d] = await Promise.all([g.waitForEvent('download'), g.click('#plD')]); assert.equal(d.suggestedFilename(), 'Trip.mp4'); const f = await readFile(await d.path()), boxes = []; for (let i = 0; i < f.length; i += f.readUInt32BE(i)) boxes.push(f.toString('latin1', i + 4, i + 8)); assert.equal(boxes[0], 'ftyp'); assert.equal(boxes.at(-1), 'moov'); assert.ok(boxes.slice(1, -1).every(b => b === 'mdat'));
  const w0 = await g.context().newPage(); // the app's own page may not play video
  await w0.evaluate(b => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'video/mp4' })); document.body.append(v) }, f.toString('base64'));
  const [len, w, h] = await w0.evaluate(() => new Promise((ok, no) => { const v = document.querySelector('video'); v.onerror = () => no(Error(v.error.message)); v.onseeked = () => ok([v.duration, v.videoWidth, v.videoHeight]); v.onloadeddata = () => { v.currentTime = v.duration - .2 } })), said = (await g.innerText('#plZ')).match(/(\d+):(\d+)/); assert.deepEqual([w, h], [180, 320]); assert.ok(Math.abs(len - (said[1] * 60 + +said[2])) < 1.1, `${len}`);
});
