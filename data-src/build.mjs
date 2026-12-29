// Makes app/src/main/assets/data/travel.json from the lists in this folder: node data-src/build.mjs
import {readFileSync, writeFileSync} from 'node:fs';
const here = new URL('.', import.meta.url), data = new URL('../app/src/main/assets/data/', here);
const lines = f => readFileSync(new URL(f, here), 'utf8').trim().split('\n').map(l => l.split('|'));
export const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and');
export const slug = s => plain(s).replace(/ø/g, 'o').replace(/đ/g, 'd').replace(/ł/g, 'l').replace(/ı/g, 'i').replace(/æ/g, 'ae').replace(/ß/g, 'ss').replace(/þ/g, 'th').replace(/ð/g, 'd').replace(/[^a-z0-9]/g, '').slice(0, 60);
const sites = JSON.parse(readFileSync(new URL('places.json', data))), same = JSON.parse(readFileSync(new URL('same.json', here)));
const pairs = t => t.split(';').map(x => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)] });
export function make() {
  const c = {}, unlinked = [];
  for (const [id, , , cur, call, side, sos, note] of lines('facts.txt')) c[id] = {cur, call, side: side[0] || '', sos, ...(note ? {note} : {})};
  for (const [id, of, sp, pl, v, w, tip, see, wild, eat, buy] of lines('countries.txt')) {
    const link = name => { const s = slug(name), hit = sites.find(p => p[2].includes(id) && slug(p[1]) === s); return hit ? hit[0] : same[id + '.' + name] || (unlinked.push(id + '.' + name), '') };
    Object.assign(c[id] ??= {}, {of: of.split('/'), sp: sp ? sp.split(' ') : [], pl: pl.trim().split(' ').join(', '), v, w, tip, see: pairs(see).map(([n, d]) => { const k = link(n); return k ? [n, d, k] : [n, d] }), wild: pairs(wild), eat: pairs(eat), buy});
  }
  for (const [id, place, w] of lines('when.txt')) if (c[id]) Object.assign(c[id], {wh: w, wp: place});
  const l = Object.fromEntries(lines('phrases.txt').map(([k, n, ...p]) => [k, [n, ...p.map(x => x === '-' ? 0 : x.includes('~') ? x.split('~') : x)]]));
  return {out: JSON.stringify({c, l}), unlinked};
}
if (process.argv[1] === new URL(import.meta.url).pathname) { const {out, unlinked} = make(); writeFileSync(new URL('travel.json', data), out); console.log(out.length, 'bytes'); if (process.argv[2]) console.log(unlinked.join('\n')) }
