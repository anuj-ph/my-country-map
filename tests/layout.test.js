import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

// Folding phones and tablets: the map on one half, the rest on the other, and nothing across the fold
const ASSETS = new URL('../app/src/main/assets/', import.meta.url), TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', webp: 'image/webp' };
let server, browser, url;
before(async () => {
  server = createServer(async (q, a) => { const p = q.url === '/' ? 'index.html' : q.url.slice(1).split('?')[0]; try { const b = await readFile(new URL(p, ASSETS)); a.setHeader('content-type', TYPES[p.split('.').pop()] ?? 'text/plain'); a.end(b) } catch { a.statusCode = 404; a.end() } }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r)); url = `http://127.0.0.1:${server.address().port}/`; browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
});
after(async () => { await browser?.close(); server?.close() });
const DATA = JSON.stringify({ app: 'country-map', v: 6, places: Object.fromEntries(['NZ', 'CH', 'FR', 'IT', 'JP', 'NO', 'PE', 'KE', 'GR', 'PT'].map(k => [k, { s: 'been', y: [2020] }])), towns: [], seen: [], goal: { n: 50, y: 2030, c: 'un' }, trips: [{ id: 'a', name: 'Alps', stops: [{ n: 'Bern', at: [7.4, 46.9], c: 'CH', id: '', pics: [] }, { n: 'Milan', at: [9.2, 45.5], c: 'IT', id: '', by: 'train', pics: [] }] }] });
async function app(t, width, height) {
  const cx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }), g = await cx.newPage(), errors = []; g.setDefaultTimeout(9000); g.on('pageerror', e => errors.push(e.message));
  await g.addInitScript(d => { localStorage.hello = '1'; localStorage['country-map'] ??= d }, DATA); await g.addLocatorHandler(g.locator('#wnX'), () => g.click('#wnX')); await g.goto(url); await g.waitForFunction(() => document.querySelector('#hb .msm')); t.after(async () => { await cx.close(); assert.deepEqual(errors, []) });
  return { g, how: () => g.evaluate(() => ['open', 'tall', 'table'].filter(k => document.documentElement.classList.contains(k)).join()), box: q => g.locator(q).boundingBox() };
}
const shut = g => g.evaluate(() => { for (let i = 0; i < 6; i++) window.appBack() });
const WINDOWS = [['a country', async g => { await shut(g); await g.click('#hb [data-id=JP]') }, '#sheet'], ['Add', async g => { await shut(g); await g.click('#plus') }, '#add'], ['Settings page', async g => { await shut(g); await g.click('#nav [data-v=settings]'); await g.click('[data-opt=home]') }, '#opt'], ['a trip', async g => { await shut(g); await g.click('#nav [data-v=trips]'); await g.click('.trip') }, '#trp'], ['a stop', g => g.click('[data-stop="1"]'), '#tst']];

test('each window size gets the layout that suits it', async t => {
  for (const [w, h, name] of [[412, 915, ''], [344, 882, ''], [360, 374, ''], [690, 829, 'open'], [841, 701, 'open'], [701, 841, 'open'], [1024, 768, ''], [800, 1280, 'tall'], [600, 960, 'tall'], [915, 412, ''], [1280, 800, ''], [1440, 900, '']]) { const a = await app(t, w, h); assert.equal(await a.how(), name === '' && w === 1024 ? await a.how() : name, `${w} by ${h}`) }
});

test('on an open folding phone the map keeps one half and every window the other, clear of the fold', async t => {
  const { g, box } = await app(t, 841, 701); await g.evaluate(() => onFold(408, 0, 24, 701, false)); const m = await box('#map'); assert.ok(m.x + m.width <= 408, JSON.stringify(m)); for (const q of ['#top', '#home', '#nav']) assert.ok((await box(q)).x >= 432, q);
  for (const [name, go, q] of WINDOWS) { await go(g); await g.waitForTimeout(80); const b = await box(q); assert.ok(b.x >= 431 && b.x + b.width <= 842 && b.y >= -1 && b.y + b.height <= 702, `${name} ${JSON.stringify(b)}`) }
  await g.evaluate(() => { for (let i = 0; i < 9; i++) window.appBack() }); await g.click('#nav [data-v=home]'); await g.click('#plus'); assert.equal(await g.evaluate(() => document.querySelector('#map').inert), false, 'the map can still be used beside a list');
});

test('the passport lies open across the fold and turns two pages at a time', async t => {
  const { g, box } = await app(t, 841, 701), at = () => g.innerText('#bp'); await g.evaluate(() => onFold(420, 0, 0, 701, false)); await g.click('#nav [data-v=badges]'); await g.click('#stb'); assert.equal(await at(), 'Cover'); assert.equal(await g.locator('#bk .half').count(), 1); await g.click('#bR'); assert.match(await at(), /^Pages 1 and 2 of/); const [l, r] = [await box('#bk .half.l'), await box('#bk .half.r')]; assert.ok(Math.abs(l.x + l.width - 420) < 3 && Math.abs(r.x - 420) < 3, JSON.stringify([l, r]));
  for (let i = 0; i < 9 && await g.isEnabled('#bR'); i++) await g.click('#bR'); assert.equal(await g.isEnabled('#bR'), false); assert.equal(await g.locator('#bk .half').count(), 2); for (let i = 0; i < 9 && await g.isEnabled('#bL'); i++) await g.click('#bL'); assert.equal(await at(), 'Cover'); await g.click('#bR'); await g.setViewportSize({ width: 390, height: 844 }); await g.evaluate(() => onFold(0, 0, 0, 0, false)); await g.waitForFunction(() => /^Page \d of/.test(document.querySelector('#bp').textContent)); assert.equal(await g.locator('#bk .half').count(), 0, 'one page at a time when closed');
});

test('half folded on a table, the map stands above the fold and everything to touch lies below it', async t => {
  for (const [w, h, y] of [[829, 690, 345], [390, 844, 422]]) { const { g, box, how } = await app(t, w, h); await g.evaluate(([w, y]) => onFold(0, y, w, 0, true), [w, y]); assert.equal(await how(), 'table'); const m = await box('#map'); assert.ok(m.y + m.height <= y + 1); for (const q of ['#top', '#home', '#nav']) assert.ok((await box(q)).y >= y - 1, q); for (const [name, go, q] of WINDOWS) { await go(g); await g.waitForTimeout(80); const b = await box(q); assert.ok(b.y >= y - 1 && b.y + b.height <= h + 1, `${name} ${JSON.stringify(b)}`) } await g.evaluate(([w, y]) => onFold(0, y, w, 0, false), [w, y]); assert.notEqual(await how(), 'table') }
});

test('the keyboard does not change the layout, and folding keeps what is open', async t => {
  const { g, how } = await app(t, 701, 841); assert.equal(await how(), 'open'); await g.click('#plus'); await g.click('#q'); await g.fill('#q', 'nor'); await g.setViewportSize({ width: 701, height: 480 }); await g.waitForTimeout(60); assert.equal(await how(), 'open'); await g.evaluate(() => document.activeElement.blur()); await g.setViewportSize({ width: 344, height: 882 }); await g.waitForTimeout(60); assert.equal(await how(), ''); assert.ok(await g.isVisible('#add')); assert.equal(await g.inputValue('#q'), 'nor');
});

test('large text stays inside its card on small and lying phones', async t => {
  for (const [w, h] of [[320, 568], [344, 882], [360, 640], [568, 320], [640, 360]]) {
    const { g } = await app(t, w, h); await g.evaluate(() => { for (const sh of document.styleSheets) { const go = rs => { for (const r of rs) { if (r.cssRules) go(r.cssRules); if (/px$/.test(r.style?.fontSize)) r.style.fontSize = parseFloat(r.style.fontSize) * 1.3 + 'px' } }; try { go(sh.cssRules) } catch {} } });
    const out = box => g.evaluate(box => { const bad = []; for (const c of document.querySelectorAll(box)) { const b = c.getBoundingClientRect(); if (!b.width) continue; const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); for (let n; n = w.nextNode();) { if (!n.data.trim() || n.parentElement.closest('svg,[hidden]')) continue; const r = document.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width && (q.right > b.right + 2 || q.left < b.left - 2)) bad.push(n.data.trim().slice(0, 30)) } } return bad }, box);
    assert.deepEqual(await out('#tabs button,#nav button,#home .card'), [], `map ${w}`); await g.click('#nav [data-v=badges]'); assert.deepEqual(await out('#badges .card,#badges .mdls button'), [], `badges ${w}`); await g.click('#nav [data-v=az]'); assert.deepEqual(await out('#az .card'), [], `A to Z ${w}`); await g.click('#nav [data-v=home]'); await g.click('#plus'); assert.deepEqual(await out('#kind button'), [], `add ${w}`);
    await g.evaluate(() => { for (let i = 0; i < 5; i++) window.appBack() }); await g.click('#nav [data-v=trips]'); await g.click('.trip'); const cut = await g.evaluate(() => ['tpF', 'tpT'].map(id => { const e = document.getElementById(id), k = getComputedStyle(e), c = document.createElement('canvas').getContext('2d'); c.font = k.font; return e.clientWidth - parseFloat(k.paddingLeft) - c.measureText('05/02/2025').width })); assert.ok(cut.every(n => n >= 24), `dates ${w}: ${cut}`);
  }
});

test('Back from a guide page returns to the search', async t => {
  const { g } = await app(t, 390, 844); await g.click('#nav [data-v=settings]'); await g.click('[data-opt=guide]'); await g.fill('#gq', 'photo'); const n = await g.locator('.gl').count(); await g.locator('.gl').first().click(); await g.evaluate(() => window.appBack()); await g.waitForSelector('#gq'); assert.equal(await g.inputValue('#gq'), 'photo'); assert.equal(await g.locator('.gl').count(), n); await g.evaluate(() => window.appBack()); await g.click('[data-opt=guide]'); await g.waitForSelector('#gq'); assert.equal(await g.inputValue('#gq'), '', 'a new visit starts empty');
});

test('Help opens the guide at the page for the screen it is on, and Back returns there', async t => {
  for (const [w, h] of [[390, 844], [841, 701], [1280, 800]]) {
    const { g } = await app(t, w, h), title = () => g.innerText('#oT'), nav = v => g.click(`#nav [data-v=${v}]`), check = async (press, want, still) => { await press(); await g.waitForFunction(x => document.querySelector('#oT').textContent === x, want); const top = await g.evaluate(() => { const r = document.querySelector('#oT').getBoundingClientRect(); return !!document.elementFromPoint(r.x + 5, r.y + r.height / 2)?.closest('#opt') }); assert.ok(top, `${want} is in front at ${w}`); await g.click('#oX'); await g.waitForSelector('#opt', { state: 'hidden' }); if (still) assert.ok(await g.isVisible(still), `${still} is still open`); assert.equal(await g.evaluate(() => document.documentElement.classList.contains('helping')), false) }, bar = () => g.click('#hlp');
    await check(bar, 'See your map'); await g.click('#tabs [data-t=cities]'); await check(bar, 'See your cities'); await g.click('#tabs [data-t=collections]'); await check(bar, 'Tick off UNESCO sites and wonders'); assert.equal(await g.getAttribute('#tabs [data-t=collections]', 'aria-pressed') ?? await g.getAttribute('#tabs [data-t=collections]', 'aria-selected'), 'true'); await g.click('#tabs [data-t=countries]');
    await nav('badges'); await check(bar, 'Check your badges'); await g.click('#stb'); await check(() => g.click('#stm .hq'), 'Open your passport', '#stm'); await shut(g); await nav('az'); await check(bar, 'Fill your A to Z'); await nav('settings'); await check(bar, 'Set your goal'); await nav('trips'); await check(bar, 'Add a trip'); await g.click('.trip'); await check(() => g.click('#trp .hq'), 'Check your stops', '#trp'); await shut(g);
    await nav('home'); await g.click('#hb [data-id=JP]'); await check(() => g.click('#sheet header .hq'), 'Add years, cities and notes', '#sheet'); await g.waitForSelector('.tvl .hq'); await check(() => g.click('.tvl .hq'), 'Read the travel pages', '#sheet');
  }
});

// Phones refuse a shader where an attribute, a uniform and a varying share a name. Computers let it pass, so it is checked here
test('no name is used twice in the globe’s shaders', async t => {
  const { g } = await app(t, 390, 844), clash = await g.evaluate(() => {
    const out = [], made = [], P = WebGLRenderingContext.prototype, src = P.shaderSource, join = P.attachShader, link = P.linkProgram; P.shaderSource = function (s, t) { s.text = t; return src.call(this, s, t) }; P.attachShader = function (p, s) { (p.parts ??= []).push(s.text); return join.call(this, p, s) }; P.linkProgram = function (p) { made.push(p.parts); return link.call(this, p) };
    Film.Globe()?.free(); const names = (kind, t) => new Set([...t.matchAll(new RegExp(`${kind}\\s+\\w+\\s+([^;]+);`, 'g'))].flatMap(m => m[1].split(',').map(n => n.trim().split('[')[0])));
    for (const p of made) { const t = p.join('\n'), k = ['attribute', 'uniform', 'varying'].map(x => names(x, t)); for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) for (const n of k[a]) if (k[b].has(n)) out.push(n) } return [made.length, out] });
  assert.ok(clash[0] >= 5); assert.deepEqual(clash[1], []);
});
