// Checks the bundled lists against each other.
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
