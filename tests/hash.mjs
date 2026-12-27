// Run after changing the website or the app's files: node tests/hash.mjs
// Puts a short code for each file's contents in its links, so browsers and saved copies never mix old and new files.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const ROOT = new URL('../', import.meta.url), APP = 'app/src/main/assets/';
const read = f => readFile(new URL(f, ROOT)), code = b => createHash('sha256').update(b).digest('hex').slice(0, 8);

// What each file should contain
export async function linked() {
  const out = {}, sum = async f => out[f] ? code(out[f]) : code(await read(f));
  const relink = async (page, folder, files) => { let s = String(out[page] ?? await read(page)); for (const f of files) s = s.replace(new RegExp(`(["'])${f.replace(/\./g, '\\.')}(\\?[0-9a-f]{8})?(["'])`, 'g'), `$1${f}?${await sum(folder + f)}$3`); out[page] = s };
  const site = ['site/home.css', 'site/home.js'], app = ['app.css', 'web.js', 'names.js', 'stamps.js', 'sights.js', 'app.js', 'old.js'];
  await relink('index.html', '', [...site, APP + 'stamps.js']);
  await relink(APP + 'index.html', APP, app);
  await relink('sw.js', '', site); await relink('sw.js', APP, app);
  const files = [...out['sw.js'].matchAll(/'([\w./-]+\.(?:json|js|css|html|woff2|txt|webp))(?:\?[0-9a-f]{8})?'/g)].map(m => m[1]);
  const all = []; for (const f of files) all.push(await sum(f.startsWith('site/') ? f : APP + f)); all.push(await sum('index.html'));
  out['sw.js'] = out['sw.js'].replace(/'country-map-[0-9a-f]+'/, `'country-map-${code(all.join())}'`);
  return out;
}
if (process.argv[1] === new URL(import.meta.url).pathname) for (const [f, s] of Object.entries(await linked())) await writeFile(new URL(f, ROOT), s);
