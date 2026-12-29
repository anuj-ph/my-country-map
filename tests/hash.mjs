// Run after changing the website or the app's files: node tests/hash.mjs
// Puts a short code for each file's contents in its links, so browsers and saved copies never mix old and new files.
// Also makes the small globe for the home page, and the guide, privacy and licences pages.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pages, inApp } from './pages.mjs';

const ROOT = new URL('../', import.meta.url), APP = 'app/src/main/assets/';
const read = f => readFile(new URL(f, ROOT)), code = b => createHash('sha256').update(b).digest('hex').slice(0, 8);

// World shapes with fewer points, the sample stamps and the UNESCO dots
async function globe() {
  const [world, places, countries] = await Promise.all(['world', 'places', 'countries'].map(async f => JSON.parse(await read(`${APP}data/${f}.json`)))), home = String(await read('site/home.js'));
  const sample = home.match(/const SAMPLE = \[(.+?)\]/)[1].match(/[A-Z]{2}/g), { scale: [kx, ky], translate: [ox, oy] } = world.transform, UNIT = .06;
  const arcs = world.arcs.map(a => {
    let x = 0, y = 0; const p = a.map(d => [(x += d[0]) * kx + ox, (y += d[1]) * ky + oy]), keep = [p[0]];
    for (const q of p.slice(1, -1)) { const l = keep.at(-1); if (Math.hypot((q[0] - l[0]) * Math.cos(q[1] / 57.3), q[1] - l[1]) > .35) keep.push(q) }
    if (p.length > 1) keep.push(p.at(-1)); let u = 0, v = 0; return keep.map(q => { const [X, Y] = [Math.round((q[0] + 180) / UNIT), Math.round((q[1] + 90) / UNIT)], d = [X - u, Y - v]; [u, v] = [X, Y]; return d });
  });
  const all = JSON.parse(await read(`${APP}data/flags.json`)), flags = Object.fromEntries(home.match(/const TIERS = \[(.+)\];/)[1].match(/\['([A-Z]{2})'/g).map(t => t.slice(2, 4)).map(id => [id, all[id]]));
  const sites = places.filter(p => p[0][0] === 'u').map(p => [+p[3].toFixed(1), +p[4].toFixed(1), p[5]]);
  return JSON.stringify({ topo: { type: 'Topology', transform: { scale: [UNIT, UNIT], translate: [-180, -90] }, objects: world.objects, arcs }, stamps: sample.map(id => countries.find(c => c.id === id)), flags, sites });
}

// What each file should contain
export async function linked() {
  const out = { 'site/globe.json': await globe(), [APP + 'data/guide.json']: inApp(String(await read('guide/README.md')), String(await read('guide/TRIPS.md'))) }, sum = async f => out[f] ? code(out[f]) : code(await read(f));
  const relink = async (page, folder, files, up = '') => { let s = String(out[page] ?? await read(page)); for (const f of files) s = s.replace(new RegExp(`(["'])${(up + f).replace(/\./g, '\\.')}(\\?[0-9a-f]{8})?(["'])`, 'g'), `$1${up}${f}?${await sum(folder + f)}$3`); out[page] = s };
  const lib = ['lib/d3-array.min.js', 'lib/d3-geo.min.js', 'lib/topojson-client.min.js'], data = ['countries', 'world', 'cities', 'places', 'info', 'flags', 'flags-wide', 'travel', 'guide'].map(f => `data/${f}.json`);
  out[APP + 'web.js'] = String(await read(APP + 'web.js')).replace(/const CODES = \{.*?\}/s, `const CODES = {${(await Promise.all(data.map(async f => `'${f}': '${await sum(APP + f)}'`))).join(', ')}}`);
  await relink('site/home.js', '', ['site/globe.json']);
  const site = ['site/home.css', 'site/home.js', 'site/globe.json'], app = ['app.css', 'web.js', 'names.js', 'stamps.js', 'medals.js', 'travel.js', 'sights.js', 'film.js', 'atlas.js', 'snaps.js', 'trips.js', 'app.js', 'old.js', ...lib, ...data];
  await relink('index.html', '', [...site, APP + 'stamps.js', APP + 'medals.js', ...lib.map(f => APP + f)]);
  Object.assign(out, pages({ guide: String(await read('guide/README.md')), trips: String(await read('guide/TRIPS.md')), privacy: String(await read('PRIVACY.md')), licences: String(await read(APP + 'LICENSES.txt')) }));
  for (const f of ['guide/index.html', 'privacy/index.html', 'licences/index.html', 'docs/index.html']) await relink(f, '', ['site/home.css'], '../');
  await relink('guide/trips/index.html', '', ['site/home.css'], '../../');
  await relink('404.html', '', ['site/home.css'], '/');
  await relink(APP + 'index.html', APP, app);
  await relink('sw.js', '', site); await relink('sw.js', APP, app);
  const files = [...out['sw.js'].matchAll(/'([\w./-]+\.(?:json|js|css|html|woff2|txt|webp|png|svg))(?:\?[0-9a-f]{8})?'/g)].map(m => m[1]);
  const all = []; for (const f of files) all.push(await sum(/^(site|map)\//.test(f) ? f : APP + f)); all.push(await sum('index.html'));
  out['sw.js'] = out['sw.js'].replace(/'country-map-[0-9a-f]+'/, `'country-map-${code(all.join())}'`);
  return out;
}
if (process.argv[1] === new URL(import.meta.url).pathname) for (const [f, s] of Object.entries(await linked())) { const at = new URL(f, ROOT); await mkdir(new URL('.', at), { recursive: true }); await writeFile(at, s) }
