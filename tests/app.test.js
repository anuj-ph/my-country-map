// Runs the app's own screens in Chrome, with the Android side replaced by a small stand-in that can be told to fail.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const ASSETS = new URL('../app/src/main/assets/', import.meta.url);
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2' };
const YEAR = new Date().getFullYear();
let server, browser, url;

before(async () => {
  server = createServer(async (q, a) => {
    const p = q.url === '/' ? 'index.html' : q.url.slice(1);
    try { a.setHeader('content-type', TYPES[p.split('.').pop()] ?? 'text/plain'); a.end(await readFile(new URL(p, ASSETS))) } catch { a.statusCode = 404; a.end() }
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  url = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
});
after(async () => { await browser?.close(); server?.close() });

const file = (places = {}, more = {}) => JSON.stringify({ app: 'country-map', v: 4, places, towns: [], seen: [], goal: { n: 50, y: 2030, c: 'un' }, ...more });
const big = file({ FR: { s: 'been', y: [2020], n: 'Paris' }, DE: { s: 'been' }, JP: { s: 'want', y: [YEAR + 1] } });

// Opens the app with `stored` already saved. disk.fail and disk.bad make writes and reads fail.
async function app(t, stored = '', { width = 400, height = 860 } = {}) {
  const cx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true }), g = await cx.newPage(), errors = []; g.setDefaultTimeout(6000);
  g.on('pageerror', e => errors.push(e.message));
  await g.addInitScript(s => {
    if (!sessionStorage.on) { sessionStorage.on = 1; localStorage.main = s }
    const on = k => localStorage[k] === '1';
    window.Android = {
      load() { if (on('bad')) throw Error('io'); return localStorage.main || '' }, store(j) { if (on('fail')) throw Error('full'); localStorage.main = j },
      loadCopy() { return localStorage.copy || '' }, storeCopy(j) { if (on('fail')) throw Error('full'); localStorage.copy = j },
      setAside() { localStorage.aside = localStorage.main; delete localStorage.main }, exportText(x) { localStorage.text = x }, exportBackup(x) { localStorage.backup = x }, importBackup() {},
      sharePicture() {}, savePicture() {},
    };
  }, stored);
  await g.goto(url); await g.waitForFunction(() => document.querySelector('#hb')?.children.length);
  t.after(async () => { await cx.close(); assert.deepEqual(errors, [], 'no script errors') });
  const o = {
    g, saved: () => g.evaluate(() => JSON.parse(localStorage.main || '{}')), disk: (k, v) => g.evaluate(([k, v]) => { localStorage[k] = v ? '1' : '' }, [k, v]),
    restore: async (text, yes = true) => { await g.evaluate(x => { window.onBackup(x) }, text); await g.waitForTimeout(50); if (await g.isVisible('#ask')) await g.click(yes ? '#kY' : '#kN') },
    toast: async () => await g.isVisible('#toast') ? g.innerText('#tT') : '', add: async () => { if (!await g.isVisible('#add')) await g.click('#plus') },
    tick: async id => { await o.add(); await g.click(`#rows [data-t=${id}]`) }, open: async id => { await o.add(); await g.click(`#rows [data-id=${id}]`) },
    status: s => g.click(`#st [data-s="${s}"]`), page: v => g.click(`#nav [data-v=${v}]`),
    city: async q => { await o.add(); await g.click('#kind [data-k=t]'); await g.fill('#q', q); await g.click('#rows .tick >> nth=0'); await g.click('#kind [data-k=c]') },
  };
  return o;
}

test('an edit is saved and survives a restart', async t => {
  const a = await app(t); await a.tick('FR'); assert.equal((await a.saved()).places.FR.s, 'been');
  await a.g.reload(); await a.g.waitForSelector('#hb [data-id=FR]');
});

test('a failed save never claims success, and can be retried', async t => {
  const a = await app(t); await a.disk('fail', true); await a.tick('FR');
  assert.equal(await a.toast(), ''); assert.match(await a.g.innerText('#warn'), /not saved yet/); assert.deepEqual(await a.saved(), {});
  await a.disk('fail', false); await a.g.click('#wA');
  assert.equal((await a.saved()).places.FR.s, 'been'); assert.equal(await a.g.isVisible('#warn'), false);
});

for (const [name, stored, bad] of [['cannot be read', big, true], ['is damaged', big.slice(0, 60), false], ['is from a newer version', big.replace('"v":4', '"v":99'), false]])
  test(`nothing is overwritten when the saved file ${name}`, async t => {
    const a = await app(t, stored); if (bad) { await a.disk('bad', true); await a.g.reload(); await a.g.waitForSelector('#warn:not([hidden])') }
    assert.match(await a.g.innerText('#warn'), /could not be opened/); await a.tick('FJ'); await a.g.click('#aX');
    await a.page('settings'); await a.g.fill('#gN', '60'); await a.g.press('#gN', 'Tab');
    assert.equal(await a.g.evaluate(() => localStorage.main), stored);
    if (bad) { await a.disk('bad', false); await a.g.click('#wA'); assert.equal(await a.g.isVisible('#warn'), false); await a.page('home'); await a.g.waitForSelector('#hb [data-id=FR]') }
  });

test('restoring over an unreadable file sets it aside', async t => {
  const a = await app(t, '{oops'); await a.restore(big); assert.equal(Object.keys((await a.saved()).places).length, 3); assert.equal(await a.g.evaluate(() => localStorage.aside), '{oops');
});

test('undo takes back only its own change', async t => {
  const a = await app(t); await a.tick('DE'); await a.tick('FR'); await a.open('DE'); await a.g.fill('#nI', 'Berlin'); await a.g.click('#cX'); await a.g.click('#tU');
  assert.deepEqual((await a.saved()).places, { DE: { s: 'been', n: 'Berlin' } });
});

test('undo keeps a newer edit to the same country', async t => {
  const a = await app(t); await a.tick('FR'); await a.open('FR'); await a.g.fill('#nI', 'Lyon'); await a.g.click('#cX'); await a.g.click('#tU');
  assert.equal((await a.saved()).places.FR.n, 'Lyon'); assert.match(await a.toast(), /kept/);
});

test('undoing a city also undoes the country it marked', async t => {
  const a = await app(t); await a.city('tokyo'); assert.equal((await a.saved()).places.JP.s, 'been'); await a.g.click('#tU');
  const s = await a.saved(); assert.deepEqual([s.places, s.towns], [{}, []]);
});

test('restore asks first, and can be refused', async t => {
  const a = await app(t, big); await a.g.evaluate(x => { window.onBackup(x) }, file()); await a.g.waitForSelector('#ask:not([hidden])');
  assert.match(await a.g.innerText('#kB'), /2 countries visited, 1 planned[\s\S]*empty/); await a.g.click('#kN'); assert.equal((await a.saved()).places.FR.n, 'Paris');
});

test('a restore can be reversed after a restart', async t => {
  const a = await app(t, big); await a.restore(file({ IN: { s: 'been' } })); assert.deepEqual(Object.keys((await a.saved()).places), ['IN']);
  await a.g.reload(); await a.g.waitForSelector('#hb [data-id=IN]'); await a.page('settings'); await a.g.click('#unr'); await a.g.click('#kY');
  assert.equal((await a.saved()).places.FR.n, 'Paris');
});

test('nothing is replaced when the safety copy cannot be made', async t => {
  const a = await app(t, big); await a.disk('fail', true); await a.restore(file()); assert.match(await a.toast(), /nothing was changed/); assert.equal((await a.saved()).places.FR.n, 'Paris');
});

test('files from elsewhere are refused', async t => {
  const a = await app(t, big);
  for (const bad of ['', '[]', '{"places":{}}', big.slice(0, 50), big.replace('"v":4', '"v":9')]) { await a.restore(bad); assert.equal(await a.g.isVisible('#ask'), false); assert.match(await a.toast(), /backup/) }
  assert.equal((await a.saved()).places.FR.n, 'Paris');
});

test('a backup comes back exactly as it was', async t => {
  const a = await app(t, big); await a.city('tokyo'); await a.g.evaluate(() => { document.querySelector('#add').hidden = true }); await a.page('settings'); await a.g.click('#bOut');
  const b = await a.g.evaluate(() => localStorage.backup), c = await app(t); await c.restore(b); assert.deepEqual(await c.saved(), JSON.parse(b));
});

test('old backups with states still open, and say what is left out', async t => {
  const a = await app(t); await a.g.evaluate(x => { window.onBackup(x) }, JSON.stringify({ app: 'country-map', v: 1, places: { AU: { s: 'been', r: ['AU-VIC'] } }, goal: { n: 50, y: 2030, c: 'unva' } }));
  await a.g.waitForSelector('#ask:not([hidden])'); assert.match(await a.g.innerText('#kB'), /States and provinces/); await a.g.click('#kY'); assert.equal((await a.saved()).places.AU.s, 'been');
});

test('moving a country off Been warns before cities go', async t => {
  const a = await app(t); await a.city('tokyo'); await a.g.fill('#q', ''); await a.open('JP'); await a.status('want'); assert.match(await a.g.innerText('#kB'), /1 city/);
  await a.g.click('#kN'); assert.equal((await a.saved()).towns.length, 1); await a.status('want'); await a.g.click('#kY'); assert.equal((await a.saved()).towns.length, 0); await a.g.click('#tU'); assert.equal((await a.saved()).towns.length, 1);
});

test('plans never add to past totals, and expired plans add nothing', async t => {
  const a = await app(t, file({ FR: { s: 'been', y: [2020] }, ES: { s: 'want', y: [2021] }, IT: { s: 'been', y: [2022] }, PT: { s: 'want', y: [YEAR + 1] } })); await a.page('you');
  const rows = await a.g.$$eval('#sY .yr', e => e.map(x => [x.querySelector('b').firstChild.textContent, x.lastElementChild.textContent]));
  assert.deepEqual(rows, [['2020', '1'], ['2022', '2'], ['2021', '–'], [String(YEAR + 1), '3']]); assert.match(await a.g.textContent('#sP'), /to 3,/);
});

test('a future plan does not become a visit year', async t => {
  const a = await app(t, big); await a.open('JP'); await a.status('been'); assert.deepEqual((await a.saved()).places.JP.y, []);
  await a.g.fill('#yI', String(YEAR + 1)); await a.g.click('#yF button'); assert.match(await a.toast(), /not come yet/); assert.deepEqual((await a.saved()).places.JP.y, []);
});

test('a goal cannot be more than what counts', async t => {
  const a = await app(t); await a.page('settings'); await a.g.fill('#gN', '220'); await a.g.press('#gN', 'Tab'); assert.match(await a.toast(), /1 to 195/);
  await a.g.click('[data-opt=count]'); await a.g.click('#oB [data-c=all]'); await a.g.click('#oX'); await a.g.fill('#gN', '220'); await a.g.press('#gN', 'Tab'); assert.equal((await a.saved()).goal.n, 220);
  await a.g.click('[data-opt=count]'); await a.g.click('#oB [data-c=un]'); assert.equal((await a.saved()).goal.n, 195);
});

test('a UK visit moves to the nation picked, with its year and note', async t => {
  const a = await app(t, file({ GB: { s: 'been', y: [2019], n: 'Rain' } }, { opts: { uk: 4 } })); assert.match(await a.g.innerText('#hb'), /Which UK nations/); await a.g.click('[data-go=uk]'); await a.g.click('#rows [data-t=XSC]');
  assert.deepEqual((await a.saved()).places, { XSC: { s: 'been', y: [2019], n: 'Rain' } }); await a.g.click('#rows [data-t=XSC]'); await a.g.click('#kY'); assert.deepEqual((await a.saved()).places, {});
});

test('every country is counted once under each setting', async t => {
  const a = await app(t), n = () => a.g.textContent('#sO'); assert.equal(await n(), '/ 195'); await a.page('settings');
  await a.g.click('[data-opt=count]'); await a.g.click('#oB [data-c=all]'); assert.equal(await n(), '/ 250'); await a.g.click('#oX');
  await a.g.click('[data-opt=uk]'); await a.g.click('#oB [data-uk="4"]'); assert.equal(await n(), '/ 253'); await a.g.click('#oX');
  await a.g.click('[data-opt=dis]'); await a.g.click('#oB [data-d=TW][data-v=CN]'); assert.equal(await n(), '/ 252');
});

test('cities with the same name can be told apart, and long results can be paged', async t => {
  const a = await app(t); await a.add(); await a.g.click('#kind [data-k=t]'); await a.g.fill('#q', 'springfield');
  const subs = await a.g.$$eval('#rows .row small', e => e.map(x => x.textContent)); assert.equal(subs.length, 5); assert.equal(new Set(subs).size, 5);
  await a.g.fill('#q', 'a'); assert.equal(await a.g.locator('#rows .row').count(), 60); await a.g.click('#rows .more'); assert.equal(await a.g.locator('#rows .row').count(), 260);
});

test('focus goes into a window and comes back', async t => {
  const a = await app(t), at = () => a.g.evaluate(() => document.activeElement.id); await a.g.click('#plus'); await a.g.waitForTimeout(50); assert.equal(await at(), 'add'); assert.equal(await a.g.evaluate(() => document.querySelector('#nav').inert), true);
  await a.g.click('#aX'); await a.g.waitForTimeout(50); assert.equal(await at(), 'plus'); assert.equal(await a.g.evaluate(() => document.querySelector('#nav').inert), false);
});

for (const [width, height] of [[320, 568], [400, 860], [640, 360], [800, 360], [915, 412], [1280, 800]])
  test(`everything can be reached at ${width} by ${height}`, async t => {
    const a = await app(t, big, { width, height });
    const m = await a.g.evaluate(async () => {
      const box = id => document.getElementById(id).getBoundingClientRect(), home = document.getElementById('home'), nav = box('nav'), tabs = box('tabs');
      home.scrollTop = 1e6; await new Promise(requestAnimationFrame); const last = [...home.querySelectorAll('.item')].pop().getBoundingClientRect();
      return { wide: document.documentElement.scrollWidth <= innerWidth, room: nav.top - tabs.bottom, last: nav.top - last.bottom };
    });
    assert.ok(m.wide, 'no sideways scroll'); assert.ok(m.room > 60, `space for the list: ${m.room}`); assert.ok(m.last >= 0, `last row clear of the bar: ${m.last}`);
  });
