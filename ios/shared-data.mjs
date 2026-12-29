// Makes the iPhone app's data from the Android app's, so lists and rules are kept in one place.
import {readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync} from 'node:fs';
const here = new URL('.', import.meta.url), web = new URL('../app/src/main/assets/', here), out = new URL('Generated/', here);
const read = f => readFileSync(new URL(f, web), 'utf8');
mkdirSync(out, {recursive: true});
for (const f of ['countries', 'cities', 'places', 'world', 'info', 'travel']) copyFileSync(new URL(`data/${f}.json`, web), new URL(`${f}.json`, out));

const big = new URL('globe/places.bin', web); if (existsSync(big)) copyFileSync(big, new URL('places-big.bin', out));
// Takes whole top-level statements out of app.js by name
const app = read('app.js');
const take = name => {
  const at = app.search(new RegExp(`^const ${name}\\b`, 'm')); if (at < 0) throw new Error(`${name} is not in app.js`);
  const end = app.slice(at).search(/[;}]\s*(\/\/.*)?\n(?=[a-zA-Z$/}\n])/); return app.slice(at, at + end + 1);
};
const names = ['CONTS', 'PARTS', 'AREAS', 'SOURCES', 'LISTS', 'SPECIAL', 'TWO', 'FOLLOW', 'KASHMIR', 'SAME', 'listOf', 'pick7', 'CATS', 'LIST', 'SETS', 'AT', 'ICON', 'KINDS', 'NAT', 'kindOf', 'GONE', 'WHY', 'ROMAN', 'SMALL', 'DISC', 'HARD', 'TIER', 'RANKS', 'KNOW', 'TRAVEL'];
const code = `${read('sights.js')}\n${read('stamps.js')}\nconst plain = s => s.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();\n${names.map(take).join('\n')}\nreturn {SIGHTS, LOOKS, INKS, WORDS, ICONS, ART, ${names.join(', ')}}`;
const v = new Function(code)();
const places = JSON.parse(read('data/places.json'));
// Bronze to astronaut, then home: rim, its outline, face, ink, number plate
const looks = new Function(`return ${read('medals.js').match(/const LOOKS = (\[[\s\S]*?\n?\]);\n/)[1]}`)();
const metals = [0, 1, 2, 3, 5, 4, 6, 8].map(i => ['rim', 'line', 'face', 'ink', 'plate'].map(k => looks[i][k]));
const only = (o, ...ks) => Object.fromEntries(ks.map(k => [k, o[k]]));
writeFileSync(new URL('rules.json', out), JSON.stringify({
  continents: v.CONTS, parts: v.PARTS, special: v.SPECIAL, twoContinents: v.TWO, follow: v.FOLLOW, kashmir: v.KASHMIR,
  areas: Object.entries(v.AREAS).map(([name, list]) => ({name, list})),
  renamed: v.SAME, gone: v.GONE, reasons: v.WHY, roman: v.ROMAN, small: v.SMALL, art: v.ART, hard: v.HARD, tiers: v.TIER, metals: metals.slice(0, 7), homeMetal: metals[7],
  know: v.KNOW.slice(0, 5).map(([visits, name]) => ({visits, name})),
  ranks: v.RANKS.map(([from, name, tier]) => ({from, name, tier})), where: Object.fromEntries(Object.entries(v.AT).map(([k, a]) => [k, a[1]])),
  sources: v.SOURCES, lists: v.LISTS, travelSources: v.TRAVEL,
  sets: v.SETS.map(s => ({...only(s, 'id', 'name', 'sub', 'src', 'steps'), hidden: !!s.hide, places: places.filter(s.has).map(p => p[0])})),
}));
writeFileSync(new URL('icons.json', out), JSON.stringify(Object.fromEntries(places.map(p => { const k = v.kindOf(p); return [p[0], [v.SIGHTS[p[0]] || v.ICON[k], v.NAT.includes(k) ? 1 : 0]] }))));
writeFileSync(new URL('stamps.json', out), JSON.stringify({looks: v.LOOKS, inks: v.INKS, words: v.WORDS, icons: v.ICONS}));
