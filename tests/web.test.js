import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';

// The website and the app in a browser, served the way GitHub Pages does it
const ROOT = new URL('../', import.meta.url), BASE = '/my-country-map/';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', png: 'image/png', webp: 'image/webp', webmanifest: 'application/manifest+json' };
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
const add = async (g, name) => { await g.fill('#q', name); await g.press('#q', 'Enter') };
const ready = g => g.waitForFunction(() => document.querySelector('#hb')?.children.length);
const saved = g => g.evaluate(() => JSON.parse(localStorage['country-map'] || 'null'));

test('countries picked on the home page open in the app', async t => {
  const g = await visit(t); await g.waitForSelector('#track li');
  await add(g, 'Kenya'); await add(g, 'japan');
  assert.equal(await g.innerText('#n'), '2'); assert.equal(await g.innerText('#start'), 'Keep all 2 in the web app');
  await g.click('#start'); await ready(g);
  assert.deepEqual(Object.keys((await saved(g)).places).sort(), ['JP', 'KE']);
});

test('the home page never replaces a map that is already there', async t => {
  const mine = JSON.stringify({ app: 'country-map', v: 5, places: { FR: { s: 'been', y: [2020] } }, towns: [], seen: [] });
  const g = await visit(t, '', { stored: mine }); await g.waitForSelector('#track li');
  assert.equal(await g.innerText('#start'), 'Open web app'); assert.equal(await g.innerText('#n'), '1');
  await g.click('#start'); await ready(g); assert.deepEqual(Object.keys((await saved(g)).places), ['FR']);
});

test('every link to the app keeps the countries picked, even after opening it empty', async t => {
  const empty = JSON.stringify({ app: 'country-map', v: 5, places: {}, towns: [], seen: [], opts: { uk: 1, home: 'AU' } });
  const g = await visit(t, '', { stored: empty }); await g.waitForSelector('#track li'); await add(g, 'Kenya'); await g.click('.open'); await ready(g);
  const s = await saved(g); assert.deepEqual(Object.keys(s.places), ['KE']); assert.equal(s.opts.home, 'AU', 'settings stay');
});

test('common names find the right country, and unclear ones ask', async t => {
  const g = await visit(t); await g.waitForSelector('#track li');
  const said = q => g.evaluate(q => { document.getElementById('q').value = q; document.getElementById('q').dispatchEvent(new Event('input')); document.getElementById('find').requestSubmit(); return document.getElementById('q').validationMessage || document.getElementById('undo').textContent }, q);
  for (const [q, name] of [['UK', 'United Kingdom'], ['us', 'United States'], ['America', 'United States'], ['Turkey', 'Türkiye'], ['holland', 'Netherlands'], ['Trinidad & Tobago', 'Trinidad and Tobago'], ['St Lucia', 'Saint Lucia'], ['The Gambia', 'Gambia'], ['Curacao', 'Curaçao'], ['Niger', 'Niger'], ['Cote d\'Ivoire', 'Ivory Coast']]) assert.equal(await said(q), `Remove ${name}`, q);
  assert.match(await said('Korea'), /Which one: .*North Korea.*South Korea/); assert.match(await said('a'), /little more/); assert.match(await said('Narnia'), /spelling/);
  const n = +await g.innerText('#n'); await said('Fiji'); assert.equal(+await g.innerText('#n'), n + 1); await g.click('#undo'); assert.equal(+await g.innerText('#n'), n);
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

test('the home page asks for the newest styles and script', async () => {
  const page = await readFile(new URL('index.html', ROOT), 'utf8');
  for (const f of ['site/home.css', 'site/home.js']) assert.ok(page.includes(`${f}?${createHash('sha256').update(await readFile(new URL(f, ROOT))).digest('hex').slice(0, 8)}"`), `update the ${f} link in index.html`);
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
