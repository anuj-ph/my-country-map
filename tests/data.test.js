import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => JSON.parse(readFileSync(new URL(`../app/src/main/assets/data/${f}.json`, import.meta.url)));
const countries = read('countries'), cities = read('cities'), places = read('places'), world = read('world');
const shapes = new Set(world.objects.g.geometries.map(g => g.id)), ids = new Set(countries.map(c => c.id));
const spot = (x, y) => Math.abs(x) <= 180 && Math.abs(y) <= 90;

test('there are 193 UN members and no repeated ids', () => {
  assert.equal(countries.filter(c => c.un).length, 193);
  for (const list of [countries.map(c => c.id), cities.map(c => c[0]), places.map(p => p[0])]) assert.equal(new Set(list).size, list.length);
});
test('every city and place is in a known country and on the map', () => {
  for (const c of cities) assert.ok((ids.has(c[2]) || shapes.has(c[2])) && spot(c[3], c[4]), String(c));
  for (const p of places) assert.ok(p[2].length && p[2].every(c => ids.has(c) || shapes.has(c)) && spot(p[3], p[4]), String(p));
});
test('World Heritage sites match the UNESCO totals of July 2026', () => {
  const n = k => places.filter(p => p[0][0] === 'u' && p[5] === k).length; assert.deepEqual([n('C'), n('N'), n('M')], [991, 240, 42]);
});
test('no two cities look the same in a list', () => {
  const names = cities.map(c => [c[1], c[2], c[5]].join('|')); assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});
test('every UNESCO site has criteria and a year that agree with its type', () => {
  const sites = places.filter(p => p[0][0] === 'u');
  for (const p of sites) {
    assert.match(p[7], /^1?2?3?4?5?6?7?8?9?0?$/); assert.ok(p[7] && p[8] >= 1978 && p[8] <= 2026, p[1]);
    const c = /[1-6]/.test(p[7]), n = /[7890]/.test(p[7]); assert.equal(p[5], c && n ? 'M' : c ? 'C' : 'N', p[1]);
  }
  // Sites listed each year, from UNESCO's statistics
  const by = y => sites.filter(p => p[8] === y).length; assert.deepEqual([1978, 1979, 1980, 1981, 1982, 1983, 1984, 2017, 2018, 2019, 2021, 2023, 2024, 2025].map(by), [12, 45, 27, 26, 24, 29, 22, 21, 19, 29, 34, 45, 24, 26]);
});
test('summaries and photos are for listed places and carry their credits', () => {
  const info = read('info'), known = new Set(places.map(p => p[0])), all = Object.entries(info); assert.ok(all.length > 1270);
  for (const [id, [text, title, shot]] of all) {
    assert.ok(known.has(id), id); if (text) assert.ok(typeof title === 'string' && /[.!?)”"]$/.test(text.trim()) && text.length > 30 && text.length < 700 && !/[{}[\]<>]|==|\(\s*[,;)]/.test(text), id + text);
    if (shot) assert.ok(shot.length === 4 && shot[0].startsWith('commons/') && !shot[0].includes('/..') && /^commons\/[A-Za-z0-9%/._()!*',~:;@&=+$-]+$/.test(shot[0]) && shot[1] && shot[2] && shot[3], id + shot);
  }
});
test('every place has a summary, and every city is in one country the app lists', () => {
  const info = read('info'); assert.deepEqual(places.filter(p => p[0][0] === 'u' && !info[p[0]]?.[0]).map(p => p[1]), []);
  const cities = read('cities'), names = cities.map(c => c[1]); assert.equal(new Set(cities.map(c => c[0])).size, cities.length); assert.deepEqual(names.filter(n => /\s\s|\u200e|^\s|\s$/.test(n)), []);
  for (const [n, c] of [['Cayenne', 'GF'], ['Fort-de-France', 'MQ'], ['Kapan', 'AM'], ['Saint-Louis', 'SN'], ['Astana', 'KZ'], ['Copenhagen', 'DK'], ['Yacuíba', 'BO'], ['Hebron', 'PS']]) assert.ok(cities.some(x => x[1] === n && x[2] === c), n);
});
test('the four categories hold the places people expect', () => {
  const is = id => { const p = places.find(p => p[0] === id); return [p[7].includes('0') && 'W', /[78]/.test(p[7]) && 'N', p[9]].filter(Boolean).join('') };
  assert.deepEqual(['u1', 'u156', 'u337', 'u672', 'u403', 'u252', 'u83', 'u166', 'u404', 'u326', 'u483', 'u274', 'u174'].map(is), ['WN', 'WN', 'W', 'N', 'N', 'A', 'A', 'A', 'H', 'H', 'H', 'NH', '']);
  for (const p of places) if (p[9]) assert.ok(p[0][0] === 'u' && 'AH'.includes(p[9]) && p[5] !== 'N', p[1]);
});

test('the iPhone app can still make its lists from the app’s files', async () => {
  const { execFileSync } = await import('node:child_process'), { readFile } = await import('node:fs/promises'); execFileSync('node', [new URL('../ios/shared-data.mjs', import.meta.url).pathname]);
  const r = JSON.parse(await readFile(new URL('../ios/Generated/rules.json', import.meta.url))); assert.equal(r.metals.length, 7); assert.equal(r.know.length, 5); for (const c of [...r.metals.flat(), ...r.homeMetal]) assert.match(c, /^#[0-9a-f]{6}$/);
});

test('the travel pages are complete and match their lists', async () => {
  const { readFile } = await import('node:fs/promises'), { make } = await import('../data-src/build.mjs'), text = String(await readFile(new URL('../app/src/main/assets/data/travel.json', import.meta.url))), { out } = make(); assert.equal(text, out, 'run node data-src/build.mjs');
  const { c, l } = JSON.parse(text), at = f => readFile(new URL(`../app/src/main/assets/data/${f}.json`, import.meta.url)).then(JSON.parse), [lands, sites] = await Promise.all([at('countries'), at('places')]);
  for (const x of lands) {
    const t = c[x.id]; assert.ok(t, x.name); if (!x.un) continue;
    assert.match(t.cur, /\([A-Z]{3}\)$/, x.name); assert.match(t.call, /^\+\d/, x.name); assert.ok(t.see.length >= 3 && t.wild.length >= 3 && t.eat.length >= 3 && t.buy, x.name); assert.match(t.wh, /^[012]{12}$/, x.name); assert.match(t.wh, /2/, x.name); assert.match(t.pl, /^[A-O](, [A-O])*$/, x.name); assert.ok(['T', 'B'].includes(t.w), x.name);
    for (const k of t.sp) assert.ok(l[k], `${x.name} ${k}`); for (const [, , s] of t.see) if (s) assert.ok(sites.find(p => p[0] === s).p === undefined && sites.find(p => p[0] === s)[2].includes(x.id), `${x.name} ${s}`);
  }
  for (const [k, p] of Object.entries(l)) { assert.equal(p.length, 41, k); for (const i of [1, 2]) assert.ok(p[i], `${k} ${i}`); for (const w of p.slice(1)) if (Array.isArray(w)) assert.match(w[1], /[a-zA-Z0-9]/, `${k} ${w}`) }
});
