import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { linked } from './hash.mjs';
import { chromium } from 'playwright-core';

// The website and the app in a browser, served the way GitHub Pages does it
const ROOT = new URL('../', import.meta.url), BASE = '/my-country-map/';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp', webmanifest: 'application/manifest+json' };
let server, browser, url, stall = false, slow = false;

before(async () => {
  server = createServer(async (q, a) => {
    if (stall) return; // accepted, never answered
    if (slow && q.url.includes('cities.json')) await new Promise(r => setTimeout(r, 1200));
    let p = decodeURI(q.url.split('?')[0]).replace(BASE, ''); if (!p || p.endsWith('/')) p += 'index.html';
    try { const b = await readFile(new URL(p, ROOT)); a.setHeader('content-type', TYPES[p.split('.').pop()] ?? 'text/plain'); a.end(b) } catch { a.statusCode = 404; a.end() }
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  url = `http://127.0.0.1:${server.address().port}${BASE}`;
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
});
after(async () => { await browser?.close(); server?.closeAllConnections(); server?.close() });

async function visit(t, path = '', { width = 1440, height = 900, stored = '' } = {}) {
  const cx = await browser.newContext({ viewport: { width, height } }), g = await cx.newPage(), errors = []; g.setDefaultTimeout(8000);
  g.on('pageerror', e => errors.push(e.message)); g.on('response', r => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()));
  await g.addInitScript(s => { if (s && !localStorage['country-map']) { localStorage['country-map'] = s; localStorage.hello = '1' } }, stored);
  await g.goto(url + path);
  t.after(async () => { await cx.close(); assert.deepEqual(errors, [], 'nothing failed to load or run') });
  return g;
}
const ready = g => g.waitForFunction(() => document.querySelector('#hb')?.children.length);
const saved = g => g.evaluate(() => JSON.parse(localStorage['country-map'] || 'null'));

test('the home page is only about the app, and its buttons open it', async t => {
  const g = await visit(t); await g.waitForSelector('#track li'); assert.equal(await g.locator('main input, main form').count(), 0);
  for (const b of ['.open', '#hero .get [href="map/"]']) { await g.goto(url); await g.click(b); await ready(g); await g.waitForURL('**/map/') }
  await g.goto(url); assert.deepEqual(await g.$$eval('#hero .get img', e => e.map(i => i.naturalWidth > 0 && i.alt)), ['Open the web app', 'Get it on Google Play', 'App Store']); await g.click('#hero .get [href="docs/"]'); assert.ok(g.url().endsWith('/docs/'));
});

test('the globe shows sea and land while it turns', async t => {
  const g = await visit(t); await g.waitForSelector('.leaf svg');
  for (let i = 0; i < 8; i++) {
    const sea = await g.evaluate(() => { const c = document.getElementById('globe'), n = c.width, d = c.getContext('2d').getImageData(n * .2, n * .2, n * .6, n * .6).data; let k = 0; for (let i = 0; i < d.length; i += 400) if (d[i] < 60 && d[i + 1] > 90) k++; return k / (d.length / 400) });
    assert.ok(sea > .2 && sea < .95, `${Math.round(sea * 100)}% sea`); await g.waitForTimeout(350);
  }
});

test('the heading never covers the logo', async t => {
  const g = await visit(t); for (const [width, height] of [[1366, 650], [1440, 700], [1920, 800], [1024, 700], [360, 640]]) { await g.setViewportSize({ width, height }); assert.ok(await g.evaluate(() => document.getElementById('h').getBoundingClientRect().top - document.getElementById('bar').getBoundingClientRect().bottom) >= 0, `${width} by ${height}`) }
});

test('two tabs never undo each other', async t => {
  const g = await visit(t, 'map/', { stored: JSON.stringify({ app: 'country-map', v: 5, places: { FR: { s: 'been' } }, towns: [], seen: [] }) }); await ready(g);
  const h = await g.context().newPage(); await h.goto(url + 'map/'); await ready(h);
  const tick = async (p, id) => { await p.click('#plus'); await p.click(`#rows [data-t=${id}]`) };
  await tick(g, 'JP'); await h.waitForTimeout(1200); await ready(h); await tick(h, 'KE');
  assert.deepEqual(Object.keys((await saved(h)).places).sort(), ['FR', 'JP', 'KE']);
});

test('the app opens at /map/ and works again after a reload with no internet', async t => {
  const g = await visit(t, 'map/', { stored: JSON.stringify({ app: 'country-map', v: 5, places: { FR: { s: 'been' } }, towns: [], seen: [] }) });
  await ready(g); assert.ok(g.url().endsWith('/my-country-map/map/'));
  await g.evaluate(() => navigator.serviceWorker.ready); await g.reload(); await ready(g); await g.waitForTimeout(800);
  await g.context().setOffline(true); await g.reload(); await ready(g); assert.equal(await g.innerText('#hb b'), '1');
});

test('on a computer the list sits beside the map', async t => {
  const g = await visit(t, 'map/', { stored: JSON.stringify({ app: 'country-map', v: 5, places: { FR: { s: 'been' } }, towns: [], seen: [] }) }); await ready(g);
  await g.click('#plus'); const [l, m] = await g.evaluate(() => ['#add', '#map'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width } }));
  assert.ok(l.right <= m.left + 1, 'they do not overlap'); assert.ok(m.width > 700, 'the map keeps most of the screen');
});

test('links carry a code for the newest files', async () => {
  for (const [f, s] of Object.entries(await linked())) assert.equal(await readFile(new URL(f, ROOT), 'utf8'), s, `run node tests/hash.mjs to update ${f}`);
});

test('the saved app opens when the internet stalls', async t => {
  const g = await visit(t, 'map/', { stored: JSON.stringify({ app: 'country-map', v: 5, places: { FR: { s: 'been' } }, towns: [], seen: [] }) }); await ready(g);
  await g.evaluate(() => navigator.serviceWorker.ready); await g.reload(); await ready(g); await g.waitForTimeout(800);
  stall = true; t.after(() => { stall = false }); const from = Date.now(); await g.reload({ timeout: 20000, waitUntil: 'commit' }); await g.waitForFunction(() => document.querySelector('#hb')?.children.length, null, { timeout: 15000 });
  assert.ok(Date.now() - from < 9000, `took ${Date.now() - from} ms`); stall = false;
});

for (const [name, width, height] of [['phone', 360, 740], ['tablet', 820, 1180], ['computer', 1920, 1080]]) test(`no page scrolls sideways on a ${name}`, async t => {
  const g = await visit(t, '', { width, height }); await g.waitForSelector('#track li');
  const wide = () => g.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(await wide() <= 0);
  await g.goto(url + 'docs/'); assert.ok(await wide() <= 0);
});

test('the share picture can be saved from the web app', async t => {
  const g = await visit(t); await g.goto(url + 'map/'); await ready(g); await g.evaluate(() => { document.querySelector('#hi').hidden = true }); await g.click('#nav [data-v=az]'); await g.click('#az [data-share]'); await g.waitForFunction(() => !document.querySelector('#pS').disabled);
  const [d] = await Promise.all([g.waitForEvent('download'), g.locator('#pS').click()]); assert.equal(d.suggestedFilename(), 'my-country-map.png'); assert.equal((await readFile(await d.path())).subarray(1, 4).toString(), 'PNG');
});

const TRIPS = JSON.stringify({ app: 'country-map', v: 5, places: { FR: { s: 'been', y: [2020] }, JP: { s: 'been' } }, towns: [], seen: [], goal: { n: 50, y: 2030, c: 'un' } });

test('the Back button closes what is open before it leaves the web app', async t => {
  const g = await visit(t, '', { width: 390, height: 844, stored: TRIPS }), wait = () => g.waitForTimeout(250), back = async () => { await g.goBack(); await wait() };
  await g.click('#hero .get [href="map/"]'); await ready(g); await g.waitForURL('**/map/');
  await g.click('#nav [data-v=settings]'); await g.click('[data-opt=dis]'); await g.click('#oB [data-go=src]'); await wait(); assert.equal(await g.innerText('#oX'), '‹');
  await back(); assert.equal(await g.innerText('#oT'), 'Disputed territories'); await back(); assert.equal(await g.isVisible('#opt'), false); assert.ok(await g.isVisible('#settings')); await back(); assert.ok(await g.isVisible('#home')); assert.ok(g.url().endsWith('/map/'));
  await g.click('#plus'); await wait(); await g.click('#aX'); await wait(); await g.click('#plus'); await wait(); await back(); assert.equal(await g.isVisible('#add'), false); assert.ok(g.url().endsWith('/map/')); await back(); assert.ok(g.url().endsWith('/my-country-map/'));
});

test('on a computer the side menu works while a list or page is open', async t => {
  const g = await visit(t, 'map/', { stored: TRIPS }); await ready(g);
  await g.click('#plus'); assert.equal(await g.evaluate(() => document.activeElement.id), 'q'); await g.click('#nav [data-v=badges]'); assert.equal(await g.isVisible('#add'), false); assert.ok(await g.isVisible('#badges'));
  await g.click('#stb'); await g.click('#nav [data-v=trips]'); assert.equal(await g.isVisible('#stm'), false); assert.ok(await g.isVisible('#trips')); await g.goBack(); await g.waitForTimeout(250); assert.ok(await g.isVisible('#stm'));
});

test('a country’s page does not cover the country', async t => {
  for (const [width, height] of [[1024, 768], [1440, 900]]) {
    const g = await visit(t, 'map/', { width, height, stored: TRIPS }); await ready(g); await g.click('#hb [data-id=FR]'); await g.waitForTimeout(700);
    const ok = await g.evaluate(() => { const [x, y] = xyOf([2.3, 46.6]), s = document.querySelector('#sheet').getBoundingClientRect(), m = document.querySelector('#cv').getBoundingClientRect(); return !(x > s.left && x < s.right && y > s.top && y < s.bottom) && x > m.left && x < m.right && y > m.top && y < m.bottom }); assert.ok(ok, `${width}`);
  }
});

test('a reload comes back to the same tab, and settings lead to help', async t => {
  const g = await visit(t, 'map/', { width: 390, height: 844, stored: TRIPS }); await ready(g); await g.click('#nav [data-v=settings]');
  assert.deepEqual(await g.$$eval('#settings [data-url]', e => e.map(b => new URL(b.dataset.url).pathname)), ['/docs/', '/']); await g.waitForTimeout(250); await g.reload(); await g.waitForFunction(() => document.querySelector('#hb')?.children.length); assert.ok(await g.isVisible('#settings')); assert.ok(g.url().endsWith('/map/'));
});

test('the app still works when the browser blocks saved data, and says so', async t => {
  const cx = await browser.newContext(), g = await cx.newPage(); t.after(() => cx.close()); await g.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no') } }));
  await g.goto(url + 'map/'); await g.waitForSelector('#warn:not([hidden])'); assert.match(await g.innerText('#wT'), /blocking saved data/); assert.equal(await g.isVisible('#wN'), false);
});

test('a map that does not load offers to try again', async t => {
  const cx = await browser.newContext({ serviceWorkers: 'block' }), g = await cx.newPage(); t.after(() => cx.close()); await g.route('**/data/world.json*', r => r.abort()); await g.goto(url + 'map/'); await g.waitForSelector('#again'); await g.unroute('**/data/world.json*'); await g.click('#again'); await g.waitForFunction(() => document.querySelector('#hb .two, #hb .empty button')); assert.equal(await g.locator('#again').count(), 0);
});

test('the guide, privacy and licences are pages of the website with every link working', async t => {
  for (const p of ['guide/', 'privacy/', 'licences/', 'docs/', '']) {
    const g = await visit(t, p), links = await g.$$eval('a[href]', e => e.map(a => a.href).filter(h => h.startsWith(location.origin)));
    for (const l of new Set(links)) { const [to, id] = l.split('#'), r = await g.request.get(to); assert.ok(r.ok(), `${p}: ${l}`); if (id && !['report'].includes(id)) assert.match(await r.text(), new RegExp(`id="${decodeURIComponent(id)}"`), l) }
  }
});

test('the guide finds topics by search, marks where you are, and old links to the trips guide still work', async t => {
  const g = await visit(t, 'guide/'); const all = await g.locator('article:visible').count(); assert.ok(all >= 45); await g.fill('#find', 'passport'); const n = await g.locator('article:visible').count(); assert.ok(n > 0 && n < 12); assert.ok(await g.isVisible('#open-your-passport')); await g.fill('#find', 'qqqq'); assert.ok(await g.isVisible('#none')); await g.fill('#find', ''); assert.equal(await g.locator('article:visible').count(), all);
  assert.deepEqual(await g.$$eval('article img', l => l.filter(i => !i.alt).length), 0); await g.goto(url + 'guide/trips/#make-a-video'); await g.waitForURL('**/guide/#make-a-video'); assert.ok(await g.isVisible('#make-a-video'));
});

test('an open web app moves to a new version by itself, but not while something is open', async t => {
  const g = await visit(t, 'map/', { width: 390, height: 844, stored: TRIPS }); await ready(g); await g.evaluate(() => navigator.serviceWorker.ready); await g.waitForFunction(() => navigator.serviceWorker.controller); await g.reload(); await g.waitForURL('**/map/'); await ready(g); await g.waitForTimeout(1500);
  await g.evaluate(() => { window.same = 1; navigator.serviceWorker.dispatchEvent(new Event('controllerchange')) }); await g.waitForTimeout(800); assert.equal(await g.evaluate(() => window.same), 1);
  await g.click('#plus'); await g.evaluate(() => { document.querySelector('script[src*="app.js"]').setAttribute('src', 'app.js?00000000'); navigator.serviceWorker.dispatchEvent(new Event('controllerchange')) }); await g.waitForTimeout(1500); assert.equal(await g.evaluate(() => window.same), 1);
  await g.click('#aX'); await g.waitForFunction(() => !window.same, null, { timeout: 9000 }); await ready(g); await g.waitForURL('**/map/');
});

test('the iPhone tip covers nothing, closes with its cross and stays closed', async t => {
  const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }), g = await cx.newPage(); t.after(() => cx.close());
  await g.goto(url + 'map/'); await g.waitForSelector('#hi:not([hidden])'); await g.waitForSelector('#ios', { state: 'attached' });
  assert.equal(await g.evaluate(() => { const r = document.querySelector('#hi .btn:not(.alt)').getBoundingClientRect(); return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest('#ios') }), false);
  await g.click('#hi button:has-text("Skip")'); assert.equal(await g.evaluate(() => getComputedStyle(document.querySelector('#ios')).position), 'static');
  await g.click('#ios button'); assert.equal(await g.locator('#ios').count(), 0); await g.reload(); await g.waitForFunction(() => document.querySelector('#hb')?.children.length); assert.equal(await g.locator('#ios').count(), 0);
});

test('every button named in the instructions is in the app', async () => {
  const at = f => readFile(new URL('../' + f, import.meta.url), 'utf8'), plain = s => s.replace(/<[^>]+>/g, '\n').replaceAll('’', "'"), app = plain(await at('app/src/main/assets/index.html')) + (await Promise.all(['app', 'trips', 'film', 'web', 'travel', 'city'].map(f => at(`app/src/main/assets/${f}.js`)))).join('\n').replaceAll('’', "'");
  const other = new Set(['Next', 'Each email', 'No email', 'My membership settings', 'Assets', 'Install', 'Open', 'Subscription']), missing = [];
  for (const f of ['README', 'TRIPS']) for (const line of (await at(`guide/${f}.md`)).split('\n')) { if (/^\*\*/.test(line)) continue; for (const [, b] of line.matchAll(/\*\*([^*]+)\*\*/g)) for (const part of b.replace(/:$/, '').split(' > ')) if (!other.has(part) && !/^\[|^(On Android|In a browser|Without it|.* rim(| made of dashes))$/.test(part) && !app.includes(part)) missing.push(`${f}: ${part}`) }
  assert.deepEqual(missing, []);
});

test('links to other websites open in a new tab, and the app stays as it was', async t => {
  const g = await visit(t, 'map/', { width: 390, height: 844, stored: SOME }); await g.waitForSelector('#hb .msm'); await g.context().route(u => u.hostname.endsWith('wikipedia.org'), r => r.fulfill({ body: 'ok' }));
  await g.click('#nav [data-v=home]'); await g.evaluate(() => openCol('unesco')); await g.click('#col [data-sp] >> nth=0').catch(() => g.click('#cr .go >> nth=0')); await g.waitForSelector('#qA [data-url]');
  const [p] = await Promise.all([g.context().waitForEvent('page'), g.click('#qA [data-url]')]); await p.waitForLoadState(); assert.match(p.url(), /wikipedia\.org/); assert.equal(await g.isVisible('#sheet'), false); assert.equal(await g.isVisible('#psh'), true);
});

test('a country opens from another tab after a reload there', async t => {
  const g = await visit(t, 'map/', { width: 390, height: 844, stored: SOME }); await g.waitForSelector('#hb .msm'); await g.click('#nav [data-v=badges]'); await g.reload(); await g.waitForSelector('#nav [data-v=badges][aria-current], #nav [data-v=badges]');
  await g.waitForFunction(() => document.body.classList.contains('ready')); await g.evaluate(() => open('FR', true)); assert.equal(await g.innerText('#viL'), 'Go-to guide');
});
const SOME = JSON.stringify({ app: 'country-map', v: 5, places: { FR: { s: 'been', t: 5 } }, towns: [], seen: [], wish: [], log: {}, goal: { n: 50, y: 2030, c: 'un' } });
