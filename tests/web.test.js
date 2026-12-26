import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';

// The website and the app in a browser, served the way GitHub Pages does it
const ROOT = new URL('../', import.meta.url), BASE = '/my-country-map/';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', png: 'image/png', webp: 'image/webp', webmanifest: 'application/manifest+json' };
let server, browser, url;

before(async () => {
  server = createServer(async (q, a) => {
    let p = decodeURI(q.url.split('?')[0]).replace(BASE, ''); if (!p || p.endsWith('/')) p += 'index.html';
    try { const b = await readFile(new URL(p, ROOT)); a.setHeader('content-type', TYPES[p.split('.').pop()] ?? 'text/plain'); a.end(b) } catch { a.statusCode = 404; a.end() }
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  url = `http://127.0.0.1:${server.address().port}${BASE}`;
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
});
after(async () => { await browser?.close(); server?.close() });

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
  assert.equal(await g.innerText('#n'), '2'); assert.equal(await g.innerText('#start'), 'Keep these 2 countries');
  await g.click('#start'); await ready(g);
  assert.deepEqual(Object.keys((await saved(g)).places).sort(), ['JP', 'KE']);
});

test('the home page never replaces a map that is already there', async t => {
  const mine = JSON.stringify({ app: 'country-map', v: 5, places: { FR: { s: 'been', y: [2020] } }, towns: [], seen: [] });
  const g = await visit(t, '', { stored: mine }); await g.waitForSelector('#track li');
  assert.equal(await g.innerText('#start'), 'Open my map'); assert.equal(await g.innerText('#n'), '1');
  await g.click('#start'); await ready(g); assert.deepEqual(Object.keys((await saved(g)).places), ['FR']);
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

for (const [name, width, height] of [['phone', 360, 740], ['tablet', 820, 1180], ['computer', 1920, 1080]]) test(`no page scrolls sideways on a ${name}`, async t => {
  const g = await visit(t, '', { width, height }); await g.waitForSelector('#track li');
  const wide = () => g.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(await wide() <= 0);
  await g.goto(url + 'docs/'); assert.ok(await wide() <= 0);
});
