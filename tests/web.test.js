import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { linked } from './hash.mjs';
import { chromium } from 'playwright-core';

// The website and the app in a browser, served the way GitHub Pages does it
const ROOT = new URL('../', import.meta.url), BASE = '/my-country-map/';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp', webmanifest: 'application/manifest+json' };
let server, browser, url, stall = false;

before(async () => {
  server = createServer(async (q, a) => {
    if (stall) return; // accepted, never answered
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
