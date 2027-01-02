import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const ASSETS = new URL('../app/src/main/assets/', import.meta.url);
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2' };
const YEAR = new Date().getFullYear();
let server, browser, url;

before(async () => {
  server = createServer(async (q, a) => {
    const p = q.url === '/' ? 'index.html' : q.url.slice(1).split('?')[0];
    try { a.setHeader('content-type', TYPES[p.split('.').pop()] ?? 'text/plain'); a.end(await readFile(new URL(p, ASSETS))) } catch { a.statusCode = 404; a.end() }
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  url = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
});
after(async () => { await browser?.close(); server?.close() });

const file = (places = {}, more = {}) => JSON.stringify({ app: 'country-map', v: 4, places, towns: [], seen: [], goal: { n: 50, y: 2030, c: 'un' }, ...more });
const big = file({ FR: { s: 'been', y: [2020], n: 'Paris' }, DE: { s: 'been' }, JP: { s: 'want', y: [YEAR + 1] } });

const ABOUT_WON = /^(collection places can be been or want to go, lost wonders cannot|a new badge is announced once, after a restore it is not|badges climb from bronze to diamond|polar steps count what they pass, and tick from the badge)$/;
async function app(t, stored = '', { width = 400, height = 860, hello = false } = {}) {
  const cx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true }), g = await cx.newPage(), errors = []; g.setDefaultTimeout(6000);
  g.on('pageerror', e => errors.push(e.message));
  await g.addInitScript(([s, hello]) => {
    if (!sessionStorage.on) { sessionStorage.on = 1; localStorage.main = s; if (!hello) localStorage.hello = '1' }
    const on = k => localStorage[k] === '1';
    window.Android = {
      load() { if (on('bad')) throw Error('io'); return localStorage.main || '' }, store(j) { if (on('fail')) throw Error('full'); localStorage.main = j },
      loadCopy() { return localStorage.copy || '' }, storeCopy(j) { if (on('fail')) throw Error('full'); localStorage.copy = j },
      setAside() { localStorage.aside = localStorage.main; delete localStorage.main }, exportText(x) { localStorage.text = x }, exportBackup(x) { localStorage.backup = x }, importBackup() {},
      sharePicture() {}, savePicture() {},
    };
  }, [stored, hello]);
  await g.goto(url); await g.waitForFunction(() => document.querySelector('#hb')?.children.length);
  t.after(async () => { await cx.close(); assert.deepEqual(errors, [], 'no script errors') });
  // A new badge is announced after a moment. Tests that are not about it close it whenever it comes
  if (!ABOUT_WON.test(t.name)) await g.addLocatorHandler(g.locator('#won'), () => g.evaluate(() => { appBack() }));
  const o = {
    g, saved: () => g.evaluate(() => JSON.parse(localStorage.main || '{}')), disk: (k, v) => g.evaluate(([k, v]) => { localStorage[k] = v ? '1' : '' }, [k, v]),
    restore: async (text, yes = true) => { await g.evaluate(x => { window.onBackup(x) }, text); await g.waitForTimeout(50); if (await g.isVisible('#ask')) await g.click(yes ? '#kY' : '#kN') },
    toast: async () => await g.isVisible('#toast') ? g.innerText('#tT') : '', add: async () => { if (!await g.isVisible('#add')) await g.click('#plus') },
    tick: async id => { await o.add(); await g.click(`#rows [data-t=${id}]`) }, open: async id => { await o.add(); await g.click(`#rows [data-id=${id}]`) },
    status: s => g.click(`#st [data-s="${s}"]`), page: async v => { await g.click(`#nav [data-v=${v === 'you' ? 'home' : v}]`); if (v === 'you') { await g.click('#tabs [data-t=countries]'); await g.click('#hTot') } },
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
  assert.match(await a.g.innerText('#kB'), /2 countries been, 1 want to go[\s\S]*empty/); await a.g.click('#kN'); assert.equal((await a.saved()).places.FR.n, 'Paris');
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
  const a = await app(t, big); await a.city('paris'); await a.g.evaluate(() => { document.querySelector('#add').hidden = true }); await a.page('settings'); await a.g.click('#bOut');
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
  const a = await app(t, big); await a.open('JP'); await a.status('been'); await a.g.click('#kY'); assert.deepEqual((await a.saved()).places.JP.y, []);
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

test('a UK visit counts everywhere until its nations are picked', async t => {
  for (const c of ['un', 'all']) {
    const a = await app(t, file({ GB: { s: 'been', y: [2019] } }, { goal: { n: 50, y: YEAR + 4, c }, opts: { uk: 4 } })); assert.match(await a.g.innerText('#hb .fig'), /^1$/); assert.doesNotMatch(await a.g.innerText('#hb'), /Where have you been/);
    assert.equal(await a.g.textContent('#sN'), '1'); await a.page('badges'); await a.g.click('#stb'); assert.match(await a.g.innerText('#sc'), /^1 stamp/);
  }
});

test('a note on a country goes to the area visited, not a new visit', async t => {
  const a = await app(t, file({ TW: { s: 'been', y: [2018] } }, { opts: { uk: 1, d: { TW: 'CN' } } })); await a.open('CN'); await a.g.fill('#nI', 'Taipei'); await a.g.press('#nI', 'Tab');
  assert.deepEqual((await a.saved()).places, { TW: { s: 'been', y: [2018], n: 'Taipei' } });
});

test('100% is only for everything', async t => {
  const a = await app(t); const all = await a.g.evaluate(async () => (await (await fetch('data/countries.json')).json()).filter(c => c.un || c.id === 'VA' || c.id === 'PS').map(c => c.id)); assert.equal(all.length, 195);
  await a.restore(file(Object.fromEntries(all.slice(1).map(k => [k, { s: 'been' }])))); await a.page('home'); assert.match(await a.g.innerText('#hb'), /99%/); await a.restore(file(Object.fromEntries(all.map(k => [k, { s: 'been' }])))); await a.page('home'); assert.match(await a.g.innerText('#hb'), /100%/);
});

test('a strange backup leaves nothing behind that breaks a page', async t => {
  const a = await app(t); await a.restore(JSON.stringify({ app: 'country-map', v: 5, places: { FR: { s: 'been' }, constructor: { s: 'been' } }, towns: ['constructor'], seen: ['constructor', 'toString', '__proto__'], wish: ['valueOf'], log: { constructor: { y: [2000], c: 'toString' } } }));
  const s = await a.saved(); assert.deepEqual([Object.keys(s.places), s.towns, s.seen, s.wish, s.log], [['FR'], [], [], [], {}]); await a.page('home'); await a.g.click('#tabs [data-t=collections]'); await a.page('settings');
});

test('focus goes to the window that opens on top', async t => {
  const a = await app(t, file({ FR: { s: 'been', y: [2020] } })); await a.open('FR'); assert.equal(await a.g.evaluate(() => document.activeElement.closest('#sheet') !== null), true);
  const b = await app(t, file({ FR: { s: 'been', y: [2020] } })); await b.page('you'); await b.g.click('#yAdd'); await b.g.click('#oB [data-yr=FR]'); assert.equal(await b.g.evaluate(() => document.activeElement.id), 'yI');
});

test('changing your home in the guide takes back the first one', async t => {
  const a = await app(t, '', { hello: true }); await a.g.click('#hiR [data-home=AT], [data-home=AT]'); await a.g.click('#hiF'); await a.g.click('#hiP'); await a.g.click('[data-home=AU]'); await a.g.click('#hiF');
  const s = await a.saved(); assert.deepEqual([Object.keys(s.places), s.opts.home], [['AU'], 'AU']);
});

test('the app comes back to the same screen when Android starts it again', async t => {
  const a = await app(t, file({ FR: { s: 'been' } })); await a.page('home'); await a.g.click('#tabs [data-t=cities]'); await a.page('badges'); await a.g.goto(url + '#again'); await a.g.reload(); await a.g.waitForFunction(() => document.body.classList.contains('ready'));
  assert.equal(await a.g.isVisible('#badges'), true); await a.page('home'); assert.equal(await a.g.getAttribute('#tabs [data-t=cities]', 'aria-pressed'), 'true');
});

test('Android is told when Back has nothing left to close', async t => {
  const a = await app(t, file({ FR: { s: 'been' } })); await a.g.evaluate(() => { window.said = []; window.Android.setBack = v => window.said.push(v) }); const last = async () => { await a.g.waitForTimeout(60); return a.g.evaluate(() => window.said[window.said.length - 1]) };
  await a.g.click('#plus'); assert.equal(await last(), true); await a.g.evaluate(() => appBack()); await a.g.mouse.click(5, 5); assert.equal(await last(), false);
  await a.g.click('#hb .item'); assert.equal(await last(), true); await a.g.evaluate(() => appBack()); assert.equal(await last(), false); await a.page('trips'); assert.equal(await last(), true); await a.g.evaluate(() => appBack()); await a.g.waitForTimeout(50); assert.equal(await a.g.evaluate(() => appBack()), false);
});

test('Kenya counts for both halves of the world', async t => {
  const a = await app(t, file({ KE: { s: 'been' } })); await a.page('badges'); assert.match(await a.g.getAttribute('#bb .mdls [data-b="Both halves"]', 'aria-label'), /Diamond/);
});

test('one nation already marked takes the UK’s years', async t => {
  const a = await app(t, file({ GB: { s: 'been', y: [2022] }, XEN: { s: 'been', y: [2019] } })); await a.page('settings'); await a.g.click('[data-opt=uk]'); await a.g.click('#oB [data-uk="4"]');
  assert.deepEqual((await a.saved()).places, { XEN: { s: 'been', y: [2019, 2022] } });
});

test('following one country’s claims starts afresh, and Hong Kong keeps its choice', async t => {
  const a = await app(t, file({ FR: { s: 'been' } }, { opts: { uk: 1, d: { HK: 'CN' } } })); await a.page('settings'); await a.g.click('[data-opt=dis]'); await a.g.selectOption('#claim', 'CN'); assert.equal((await a.saved()).opts.d.TW, 'CN');
  await a.g.selectOption('#claim', 'JP'); const d = (await a.saved()).opts.d; assert.deepEqual([d.TW, d.HK, d._SE], [undefined, 'CN', 'JP']); await a.g.click('#oB [data-reset]'); assert.deepEqual((await a.saved()).opts.d, { HK: 'CN' });
});

test('countries are found by the names people use', async t => {
  const a = await app(t); await a.add(); for (const [q, id] of [['uk', 'GB'], ['usa', 'US'], ['holland', 'NL'], ['turkey', 'TR'], ['burma', 'MM'], ['cote d\'ivoire', 'CI'], ['st lucia', 'LC'], ['guinea bissau', 'GW'], ['timor leste', 'TL'], ['the gambia', 'GM'], ['u.s.', 'US']]) { await a.g.fill('#q', q); assert.equal(await a.g.locator(`#rows [data-id=${id}]`).count(), 1, q) }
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

test('an old plan does not become a visit year', async t => {
  const a = await app(t, file({ JP: { s: 'want', y: [2021] }, IT: { s: 'want', y: [2021, YEAR, YEAR + 2] } })); await a.tick('JP'); await a.g.click('#kY'); await a.tick('IT'); await a.g.click('#kY');
  const p = (await a.saved()).places; assert.deepEqual([p.JP, p.IT], [{ s: 'been', y: [] }, { s: 'been', y: [YEAR] }]);
});

test('a plan counts only in a year still ahead and inside the goal', async t => {
  const a = await app(t, file({ FR: { s: 'been' }, JP: { s: 'want', y: [2021, 2090] }, IT: { s: 'want', y: [2021, YEAR + 1] } })); assert.match(await a.g.textContent('#sP'), /to 2,/);
});

test('a restored goal is cut to what counts', async t => {
  const a = await app(t), over = n => file({ FR: { s: 'been' } }, { goal: { n, y: 2030, c: 'un' } });
  await a.restore(over(220)); assert.equal((await a.saved()).goal.n, 195); assert.match(await a.toast(), /195/);
  const b = await app(t, over(220)); assert.equal(await b.g.textContent('#gO'), '/ 195');
});

test('the country list sorts by continent or A to Z, and remembers', async t => {
  const a = await app(t), heads = () => a.g.locator('#rows h3').count(), names = () => a.g.$$eval('#rows .go > span:last-child', e => e.map(x => x.textContent));
  await a.add(); assert.equal(await heads(), 7); await a.g.click('#sort [data-o=az]'); assert.equal(await heads(), 2);
  const n = await names(); assert.equal(n.pop(), 'Antarctica'); assert.equal(n.length, 195); assert.deepEqual(n, [...n].sort((x, y) => x.localeCompare(y)));
  await a.g.reload(); await a.g.waitForSelector('#hb .card'); await a.add(); assert.equal(await heads(), 2); await a.g.click('#kind [data-k=t]'); assert.equal(await a.g.isVisible('#sort'), false);
});

test('the list and search box follow the country count', async t => {
  const a = await app(t), n = () => a.g.locator('#rows .row').count(), hint = () => a.g.getAttribute('#q', 'placeholder'); await a.add();
  assert.equal(await n(), 196, 'the 195, and Antarctica to tick'); assert.match(await hint(), /195 UN/); await a.g.fill('#q', 'greenland'); assert.match(await a.g.innerText('#rows'), /Not in the UN count/); await a.g.click('#aX');
  await a.page('settings'); await a.g.click('[data-opt=count]'); await a.g.click('#oB [data-c=all]'); await a.g.click('#oX'); await a.add(); assert.equal(await n(), 250); assert.match(await hint(), /250/); await a.g.click('#aX');
  await a.g.click('[data-opt=uk]'); await a.g.click('#oB [data-uk="4"]'); await a.g.click('#oX'); await a.add(); assert.equal(await n(), 253); assert.match(await hint(), /253/); await a.g.click('#aX');
  await a.g.click('[data-opt=count]'); await a.g.click('#oB [data-c=un]'); await a.g.click('#oX'); await a.add(); assert.match(await hint(), /195 UN/); assert.equal(await a.g.isVisible('#rows [data-t=XSC]'), true);
});

test('the passport opens on its cover and turns through every stamp', async t => {
  const P = Object.fromEntries(['FR', 'DE', 'ES', 'IT', 'PT', 'GR', 'US', 'IN'].map(k => [k, { s: 'been', y: [2019] }])), a = await app(t, file(P)); await a.page('badges'); await a.g.click('#stb'); await a.g.waitForTimeout(100);
  assert.match(await a.g.innerText('#sc'), /8 stamps/); assert.equal(await a.g.innerText('#bp'), 'Cover'); await a.g.click('#bR'); await a.g.waitForTimeout(700); assert.equal(await a.g.locator('#bk .stamp').count(), 6);
  assert.doesNotMatch(await a.g.textContent('#bk'), /2019/); await a.g.click('#bR'); await a.g.waitForTimeout(700); assert.equal(await a.g.locator('#bk .stamp').count(), 2); assert.equal(await a.g.isDisabled('#bR'), true);
});

test('collection places can be been or want to go, lost wonders cannot', async t => {
  const a = await app(t, big); await a.g.click('#tabs [data-t=collections]'); await a.g.click('#home [data-s=modern]');
  const on = () => a.g.$$eval('#cr .row:has([data-p=wcolosseum]) .tick', e => e.map(x => x.getAttribute('aria-pressed') === 'true'));
  await a.g.click('#cr [data-pw=wcolosseum]'); assert.deepEqual(await on(), [false, true]); assert.deepEqual((await a.saved()).wish, ['wcolosseum']); assert.match(await a.g.innerText('#cs'), /1 want to go/);
  await a.g.click('#cr [data-p=wcolosseum]'); assert.deepEqual(await on(), [true, false]); const s = await a.saved(); assert.deepEqual([s.seen, s.wish], [['wcolosseum'], []]); assert.equal(await a.g.isVisible('#psh'), false, 'a tick only ticks'); await a.g.waitForSelector('#won:not([hidden])'); await a.g.click('#wnX');
  assert.doesNotMatch(await a.g.innerText('#col'), /Visited|Missed/); await a.g.click('#co'); await a.g.click('#home [data-s=ancient]');
  assert.equal(await a.g.locator('#cr .tick').count(), 2); assert.equal(await a.g.locator('#cr .gone').count(), 6); assert.match(await a.g.innerText('#cs'), /0 of 1 been/);
  await a.g.click('#co'); await a.g.click('#home [data-s=unesco]'); await a.g.click('#cf [data-f=want]'); assert.match(await a.g.innerText('#cr'), /Nothing here yet/);
});

test('a badge opens its page, then only the places it counts', async t => {
  const a = await app(t, big), badge = async n => { await a.page('badges'); await a.g.click(`#bb .mdls [data-b="${n}"]`) }; await badge('Antarctica');
  assert.equal(await a.g.innerText('#oT'), 'Antarctica'); assert.match(await a.g.innerText('#oB'), /Any 1 of 5 steps/); await a.g.click('#oB .acts [data-b]');
  assert.equal(await a.g.innerText('#ct'), 'Antarctica'); assert.equal(await a.g.locator('#cr .row').count(), 5); assert.match(await a.g.innerText('#cw'), /Antarctic Treaty/);
  await a.g.click('#co'); assert.equal(await a.g.innerText('#oT'), 'Antarctica'); await a.g.click('#oX');
  await badge('Small wonders'); await a.g.click('#oB .acts [data-b]'); assert.equal(await a.g.locator('#rows [data-t]').count(), 25);
});

test('every badge page opens and leads somewhere', async t => {
  const a = await app(t, big); await a.page('badges'); const names = await a.g.$$eval('#bb .mdls [data-b]', e => e.map(x => x.dataset.b)); assert.equal(names.length, 17);
  for (const n of names) { await a.page('badges'); await a.g.click(`#bb .mdls [data-b="${n}"]`); assert.doesNotMatch(await a.g.innerText('#oB'), /undefined|NaN|Infinity/); const steps = await a.g.$$eval('#oB .lvl small', e => e.map(x => +(x.textContent.replace(/,/g, '').match(/\d+/)?.[0] ?? 1))); assert.ok(steps.every((x, i) => !i || x > steps[i - 1]), n + ' ' + steps); await a.g.click('#oB .acts [data-b]'); assert.ok(await a.g.locator('#col:not([hidden]) .row, #add:not([hidden]) #rows > *, #az:not([hidden]) #abc').count(), n); await a.g.evaluate(() => { appBack(); appBack() }) }
});

test('a new badge is announced once, after a restore it is not', async t => {
  const a = await app(t, file({ FR: { s: 'been' } })); await a.g.waitForTimeout(900); assert.equal(await a.g.isVisible('#won'), false);
  await a.tick('MC'); await a.g.waitForSelector('#won:not([hidden])'); assert.match(await a.g.innerText('#wnT'), /Small wonders, bronze/); await a.g.evaluate(() => appBack()); assert.equal(await a.g.isVisible('#won'), false); assert.equal(await a.g.isVisible('#add'), true);
  await a.tick('MC'); await a.tick('MC'); await a.g.waitForTimeout(900); assert.equal(await a.g.isVisible('#won'), false);
  await a.restore(file({ FR: { s: 'been' }, AU: { s: 'been' }, SG: { s: 'been' } })); await a.g.waitForTimeout(900); assert.equal(await a.g.isVisible('#won'), false);
});

test('back returns to the screen you came from', async t => {
  const a = await app(t, big), at = () => a.g.evaluate(() => [document.querySelector('#nav [aria-current=true]').dataset.v, ...['opt', 'col', 'add', 'stm'].filter(k => !document.getElementById(k).hidden), ...(document.getElementById('opt').hidden ? [] : [document.getElementById('oT').textContent])]);
  await a.page('settings'); await a.g.click('[data-opt=dis]'); await a.g.click('#oB [data-go=src]'); await a.g.evaluate(() => appBack()); assert.deepEqual(await at(), ['settings', 'opt', 'Disputed territories']);
  await a.g.evaluate(() => appBack()); assert.deepEqual((await at()).slice(0, 2), ['settings']);
  await a.page('badges'); await a.g.click('#bb .mdls [data-b="Modern wonders"]'); await a.g.click('#oB .acts [data-b]'); assert.deepEqual((await at()).slice(0, 2), ['home', 'col']);
  await a.g.click('#co'); assert.deepEqual(await at(), ['badges', 'opt', 'Modern wonders']); await a.g.click('#oX'); assert.deepEqual((await at()).slice(0, 2), ['badges']);
  await a.g.evaluate(() => appBack()); assert.deepEqual((await at()).slice(0, 2), ['settings']);
});

test('the home country is kept', async t => {
  const a = await app(t, big); await a.page('settings'); await a.g.click('[data-opt=home]'); await a.g.click('#oB [data-home=AU]'); await a.g.click('#oX'); assert.equal((await a.saved()).opts.home, 'AU'); assert.equal(await a.g.innerText('#vH'), 'Australia');
});

test('the map is redrawn to follow each dispute choice', async t => {
  const a = await app(t, big), at = (x, y) => a.g.evaluate(ll => areaAt(ll), [x, y]); await a.page('settings'); await a.g.click('[data-opt=dis]');
  assert.deepEqual([await at(73.6, 34.2), await at(74.9, 35.9), await at(79.2, 35.3)], [['PK'], ['PK'], ['CN']]); await a.g.click('#oB [data-d=_KM][data-v=IN]');
  assert.deepEqual([await at(73.6, 34.2), await at(74.9, 35.9), await at(79.2, 35.3), await at(74.8, 34.1)], [['IN'], ['IN'], ['CN'], ['IN']]); await a.g.click('#oB [data-d=_KA][data-v=IN]'); assert.deepEqual(await at(79.2, 35.3), ['IN']);
  await a.g.click('#oB [data-go=src]'); assert.match(await a.g.innerText('#oB'), /Natural Earth/); await a.g.click('#oX'); assert.equal(await a.g.innerText('#oT'), 'Disputed territories');
  for (const [id, to, x, y] of [['_ES', 'VE', -60, 6], ['_AP', 'CN', 94.5, 28], ['_HA', 'SD', 35, 22.5], ['_DO', 'RU', 37.8, 48], ['_NB', 'PH', 118, 5]]) { await a.g.click(`#oB [data-d=${id}][data-v=${to}]`); assert.deepEqual(await at(x, y), [to], id) }
  await a.g.selectOption('#claim', 'PK'); assert.deepEqual(await at(74.8, 34.1), ['PK']); await a.g.click('#oB [data-reset]'); assert.deepEqual(await at(-60, 6), ['GY']);
});


test('traveller levels change at the right number of countries', async t => {
  const a = await app(t, big);
  await a.page('badges'); await a.g.click('#bb .rank'); assert.equal(await a.g.innerText('#oT'), 'Countries');
  assert.deepEqual(await a.g.$$eval('#oB .lvl', e => e.map(x => [+x.querySelector('small').textContent.match(/\d+/)[0], x.querySelector('strong').textContent])), [[1, 'Day tripper'], [5, 'Holidaymaker'], [10, 'Explorer'], [20, 'Wanderer'], [25, 'Adventurer'], [35, 'Pathfinder'], [50, 'Globetrotter'], [75, 'Voyager'], [100, 'Trailblazer'], [150, 'World citizen'], [195, 'Astronaut']]);
  const name = await a.g.innerText('#oB .hero h2'), art = await a.g.innerHTML('#oB .hero .mdl'); await a.g.click('#oX'); assert.equal(await a.g.innerText('#bb .rank strong'), name); assert.equal(await a.g.innerHTML('#bb .rank .mdl'), art); assert.equal(await a.g.innerHTML('#bb .mdls [data-b=Countries] .mdl'), art);
});

test('each badge matches its collection, and finishing one is diamond', async t => {
  const a = await app(t, file({ FR: { s: 'been' }, AQ: { s: 'been' } }, { seen: ['u1', 'u2', 'u252', 'wgiza', 'giguazufalls', 'adrake', 'rcircle', 'u1149'] }));
  const g = a.g, num = s => s.match(/\d[\d,]*/g).slice(0, 2).map(x => +x.replace(/,/g, '')); await g.click('#tabs [data-t=collections]'); const sets = await g.$$eval('#home [data-s]', e => e.map(x => [x.querySelector('strong').textContent, x.innerText.split('\n').filter(Boolean).pop()]));
  for (const [name, count] of sets) {
    await a.page('badges'); await g.click(`#bb .mdls [data-b="${name}"]`); const all = await g.innerText('#oB .lvl:last-child small'), of = /Pyramid/.test(all) ? 1 : num(all)[0]; assert.deepEqual([num(await g.innerText('#oS'))[0], of], num(count), name);
    await g.click('#oB .acts [data-b]'); assert.deepEqual([await g.innerText('#ct'), num(await g.innerText('#cs')).slice(0, 2)], [name, num(count)]); await g.evaluate(() => { appBack(); appBack() });
  }
  await a.page('badges'); for (const n of await g.$$eval('#bb .mdls [data-b]', e => e.map(x => x.dataset.b))) { await a.page('badges'); await g.click(`#bb .mdls [data-b="${n}"]`); const l = await g.$$eval('#oB .lvl strong', e => e.map(x => x.textContent)); if (n !== 'Countries') { assert.equal(l.at(-1), n === 'UNESCO World Heritage' ? 'Astronaut' : 'Diamond', n); assert.equal(new Set(l).size, l.length, n) } await g.click('#oX') }
});

test('A to Z has its own tab, and counts the UK nations when they are apart', async t => {
  const a = await app(t, file({ XWA: { s: 'been' }, KE: { s: 'want' } }, { opts: { uk: 4 } })), g = a.g; await a.page('az'); assert.equal(await g.innerText('#ttl'), 'A to Z');
  assert.match(await g.innerText('#az .rank'), /1 of 25 letters\s+4 more for bronze/); assert.equal(await g.getAttribute('#abc [data-l=W]', 'class'), 'been'); assert.equal(await g.isDisabled('#abc [data-l=X]'), true);
  assert.equal(await g.locator('#az .part').count(), 24); assert.match(await g.innerText('#az .part[data-l=K]'), /^K\s+Kenya, /);
  await g.click('#abc [data-l=W]'); assert.match(await g.textContent('#rows'), /Wales/); await g.evaluate(() => appBack()); assert.ok(await g.isVisible('#abc'));
  await g.click('#az .rank'); assert.ok(await g.isVisible('#oB .lvl')); await g.click('#oB .acts [data-b]'); assert.ok(await g.isVisible('#abc')); assert.equal(await g.isVisible('#opt'), false);
});

test('the A to Z picture opens from its tab and leaves the usual picture alone', async t => {
  const a = await app(t, big), g = a.g, ready = () => g.waitForFunction(() => !document.querySelector('#pS').disabled), at = () => g.getAttribute('#pB [aria-pressed=true]', 'data-b');
  await a.page('az'); await g.click('#az [data-share]'); await ready(); assert.equal(await at(), 'az'); assert.equal(await g.innerText('#pT'), 'Share my A to Z'); assert.equal(await g.isVisible('#pP'), false);
  const first = await g.getAttribute('#pimg', 'src'); await g.click('#sw [data-w=dark]'); await ready(); assert.notEqual(await g.getAttribute('#pimg', 'src'), first);
  await g.click('#pX'); await a.page('home'); await g.click('#pic'); await ready(); assert.equal(await at(), 'flags'); assert.equal(await g.innerText('#pT'), 'Share my map');
  await g.click('#pB [data-b=az]'); await ready(); await g.reload(); await g.waitForSelector('#hb > *'); await g.click('#pic'); await ready(); assert.equal(await at(), 'az');
});

test('pinned headings never cover the first row', async t => {
  const a = await app(t, big), g = a.g; await a.add();
  for (const k of ['c', 'p', 'c']) { await g.click(`#kind [data-k=${k}]`); if (k === 'p') await g.click('#rows .land'); await g.waitForTimeout(60); assert.ok(await g.evaluate(() => { const h = document.querySelector('#rows h3').getBoundingClientRect(), r = document.querySelector('#rows .row').getBoundingClientRect(); return r.top >= h.bottom - 1 }), k) }
  await g.evaluate(() => document.querySelector('#rows [data-t=ZW]').scrollIntoView()); const y = await g.evaluate(() => [document.querySelector('.tools').getBoundingClientRect().bottom, ...[...document.querySelectorAll('#rows h3')].map(h => h.getBoundingClientRect().top)]);
  assert.ok(y.slice(1).some(v => Math.abs(v - y[0]) < 3), String(y));
});

test('UNESCO sites show their famous name and are found by both', async t => {
  const a = await app(t, big), g = a.g; await g.click('#tabs [data-t=collections]'); await g.click('#home [data-s=unesco]');
  for (const q of ['eiffel', 'louvre', 'banks of the seine']) { await g.fill('#cq', q); assert.match(await g.innerText('#cr .row:has([data-p=u600])'), /^Eiffel Tower, Louvre and Notre-Dame/, q) }
  await g.click('#cr [data-sp=u600]'); assert.match(await g.innerText('#qO'), /UNESCO site: Paris, Banks of the Seine/);
});

test('A to Z climbs in fives', async t => {
  const a = await app(t, big); await a.page('badges'); await a.g.click('#bb .mdls [data-b="A to Z"]');
  assert.deepEqual(await a.g.$$eval('#oB .lvl small', e => e.map(x => +x.textContent.match(/\d+/)[0])), [5, 10, 15, 20, 22, 24]);
});

test('astronaut is only for every country, 195 or 253', async t => {
  const ids = JSON.parse(await readFile(new URL('../app/src/main/assets/data/countries.json', import.meta.url))).map(c => c.id);
  const top = async (list, c) => { const a = await app(t, file(Object.fromEntries(list.map(k => [k, { s: 'been' }])), { goal: { n: 50, y: YEAR + 4, c }, opts: { uk: c === 'all' ? 4 : 1 } })); await a.page('badges'); return (await a.g.innerText('#bb .rank')).replace(/\s+/g, ' ') };
  assert.match(await top(ids, 'un'), /Astronaut All 195 countries/); assert.match(await top(ids, 'all'), /Astronaut All 253 countries/); assert.match(await top(ids.filter(k => k !== 'FR'), 'un'), /World citizen 1 more country to Astronaut/);
});

test('a shared site counts for the Heritage trail once its country is picked', async t => {
  const said = async log => { const a = await app(t, file({ FR: { s: 'been' } }, { v: 5, seen: ['u672', 'u1133'], log })); await a.page('badges'); return a.g.getAttribute('#bb .mdls [data-b="Heritage trail"]', 'aria-label') };
  assert.match(await said({}), / 1 so far/); assert.match(await said({ u1133: { c: 'DE' } }), / 2 so far/);
});

test('badges have levels and count what was marked', async t => {
  const a = await app(t, file({ FR: { s: 'been' } }, { seen: ['giguazufalls', 'u672', 'u1', 'u2', 'u3', 'wcolosseum', 'apole', 'rcircle'] })); await a.page('badges');
  assert.ok(await a.g.locator('#bb .rung').count() <= 2); const said = n => a.g.getAttribute(`#bb .mdls [data-b="${n}"]`, 'aria-label');
  assert.match(await said('Natural wonders'), /Bronze, 2 so far, silver at 4/); assert.match(await said('Antarctica'), /Gold, 3 so far, platinum at 4/); assert.match(await said('The Arctic'), /Bronze, 1 so far, silver at 2/); assert.match(await said('Ancient world'), /not earned yet, 0 so far, bronze at 1/);
  assert.match(await a.g.innerText('#bb .rank'), /Day tripper/); await a.g.click('#bb .rank'); assert.equal(await a.g.innerText('#oT'), 'Countries');
});


test('been and want to go have their own circles', async t => {
  const a = await app(t), on = () => a.g.$$eval('#rows .row:has([data-t=FR]) .tick', e => e.map(x => x.getAttribute('aria-pressed') === 'true')); await a.add();
  await a.g.click('#rows [data-want=FR]'); assert.deepEqual(await on(), [false, true]); assert.equal((await a.saved()).places.FR.s, 'want');
  await a.tick('FR'); assert.deepEqual(await on(), [true, false]); await a.tick('FR'); assert.deepEqual(await on(), [false, false]); assert.deepEqual((await a.saved()).places, {});
});

// Anuj's choice, asked for twice: a tiny country keeps its own shape and size
test('tiny countries are never drawn as dots, and a tap still finds them', async t => {
  const a = await app(t, file({ MV: { s: 'been' }, SG: { s: 'been' }, MT: { s: 'want' }, BB: { s: 'want' }, TV: { s: 'want' } })), g = a.g;
  await g.evaluate(() => { window.arcs = 0; const was = CanvasRenderingContext2D.prototype.arc; CanvasRenderingContext2D.prototype.arc = function (...q) { if (this.canvas.id === 'cv') window.arcs++; return was.apply(this, q) } });
  for (let i = 0; i < 2; i++) { await g.click('#mode'); await g.waitForTimeout(400); assert.equal(await g.evaluate(() => arcs), 0) }
  await tapAt(a, [73.2, 3.2]); assert.match(await g.innerText('#sheet'), /Maldives/);
});

test('one finger moves the globe and the flat map up and down', async t => {
  const a = await app(t, big), g = a.g, c = await g.context().newCDPSession(g), touch = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] }), at = () => g.evaluate(() => xyOf([78, 22]));
  for (const m of ['globe', 'flat']) {
    if (m === 'flat') await g.click('#mode'); const was = await at(); await touch('touchStart', 180, 220); for (let i = 1; i < 6; i++) { await touch('touchMove', 180, 220 - i * 8); await g.waitForTimeout(16) } await touch('touchEnd'); await g.waitForTimeout(60);
    const now = await at(); assert.ok(was[1] - now[1] > 10, m + ' ' + was + ' ' + now); assert.ok(await g.isHidden('#sheet'));
  }
});

test('pages opened from the passport are in front of it', async t => {
  const a = await app(t, file({ TH: { s: 'been' } })), g = a.g, seen = s => g.evaluate(s => !!document.elementFromPoint(200, 300)?.closest(s), s);
  await a.page('badges'); await g.click('#stb'); await g.waitForTimeout(100); if (await g.innerText('#bp') === 'Cover') await g.click('#bR'); await g.waitForTimeout(900); await g.click('#bk [data-id=TH]');
  await g.click('#tA'); assert.ok(await seen('#add')); assert.ok(await g.isHidden('#stm')); await g.click('#rows .row .tick'); assert.equal((await a.saved()).towns.length, 1);
  await g.click('#aX'); assert.ok(await g.isVisible('#stm')); assert.ok(await g.isVisible('#sheet')); assert.equal(await g.innerText('#cN'), 'Thailand'); assert.match(await g.innerText('#bp'), /Page 1/);
  await g.click('#rB'); assert.ok(await seen('#col')); await g.evaluate(() => appBack()); assert.ok(await g.isVisible('#stm'));
});

test('the map scrolls away with the list, tabs stay, and full screen still works', async t => {
  const P = Object.fromEntries(['FR', 'DE', 'ES', 'IT', 'PT', 'GR', 'US', 'JP', 'IN', 'EG'].map(k => [k, { s: 'been' }])), a = await app(t, file(P)), y = s => a.g.$eval(s, e => e.getBoundingClientRect().top), top = await y('#map');
  const c = await a.g.context().newCDPSession(a.g); const touch = (type, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 150, y }] : [] });
  await touch('touchStart', 260); for (let y = 245; y > 60; y -= 15) { await touch('touchMove', y); await a.g.waitForTimeout(16) } await touch('touchEnd'); await a.g.waitForTimeout(300);
  assert.equal(await y('#map'), top, 'swiping on the map moves the map, not the page'); await touch('touchStart', 700); for (let y = 685; y > 480; y -= 15) { await touch('touchMove', y); await a.g.waitForTimeout(16) } await touch('touchEnd'); await a.g.waitForTimeout(300); assert.ok(await y('#map') < top - 120, 'swiping below it scrolls the page'); await a.g.evaluate(() => { document.querySelector('#home').scrollTop = 400 }); assert.ok(Math.abs(await y('#tabs') - await y('#home')) < 6, 'tabs stay at the top');
  await a.g.evaluate(() => { document.querySelector('#home').scrollTop = 0 }); await a.g.click('#big');
  assert.deepEqual(await a.g.$eval('#map', e => { const r = e.getBoundingClientRect(); return [r.left, r.width, r.height] }), [0, 400, 860]);
});

test('turning the phone moves the map beside the list and back', async t => {
  const a = await app(t, big), inside = () => a.g.$eval('#map', e => e.parentNode.id); assert.equal(await inside(), 'home');
  await a.g.setViewportSize({ width: 860, height: 400 }); await a.g.waitForTimeout(100); assert.equal(await inside(), ''); assert.ok(await a.g.$eval('#map', e => e.offsetHeight > 300));
  await a.page('badges'); await a.g.setViewportSize({ width: 400, height: 860 }); await a.g.waitForTimeout(100); await a.page('home'); assert.equal(await inside(), 'home'); assert.ok(await a.g.isVisible('#map'));
});

test('same-name cities are told apart when removing them', async t => {
  const a = await app(t, file({ US: { s: 'been' } }, { towns: [1159124605, 1159147387] })); await a.open('US');
  const l = await a.g.$$eval('#tC button', e => e.map(x => x.getAttribute('aria-label'))); assert.equal(new Set(l).size, 2);
});

for (const [width, height] of [[320, 568], [360, 640], [390, 844], [412, 892]])
  test(`main buttons are not covered at ${width} by ${height}`, async t => {
    const free = (a, s) => a.g.$eval(s, e => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) });
    const a = await app(t, '', { width, height }); assert.ok(await free(a, '#hb .btn[data-go=add]'), 'add countries');
    const P = Object.fromEntries(['FR', 'DE', 'ES', 'IT', 'PT', 'GR', 'US'].map(k => [k, { s: 'been' }])); await a.restore(file(P, { towns: [1159124605] })); await a.g.click('#pic'); await a.g.waitForTimeout(150);
    assert.match(await a.toast(), /Restored/); assert.ok(await free(a, '#pX'), 'close'); assert.ok(await free(a, '#pS'), 'share');
  });

for (const [width, height] of [[320, 568], [360, 640], [540, 360], [559, 320], [400, 360], [400, 860], [640, 360], [800, 360], [915, 412], [1280, 800]])
  test(`everything can be reached at ${width} by ${height}`, async t => {
    const a = await app(t, big, { width, height });
    const m = await a.g.evaluate(async () => {
      const box = id => document.getElementById(id).getBoundingClientRect(), home = document.getElementById('home'), nav = box('nav'), tabs = box('tabs');
      home.scrollTop = 1e6; await new Promise(requestAnimationFrame); const last = [...home.querySelectorAll('.item')].pop().getBoundingClientRect();
      const end = nav.height > nav.width ? innerHeight : nav.top; // the menu is on the left on a computer
      return { wide: document.documentElement.scrollWidth <= innerWidth, room: end - tabs.bottom, last: end - last.bottom };
    });
    assert.ok(m.wide, 'no sideways scroll'); assert.ok(m.room > 60, `space for the list: ${m.room}`); assert.ok(m.last >= 0, `last row clear of the bar: ${m.last}`);
  });

test('a place keeps its years and the country you saw it in', async t => {
  const a = await app(t, big); await a.g.click('#tabs [data-t=collections]'); await a.g.click('#home [data-s=unesco]'); await a.g.fill('#cq', 'Beech Forests');
  await a.g.click('#cr [data-p=u1133]'); assert.equal(await a.g.isVisible('#psh'), false); await a.g.click('#cr [data-sp=u1133]'); assert.equal(await a.g.isVisible('#psh'), true); assert.equal(await a.g.isVisible('#qcW'), true);
  await a.g.fill('#qyI', '2018'); await a.g.click('#qyF button'); await a.g.click('#qcC [data-c=SK]');
  const s = await a.saved(); assert.deepEqual(s.log.u1133, {y: [2018], c: 'SK'}); assert.equal(s.places.SK.s, 'been');
  assert.match(await a.g.innerText('#cr'), /Slovakia · 2018/); await a.g.evaluate(() => appBack()); assert.equal(await a.g.isVisible('#psh'), false); assert.equal(await a.g.isVisible('#col'), true);
  await a.g.click('#cr [data-sp=u1133]'); await a.g.click('#qst [data-s=""]'); await a.g.click('#kY'); assert.equal((await a.saved()).log.u1133, undefined);
});

test('backups carry settings and place years', async t => {
  const a = await app(t, big); await a.g.click('#pic'); await a.g.click('#pP [data-p=merc]'); await a.g.click('#pB [data-b=stamps]'); await a.g.click('#pX');
  const s = await a.saved(); assert.deepEqual([s.v, s.prefs.proj, s.prefs.below], [5, 'merc', 'stamps']);
  await a.g.evaluate(() => { localStorage.setItem('proj', 'ee'); localStorage.setItem('below', 'none') });
  await a.restore(JSON.stringify({...s, seen: ['u1'], log: {u1: {y: [2015]}, nope: {y: [2000]}}})); assert.deepEqual(await a.g.evaluate(() => [localStorage.getItem('proj'), localStorage.getItem('below')]), ['merc', 'stamps']);
  assert.deepEqual((await a.saved()).log, {u1: {y: [2015]}});
});

test('the home map is drawn', async t => {
  const a = await app(t, big); await a.g.waitForTimeout(300);
  const lit = await a.g.$eval('#cv', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 400) if (d[i + 3]) n++; return n });
  assert.ok(lit > 50, `painted samples: ${lit}`);
});

test('Journey adds a year to a country', async t => {
  const a = await app(t, big); await a.page('you'); await a.g.click('#yAdd'); assert.equal(await a.g.innerText('#oT'), 'Add a year');
  assert.match(await a.g.innerText('#oB [data-yr=DE]'), /No year yet/); await a.g.click('#oB [data-yr=DE]'); await a.g.fill('#yI', '2019'); await a.g.press('#yI', 'Enter');
  assert.deepEqual((await a.saved()).places.DE.y, [2019]); assert.match(await a.g.innerText('#oB [data-yr=DE]'), /2019/);
});

test('every place has its own drawn icon', async t => {
  const a = await app(t, big);
  const bad = await a.g.evaluate(async () => {
    const svg = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg')), path = svg.appendChild(document.createElementNS(svg.namespaceURI, 'path')), out = [];
    for (const [id, name] of await (await fetch('data/places.json')).json()) {
      if (!SIGHTS[id]) { out.push(name + ': none'); continue }
      path.setAttribute('d', SIGHTS[id]); const b = path.getBBox();
      if (b.x < -.5 || b.y < -.5 || b.x + b.width > 24.5 || b.y + b.height > 24.5 || b.width < 6) out.push(`${name}: ${b.x} ${b.y} ${b.width} ${b.height}`);
    }
    return out;
  });
  assert.deepEqual(bad, []);
});

test('badges climb from bronze to diamond', async t => {
  const a = await app(t, file({ FR: { s: 'been' } }, { seen: ['wcolosseum', 'wchrist', 'u252', 'u326', 'u483', 'u274'] })); await a.page('badges'); const M = '#bb .mdls [data-b="Modern wonders"]';
  assert.match(await a.g.getAttribute(M, 'aria-label'), /Platinum, 6 so far, diamond at 7/);
  await a.g.click('#bb .mdls [data-b=Cities]'); assert.deepEqual(await a.g.$$eval('#oB .lvl strong', e => e.map(x => x.textContent)), ['Bronze', 'Silver', 'Gold', 'Platinum', 'Titanium', 'Diamond']);
  await a.g.click('#oX'); await a.g.click('#bb .mdls [data-b=Countries]'); assert.match(await a.g.innerText('#oB .lvl:last-child'), /All 195 countries/); await a.g.click('#oX');
  await a.g.click(M); await a.g.click('#oB .acts [data-b]'); await a.g.click('#cr [data-p=u438]'); await a.g.waitForSelector('#won:not([hidden])');
  assert.match(await a.g.innerText('#won'), /Modern wonders, diamond/); assert.match(await a.g.innerText('#won'), /every single one/);
});

test('an empty start after a damaged file is saved at once', async t => {
  const a = await app(t, '{broken'); await a.g.click('#wN'); await a.g.click('#kY');
  await a.g.waitForFunction(() => localStorage.main); assert.equal(await a.g.evaluate(() => localStorage.aside), '{broken');
  assert.ok(!await a.g.isVisible('#warn')); await a.tick('FR'); assert.equal((await a.saved()).places.FR.s, 'been');
});

const spot = async (t, list, log) => {
  const a = await app(t, file({ IT: { s: 'been' } }, { v: 5, [list]: ['wcolosseum'], log: { wcolosseum: log } }));
  for (const s of ['#tabs [data-t=collections]', '#home [data-s=modern]', '#cr [data-sp=wcolosseum]']) await a.g.click(s);
  a.log = async () => (await a.saved()).log.wcolosseum; return a;
};

test('undo brings back a place with its years and country', async t => {
  const a = await spot(t, 'seen', { y: [2019], c: 'IT' });
  await a.g.click('#qst [data-s=""]'); assert.match(await a.g.innerText('#kB'), /your visit in 2019 and Italy/); await a.g.click('#kN'); assert.deepEqual(await a.log(), { y: [2019], c: 'IT' });
  await a.g.click('#qst [data-s=""]'); await a.g.click('#kY'); assert.equal(await a.log(), undefined); await a.g.click('#tU');
  assert.deepEqual((await a.saved()).seen, ['wcolosseum']); assert.deepEqual(await a.log(), { y: [2019], c: 'IT' });
  await a.g.reload(); await a.g.waitForSelector('#hb [data-id=IT]'); assert.deepEqual(await a.log(), { y: [2019], c: 'IT' });
});

test('plans and visits do not share years', async t => {
  const a = await spot(t, 'wish', { y: [YEAR, YEAR + 1] });
  await a.g.click('#qst [data-s=been]'); await a.g.click('#kY'); assert.deepEqual(await a.log(), { y: [YEAR] });
  await a.g.click('#tU'); assert.deepEqual(await a.log(), { y: [YEAR, YEAR + 1] }); assert.deepEqual((await a.saved()).wish, ['wcolosseum']);
  const b = await spot(t, 'seen', { y: [2019] }); await b.g.click('#qst [data-s=want]'); await b.g.click('#kY'); assert.equal(await b.log(), undefined);
  await b.g.click('#tU'); assert.deepEqual(await b.log(), { y: [2019] });
});

test('clearing a country clears its places and their years, and undo returns both', async t => {
  const a = await app(t, file({ IT: { s: 'been' } }, { v: 5, seen: ['wcolosseum'], log: { wcolosseum: { y: [2019] } } }));
  await a.open('IT'); await a.status(''); await a.g.click('#kY');
  assert.deepEqual([(await a.saved()).seen, (await a.saved()).log], [[], {}]);
  await a.g.click('#tU'); assert.deepEqual([(await a.saved()).seen, (await a.saved()).log], [['wcolosseum'], { wcolosseum: { y: [2019] } }]);
});

test('clearing the UK asks before losing a nation’s note', async t => {
  const a = await app(t, file({ XSC: { s: 'been', n: 'Skye' } })); await a.open('GB'); await a.status('');
  assert.match(await a.g.innerText('#kB'), /your note for Scotland/); await a.g.click('#kN'); assert.equal((await a.saved()).places.XSC.n, 'Skye');
  await a.status(''); await a.g.click('#kY'); assert.deepEqual((await a.saved()).places, {}); await a.g.click('#tU'); assert.equal((await a.saved()).places.XSC.n, 'Skye');
});

test('a backup with only places to see is not called empty', async t => {
  const a = await app(t); await a.g.evaluate(x => { window.onBackup(x) }, file({}, { v: 5, wish: ['wcolosseum'] }));
  const q = await a.g.innerText('#kB'); assert.doesNotMatch(q, /empty/); assert.match(q, /1 place to see/);
});

test('the picture cannot be shared until it matches the choices', async t => {
  const a = await app(t, big), g = a.g; await g.click('#pic'); await g.waitForSelector('#pS:enabled');
  await g.route('**/overpass-latin-800-normal.woff2', async r => { await new Promise(ok => setTimeout(ok, 400)); await r.continue() });
  assert.deepEqual(await g.evaluate(() => { window.old = document.querySelector('#pimg').src; document.querySelector('#pB [data-b=stamps]').click(); return ['pS', 'pD'].map(i => document.getElementById(i).disabled) }), [true, true]);
  await g.waitForSelector('#pS:enabled'); assert.ok(await g.evaluate(() => document.querySelector('#pimg').src !== window.old));
});

test('the privacy policy in the app matches the published one', async t => {
  const a = await app(t); await a.page('settings'); await a.g.click('[data-opt=privacy]');
  const said = await a.g.locator('#oB p').allInnerTexts(), md = await readFile(new URL('../PRIVACY.md', import.meta.url), 'utf8');
  assert.ok(said.length > 3); for (const p of said) assert.ok(md.includes(p), p); assert.ok(md.includes((await a.g.innerText('#oS')).replace('updated', 'updated:')));
});

test('old web viewers get plain colours and a clear message', async t => {
  for (const f of ['app.css', 'app.js']) assert.doesNotMatch(await readFile(new URL(f, ASSETS), 'utf8'), /light-dark\(/);
  const g = await browser.newPage(); t.after(() => g.close()); await g.route('**/app.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'let = ;' }));
  await g.goto(url); assert.match(await g.innerText('body'), /Check your internet/); await g.addInitScript(() => { window.Android = {} });
  await g.goto(url); assert.match(await g.innerText('body'), /Update Android System WebView/);
});

test('every badge level opens what earned it and what is left', async t => {
  const a = await app(t, file({ IT: { s: 'been', y: [2019] }, IN: { s: 'been' }, AQ: { s: 'been' } }, { v: 5, seen: ['bleaningtowerofpisa', 'u252', 'wcolosseum', 'apole', 'rcircle', 'u4'], log: { bleaningtowerofpisa: { y: [2019] } } }));
  await a.page('badges'); const names = await a.g.$$eval('#bb .mdls [data-b]', e => e.map(x => x.dataset.b)); assert.ok(names.length > 15);
  for (const n of names) {
    await a.page('badges'); await a.g.click(`#bb .mdls [data-b="${n}"]`); const levels = await a.g.locator('#oB .lvl').count(), had = +(await a.g.innerText('#oS')).match(/^[\d,]+/)[0];
    for (const i of [0, levels - 1]) {
      await a.g.locator('#oB .lvl').nth(i).click(); assert.doesNotMatch(await a.g.innerText('#oB'), /undefined|NaN|Infinity/);
      if (had) assert.equal(await a.g.locator('#oB .card').first().locator('.part').count(), had, n);
      await a.g.click('#oX'); assert.equal(await a.g.locator('#oB .lvl').count(), levels, n);
    }
    await a.g.click('#oX');
  }
  await a.g.click('#bb .mdls [data-b="Architecture"]'); await a.g.locator('#oB .lvl').first().click();
  assert.match(await a.g.innerText('#oB .card'), /Leaning Tower of Pisa.*\s+Italy, 2019/); await a.g.click('#oB [data-sp=u252]'); assert.match(await a.g.innerText('#qN'), /Taj Mahal/);
});

test('the share picture fits its content', async t => {
  const a = await app(t, file(Object.fromEntries('FR DE IT IN US BR EG JP AU'.split(' ').map(k => [k, { s: 'been' }])))), g = a.g, size = {}; await g.click('#pic');
  for (const w of ['dark', 'light', 'coral']) for (const p of ['merc', 'ee']) for (const b of ['none', 'flags', 'all', 'stamps']) {
    if (await g.isVisible('#pP')) await g.click(`#pP [data-p=${p}]`); for (const s of [`#sw [data-w=${w}]`, `#pB [data-b=${b}]`]) await g.click(s); await g.waitForSelector('#pS:enabled');
    size[p + b] = await g.evaluate(async () => { const i = document.querySelector('#pimg'); await i.decode(); return [i.naturalWidth, i.naturalHeight] }); assert.equal(size[p + b][0], 1080); assert.ok(size[p + b][1] < 2060);
  }
  for (const p of ['merc', 'ee']) assert.ok(size[p + 'none'][1] < size[p + 'flags'][1] - 150);
  assert.deepEqual(await g.evaluate(async () => { const [f, w, c] = await Promise.all(['flags', 'flags-wide', 'countries'].map(async n => (await fetch(`data/${n}.json`)).json())); return c.filter(x => !f[x.id] || !w[x.id]).map(x => x.id) }), []);
  await g.click('#pB [data-b=all]'); await g.waitForSelector('#pS:enabled'); assert.equal(await g.isVisible('#pP'), false); assert.equal(await g.isVisible('#pC'), false); assert.equal(await g.getAttribute('#pU [data-u=un]', 'aria-pressed'), 'true'); const un = await g.getAttribute('#pimg', 'src'); await g.click('#pU [data-u=all]'); await g.waitForSelector('#pS:enabled'); assert.notEqual(await g.getAttribute('#pimg', 'src'), un); assert.equal((await a.saved()).goal?.c ?? 'un', 'un'); await g.click('#pB [data-b=flags]'); await g.waitForSelector('#pS:enabled'); assert.ok(await g.isVisible('#pP'));
});

test('no country is drawn over open sea', async t => {
  const a = await app(t), at = ll => a.g.evaluate(ll => window.areaAt(ll), ll);
  for (const sea of [[45, 71], [165, 71.3], [40, 75], [100, 80], [-170, 72.5], [179, 72.5]]) assert.deepEqual(await at(sea), [], sea.join());
  for (const land of [[100, 65], [179.5, 67.5], [-175, 67], [60, 60], [57, 73.5]]) assert.deepEqual(await at(land), ['RU'], land.join());
});

const tapAt = async (a, ll) => { const [x, y] = await a.g.evaluate(ll => window.xyOf(ll), ll); await a.g.touchscreen.tap(x, y); await a.g.waitForTimeout(150) };

test('a map tap opens one country and changes nothing', async t => {
  const a = await app(t, file({ FR: { s: 'been' }, DE: { s: 'been' }, CD: { s: 'been' }, IN: { s: 'been' }, EG: { s: 'been' } })), before = JSON.stringify((await a.saved()).places ?? {}); await a.g.click('#big'); await a.g.waitForTimeout(200);
  for (const [name, ll] of [['France', [2.5, 46.8]], ['Germany', [10.3, 51.5]], ['DR Congo', [23, -3]], ['India', [78, 22]], ['Egypt', [29, 27]]]) {
    await tapAt(a, ll); assert.ok(await a.g.isVisible('#sheet'), name + ' stays open'); assert.equal(await a.g.innerText('#cN'), name); assert.equal(JSON.stringify((await a.saved()).places), before);
    await a.g.click('#cX');
  }
  const spots = await a.g.evaluate(() => [...Array(12)].map((_, i) => [1 + i % 4, 45 + (i / 4 | 0) * 1.3])); for (const ll of spots) { await tapAt(a, ll); assert.equal(await a.g.innerText('#cN'), 'France', ll.join()); await a.g.click('#cX') }
});

test('plans and notes are never lost without asking', async t => {
  const plan = { s: 'want', y: [YEAR + 1], n: 'Reef' }, a = await app(t, file({ AU: plan, JP: plan }));
  await a.city('melbourne').catch(() => {}); assert.match(await a.g.innerText('#kB'), new RegExp(`your plan for ${YEAR + 1}`)); await a.g.click('#kN');
  assert.deepEqual((await a.saved()).places?.AU ?? plan, plan); assert.deepEqual((await a.saved()).towns ?? [], []);
  await a.g.click('#rows .tick >> nth=0'); await a.g.click('#kY'); assert.deepEqual((await a.saved()).places.AU, { s: 'been', y: [], n: 'Reef' }); assert.match(await a.toast(), /Melbourne.* added, Australia marked as been/);
  await a.g.click('#kind [data-k=c]'); await a.open('JP'); await a.status(''); assert.match(await a.g.innerText('#kB'), /your plan for .* and your note/); await a.g.click('#kN'); assert.deepEqual((await a.saved()).places.JP, plan);
});

test('Back returns to the country, filter, search and place in the list', async t => {
  const a = await app(t, big); await a.add(); await a.g.click('#filt [data-f=been]'); await a.g.fill('#q', 'fr'); await a.open('FR');
  for (const go of ['#tA', '#rB']) {
    await a.g.click(go); await a.g.evaluate(() => appBack()); assert.equal(await a.g.innerText('#cN'), 'France');
    assert.deepEqual(await a.g.evaluate(() => [document.querySelector('#filt [aria-pressed=true]').dataset.f, document.querySelector('#q').value]), ['been', 'fr']);
  }
  await a.g.evaluate(() => { appBack(); appBack() }); await a.page('settings'); await a.page('home'); await a.g.click('#big'); await a.g.evaluate(() => appBack());
  assert.equal(await a.g.innerText('#ttl'), 'My Country Map'); assert.equal(await a.g.getAttribute('#big', 'aria-pressed'), 'false');
});

test('a new search or filter starts at the top', async t => {
  const a = await app(t, big), top = s => a.g.$eval(s, e => e.scrollTop); await a.g.click('#tabs [data-t=collections]'); await a.g.click('#home [data-s=unesco]');
  await a.g.$eval('#col', e => e.scrollTop = 1500); await a.g.fill('#cq', 'india'); assert.equal(await top('#col'), 0);
  await a.g.evaluate(() => { appBack() }); await a.add(); await a.g.$eval('#add', e => e.scrollTop = 1500); await a.g.click('#kind [data-k=t]', { force: true }); assert.equal(await top('#add'), 0);
});

test('the keyboard keeps its place', async t => {
  const a = await app(t, big); await a.add(); await a.g.focus('#rows [data-t=IN]'); await a.g.keyboard.press('Space');
  assert.equal(await a.g.evaluate(() => document.activeElement.dataset.t), 'IN'); assert.equal((await a.saved()).places.IN.s, 'been');
  await a.open('FR'); await a.g.focus('#nI'); for (let i = 0; i < 6; i++) { await a.g.keyboard.press('Tab'); assert.ok(await a.g.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('#sheet, #toast'))) }
});

test('plus finds places from Collections', async t => {
  const a = await app(t, big); await a.g.click('#tabs [data-t=collections]'); await a.g.click('#plus'); assert.equal(await a.g.getAttribute('#kind [data-k=p]', 'aria-pressed'), 'true');
  await a.g.fill('#q', 'colosseum'); await a.g.click('#rows [data-p=wcolosseum]'); assert.deepEqual((await a.saved()).seen, ['wcolosseum']);
});

test('heritage results stay reachable on short screens', async t => {
  for (const [width, height] of [[568, 320], [360, 340], [540, 360], [800, 360], [915, 412], [320, 568]]) {
    const a = await app(t, big, { width, height }); await a.g.evaluate(() => { document.documentElement.style.setProperty('--t', '24px'); document.documentElement.style.setProperty('--b', '24px') });
    await a.g.click('#tabs [data-t=collections]'); await a.g.click('#home [data-s=unesco]'); await a.g.fill('#cq', 'galapagos'); await a.g.locator('#cr .row').first().scrollIntoViewIfNeeded();
    await a.g.click('#cr .tick >> nth=1', { timeout: 2000 }); assert.equal((await a.saved()).wish.length, 1, `${width} by ${height}`);
  }
});

test('the first button is clear of the bar on small phones', async t => {
  for (const [width, height] of [[320, 568], [360, 640], [390, 844]]) {
    const a = await app(t, '', { width, height }); await a.g.evaluate(() => { document.documentElement.style.setProperty('--t', '24px'); document.documentElement.style.setProperty('--b', '24px') }); await a.g.waitForTimeout(100);
    assert.ok(await a.g.evaluate(() => document.querySelector('#hb .btn').getBoundingClientRect().bottom <= document.querySelector('#nav').getBoundingClientRect().top), `${width} by ${height}`);
  }
});

test('labels keep to their buttons with larger text', async t => {
  const a = await app(t, big, { width: 320, height: 640 }); await a.open('FR');
  assert.deepEqual(await a.g.evaluate(() => { const b = [...document.querySelectorAll('#st button')]; b.forEach(e => e.style.fontSize = '20.800px'); return b.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) }), []);
});

test('the welcome guide sets home, choices and goal, once', async t => {
  const a = await app(t, '', { hello: true }), g = a.g; assert.equal(await g.innerText('#hiT'), 'Where do you live?');
  await g.fill('#hiQ', 'austr'); assert.match(await g.innerText('#hiS'), /Select only one/); assert.equal(await g.isVisible('#hiO'), false); await g.click('#hiL [data-home=AT]'); await g.click('#hiL [data-home=AU]'); assert.deepEqual(await g.$$eval('#hiL [role=radio][aria-checked=true]', l => l.map(e => e.dataset.home)), ['AU'], 'only one at a time'); assert.match(await g.innerText('#hiO'), /Also mark Australia as been/); await g.click('#hiF'); assert.equal(await g.innerText('#hiT'), 'Do you like to count countries?'); assert.equal(await g.getAttribute('[data-ct=on]', 'aria-checked'), 'true', 'totals are on unless turned off'); await g.click('#hiF'); assert.equal((await a.saved()).opts.home, 'AU'); assert.equal((await a.saved()).places.AU.s, 'been');
  await g.click('#hi [data-v=all]'); await g.click('#hi [data-v=globe]'); await g.fill('#hiG', '900'); await g.click('#hiF'); assert.match(await a.toast(), /Pick a goal/);
  await g.fill('#hiG', '60'); await g.click('#hiF'); const s = await a.saved(); assert.deepEqual([s.goal.c, s.goal.n, s.prefs.mode], ['all', 60, 'globe']);
  await g.evaluate(() => appBack()); assert.equal(await g.innerText('#hiT'), 'A few choices'); await g.click('#hiF'); await g.click('#hiI'); assert.equal((await a.saved()).places.AQ.s, 'been'); assert.equal(await g.getAttribute('#hiI', 'aria-pressed'), 'true'); await g.click('#hi [data-do=add]'); assert.ok(await g.isVisible('#add'));
  await g.reload(); await g.waitForSelector('#hb [data-id=AU]'); assert.equal(await g.isVisible('#hi'), false);
  const b = await app(t, '', { hello: true }); await b.g.click('#hiX'); await b.g.reload(); await b.g.waitForSelector('#hb .btn'); assert.equal(await b.g.isVisible('#hi'), false);
  const c = await app(t, big, { hello: true }); assert.equal(await c.g.isVisible('#hi'), false); await c.page('settings'); await c.g.click('#hiS2'); for (let i = 0; i < 4; i++) await c.g.click('#hiF'); assert.deepEqual((await c.saved()).places.FR.y, [2020]);
});

test('totals can be turned off, and come back with nothing lost', async t => {
  const a = await app(t, big), g = a.g, seen = async () => (await g.innerText('body')).match(/\d+%|of 195|to go until|My totals|Your level|\d+ countries/g);
  await a.page('home'); assert.ok(await seen()); const before = (await a.saved()).places; await a.page('settings'); await g.click('#ttS [data-v=off]'); assert.equal((await a.saved()).opts.nums, 0);
  assert.equal(await g.isVisible('#gN'), false); assert.equal(await g.isVisible('[data-opt=count]'), false); for (const p of ['home', 'badges', 'trips']) { await a.page(p); assert.equal(await seen(), null, p) }
  await a.page('home'); await g.click('#plus'); assert.doesNotMatch(await g.innerText('#rows'), /\d+ been/); await g.click('#aX');
  await g.reload(); await g.waitForSelector('#hb .ch'); assert.equal(await seen(), null, 'kept after a restart'); await a.page('settings'); await g.click('#ttS [data-v=on]'); const s = await a.saved(); assert.deepEqual([s.places, 'nums' in s.opts], [before, false]); await a.page('home'); assert.ok(await seen());
});

test('Antarctica can be ticked in the list, adds a continent and a badge, and no country', async t => {
  const a = await app(t, big), g = a.g, n = () => g.innerText('#hb .fig'), badge = async b => { await a.page('badges'); return g.getAttribute(`#bb .mdls [data-b="${b}"]`, 'aria-label') };
  const [cold, conts] = [await badge('Antarctica'), await badge('Continents')]; assert.match(await g.getAttribute('#bb .mdls [data-b=Antarctica]', 'class'), /off/);
  await a.page('home'); const was = await n(); await g.click('#plus'); assert.match(await g.innerText('#rows'), /Antarctica, not counted as a country/i);
  await g.click('#rows [data-t=AQ]'); await g.click('#aX'); assert.equal((await a.saved()).places.AQ.s, 'been'); assert.equal(await n(), was);
  assert.notEqual(await badge('Antarctica'), cold); assert.doesNotMatch(await g.getAttribute('#bb .mdls [data-b=Antarctica]', 'class') || '', /off/); assert.notEqual(await badge('Continents'), conts);
});

test('two UK notes are both kept', async t => {
  const a = await app(t), g = a.g; await a.open('GB'); await a.status('been'); await g.fill('#nI', 'UK original'); await g.click('#cX'); await g.click('#aX');
  await a.page('settings'); await g.click('[data-opt=uk]'); await g.click('#oB [data-uk="4"]'); await g.click('#oX');
  await a.open('XSC'); await a.status('want'); await g.fill('#nI', 'Scotland plan'); await g.click('#cX'); await a.open('XSC'); await a.status('been'); await g.reload(); await g.waitForSelector('#hb');
  assert.equal((await a.saved()).places.XSC.n, 'UK original\n\nScotland plan');
});

test('clearing an entry warns about years saved in the areas inside it', async t => {
  const start = { GB: { s: 'been' }, XSC: { s: 'been', y: [2019] } }, a = await app(t, file(start)); await a.open('GB'); await a.status('');
  assert.match(await a.g.innerText('#kB'), /your years for Scotland/); await a.g.click('#kN'); await a.status('want'); await a.g.click('#kN'); await a.g.reload(); await a.g.waitForSelector('#hb'); assert.deepEqual((await a.saved()).places, start);
});

test('adding a year to a plan keeps the areas inside it', async t => {
  const a = await app(t, file({ GB: { s: 'want' }, XSC: { s: 'want', n: 'Skye' } })); await a.open('GB'); await a.g.fill('#yI', String(YEAR + 1)); await a.g.click('#yF button');
  assert.deepEqual((await a.saved()).places, { GB: { s: 'want', y: [YEAR + 1] }, XSC: { s: 'want', n: 'Skye' } });
});

test('a shared site stays when its country is cleared', async t => {
  const a = await app(t, file({ SK: { s: 'been' } }, { v: 5, seen: ['u1133'], log: { u1133: { c: 'SK', y: [2018] } } })); await a.open('SK'); await a.status('');
  assert.match(await a.g.innerText('#kB'), /Beech Forests.* here. That visit stays/); await a.g.click('#kY'); let s = await a.saved(); assert.deepEqual([s.places, s.seen, s.log], [{}, ['u1133'], { u1133: { y: [2018] } }]);
  await a.g.click('#tU'); s = await a.saved(); assert.deepEqual([s.places.SK.s, s.log.u1133], ['been', { c: 'SK', y: [2018] }]);
});

test('undo keeps a year added since', async t => {
  const a = await app(t, big), g = a.g; await g.click('#tabs [data-t=collections]'); await g.click('#home [data-s=modern]'); await g.click('#cr [data-p=wcolosseum]'); await g.click('#cr [data-sp=wcolosseum]'); await g.fill('#qyI', '2018'); await g.click('#qyF button'); await g.click('#tU');
  const s = await a.saved(); assert.deepEqual([s.seen, s.log.wcolosseum, s.places.IT.s], [['wcolosseum'], { y: [2018] }, 'been']); assert.match(await a.toast(), /newer changes were kept/);
});

test('places listed twice in old backups become one', async t => {
  const a = await app(t); await a.g.evaluate(x => { window.onBackup(x) }, file({}, { v: 5, seen: ['glakebaikal', 'u754', 'wcanyon', 'nope'], wish: ['gmountfuji'], towns: ['1159151577', 1159151577], log: { glakebaikal: { y: [2010, 2011.5] }, u754: { y: [2012] } } }));
  assert.match(await a.g.innerText('#kB'), /1 entry is not in this app/); await a.g.click('#kY'); const s = await a.saved();
  assert.deepEqual([s.seen, s.wish, s.log, s.towns], [['u754', 'u75'], ['u1418'], { u754: { y: [2010, 2012] } }, [1159151577]]);
  await a.add(); await a.g.click('#kind [data-k=p]'); await a.g.fill('#q', 'mount fuji'); assert.equal(await a.g.locator('#rows [data-p=u1418]').count(), 1); await a.g.fill('#q', 'baikal'); assert.equal(await a.g.locator('#rows .row').count(), 1);
});

test('display settings come back from the saved file alone', async t => {
  const a = await app(t); await a.restore(file({ FR: { s: 'been' } }, { v: 5, prefs: { mode: 'globe' } })); await a.g.evaluate(() => localStorage.removeItem('mode')); await a.g.reload(); await a.g.waitForSelector('#hb [data-id=FR]');
  assert.equal(await a.g.getAttribute('#mode', 'aria-pressed'), 'true', 'the globe is on');
});

test('the welcome guide keeps a goal while other choices change', async t => {
  const { g } = await app(t, '', { hello: true }); await g.click('#hiF'); await g.click('#hiF'); await g.fill('#hiG', '78'); await g.fill('#hiY', '2042'); for (const v of ['globe', 'all', 'merc']) await g.click(`#hi [data-v=${v}]`);
  const at = () => Promise.all(['#hiG', '#hiY'].map(s => g.inputValue(s))); assert.deepEqual(await at(), ['78', '2042']); await g.click('#hiP'); await g.click('#hiF'); assert.deepEqual(await at(), ['78', '2042']);
});

test('the passport keeps its page and search, and turns with Enter', async t => {
  const a = await app(t, big), g = a.g, back = () => g.evaluate(() => appBack()); await a.page('badges'); await g.click('#stb'); await g.focus('#bR'); await g.keyboard.press('Enter'); await g.waitForTimeout(700); assert.match(await g.innerText('#bp'), /Page 1/);
  await g.click('#bk [data-id=FR]'); await g.click('#tA'); await back(); await back(); assert.match(await g.innerText('#bp'), /Page 1/);
  await g.fill('#sq', 'France'); await g.click('#sg [data-id=FR]'); await g.click('#tA'); await back(); await back(); assert.equal(await g.inputValue('#sq'), 'France');
});

test('a filter in use stays visible while typing on a short screen', async t => {
  const a = await app(t, big), g = a.g; await a.add(); await g.click('#filt [data-f=been]'); await g.setViewportSize({ width: 540, height: 360 }); await g.fill('#q', 'Brazil'); assert.ok(await g.isVisible('#filt'));
  await g.click('#filt [data-f=all]'); await g.focus('#q'); assert.equal(await g.isVisible('#filt'), false); assert.ok(await g.isVisible('#rows [data-id=BR]')); await g.click('#add .fb'); assert.ok(await g.isVisible('#filt')); assert.ok(await g.isVisible('#sort'));
});

test('the flag picture and its label agree', async t => {
  const a = await app(t, file({ IL: { s: 'been' } }, { opts: { d: { PS: 'IL' } } })), g = a.g; await g.evaluate(() => { window.said = []; const c = CanvasRenderingContext2D.prototype, f = c.fillText; c.fillText = function (...x) { said.push(String(x[0])); return f.apply(this, x) } });
  await g.click('#pic'); await g.click('#pB [data-b=all]'); await g.waitForSelector('#pS:enabled'); const n = parseInt(await g.innerText('#pU [data-u=un]')); assert.equal(await g.evaluate(() => said.filter(x => x.startsWith('out of')).pop()), `out of ${n}`);
});

test('long country pages fold, and nothing is out of reach', async t => {
  const y = [...Array(15)].map((_, i) => 2005 + i), a = await app(t, file({ IN: { s: 'been', y, n: 'Home' } })); await a.open('IN'); assert.equal(await a.g.locator('#yC [data-y]').count(), 5); assert.ok(await a.g.isVisible('#yC [data-y="2019"]'));
  await a.g.click('#yC [data-all]'); assert.equal(await a.g.locator('#yC [data-y]').count(), 15); await a.g.click('#yC [data-y="2005"]'); assert.equal((await a.saved()).places.IN.y.length, 14); assert.equal(await a.g.locator('#yC [data-y]').count(), 14);
});

test('no edit loses a note or year without a question', async t => {
  // Random taps, checking that anything lost was asked about first
  const start = file({ GB: { s: 'been', y: [2011], n: 'n-GB' }, XSC: { s: 'want', y: [YEAR + 2], n: 'n-SC' }, XWA: { s: 'been', y: [2015] }, IT: { s: 'been', y: [2019], n: 'n-IT' }, SK: { s: 'been', y: [2018] }, AU: { s: 'want', y: [YEAR + 1], n: 'n-AU' } }, { v: 5, seen: ['wcolosseum', 'u1133'], wish: ['u166'], log: { wcolosseum: { y: [2019] }, u1133: { y: [2018], c: 'SK' }, u166: { y: [YEAR + 1] } }, towns: [1159151577] });
  let seed = 7; const rnd = n => (seed = seed * 48271 % 2147483647) % n;
  for (const uk of [1, 4]) for (let run = 0; run < 12; run++) {
    const a = await app(t, start.replace('"v":5', `"v":5,"opts":{"uk":${uk}}`)), g = a.g;
    const facts = s => [...Object.values(s.places ?? {}).flatMap(p => [...(p.y || []).map(y => 'y' + y), ...(p.n || '').split('\n\n').filter(Boolean)]), ...Object.entries(s.log ?? {}).flatMap(([k, l]) => (l.y || []).map(y => k + y))];
    await a.add(); let was = JSON.parse(start);
    for (let i = 0; i < 6; i++) {
      const id = (uk === 4 ? ['XSC', 'XWA', 'XEN', 'IT', 'SK', 'AU'] : ['GB', 'GB', 'IT', 'SK', 'AU'])[rnd(uk === 4 ? 6 : 5)], spots = ['wcolosseum', 'u1133', 'u166'], what = rnd(3);
      if (what < 2) { await g.click('#kind [data-k=c]'); await g.click(`#rows [data-${what ? 'want' : 't'}=${id}]`) } else { const p = spots[rnd(3)]; await g.click('#kind [data-k=p]'); await g.fill('#q', { wcolosseum: 'colosseum', u1133: 'beech forests of', u166: 'sydney opera' }[p]); await g.click(`#rows [data-${rnd(2) ? 'p' : 'pw'}=${p}]`) }
      const asked = await g.isVisible('#ask'); if (asked) await g.click('#kY'); if (await g.isVisible('#psh')) await g.click('#qX'); await g.fill('#q', '');
      const now = { ...was, ...await a.saved() }, lost = facts(was).filter(f => !facts(now).includes(f)); assert.ok(asked || !lost.length, `uk ${uk} run ${run}: ${id} lost ${lost}`); was = now;
    }
    await g.close();
  }
});

test('the whole world fits the full-screen map in one tap', async t => {
  const a = await app(t, big), at = ll => a.g.evaluate(ll => window.xyOf(ll)[0], ll), fits = async () => await at([-150, 65]) > 0 && await at([170, -45]) < 400;
  await a.g.click('#big'); await a.g.waitForTimeout(200); assert.equal(await fits(), false); await a.g.click('#zfit'); assert.ok(await fits()); await a.g.click('#zfit'); assert.equal(await fits(), false);
});

test('every collection names its source, and only the full list has UNESCO in its name', async t => {
  const a = await app(t, big), g = a.g; await g.click('#tabs [data-t=collections]'); const sets = await g.$$eval('#home [data-s]', e => e.map(x => [x.dataset.s, x.querySelector('strong').textContent]));
  assert.equal(sets.length, 10); assert.deepEqual(sets.slice(0, 5).map(s => s[0]).concat(sets.slice(-2).map(s => s[0])), ['unesco', 'modern', 'natural', 'ancient', 'cat0', 'north', 'south']); assert.deepEqual(sets.map(s => s[1]).filter(n => n.includes('UNESCO')), ['UNESCO World Heritage']);
  const cards = await g.locator('#home [data-s]').allInnerTexts(); assert.equal(cards.filter(c => c.includes('Source: UNESCO')).length, 6); for (const c of cards) { assert.match(c, /Source: /); assert.doesNotMatch(c, /Criteri/) }
  for (const [id] of sets) { await g.click(`#home [data-s="${id}"]`); assert.ok((await g.innerText('#cw')).length > 10, id); assert.ok(await g.locator('#cr .row').count() > 3, id); await g.click('#co') }
  for (const p of ['home', 'badges', 'you', 'settings']) { await a.page(p); assert.doesNotMatch(await g.innerText('#' + p), /(?<!UNESCO )World Heritage/, p) }
});

test('marks on removed places move to their UNESCO site or stay in the file', async t => {
  const a = await app(t), text = file({ FR: { s: 'been' } }, { v: 5, seen: ['beiffeltower', 'blouvre', 'bshanghaitower', 'rtromso', 'nope'], wish: ['gniagarafalls', 'weverest'], log: { blouvre: { y: [2026] }, rtromso: { y: [2025] }, gniagarafalls: { y: [YEAR + 1] } } });
  await a.g.evaluate(x => { window.onBackup(x) }, text); assert.match(await a.g.innerText('#kB'), /1 entry is not in this app/); await a.g.click('#kY');
  const want = { seen: ['bshanghaitower', 'rtromso'], wish: ['gniagarafalls'], log: { rtromso: { y: [2025] }, gniagarafalls: { y: [YEAR + 1] } } }; let s = await a.saved();
  assert.deepEqual([s.seen, s.wish, s.log, s.old], [['u600'], ['u120'], { u600: { y: [2026] } }, want]);
  await a.g.reload(); await a.g.waitForSelector('#hb [data-id=FR]'); await a.tick('DE'); s = await a.saved(); assert.deepEqual([s.old, s.seen], [want, ['u600']]);
  await a.restore(JSON.stringify(s)); assert.deepEqual((await a.saved()).old, want);
  await a.add(); await a.g.click('#kind [data-k=p]'); await a.g.fill('#q', 'eiffel'); assert.equal(await a.g.locator('#rows [data-p=u600]').count(), 1);
});

test('polar steps count what they pass, and tick from the badge', async t => {
  const a = await app(t, big), g = a.g, on = () => g.$$eval('#oB .spots .row .tick:not(.w)', e => e.map(x => x.getAttribute('aria-pressed') === 'true')), go = async n => { await a.page('badges'); await g.click(`#bb .mdls [data-b="${n}"]`) };
  await go('The Arctic'); assert.deepEqual(await on(), [false, false, false, false]); await g.click('#oB [data-stp=r80]'); assert.deepEqual(await on(), [true, false, true, false]); await g.waitForSelector('#won:not([hidden])'); assert.match(await g.innerText('#wnT'), /The Arctic, silver/); await g.click('#wnX');
  assert.equal(await g.locator('#oB .spots .tick[disabled]').count(), 1); await g.click('#oB .tick[data-set=arctic]'); assert.equal(await g.locator('#cr .row').count(), 6); await g.click('#cr [data-p=u1149]'); await g.waitForSelector('#won:not([hidden])'); await g.click('#wnX'); await g.click('#co');
  assert.deepEqual(await on(), [true, true, true, false]); await g.click('#oX');
  await go('Antarctica'); await g.click('#oB [data-stp=apole]'); if (await g.isVisible('#ask')) await g.click('#kY'); assert.deepEqual(await on(), [false, true, true, true, true]); assert.equal((await a.saved()).places.AQ.s, 'been');
  await g.waitForTimeout(900); if (await g.isVisible('#won')) await g.click('#wnX'); await g.click('#oB .go[data-cid=AQ]'); assert.match(await g.innerText('#rB'), /Antarctica steps: 4 of 5/); await g.click('#rB'); assert.equal(await g.innerText('#ct'), 'Antarctica'); await g.click('#cr [data-stp=adrake]'); await g.click('#qX'); assert.match(await g.innerText('#cs'), /5 of 5 been/); await g.waitForSelector('#won:not([hidden])'); assert.match(await g.innerText('#wnT'), /Antarctica, diamond/);
});

test('no photo is asked for until photos are on', async t => {
  const a = await app(t, big), g = a.g, asked = []; await g.route('**/photo/**', r => { asked.push(r.request().url()); return r.fulfill({ status: 404, body: '' }) });
  await g.evaluate(() => Object.assign(window.Android, { photoSize: () => 2e6, clearPhotos() { window.cleared = 1 }, openPage(u) { window.went = u } }));
  await a.page('settings'); assert.equal(await g.isVisible('#phC'), true); assert.equal(await g.getAttribute('#phS [data-v=off]', 'aria-pressed'), 'true'); assert.match(await g.innerText('#phX'), /2 MB/); await a.page('home');
  await g.click('#tabs [data-t=collections]'); await g.click('#home [data-s=unesco]'); await g.fill('#cq', 'taj mahal'); await g.click('#cr [data-sp=u252]');
  await g.waitForSelector('#qP [data-pics=on]'); assert.ok((await g.innerText('#qD')).length > 80); assert.match(await g.innerText('#qU'), /masterpiece.*\s+World Heritage since 1983/); assert.equal(asked.length, 0);
  await g.click('#qP [data-pics=off]'); assert.equal(await g.isVisible('#qP'), false); assert.doesNotMatch(await g.innerText('#qA'), /Photo:/); await g.click('#qX'); await g.click('#cr [data-sp=u252]'); await g.waitForTimeout(100); assert.equal(await g.isVisible('#qP'), false); assert.equal(asked.length, 0);
  await g.evaluate(() => { appBack(); appBack() }); await a.page('settings'); await g.click('#phS [data-v=on]'); await a.page('home'); await g.click('#home [data-s=unesco]'); await g.fill('#cq', 'taj mahal'); await g.click('#cr [data-sp=u252]');
  await g.waitForSelector('#qP [data-again]'); assert.equal(asked.length, 1); assert.match(asked[0], /\/photo\/commons\/thumb\//); assert.match(await g.innerText('#qA'), /Photo: .+ Wikimedia Commons/);
  await g.click('#qA button >> nth=0'); assert.match(await g.evaluate(() => window.went), /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/); assert.equal((await a.saved()).prefs?.pics, undefined);
  await g.unroute('**/photo/**'); await g.route('**/photo/**', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640"/>' })); await g.click('#qP [data-again]'); await g.waitForSelector('#qP img.in');
  const box = async s => await g.locator(s).boundingBox(), pic = await box('#qP'), head = await box('#psh header'); assert.ok(pic.y + pic.height <= head.y + 1, 'photo is above the name');
});

test('restoring from the welcome guide ends on the map', async t => {
  const a = await app(t, '', { hello: true }), g = a.g; await g.waitForSelector('#hi:not([hidden])'); for (let i = 0; i < 3; i++) await g.click('#hiF'); await g.click('#hiB [data-do=restore]');
  assert.equal(await g.isVisible('#hi'), false); await a.restore(big); assert.equal(await g.isVisible('#home'), true); assert.equal(await g.isVisible('#settings'), false); assert.equal(await g.getAttribute('#nav [data-v=home]', 'aria-current'), 'true'); await g.waitForSelector('#hb [data-id=FR]');
});

test('the UNESCO list filters by the four categories, in one country too', async t => {
  const a = await app(t, file({ IN: { s: 'been' } })), g = a.g, count = async () => { while (await g.locator('#more').count()) await g.click('#more'); return g.locator('#cr .row').count() };
  await g.click('#tabs [data-t=collections]'); const cards = await g.$$eval('#home [data-s^=cat]', e => e.map(x => [x.querySelector('strong').textContent, +x.querySelector('small').textContent.match(/of ([\d,]+)/)[1]]));
  await g.click('#home [data-s=unesco]'); const chips = await g.$$eval('#ck button', e => e.map(x => x.textContent)); assert.deepEqual(chips.slice(1), cards.map(c => c[0]));
  for (const [name, n] of cards) { await g.click(`#ck [data-k="${name}"]`); assert.equal(await count(), n, name) }
  assert.doesNotMatch(await g.innerText('#col'), /Cultural,|Natural,|Mixed/); await g.click('#co');
  await a.page('home'); await g.click('#tabs [data-t=countries]'); await a.open('IN'); await g.click('#rB'); assert.equal(await g.getAttribute('#ck [data-k=all]', 'aria-pressed'), 'true');
  await g.click('#ck [data-k=Architecture]'); assert.match(await g.innerText('#cr'), /Taj Mahal\s+Architecture, India/); assert.doesNotMatch(await g.innerText('#cr'), /Ajanta/); await g.click('#cr [data-sp=u252]'); assert.equal(await g.innerText('#qS'), 'Architecture, India');
});

// The iPhone app's tests compare themselves with this file. RECORD=1 writes it again
test('the results the iPhone app is checked against are up to date', async t => {
  const ios = new URL('../ios/', import.meta.url), at = new URL('Tests/android-results.json', ios), now = {};
  for (const [name, f] of [['demo', 'App/Demo/demo.json'], ['other', 'Tests/other.json']]) {
    const a = await app(t, await readFile(new URL(f, ios), 'utf8')), g = a.g; await a.page('badges');
    const badges = await g.$$eval('#bb .mdls button:not([data-cid])', e => e.map(x => x.getAttribute('aria-label')));
    await a.page('settings'); await g.click('[data-opt=count]'); const [count, of] = await g.$$eval('#oB .tot p:first-child :is(b, i)', e => e.map(x => +x.textContent.match(/\d+/)[0])); await g.click('#oX');
    now[name] = { badges, count, of };
    await a.page('you'); now[name].continents = await g.$$eval('#mine .card:has(.cont) >> nth=0 >> .cont', e => e.map(x => [...x.children].map(y => y.textContent).filter(Boolean).join(' ')));
  }
  if (process.env.RECORD) await writeFile(at, JSON.stringify(now, null, 1));
  assert.deepEqual(now, JSON.parse(await readFile(at, 'utf8')));
});

test('no two parts of the page share an id', async () => {
  const ids = [...(await readFile(new URL('../app/src/main/assets/index.html', import.meta.url), 'utf8')).matchAll(/ id="([^"]+)"/g)].map(m => m[1]); assert.deepEqual(ids.filter((v, i) => ids.indexOf(v) !== i), []);
});

test('My totals belongs to the Map screen, and Back returns there', async t => {
  const a = await app(t, big), g = a.g; await a.page('trips'); assert.doesNotMatch(await g.innerText('#trips'), /My totals/); await a.page('you'); assert.ok(await g.isVisible('#you')); assert.equal(await g.getAttribute('#nav [data-v=home]', 'aria-current'), 'true'); assert.equal(await g.getAttribute('#nav [data-v=trips]', 'aria-current'), 'false');
  await g.evaluate(() => appBack()); assert.ok(await g.isVisible('#home')); await a.page('you'); await g.click('#nav [data-v=home]'); assert.ok(await g.isVisible('#home')); assert.equal(await g.isVisible('#you'), false);
});

test('cities and places to add start with a country', async t => {
  const a = await app(t), g = a.g, heads = () => g.$$eval('#rows .land', l => l.map(e => e.dataset.g)), ticks = () => g.locator('#rows .row .tick').count(), now = async () => (await g.textContent('#landB > span')).trim(), pick = async c => g.selectOption('#landS', c);
  await a.add(); assert.equal(await g.isVisible('#landB'), false); await g.evaluate(() => { for (const c of ['US', 'JP', 'CA']) setStatus(c, 'been') }); await g.click('#kind [data-k=t]'); assert.deepEqual(await heads(), ['CA', 'JP', 'US']); assert.equal(await ticks(), 0);
  await g.click('#rows [data-g=CA]'); assert.match(await now(), /Canada/); assert.ok(await ticks() > 50); assert.match(await g.textContent('#rows'), /Vancouver/); await g.click('#rows .row .tick >> nth=0'); await g.evaluate(() => { appBack() }); assert.match(await g.textContent('#rows [data-g=CA]'), /1 of \d+ cities/);
  // A plain drop-down of every country, the ones you have been to first
  const opts = await g.$$eval('#landS optgroup', l => l.map(o => [o.label, [...o.children].map(x => x.value)])); assert.deepEqual(opts[0][0], 'Countries you’ve been to'); assert.deepEqual(opts[0][1], ['CA', 'JP', 'US']); assert.ok(opts[1][1].length > 200);
  // A country's cities sort by size or by name
  await pick('JP'); const first = () => g.textContent('#rows .row >> nth=0'); const big = await first(); await g.click('#rows [data-cs=az]'); assert.match(await g.textContent('#rows h3 >> nth=-1'), /A to Z/); assert.notEqual(await first(), big); await g.click('#rows [data-cs=big]'); assert.equal(await first(), big); await g.evaluate(() => { appBack() });
  await pick('JP'); assert.match(await g.textContent('#rows'), /Tokyo/); await pick('FR'); assert.match(await now(), /France/); assert.match(await g.textContent('#rows'), /Paris/); await g.fill('#q', 'vancouver'); assert.equal(await ticks(), 0); await g.fill('#q', '');
  await g.click('#kind [data-k=p]'); assert.match(await now(), /France/); assert.match(await g.textContent('#rows'), /Eiffel/); await pick('JP'); assert.match(await g.textContent('#rows'), /Mount Fuji/); assert.doesNotMatch(await g.textContent('#rows'), /Eiffel/);
  for (let i = 0; i < 8 && (await heads()).length !== 3; i++) await g.evaluate(() => { appBack() }); assert.equal((await heads()).length, 3); await g.click('#kind [data-k=c]'); assert.equal(await g.isVisible('#landB'), false);
});

const visited = (y, t) => file({ JP: { s: 'been', y, ...(t ? { t } : {}) } }), look = a => a.g.evaluate(() => [viL.textContent, viN.textContent, viT.textContent]);
test('each year counts as a visit, and more can be added', async t => {
  const a = await app(t, visited([2019, 2023])); await a.open('JP'); assert.deepEqual(await look(a), ['Visitor', '2', '1 more visit to Regular']); assert.equal(await a.g.isDisabled('#viD'), true);
  await a.g.click('#viU'); assert.deepEqual(await look(a), ['Regular', '3', '2 more visits to Go-to guide']); assert.match(await a.toast(), /Japan: Regular/); assert.equal((await a.saved()).places.JP.t, 3);
  await a.g.fill('#yI', '2024'); await a.g.click('#yF button'); assert.deepEqual([(await look(a))[1], (await a.saved()).places.JP.t], ['3', undefined]);
  await a.g.click('#viU'); await a.g.click('#viU'); await a.g.click('#yC [data-y="2019"]'); assert.equal((await look(a))[1], '5'); await a.g.click('#viD'); assert.equal((await a.saved()).places.JP.t, 4);
});

test('country levels start at 1, 3, 5, 10 and 15 visits', async t => {
  const a = await app(t), got = [];
  for (const n of [1, 2, 3, 4, 5, 9, 10, 14, 15, 40]) { await a.restore(visited([], n)); await a.open('JP'); got.push((await look(a))[0]); await a.g.click('#cX') }
  assert.deepEqual(got, ['Visitor', 'Visitor', 'Regular', 'Regular', 'Go-to guide', 'Go-to guide', 'Expert', 'Expert', 'Like a local', 'Like a local']);
});

test('visits come back from a backup, and odd ones are ignored', async t => {
  const a = await app(t); await a.restore(file({ JP: { s: 'been', y: [2019], t: 12 }, FR: { s: 'been', t: -3 }, DE: { s: 'been', t: 'x' }, IT: { s: 'want', t: 9 }, ES: { s: 'been', y: [2001, 2002], t: 2 }, TH: { s: 'been', t: 1e6 } }));
  const p = (await a.saved()).places; assert.deepEqual(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.t])), { JP: 12, FR: undefined, DE: undefined, IT: undefined, ES: undefined, TH: 999 });
});

test('a country moved to Want to go loses its visits, and undo returns them', async t => {
  const a = await app(t, visited([2019], 6)); await a.open('JP'); await a.status('want'); if (await a.g.isVisible('#ask')) await a.g.click('#kY');
  assert.equal((await a.saved()).places.JP.t, undefined); assert.equal(await a.g.isVisible('#viW'), false); await a.g.click('#tU'); assert.equal((await a.saved()).places.JP.t, 6);
});

test('the front page shows badges for visited countries and for wishes', async t => {
  const a = await app(t, file({ JP: { s: 'been', t: 15 }, FR: { s: 'want' } })); await a.g.waitForSelector('#hb [data-id=JP] .msm'); assert.equal(await a.g.locator('#hb [data-id=FR] .msm').count(), 1);
  await a.page('badges'); assert.equal(await a.g.locator('#bb [data-cid=JP] .mbig').count(), 1); await a.g.click('#bb [data-cid=JP]'); assert.equal((await look(a))[0], 'Like a local');
});

test('every country and territory has a badge', async t => {
  const a = await app(t); await a.g.waitForFunction(() => Medals.has('FR')); assert.deepEqual(await a.g.evaluate(async () => (await (await fetch('data/countries.json')).json()).filter(c => !Medals.has(c.id)).map(c => c.id)), []);
});

test('without the flag pictures the country list still works', async t => {
  const a = await app(t, visited([2019])); await a.g.route('**/data/flags.json*', r => r.abort()); await a.g.reload(); await a.g.waitForSelector('#hb [data-id=JP]'); await a.open('JP');
  assert.equal(await a.g.isVisible('#viM'), false); assert.equal((await look(a))[0], 'Visitor');
});

test('no two parts of the page share an id', async t => {
  const ids = [...(await readFile(new URL('index.html', ASSETS), 'utf8')).matchAll(/ id="([^"]+)"/g)].map(m => m[1]); assert.deepEqual(ids.filter((v, i) => ids.indexOf(v) !== i), []);
});

test('A to Z lists the other countries of the letters already found', async t => {
  const a = await app(t, file({ OM: { s: 'been' }, FR: { s: 'been' }, FJ: { s: 'want' } })), g = a.g; await a.page('az');
  assert.match(await g.innerText('#azM'), /More in your letters\s+\d+ countr/); const rows = await g.$$eval('#azM .part', e => e.map(x => x.innerText.replace(/\s+/g, ' ')));
  assert.equal(rows.length, 1); assert.match(rows[0], /^F Fiji, Finland/); assert.doesNotMatch(rows[0], /France/); // Oman is the only O, so O is complete
  await g.click('#azM [data-l=F]'); assert.match(await g.textContent('#rows'), /Finland/); await g.click('#rows [data-t=FI]'); await g.evaluate(() => appBack()); assert.doesNotMatch(await g.innerText('#azM'), /Finland/);
});

test('the home country has its own badge above every level, without a number of visits', async t => {
  const a = await app(t, file({ JP: { s: 'been', t: 20 }, CH: { s: 'been' }, FR: { s: 'want' } }, { opts: { home: 'CH' } })); await a.g.waitForSelector('#hb .msm'); await a.open('CH');
  assert.deepEqual([await a.g.innerText('#viL'), await a.g.innerText('#viT'), await a.g.isVisible('#viS')], ['Home', 'Your home country', false]); assert.match(await a.g.innerHTML('#viM'), />HOME</); await a.g.click('#cX');
  await a.open('JP'); assert.deepEqual([await a.g.innerText('#viL'), await a.g.isVisible('#viS'), await a.g.innerText('#viT')], ['Like a local', true, 'The highest level']); await a.g.click('#cX'); await a.g.evaluate(() => { if (!document.getElementById('add').hidden) appBack() });
  await a.page('badges'); assert.deepEqual(await a.g.$$eval('#bb [data-cid]', e => e.map(x => x.dataset.cid)), ['CH', 'JP']);
});

test('a country page has facts, lists to tick and phrases under the note', async t => {
  const a = await app(t, file({ IN: { s: 'been' } }, { seen: ['u252'] })); await a.open('IN'); await a.g.waitForSelector('#tvB .tv');
  const box = () => a.g.innerText('#tvB'); assert.doesNotMatch(await box(), /When to visit/); assert.match(await box(), /India, for travellers[\s\S]*New Delhi[\s\S]*INR[\s\S]*Major attractions[\s\S]*Native animals[\s\S]*Local food[\s\S]*Say it[\s\S]*Good to know[\s\S]*Bring home/);
  assert.equal(await a.g.$eval('#nW', e => e.compareDocumentPosition(document.getElementById('tvB')) & 4), 4); // below the note
  assert.equal(await a.g.getAttribute('#tvB [data-ts=u252]', 'aria-pressed'), 'true'); // the Taj Mahal is already in the collections
  await a.g.click('#tvB [data-tk="IN.masaladosa"]'); assert.deepEqual((await a.saved()).tick, ['IN.masaladosa']); assert.match(await a.toast(), /Tried: Masala dosa/); await a.g.click('#toast button'); assert.equal((await a.saved()).tick, undefined);
  await a.g.click('#tvB [data-ts=u252]'); assert.deepEqual((await a.saved()).seen, []);
  assert.equal(await a.g.$$eval('#tvB [data-tl]', e => e.length), 10); assert.equal(await a.g.$$eval('#tvB .tvq', e => e.length), 4);
  await a.g.click('#tvB [data-tl=gu]'); assert.match(await box(), /આભાર/); await a.g.click('#tvB [data-tm]'); assert.ok(await a.g.$$eval('#tvB .tvq', e => e.length) > 30); assert.match(await box(), /Emergencies/);
  await a.g.click('#cX'); await a.open('IN'); assert.equal(await a.g.getAttribute('#tvB [data-tl=gu]', 'aria-pressed'), 'true'); assert.equal(await a.g.$$eval('#tvB .tvq', e => e.length), 4);
});

test('ticks survive a backup and a restore, and odd ones are dropped', async t => {
  const a = await app(t, file({ JP: { s: 'been' } }, { tick: ['JP.ramen', 'JP.ramen', 'bad', 7, '<b>'] })); await a.open('JP'); assert.equal(await a.g.getAttribute('#tvB [data-tk="JP.ramen"]', 'aria-pressed'), 'true');
  await a.g.click('#tvB [data-tk="JP.sushi"]'); assert.deepEqual((await a.saved()).tick, ['JP.ramen', 'JP.sushi']);
});

test('every country shows a badge: plain, dashed for a plan, or its level', async t => {
  const a = await app(t, file({ FR: { s: 'been' }, KE: { s: 'want' } })); await a.g.waitForSelector('#hb [data-g=want] .msm path[pathLength]'); assert.equal(await a.g.$$eval('#hb .fl', e => e.filter(x => !x.querySelector('svg')).length), 0);
  for (const [id, dashed] of [['KE', 1], ['FR', 0], ['BR', 0]]) { await a.open(id); assert.equal(await a.g.$$eval('#cF .msm path[pathLength]', e => e.length), dashed, id); await a.g.click('#cX'); await a.g.evaluate(() => { if (!document.getElementById('add').hidden) appBack() }) }
});

test('the guide has an index, a search box and pages that lead to each other', async t => {
  const a = await app(t, file({ FR: { s: 'been' } })); await a.page('settings'); await a.g.click('[data-opt=guide]'); await a.g.waitForSelector('.gl'); const all = await a.g.$$eval('.gl', e => e.length); assert.ok(all >= 30);
  await a.g.fill('#gq', 'phrases'); assert.ok(await a.g.$$eval('.gl', e => e.length) < 12); await a.g.fill('#gq', 'zzzz'); assert.match(await a.g.innerText('#gi'), /Nothing found/); await a.g.fill('#gq', '');
  await a.g.click('.gl'); for (let i = 1; i < all; i++) { assert.match(await a.g.innerText('#oS'), new RegExp(`page ${i} of ${all}$`)); assert.ok(await a.g.$eval('.gp', e => e.innerText.trim().length > 40)); assert.deepEqual(await a.g.$$eval('.gp img', e => Promise.all(e.map(i => i.decode().then(() => 1, () => 0)))).then(v => v.filter(x => !x)), []); await a.g.click('.gn button:last-child') }
  await a.g.evaluate(() => appBack()); assert.match(await a.g.innerText('#oS'), new RegExp(`page ${all - 1} of`)); await a.g.click('[data-gx]'); await a.g.click('[data-gp=check-your-badges]'); await a.g.click('[data-gs]'); assert.equal(await a.g.innerText('#ttl'), 'Badges');
});

test('the welcome list has badges on the first start too', async t => {
  const a = await app(t, '', { hello: true }); await a.g.waitForSelector('#hiL .msm'); assert.equal(await a.g.$$eval('#hiL .fl', e => e.filter(x => !x.querySelector('svg')).length), 0);
});
