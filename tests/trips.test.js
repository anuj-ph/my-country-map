import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

// Trips: routes, stops, backups and trip files. Renders, in the Android app and the browser: photos, playing, and the videos it keeps
const ASSETS = new URL('../app/src/main/assets/', import.meta.url), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', webp: 'image/webp' };
let server, browser, url; const PIC = await readFile(new URL('../play-store/icon-512.png', import.meta.url));
before(async () => {
  server = createServer(async (q, a) => { const p = q.url === '/' ? 'index.html' : q.url.slice(1).split('?')[0]; try { a.setHeader('content-type', TYPES[p.split('.').pop()] ?? 'text/plain'); a.end(await readFile(new URL(p, ASSETS))) } catch { a.statusCode = 404; a.end() } }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r)); url = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
});
after(async () => { await browser?.close(); server?.close() });

const stop = (n, at, c, by, more = {}) => ({ n, at, c, id: '', pics: [], ...(by ? { by } : {}), ...more });
const PARIS = stop('Paris', [2.35, 48.86], 'FR', '', { id: 1159151613 }), LYON = stop('Lyon', [4.83, 45.76], 'FR', 'train'), file = trips => JSON.stringify({ app: 'country-map', v: 6, places: {}, towns: [], seen: [], goal: { n: 50, y: 2030, c: 'un' }, trips });
// phone: with a stand-in for the Android side, which keeps its files in this page
async function app(t, stored = '', { phone = false, renders = 'on' } = {}) {
  const cx = await browser.newContext({ viewport: { width: 400, height: 860 }, hasTouch: true, isMobile: true }), g = await cx.newPage(), errors = [], asked = []; g.setDefaultTimeout(9000); g.on('pageerror', e => errors.push(e.message));
  await g.route(u => !u.href.startsWith(url) && !u.href.startsWith('blob:'), r => { asked.push(r.request().url()); return r.abort() });
  await g.addInitScript(s => { if (!sessionStorage.on) { sessionStorage.on = 1; localStorage.hello = '1'; localStorage.sharp = 'off'; if (s) localStorage['country-map'] = s } }, stored);
  if (phone) await g.addInitScript(on => {
    if (!sessionStorage.phone) { sessionStorage.phone = 1; if (on) localStorage.renders = on } const kept = () => JSON.parse(localStorage.kept || '[]'); window.did = []; window.parts = [];
    const said = name => (...x) => { window.did.push([name, ...x]) };
    window.Android = { load: () => localStorage['country-map'] || '', store: j => { localStorage['country-map'] = j }, loadCopy: () => localStorage.copy || '', storeCopy: j => { localStorage.copy = j }, setAside() {}, photoSize: () => 0, exportText: x => { window.text = x },
      pickPhotos: said('pick'), donePhotos: said('done'), doneTrip: said('doneTrip'), keepOn: said('keepOn'), renderNote: said('renderNote'), renderEnd: said('renderEnd'), canNote: () => true, openTrip: said('openTrip'), saveTrip: said('saveTrip'), watchRender: said('watch'), shareRender: said('share'), saveRender: said('save'),
      fileStart: () => { window.parts = [] }, filePart: (v, b) => { if (localStorage.full) return false; window.parts.push(b); return true }, renders: () => JSON.stringify(kept()), dropRender: id => { localStorage.kept = JSON.stringify(kept().filter(v => v.id !== id)) },
      keepRender: (id, about, pic) => { window.pic = pic; localStorage.kept = JSON.stringify([...kept(), JSON.parse(about)]); return true } };
  }, renders);
  await g.route('**/render/*', async x => x.fulfill({ body: PIC, contentType: 'image/png' })); await g.route('**/picked/*/*', x => /\/0$/.test(x.request().url()) || /\/2\/1$/.test(x.request().url()) ? x.fulfill({ body: PIC, contentType: 'image/png' }) : x.fulfill({ status: 404 }));
  await g.addLocatorHandler(g.locator('#wnX'), () => g.click('#wnX')); // a new badge can appear at any moment
  await g.goto(url); await g.waitForFunction(() => document.querySelector('#hb')?.children.length); t.after(async () => { await cx.close(); assert.deepEqual(errors, [], 'no script errors') });
  return { g, asked, saved: () => g.evaluate(() => JSON.parse(localStorage['country-map'] || '{}')), tab: () => g.click('#nav [data-v=trips]'), render: async () => { await g.click('#nav [data-v=trips]'); await g.click('#tSeg [data-p=renders]'); await g.click('#rnA'); await g.waitForSelector('#plM', { state: 'hidden' }); if (await g.getAttribute('#plP', 'aria-label') === 'Pause') await g.click('#plP') }, add: async q => { if (!await g.isVisible('#tfd')) await g.click('#tpA'); await g.fill('#tfQ', q); await g.click('#tfR [data-f="0"]') } };
}

test('a trip is made from a search, saved, and comes back after a restart', async t => {
  const a = await app(t), g = a.g; await a.tab(); await g.click('#tNew'); await g.fill('#nwN', 'Spring'); await g.fill('#nwS', '2019-03-28'); await g.fill('#nwE', '2019-04-04'); await g.click('#nwG'); await a.add('paris'); await a.add('lyon'); await a.add('tokyo');
  const [trip] = (await a.saved()).trips; assert.deepEqual([trip.name, trip.from, trip.to, trip.y], ['Spring', '2019-03-28', '2019-04-04', 2019]); assert.deepEqual(trip.stops.map(s => [s.n, s.c, s.by]), [['Paris', 'FR', undefined], ['Lyon', 'FR', 'car'], ['Tokyo', 'JP', 'plane']]);
  await g.click('#tpL [data-way="1"]'); await g.click('#tsM [data-by=train]'); await g.click('#tsX'); assert.equal((await a.saved()).trips[0].stops[1].by, 'train');
  await g.fill('#tpN', 'Spring break'); await g.click('#tpE'); assert.equal(await g.isVisible('#trp'), false, 'Save goes back to the list'); assert.equal(await g.innerText('#tT'), 'Trip saved'); assert.match(await g.innerText('.trip'), /Spring break\s+28 Mar to 4 Apr 2019\s+Paris to Tokyo, 3 stops/);
  await g.reload(); await a.tab(); await g.click('.trip'); assert.equal(await g.inputValue('#tpN'), 'Spring break'); assert.equal(await g.inputValue('#tpF'), '2019-03-28'); assert.equal(await g.inputValue('#tpT'), '2019-04-04'); assert.equal(await g.locator('.tstop').count(), 3);
});

test('trip dates stay in order, older trips keep their year, and dates from a file are checked', async t => {
  const S = [PARIS, LYON], a = await app(t, file([{ id: 'a', name: 'Old', y: 2015, stops: S }, { id: 'b', name: 'New year', from: '2026-12-20', to: '2027-01-05', y: 1999, stops: S }, { id: 'c', name: 'Bad', from: '2026-02-30', to: '<b>', stops: S }, { id: 'd', name: 'Back', from: '2024-05-09', to: '2024-05-01', stops: S }])), g = a.g; await a.tab();
  const cards = await g.locator('.trip').allInnerTexts(); assert.match(cards[2], /Old\s+2015/); assert.match(cards[0], /20 Dec 2026 to 5 Jan 2027/); assert.match(cards[3], /^Bad\s+Paris/); assert.match(cards[1], /From 9 May 2024/);
  await g.click('[data-trip=a]'); assert.match(await g.innerText('#tpS'), /^2015, 2 stops/); await g.fill('#tpF', '2016-03-12'); await g.fill('#tpT', '2016-03-20'); let [x] = (await a.saved()).trips; assert.deepEqual([x.from, x.to, x.y], ['2016-03-12', '2016-03-20', 2016]); await g.fill('#tpF', '2016-04-01'); [x] = (await a.saved()).trips; assert.deepEqual([x.from, x.to], ['2016-04-01', '2016-04-09'], 'the end moves along'); assert.match(await g.innerText('#tT'), /End date moved to 9 Apr 2016/);
  await g.fill('#tpT', '2016-03-01'); assert.match(await g.innerText('#tT'), /before the start/); assert.equal(await g.inputValue('#tpT'), '2016-04-09'); [x] = (await a.saved()).trips; assert.equal(x.to, '2016-04-09'); await g.fill('#tpT', ''); await g.fill('#tpF', ''); [x] = (await a.saved()).trips; assert.deepEqual([x.from, x.to, x.y], [undefined, undefined, undefined]);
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

test('photos are added to a stop in Renders, kept after a restart, and removed with the trip', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }]), { phone: true }), g = a.g, kept = () => g.evaluate(() => new Promise(ok => { const q = indexedDB.open('trip-photos', 1); q.onsuccess = () => { const r = q.result.transaction('p').objectStore('p').count(); r.onsuccess = () => { ok(r.result); q.result.close() } } }));
  await a.render(); await g.click('[data-shot="1"]'); await g.click('[data-add]'); assert.deepEqual(await g.evaluate(() => did.filter(d => d[0] === 'pick').length), 1); await g.evaluate(() => onPhotos(2, '2', 0)); await g.waitForFunction(() => document.querySelectorAll('#tqP img[src]').length === 2); assert.equal((await a.saved()).trips[0].stops[1].pics.length, 2); assert.equal(await kept(), 2); assert.deepEqual(await g.evaluate(() => did.at(-1)), ['done', '2']);
  await g.click('#tqX'); assert.match(await g.innerText('[data-shot="1"]'), /2 photos/); await g.waitForSelector('#plM', { state: 'hidden' }); await g.reload(); await a.render(); await g.click('[data-shot="1"]'); await g.waitForFunction(() => document.querySelectorAll('#tqP img[src]').length === 2); await g.click('[data-off="0"]'); await g.waitForFunction(() => document.querySelectorAll('#tqP img').length === 1); await g.waitForTimeout(200); assert.equal(await kept(), 1);
  await g.click('#tqX'); await g.click('#plX'); await g.click('#tSeg [data-p=trips]'); await g.click('.trip'); assert.equal(await g.locator('#trp img').count(), 0, 'Trips shows only text'); await g.click('#tpZ'); await g.click('#kY'); await g.waitForTimeout(200); assert.equal(await kept(), 0);
});

test('a render is a complete MP4 of the whole trip, and stays in the app until it is deleted', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', y: 2024, stops: [PARIS, LYON] }]), { phone: true }), g = a.g; await g.evaluate(() => { localStorage.speed = '4'; const was = Film.recorder; Film.recorder = async () => { const c = await was(); return c && { ...c, codec: 'avc1.42e01e', width: 180, height: 320, bitrate: 4e5 } } });
  await a.render(); if (!await g.evaluate(async () => !!await Film.recorder())) return t.skip('this Chrome has no H.264'); await g.click('#plV'); await g.waitForSelector('#plG:not([hidden])', { timeout: 120000 });
  const f = Buffer.concat((await g.evaluate(() => parts)).map(b => Buffer.from(b, 'base64'))), boxes = []; for (let i = 0; i < f.length; i += f.readUInt32BE(i)) boxes.push(f.toString('latin1', i + 4, i + 8)); assert.equal(boxes[0], 'ftyp'); assert.equal(boxes.at(-1), 'moov'); assert.ok(boxes.slice(1, -1).every(b => b === 'mdat')); assert.ok(await g.evaluate(() => pic.length > 2000), 'it has a picture');
  const w0 = await g.context().newPage(); // the app's own page may not play video
  await w0.evaluate(b => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'video/mp4' })); document.body.append(v) }, f.toString('base64'));
  const [len, w, h] = await w0.evaluate(() => new Promise((ok, no) => { const v = document.querySelector('video'); v.onerror = () => no(Error(v.error.message)); v.onseeked = () => ok([v.duration, v.videoWidth, v.videoHeight]); v.onloadeddata = () => { v.currentTime = v.duration - .2 } })), said = (await g.innerText('#plZ')).match(/(\d+):(\d+)/); assert.deepEqual([w, h], [180, 320]); assert.ok(Math.abs(len - (said[1] * 60 + +said[2])) < 1.1, `${len}`); await w0.close();
  const [v] = await g.evaluate(() => JSON.parse(localStorage.kept)); assert.deepEqual([v.n, v.trip, v.b], ['Trip 2024', 'a', f.length]); await g.click('#plF'); await g.click('#plD'); assert.deepEqual((await g.evaluate(() => did)).slice(-2), [['share', v.id], ['save', v.id]]); await g.click('#plX'); assert.equal(await g.locator('#rnL [data-v]').count(), 1); assert.match(await g.innerText('#rnF'), /1\s+video\s+1\s+MB/);
  await g.reload(); await a.tab(); await g.click('#tSeg [data-p=renders]'); await g.click('#rnL [data-v]'); assert.match(await g.innerText('#rsh'), /Trip 2024/); await g.click('#rsP'); assert.deepEqual(await g.evaluate(() => did.at(-1)), ['watch', v.id]); await g.click('#rsZ'); await g.click('#kY'); assert.equal(await g.locator('#rnL [data-v]').count(), 0); assert.equal(await g.isVisible('#rsh'), false); assert.equal((await a.saved()).trips.length, 1, 'the trip stays');
});

test('Renders asks first, and can be hidden and brought back', async t => {
  const T = file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }]), web = await app(t, T); await web.tab(); await web.g.click('#tSeg [data-p=renders]'); assert.ok(await web.g.isVisible('#rnI'), 'the web app asks too'); await web.g.click('#rnN'); assert.equal(await web.g.isVisible('#tSeg'), false);
  const a = await app(t, T, { phone: true, renders: '' }), g = a.g; await a.tab(); await g.click('#tSeg [data-p=renders]'); assert.ok(await g.isVisible('#rnI')); assert.equal(await g.isVisible('#rnA'), false); await g.click('#rnN'); assert.equal(await g.isVisible('#tSeg'), false); assert.ok(await g.isVisible('.trip')); await g.click('.trip'); assert.equal(await g.isVisible('#tpV'), false); await g.click('#tpX');
  await g.click('#nav [data-v=settings]'); assert.equal(await g.innerText('#rnS [aria-pressed=true]'), 'Off'); await g.click('#rnS [data-v=on]'); await a.tab(); await g.click('#tSeg [data-p=renders]'); assert.ok(await g.isVisible('#rnA'));
  const b = await app(t, T, { phone: true, renders: '' }); await b.tab(); await b.g.click('.trip'); await b.g.click('#tpV'); await b.g.click('#kN'); assert.equal(await b.g.isVisible('#ply'), false); await b.g.click('#tpV'); await b.g.click('#kY'); await b.g.waitForSelector('#ply'); assert.equal(await b.g.evaluate(() => localStorage.renders), 'on'); await b.g.click('#plX'); assert.ok(await b.g.isVisible('#trp'), 'back to the trip');
});

test('a browser makes a video with a photo in it, keeps it, plays it and saves it', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', y: 2024, stops: [PARIS, LYON] }])), g = a.g; await g.evaluate(() => { localStorage.speed = '8' }); await a.tab(); await g.click('.trip'); await g.click('#tpV'); await g.click('#kY'); await g.waitForSelector('#plM', { state: 'hidden' });
  await g.click('[data-shot="0"]'); const [pick] = await Promise.all([g.waitForEvent('filechooser'), g.click('#tqP [data-add]')]); await pick.setFiles([{ name: 'a.png', mimeType: 'image/png', buffer: PIC }]); await g.waitForSelector('#tqP img[src^=blob]'); await g.click('#tqX'); await g.waitForSelector('#plM', { state: 'hidden' });
  await g.evaluate(() => { const was = Film.recorder; Film.recorder = async () => { const c = await was(); return c && { ...c, codec: 'avc1.42e01e', width: 180, height: 320, bitrate: 4e5 } } }); if (!await g.evaluate(async () => !!await Film.recorder())) return t.skip('this Chrome has no H.264');
  await g.click('#plV'); await g.waitForFunction(() => /^\d+% /.test(document.title)); assert.match(await g.innerText('#plI'), /Keep this page open/); await g.waitForSelector('#plG:not([hidden])', { timeout: 120000 }); assert.doesNotMatch(await g.title(), /%/); assert.match(await g.innerText('#plZ'), /Kept in Renders/);
  const [down] = await Promise.all([g.waitForEvent('download'), g.click('#plF')]); assert.equal(down.suggestedFilename(), 'Trip 2024.mp4'); const made = await readFile(await down.path()); assert.equal(made.toString('latin1', 4, 8), 'ftyp'); await g.click('#plX');
  await g.reload(); await a.tab(); await g.click('#tSeg [data-p=renders]'); await g.waitForSelector('#rnL [data-v] img[src^="data:image/jpeg"]'); await g.click('#rnL [data-v]'); await g.click('#rsW'); await g.waitForFunction(() => rsV.videoWidth === 180 && rsV.currentTime > .1); assert.equal(await g.isVisible('#rsP'), false);
  await g.evaluate(() => appBack()); assert.equal(await g.isVisible('#rsh'), false); assert.equal(await g.evaluate(() => rsV.hasAttribute('src')), false, 'it stops when closed'); await g.click('#rnL [data-v]'); await g.click('#rsZ'); await g.click('#kY'); assert.equal(await g.locator('#rnL [data-v]').count(), 0); await g.reload(); await a.tab(); await g.click('#tSeg [data-p=renders]'); assert.equal(await g.locator('#rnL [data-v]').count(), 0); assert.deepEqual(a.asked, [], 'nothing is sent anywhere');
});

test('a video still comes out when the browser has no room to keep it', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }])), g = a.g; await g.evaluate(() => { localStorage.speed = '8'; localStorage.renders = 'on' }); await g.reload(); await a.render();
  await g.evaluate(() => { const was = Film.recorder; Film.recorder = async () => { const c = await was(); return c && { ...c, codec: 'avc1.42e01e', width: 180, height: 320, bitrate: 4e5 } }; IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError') } }); if (!await g.evaluate(async () => !!await Film.recorder())) return t.skip('this Chrome has no H.264');
  await g.click('#plV'); await g.waitForSelector('#plG:not([hidden])', { timeout: 120000 }); assert.match(await g.innerText('#tT'), /Save it now/); const [down] = await Promise.all([g.waitForEvent('download'), g.click('#plF')]); assert.equal(down.suggestedFilename(), 'Trip.mp4');
});

test('Renders asks which trip, and Back closes one window at a time', async t => {
  const a = await app(t, file([{ id: 'a', name: 'One', stops: [PARIS, LYON] }, { id: 'b', name: 'Two', stops: [LYON, PARIS] }, { id: 'c', name: 'Short', stops: [LYON] }]), { phone: true }), g = a.g, back = () => g.evaluate(() => appBack()); await a.tab(); await g.click('#tSeg [data-p=renders]'); await g.click('#rnA'); assert.deepEqual(await g.locator('#rpL .item').evaluateAll(l => l.map(e => e.dataset.trip)), ['a', 'b']); await g.click('#rpL [data-trip=b]'); assert.equal(await g.innerText('#plT'), 'Two'); await g.waitForSelector('#plM', { state: 'hidden' }); await g.click('[data-shot="0"]');
  for (const k of ['#tph', '#ply']) { assert.ok(await g.isVisible(k), k); await back(); assert.equal(await g.isVisible(k), false, k) } assert.ok(await g.isVisible('#rnA')); await g.click('#rnA'); await back(); assert.equal(await g.isVisible('#rpk'), false); await back(); assert.ok(await g.isVisible('#home'));
});

test('trips are part of the backup and of the text file', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Spring', from: '2024-03-12', to: '2024-03-20', stops: [PARIS, LYON, stop('Lagos', [3.39, 6.45], 'NG', 'plane'), stop('Beach', [3.4, 6.4], 'NG', 'walk')] }]), { phone: true }), g = a.g; assert.equal((await a.saved()).trips[0].stops.length, 4); await g.click('#nav [data-v=settings]'); await g.click('#txt');
  assert.ok((await g.evaluate(() => text)).includes('Trips: 1\n  Spring (12 to 20 Mar 2024)\n    1. Paris, France\n    2. Lyon, France, by train\n    3. Lagos, Nigeria, by plane\n    4. Beach, Nigeria, on foot\n'));
});

test('marking a trip adds its year to the countries, but not a year still to come', async t => {
  const next = new Date().getFullYear() + 1, a = await app(t, file([{ id: 'a', name: '', y: 2019, stops: [PARIS] }, { id: 'b', name: '', y: next, stops: [stop('Lagos', [3.39, 6.45], 'NG')] }])), g = a.g; await a.tab(); await g.click('[data-trip=a]'); await g.click('#tpM'); await g.click('#tpX'); await g.click('[data-trip=b]'); await g.click('#tpM');
  const s = await a.saved(); assert.deepEqual([s.places.FR, s.places.NG], [{ s: 'been', y: [2019] }, { s: 'been' }]);
});

test('small and remote places are found on the device, without the internet', async t => {
  const a = await app(t), g = a.g; await a.tab(); await g.click('#tNew'); await g.click('#nwG'); await g.evaluate(() => Atlas.open());
  const first = async q => { await g.fill('#tfQ', q); return g.locator('#tfR [data-f="0"]').innerText().then(x => x.replace(/\s+/g, ' ')) };
  for (const [q, want] of [['boracay', /^(?=.*Philippines)Boracay Island, Western Visayas/], ['papaya beach in el nido', /^(?=.*Philippines)Papaya Beach Beach/], ['papaya beach el nido', /Papaya Beach/], ['cloud 9', /Cloud 9 .*Philippines/], ['kayangan lake', /Kayangan Lake/], ['halong bay', /H. Long Bay/], ['bombay', /Mumbai/], ['merzouga', /Merzouga .*Morocco/], ['ny alesund', /Ny-Ålesund/], ['beechey island', /Beechey Island .*Canada/], ['burj khalifa', /Burj Khalifa/], ['mount rinjani', /Mount Rinjani .*Indonesia/]]) assert.match(await first(q), want, q);
  for (const q of ['Marguerite Bay', 'Jenny Island', 'Bongrain Point', 'Stonington Island', 'Neny Island', 'Horseshoe Island', 'Prospect Point', 'Fish Islands', 'Petermann Island', 'Lemaire Channel', 'Port Charcot', 'Cierva Cove', 'Mikkelsen Harbour', 'Deception Island', 'Whalers Bay', 'Elephant Point']) { await g.fill('#tfQ', q); const all = (await g.locator('#tfR').innerText()).replace(/\s+/g, ' '); assert.ok(new RegExp(`${q} [^🇦]*Antarctic`).test(all), `${q}: ${all.slice(0, 160)}`) }
  assert.deepEqual(a.asked, [], 'nothing was asked online');
});

test('a place that is not on the list gets a pin, its name is safe, and nothing is sent', async t => {
  const a = await app(t), g = a.g; await a.tab(); await g.click('#tNew'); await g.click('#nwG'); await g.evaluate(() => Atlas.open()); await g.fill('#tfQ', 'zzqx <img src=x>'); assert.match(await g.innerText('#tfR'), /Not on the list/); assert.doesNotMatch(await g.innerText('#tfR'), /online/i); assert.equal(await g.locator('#tfR button').count(), 1);
  await g.press('#tfQ', 'Enter'); await g.click('[data-pin]'); await g.click('#tnA'); const [s] = (await a.saved()).trips[0].stops; assert.equal(s.n, 'zzqx <img src=x>'); assert.equal(await g.locator('#tpL img').count(), 0); assert.deepEqual(a.asked, []);
});

test('planes are quickest, then trains, cars and boats, and every speed only changes the clock', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', y: 2026, stops: [PARIS, LYON] }]), { phone: true }), g = a.g; const k = await g.evaluate(() => Film.GAIT); assert.ok(k.plane < k.train && k.train < k.car && k.car < k.bus && k.bus < k.boat && k.walk < k.boat);
  await a.render(); assert.deepEqual(await g.locator('#plS button').allInnerTexts(), ['0.5x', '1x', '2x', '4x', '8x']); assert.equal(await g.innerText('#plS [aria-pressed=true]'), '1x');
  const long = async () => { const [, m, s] = (await g.innerText('#plN')).match(/\/ (\d+):(\d+)/); return m * 60 + +s }, end = await g.evaluate(async () => { const f = await Film.make({ trip: { stops: [[2.35, 48.86], [4.83, 45.76]].map((ll, i) => ({ name: 'S', ll, c: 'FR', by: i ? 'train' : undefined, pics: [] })) }, globe: Film.Globe(), flags: new Map(), borders: () => '', photo: async () => null, names: { id: c => c, name: c => c } }); return [f.end, f.length - f.end, f.secs(f.length, 8), f.moment(f.secs(f.end + 1, 4), 4) - f.end] });
  // The ending keeps its own pace at every speed, so it can be read
  assert.ok(end[1] > 4 && end[1] < 8 && Math.abs(end[2] - end[0] / 8 - end[1]) < .01 && Math.abs(end[3] - 1) < .01, String(end)); const one = await long(); await g.click('#plS [data-p="0.5"]'); assert.ok(Math.abs(await long() - one - end[0]) <= 1.5); await g.click('#plS [data-p="8"]'); assert.ok(Math.abs(await long() - end[2]) <= 1.5); assert.equal(await g.evaluate(() => localStorage.speed), '8');
});

test('exported trips come back with their photos, also after a visit to the web app, and other files are refused', async t => {
  const pic = `data:image/png;base64,${PIC.toString('base64')}`.split(',')[1], stops = [PARIS, { ...LYON, pics: ['p1'] }], first = Buffer.from(JSON.stringify({ app: 'my-country-map', file: 'trips', v: 1, trips: [{ id: 'a', name: 'Trip', y: 2026, stops }], photos: { p1: pic } })), a = await app(t), g = a.g; await a.tab();
  await g.setInputFiles('#tF', { name: 'x.json', mimeType: 'application/json', buffer: first }); await a.tab(); await g.waitForSelector('.trip'); const was = (await a.saved()).trips; assert.equal(was[0].stops[1].pics.length, 1); await g.click('.trip'); assert.equal(await g.locator('#trp img').count(), 0);
  await g.click('#tpX'); assert.equal(await g.locator('#trips #tOut, #trips #tIn').count(), 0, 'only in Settings'); await g.click('#nav [data-v=settings]'); const [d] = await Promise.all([g.waitForEvent('download'), g.click('#tOut')]); assert.equal(d.suggestedFilename(), 'My trips.json'); const buffer = await readFile(await d.path()), box = { name: 'x.json', mimeType: 'application/json', buffer }; assert.deepEqual(Object.values(JSON.parse(buffer).photos), [pic], 'the photo is still in the file'); await a.tab(); await g.click('.trip'); await g.click('#tpZ'); await g.click('#kY'); assert.equal((await a.saved()).trips, undefined);
  await g.setInputFiles('#tF', box); await g.waitForSelector('.trip'); const bare = t => JSON.stringify(t, (k, v) => k === 'pics' ? v.length : v); assert.equal(bare((await a.saved()).trips), bare(was)); await g.click('.trip'); await g.fill('#tpN', 'Mine'); await g.press('#tpN', 'Enter'); await g.click('#tpX');
  await g.setInputFiles('#tF', box); await g.waitForSelector('#ask:not([hidden])'); assert.equal(await g.innerText('#kN'), 'Keep mine'); await g.click('#kN'); assert.equal((await a.saved()).trips[0].name, 'Mine'); await g.setInputFiles('#tF', box); await g.click('#kY'); await g.waitForFunction(() => JSON.parse(localStorage['country-map']).trips[0].name === 'Trip'); assert.equal((await a.saved()).trips.length, 1);
  for (const x of ['no', '[]', '{"app":"other","trips":[{}]}', 'null']) { await g.setInputFiles('#tF', { ...box, buffer: Buffer.from(x) }); await g.waitForFunction(() => /no trips/.test(document.querySelector('#tT').textContent)); await g.evaluate(() => { document.querySelector('#tT').textContent = '' }) } assert.equal((await a.saved()).trips.length, 1);
});

test('the map asks only for pictures in view, and Sentinel only close up and only when the sharper map is on', async t => {
  const { g } = await app(t), n = await g.evaluate(() => { const G = Film.Globe(), at = (lon, lat, km) => Film.camera(Film.vec([lon, lat]), km / 6371, .5, 1080, 1920), out = {}; for (const [k, ...c] of [['far', 122, 12, 9000], ['mid', 122, 12, 600], ['near', 122, 12, 60], ['polar', 10, 78, 300], ['south', -64, -65, 60]]) out[k] = [G.tiles(at(...c)).length, G.close(at(...c)).length]; G.sharp = false; out.off = [G.tiles(at(122, 12, 60)).every(t => t[0] < 5), G.close(at(122, 12, 60)).length]; return out });
  for (const k of ['far', 'mid', 'near', 'polar', 'south']) assert.ok(n[k][0] > 8 && n[k][0] < 180, `${k}: ${n[k]}`); assert.equal(n.far[1] + n.mid[1] + n.polar[1] + n.south[1], 0); assert.ok(n.near[1] > 20 && n.near[1] < 200, `${n.near}`); assert.deepEqual(n.off, [true, 0]);
});

test('well-known places come first in the search, and Enter only closes the keyboard', async t => {
  const a = await app(t), g = a.g; await a.tab(); await g.click('#tNew'); await g.click('#nwG'); await g.evaluate(() => Atlas.open());
  for (const [q, want] of [['goa', /^(?=.*India)Goa/], ['bali', /^(?=.*Indonesia)Bali/], ['nara', /^(?=.*Japan)Nara/], ['cancun', /^(?=.*Mexico)Cancún/], ['sapa', /^(?=.*Viet ?[Nn]am)Sa Pa/], ['disneyland', /^(?=.*(United States|USA))Disneyland/], ['big ben', /^(?=.*(United Kingdom|England|Scotland|Wales))Big Ben/], ['eiffel tower', /^(?=.*France)Eiffel Tower/], ['yosemite', /^(?=.*(United States|USA))Yosemite/], ['k2', /^(?=.*Pakistan)K2/], ['hobart', /^(?=.*Australia)Hobart/], ['oxford', /^(?=.*(United Kingdom|England|Scotland|Wales))Oxford United Kingdom/], ['stonehenge', /Stonehenge .*(England|United Kingdom)/], ['port of spain', /^(?=.*Trinidad)Port-of-Spain/], ['koh lanta', /^(?=.*Thailand)Ko Lanta/], ['hunza valley', /^(?=.*Pakistan)Hunza Valley/], ['zion national park', /^(?=.*(United States|USA))Zion/], ['graceland', /^(?=.*(United States|USA))Graceland/], ['lake mansarovar', /Manasarovar .*China/]]) { await g.fill('#tfQ', q); assert.match((await g.locator('#tfR [data-f="0"]').innerText()).replace(/\s+/g, ' '), want, q) }
  await g.fill('#tfQ', 'zzqx cove'); await g.press('#tfQ', 'Enter'); await g.waitForTimeout(200); assert.deepEqual(a.asked, [], 'Enter sends nothing'); assert.notEqual(await g.evaluate(() => document.activeElement.id), 'tfQ');
});

test('photos from the phone go to the stop they were picked for, even after moving on', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON, stop('Nice', [7.27, 43.7], 'FR', 'bus')] }]), { phone: true }), g = a.g;
  await a.render(); await g.click('[data-shot="1"]'); await g.click('[data-add]'); await g.click('#tqX'); await g.click('#plX'); await g.click('#tSeg [data-p=trips]'); await g.click('.trip'); await g.click('[data-stop="2"]'); await g.click('#tsU'); await g.evaluate(() => onPhotos(2, '77', 1));
  const S = (await a.saved()).trips[0].stops; assert.deepEqual(S.map(s => [s.n, (s.pics || []).length]), [['Paris', 0], ['Nice', 0], ['Lyon', 1]]); assert.match(await g.innerText('#tT'), /2 photos could not be added/);
  await g.click('#tsX'); await g.click('[data-stop="2"]'); await g.click('#tsR'); await g.evaluate(() => onPhotos(1, '77', 0)); assert.match(await g.innerText('#tT'), /no longer there/);
});

test('two trips in one file never share an id, and there is a limit to both trips and stops', async t => {
  const many = Array.from({ length: 230 }, () => PARIS), a = await app(t, file([{ id: 'a', name: 'One', stops: many }, { id: 'a', name: 'Two', stops: [LYON] }, { id: '<b>', name: 'Three', stops: [LYON] }])), T = await a.g.evaluate(() => JSON.parse(localStorage['country-map']).trips), g = a.g;
  await a.tab(); assert.equal(await g.locator('.trip').count(), 3); assert.equal(new Set(await g.locator('.trip').evaluateAll(l => l.map(e => e.dataset.trip))).size, 3); await g.locator('.trip').nth(1).click(); assert.equal(await g.inputValue('#tpN'), 'Two'); await g.click('#tpX'); await g.locator('.trip').first().click(); await g.waitForFunction(() => document.querySelectorAll('.tstop').length === 200); await g.click('#tpA'); assert.match(await g.innerText('#tT'), /up to 200 stops/); assert.ok(T);
});

test('the map says where it comes from, and the sharper map can be turned off', async t => {
  const a = await app(t), g = a.g; await g.evaluate(() => { localStorage.sharp = 'on' }); await g.reload(); await a.tab(); await g.click('#tNew'); await g.click('#nwG'); a.asked.length = 0; await g.click('[data-pin]'); await g.waitForFunction(() => /NASA/.test(document.querySelector('#tnG').textContent)); assert.ok(await g.isChecked('#tnH')); for (let i = 0; i < 4; i++) await g.click('#tnI'); await g.waitForTimeout(900); assert.ok(a.asked.some(u => /gibs\.earthdata\.nasa\.gov/.test(u)));
  await g.locator('label:has(#tnH)').click(); assert.equal(await g.evaluate(() => localStorage.sharp), 'off'); await g.waitForTimeout(400); a.asked.length = 0; await g.click('#tnI'); await g.waitForTimeout(500); assert.deepEqual(a.asked, [], 'nothing is loaded from the internet');
  const b = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }]), { phone: true }); await b.render(); assert.equal(await b.g.isChecked('#plH'), false); await b.g.waitForTimeout(400); assert.deepEqual(b.asked, []);
});

test('a video survives a double tap, and the film comes back after the phone takes the graphics away', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }]), { phone: true }), g = a.g; await g.evaluate(() => { const make = Film.record; window.runs = 0; Film.record = (...x) => { window.runs++; return make(...x) } });
  await a.render();
  await g.evaluate(() => { document.querySelector('#plV').click(); document.querySelector('#plV').click() }); await g.waitForTimeout(700); assert.ok(await g.evaluate(() => window.runs) < 2); await g.evaluate(() => document.querySelector('#plY').click()); await g.waitForSelector('#plV', { state: 'visible' });
  const lit = () => g.evaluate(() => { const c = document.querySelector('#plU canvas:not(#plC)'), k = document.createElement('canvas'); if (!c) return 0; k.width = k.height = 8; const x = k.getContext('2d'); document.querySelector('#plR').dispatchEvent(new Event('input')); x.drawImage(c, 0, 0, 8, 8); return x.getImageData(0, 0, 8, 8).data.reduce((s, v, i) => i % 4 < 3 ? s + v : s, 0) }); assert.ok(await lit() > 500);
  await g.evaluate(() => { const c = document.querySelector('#plU canvas:not(#plC)'); (c.getContext('webgl2') || c.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext() }); await g.waitForTimeout(600); await g.waitForSelector('#plM', { state: 'hidden' }); await g.waitForTimeout(400); assert.equal(await g.locator('#plU canvas').count(), 2); assert.ok(await lit() > 500);
});

test('a missed stop goes in the middle or at the start, and the ways around it still make sense', async t => {
  const T = stops => file([{ id: 'a', name: 'Trip', stops }]), BKK = stop('Bangkok', [100.5, 13.75], 'TH'), HAN = stop('Hanoi', [105.85, 21.03], 'VN', 'plane'), a = await app(t, T([BKK, HAN])), g = a.g, S = async () => (await a.saved()).trips[0].stops.map(s => [s.n, s.by]); await a.tab(); await g.click('.trip');
  await g.click('[data-gap="1"]'); assert.equal(await g.innerText('#tfS'), 'Between Bangkok and Hanoi'); await a.add('ninh binh'); assert.deepEqual(await S(), [['Bangkok', undefined], ['Ninh Bình', 'plane'], ['Hanoi', 'car']], 'the short leg is no longer a flight');
  await g.click('[data-stop="0"]'); await g.click('#tsA'); assert.equal(await g.innerText('#tfS'), 'Before Bangkok'); await a.add('saraburi'); assert.deepEqual((await S()).slice(0, 2), [['Saraburi', undefined], ['Bangkok', 'car']]);
  await g.click('[data-way="1"]'); await g.click('#tsM [data-by=train]'); await g.click('#tsX'); await g.click('[data-gap="1"]'); await a.add('ayutthaya'); assert.deepEqual((await S()).slice(0, 3).map(s => s[1]), [undefined, 'train', 'train'], 'a way that was chosen stays');
  await g.click('#tpA'); assert.equal(await g.isVisible('#tfS'), false); await a.add('manila'); assert.equal((await S()).at(-1)[0], 'Manila'); await g.click('[data-gap="2"]'); await g.click('[data-pin]'); await g.fill('#tnN', 'Pin'); await g.click('#tnA'); assert.equal((await S())[2][0], 'Pin');
});

test('the plus button adds a trip on Trips, and a country shows the trips that went there', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Old', y: 2015, stops: [PARIS, LYON] }, { id: 'b', name: 'New', from: '2026-05-01', stops: [PARIS, stop('Lagos', [3.39, 6.45], 'NG', 'plane')] }]).replace('"places":{}', '"places":{"FR":{"s":"been"},"IT":{"s":"been"}}')), g = a.g;
  await a.tab(); assert.deepEqual(await g.locator('.trip').evaluateAll(l => l.map(e => e.dataset.trip)), ['b', 'a'], 'newest first'); assert.match((await g.innerText('#tFig')).replace(/\s+/g, ' '), /2 trips 2 countries/); await g.click('#plus'); assert.ok(await g.isVisible('#tnw')); await g.click('#nwX'); await g.click('#nav [data-v=home]'); await g.click('#plus'); assert.ok(await g.isVisible('#add')); await g.click('#aX');
  await g.click('#hb [data-id=IT]'); assert.equal(await g.isVisible('#cT'), false); await g.click('#cX'); await g.click('#hb [data-id=FR]'); assert.equal(await g.locator('#cTr button').count(), 2); await g.click('#cTr [data-trip=b]'); assert.equal(await g.inputValue('#tpN'), 'New'); await g.evaluate(() => appBack()); await g.evaluate(() => appBack()); assert.ok(await g.isVisible('#home')); assert.equal(await g.innerText('#cN'), 'France');
});

test('making a video first downloads the map and says so, and a slow download can be skipped', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }]), { phone: true }), g = a.g; let slow = true, asked = 0; await g.route(/\/(sat|near)\//, async r => { asked++; if (slow) { await new Promise(go => setTimeout(go, 90000)); return r.abort().catch(() => {}) } return r.fulfill({ body: PIC, contentType: 'image/png' }) });
  await g.evaluate(() => { localStorage.speed = '8'; localStorage.sharp = 'on'; const was = Film.recorder; Film.recorder = async () => { const c = await was(); return c && { ...c, codec: 'avc1.42e01e', width: 180, height: 320, bitrate: 4e5 } } });
  slow = false; await a.render(); if (!await g.evaluate(async () => !!await Film.recorder())) return t.skip('this Chrome has no H.264');
  slow = true; await g.click('#plV'); await g.waitForFunction(() => /^Downloading high-resolution map, \d+%$/.test(plK.textContent) && plE.textContent === 'Step 1 of 2'); await g.waitForFunction(() => /connection is slow/.test(plI.textContent), null, { timeout: 20000 });
  // Both buttons stay above the phone's own, on short and narrow phones too, and the picture keeps its shape
  await g.evaluate(() => document.documentElement.style.setProperty('--b', '48px')); const was = g.viewportSize(); for (const [width, height] of [[390, 868], [360, 640], [320, 568]]) { await g.setViewportSize({ width, height }); const r = await g.evaluate(() => { const y = e => e.getBoundingClientRect(), p = y(plU); return { low: Math.max(y(plY).bottom, y(plKs).bottom), room: innerHeight - 48, scroll: ply.scrollHeight - ply.clientHeight, shape: p.width / p.height, wide: Math.max(y(plKs).right, y(plY).right) <= innerWidth, tall: p.height } }); assert.ok(r.low <= r.room && r.scroll <= 1 && r.wide && r.tall >= 118 && Math.abs(r.shape - 9 / 16) < .02, `${width}: ${JSON.stringify(r)}`) } await g.setViewportSize(was);
  await g.click('#plKs'); await g.waitForFunction(() => /^Rendering your video/.test(plK.textContent) && plE.textContent === 'Step 2 of 2'); assert.equal(await g.isVisible('#plKs'), false); await g.waitForSelector('#plG:not([hidden])', { timeout: 120000 }); assert.ok(asked > 6); const notes = await g.evaluate(() => did.filter(d => /^render(Note|End)$/.test(d[0]))); assert.equal(notes[0][1], 'Preparing'); assert.ok(notes.some(d => /^Step 1 of 2: downloading map, \d+%$/.test(d[1])) && notes.some(d => /^Step 2 of 2: rendering, \d+%/.test(d[1]))); assert.deepEqual(notes.at(-1).slice(0, 2), ['renderEnd', 'Your video is ready']);
  // With everything downloaded, and stopping halfway through a download
  slow = false; await g.click('#plS [data-p="4"]'); await g.click('#plV'); await g.waitForSelector('#plG:not([hidden])', { timeout: 120000 }); slow = true; await g.click('#plS [data-p="8"]'); await g.click('#plV'); await g.waitForFunction(() => did.filter(d => d[1] === 'Preparing').length === 3); await g.evaluate(() => onStopRender()); await g.waitForSelector('#plW', { state: 'hidden' }); assert.deepEqual((await g.evaluate(() => did.filter(d => d[0] === 'renderEnd'))).at(-1), ['renderEnd', '', '']); assert.ok(await g.isVisible('#plV'));
});

test('a long route is drawn right up to a stop the camera is close to, without a second line', async t => {
  const { g } = await app(t); const got = await g.evaluate(async () => {
    const out = []; for (const [A, B] of [[[-8, 31.63], [7.26, 43.7]], [[-122.42, 37.77], [-114.07, 51.05]], [[2.35, 48.86], [-122.42, 37.77]]]) for (const w of [38, 42, 60, 200, 900]) {
      const c = Film.camera(Film.vec(B), w / 6371, .5, 1080, 1920), r = await Film.route(A, B, 'plane'), lines = []; Film.trail({ moveTo: (x, y) => lines.push([[x, y]]), lineTo: (x, y) => lines.at(-1).push([x, y]) }, c, 1080, 1920, r, r.km);
      const inside = lines.flat().filter(p => p.every(Number.isFinite)), [x, y] = lines.at(-1)?.at(-1) || [], [X, Y] = Film.project(c, Film.vec(B)); out.push([lines.length, Math.hypot(x - X, y - Y) < 2, inside.length === lines.flat().length, lines.flat().every(p => p[1] > Y - 60 || B[1] < A[1])]);
    } return out });
  assert.ok(got.every(([n, ends, real, side]) => n === 1 && ends && real && side), JSON.stringify(got));
});

test('the zoom fits the trip: close for one area, further out across countries', async t => {
  const { g } = await app(t); const got = await g.evaluate(async () => {
    const G = Film.Globe(); G.sharp = true; const wide = async list => { const widths = [], was = G.draw, cv = document.createElement('canvas'); cv.width = 108; cv.height = 192; G.draw = c => { widths.push(c.w * 6371); return G.cv };
      const f = await Film.make({ trip: { name: 'T', stops: list.map(([x, y], i) => ({ name: 'S', ll: [x, y], c: 'PH', by: i ? 'plane' : undefined, pics: [] })) }, globe: G, flags: new Map(), borders: () => '', photo: async () => null, names: { id: c => c, name: c => c } }); for (let s = 0; s <= f.length; s += .1) f.draw(cv.getContext('2d'), s, 108, 192); G.draw = was; return Math.round(Math.min(...widths)) };
    return [await wide([[119.4, 11.19], [119.3167, 11.1556], [119.2833, 11.1667]]), await wide([[119.4, 11.19], [118.74, 9.74]]), await wide([[7.26, 43.71], [7.41, 43.74], [2.35, 48.86]])] });
  assert.ok(got[0] >= 4.5 && got[0] <= 8, String(got)); assert.ok(got[1] >= 38 && got[2] >= 36, String(got));
  // The same after a bad connection, and on the standard map: a day of island hopping still fills the picture
  const soft = await g.evaluate(async () => { const G = Film.Globe(), out = []; for (const how of ['bad', 'plain', 'off']) { G.sharp = how !== 'off'; G.plain = how === 'plain'; if (how === 'bad') Object.defineProperty(G, 'fine', { get: () => false, configurable: true }); const at = [], was = G.draw, cv = document.createElement('canvas'); cv.width = 108; cv.height = 192; G.draw = c => { at.push(c.w * 6371); return G.cv };
    const f = await Film.make({ trip: { name: 'T', stops: [[119.4, 11.19], [119.3167, 11.1556], [119.2833, 11.1667]].map(([x, y], i) => ({ name: 'S', ll: [x, y], c: 'PH', by: i ? 'boat' : undefined, pics: [] })) }, globe: G, flags: new Map(), borders: () => '', photo: async () => null, names: { id: c => c, name: c => c } }); for (let s = 1.2; s <= f.end; s += .1) f.draw(cv.getContext('2d'), s, 108, 192); f.draw(cv.getContext('2d'), f.length, 108, 192); G.draw = was; out.push(Math.round(Math.max(...at))) } return out });
  assert.ok(soft[0] <= 40 && soft[1] <= 45 && soft[2] <= 45, String(soft));
});

test('a phone whose video recorder fails or stops answering still gets its video, at a smaller size', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }]), { phone: true }), g = a.g; await g.evaluate(() => { localStorage.speed = '8' }); await a.render(); if (!await g.evaluate(async () => !!await Film.recorder())) return t.skip('this Chrome has no H.264');
  const next = await g.evaluate(async () => [(await Film.recorder({ codec: 'avc1.640028', width: 1080 }))?.width, (await Film.recorder({ codec: 'avc1.4d001f', width: 720 }))?.codec, await Film.recorder({ codec: 'avc1.42e01f', width: 720 })]); assert.deepEqual(next, [720, 'avc1.42e01f', null]);
  // The first setting breaks after a few frames, the second one works. Small sizes, to be quick
  await g.evaluate(() => { const V = VideoEncoder; window.sizes = []; let n = 0; Film.recorder = async was => { sizes.push(was ? was.width : 0); return !was ? { codec: 'avc1.42e01e', width: 270, height: 480, bitrate: 4e5, framerate: 30, avc: { format: 'avc' } } : was.width === 270 ? { codec: 'avc1.42e01e', width: 180, height: 320, bitrate: 4e5, framerate: 30, avc: { format: 'avc' } } : null };
    window.VideoEncoder = class extends V { configure(c) { this.big = c.width === 270; this.bad = c.width === 270 || window.broken; super.configure(c) } encode(...x) { if (this.bad && ++n > 12) throw new DOMException('gone', 'InvalidStateError'); super.encode(...x) } } });
  await g.click('#plV'); await g.waitForSelector('#plG:not([hidden])', { timeout: 60000 }); assert.deepEqual(await g.evaluate(() => sizes), [0, 270]);
  const v = await g.evaluate(() => { const b = atob(window.parts[0]); return [window.parts.length, b.slice(4, 8), did.filter(d => d[0] === 'renderEnd').length] }); assert.equal(v[1], 'ftyp', 'a fresh file, not the rest of the broken one'); assert.equal(v[2], 1);
  // Nothing works: it says so once, and the button is back
  await g.evaluate(() => { window.broken = true }); await g.click('#plS [data-p="4"]'); await g.click('#plV'); await g.waitForFunction(() => did.at(-1)[0] === 'keepOn' && did.at(-1)[1] === false && did.filter(d => d[0] === 'renderEnd').length === 2, null, { timeout: 60000 }); assert.equal(await g.evaluate(() => did.filter(d => d[0] === 'renderEnd').at(-1)[1]), 'The video was not made'); assert.ok(await g.isVisible('#plV'));
});

test('a city state is where the city is, also in trips made before, and no stop rests where the close-up map fades', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, stop('Monaco', [7.4, 43.7], 'MC', 'train'), stop('My pin', [7.4, 43.7], 'MC', 'walk'), stop('Italy', [12.8, 42.8], 'IT', 'train')] }])), g = a.g; await a.tab(); await g.waitForFunction(() => JSON.parse(localStorage['country-map']).trips[0].stops[1].at[0] === 7.41);
  const S = (await a.saved()).trips[0].stops; assert.deepEqual(S.map(s => s.at), [[2.35, 48.86], [7.41, 43.74], [7.4, 43.7], [12.8, 42.8]]);
  const at = await g.evaluate(async () => { const G = Film.Globe(), out = []; G.sharp = true; for (const d of [3.2, 4.2, 5, 5.8, 6.6, 7.6, 9]) { const was = G.draw, cv = document.createElement('canvas'); let w = 0; cv.width = 108; cv.height = 192; G.draw = c => { w = c.w * 6371; return G.cv };
    const f = await Film.make({ trip: { name: 'T', stops: [0, 1, 2].map(i => ({ name: 'S', ll: [10 + i * d, 0], c: 'GA', by: i ? 'plane' : undefined, pics: [] })) }, globe: G, flags: new Map(), borders: () => '', photo: async () => null, names: { id: c => c, name: c => c } }); let last = 0, still = []; for (let s = 1.5; s < f.end; s += 1 / 30) { f.draw(cv.getContext('2d'), s, 108, 192); if (last && Math.abs(w / last - 1) < .003) still.push(w); last = w } G.draw = was; out.push(still.filter(w => w > 262 && w < 310).length) } return out });
  assert.ok(at.every(n => n < 8), String(at));
});

test('a trip in the list is deleted by a swipe, with undo, or by holding it down, which asks first', async t => {
  const a = await app(t, file([{ id: 'a', name: 'One', from: '2026-03-01', stops: [PARIS, LYON] }, { id: 'b', name: 'Two', from: '2026-02-01', stops: [LYON] }, { id: 'c', name: 'Three', from: '2026-01-01', stops: [PARIS] }])), g = a.g; await a.tab();
  const cdp = await g.context().newCDPSession(g); if (process.env.SLOW) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW }); const ids = async () => (await a.saved()).trips.map(t => t.id), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await g.evaluate(() => { window.ev = []; for (const k of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) document.addEventListener(k, e => ev.push(`${k.slice(7)}${Math.round(e.clientX)},${Math.round(e.clientY)}@${Math.round(performance.now())}${e.isPrimary ? '' : '!'}${e.target.closest?.('.trip')?.dataset.trip || '-'}`), true) });
  const drag = async (id, [dx, dy], wait = 40) => { const b = await g.locator(`.trip[data-trip=${id}]`).boundingBox(), x = b.x + b.width - 60, y = b.y + b.height / 2; await Promise.all([touch('touchStart', x, y), touch('touchMove', x + dx / 8, y + dy / 8)]); /* no pause at the start, or it is a long press */ for (let i = 2; i <= 8; i++) { await touch('touchMove', x + dx * i / 8, y + dy * i / 8); await g.waitForTimeout(wait) } await touch('touchEnd'); await g.waitForTimeout(600) };
  // A slow machine can pause between touches, which would count as holding down, so holding waits until its own test
  await g.evaluate(() => { const real = setTimeout; window.noHold = true; window.setTimeout = (f, ms, ...r) => real(f, ms === 550 && window.noHold ? 1e8 : ms, ...r) });
  await drag('b', [-60, 0], 100); assert.deepEqual(await ids(), ['a', 'b', 'c'], 'a small push springs back'); assert.equal(await g.isVisible('#trp'), false); await drag('b', [20, -120]); await drag('b', [150, 0]); assert.deepEqual(await ids(), ['a', 'b', 'c'], 'scrolling and pushing right do nothing');
  await drag('b', [-240, 6]); await g.waitForFunction(() => JSON.parse(localStorage['country-map']).trips.length === 2).catch(async () => assert.fail('not deleted: ' + await g.evaluate(() => JSON.stringify([!ask.hidden, !trp.hidden, trips.scrollTop, trips.scrollHeight, ev.join(' ').slice(-2500)])))); assert.deepEqual(await ids(), ['a', 'c']); assert.equal(await g.isVisible('#trp'), false, 'the trip does not open'); assert.match(await g.innerText('#toast'), /Two deleted\s*Undo/); await g.click('#tU'); assert.deepEqual(await ids(), ['a', 'b', 'c'], 'back in its place'); await g.waitForSelector('.trip[data-trip=c]');
  const hold = async id => { await g.locator(`.trip[data-trip=${id}]`).evaluate(e => e.scrollIntoView({ block: 'center' })); await g.waitForTimeout(200); const b = await g.locator(`.trip[data-trip=${id}]`).boundingBox(); await touch('touchStart', b.x + 60, b.y + 30); await g.waitForTimeout(750); await touch('touchEnd'); await g.waitForSelector('#ask:not([hidden])') };
  await g.evaluate(() => { window.noHold = false });
  await hold('c'); assert.match(await g.innerText('#ask'), /Delete Three\?/); await g.waitForTimeout(400); assert.ok(await g.isVisible('#ask'), 'letting go does not close it'); await g.click('#kN'); assert.deepEqual(await ids(), ['a', 'b', 'c']); await hold('c'); await g.click('#kY'); await g.waitForTimeout(200); assert.deepEqual(await ids(), ['a', 'b']);
  await g.locator('.trip').first().tap(); assert.ok(await g.isVisible('#trp'), 'a tap still opens it');
});

test('landing in another country lights up its land in the colour of the route, for a moment and not at every stop', async t => {
  const { g } = await app(t); const got = await g.evaluate(async () => {
    const G = Film.Globe(); G.sharp = false; const box = [[[-3, 43], [8, 43], [8, 50], [-3, 50], [-3, 43]]], borders = (id, g) => { if (!id) return null; if (!g.has(id)) g.shape(id, box); return id }, tints = [], was = G.draw; G.draw = (c, b, s, tint) => { tints.push(tint?.a > .05 ? tint.id : ''); return was(c, b, s, tint) };
    const f = await Film.make({ trip: { name: 'T', stops: [['ES', -3.7, 40.4], ['FR', 7.2, 43.9], ['FR', 2.3, 48.8], ['ES', -3.7, 40.4]].map(([c, x, y], i) => ({ name: 'S', ll: [x, y], c, by: i ? 'plane' : undefined, pics: [] })) }, globe: G, flags: new Map(), borders, photo: async () => null, names: { id: c => c, name: c => c }, line: '#ff0000' }); const cv = document.createElement('canvas'); cv.width = 108; cv.height = 192; const x = cv.getContext('2d'); for (let s = 0; s < f.end; s += 1 / 30) f.draw(x, s, 108, 192); f.draw(x, f.length, 108, 192); G.draw = was;
    const c = Film.camera(Film.vec([2, 46.5]), 900 / 6371, .5, 200, 300); await G.need(c); const pix = tint => { const k = document.createElement('canvas'); k.width = 200; k.height = 300; const y = k.getContext('2d'); y.drawImage(G.draw(c, [], undefined, tint), 0, 0); return [[100, 150], [100, 290], [4, 150]].map(([a, b]) => [...y.getImageData(a, b, 1, 1).data].slice(0, 3)) };
    const runs = tints.filter((v, i) => v && v !== tints[i - 1]); return { runs, long: tints.filter(v => v === 'FR').length / 30, off: pix(null), on: pix({ id: 'FR', col: [1, 0, 0], a: .5 }) } });
  assert.deepEqual(got.runs, ['FR', 'ES', 'ES+FR'], 'and all of them on the map at the end'); assert.ok(got.long > .5 && got.long < 1.2, String(got.long)); assert.ok(got.on[0][0] > got.off[0][0] + 40 && got.on[0][1] < got.off[0][1], JSON.stringify(got)); assert.deepEqual(got.on[1], got.off[1], 'Spain and the sea stay as they are');
});

// A small picture with a date and a place in it, as a camera writes them
function shot(when, lat, lon, le = true) {
  const b = Buffer.alloc(260), w2 = (v, o) => le ? b.writeUInt16LE(v, o) : b.writeUInt16BE(v, o), w4 = (v, o) => le ? b.writeUInt32LE(v, o) : b.writeUInt32BE(v, o), tag = (o, t, k, n, v) => { w2(t, o); w2(k, o + 2); w4(n, o + 4); typeof v === 'string' ? b.write(v, o + 8, 'latin1') : w4(v, o + 8) };
  b.write(le ? 'II' : 'MM', 0, 'latin1'); w2(42, 2); w4(8, 4); w2(2, 8); tag(10, 0x8769, 4, 1, 40); tag(22, 0x8825, 4, 1, 80); w2(1, 40); tag(42, 0x9003, 2, 20, 60); b.write(when, 60, 'latin1');
  if (lat !== undefined) { w2(4, 80); tag(82, 1, 2, 2, lat < 0 ? 'S' : 'N'); tag(94, 2, 5, 3, 140); tag(106, 3, 2, 2, lon < 0 ? 'W' : 'E'); tag(118, 4, 5, 3, 170); for (const [v, o] of [[Math.abs(lat), 140], [Math.abs(lon), 170]]) { const d = Math.floor(v), m = Math.floor((v - d) * 60); [d, 1, m, 1, Math.round(((v - d) * 60 - m) * 60000), 1000].forEach((x, i) => w4(x, o + i * 4)) } }
  const head = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 0]); head.writeUInt16BE(b.length + 8, 4); return Buffer.concat([head, Buffer.from('Exif\0\0', 'latin1'), b, Buffer.from([0xff, 0xd9])]);
}
const roll = l => l.map(([d, lat, lon], i) => ({ name: `${i}.jpg`, mimeType: 'image/jpeg', buffer: shot(d, lat, lon, i % 2 === 0) }));

test('photos become trips: nearby ones are one stop, a long gap starts another trip, and nothing is sent', async t => {
  const a = await app(t), g = a.g, sent = []; g.on('request', r => { if (r.method() !== 'GET' || /googleapis|wikimedia|nasa|eox/.test(r.url())) sent.push(r.url()) }); await a.tab(); await g.click('#tSn'); assert.match(await g.innerText('#snB'), /never leave this device[\s\S]*No photo is ever uploaded to the internet/);
  await g.setInputFiles('#snF', roll([['2025:03:01 09:00:00', 35.68, 139.69], ['2025:03:01 15:00:00', 35.70, 139.77], ['2025:03:03 10:00:00', 35.01, 135.77], ['2025:06:10 10:00:00', -33.86, 151.21], ['2025:06:12 10:00:00', -34.60, -58.38], ['2025:06:12 12:00:00'], ['no date', 10, 10]]));
  await g.waitForSelector('#snR .tk', { timeout: 60000 }); assert.match(await g.innerText('#snR'), /2 trips found\s+2 photos had no date or place saved/); const rows = await g.$$eval('#snR .tk', e => e.map(x => x.innerText.replace(/\s+/g, ' ')));
  assert.match(rows[0], /Australia and Argentina 10 to 12 Jun 2025, 2 stops, 2 photos/); assert.match(rows[1], /Tokyo and Kyoto 1 to 3 Mar 2025, 2 stops, 3 photos/); assert.deepEqual(await a.saved().then(s => s.trips || []), []);
  await g.click('#snR .tk >> nth=0'); assert.equal(await g.innerText('#snP'), 'Add 1 trip'); await g.click('#snP'); const [trip] = (await a.saved()).trips; assert.equal((await a.saved()).trips.length, 1);
  assert.deepEqual([trip.name, trip.from, trip.to, trip.stops.map(s => [s.n, s.c]), trip.photos], ['Tokyo and Kyoto', '2025-03-01', '2025-03-03', [['Tokyo', 'JP'], ['Kyoto', 'JP']], undefined]); assert.ok(trip.stops[1].by); assert.ok(await g.isVisible('#trp')); assert.deepEqual(sent, []);
});

test('photos near home are left out, but a long family visit stays in its trip', async t => {
  const { g } = await app(t), got = await g.evaluate(() => { const l = []; for (let i = 0; i < 40; i++) l.push([new Date(Date.UTC(2024, 0, 3 + i * 9)).toISOString().slice(0, 19), -37.81, 144.96]); for (let i = 0; i < 12; i++) l.push([`2024-05-${String(10 + i).padStart(2, '0')}T10:00:00`, 23.02, 72.57]); for (let i = 0; i < 6; i++) l.push([`2022-05-0${1 + i}T10:00:00`, 23.02, 72.57]); const far = l.filter(p => p[1] > 0 || p[0] < '2024-05-10' || p[0] > '2024-05-22'); return {...Snaps.plan(far.map(Snaps.tidy)), all: far.length} });
  assert.equal(got.home, got.all - 18); assert.deepEqual(got.trips.map(t => [t.from, t.to, t.stops.length]), [['2022-05-01', '2022-05-06', 1], ['2024-05-10', '2024-05-21', 1]]);
});

test('photo trips can be closed, and photos without a place say why', async t => {
  const a = await app(t), g = a.g; await a.tab(); await g.click('#tSn'); await g.evaluate(() => onPlaces([['2025:03:01 09:00:00'], []])); await g.waitForSelector('#snR:not([hidden])'); assert.match(await g.innerText('#snR'), /No trips found[\s\S]*None of the 2 photos/); assert.equal(await g.innerText('#snP'), 'Choose other photos');
  await g.evaluate(() => appBack()); assert.equal(await g.isVisible('#snp'), false); assert.ok(await g.isVisible('#tSn')); assert.deepEqual((await a.saved()).trips || [], []);
});

test('when the phone hides where photos were taken, the app explains before asking', async t => {
  const a = await app(t), g = a.g; await a.tab(); await g.click('#tSn'); await g.evaluate(() => { window.onPlaces([[], []], true) }); await g.waitForSelector('#ask:not([hidden])'); assert.match(await g.innerText('#ask'), /only looks at the ones you pick[\s\S]*No photo is ever uploaded/);
  await g.click('#kN'); await g.waitForSelector('#snR:not([hidden])'); assert.match(await g.innerText('#snR'), /No trips found/);
});

test('the video ends as a globe that opens into a flat map, close to a small trip and wide for a long one', async t => {
  const { g } = await app(t); const got = await g.evaluate(async () => {
    const out = {}; for (const [k, wide, stops] of [['isles', false, [[119.4, 11.19], [119.3167, 11.1556], [119.2833, 11.1667]]], ['world', false, [[174.8, -36.8], [139.7, 35.7], [2.35, 48.86], [-74, 40.7]]], ['lying', true, [[8.5, 47.4], [16.4, 48.2]]], ['pacific', false, [[151.2, -33.9], [-157.9, 21.3], [-118.2, 34]]]]) {
      const G = Film.Globe(); G.sharp = false; const cams = [], was = G.draw; G.draw = c => { cams.push(c); return G.cv }; const [W, H] = wide ? [192, 108] : [108, 192], cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
      const f = await Film.make({ trip: { name: 'T', stops: stops.map((ll, i) => ({ name: 'S' + i, ll, c: 'FR', by: i ? 'plane' : undefined, pics: [] })) }, globe: G, flags: new Map(), borders: () => '', photo: async () => null, names: { id: c => c, name: c => c }, wide });
      f.draw(x, f.end - .1, W, H); for (let s = f.end; s <= f.length; s += .05) f.draw(x, s, W, H); f.draw(x, f.length, W, H); G.draw = was; const c = cams.at(-1), at = stops.map(ll => Film.project(c, Film.vec(ll))), jump = Math.max(...cams.slice(2).map((c, i) => Math.abs(Math.log(c.w / cams[i + 1].w))));
      out[k] = { km: c.w * 6371, before: cams[0].mo, flat: c.mo, ball: Math.max(...cams.filter(c => c.mo < .1).map(c => c.w * 6371)), inside: at.every(([a, b]) => a > 0 && b > 0 && a < W && b < H), jump, back: Math.max(...stops.map(ll => { const p = Film.project(c, Film.vec(ll)), q = Film.pickAt(c, p[0], p[1]); return Math.abs(((q[0] - ll[0]) % 360 + 540) % 360 - 180) + Math.abs(q[1] - ll[1]) })) } } return out });
  for (const [k, v] of Object.entries(got)) { assert.equal(v.before, 0, k); assert.equal(v.flat, 1, k); assert.ok(v.ball > 9500, `${k} shows the whole earth: ${v.ball}`); assert.ok(v.inside, k + ' has every stop in the picture'); assert.ok(v.jump < .6, `${k} never jumps: ${v.jump}`); assert.ok(v.back < .01, `${k}: a point leads back to its place, ${v.back}`) }
  assert.ok(got.isles.km < 30, String(got.isles.km)); assert.ok(got.world.km > 15000); assert.ok(got.pacific.km < 18000, 'the short way over the date line');
});

test('a video can be portrait or landscape, and the choice is kept', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }]), { phone: true }), g = a.g; await a.render(); assert.equal(await g.innerText('#plSh [aria-pressed=true]'), 'Portrait'); await g.click('#plSh [data-sh=wide]'); await g.waitForSelector('#plM', { state: 'hidden' }); if (await g.getAttribute('#plP', 'aria-label') === 'Pause') await g.click('#plP');
  const [w, h, W, H] = await g.evaluate(() => { const c = document.querySelector('#plC'), r = c.getBoundingClientRect(); return [c.width, c.height, r.width, r.height] }); assert.ok(Math.abs(w / h - 16 / 9) < .01 && Math.abs(W / H - 16 / 9) < .05, [w, h, W, H].join()); assert.equal(await g.evaluate(() => localStorage.shape), 'wide');
  assert.deepEqual(await g.evaluate(async () => { const c = await Film.recorder(null, true); return c && [c.width, c.height] }) || [1920, 1080], [1920, 1080]); assert.deepEqual(await g.evaluate(async () => { const c = await Film.recorder({ codec: 'avc1.640028', width: 1920, height: 1080 }); return c && [c.width, c.height] }) || [1280, 720], [1280, 720]);
});

const trips = (n, k = 'n') => Array.from({ length: n }, (_, i) => ({ id: k + i, name: `Trip ${i}`, stops: [PARIS, LYON] })), tripFile = (list, photos = {}, v = 1) => ({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'my-country-map', file: 'trips', v, trips: list, photos })) });
test('an import that would go over 200 trips changes nothing, and more than 200 saved trips are all kept', async t => {
  const a = await app(t, file(trips(199, 'old'))), g = a.g, ids = async () => (await a.saved()).trips.map(t => t.id); await a.tab();
  await g.setInputFiles('#tF', tripFile(trips(2))); await g.waitForSelector('#ask:not([hidden])'); assert.match(await g.innerText('#ask'), /1 trip over, so nothing was imported/); await g.click('#kY'); assert.equal((await ids()).length, 199);
  await g.setInputFiles('#tF', tripFile(trips(1))); await g.waitForFunction(() => JSON.parse(localStorage['country-map']).trips.length === 200); await g.setInputFiles('#tF', tripFile([{ id: 'old3', name: 'Changed', stops: [LYON] }])); await g.click('#kY'); await g.waitForFunction(() => JSON.parse(localStorage['country-map']).trips.some(t => t.name === 'Changed')); assert.equal((await ids()).length, 200);
  const b = await app(t, file(trips(203))), h = b.g; await b.tab(); assert.equal(await h.locator('.trip').count(), 203); await h.locator('.trip').first().click(); await h.fill('#tpN', 'New name'); await h.press('#tpN', 'Enter'); assert.equal((await b.saved()).trips.length, 203, 'none is dropped by the next change');
});

test('an import that can’t be saved leaves the old trip and its photo whole', async t => {
  const pic = PIC.toString('base64'), a = await app(t), g = a.g; await a.tab(); await g.setInputFiles('#tF', tripFile([{ id: 'a', name: 'Old', stops: [{ ...PARIS, pics: ['p1'] }] }], { p1: pic })); await g.waitForSelector('.trip'); const was = (await a.saved()).trips, keys = () => g.evaluate(() => new Promise(ok => { const q = indexedDB.open('trip-photos', 1); q.onsuccess = () => { const r = q.result.transaction('p').objectStore('p').getAllKeys(); r.onsuccess = () => ok(r.result) } })), had = await keys(); assert.deepEqual(was[0].stops[0].pics, had);
  await g.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'country-map' && !window.room) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v) } });
  for (const [stops, photos] of [[[PARIS], {}], [[{ ...LYON, pics: ['p1'] }], { p1: pic }]]) { await g.setInputFiles('#tF', tripFile([{ id: 'a', name: 'New', stops }], photos)); await g.click('#kY'); await g.waitForFunction(() => /Nothing was imported/.test(document.querySelector('#tT').textContent)); assert.deepEqual((await a.saved()).trips, was); assert.match(await g.innerText('.trip'), /Old/); await g.waitForTimeout(150); assert.deepEqual(await keys(), had) }
  await g.evaluate(() => { window.room = true }); await g.setInputFiles('#tF', tripFile([{ id: 'a', name: 'New', stops: [PARIS] }])); await g.click('#kY'); await g.waitForFunction(() => JSON.parse(localStorage['country-map']).trips[0].name === 'New'); await g.waitForTimeout(200); assert.deepEqual(await keys(), [], 'the old photo goes once the new trip is saved');
});

test('a trip file from a newer version is refused, and a missing photo is said before the export', async t => {
  const a = await app(t), g = a.g; await a.tab(); await g.setInputFiles('#tF', tripFile(trips(1), {}, 99)); await g.waitForFunction(() => /newer version/.test(document.querySelector('#tT').textContent)); assert.equal((await a.saved()).trips, undefined);
  await g.setInputFiles('#tF', tripFile([{ id: 'a', name: 'Lakes', stops: [{ ...PARIS, pics: ['gone1'] }] }])); await g.waitForSelector('.trip'); await g.click('#nav [data-v=settings]'); await g.click('#tOut'); await g.waitForSelector('#ask:not([hidden])'); assert.match(await g.innerText('#ask'), /1 photo missing[\s\S]*Lakes/); await g.click('#kN'); await g.click('#tOut'); const [d] = await Promise.all([g.waitForEvent('download'), g.click('#kY')]); assert.equal(d.suggestedFilename(), 'My trips.json');
});

test('a name still being typed survives a change in another tab and a reload, and a new trip keeps its draft', async t => {
  const a = await app(t, file([{ id: 'a', name: 'France by train', stops: [PARIS, LYON] }])), g = a.g, h = await g.context().newPage(); await h.goto(url); await h.waitForFunction(() => document.querySelector('#hb')?.children.length);
  await a.tab(); await g.click('.trip'); await g.click('#tpN'); await g.fill('#tpN', ''); await g.locator('#tpN').pressSequentially('Slow trains'); const again = g.waitForEvent('load'); await h.evaluate(() => { const d = JSON.parse(localStorage['country-map']); d.places.BR = { s: 'been' }; localStorage['country-map'] = JSON.stringify(d) }); await again; await g.waitForFunction(() => document.querySelector('#hb')?.children.length); let d = await a.saved(); assert.equal(d.trips[0].name, 'Slow trains'); assert.equal(d.places.BR.s, 'been'); await h.close();
  await a.tab(); await g.click('.trip'); await g.click('#tpN'); await g.keyboard.type(' too'); await g.reload(); d = await a.saved(); assert.match(d.trips[0].name, / ?too/);
  await g.waitForFunction(() => document.querySelector('#hb')?.children.length); await a.tab(); await g.click('#plus'); await g.fill('#nwN', 'Norway'); await g.fill('#nwS', '2027-06-01'); await g.evaluate(() => window.appBack()); await g.click('#plus'); assert.equal(await g.inputValue('#nwN'), 'Norway'); assert.equal(await g.inputValue('#nwS'), '2027-06-01'); await g.click('#nwG'); await g.evaluate(() => { window.appBack(); window.appBack() }); assert.match(await g.innerText('#tT'), /Norway is kept in Trips/); await g.click('#plus'); assert.equal(await g.inputValue('#nwN'), '', 'a made trip leaves an empty form');
});

test('the way between two stops is read out with its distance', async t => {
  const a = await app(t, file([{ id: 'a', name: 'Trip', stops: [PARIS, LYON] }])), g = a.g; await a.tab(); await g.click('.trip'); await g.waitForFunction(() => /\s(km|mi)\b/.test(document.querySelector('.tleg').textContent)); const [seen, said] = await g.evaluate(() => { const e = document.querySelector('.tleg'); return [e.textContent.trim(), e.getAttribute('aria-label')] }); assert.ok(said.startsWith(seen), said); assert.match(said, /to Lyon\. Change/);
});
