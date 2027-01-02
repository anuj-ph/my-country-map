{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const FLAG = {XEN: ['gbeng'], XSC: ['gbsct'], XWA: ['gbwls'], XNI: 'GB'};
const flag = id => Array.isArray(FLAG[id]) ? '\u{1F3F4}' + String.fromCodePoint(...[...FLAG[id][0]].map(c => 0xE0000 + c.charCodeAt(0)), 0xE007F)
  : id[0] === 'X' && id !== 'XK' && !FLAG[id] ? '\u{1F3F3}\uFE0F' : letters2(FLAG[id] || id);
const letters2 = id => String.fromCodePoint(...[...id].map(c => 127397 + c.charCodeAt(0)));
const CONTS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania', 'Antarctica'];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// How the window is shared. open: two equal halves, for an unfolded phone or a nearly square tablet, meeting where the phone folds.
// tall: an upright tablet. table: half folded, standing on a table, with the picture above the fold and the rest below it
const wideQ = matchMedia('(min-width:860px), (min-width:560px) and (max-height:520px)');
const lay = {name: '', w: 0, h: 0, fold: null, on: []}, wide = {get matches() { return wideQ.matches || lay.name === 'open' || lay.name === 'table' }};
function layout() {
  const W = innerWidth, H = innerHeight, typing = document.activeElement?.matches('input:not([type=range],[type=checkbox]),textarea');
  if (typing && W === lay.w && H < lay.h) return; // only the keyboard came up
  lay.w = W; lay.h = H;
  const f = lay.fold, up = f && f.h > f.w, side = up && f.x >= 300 && W - f.x - f.w >= 300, r = W / H;
  const name = f?.half && !up && f.y >= 200 && H - f.y - f.h >= 200 ? 'table' : H > 520 && W < 1100 && (side || W >= 660 && r >= .7 && r <= 1.3) ? 'open' : H > 520 && W >= 560 && W < 860 ? 'tall' : '';
  const d = document.documentElement, set = (k, v) => d.style.setProperty(k, v + 'px'); d.classList.remove('open', 'tall', 'table'); if (name) d.classList.add(name);
  const x = side ? f.x : W / 2, gap = side ? f.w : 0; set('--fx', x); set('--fr', W - x - gap); set('--fy', name === 'table' ? f.y : 0); set('--fb', name === 'table' ? H - f.y - f.h : H);
  lay.name = name; lay.at = [x, gap, f?.y].join(); const is = wide.matches + lay.name + lay.at; if (lay.is !== is) { lay.is = is; lay.on.forEach(go => go()) }
}
window.onFold = (x, y, w, h, half) => { lay.fold = w || h ? {x, y, w, h, half} : null; lay.w = 0; layout() };
addEventListener('resize', layout); new ResizeObserver(() => requestAnimationFrame(layout)).observe(document.documentElement); // a phone being folded can tell its new size a moment after the event
 wideQ.addEventListener('change', layout); layout();

// Older web viewers lack this
CanvasRenderingContext2D.prototype.roundRect ??= function (x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath() };

// Far quicker than comparing names one by one
const inOrder = new Intl.Collator('en').compare;

// State
// places: {IN: {s: 'been'|'want', y: [years], n: note}}
let log = {}; // places you went: {u1: {y: [years], c: 'EC'}}
let trips = []; // [{id, name, from, to, y: year, stops: [{n: name, at: [longitude, latitude], c: country, id: city or place, by: how you got there, pics: [photo ids]}]}]
const NONE = () => ({seen: [], wish: [], log: {}});
let ticks = []; // dishes, animals and sights ticked off: ['IN.masaladosa']
let old = NONE(); // marks on places no longer listed, kept but not shown
let C = [], byId = Object.create(null), places = {}, towns = [], seen = [], wish = [], goal = {n: 50, y: new Date().getFullYear() + 4, c: 'un'};
let T = [], cityBy = Object.create(null); // cities: [id, name, country, longitude, latitude], largest first
let cityMax = 60, ready = false, sel = null, view = 'home', tab = 'countries', big = false, filt = 'all', kind = 'c', cityIn = '';
let X = [], spotBy = Object.create(null); // places: [id, name, [countries], longitude, latitude, C|N|M UNESCO, W wonder, P polar line, fame, criteria i to x as 1 to 0, year listed, A architecture or H ancient world]
let mode = 'flat';
function pref(key, value) {
  try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value) }
  catch { return null } // storage can be blocked
  if (ready && key in PREFS) save(); // backups carry settings
}
mode = pref('mode') || mode;

const st = id => rec(id)?.s || '';
// A UK visit still counts as one country until its nations are picked
const ukOnly = () => opts.uk === 4 && places.GB?.s === 'been' && !PARTS.some(id => places[id]?.s === 'been');
const beenIn = cs => { const b = cs.filter(c => st(c.id) === 'been'); return ukOnly() && !b.includes(byId.GB) ? [...b, byId.GB] : b };
// Counting UN countries, a territory with no status of its own takes its country's colour on the map
const OWNER = {'GL': 'DK', 'FO': 'DK', 'AX': 'FI', 'SJ': 'NO', 'BV': 'NO', 'PR': 'US', 'GU': 'US', 'VI': 'US', 'AS': 'US', 'MP': 'US', 'UM': 'US', 'GF': 'FR', 'GP': 'FR', 'MQ': 'FR', 'RE': 'FR', 'YT': 'FR', 'PM': 'FR', 'BL': 'FR', 'MF': 'FR', 'WF': 'FR', 'PF': 'FR', 'NC': 'FR', 'TF': 'FR', 'AW': 'NL', 'CW': 'NL', 'SX': 'NL', 'BQ': 'NL', 'NF': 'AU', 'CX': 'AU', 'CC': 'AU', 'HM': 'AU', 'CK': 'NZ', 'NU': 'NZ', 'TK': 'NZ', 'HK': 'CN', 'MO': 'CN', 'GI': 'GB', 'IM': 'GB', 'JE': 'GB', 'GG': 'GB', 'BM': 'GB', 'KY': 'GB', 'VG': 'GB', 'TC': 'GB', 'AI': 'GB', 'MS': 'GB', 'FK': 'GB', 'SH': 'GB', 'PN': 'GB', 'IO': 'GB', 'GS': 'GB'};
const shown = id => ukOnly() && PARTS.includes(id) ? 'been' : st(id) || (OWNER[id] && goal.c !== 'all' ? st(OWNER[id]) : '');
const percent = (n, of) => n < of ? Math.min(99, Math.round(n / of * 100)) : of ? 100 : 0;
// The UN count always has one UK
const isUN = c => c.un || c.id === 'VA' || c.id === 'PS';
// Some people would rather not count countries. Then no total, goal or share of the world is shown
const totals = () => opts.nums !== 0;
const countSet = (by = goal.c) => by === 'all' ? C : ALL.filter(c => isUN(c) && (c.id === 'GB' || !owner(c.id)));
// A to Z also has the four UK nations when they are shown apart
const azSet = () => { const s = countSet(); return opts.uk === 4 ? C.filter(c => PARTS.includes(c.id) || s.includes(c)) : s };
const counts = c => PARTS.includes(c.id) || countSet().includes(c);

// Borders
// ALL: every entry. C: those shown. _ids: areas without their own entry
let ALL = [], topo = null, opts = {uk: 1, d: {}, cont: {}, home: ''}, built = '', kidsOf = {};
const PARTS = ['XEN', 'XSC', 'XWA', 'XNI'];
// id, title, choices. The first choice is the starting one; '' leaves the area as it is held today.
const AREAS = {
  'South Asia': [['_KM', 'Kashmir', ['', 'IN', 'PK']], ['_KA', 'Aksai Chin', ['CN', 'IN']], ['_AP', 'Arunachal Pradesh', ['IN', 'CN']], ['_HV', 'Himalayan valleys', ['IN', 'CN']], ['_KL', 'Kalapani', ['IN', 'NP']], ['_BH', 'Western and northern Bhutan', ['BT', 'CN']]],
  'East and Southeast Asia': [['TW', 'Taiwan', ['TW', 'CN']], ['_SE', 'Senkaku Islands', ['JP', 'CN', 'TW']], ['_DK', 'Dokdo / Takeshima', ['KR', 'JP']], ['_KU', 'Southern Kuril Islands', ['RU', 'JP']], ['_PA', 'Paracel Islands', ['CN', 'VN', 'TW']], ['_SP', 'Spratly Islands', ['', 'CN', 'VN', 'PH', 'MY', 'TW', 'BN']], ['_SC', 'Scarborough Shoal', ['', 'PH', 'CN', 'TW']], ['_NB', 'Eastern Sabah', ['MY', 'PH']]],
  'Middle East': [['PS', 'Palestine', ['PS', 'IL']], ['_GO', 'Golan Heights', ['SY', 'IL']], ['_SF', 'Shebaa Farms', ['SY', 'LB', 'IL']], ['_TS', 'Tiran and Sanafir', ['SA', 'EG']], ['_AM', 'Abu Musa', ['IR', 'AE']]],
  Europe: [['_CR', 'Crimea', ['UA', 'RU']], ['_DO', 'Donetsk, Luhansk, Zaporizhzhia, Kherson', ['UA', 'RU']], ['XK', 'Kosovo', ['XK', 'RS']], ['XTR', 'Transnistria', ['MD', 'XTR']], ['XAB', 'Abkhazia', ['GE', 'XAB']], ['XSO', 'South Ossetia', ['GE', 'XSO']], ['XNC', 'Northern Cyprus', ['CY', 'XNC']], ['GI', 'Gibraltar', ['GI', 'ES']], ['_OL', 'Olivenza', ['ES', 'PT']], ['_DA', 'Danube islands', ['RS', 'HR']], ['_RO', 'Rockall', ['GB', 'DK', 'IS']]],
  Africa: [['EH', 'Western Sahara', ['EH', 'MA']], ['XSL', 'Somaliland', ['SO', 'XSL']], ['_HA', 'Halayib Triangle', ['EG', 'SD']], ['_AB', 'Abyei', ['SD', 'SS']], ['_IT', 'Ilemi Triangle', ['KE', 'SS']], ['_CE', 'Ceuta, Melilla and nearby islets', ['ES', 'MA']], ['YT', 'Mayotte', ['YT', 'KM']], ['IO', 'Chagos Islands', ['IO', 'MU']], ['_TR', 'Tromelin Island', ['TF', 'MU']], ['_SI', 'Scattered Islands', ['TF', 'MG']], ['_DM', 'Doumeira Island', ['ER', 'DJ']]],
  Americas: [['_ES', 'Essequibo', ['GY', 'VE']], ['_CO', 'Tigri Area', ['GY', 'SR']], ['_LA', 'Lawa headwaters', ['GF', 'SR']], ['_BZ', 'Southern Belize', ['BZ', 'GT']], ['_PI', 'Southern Patagonian Ice Field', ['', 'AR', 'CL']], ['_AR', 'Rincón de Artigas', ['BR', 'UY']], ['FK', 'Falkland Islands', ['FK', 'AR']], ['GS', 'South Georgia', ['GS', 'AR']], ['_NA', 'Navassa Island', ['UM', 'HT']], ['_BN', 'Bajo Nuevo and Serranilla Banks', ['CO', 'US', 'HN']]],
  Oceania: [['_MH', 'Matthew and Hunter Islands', ['NC', 'VU']], ['_SW', 'Swains Island', ['AS', 'TK']], ['_WK', 'Wake Island', ['UM', 'MH']]],
};
const DISPUTES = Object.values(AREAS).flat();
const SOURCES = [['Natural Earth, disputed areas', 'Shapes for each disputed area, version 5.1. Public domain.', 'naturalearthdata.com'], ['Natural Earth, states and provinces', 'Donetsk, Luhansk, Zaporizhzhia and Kherson boundaries. Public domain.', 'naturalearthdata.com'],
  ['Natural Earth, countries', 'All other borders. Public domain.', 'naturalearthdata.com'], ['Wikipedia, List of territorial disputes', 'Which countries claim each area and who holds it today.', 'en.wikipedia.org/wiki/List_of_territorial_disputes'], ['Wikipedia, Aksai Chin and Kashmir', 'Claims and control in Kashmir and Aksai Chin.', 'en.wikipedia.org/wiki/Kashmir_conflict']];
const TRAVEL = [
  ['The World Factbook', 'Travel pages: capitals, currencies and official languages. Public domain.', 'cia.gov/the-world-factbook'],
  ['UK foreign travel advice', 'Travel pages: emergency numbers and tap water for many countries. Open Government Licence v3.0.', 'gov.uk/foreign-travel-advice'],
  ['Wikipedia', 'Travel pages: plugs, more emergency numbers, sights, animals and food. CC BY-SA 4.0.', 'en.wikipedia.org'],
  ['Wiktionary and Wikivoyage', 'Say it: used to check phrases. Phrases for widely spoken languages without an entry there come from our own knowledge. CC BY-SA 4.0.', 'en.wiktionary.org']];
const LISTS = [['UNESCO World Heritage List', 'All 1,273 sites as of July 2026, with the criteria and year for each. Wildlife holds the sites UNESCO chose for rare species, Nature those for beauty or Earth’s history. We sorted Architecture and Ancient world ourselves.', 'whc.unesco.org/en/list'],
  ['New7Wonders', 'Modern wonders are the New7Wonders of the World, 2007. Natural wonders are the New7Wonders of Nature, 2011.', 'new7wonders.com'], ['Antarctic Treaty Secretariat', 'The treaty covers everything south of 60° south, one of the Antarctica steps.', 'ats.aq'],
  ['GeoNames', 'Some cities, and corrections to others. CC BY 4.0.', 'geonames.org'], ['Wikidata', 'Positions and details of places. Public domain.', 'wikidata.org'], ['Wikipedia', 'Summaries of places, shortened. CC BY-SA 4.0.', 'en.wikipedia.org'], ['Wikimedia Commons', 'Photos of places. Each one names its photographer and licence.', 'commons.wikimedia.org']];
const CITY = [['CRU TS 4.09', 'City pages: day and night temperatures and rain for each month, averaged over 1991 to 2020 on a half-degree grid, and corrected for the city’s height. University of East Anglia Climatic Research Unit and the Met Office. Open Government Licence v3.0.', 'crudata.uea.ac.uk/cru/data/hrg'],
  ['pvlib altitude data', 'City pages: land heights, used to correct temperatures for hills and mountains. BSD 3-Clause.', 'github.com/pvlib/pvlib-python'],
  ['OurAirports', 'City pages: the nearest large airports. Public domain.', 'ourairports.com/data'],
  ['Eurostat tourism statistics', 'City pages: crowds by month in Europe, from nights spent in hotels and other places to stay.', 'ec.europa.eu/eurostat'],
  ['Inside Airbnb', 'City pages: crowds by month in other cities, from reviews left each month. CC BY 4.0.', 'insideairbnb.com'],
  ['National tourism offices', 'City pages: visitor numbers by month where a country publishes them, used for crowds.', '-'],
  ['Known for and Getting there', 'City pages: written for this app with the help of AI tools, then checked. Tell us if something is wrong.', 'mycountrymap@gmail.com'],
  ['Daylight', 'City pages: worked out from each city’s latitude.', '-']];
const FILMS = [['NASA Blue Marble and GIBS', 'The satellite map for pins and trip videos. A small copy comes with the app, and sharper pictures load from NASA’s Global Imagery Browse Services. NASA does not endorse this app. Public domain.', 'earthdata.nasa.gov/gibs'],
  ['Sentinel-2 cloudless', 'The close-up map for pins and trip videos. Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 and 2017). CC BY 4.0.', 's2maps.eu'],
  ['OpenStreetMap', 'Towns, islands, lakes and peaks you can add to a trip, from the OSMNames file. © OpenStreetMap contributors, ODbL.', 'openstreetmap.org/copyright'],
  ['GeoNames, for trips', 'Towns, beaches, waterfalls, castles and more that you can add to a trip. CC BY 4.0.', 'geonames.org'],
  ['SCAR Composite Gazetteer of Antarctica', 'Place names in Antarctica, from the copy published by Tristan Hotham. CC BY 4.0.', 'data.aad.gov.au/aadc/gaz/scar'],
  ['Natural Earth, relief, roads and railways', 'Mountains on the packed map, and the routes that cars, buses, bikes and trains follow. Public domain.', 'naturalearthdata.com']];
// Same words as PRIVACY.md
const PRIVACY = [
  'My Country Map has no accounts, ads or analytics, and we never receive your travels.',
  'What you enter, such as countries, cities, places, years, notes and plans, stays on your device until you delete it. If Android backup is on, your Google account backup may include it, under Google’s privacy policy.',
  'Photos of places are off until you turn them on. When they are on, opening a place loads its photo from Wikimedia over the internet. Wikimedia then sees your IP address and which photo was opened, under its own privacy policy. The Android app also sends its name and version. Your travels are not part of it.',
  'Photos you have opened stay on your device, up to 100 MB, until you clear them in Settings. Map pictures for trips are kept too, up to 160 MB, and Android may clear them.',
  'The map for pins and trip videos can use a sharper satellite map from NASA and, close up, from EOX IT Services in Austria. It is on until you turn it off. While it is on, placing a pin, playing a trip or making its video loads map pictures of those areas from them over the internet. They then see your IP address and which map pictures were asked for, under their own privacy policies. The Android app also sends its name and version. Your stops, names and photos are not sent. Turn it off under the pin map or the video to use only the map that comes with the app.',
  'The place search in Trips works on your device. What you type is not sent anywhere.',
  'Trip videos are made on your device, and only if you turn them on. Photos you add to one are copied into the app, made smaller and without their location. They stay on your device until you remove them, and the videos you make stay until you delete them. In the Android app, making a video shows a notification with its progress, and one when it is ready, if you allow notifications. Neither photos nor videos are uploaded. Neither is part of a backup, but trips you export have their photos with them.',
  'Backups, exported trips, text files, pictures and videos leave the app only when you save or share them.',
  'To delete your data, clear the app’s storage or uninstall it. Manage any Android backup in your Google account.',
  'In a browser, your travels stay in that browser on that device. To delete them, along with any photos and videos it kept, clear the browser’s data for this site. The website runs on GitHub Pages, so GitHub sees your IP address when you open it, under its own privacy policy.',
  'Questions: write to mycountrymap@gmail.com.',
];
const SPECIAL = [['HK', 'Hong Kong', ['HK', 'CN']], ['MO', 'Macau', ['MO', 'CN']]];
const TWO = {RU: ['Europe', 'Asia'], TR: ['Asia', 'Europe'], EG: ['Africa', 'Asia'], KZ: ['Asia', 'Europe'], AZ: ['Asia', 'Europe'], GE: ['Asia', 'Europe'], AM: ['Asia', 'Europe'], CY: ['Europe', 'Asia'], ID: ['Asia', 'Oceania']};
const FOLLOW = {XNC: 'CY', XAB: 'GE', XSO: 'GE'};
const chosen = id => { const d = [...DISPUTES, ...SPECIAL].find(d => d[0] === id); return d[2].includes(opts.d[id]) ? opts.d[id] : d[2][0] };
const KASHMIR = {'': {_KI: 'IN', _KP: 'PK', _KS: 'IN'}, IN: {_KI: 'IN', _KP: 'IN', _KS: 'IN'}, PK: {_KI: 'PK', _KP: 'PK', _KS: 'PK'}};
function owner(id) {
  if (id === '_WS') return chosen('EH');
  if (KASHMIR[''][id]) return KASHMIR[chosen('_KM')][id];
  if (id[0] === '_') { const o = chosen(id); return o === 'GB' && opts.uk === 4 ? 'XSC' : o || null }
  if (PARTS.includes(id)) return opts.uk === 4 ? null : 'GB';
  if (![...DISPUTES, ...SPECIAL].some(d => d[0] === id)) return null;
  const o = chosen(id); return o === id ? null : o;
}
const vis = id => { let o; while ((o = owner(id))) id = o; return id };
// Includes areas now shown as part of this entry
function rec(id) {
  const p = places[id], ks = kidsOf[id]; if (p?.s === 'been' || !ks) return p;
  const k = ks.map(x => places[x]).filter(Boolean), b = k.filter(x => x.s === 'been');
  const y = [...new Set(b.flatMap(x => x.y || []))].sort(), t = Math.max(0, ...b.map(x => x.t || 0)); return b.length ? {...p, s: 'been', y, ...(t > Math.max(1, y.length) ? {t} : {})} : p || k[0];
}
function readOpts(o) {
  const d = {}, cont = {};
  for (const [id, , c] of [...DISPUTES, ...SPECIAL]) if (c.includes(o?.d?.[id])) d[id] = o.d[id];
  if (d._KM === 'IN' && !o?.d?._KA) d._KA = 'IN'; // Aksai Chin used to follow Kashmir
  for (const id in TWO) if (TWO[id].includes(o?.cont?.[id])) cont[id] = o.cont[id];
  return {uk: o?.uk === 4 ? 4 : 1, d, cont, home: byId[o?.home] ? o.home : '', ...(o?.nums === 0 ? {nums: 0} : {})};
}
function rebuild() {
  built = JSON.stringify(opts); kidsOf = {};
  ALL.forEach(c => { const o = PARTS.includes(c.id) ? 'GB' : owner(c.id); if (o) (kidsOf[o] ??= []).push(c.id); const t = FOLLOW[c.id] || c.id; if (TWO[t]) c.cont = opts.cont[t] || TWO[t][0] });
  C = ALL.filter(c => !owner(c.id) && !(c.id === 'GB' && opts.uk === 4));
  const groups = {}; topo.objects.g.geometries.forEach(g => (groups[vis(g.id)] ??= []).push(g));
  feats = Object.entries(groups).map(([id, gs]) => ({type: 'Feature', id, properties: {}, geometry: gs.length > 1 ? topojson.merge(topo, gs) : topojson.feature(topo, gs[0]).geometry}));
  const ar = {}; feats.forEach(f => ar[f.id] = d3.geoArea(f)); ALL.forEach(c => c.area = ar[c.id] || 0);
  T.forEach(t => t.c = vis(t[2]));
  X.forEach(p => { p.c = [...new Set(p[2].map(vis))]; p.p = plain(p[1] + ' ' + (p[10] || '') + ' ' + (p.as || '') + ' ' + p.c.map(c => byId[c].name).join(' ')) });
  SETS.forEach(v => inSet[v.id] = X.filter(v.has).sort((a, b) => a.c[0] === b.c[0] ? inOrder(a[1], b[1]) : inOrder(byId[a.c[0]].name, byId[b.c[0]].name)));
  if (sel && !C.some(c => c.id === sel)) { sel = null; $('sheet').hidden = true }
  if (W) { setupFlat(); clampFlat() }
}
const press = (box, key, val) => $(box).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset[key] === val));

// Saving
const LS = 'country-map', native = window.Android;
if (native?.room) native.room().split(' ').forEach((v, i) => document.documentElement.style.setProperty(['--t', '--b'][i], v + 'px'));
// Display settings kept in backups
const PREFS = {mode: ['flat', 'globe'], map: ['ee', 'merc'], sort: ['cont', 'az'], look: ['dark', 'light', 'coral', 'sand'], proj: ['ee', 'merc'], below: ['flags', 'all', 'stamps', 'az', 'none'], speed: ['0.5', '1', '2', '4', '8'], line: ['#ff5436', '#ffc93c', '#5fe0c8', '#ffffff']};
const prefs = () => Object.fromEntries(Object.keys(PREFS).map(k => [k, pref(k)]).filter(([k, v]) => PREFS[k].includes(v)));
// Older versions would drop trips, so a file with trips asks for version 6
const pack = () => JSON.stringify({app: 'country-map', v: trips.length ? 6 : 5, places, towns, seen, wish, log, goal, opts, ...(trips.length ? {trips} : {}), prefs: prefs(), ...(ticks.length ? {tick: ticks} : {}), ...(old.seen.length || old.wish.length ? {old} : {})});
// locked: saved file unreadable, so never write. unsaved: last write failed
// stale: another tab has saved since, so this one must not
let locked = null, unsaved = false, stale = false, shut = false, asked = false; // shut: the browser blocks saving
if (!native) addEventListener('storage', e => {
  if (e.key !== LS) return; stale = true;
  // A note or a trip's name still being typed goes into what the other tab saved
  try { const d = JSON.parse(e.newValue), k = noteTimer && noteOn(sel), typed = TR.typing(d.trips); if (k && d.places[k]) d.places[k].n = $('nI').value; if (k && d.places[k] || typed) localStorage.setItem(LS, JSON.stringify(d)) } catch {}
  location.reload();
});
if (!native) addEventListener('pageshow', e => e.persisted && location.reload());
function save() {
  if (locked || stale) return false;
  try { native ? native.store(pack()) : localStorage.setItem(LS, pack()); unsaved = false } catch { unsaved = true }
  if (!native && !unsaved && !asked) { asked = true; navigator.storage?.persist?.().catch(() => {}) } // asks the browser to keep them
  warn(); return !unsaved;
}
const thing = native ? 'phone' : 'device';
const blocked = () => { if (!ready) return true; if (locked) toast('Editing is paused until your saved travels open.'); return !!locked };
function warn() {
  $('warn').hidden = !locked && !unsaved;
  $('wT').textContent = locked ? 'Your saved travels could not be opened. Editing is paused so nothing is overwritten.' : shut ? 'This browser is blocking saved data, so your travels go when you close this page. Allow site data for mycountrymap.com, then open it again.' : `Your latest changes are not saved yet. Free up some space on your ${thing}, then try again.`;
  $('wD').hidden = !locked?.text; $('wR').hidden = $('wN').hidden = !locked;
  warnRoom();
}
const warnRoom = () => document.documentElement.style.setProperty('--w', $('warn').hidden ? '0px' : $('warn').offsetHeight + 10 + 'px');
new ResizeObserver(warnRoom).observe($('warn'));
// Old ids: the site that covers the place now, and the name people search for
const SAME = {gokavangodelta: ['u1432', 'Okavango Delta'], glakebaikal: ['u754', 'Lake Baikal'], gmountkilimanjaro: ['u403', 'Mount Kilimanjaro'], gngorongorocrater: ['u39', 'Ngorongoro Crater'], wcanyon: ['u75', 'Grand Canyon'], gmountfuji: ['u1418', 'Mount Fuji'],
  weverest: ['u120', 'Mount Everest'], wrio: ['u1100', 'Harbour of Rio de Janeiro'], beiffeltower: ['u600', 'Eiffel Tower'], blouvre: ['u600', 'Louvre'], bnotredamedeparis: ['u600', 'Notre-Dame de Paris'], bbigben: ['u426', 'Big Ben'], bsagradafamlia: ['u320', 'Sagrada Família'], bleaningtowerofpisa: ['u395', 'Leaning Tower of Pisa'],
  bhagiasophia: ['u356', 'Hagia Sophia'], bneuschwansteincastle: ['u1726', 'Neuschwanstein Castle'], bstpetersbasilica: ['u286', 'St. Peter’s Basilica'], bparthenon: ['u404', 'Parthenon'], bsaintbasilscathedral: ['u545', 'Saint Basil’s Cathedral'], bforbiddencity: ['u439', 'Forbidden City'], bhawamahal: ['u1605', 'Hawa Mahal'],
  bedinburghcastle: ['u728', 'Edinburgh Castle'], bflorencecathedral: ['u174', 'Florence Cathedral'], btrevifountain: ['u91', 'Trevi Fountain'], bhungarianparliamentbuilding: ['u400', 'Hungarian Parliament'], gangelfalls: ['u701', 'Angel Falls'], gperitomorenoglacier: ['u145', 'Perito Moreno Glacier'], gmilfordsound: ['u551', 'Milford Sound'],
  ggeirangerfjord: ['u1195', 'Geirangerfjord'], gmorainelake: ['u304', 'Moraine Lake'], glakelouisealberta: ['u304', 'Lake Louise'], goldfaithful: ['u28', 'Old Faithful'], gzhangjiajienationalforestpark: ['u640', 'Zhangjiajie'], gwhitehavenbeach: ['u154', 'Whitehaven Beach'], gjkulsrln: ['u1604', 'Jökulsárlón'], ggreatbluehole: ['u764', 'Great Blue Hole'], gpamukkale: ['u485', 'Pamukkale']};
const MOST = 999, NOTE = 20000, yearsOf = a => [...new Set(a.map(Number).filter(y => Number.isInteger(y) && y >= 1900 && y <= 2100))].sort();
const nowId = id => SAME[id]?.[0] || id;
const bygone = k => typeof k === 'string' && /^[abgrw][a-z]{2,40}$/.test(k) && !spotBy[nowId(k)];
function unpack(text) {
  const d = JSON.parse(text); if (d?.app !== 'country-map' || typeof d.places !== 'object' || !d.places || Array.isArray(d.places)) throw new Error('not a backup');
  if (d.v > 6) throw new Error('newer');
  const p = {};
  for (const [id, v] of Object.entries(d.places)) if (byId[id] && ['been', 'want'].includes(v?.s)) {
    p[id] = {s: v.s};
    if (Array.isArray(v.y)) p[id].y = yearsOf(v.y);
    if (v.s === 'been' && Number.isInteger(v.t) && v.t > Math.max(1, p[id].y?.length || 0)) p[id].t = Math.min(v.t, MOST);
    if (typeof v.n === 'string') p[id].n = v.n.slice(0, NOTE);
  }
  const arr = a => Array.isArray(a) ? a : [], was = k => arr(d.old?.[k]), past = k => [...new Set([...arr(d[k]), ...was(k)].filter(bygone))].slice(0, 300);
  const lg = {}, gone = {seen: past('seen'), wish: past('wish'), log: {}}, logs = {...(typeof d.old?.log === 'object' ? d.old.log : {}), ...(typeof d.log === 'object' ? d.log : {})};
  for (const k of [...gone.seen, ...gone.wish]) { const y = yearsOf(arr(logs[k]?.y)), c = byId[logs[k]?.c] && logs[k].c; if (y.length || c) gone.log[k] = {...(y.length ? {y} : {}), ...(c ? {c} : {})} }
  for (const [id, v] of Object.entries(logs).map(([k, v]) => [nowId(k), v])) if (spotBy[id]) {
    const e = {}; if (Array.isArray(v?.y)) e.y = yearsOf([...(lg[id]?.y || []), ...v.y]); if (byId[v?.c]) e.c = v.c;
    if (e.y?.length || e.c) lg[id] = e;
  }
  const pr = {}; for (const k in PREFS) if (PREFS[k].includes(d.prefs?.[k])) pr[k] = d.prefs[k];
  const g = d.goal || {}, n = Math.round(+g.n), y = Math.round(+g.y);
  const own = a => arr(a).filter(v => ['string', 'number'].includes(typeof v)), ids = (a, fix, known) => [...new Set(own(a).map(fix))].filter(k => known[k]), left = a => [...new Set(own(a).map(nowId))].filter(k => !spotBy[k] && !bygone(k)).length;
  const tw = ids(d.towns, t => CITY_NOW[t] || Number(t), cityBy), sn = ids([...arr(d.seen), ...was('seen')], nowId, spotBy), ws = ids([...arr(d.wish), ...was('wish')], nowId, spotBy);
  const tick = [...new Set(arr(d.tick).filter(k => typeof k === 'string' && /^[A-Z]{2,3}\.[a-z0-9]{1,60}$/.test(k)))].slice(0, 5000);
  return {trips: TR.read(d.trips, knownLand), tick, old: gone, log: lg, prefs: pr, places: p, towns: tw, seen: sn, wish: ws.filter(k => !sn.includes(k)),
    skipped: Object.keys(d.places).length - Object.keys(p).length + new Set((Array.isArray(d.towns) ? d.towns : []).map(Number)).size - tw.length + left(d.seen) + left(d.wish),
    goal: {n: n >= 1 && n <= 260 ? n : goal.n, y: y >= 2000 && y <= 2100 ? y : goal.y, c: g.c === 'all' ? 'all' : 'un'}, opts: readOpts(d.opts)};
}
function fitGoal() { if (JSON.stringify(opts) !== built) rebuild(); const m = countSet().length; if (goal.n > m) { goal = {...goal, n: m}; return true } }
function load() {
  let text = null; locked = tiers = null; fresh = [];
  if (!native) try { localStorage.getItem(LS) } catch { shut = unsaved = true; fitGoal(); document.body.classList.add('ready'); ready = true; warn(); return render() }
  try { text = native ? native.load() : localStorage.getItem(LS); if (text) { const d = unpack(text); ({places, towns, seen, wish, goal, opts, log, old, trips, tick: ticks = []} = d); prune(); setPrefs(Object.fromEntries(Object.entries(d.prefs).filter(([k]) => pref(k) === null))) } } catch { locked = {text} }
  fitGoal(); document.body.classList.add('ready'); ready = true; warn(); render();
}
// Years belong to a marked place
const prune = () => { for (const id in log) if (!seen.includes(id) && !wish.includes(id)) delete log[id] };
const snap = () => JSON.stringify({places, towns, seen, wish, log, goal, opts, ticks});
// Reverts one change, keeps later edits
function undoOf(before) {
  const a = JSON.parse(before), b = JSON.parse(snap()), J = JSON.stringify;
  const list = (cur, k, stay) => { const added = b[k].filter(v => !a[k].includes(v) && !stay?.includes(v)), gone = a[k].filter(v => !b[k].includes(v) && !cur.includes(v)); return [...cur.filter(v => !added.includes(v)), ...gone] };
  return () => {
    let newer = false;
    // A place given a year since then stays, with its country
    const stay = ['seen', 'wish'].flatMap(k => b[k].filter(v => !a[k].includes(v) && J(log[v]) !== J(b.log[v]))), home = stay.flatMap(v => spotBy[v].c); if (stay.length) newer = true;
    for (const id of new Set([...Object.keys(a.places), ...Object.keys(b.places)])) {
      if (J(a.places[id]) === J(b.places[id])) continue;
      if (home.includes(id) || J(places[id]) !== J(b.places[id])) { newer = true; continue }
      if (a.places[id]) places[id] = a.places[id]; else delete places[id];
    }
    towns = list(towns, 'towns'); ticks = list(ticks, 'ticks'); seen = list(seen, 'seen', stay); wish = list(wish, 'wish', stay).filter(v => !seen.includes(v));
    for (const id in a.log) if (J(a.log[id]) !== J(b.log[id]) && J(log[id]) === J(b.log[id])) log[id] = a.log[id];
    prune(); save(); render(); drawPlace();
    if (newer) toast('Your newer changes were kept.');
  };
}
const told = (msg, undo) => { if (!unsaved && msg) toast(msg, undo) };

// Restore
const copy = {
  text: null,
  get() { try { return this.text ??= (native ? native.loadCopy() : localStorage.getItem(LS + '-before')) || '' } catch { return '' } },
  set(t) { native ? native.storeCopy(t) : localStorage.setItem(LS + '-before', t); this.text = t },
};
const sizeOf = d => { const been = Object.values(d.places).filter(p => p.s === 'been').length, want = Object.keys(d.places).length - been; return `${pl(been, 'country', 'countries')} been, ${want} want to go, ${pl(d.towns.length, 'city', 'cities')}, ${pl(d.seen.length, 'place', 'places')} been and ${pl(d.wish.length, 'place', 'places')} to see` + (d.trips?.length ? `, and ${pl(d.trips.length, 'trip', 'trips')}` : '') };
const total = d => Object.keys(d.places).length + d.towns.length + d.seen.length + d.wish.length + (d.trips?.length || 0);
window.onBackup = async text => {
  flushNote();
  let d; try { d = unpack(text) } catch (e) { return toast(e.message === 'newer' ? 'That backup is from a newer version. Update the app first.' : 'That file is not a backup from this app.') }
  const now = {places, towns, seen, wish, trips}, lines = [locked ? 'Your current travels could not be opened. They will be set aside, not deleted.' : `You have now: ${sizeOf(now)}.`, `The backup has: ${sizeOf(d)}.`];
  if (!total(d)) lines.push('This backup is empty.'); else if (!locked && total(d) < total(now)) lines.push('The backup has less in it than you have now.');
  if (d.skipped) lines.push(`${pl(d.skipped, 'entry is', 'entries are')} not in this app’s lists, so ${d.skipped === 1 ? 'it is' : 'they are'} left out.`);
  if (d.trips.some(t => t.stops.some(s => s.pics.length))) lines.push('Photos for trip videos are not part of a backup. They show again only on the phone they were added on.');
  if (Object.keys(d.prefs).length) lines.push('Your settings come back too: map view, list order and share picture style.');
  if (/"r":\["/.test(text)) lines.push('States and provinces in it are no longer used, so they are left out.');
  if (!await ask('Replace your travels?', lines, 'Replace')) return;
  swap(d);
};
function swap(d) {
  TR.close(); d = {log: {}, prefs: {}, old: NONE(), trips: [], ...d};
  try { if (locked) { if (native) native.setAside(); else localStorage.setItem(LS + '-damaged', localStorage.getItem(LS) || '') } else copy.set(pack()) } catch { return toast(`A safety copy could not be made, so nothing was changed. Check your ${thing}’s free space.`) }
  const kept = !locked; locked = tiers = null; fresh = []; ({places, towns, seen, wish, goal, opts, log, old, trips, tick: ticks = []} = d); prune(); setPrefs(d.prefs); const cut = fitGoal(); save(); render();
  told(`Restored ${pl(tally(), 'country', 'countries')} been` + (towns.length ? ` and ${pl(towns.length, 'city', 'cities')}` : '') + (cut ? `. Goal lowered to ${goal.n}` : ''), kept && (() => swapBack(true)));
}
async function swapBack(sure) {
  let d; try { d = unpack(copy.get()) } catch { return toast('There is nothing to go back to.') }
  if (blocked()) return;
  if (sure || await ask('Go back to before the restore?', [`You have now: ${sizeOf({places, towns, seen, wish, trips})}.`, `Before the restore: ${sizeOf(d)}.`, 'You can switch back again.'], 'Go back')) swap(d);
}
window.onNote = t => toast(t);

let answer = null;
function ask(title, lines, yes, no = 'Cancel') {
  answer?.(false); $('kT').textContent = title; $('kB').innerHTML = lines.map(l => `<p>${esc(l)}</p>`).join(''); $('kY').textContent = yes; $('kN').textContent = no; $('ask').hidden = false;
  return new Promise(done => answer = v => { answer = null; $('ask').hidden = true; done(v) });
}
$('kY').onclick = () => answer?.(true); $('kN').onclick = () => answer?.(false);
$('wA').onclick = () => { if (locked) load(); else save(); if (!locked && !unsaved) toast('All your travels are saved.') };
$('wD').onclick = () => { if (native) native.exportText(locked.text); else saveAs(locked.text, 'damaged-travels.txt') };
$('wR').onclick = () => $('bIn').click();
$('wN').onclick = async () => { if (await ask('Start with an empty map?', ['The file that could not be opened is set aside, not deleted.', 'If you have a backup, restore it instead.'], 'Start empty')) swap({places: {}, towns: [], seen: [], wish: [], goal, opts}) };
// In a browser: the share sheet on phones, a download elsewhere
const canShare = file => matchMedia('(pointer:coarse)').matches && !!navigator.canShare?.({files: [file]});
const giveFile = (blob, name) => {
  const file = new File([blob], name, {type: blob.type});
  if (canShare(file)) return navigator.share({files: [file]}).catch(e => { if (e.name !== 'AbortError') toast('That did not work. Try again.') });
  saveBlob(blob, name);
};
const saveBlob = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) };
const saveAs = (text, name) => giveFile(new Blob([text], {type: name.endsWith('.json') ? 'application/json' : 'text/plain'}), name);
const givePicture = (url, name) => giveFile(new Blob([Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0))], {type: 'image/png'}), name);

// Changes
const thisYear = () => new Date().getFullYear();
// A plan's other years were never visited
function visited(id) {
  const p = {...rec(id), s: 'been'}; if (rec(id)?.s === 'want' && p.y) p.y = p.y.filter(y => y === thisYear());
  if (PARTS.includes(id) && places.GB?.s === 'been') { // move the UK visit to this nation
    p.y = [...new Set([...(p.y || []), ...(places.GB.y || [])])].sort(); if (places.GB.t > Math.max(p.t || 0, p.y.length)) p.t = places.GB.t; if (places.GB.n && places.GB.n !== p.n) p.n = [places.GB.n, p.n].filter(Boolean).join('\n\n'); delete places.GB;
  }
  return p;
}
const cityName = id => [cityBy[id][1], cityBy[id][5]].filter(Boolean).join(', ');
const citiesIn = id => towns.filter(t => cityBy[t].c === id), spotsIn = id => seen.filter(p => spotBy[p].c.length === 1 && spotBy[p].c[0] === id);
// Sites in several countries that were seen in this one
const seenIn = id => Object.keys(log).filter(k => log[k].c && vis(log[k].c) === id && spotBy[k].c.length > 1);
function change(id, next, msg) {
  if (blocked()) return;
  const old = snap(), was = st(id);
  if (next.s === 'been' && was !== 'been') next = visited(id);
  if (next.s) places[id] = next; else delete places[id];
  if (next.s !== 'been' && next.s !== was) {
    (kidsOf[id] || []).forEach(k => delete places[k]); const c = citiesIn(id), p = spotsIn(id); towns = towns.filter(t => !c.includes(t)); seen = seen.filter(v => !p.includes(v));
    seenIn(id).forEach(k => { if (log[k].y?.length) log[k] = {y: log[k].y}; else delete log[k] }); prune();
  }
  save(); render(); told(msg, undoOf(old));
}
// The country a site counts for. Shared sites need one picked
const landOf = p => p.c.length === 1 ? p.c[0] : p.c.includes(log[p[0]]?.c) ? log[p[0]].c : '';
const listOf = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0];
const planLost = p => p?.s === 'want' ? (p.y || []).filter(y => y !== thisYear()) : [];
function setStatus(id, s) {
  if (st(id) === s || blocked()) return;
  const n = byId[id].name, p = rec(id) || {}, go = () => { $('yI').value = ''; change(id, s ? {...p, s, ...(s === 'want' ? {y: [], t: undefined} : {})} : {}, s === 'been' ? `${n} marked as been` : s === 'want' ? `${n} is on your list` : `${n} cleared`) };
  const been = p.s === 'been', c = been && citiesIn(id).length, v = been && spotsIn(id).length, plan = s === 'been' ? planLost(p) : p.y || [], shared = s === 'been' ? [] : seenIn(id);
  // Areas shown as part of this entry are cleared with it
  const kept = s === 'been' ? [] : (kidsOf[id] || []).filter(k => places[k]).map(k => { const q = places[k], y = (q.y || []).some(y => !plan.includes(y)), n = q.n && (s || q.n !== p.n); return (y || n) && `your ${[y && 'years', n && 'note'].filter(Boolean).join(' and ')} for ${byId[k].name}` });
  const lose = [c && pl(c, 'city', 'cities'), v && pl(v, 'place', 'places'), plan.length && (been ? 'your years' : `your plan for ${listOf(plan)}`), !s && p.n && 'your note', ...kept].filter(Boolean);
  if (!lose.length && !shared.length) return go();
  ask(`${s === 'been' ? 'Mark' : s ? 'Move' : 'Clear'} ${n}${s === 'been' ? ' as been' : ''}?`, [lose.length && `This also removes ${listOf(lose)}.` + (s && p.n ? ' Your note stays.' : ''), shared.length && `You saw ${shared.length === 1 ? spotBy[shared[0]][1] : shared.length + ' shared places'} here. ${shared.length === 1 ? 'That visit stays' : 'Those visits stay'}, without the country.`].filter(Boolean), s === 'been' ? 'Mark as been' : s ? 'Move to Want to go' : 'Clear').then(ok => ok && go());
}
// Adding a city or place marks its country as been, which ends a plan for it
function endPlan(c, name, go) {
  const y = planLost(rec(c)); if (!y.length || blocked()) return go();
  ask(`Mark ${byId[c].name} as been?`, [`Adding ${name} marks ${byId[c].name} as been and removes your plan for ${listOf(y)}.` + (rec(c).n ? ' Your note stays.' : '')], 'Add and mark as been').then(ok => ok && go());
}
function flipCity(id) { if (towns.includes(id)) setCity(id); else endPlan(cityBy[id].c, cityBy[id][1], () => setCity(id)) }
function setCity(id) {
  if (blocked()) return;
  const t = cityBy[id], old = snap(), on = !towns.includes(id), first = on && st(t.c) !== 'been';
  if (on) { towns = [...towns, id]; places[t.c] = visited(t.c) } else towns = towns.filter(v => v !== id);
  save(); render(); told(first ? `${cityName(id)} added, ${byId[t.c].name} marked as been` : `${cityName(id)} ${on ? 'added' : 'removed'}`, undoOf(old));
}
// Shared sites don't mark a country
function flipSpot(id, to = 'been', quiet) {
  if (blocked()) return;
  const p = spotBy[id], was = spotSt(id), next = was === to ? '' : to, L = log[id] || {}, y = (L.y || []).filter(y => next !== 'been' || y !== thisYear());
  const plan = next === 'been' && p.c.length === 1 ? planLost(rec(p.c[0])) : [], c = plan.length && byId[p.c[0]].name;
  const lose = [y.length && `your ${was === 'want' ? 'plan for' : 'visit in'} ${listOf(y)}`, next !== 'been' && L.c && `${byId[L.c].name} as where you saw it`].filter(Boolean), lines = [];
  if (lose.length) lines.push(`This removes ${listOf(lose)}.`);
  if (c) lines.push(`It also marks ${c} as been and removes your plan for ${listOf(plan)}.` + (rec(p.c[0]).n ? ' Your note stays.' : ''));
  if (!lines.length) return setSpot(id, to, quiet);
  ask(next === 'been' ? `Mark ${p[1]} as been?` : next ? `Move ${p[1]}?` : `Remove ${p[1]}?`, lines, next === 'been' ? 'Mark as been' : next ? 'Move to Want to go' : 'Remove').then(ok => ok && setSpot(id, to, quiet));
}
function setSpot(id, to, quiet) {
  if (blocked()) return;
  const p = spotBy[id], old = snap(), list = to === 'been' ? seen : wish, on = !list.includes(id);
  seen = seen.filter(v => v !== id); wish = wish.filter(v => v !== id);
  if (on && to === 'been') { seen = [...seen, id]; if (p.c.length === 1) places[p.c[0]] = visited(p.c[0]) }
  if (on && to === 'want') wish = [...wish, id];
  // A plan's years were never visited, and a past visit is not a plan
  const y = (log[id]?.y || []).filter(y => to === 'been' && y === thisYear());
  if (on && y.length) log[id] = {y}; else delete log[id];
  $('qyI').value = ''; save(); render(); drawPlace(); if (on && to === 'been' && !quiet) openPlace(id); told(on ? `${p[1]}: ${to === 'been' ? 'Been' : 'Want to go'}` : `${p[1]} removed`, undoOf(old));
}
let tTimer;
function toast(t, undo) {
  clearTimeout(tTimer); $('tT').textContent = t; $('tU').hidden = !undo; $('toast').hidden = false;
  $('tU').onclick = () => { $('toast').hidden = true; undo() };
  tTimer = setTimeout(hideToast, undo ? 6000 : 2500); $('toast').style.translate = $('toast').style.opacity = '';
}
// The toast goes away with its ×, or by swiping it sideways or down
const hideToast = () => { clearTimeout(tTimer); $('toast').hidden = true; $('toast').style.translate = $('toast').style.opacity = '' };
$('tX').onclick = hideToast;
{ let x0 = null, y0 = 0, dx = 0, dy = 0; const T = $('toast');
  T.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; T.setPointerCapture(e.pointerId); clearTimeout(tTimer) });
  T.addEventListener('pointermove', e => { if (x0 == null) return; dx = e.clientX - x0; dy = Math.max(0, e.clientY - y0); T.style.translate = `${dx}px ${dy}px`; T.style.opacity = 1 - Math.min(.8, Math.max(Math.abs(dx), dy) / 200) });
  const end = () => { if (x0 == null) return; x0 = null; if (Math.abs(dx) > 70 || dy > 40) hideToast(); else { T.style.translate = T.style.opacity = ''; tTimer = setTimeout(hideToast, 4000) } };
  T.addEventListener('pointerup', end); T.addEventListener('pointercancel', end) }

// Map
const cv = $('cv'), ctx = cv.getContext('2d'), G = {type: 'Sphere'}, grat = d3.geoGraticule10();
let feats = [], W = 0, H = 0, rot = [-60, -18], gz = 1, flat = null, fk = 1, fx = 0, fy = 0, queued = false;
const css = v => { const e = $('map'); e.style.outlineColor = `var(--${v})`; const c = getComputedStyle(e).outlineColor; return c };
let pal = {};
const readPal = () => { for (const k of ['sea', 'deep', 'land', 'line', 'been', 'want', 'pale', 'bg']) pal[k] = css(k) };
const gR = () => Math.min(W * .46, H * .46) * gz;
const globe = () => d3.geoOrthographic().rotate(rot).scale(gR()).translate([W / 2, H * .5]).clipAngle(90).precision(.4);
const draw = () => { if (!queued) { queued = true; requestAnimationFrame(paint) } };

function setupFlat() {
  let p, b, sphere;
  if (mapProj === 'merc') { const s = W * .98 / (2 * Math.PI), L = d => Math.log(Math.tan(Math.PI / 4 + d * Math.PI / 360)); p = d3.geoMercator().rotate([-11, 0]).scale(s).translate([W * .49, s * L(84)]); b = [[0, 0], [2 * Math.PI * s, s * (L(84) - L(-58))]]; sphere = new Path2D(); sphere.rect(0, 0, b[1][0], b[1][1]) }
  else { p = d3.geoEqualEarth().rotate([-11, 0]).fitWidth(W * .98, G); b = d3.geoPath(p).bounds(G); sphere = new Path2D(d3.geoPath(p)(G)) }
  const gp = d3.geoPath(p);
  flat = {p, w: b[1][0] - b[0][0], h: b[1][1] - b[0][1], sphere, items: feats.map(f => ({id: f.id, d: new Path2D(gp(f) || '')}))};
}
function homeFlat() { fk = big ? Math.max(1, H * .6 / flat.h) : Math.min(1.8, Math.max(1.18, H * .5 / flat.h)); center([20, 18]) }
function center(ll) { const q = flat.p(ll); fx = W / 2 - q[0] * fk; fy = H * .5 - q[1] * fk; clampFlat() }
// While dragging, the map stops soon after its edge. A country being shown may sit further out
function edges(ox, oy) {
  const lim = (v, was, room, m) => Math.max(Math.min(room, room / 2, was + m) - m, Math.min(Math.max(0, room / 2, was - m) + m, v));
  fx = lim(fx, ox, W - W * fk, W * .15); fy = lim(fy, oy, H - flat.h * fk, H * .2);
}
function clampFlat() {
  const w = W * fk, h = flat.h * fk;
  fx = Math.min(W * .5, Math.max(W * .5 - w, fx)); fy = Math.min(H * .5, Math.max(H * .5 - h, fy));
}
const TINY = 13; // px²: smaller gets a dot
function dots(c, pos, scale, r, showWant) {
  const f = c.area * scale * scale;
  return f < TINY && pos && (showWant || st(c.id) !== 'want');
}
function paint() {
  queued = false; if (!W || !feats.length) return;
  const dpr = Math.min(devicePixelRatio || 1, 2.5);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  let P, scale;
  const faded = () => tab !== 'countries';
  const colour = id => { const s = shown(id); return s === 'been' && faded() ? pal.pale : pal[s] || pal.land };
  if (mode === 'globe') {
    P = globe(); scale = P.scale(); const gp = d3.geoPath(P, ctx);
    ctx.beginPath(); gp(G); ctx.fillStyle = pal.sea; ctx.fill();
    ctx.beginPath(); gp(grat); ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = .7; ctx.stroke();
    for (const c of [pal.land, pal.want, pal.pale, pal.been]) { ctx.beginPath(); feats.forEach(f => { if (colour(f.id) === c) gp(f) }); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = .7; ctx.stroke() }
    const f = sel && feats.find(f => f.id === sel); if (f) { ctx.beginPath(); gp(f); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke() }
  } else {
    P = q => { const a = flat.p(q); return [a[0] * fk + fx, a[1] * fk + fy] }; scale = flat.p.scale() * fk;
    ctx.save(); ctx.translate(fx, fy); ctx.scale(fk, fk);
    flat.items.forEach(i => { ctx.fillStyle = colour(i.id); ctx.fill(i.d) });
    ctx.strokeStyle = pal.line; ctx.lineWidth = .7 / fk; flat.items.forEach(i => ctx.stroke(i.d));
    const i = sel && flat.items.find(i => i.id === sel); if (i) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 / fk; ctx.stroke(i.d) }
    ctx.restore();
  }
  small = [];
  for (const c of C) {
    if (c.area * scale * scale > TINY) continue;
    if (mode === 'globe' && d3.geoDistance(c.ll, [-rot[0], -rot[1]]) > 1.5) continue;
    const q = P(c.ll), s = st(c.id), r = c.id === sel ? 7 : s ? 4.5 : 1.8 + Math.min(2, scale / 900);
    small.push([c.id, q[0], q[1], r]);
    ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 7); ctx.fillStyle = colour(c.id); ctx.fill();
    if (s || c.id === sel) { ctx.strokeStyle = c.id === sel ? '#fff' : pal.line; ctx.lineWidth = c.id === sel ? 2.5 : 1.2; ctx.stroke() }
  }
  const pins = tab === 'cities' ? towns.map(t => cityBy[t].slice(3, 5)) : tab === 'collections' ? seen.map(p => spotBy[p].slice(3, 5)) : [];
  pinAt = [];
  pins.forEach((ll, n) => {
    if (mode === 'globe' && d3.geoDistance(ll, [-rot[0], -rot[1]]) > 1.55) return;
    const q = P(ll); pinAt.push([n, q[0], q[1]]); ctx.beginPath(); ctx.arc(q[0], q[1], 4.5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = pal.been; ctx.lineWidth = 2.5; ctx.stroke();
  });
}
let small = [], pinAt = [];
function pick(x, y, touch) {
  const near = reach => { let best = null, bd = 1e9; small.forEach(([id, a, b, r]) => { const d = Math.hypot(a - x, b - y); if (d <= reach(r) && d < bd) { bd = d; best = id } }); return best };
  const dot = near(r => r + 1.5); if (dot) return dot;
  let ll;
  if (mode === 'globe') { if (Math.hypot(x - W / 2, y - H * .5) <= gR()) ll = globe().invert([x, y]) }
  else ll = flat.p.invert([(x - fx) / fk, (y - fy) / fk]);
  const f = ll && !isNaN(ll[0]) && feats.find(f => f.id !== '__' && d3.geoContains(f, ll));
  return f ? f.id : near(() => touch ? 13 : 8); // open sea: the closest small island
}
function zoomBy(f, x = W / 2, y = H * .5) {
  before = null;
  if (mode === 'globe') gz = Math.min(14, Math.max(.8, gz * f));
  else { const k = Math.min(40, Math.max(1, fk * f)); fx = x - (x - fx) * k / fk; fy = y - (y - fy) * k / fk; fk = k; clampFlat() }
  draw();
}
let fly, before = null;
// The middle of the part of the map that the country's page leaves free
function freeSpot() {
  const s = $('sheet').getBoundingClientRect(), m = cv.getBoundingClientRect(); if ($('sheet').hidden || !wide.matches || s.left >= m.right || s.top >= m.bottom) return [0, 0];
  const right = m.right - Math.max(s.right, m.left), above = s.top - m.top;
  return right > 300 ? [(m.right + s.right) / 2 - (m.left + m.right) / 2, 0] : [0, (m.top + s.top) / 2 - (m.top + m.bottom) / 2];
}
function flyTo(ll) {
  if (!flat) return; // the map has not been shown yet, as after a reload on another tab
  cancelAnimationFrame(fly);
  const up = !big || wide.matches ? 0 : .16; // stay above the sheet
  const t0 = performance.now(), D = calm ? 1 : 500;
  if (mode === 'globe') {
    const a = [...rot], t = [-ll[0], Math.max(-80, Math.min(80, -ll[1] + up * 60 / gz))];
    let dx = ((t[0] - a[0] + 540) % 360 + 360) % 360 - 180;
    const go = now => { const k = Math.min(1, Math.max(0, now - t0) / D), e = 1 - (1 - k) ** 3; rot = [a[0] + dx * e, a[1] + (t[1] - a[1]) * e]; draw(); if (k < 1) fly = requestAnimationFrame(go) };
    fly = requestAnimationFrame(go);
  } else { if (wide.matches || !big) before ??= [fx, fy, fk]; const [sx, sy] = freeSpot(); center(ll); fx += sx; fy += sy - up * H * .8; if (!sx && !sy) clampFlat(); draw() }
}
const pts = new Map(); let moved = 0, pinch = 0, touched = false;
const at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] };
cv.addEventListener('pointerdown', e => { cancelAnimationFrame(fly); before = null; cv.setPointerCapture(e.pointerId); touched = e.pointerType !== 'mouse'; if (!pts.size) moved = 0; pts.set(e.pointerId, at(e)); pinch = 0 });
cv.addEventListener('pointermove', e => {
  const q = at(e), o = pts.get(e.pointerId);
  if (!o) { if (e.pointerType === 'mouse') { const id = pick(...q); $('tip').hidden = !id; if (id) { $('tip').textContent = byId[id].name; $('tip').style.left = q[0] + 'px'; $('tip').style.top = q[1] + 'px' } } return }
  pts.set(e.pointerId, q);
  const dx = q[0] - o[0], dy = q[1] - o[1]; moved += Math.abs(dx) + Math.abs(dy);
  if (pts.size === 2) {
    moved = 99; const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) zoomBy(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d;
  }
  if (moved < 6) return;
  $('tip').hidden = true;
  const n = pts.size;
  if (mode === 'globe') { const k = 57.3 / gR() / n; rot = [rot[0] + dx * k, Math.max(-88, Math.min(88, rot[1] - dy * k))] }
  else { const ox = fx, oy = fy; fx += dx / n; fy += dy / n; edges(ox, oy) }
  draw();
});
const up = e => { pts.delete(e.pointerId); pinch = 0 };
// On click, not pointerup, so the same tap can't also press the sheet that opens
cv.addEventListener('click', e => {
  if (moved >= 6 || pts.size || !feats.length) return;
  const [x, y] = at(e), pin = pinAt.map(([n, a, b]) => [n, Math.hypot(a - x, b - y)]).filter(p => p[1] <= (touched ? 12 : 8)).sort((a, b) => a[1] - b[1])[0];
  if (pin && tab === 'collections') return openPlace(seen[pin[0]]);
  if (pin && tab === 'cities') return openCity(towns[pin[0]]);
  const id = pin ? cityBy[towns[pin[0]]].c : pick(x, y, touched); id ? open(id) : close();
});
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => $('tip').hidden = true);
cv.addEventListener('wheel', e => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * .0016), ...at(e)) }, {passive: false});
// The whole world, and back to the larger view
$('zfit').onclick = () => { cancelAnimationFrame(fly); if (mode === 'globe') { gz = 1; draw() } else if (fk > 1.01) { fk = 1; fx = 0; fy = H * .5 - flat.h / 2; draw() } else { homeFlat(); draw() } };
$('zin').onclick = () => zoomBy(1.6); $('zout').onclick = () => zoomBy(1 / 1.6);
function setMode(m, quiet) { mode = m; if (!quiet) pref('mode', m); $('map').classList.toggle('flat', m === 'flat'); $('mode').setAttribute('aria-pressed', m === 'globe'); if (typeof showMapS === 'function') showMapS(); $('proj').setAttribute('aria-pressed', m === 'flat' && mapProj === 'merc'); draw() }
// The flat map is Equal Earth or Mercator
let mapProj = pref('map') === 'merc' ? 'merc' : 'ee';
function setProj(v, quiet) { mapProj = v; if (!quiet) pref('map', v); if (W) { setupFlat(); homeFlat() } setMode('flat', quiet) }
$('mapS').onclick = e => { const v = e.target.closest('[data-v]')?.dataset.v; if (!v) return; if (v === 'globe') setMode('globe'); else setProj(v); showMapS() };
const showMapS = () => press('mapS', 'v', mode === 'globe' ? 'globe' : mapProj);
$('proj').onclick = () => setProj(mode === 'flat' && mapProj === 'ee' ? 'merc' : mode === 'flat' ? 'ee' : mapProj);
$('pass').onclick = () => openStamps();
$('mode').onclick = () => setMode(mode === 'flat' ? 'globe' : 'flat');
function setBig(b) { big = b; $('map').classList.toggle('big', b); $('big').setAttribute('aria-pressed', b); $('big').setAttribute('aria-label', b ? 'Close full-screen map' : 'Full-screen map') }
let bigOwn = false; // opened with its button, so Back closes it first
$('big').onclick = () => { setBig(!big); bigOwn = big };
const sizeWatch = new ResizeObserver(() => {
  const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || (w === W && h === H)) return;
  W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, 2.5); cv.width = w * dpr; cv.height = h * dpr;
  if (feats.length) { setupFlat(); homeFlat(); paint() }
});
const themeWatch = () => { readPal(); draw() };
new MutationObserver(themeWatch).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', themeWatch);

// Country sheet
let noteTimer = 0, unfolded = '';
// The newest few, with the rest one tap away
const fold = (list, key, chip) => { const cut = list.length > 6 && !unfolded.includes(key) ? list.length - 5 : 0; return (cut ? `<button data-all="${key}">Show all ${list.length}</button>` : '') + list.slice(cut).map(chip).join('') };
const unfold = e => { const k = e.target.dataset.all; if (k) { unfolded += k; drawSheet(); $(k + 'C').querySelector('button').focus({preventScroll: true}) } return k };
function open(id, go) { flushNote(); unfolded = ''; if (id === 'GB' && opts.uk === 4) return openAdd('c', '', 'united kingdom'); sel = id; $('nI').value = noteFor(id); $('yI').value = ''; allSay = false; $('sheet').hidden = false; $('sheet').classList.add('tall'); $('sheet').scrollTop = 0; drawSheet(); draw(); if (go) flyTo(byId[id].ll) }
function close() { flushNote(); sel = null; $('sheet').hidden = true; if (before && mode === 'flat') [fx, fy, fk] = before; before = null; draw() }
function flushNote() { if (noteTimer) { clearTimeout(noteTimer); noteTimer = 0; save() } }
function drawSheet() {
  if (!sel) return;
  const c = byId[sel], p = rec(sel), s = st(sel);
  $('cF').innerHTML = medalOf(c.id); $('cN').textContent = c.name;
  $('cS').textContent = [c.cont === c.name ? '' : c.cont, c.un || c.id === 'AQ' ? '' : c.id === 'VA' || c.id === 'PS' ? 'UN observer' : PARTS.includes(c.id) ? 'United Kingdom' : 'not a UN member', c.cap && c.cap !== c.name ? 'capital ' + c.cap : ''].filter(Boolean).join(', ');
  press('st', 's', s); drawVisits(c, s);
  $('yW').hidden = $('nW').hidden = !s; $('tW').hidden = s !== 'been';
  $('yL').textContent = s === 'want' ? 'Planned for' : 'Years';
  $('yC').innerHTML = fold(p?.y || [], 'y', y => `<button data-y="${+y}" aria-label="Remove ${+y}">${+y} ×</button>`);
  $('tC').innerHTML = fold(towns.filter(t => cityBy[t].c === sel), 't', t => `<button data-c="${+t}" aria-label="Remove ${esc(cityName(t))}">${esc(cityName(t))} ×</button>`);
  if (document.activeElement !== $('nI') && !noteTimer) $('nI').value = noteFor(sel);
  const went = TR.in(sel); $('cT').hidden = !went.length; $('cTr').innerHTML = went.map(([id, n]) => `<button data-trip="${esc(id)}">${esc(n)}</button>`).join('');
  const ice = sel === 'AQ', here = X.filter(p => p[0][0] === 'u' && p.c.includes(sel)); $('rB').hidden = !ice && !here.length;
  $('rB').textContent = ice ? 'Antarctica steps: ' + progress(SETS.find(v => v.id === 'south')).join(' of ') : `UNESCO World Heritage sites: ${here.filter(p => seen.includes(p[0])).length} of ${here.length}`;
  drawTravel();
}
$('cTr').onclick = e => { const id = e.target.closest('[data-trip]')?.dataset.trip; if (id) { mark(); close(); LAYERS.forEach(k => $(k).hidden = true); page = ''; show('trips'); TR.open(id) } };
// Under the note: facts, months, sights, animals, food and phrases for travellers
let allSay = false;
const drawTravel = () => { const on = sel && Travel.has(sel); $('tvB').hidden = !on; $('tvB').innerHTML = on ? Travel.html(byId[sel], {seen: k => seen.includes(k), ticked: k => ticks.includes(k)}, langs()[sel], allSay) : '' };
const langs = () => { try { return JSON.parse(pref('say') || '{}') } catch { return {} } };
function flipTick(k) { if (blocked()) return; const before = snap(), on = ticks.includes(k), [what, name] = Travel.names(k) || ['', '']; ticks = on ? ticks.filter(t => t !== k) : [...ticks, k]; save(); drawTravel(); told(on ? `${name} removed` : `${what}: ${name}`, undoOf(before)) }
$('tvB').onclick = e => {
  const b = e.target.closest('button'), d = b?.dataset; if (!d) return; const back = q => $('tvB').querySelector(q)?.focus({preventScroll: true});
  if (d.tk) { flipTick(d.tk); back(`[data-tk="${d.tk}"]`) } else if (d.ts) { flipSpot(d.ts, 'been', true); back(`[data-ts="${d.ts}"]`) } else if (d.tp) { mark(); openPlace(d.tp) }
  else if (d.tl) { pref('say', JSON.stringify({...langs(), [sel]: d.tl})); drawTravel(); back(`[data-tl="${d.tl}"]`) } else if (d.tx) { const on = Travel.flip(d.tx); drawTravel(); back(`[data-tx="${d.tx}"]`); if (!on) $('tvB').querySelector(`[data-tx="${d.tx}"]`).scrollIntoView({block: 'center'}) } else if ('tm' in d) { allSay = !allSay; drawTravel(); back('[data-tm]'); if (!allSay) $('tvB').querySelector('[data-tm]').scrollIntoView({block: 'center'}) } else if ('tr' in d) openOpt('src');
};
$('cX').onclick = close;
// Reading further down gives the page more of the screen
// A country opens as a full page
// Visits. A country counts once, then once for each year, until the person sets more
const KNOW = [[1, 'Visitor'], [3, 'Regular'], [5, 'Go-to guide'], [10, 'Expert'], [15, 'Like a local'], [Infinity, 'Home']], HOME = 5; // home is above every number of visits
const fewest = p => Math.max(1, p?.y?.length || 0), visits = id => st(id) === 'been' ? Math.max(fewest(rec(id)), rec(id).t || 0) : 0;
const knows = id => id === opts.home && st(id) === 'been' ? HOME : KNOW.filter(k => visits(id) >= k[0]).length - 1;
// Every country's badge: its level, a dashed rim for Want to go, or a plain one
const medalOf = id => Medals.has(id) ? Medals.small(id, st(id) === 'been' ? knows(id) : st(id) || '') : flag(id);
function drawVisits(c, s) {
  $('viW').hidden = s !== 'been'; if (s !== 'been') return; const n = visits(c.id), l = knows(c.id), next = l < HOME - 1 && KNOW[l + 1]; $('viS').hidden = l === HOME;
  $('viM').hidden = !Medals.has(c.id); $('viM').innerHTML = Medals.has(c.id) ? Medals.full(c.id, l, KNOW[l][1]) : ''; $('viL').textContent = KNOW[l][1]; $('viN').textContent = n; $('viP').textContent = n === 1 ? 'visit' : 'visits';
  $('viT').textContent = l === HOME ? 'Your home country' : next ? `${pl(next[0] - n, 'more visit', 'more visits')} to ${next[1]}` : 'The highest level'; $('viD').disabled = n <= fewest(rec(c.id)); $('viU').disabled = n >= MOST;
}
function setVisits(n) {
  const id = sel, p = rec(id), was = knows(id); if (n < fewest(p) || n > MOST) return; const {t, ...q} = p; change(id, {...q, ...(n > fewest(p) ? {t: n} : {})}); const l = knows(id); if (l > was) toast(`${byId[id].name}: ${KNOW[l][1]}`);
}
$('viU').onclick = () => setVisits(visits(sel) + 1); $('viD').onclick = () => setVisits(visits(sel) - 1);
$('st').onclick = e => { const s = e.target.dataset.s; if (s !== undefined) setStatus(sel, s) };
const fit = p => { const {t, ...q} = p; return t > fewest(p) ? p : q };
$('yF').onsubmit = e => { e.preventDefault(); const y = +$('yI').value; if (!(y >= 1900 && y <= 2100)) return toast('Enter a year between 1900 and 2100.');
  const plan = st(sel) === 'want'; if (plan ? y < thisYear() : y > thisYear()) return toast(plan ? 'That year has passed. Pick this year or later.' : 'That year has not come yet. Mark the country as Want to go to plan it.');
  change(sel, fit({...rec(sel), y: [...new Set([...(rec(sel).y || []), y])].sort()})); $('yI').value = '' };
$('yC').onclick = e => { if (unfold(e)) return; const y = +e.target.dataset.y; if (y) change(sel, fit({...rec(sel), y: rec(sel).y.filter(v => v !== y)}), `${y} removed`) };
$('tC').onclick = e => { if (unfold(e)) return; const t = +e.target.dataset.c; if (t) flipCity(t) };
$('tA').onclick = () => { const id = sel; mark(); close(); openAdd('t', id) };
// A note goes on the area visited, when only an area inside this country was
const noteOn = id => places[id] ? id : (kidsOf[id] || []).find(k => places[k]?.s === st(id)), noteFor = id => places[noteOn(id)]?.n || '';
$('nI').oninput = () => { if (!rec(sel) || blocked()) return; const k = noteOn(sel); places[k] = {...places[k], n: $('nI').value}; clearTimeout(noteTimer); noteTimer = setTimeout(flushNote, 700) };
$('nI').onblur = flushNote;
// The keyboard takes half the screen, so the box being typed in moves to the middle of what is left
addEventListener('resize', () => { const e = document.activeElement; if (e?.matches('#sheet input,#sheet textarea,#psh input')) requestAnimationFrame(() => e.scrollIntoView({block: 'center'})) });
addEventListener('pagehide', () => { flushNote(); document.activeElement?.matches('#trp input,#tst input') && document.activeElement.blur() });
let drawnIn = thisYear();
addEventListener('visibilitychange', () => { if (document.hidden) flushNote(); else if (ready && drawnIn !== thisYear()) { drawnIn = thisYear(); render() } });
// Back returns to the screen you came from
const trail = [], LAYERS = ['opt', 'col', 'add', 'stm'];
let restoring = false, marked = false;
// One page at a time, so none opens behind another. Back brings the last one back
const front = k => LAYERS.forEach(l => { if (l !== k && !$(l).hidden) { $(l).hidden = true; if (l === 'opt') page = '' } });
const here = () => ({v: view, tab, big, group, step, ga: guideAt, gq: guideQ, opt: !$('opt').hidden && page, col: !$('col').hidden && [colId, colC, colF, colK], add: !$('add').hidden && [kind, cityIn, $('q').value, addOnly], filt, cityMax, stm: !$('stm').hidden, cq: $('cq').value, sq: $('sq').value, leaf, colMax, sel, at: [...LAYERS, view].map(k => [k, $(k).scrollTop])});
function mark() { if (restoring || marked || !ready) return; marked = true; trail.push(here()); if (trail.length > 50) trail.shift(); queueMicrotask(() => marked = false) }
function goBack() {
  const s = trail.pop(); if (!s) { const top = LAYERS.find(k => !$(k).hidden); if (top) { $(top).hidden = true; page = '' } return !!top }
  restoring = true; LAYERS.forEach(k => $(k).hidden = true); page = '';
  if (s.v !== view) show(s.v); if (s.tab !== tab) setTab(s.tab); if (s.big !== big) setBig(s.big);
  if (s.add) { openAdd(...s.add); filt = s.filt; cityMax = s.cityMax; drawList() } if (s.col) { openCol(s.col[0], s.col[1]); colF = s.col[2]; colK = s.col[3]; $('cq').value = s.cq; colMax = s.colMax; drawCol() } if (s.stm) { openStamps(); $('sq').value = s.sq; leaf = s.leaf; drawStamps() } if (s.opt) { group = s.group; step = s.step; guideAt = s.ga; guideQ = s.gq; openOpt(s.opt) }
  if (s.sel) open(s.sel); s.at.forEach(([k, y]) => $(k).scrollTop = y);
  restoring = false; return true;
}
// False lets Android close the app
window.appBack = () => {
  if (helping && $('ask').hidden) { const did = !$('opt').hidden && goBack(); if ($('opt').hidden) setHelp(false); if (did) return true }
  if (!$('hi').hidden && $('ask').hidden) hiBack(); else if ($('shr').classList.contains('zoomed')) zoomPic(false); else if (!$('won').hidden) closeWon(); else if (!$('ask').hidden) answer(false); else if (TR.back()); else if (!$('shr').hidden) $('shr').hidden = true; else if (!$('psh').hidden) goneBack(); else if (!$('sheet').hidden) close();
  else if (big && bigOwn && LAYERS.every(k => $(k).hidden)) setBig(false); else if (goBack()); else if (big) setBig(false); else if (view !== 'home') show('home'); else return false;
  return true;
};
addEventListener('keydown', e => { if (e.key === 'Escape' && (big || WINDOWS.some(w => !w.hidden))) window.appBack() });
// How many times Back would do something here, for the browser's own Back button
window.backSteps = () => trail.length + (big && !trail.length ? 1 : 0) + (view !== 'home' && !trail.length ? 1 : 0) + (hiAt && !$('hi').hidden ? hiAt : 0) + TR.steps() + ['sheet', 'psh', 'shr', 'ask', 'won'].filter(k => !$(k).hidden).length;
// Tells Android whether Back has anything to close, so it can show the screen behind the app
let canBack = null;
function tellBack() { const can = !!trail.length || big || view !== 'home' || WINDOWS.some(w => !w.hidden); if (can !== canBack) { canBack = can; native?.setBack?.(can) } window.onBackSteps?.() }
for (const k of ['click', 'pointerup', 'keyup']) addEventListener(k, () => setTimeout(tellBack));

// Collections
const pick7 = (id, name, sub, ids) => ({id, name, sub, has: p => ids.includes(p[0])});
// Name, which sites, description. Wildlife and Nature follow UNESCO's criteria, the other two were sorted by hand
const CATS = [['Wildlife', p => p[7]?.includes('0'), 'Homes of rare animals and plants'], ['Nature', p => /[78]/.test(p[7]), 'Landscapes, mountains and coasts'],
  ['Architecture', p => p[9] === 'A', 'Palaces, temples, forts and famous buildings'], ['Ancient world', p => p[9] === 'H', 'Ruins, tombs, caves and rock art']];
const LIST = 'Source: UNESCO World Heritage List, July 2026';
const SETS = [
  {id: 'unesco', name: 'UNESCO World Heritage', sub: 'Every site on the UNESCO list', by: 'UNESCO', src: LIST, has: p => p[0][0] === 'u'},
  {...pick7('modern', 'Modern wonders', 'Seven man-made icons', ['u438', 'u326', 'wcolosseum', 'u483', 'u274', 'u252', 'wchrist']), by: 'New7Wonders', src: 'Source: New7Wonders of the World, 2007'},
  {...pick7('natural', 'Natural wonders', 'Seven works of nature', ['gamazonrainforest', 'u672', 'giguazufalls', 'u1264', 'u609', 'u652', 'gtablemountain']), by: 'New7Wonders', src: 'Source: New7Wonders of Nature, 2011'},
  {...pick7('ancient', 'Ancient wonders', 'Only the Great Pyramid still stands', ['wgiza', 'whanging', 'wzeus', 'wartemis', 'wmausoleum', 'wcolossus', 'wpharos']), by: 'ancient Greek writers', src: 'Source: ancient Greek writers'},
  ...CATS.map(([name, has, sub], i) => ({id: 'cat' + i, name, sub, by: 'UNESCO', src: LIST, has})),
  {id: 'north', name: 'The Arctic', sub: 'From the Arctic Circle to the North Pole', by: 'UNESCO and Wikipedia', src: LIST + '. Lines and the pole from Wikipedia', steps: ['rcircle', 'site', 'r80', 'rpole'], has: () => false},
  {id: 'south', name: 'Antarctica', sub: 'From the Drake Passage to the South Pole', by: 'Antarctic Treaty and Wikipedia', src: 'Source: Antarctic Treaty for 60° south. The other lines, the passage and the pole from Wikipedia', steps: ['adrake', 'a60', 'foot', 'acircle', 'apole'], has: () => false},
  // Opened from the Arctic steps
  {id: 'arctic', hide: 1, name: 'UNESCO sites in the Arctic', src: LIST + '. North of the Arctic Circle', has: p => p[0][0] === 'u' && p[4] > 66.56},
];
const SHOWN = SETS.filter(v => !v.hide);
// Such as 'Wildlife and nature'
const kinds = p => { const k = p[0][0] === 'u' ? CATS.filter(c => c[1](p)).map((c, i) => i ? c[0].toLowerCase() : c[0]) : []; return k.length ? listOf(k) : '' };
const inSet = {}, done = ps => ps.filter(p => seen.includes(p[0]) && !GONE.includes(p[0])).length, live = ps => ps.filter(p => !GONE.includes(p[0])).length;
// [been, of]
const progress = v => v.steps ? [v.steps.filter(id => STEP[id].on()).length, v.steps.length] : [done(inSet[v.id]), live(inSet[v.id])];
const AT = {adrake: [, 'Between Cape Horn and the South Shetland Islands'], rpole: [, 'Arctic Ocean'], rcircle: [, 'Latitude 66°34′ north'], r80: [, 'Reached by some Svalbard cruises'], a60: [, 'Where Antarctica starts under its treaty'], acircle: [, 'Latitude 66°34′ south']};
// A drawn icon for each kind of place, picked from its name
const ICON = {
  pyramid: 'M2 20h20L12 5zM12 5l3 15', mosque: 'M6 20v-7a6 6 0 0 1 12 0v7M12 7V4M3 20h18M3 20V9l1-2 1 2v11M19 20V9l1-2 1 2', temple: 'M12 2v2M5 7h14l-3-3H8zM4 12h16l-3-3H7zM6 12v8M18 12v8M3 20h18M10 20v-4h4v4',
  church: 'M12 2v5M10 4h4M6 20v-9l6-4 6 4v9M3 20h18M10 20v-4a2 2 0 0 1 4 0v4', castle: 'M4 20V7h3v2h3V7h4v2h3V7h3v13M2 20h20M10 20v-4a2 2 0 0 1 4 0v4M4 12h16', tower: 'M9 21l1-15h4l1 15M12 2v4M7 21h10M10 13h4M9.500 17h5',
  bridge: 'M2 14h20M2 14c4 0 6-5 10-5s6 5 10 5M6 14v6M18 14v6M12 9v5', town: 'M3 20v-9l4-3 4 3v9M11 20V8l5-4 5 4v12M2 20h20M14 11h4M14 15h4M5 14h4', ruins: 'M3 20h18M5 20v-8M9 20v-5M15 20V9M19 20v-4M4 12h3M14 9h3M8 15h2',
  monument: 'M3 20h18M5 17h14M6 17v-7M10 17v-7M14 17v-7M18 17v-7M4 10l8-6 8 6z', statue: 'M12 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4M9 9l3-2 3 2v5h-2v6h-2v-6H9zM7 22h10', lighthouse: 'M10 21l1-14h2l1 14M9 7h6M10 3h4v4h-4zM7 21h10M2 4l5 1M22 4l-5 1',
  dome: 'M5 20v-6a7 7 0 0 1 14 0v6M12 7V4M3 20h18M10 20v-4a2 2 0 0 1 4 0v4M2 20V10M22 20V10',
  mountain: 'M2 20l7-13 4 6 3-4 6 11zM7.500 10l1.500 1 1.500-1', water: 'M2 8c2.500-2 4.500 2 7 0s4.500 2 7 0 4.500 2 6 0M2 13c2.500-2 4.500 2 7 0s4.500 2 7 0 4.500 2 6 0M2 18c2.500-2 4.500 2 7 0s4.500 2 7 0 4.500 2 6 0', falls: 'M3 4h18M7 4v9M12 4v13M17 4v9M3 19c3-2 6 2 9 0s6 2 9 0',
  forest: 'M8 3l-5 8h3l-4 6h12l-4-6h3zM8 17v4M17 8l-3 5h2l-3 4h8l-3-4h2zM17 17v4', desert: 'M2 18c4-6 8-6 12-2s6-4 8-4M2 21h20M18 4a2 2 0 1 0 0.100 0', ice: 'M3 15h18M6 15l3-9 3 4 2-5 4 10M8 15l2 6h4l2-6', sky: 'M3 18c4-10 14-10 18 0M6 18c3-6 9-6 12 0M9 18c2-3 4-3 6 0M5 6l1 1M19 6l-1 1M12 3v1',
};
const KINDS = [['sky', /aurora|northern lights/], ['pyramid', /pyramid|giza|teotihuac|chichen|tikal|maya|uxmal|pre-hispanic/], ['falls', /falls|waterfall|cataratas|iguaz|foss\b/], ['lighthouse', /lighthouse|pharos/], ['statue', /statue|colossus|christ the|redeemer|liberty|moai|rapa nui|buddha\b/], ['dome', /taj mahal|mausoleum|mahal\b|gol gumbaz|capitol|opera|tomb of|humayun/],
  ['mosque', /mosque|minaret|masjid|islamic|medina|kasbah|casbah|ksar/], ['church', /cathedral|church|basilica|abbey|chapel|convent|sagrada|kirkja|notre[- ]dame/], ['temple', /temple|pagoda|stupa|buddhis|angkor|shrine|borobudur|monaster|wat |pantheon/],
  ['tower', /tower|burj|skytree|needle|spire|taipei 101|minar\b/], ['castle', /castle|fort|citadel|kremlin|walls|fortif|palace|alhambra|ch[âa]teau|residence|royal|great wall/], ['bridge', /bridge|aqueduct|viaduct|canal|railway|dam\b|boat lift/],
  ['mountain', /\bmount|mountains?\b|volcan|\bpeak|massif|\balps|everest|fuji|kilimanjaro|matterhorn|\brange\b|himalaya|vinson|erebus|machu picchu/], ['ice', /antarctic|arctic|glacier|\bice\b|polar|penguin|\bpole\b|svalbard|drake|circle crossing|passage|cape horn|nordkapp/],
  ['water', /lake|river|delta|reef|lagoon|bay|sea\b|coast|fjord|islands?\b|wetland|marine|sound|bank/], ['desert', /desert|sahara|dune|salar|uyuni|outback/], ['forest', /forest|rainforest|jungle|\bwoods?\b/], ['ruins', /ruin|archaeolog|ancient|necropolis|tomb|acropolis|petra|remains|rock art|cave|petroglyph|mausoleum|colosse|pompeii/],
  ['town', /historic (centre|center|town|city)|old (town|city)|town of|city of|quarter|village|centre of|historic city/], ['forest', /forest|rainforest|park|reserve|jungle|wood|canyon|valley|landscape|gorge|garden/]];
const NAT = ['falls', 'mountain', 'water', 'desert', 'forest', 'ice', 'sky'];
const kindOf = p => { const n = plain(p[10] || p[1]), wild = 'NAP'.includes(p[5]) || p[0][0] === 'g', k = KINDS.filter(k => k[1].test(n)).map(k => k[0]); return (wild && k.find(x => NAT.includes(x))) || k[0] || {N: 'forest', A: 'ice', P: 'ice'}[p[5]] || 'monument' };
const pin = p => SIGHTS[p[0]] ? `<svg class="ic ${NAT.includes(p.k ??= kindOf(p)) ? 'nat' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${SIGHTS[p[0]]}"/></svg>` : `<svg class="ic ${NAT.includes(p.k ??= kindOf(p)) ? 'nat' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[p.k ??= kindOf(p)]}"/></svg>`;
const where = p => (p.c.length > 1 && byId[log[p[0]]?.c]?.name) || AT[p[0]]?.[1] || (p.c.length > 3 ? `${byId[p.c[0]].name} and ${p.c.length - 1} more` : p.c.map(c => byId[c].name).join(', '));
let colId = '', colF = 'all', colK = 'all', colC = '', colMax = 60;
function openCol(id, country = '') { mark(); front('col'); colId = id; colC = country; colF = 'all'; colK = 'all'; colMax = 60; $('cq').value = ''; $('col').hidden = false; $('col').scrollTop = $('ck').scrollLeft = 0; drawCol() }
const HEAD = '<h3 class="duo2"><span></span><span>Been</span><span>Want</span></h3>';
const GONE = ['whanging', 'wzeus', 'wartemis', 'wmausoleum', 'wcolossus', 'wpharos'];
const spotRow = (p, sub, fl) => { if (GONE.includes(p[0])) return `<div class="row gone duo2"><span class="go"><span class="fl">${fl}</span><span>${esc(p[1])}<small>No longer standing</small></span></span><span></span><span></span></div>`; const s = seen.includes(p[0]) ? 'been' : wish.includes(p[0]) ? 'want' : ''; const yr = (log[p[0]]?.y || []).join(', '); sub = [sub, yr].filter(Boolean).join(' · '); return `<div class="row ${s} duo2"><button class="go" data-sp="${p[0]}" aria-label="${esc(p[1])}, years and details"><span class="fl">${fl}</span><span>${esc(p[1])}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button><button class="tick" data-p="${p[0]}" aria-pressed="${s === 'been'}" aria-label="Been to ${esc(p[1])}"><i></i></button><button class="tick w" data-pw="${p[0]}" aria-pressed="${s === 'want'}" aria-label="Want to go to ${esc(p[1])}"><i></i></button></div>` };
function drawCol() {
  if (!colId || $('col').hidden) return;
  $('ck').hidden = colId !== 'unesco';
  const S = SETS.find(v => v.id === colId), all = inSet[S.id].filter(p => !colC || p.c.includes(colC)), q = plain($('cq').value.trim());
  if (S.steps) {
    const [n, of] = progress(S); $('ct').textContent = S.name; $('cs').textContent = `${n} of ${of} been, ${S.steps.filter(wanted).length} want to go`; $('cw').textContent = S.src;
    $('cq').hidden = $('cf').hidden = $('col').querySelector('.fb').hidden = true; $('cH').hidden = false; $('cr').innerHTML = S.steps.map(stepRow).join(''); return;
  }
  $('ct').textContent = colC ? `${S.name} in ${byId[colC].name}` : S.name; $('cs').textContent = `${done(all)} of ${live(all).toLocaleString('en')} been, ${all.filter(p => wish.includes(p[0])).length} want to go`; $('cw').textContent = S.src || '';
  press('cf', 'f', colF); press('ck', 'k', colK); $('cf').classList.toggle('used', colF !== 'all'); $('ck').classList.toggle('used', colK !== 'all');
  $('cq').hidden = $('cf').hidden = $('col').querySelector('.fb').hidden = all.length < 10;
  const list = all.filter(p => (colK === 'all' || CATS.find(c => c[0] === colK)[1](p)) && (!q || p.p.includes(q)) && (colF === 'all' || (colF === 'yes' ? seen : wish).includes(p[0])));
  if (q) list.sort((a, b) => b[6] - a[6]);
  $('cH').hidden = !list.length; $('cr').innerHTML = (list.length ? list.slice(0, colMax).map(p => spotRow(p, [colId === 'unesco' && kinds(p), where(p)].filter(Boolean).join(', '), pin(p))).join('') : `<p class="none">${colF === 'all' ? 'No places match.' : 'Nothing here yet.'}</p>`)
    + (list.length > colMax ? `<button class="btn alt" id="more">Show more (${list.length - colMax} left)</button>` : '');
}
$('cr').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, y = $('col').scrollTop;
  if (b.id === 'more') { colMax += 100; drawCol() } else if (d.stp) flipStep(d.stp); else if (d.stw) flipStep(d.stw, 'want'); else if (d.cid) return open(d.cid); else if (d.set) return openCol(d.set); else if (d.sp) openPlace(d.sp); else if (d.p) flipSpot(d.p, 'been', true); else if (d.pw) flipSpot(d.pw, 'want');
  $('col').scrollTop = y;
};
$('cq').oninput = () => { colMax = 60; drawCol(); $('col').scrollTop = 0 };
$('cf').onclick = e => { if (e.target.dataset.f) { colF = e.target.dataset.f; colMax = 60; drawCol(); $('col').scrollTop = 0 } };
$('ck').onclick = e => { if (e.target.dataset.k) { colK = e.target.dataset.k; colMax = 60; drawCol(); $('col').scrollTop = 0 } };
$('co').onclick = goBack;
document.querySelectorAll('.fb').forEach(b => b.onclick = () => b.setAttribute('aria-expanded', b.closest('.full').classList.toggle('filters')));
// Place sheet: years and, for shared sites, the country you saw it in
let pSel = null;
// {id: [summary, article, [photo, page, author, licence]]}
let info = null;
const WHY = {1: 'A masterpiece of human creativity', 2: 'Shows how ideas passed between peoples and times', 3: 'Rare proof of a culture or civilisation', 4: 'An outstanding building, city or landscape of its time', 5: 'A traditional way of living on the land or sea', 6: 'Tied to great events, beliefs or works of art', 7: 'Exceptional natural beauty', 8: 'Shows a key stage of Earth’s history', 9: 'Shows nature at work, in water or on land', 0: 'A vital home for wildlife and rare species'};
const ROMAN = {1: 'i', 2: 'ii', 3: 'iii', 4: 'iv', 5: 'v', 6: 'vi', 7: 'vii', 8: 'viii', 9: 'ix', 0: 'x'};
const pics = () => !native || native.photoSize ? pref('pics') || 'ask' : '';
const readInfo = () => info ??= fetch('data/info.json').then(r => r.json()).catch(() => { info = null; return {} });
// A link, since the app's own open() takes the place of the browser's
const web = url => native?.openPage ? native.openPage(url) : Object.assign(document.createElement('a'), {href: url, target: '_blank', rel: 'noopener'}).click();
async function drawInfo() {
  const p = spotBy[pSel], all = await readInfo(); if (!p || p !== spotBy[pSel]) return;
  const [text = '', title, shot] = all[pSel] || [], on = pics(), key = [pSel, on].join();
  $('qD').textContent = text; $('qD').hidden = !text;
  const box = $('qP');
  if (box.dataset.k !== key) {
    box.dataset.k = key; box.hidden = !shot || !['on', 'ask'].includes(on); box.className = on; box.innerHTML = '';
    if (!box.hidden && on === 'ask') box.innerHTML = '<p>Show photos of places? They load from Wikimedia and need internet.</p><div class="acts"><button class="btn alt" data-pics="off">No thanks</button><button class="btn" data-pics="on">Show photos</button></div>';
    else if (!box.hidden) showShot(shot[0], p[1]);
  }
  const seenOn = shot && on === 'on';
  $('qA').innerHTML = (seenOn ? `<button data-url="https://commons.wikimedia.org/wiki/File:${esc(encodeURIComponent(shot[1].replace(/ /g, '_')))}">Photo: ${esc(shot[2])}, ${esc(shot[3])}, Wikimedia Commons</button>` : '') + (text && title ? `<button data-url="https://en.wikipedia.org/wiki/${esc(encodeURIComponent(title.replace(/ /g, '_')))}">Summary: Wikipedia, “${esc(title)}”, shortened, CC BY-SA 4.0</button>` : '');
}
function showShot(path, name) {
  const i = new Image(), box = $('qP'); i.alt = name; i.onload = () => i.classList.add('in');
  i.onerror = () => { if (i.parentNode) box.innerHTML = '<p>The photo did not load. Check your internet.</p><button class="btn alt" data-again="1">Try again</button>' };
  i.referrerPolicy = 'no-referrer'; i.src = (native ? 'photo/' : 'https://upload.wikimedia.org/wikipedia/') + path; box.replaceChildren(i);
}
$('qP').onclick = e => { const d = e.target.dataset; if (d.pics) setPics(d.pics); if (d.again) { $('qP').dataset.k = ''; drawInfo() } };
$('qA').onclick = e => { const u = e.target.closest('[data-url]')?.dataset.url; if (u) web(u) };
function setPics(v) { pref('pics', v); drawPics(); if (pSel && !isCity()) drawInfo() }
function drawPics() {
  press('rnS', 'v', pref('renders') === 'on' ? 'on' : 'off');
  const on = pics(); $('phC').hidden = !on; if (!on) return; press('phS', 'v', on === 'on' ? 'on' : 'off');
  const mb = native ? native.photoSize() / 1e6 : 0; $('phX').hidden = !mb; $('phX').textContent = `Clear saved photos (${mb < 1 ? 'under 1' : Math.round(mb)} MB)`;
}
$('phS').onclick = e => { if (e.target.dataset.v) setPics(e.target.dataset.v) };
$('rnS').onclick = e => { const v = e.target.dataset.v; if (v) { pref('renders', v); drawPics() } };
$('phX').onclick = () => { native.clearPhotos(); drawPics(); toast('Saved photos cleared') };
function openPlace(id) { pSel = id; $('qyI').value = ''; $('psh').hidden = false; $('psh').scrollTop = 0; drawPlace() }
function closePlace() { pSel = null; fromCity = 0; $('psh').hidden = true; $('qP').dataset.k = '' }
// A city's page uses the same sheet. A place opened from it goes back to it
let cSel = 0, cMon = 0, fromCity = 0;
const isCity = () => typeof pSel === 'number', goneBack = () => { const c = fromCity; closePlace(); if (c) openCity(c) };
function openCity(id) { flushNote(); if (cSel !== id || $('psh').hidden) cMon = new Date().getMonth(); cSel = pSel = id; $('psh').hidden = false; $('psh').scrollTop = 0; $('qP').dataset.k = ''; drawPlace() }
const far = (a, b) => d3.geoDistance(a, b) * 6371;
function drawCity() {
  const t = cityBy[pSel], land = byId[vis(t[2])] || byId[t[2]], on = towns.includes(pSel), at = [t[3], t[4]], near = X.filter(p => p[0][0] === 'u' && !GONE.includes(p[0])).map(p => [far(at, [p[3], p[4]]), p]).filter(a => a[0] <= 75).sort((a, b) => a[0] - b[0]).slice(0, 4);
  for (const k of ['qP', 'qO', 'qD', 'qU', 'qyW', 'qcW']) $(k).hidden = true; $('qA').innerHTML = ''; $('qC').hidden = false;
  $('qF').innerHTML = medalOf(land.id); $('qN').textContent = t[1]; $('qS').textContent = [t[5], land.name].filter(Boolean).join(', '); press('qst', 's', on ? 'been' : ''); $('qst').children[1].hidden = true;
  const went = TR.at(pSel);
  $('qC').innerHTML = City.html(pSel, {month: cMon, lat: t[4], hot: Units.hot(),
    near: near.length ? near.map(([d, p]) => `<div class="tvr ${seen.includes(p[0]) ? 'been' : ''}"><button class="go" data-sp="${p[0]}"><span><u>${esc(p[1])}</u><small>${d < 3 ? 'In the city' : `About ${Units.far(d, n => n < 10 ? Math.max(1, Math.round(n)) : Math.round(n / 5) * 5)} away`}</small></span></button><button class="tick" data-p="${p[0]}" aria-pressed="${seen.includes(p[0])}" aria-label="Been to ${esc(p[1])}"><i></i></button></div>`).join('') : '',
    trips: went.map(([id, n]) => `<button class="cland" data-trip="${esc(id)}"><span><strong>${esc(n)}</strong></span><span class="chev" aria-hidden="true">›</span></button>`).join(''),
    land: `<button class="tv cland" data-land="${land.id}"><span class="fl">${medalOf(land.id)}</span><span><strong>${esc(land.name)}</strong><small>Food, phrases, plugs and tipping</small></span><span class="chev" aria-hidden="true">›</span></button>`});
}
$('qC').onclick = e => {
  const d = e.target.closest('button')?.dataset; if (!d) return;
  if (d.mo) { cMon = +d.mo; drawPlace(); $('qC').querySelector(`[data-mo="${d.mo}"]`).focus({preventScroll: true}) } else if (d.sp) { const c = pSel; openPlace(d.sp); fromCity = c } else if (d.p) flipSpot(d.p, 'been', true);
  else if (d.land) { closePlace(); open(d.land, true) } else if (d.trip) { closePlace(); close(); LAYERS.forEach(k => $(k).hidden = true); page = ''; show('trips'); TR.open(d.trip) } else if ('src' in d) { closePlace(); close(); openOpt('src') }
};
const spotSt = id => seen.includes(id) ? 'been' : wish.includes(id) ? 'want' : '';
function drawPlace() {
  if (!pSel || $('psh').hidden) return; if (isCity()) return drawCity(); $('qC').hidden = true; $('qst').children[1].hidden = false;
  const p = spotBy[pSel], s = spotSt(pSel), L = log[pSel] || {};
  $('qF').innerHTML = pin(p); $('qN').textContent = p[1]; $('qS').textContent = [kinds(p), where(p)].filter(Boolean).join(', '); $('qO').hidden = !p[10]; $('qO').textContent = p[10] ? 'UNESCO site: ' + p[10] : ''; drawInfo();
  $('qU').hidden = !p[7]; if (p[7]) $('qU').innerHTML = `<h3>Why UNESCO listed it</h3><ul>${[...p[7]].map(k => `<li>${WHY[k]} (${ROMAN[k]})</li>`).join('')}</ul><p>World Heritage since ${p[8]}</p>`;
  press('qst', 's', s); $('qyW').hidden = !s || GONE.includes(pSel); $('qyL').textContent = s === 'want' ? 'Planned for' : 'Years';
  $('qyC').innerHTML = (L.y || []).map(y => `<button data-y="${+y}" aria-label="Remove ${+y}">${+y} ×</button>`).join('');
  $('qcW').hidden = s !== 'been' || p.c.length < 2 || ['adrake', 'a60', 'acircle', 'rpole'].includes(pSel);
  $('qcC').innerHTML = p.c.map(c => `<button data-c="${c}" aria-pressed="${L.c === c}">${medalOf(c)} ${esc(byId[c].name)}</button>`).join('');
}
const setLog = (id, e) => { if (blocked()) return; if (e.y?.length || e.c) log[id] = e; else delete log[id]; save(); render(); drawPlace() };
$('qX').onclick = goneBack;
$('qst').onclick = e => { const s = e.target.dataset.s, cur = spotSt(pSel); if (isCity()) { if (s !== undefined && (s === 'been') !== towns.includes(pSel)) flipCity(pSel); return } if (s !== undefined && s !== cur) flipSpot(pSel, s || cur, true) };
$('qyF').onsubmit = e => { e.preventDefault(); const y = +$('qyI').value, L = log[pSel] || {}; if (!(y >= 1900 && y <= 2100)) return toast('Enter a year between 1900 and 2100.');
  const plan = spotSt(pSel) === 'want'; if (plan ? y < thisYear() : y > thisYear()) return toast(plan ? 'That year has passed. Pick this year or later.' : 'That year has not come yet. Mark it as Want to go to plan it.');
  setLog(pSel, {...L, y: [...new Set([...(L.y || []), y])].sort()}); $('qyI').value = '' };
$('qyC').onclick = e => { const y = +e.target.dataset.y, L = log[pSel]; if (y) setLog(pSel, {...L, y: L.y.filter(v => v !== y)}) };
$('qcC').onclick = e => { const c = e.target.closest('button')?.dataset.c; if (!c) return; const L = log[pSel] || {}, off = L.c === c, add = !off && st(c) !== 'been';
  const go = () => { if (add && !blocked()) places[c] = visited(c); setLog(pSel, {...L, c: off ? undefined : c}); if (add) toast(`${byId[c].name} marked as been`) }; add ? endPlan(c, 'this visit', go) : go() };
$('rB').onclick = () => { const id = sel; mark(); close(); id === 'AQ' ? openCol('south') : openCol('unesco', id) };
function colHome() {
  const card = (attr, name, sub, by, v, of) => `<button class="card next" ${attr}>${medal(v, of || 1, of && v >= of ? '✓' : v)}<span><strong>${esc(name)}</strong><span class="sub">${esc(sub)}<br>Source: ${esc(by)}</span>${bar(v, of || 1)}<small>${v} of ${of.toLocaleString('en')}</small></span></button>`;
  const fame = [...X].sort((a, b) => b[6] - a[6]).filter(p => !AT[p[0]] && p[0] !== 'u286' && !seen.includes(p[0]));
  const few = (ps, n, per) => { const k = {}; return ps.filter(p => (k[p.c[0]] = (k[p.c[0]] || 0) + 1) <= per).slice(0, n) };
  const Y = new Date().getFullYear(), soon = C.filter(c => st(c.id) === 'want' && planYear(c) >= Y && planYear(c) < Infinity), first = Math.min(...soon.map(planYear)), trip = soon.filter(c => planYear(c) <= Math.max(first, Y + 1)).map(c => c.id);
  const next = few(fame.filter(p => p.c.some(c => trip.includes(c))), 6, 2);
  const group = (t, sub, ps) => ps.length ? `<div class="card"><h2>${t}</h2><p class="sub">${sub}</p><div class="spots">${HEAD}${ps.map(p => spotRow(p, where(p), pin(p))).join('')}</div></div>` : '';
  const full = SHOWN.filter(v => progress(v)[0] === progress(v)[1]).length;
  return `<div class="two"><div class="card"><b class="fig">${seen.length}</b><span>${seen.length === 1 ? 'place' : 'places'} been</span></div><div class="card"><b class="fig">${full}</b><span>of ${SHOWN.length} sets complete</span></div></div>`
    + SHOWN.map(v => card(`data-s="${v.id}"`, v.name, v.sub, v.by, ...progress(v))).join('')
    + group('For your next trips', 'Worth a look where you plan to go.', next);
}
// Add places
const row = (cls, on, go, tick, fl, name, sub, label = name, want = '') => `<div class="row ${cls}${want && ' duo2'}"><button class="go" ${go}><span class="fl">${fl}</span><span>${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button><button class="tick" ${tick} aria-pressed="${on}" aria-label="Been to ${esc(label)}"><i></i></button>${want === '-' ? '<span></span>' : want && `<button class="tick w" ${want} aria-pressed="${cls === 'want'}" aria-label="Want to go to ${esc(label)}"><i></i></button>`}</div>`;
let sort = pref('sort') === 'az' ? 'az' : 'cont';
let step = 0; // open badge level
let addOnly = null; // limits the list to one badge's countries
function openAdd(k, country = '', q = '', only = null) { setTimeout(() => roomy.matches && matchMedia('(pointer:fine)').matches && !$('add').hidden && $('sheet').hidden && $('q').focus()); mark(); front('add'); addOnly = only; cityMax = 60; landPick = false; kind = k; cityIn = country; filt = 'all'; $('q').value = q; $('add').hidden = false; $('add').scrollTop = 0; drawList() }
// Headings pin just below the search box and filters
new ResizeObserver(([e]) => $('rows').style.setProperty('--h', e.target.offsetHeight - 1 + 'px')).observe($('add').querySelector('.tools'));
// Cities and places start with a country: the ones you have been to as a list, every other in the box at the top
const POOL = {t: () => T, p: () => X.filter(p => !GONE.includes(p[0]))};
let landPick = false; // the list of every country is open
const landCount = () => { const n = {}, got = {}; for (const t of POOL[kind]()) for (const c of kind === 't' ? [t.c] : t.c) { n[c] = (n[c] || 0) + 1; if ((kind === 't' ? towns : seen).includes(t[0])) got[c] = (got[c] || 0) + 1 } return [n, got] };
function landRows(q = '') {
  const [n, got] = landCount(), say = kind === 't' ? ['city', 'cities'] : ['place', 'places'], ids = Object.keys(n).filter(c => !q || byId[c].p.includes(q)).sort((a, b) => inOrder(byId[a].name, byId[b].name)), mine = c => st(c) === 'been' || got[c];
  const part = (name, l) => l.length ? `<h3><span>${name}</span></h3>` + l.map(c => `<button class="tk land ${st(c) === 'been' ? 'been' : ''}" data-g="${c}"><span class="fl">${medalOf(c)}</span><span>${esc(byId[c].name)}<small>${got[c] ? got[c] + ' of ' : ''}${pl(n[c], ...say)}</small></span>${landPick && st(c) === 'been' ? '<span class="tick" role="img" aria-label="Been"><i></i></span>' : '<span class="tick" aria-hidden="true">›</span>'}</button>`).join('') : '';
  const been = part('Countries you’ve been to', ids.filter(mine)); if (!landPick && !been) return false;
  $('rows').innerHTML = landPick ? been + part('Other countries', ids.filter(c => !mine(c))) || '<p class="none">No country matches.</p>' : been + '<p class="none">For another country, pick it at the top.</p>'; return true;
}
// A plain drop-down of every country: the ones you have been to first
$('landS').onchange = () => { openAdd(kind, $('landS').value); $('landS').focus({preventScroll: true}) };
function landSelect() {
  const [n, got] = landCount(), say = kind === 't' ? ['city', 'cities'] : ['place', 'places'], ids = Object.keys(n).sort((a, b) => inOrder(byId[a].name, byId[b].name)), mine = c => st(c) === 'been' || got[c];
  const opt = c => `<option value="${c}">${esc(byId[c].name)} (${got[c] ? got[c] + ' of ' : ''}${pl(n[c], ...say)})</option>`, b = ids.filter(mine), o = ids.filter(c => !mine(c));
  $('landS').innerHTML = '<option value="">All countries</option>' + (b.length ? `<optgroup label="Countries you’ve been to">${b.map(opt).join('')}</optgroup>` : '') + `<optgroup label="${b.length ? 'Other countries' : 'Countries'}">${o.map(opt).join('')}</optgroup>`; $('landS').value = cityIn || '';
}
let citySort = 'big'; // a country's cities: largest first, or A to Z
const ICE = 'Antarctica, not counted as a country';
function drawList() {
  if ($('add').hidden) return;
  press('kind', 'k', kind); press('filt', 'f', filt); press('sort', 'o', sort); $('filt').hidden = $('sort').hidden = kind !== 'c'; $('filt').classList.toggle('used', filt !== 'all'); $('add').querySelector('.fb').hidden = kind !== 'c';
  $('landB').hidden = kind === 'c'; $('landB').firstElementChild.innerHTML = cityIn ? `${medalOf(cityIn)} ${esc(byId[cityIn].name)}` : 'Pick a country'; if (kind !== 'c' && document.activeElement !== $('landS')) landSelect();
  const q = plain($('q').value.trim()); if (landPick) { $('q').placeholder = 'Search countries'; return void landRows(q) }
  if (kind === 't') {
    $('q').placeholder = cityIn ? `Search cities in ${byId[cityIn].name}` : `Search ${T.length.toLocaleString('en')} cities`;
    const pool = T.filter(t => (!cityIn || t.c === cityIn) && (!q || t.p.includes(q)));
    if (q) pool.sort((a, b) => b.p.startsWith(q) - a.p.startsWith(q));
    const mine = q ? [] : pool.filter(t => towns.includes(t[0])), rest = q ? pool : pool.filter(t => !towns.includes(t[0]) && (cityIn || st(t.c) === 'been'));
    const line = t => row(towns.includes(t[0]) ? 'been' : '', towns.includes(t[0]), `data-ci="${t[0]}"`, `data-c="${t[0]}"`, medalOf(t.c), t[1], [t[5], !cityIn && byId[t.c].name].filter(Boolean).join(', '), cityName(t[0]));
    if (!q && !cityIn && landRows()) return;
    if (cityIn && !q && citySort === 'az') rest.sort((a, b) => inOrder(a[1], b[1]));
    $('rows').innerHTML = (mine.length ? `<h3><span>Your cities</span><span>${mine.length}</span></h3>` + mine.map(line).join('') : '')
      + (rest.length ? `<h3><span>${q ? 'Matches' : cityIn ? (citySort === 'az' ? 'Cities, A to Z' : 'Largest cities') : 'Largest cities in countries you’ve been to'}</span>${cityIn && !q ? `<span class="srt">${[['big', 'Largest'], ['az', 'A to Z']].map(([k, w]) => `<button data-cs="${k}" aria-pressed="${citySort === k}">${w}</button>`).join('')}</span>` : ''}</h3>` + rest.slice(0, cityMax).map(line).join('') + (rest.length > cityMax ? `<button class="btn alt more" data-more="1">Show more (${(rest.length - cityMax).toLocaleString('en')} left)</button>` : '') : '')
      || `<p class="none">${q ? 'No city matches. Smaller towns are not on the list, so try the nearest larger one.' : 'Pick a country, or search for a city.'}</p>`;
    return;
  }
  if (kind === 'p') {
    $('q').placeholder = cityIn ? `Search places in ${byId[cityIn].name}` : `Search ${X.length.toLocaleString('en')} places`; if (!q && !cityIn && landRows()) return;
    const list = POOL.p().filter(p => (!cityIn || p.c.includes(cityIn)) && (q ? p.p.includes(q) : cityIn || !seen.includes(p[0]))).sort((a, b) => b[6] - a[6]), ps = list.slice(0, cityMax);
    $('rows').innerHTML = ps.length ? `<h3 class="duo2"><span>${q ? 'Matches' : 'Most famous'}</span><span>Been</span><span>Want</span></h3>` + ps.map(p => spotRow(p, where(p), pin(p))).join('') + (list.length > cityMax ? `<button class="btn alt more" data-more="1">Show more (${(list.length - cityMax).toLocaleString('en')} left)</button>` : '') : `<p class="none">${cityIn ? `No place in ${esc(byId[cityIn].name)} matches.` : 'No place matches. Try its country instead.'}</p>`;
    return;
  }
  const un = goal.c !== 'all', set = countSet(); let pool = addOnly ? C.filter(c => addOnly.includes(c.id)) : un ? C.filter(c => set.includes(c) || PARTS.includes(c.id)) : C; if (ukOnly() && !addOnly && !pool.includes(byId.GB)) pool = [...pool, byId.GB];
  $('q').placeholder = addOnly ? `Search the ${pool.length} tiny countries` : totals() ? `Search ${set.length} ${un ? 'UN countries' : 'countries'}` : 'Search countries';
  const one = /^[a-z]$/.test(q);
  const hit = c => (!q || (one ? c.p.startsWith(q) : (c.p + ' ' + plain(c.cap) + (PARTS.includes(c.id) ? ' united kingdom' : '')).includes(q) || c.id.toLowerCase() === q)) && (filt === 'all' || (filt === 'not' ? !st(c.id) : st(c.id) === filt));
  const groups = sort === 'az' ? [[addOnly ? 'Tiny countries' : un ? 'UN countries' : 'All countries', [...pool].sort((a, b) => inOrder(a.name, b.name))]] : CONTS.map(k => [k, pool.filter(c => c.cont === k)]);
  if (un && !addOnly) groups.push([ICE, [byId.AQ]]); // always there to tick
  if (un && !addOnly && (q || filt === 'been' || filt === 'want')) groups.push(['Not in the UN count', C.filter(c => !pool.includes(c) && c.id !== 'AQ')]);
  $('rows').innerHTML = groups.map(([k, all]) => {
    const cs = all.filter(hit); if (!cs.length) return '';
    return `<h3 class="duo2"><span>${k}${k === ICE || !totals() ? '' : `, ${all.filter(c => st(c.id) === 'been').length} been`}</span><span>Been</span><span>Want</span></h3>` + cs.map(c => { const s = st(c.id); return row(s, s === 'been', `data-id="${c.id}"`, `data-t="${c.id}"`, medalOf(c.id), c.name, s && (rec(c.id).y || []).join(', '), c.name, `data-want="${c.id}"`) }).join('');
  }).join('') || '<p class="none">No countries match. Clear the search or pick another filter.</p>';
}
$('rows').onclick = e => {
  const land = e.target.closest('[data-g]')?.dataset.g; if (land) { if (landPick) trail.pop(); openAdd(kind, land); return $('landS').focus({preventScroll: true}) }
  const cs = e.target.closest('[data-cs]')?.dataset.cs; if (cs) { citySort = cs; drawList(); return }
  if (e.target.dataset.more) { const y = $('add').scrollTop; cityMax += 200; drawList(); $('add').scrollTop = y; return }
  const c = e.target.closest('[data-c]'), g = e.target.closest('[data-id]'), t = e.target.closest('[data-t]'), w = e.target.closest('[data-want]')?.dataset.want, y = $('add').scrollTop;
  const d = e.target.closest('button')?.dataset || {}; if (d.ci) openCity(+d.ci); if (d.sp) openPlace(d.sp); if (d.p) flipSpot(d.p, 'been', true); if (d.pw) flipSpot(d.pw, 'want');
  if (c) flipCity(+c.dataset.c); if (g) open(g.dataset.id, true); if (t) { const id = t.dataset.t; setStatus(id, st(id) === 'been' ? '' : 'been') } if (w) setStatus(w, st(w) === 'want' ? '' : 'want');
  $('add').scrollTop = y;
};
$('q').oninput = () => { cityMax = 60; drawList(); $('add').scrollTop = 0 };
$('filt').onclick = e => { if (e.target.dataset.f) { filt = e.target.dataset.f; drawList(); $('add').scrollTop = 0 } };
$('sort').onclick = e => { const o = e.target.dataset.o; if (o) { sort = o; pref('sort', o); drawList(); $('add').scrollTop = 0 } };
$('kind').onclick = e => { if (e.target.dataset.k) { kind = e.target.dataset.k; if (kind === 'c') cityIn = ''; if (landPick) { landPick = false; trail.pop() } $('q').value = ''; cityMax = 60; drawList(); $('add').scrollTop = 0 } };
$('plus').onclick = () => { close(); if (view === 'trips') return TR.add(); openAdd(view !== 'home' ? 'c' : {cities: 't', collections: 'p'}[tab] || 'c') };
$('aX').onclick = goBack;

// Home
const pl = (n, w, ws) => `${n} ${n === 1 ? w : ws}`;
const bar = (v, of, plan = 0) => `<span class="bar"><i style="width:${Math.min(100, v / of * 100)}%"></i><u style="width:${Math.max(0, Math.min(100 - v / of * 100, plan / of * 100))}%"></u></span>`;
const item = (attr, fl, name, sub, end = '', more = '') => `<button class="item${more}" ${attr}><span class="fl">${fl}</span><span>${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span>${end}</span></button>`;
// Antarctica is no country, so it has no number unless territories count
const counted = k => totals() && (k !== 'Antarctica' || goal.c === 'all');
const medal = (v, of, text) => `<span class="md" style="--p:${Math.min(100, v / of * 100)};width:52px;height:52px"><i style="width:40px;height:40px;font-size:15px;color:var(--ink)">${text}</i></span>`;
function drawHome() {
  press('tabs', 't', tab);
  const set = countSet(), n = beenIn(set).length, all = beenIn(C);
  let h = '';
  if (tab === 'countries') {
    const next = n < goal.n ? goal.n : (Math.floor(n / 25) + 1) * 25, want = C.filter(c => st(c.id) === 'want').sort((a, b) => planYear(a) - planYear(b));
    if (!all.length) h = `<div class="card empty"><h2>Where have you been?</h2><p>Tap a country on the map, or pick from the list.</p><button class="btn" data-go="add">Add countries</button></div>`;
    if (totals()) {
      h += `<div class="two"><button class="card" data-go="add"><b class="fig">${n}</b><span>of ${set.length} countries</span></button><button class="card" data-go="you"><b class="fig">${percent(n, set.length)}%</b><span>of the world</span>${bar(n, set.length)}</button></div>`;
      if (n < set.length && next <= set.length) h += `<button class="card next" data-go="you">${medal(n, next, next)}<span><strong>${next - n} to go until ${next} countries</strong>${bar(n, next)}</span></button>`;
      h += '<button class="card next" id="hTot" data-go="you"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V11M12 20V4M19 20v-6"/></svg><span><strong>My totals</strong><span class="sub">Your goal, years and continents</span></span></button>';
      h += '<button class="card next" data-go="passport"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 13c1-3-1-4-1-6a4 4 0 0 1 8 0c0 2-2 3-1 6M5 13h14v4H5zM5 21h14"/></svg><span><strong>My passport</strong><span class="sub">Turn the pages of your stamps</span></span></button>';
    } else {
      // Without totals: the latest trip and the countries visited most
      const t = TR.latest(), best = Medals.has('FR') ? all.filter(c => knows(c.id) > 0).sort((a, b) => knows(b.id) - knows(a.id) || visits(b.id) - visits(a.id) || inOrder(a.name, b.name)).slice(0, 3) : [];
      if (t) h += `<button class="card next" data-trip="${esc(t[0])}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H16a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h7.5"/></svg><span><strong>${esc(t[1])}</strong><span class="sub">Your latest trip${t[2] ? ', ' + esc(t[2]) : ''}</span></span></button>`;
      if (best.length) h += `<div class="card"><div class="ch"><h2>Countries you know best</h2></div><div class="mdls">${best.map(c => `<button data-id="${c.id}">${Medals.full(c.id, knows(c.id), KNOW[knows(c.id)][1])}<span>${esc(c.name)}</span></button>`).join('')}</div></div>`;
    }
    const groups = CONTS.map(k => [k, all.filter(c => c.cont === k)]).filter(g => g[1].length);
    if (all.length) h += `<div id="jump">${groups.map(([k, cs]) => `<button data-j="${k}">${k}${counted(k) ? `<b>${cs.length}</b>` : ''}</button>`).join('')}${want.length ? `<button data-j="want">Want to go${totals() ? `<b>${want.length}</b>` : ''}</button>` : ''}</div>`;
    if (ukOnly()) h += `<div class="card empty"><h2>Which UK nations have you been to?</h2><p>Your UK visit still counts. Pick the nations and it moves to them, with its years and note.</p><button class="btn" data-go="uk">Choose nations</button></div>`;
    h += groups.map(([k, cs]) => `<div class="card" data-g="${k}"><div class="ch"><h2>${k}</h2><span>${counted(k) ? pl(cs.length, 'country', 'countries') : ''}</span></div>${cs.map(c => item(`data-id="${c.id}"`, medalOf(c.id), c.name, '', (rec(c.id).y || []).slice(-1)[0] || '', ' medals')).join('')}</div>`).join('');
    if (want.length) h += `<div class="card" data-g="want"><div class="ch"><h2>Want to go</h2><span>${totals() ? pl(want.length, 'country', 'countries') : ''}</span></div>${want.map(c => item(`data-id="${c.id}"`, medalOf(c.id), c.name, '', planYear(c) < Infinity ? planYear(c) : '', ' medals')).join('')}</div>`;
  } else if (tab === 'collections') h = colHome();
  else {
    const cs = all.map(c => [c, towns.filter(t => cityBy[t].c === c.id)]).filter(g => g[1].length);
    h = `<div class="two"><div class="card"><b class="fig">${towns.length}</b><span>${towns.length === 1 ? 'city' : 'cities'}</span></div><div class="card"><b class="fig">${cs.length}</b><span>${cs.length === 1 ? 'country' : 'countries'}</span></div></div>`
      + (cs.length ? cs.sort((a, b) => b[1].length - a[1].length).map(([c, ts]) => `<div class="card"><div class="ch"><h2>${esc(c.name)}</h2><span>${pl(ts.length, 'city', 'cities')}</span></div>${ts.map(t => item(`data-id="${c.id}" data-c="${t}"`, medalOf(c.id), cityBy[t][1], cityBy[t][5])).join('')}</div>`).join('')
        : `<div class="card empty"><h2>No cities yet</h2><p>Add the cities you have been to and they appear as pins.</p></div>`)
      + `<div class="card empty" style="padding:14px"><button class="btn" data-go="city">Add a city</button></div>`;
  }
  $('hb').innerHTML = h;
}
function setTab(t) { tab = t; drawHome(); draw(); $('home').scrollTop = 0; keepPlace() }
$('tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) setTab(b.dataset.t) };
$('hb').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.trip) { mark(); show('trips'); TR.open(d.trip) } else if (d.go === 'add') openAdd('c'); else if (d.go === 'uk') openAdd('c', '', 'united kingdom'); else if (d.go === 'city') openAdd('t'); else if (d.go === 'passport') openStamps(); else if (d.go) show(d.go);
  else if (d.j) $('hb').querySelector(`[data-g="${d.j}"]`).scrollIntoView({behavior: calm ? 'auto' : 'smooth'});
  else if (d.s) openCol(d.s); else if (d.sp) openPlace(d.sp); else if (d.p) flipSpot(d.p, 'been', true); else if (d.pw) flipSpot(d.pw, 'want'); else if (d.c) { openCity(+d.c); flyTo(cityBy[d.c].slice(3, 5)) } else if (d.id) { open(d.id); flyTo(d.c ? cityBy[d.c].slice(3, 5) : byId[d.id].ll) }
};

// Passport booklet
const PER = 6;
let leaf = 0, leaves = [], turning = 0;
function openStamps() { mark(); front('stm'); $('sq').value = ''; leaf = 0; $('stm').hidden = false; $('stm').scrollTop = 0; drawStamps() }
// Plain cover in the colour family the country uses, no national emblem
const RED = 'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK CH NO IS TR CN JP RU BY RS ME MK AL BA MD GE AM KR CO PE BO BT KH MM LA VN',
  GREEN = 'SA PK BD MA DZ EG NG SN ML NE BF MR SD LY IR IQ JO SY LB YE OM AE QA KW BH ID MY BN BI KE ET CI GH TN',
  BLACK = 'NZ BW AO ZM MW', COVER_INK = {red: '#5a1a22', green: '#1d3b2a', black: '#1b1d22', blue: '#1b2a4a'};
const coverInk = id => COVER_INK[!id ? 'blue' : RED.includes(id) ? 'red' : GREEN.includes(id) ? 'green' : BLACK.includes(id) ? 'black' : 'blue'];
const cover = () => { const h = byId[opts.home]; return `<div class="plain" style="background:${coverInk(h?.id || '')}"><span>${h ? esc(h.name.toUpperCase()) : 'MY TRAVELS'}</span><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="22"/><path d="M10 32h44M32 10c-15 14-15 30 0 44M32 10c15 14 15 30 0 44M14 21h36M14 43h36"/></svg><b>PASSPORT</b><svg class="chip" viewBox="0 0 40 24"><rect x="1" y="1" width="38" height="22"/><circle cx="20" cy="12" r="6"/><path d="M1 12h13M26 12h13"/></svg></div>` };
function drawStamps() {
  if ($('stm').hidden) return;
  const been = beenIn(C).sort((a, b) => firstYear(a) - firstYear(b)), q = plain($('sq').value.trim());
  $('sc').textContent = pl(been.length, 'stamp', 'stamps'); $('bk').hidden = $('bn').hidden = !!q; $('sg').hidden = !q;
  if (q) {
    const tile = c => { const on = st(c.id) === 'been'; return `<button class="stp ${on ? '' : 'off'}" data-id="${c.id}" aria-label="${esc(c.name)}, ${on ? 'open' : 'add this stamp'}">${stamp(c)}<span>${on ? 'In your passport' : 'Tap to add'}</span></button>` };
    const hit = C.filter(c => c.p.includes(q) || c.id.toLowerCase() === q).sort((a, b) => b.p.startsWith(q) - a.p.startsWith(q)).slice(0, 40);
    $('sg').innerHTML = hit.length ? `<div class="stps">${hit.map(tile).join('')}</div>` : '<p class="none">No country matches.</p>'; return;
  }
  leaves = [`<div class="pg cov">${cover()}</div>`];
  for (let i = 0; i < Math.max(1, been.length); i += PER) leaves.push(`<div class="pg"><div class="vis"><span>VISAS</span><span>${leaves.length}</span></div>${been.length ? been.slice(i, i + PER).map(c => `<button data-id="${c.id}" aria-label="${esc(c.name)}">${stamp(c)}</button>`).join('') : '<p class="none">No stamps yet. Search for a country above to add its stamp.</p>'}</div>`);
  leaf = Math.min(leaf, leaves.length - 1); if (pair() && leaf && leaf % 2 === 0) leaf--; turning = 0; $('bk').innerHTML = spread(leaf); pageNo();
}
// With room for it, the passport lies open with two pages, and its spine sits where the phone folds
const pair = () => innerWidth >= 600 && innerHeight > 520 && lay.name !== 'table', half = (h, c) => `<div class="half ${c}">${h}</div>`, BLANK = '<div class="pg"></div>';
const spread = n => { $('bk').classList.toggle('pair', pair()); $('bk').classList.toggle('shut', !n); return !pair() ? leaves[n] : n ? half(leaves[n], 'l') + half(leaves[n + 1] || BLANK, 'r') : half(leaves[0], 'r') };
const pageNo = () => { const n = leaves.length - 1, two = pair() && leaf && leaf < n; $('bp').textContent = !leaf ? 'Cover' : two ? `Pages ${leaf} and ${leaf + 1} of ${n}` : `Page ${leaf} of ${n}`; $('bL').disabled = !leaf; $('bR').disabled = leaf + (two ? 1 : 0) >= n };
function turnLeaf(by) {
  const two = pair(), to = !two ? leaf + by : by > 0 ? (leaf ? leaf + 2 : 1) : leaf === 1 ? 0 : leaf - 2; if (turning || to < 0 || !leaves[to]) return;
  const old = leaf; leaf = to; pageNo(); if (calm) { $('bk').innerHTML = spread(to); return }
  if (two) { // one sheet of paper turns over the spine, with a page on each side
    const a = Math.min(old, to), b = Math.max(old, to); turning = 1; spread(to);
    $('bk').innerHTML = (a ? half(leaves[a], 'l') : '') + half(leaves[b + 1] || BLANK, 'r') + `<div class="half r turn ${by < 0 ? 'back' : ''}">${half(a ? leaves[a + 1] : leaves[0], 'r')}${half(leaves[b], 'l')}</div>`;
    $('bk').lastElementChild.onanimationend = () => { if (turning) { turning = 0; $('bk').innerHTML = spread(leaf) } }; return;
  }
  turning = 1; $('bk').innerHTML = leaves[Math.max(old, to)] + leaves[Math.min(old, to)]; // the lower page turns over the other
  const top = $('bk').lastElementChild; top.classList.add('flip'); if (by < 0) top.classList.add('back');
  top.onanimationend = () => { if (turning) { turning = 0; $('bk').innerHTML = leaves[leaf] } };
}
$('bL').onclick = () => turnLeaf(-1); $('bR').onclick = () => turnLeaf(1);
let swipe = null;
$('bk').addEventListener('pointerdown', e => swipe = e.clientX);
$('bk').addEventListener('pointerup', e => { const d = e.clientX - swipe; if (swipe !== null && Math.abs(d) > 40) turnLeaf(d < 0 ? 1 : -1); else if (e.target.closest('.cov')) turnLeaf(1); swipe = null });
$('bk').onclick = e => { const id = e.target.closest('[data-id]')?.dataset.id; if (id && !turning) open(id) };
$('stm').onkeydown = e => { const by = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (by && e.target !== $('sq') && $('sheet').hidden) turnLeaf(by) };
$('sg').onclick = e => { const id = e.target.closest('[data-id]')?.dataset.id; if (!id) return; if (st(id) === 'been') open(id); else { const y = $('stm').scrollTop; setStatus(id, 'been'); $('stm').scrollTop = y } };
$('sq').oninput = () => { drawStamps(); $('stm').scrollTop = 0 };
$('sx').onclick = goBack; $('stb').onclick = openStamps;

// Badges
const SMALL = ['VA', 'MC', 'SM', 'LI', 'AD', 'MT', 'SG', 'MV', 'BH', 'NR', 'TV', 'PW', 'MH', 'KN', 'GD', 'VC', 'BB', 'AG', 'SC', 'LC', 'DM', 'TO', 'KI', 'ST', 'FM'];
// First year a place was seen, Infinity when it has none
const spotYear = id => Math.min(...(log[id]?.y?.length ? log[id].y : [Infinity]));
const spots2 = set => inSet[set].filter(p => seen.includes(p[0]) && !GONE.includes(p[0])).map(p => spotYear(p[0]));
const DISC = 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0', ART = {
  Countries: 'M7 21V4M7 5c4-2 7 2 11 0v8c-4 2-7-2-11 0', Continents: DISC + 'M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18', Cities: 'M3 21h18M5 21V10h5v11M10 21V4h6v17M16 21v-9h4v9M12.500 8h1M12.500 12h1M12.500 16h1',
  'Small wonders': 'M4 10.500a6.500 6.500 0 1 0 13 0a6.500 6.500 0 1 0-13 0M15.500 15.500L21 21M8.500 14V7.500l5 1.800-5 1.900', 'Both halves': DISC + 'M3 12h18M12 9V5.500M10.300 7.200L12 5.500l1.700 1.700M12 15v3.500M10.300 16.800l1.700 1.700 1.700-1.700', 'A to Z': 'M2.500 17l4-10 4 10M4 13.500h5M14 7.500h7l-7 9.500h7',
  'UNESCO World Heritage': SIGHTS.u252, Wildlife: 'M12 12c-3 0-6 3-6 5.500 0 2 1.500 2.500 3 2.500s2-.7 3-.7 1.500.7 3 .7 3-.5 3-2.500c0-2.500-3-5.500-6-5.500zM5 9.500a1.500 2 0 1 0 .1 0M9.500 4.500a1.500 2.200 0 1 0 .1 0M14.500 4.500a1.500 2.200 0 1 0 .1 0M19 9.500a1.500 2 0 1 0 .1 0',
  Nature: ICON.mountain, Architecture: ICON.dome, 'Ancient world': ICON.pyramid, 'Heritage trail': 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14', 'Modern wonders': SIGHTS.wcolosseum, 'Natural wonders': SIGHTS.u672, 'Ancient wonders': SIGHTS.wgiza,
  Antarctica: 'M13 3a3.500 3.500 0 0 0-3.500 3L6.500 7.500l3.200.8C10 10 8 12 8 15.500c0 3.500 2 5.500 5 5.500 3.500 0 5-2.500 5-6 0-4-1.500-5.500-1.500-8.500A3.500 3.500 0 0 0 13 3zM14.500 11c1.800 2 2 4.500.5 7M11 21l-2 1.200M15 21l2 1.200M12.700 6h.1',
  'The Arctic': ICON.ice,
};
// Platinum and titanium. Others are spread evenly. Diamond is the whole set
const HARD = {Cities: [200, 350], 'A to Z': [20, 22], 'UNESCO World Heritage': [200, 350, 500], 'Heritage trail': [50, 100], Wildlife: [50, 100], Nature: [50, 100], Architecture: [50, 150], 'Ancient world': [50, 150]};
const DIAMOND = 6, ASTRO = 7; // astronaut is only for every country or every UNESCO site
function climb(b) {
  const end = b.pool || 500, ranks = b[0] === 'Countries', steps = (ranks ? RANKS.map(r => [r[0], r[2], r[1]]) : b[3].map((n, i) => [n, i + 1])).filter(s => s[0] < end);
  if (steps.length && !ranks) {
    const [n, t] = steps[steps.length - 1], gap = end - n, k = Math.min(5 - t, gap - 1);
    (HARD[b[0]] || [...Array(k)].map((_, i) => n + Math.ceil(gap * (i + 1) / (k + 1)))).forEach((x, i) => x < end && steps.push([x, t + 1 + i]));
  }
  steps.push(ranks || b[0] === 'UNESCO World Heritage' ? [end, ASTRO] : [end, DIAMOND]);
  b[3] = steps.map(s => s[0]); b.t = steps.map(s => s[1]); b.names = steps.map(s => s[2] || TIER[s[1]]);
}
// Polar steps, easiest first. A later step counts the ones it passes
const POLAR = Object.fromEntries(SETS.filter(v => v.steps).map(v => [v.name, v.steps]));
const got = id => seen.includes(id), line = (id, after = () => false) => ({on: () => got(id) || after(), own: () => got(id), year: () => spotYear(id)});
const STEP = {
  rcircle: line('rcircle', () => STEP.site.on() || STEP.r80.on()), r80: line('r80', () => got('rpole')), rpole: line('rpole'),
  site: {name: 'Visited a UNESCO site above it', on: () => inSet.arctic.some(p => got(p[0])), year: () => Math.min(...spots2('arctic'))},
  adrake: line('adrake'), a60: line('a60', () => STEP.foot.on() || STEP.acircle.on()), acircle: line('acircle', () => got('apole')), apole: line('apole'),
  foot: {name: 'Set foot on the continent', on: () => st('AQ') === 'been', year: () => firstYear(byId.AQ)},
};
const stepText = id => id === 'site' ? inSet.arctic.filter(p => got(p[0])).map(p => p[1]).join(', ') || 'Any of six, from Alta to Wrangel Island' : id === 'foot' ? 'Marks Antarctica as been' : STEP[id].on() && !got(id) ? 'Counted with a later step' : AT[id]?.[1] || where(spotBy[id]);
const wanted = id => id === 'foot' ? st('AQ') === 'want' : wish.includes(id);
const flipStep = (id, to = 'been', quiet) => id === 'foot' ? setStatus('AQ', st('AQ') === to ? '' : to) : flipSpot(id, to, quiet);
const stepRow = id => {
  const on = STEP[id].on(), site = id === 'site', later = on && !STEP[id].own?.() && spotBy[id], to = site ? 'data-set="arctic"' : id === 'foot' ? 'data-cid="AQ"' : `data-sp="${id}"`;
  return row(on ? 'been' : wanted(id) ? 'want' : '', on, to, site ? to : later ? 'disabled' : `data-stp="${id}"`, site ? pin(spotBy.u1149) : id === 'foot' ? medalOf('AQ') : pin(spotBy[id]), STEP[id].name || spotBy[id][1], stepText(id), undefined, site || later ? '-' : `data-stw="${id}"`);
};
// Countries on the equator lie in both halves
const EQUATOR = ['BR', 'CD', 'CG', 'CO', 'EC', 'GA', 'GQ', 'ID', 'KE', 'KI', 'MV', 'SO', 'ST', 'UG'], inHalf = (c, k) => EQUATOR.includes(c.id) || c.ll[1] * k > 0;
let ladders = {}, group = '';
function countBadges() {
  const set = countSet(), been = beenIn(set), az = azSet(), L = letters(az), sites = inSet.unesco.filter(p => seen.includes(p[0]));
  const least = (keys, of) => keys.map(k => been0.filter(c => of(c, k))).filter(v => v.length).map(v => v.some(c => firstYear(c) === Infinity) ? Infinity : Math.min(...v.map(firstYear)));
  const been0 = beenIn(C);
  // name, what is counted, the year of each one, levels up to gold
  ladders = {
    Atlas: [['Countries', 'countries', been.map(firstYear), [10, 25, 50]], ['Continents', 'continents', least(CONTS, (c, k) => c.cont === k && (k !== 'Antarctica' || c.id === 'AQ')), [2, 4, 7]], ['Cities', 'cities', towns.map(() => Infinity), [10, 50, 100]], ['Small wonders', 'tiny countries', been.filter(c => SMALL.includes(c.id)).map(firstYear), [1, 5, 10]], ['Both halves', 'hemispheres', least([1, -1], (c, k) => inHalf(c, k)), [2]], ['A to Z', 'letters', least(L.filter(a => a[2] === 'been').map(a => a[0]), (c, k) => az.includes(c) && c.p[0] === k.toLowerCase()), [5, 10, 15]]],
    UNESCO: [['UNESCO World Heritage', 'UNESCO sites', sites.map(p => spotYear(p[0])), [10, 50, 100]], ['Heritage trail', 'countries with a site', [...new Set(sites.map(landOf).filter(Boolean))].map(k => Math.min(...sites.filter(p => landOf(p) === k).map(p => spotYear(p[0])))), [5, 10, 25]], ...CATS.map(([name], i) => [name, 'UNESCO sites', spots2('cat' + i), [1, 10, 25]])],
    Wonders: [['Modern wonders', 'wonders', spots2('modern'), [1, 4, 7]], ['Natural wonders', 'wonders', spots2('natural'), [1, 4, 7]], ['Ancient wonders', 'wonders', spots2('ancient'), [1]]],
    Polar: Object.entries(POLAR).map(([name, ids]) => [name, 'steps', ids.filter(id => STEP[id].on()).map(id => STEP[id].year()), [1, 2, 3, 4]]),
  };
  if (!totals()) { ladders.Atlas = ladders.Atlas.filter(b => !['Countries', 'Continents', 'Small wonders', 'Both halves'].includes(b[0])); ladders.UNESCO = ladders.UNESCO.filter(b => b[0] !== 'Heritage trail') }
  Object.values(ladders).flat().forEach(b => { b.years = b[2].sort((x, y) => x - y); b[2] = b.years.length; b.pool = poolOf(b); climb(b) });
}
const TIER = ['', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Titanium', 'Diamond', 'Astronaut'];
const level = b => b[3].filter(n => b[2] >= n).length, ahead = b => b[3].find(n => b[2] < n), metalOf = (b, l) => l && b.t[l - 1], tier = b => metalOf(b, level(b));
const earned = (b, n) => { const y = b.years[n - 1]; return b.years.includes(Infinity) || !y ? '' : y };
const badge = (b, l = level(b)) => Medals.medal(ART[b[0]], metalOf(b, l), b[3][Math.max(0, l - 1)]);
// Countries have a name for each level: [from, name, metal]
const RANKS = [[1, 'Day tripper', 1], [5, 'Holidaymaker', 1], [10, 'Explorer', 2], [20, 'Wanderer', 2], [25, 'Adventurer', 3], [35, 'Pathfinder', 3], [50, 'Globetrotter', 4], [75, 'Voyager', 4], [100, 'Trailblazer', 5], [150, 'World citizen', 6]];
const nameAt = (b, l) => l ? b.names[l - 1] : 'Not earned yet', lowAt = (b, l) => b[0] === 'Countries' ? nameAt(b, l) : nameAt(b, l).toLowerCase();
// Where each badge leads
const GOTO = {Countries: 'c', Continents: 'c', 'Small wonders': 'c', 'Both halves': 'c', 'A to Z': 'az', Cities: 't', 'UNESCO World Heritage': 'unesco', 'Heritage trail': 'unesco', 'Modern wonders': 'modern', 'Natural wonders': 'natural', 'Ancient wonders': 'ancient', Antarctica: 'south', 'The Arctic': 'north',
  ...Object.fromEntries(CATS.map(([name], i) => [name, 'cat' + i]))};
function goBadge(name) {
  const to = GOTO[name]; if (!to) return; mark(); page = ''; $('opt').hidden = true;
  if (to === 'az') show('az'); else if (to === 'c' || to === 't') openAdd(to, '', '', name === 'Small wonders' ? SMALL : null); else { show('home'); setTab('collections'); openCol(to) }
}
const findBadge = name => Object.values(ladders).flat().find(b => b[0] === name);
const one = u => u.replace(/ies\b/, 'y').replace(/(?<!u)s\b/, ''), some1 = (n, u) => `${n} ${n === 1 ? one(u) : u}`;
const poolOf = ([k]) => ({Countries: countSet().length, Continents: 7, 'Small wonders': SMALL.length, 'Both halves': 2, 'A to Z': letters(azSet()).filter(a => a[1]).length, Cities: 0, 'Heritage trail': new Set(inSet.unesco.flatMap(p => p.c)).size})[k] ?? POLAR[k]?.length ?? live(inSet[GOTO[k]]);
const need = (b, x) => { const p = b.pool; return !p ? some1(x.toLocaleString('en'), b[1]) : p === 1 ? 'The Great Pyramid, the last one standing' : x === p ? p === 2 ? `Both ${b[1]}` : `All ${p.toLocaleString('en')} ${b[1]}` : `Any ${x} of ${p.toLocaleString('en')} ${b[1]}` };
const toGo = b => { const n = ahead(b); return `${b[2]} so far` + (n ? `, ${lowAt(b, level(b) + 1)} at ${n}` : '') };
const said = b => `${b[0]}, ${level(b) ? nameAt(b, level(b)) : 'not earned yet'}, ${toGo(b)}`;
const rung = b => `<button class="rung" data-b="${b[0]}">${Medals.mini(ART[b[0]], metalOf(b, level(b) + 1))}<span><strong>${b[0]}, ${lowAt(b, level(b) + 1)}</strong><small>${toGo(b)}</small>${bar(b[2], ahead(b))}</span><span class="chev" aria-hidden="true">›</span></button>`;
let allBest = false; // every country badge is shown
// Achievements: lines you have crossed and journeys you have made. None of them count countries
const fDeg = Math.PI / 180, fGap = (a, b) => 12742 * Math.asin(Math.min(1, Math.sqrt(Math.sin((b[1] - a[1]) * fDeg / 2) ** 2 + Math.cos(a[1] * fDeg) * Math.cos(b[1] * fDeg) * Math.sin((b[0] - a[0]) * fDeg / 2) ** 2)));
const fTurn = (a, b) => ((b - a + 540) % 360) - 180, fLat = v => `${Math.abs(Math.round(v))}°${v >= 0 ? 'N' : 'S'}`, fLegs = t => t.stops.filter(s => s.at).slice(1).map((s, i, l) => [t.stops.filter(s => s.at)[i], s]);
const FEAT = {
  equator: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3 12h18M8 9.500h8M8 14.500h8', arctic: ART['The Arctic'], antarctic: ART.Antarctica, date: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 3v18M8 8l-2 2 2 2M16 12l2 2-2 2',
  four: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3 12h18M12 3v18', north: 'M12 3l6 8h-4v10h-4V11H6z', south: 'M12 21l6-8h-4V3h-4v10H6z',
  trip: 'M4 8h16v12H4zM9 8V5h6v3M4 13h16', land: 'M3 16v-4l2-5h14l2 5v4zM3 12h18M7 16v3M17 16v3M6.500 14h1M16.500 14h1', sea: 'M3 14h18l-3 5H6zM12 14V4l6 8h-6M3 21c2 0 2-1 4.500-1s2.500 1 4.500 1 2-1 4.500-1 2.500 1 4.500 1',
  far: 'M4 19c4 0 3-14 8-14s4 14 8 14M4 19h.1M20 19h.1', round: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M4 9c4-3 12-3 16 0M20 9l-3-.5M20 9l-1 2.800', time: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h3',
};
function feat() {
  const pts = [...towns.map(t => cityBy[t]).filter(Boolean).map(t => [t[3], t[4], t[1]]), ...seen.map(id => spotBy[id]).filter(Boolean).map(p => [p[3], p[4], p[1]]), ...trips.flatMap(t => t.stops.filter(s => s.at).map(s => [s.at[0], s.at[1], s.n]))];
  const hi = pts.reduce((a, p) => !a || p[1] > a[1] ? p : a, null), lo = pts.reduce((a, p) => !a || p[1] < a[1] ? p : a, null), some = f => pts.find(f);
  const legs = trips.map(t => [t, fLegs(t)]).filter(([, l]) => l.length), dist = l => l.reduce((n, [a, b]) => n + fGap(a.at, b.at), 0), GROUND = ['train', 'car', 'bus', 'bike', 'walk'];
  const border = legs.flatMap(([t, l]) => l.filter(([a, b]) => GROUND.includes(b.by) && a.c && b.c && a.c !== b.c).map(([a, b]) => `${a.n} to ${b.n}`))[0], sea = legs.flatMap(([, l]) => l.filter(([, b]) => b.by === 'boat').map(([a, b]) => `${a.n} to ${b.n}`))[0];
  const longest = legs.map(([t, l]) => [t, dist(l)]).sort((a, b) => b[1] - a[1])[0], round = legs.find(([, l]) => Math.abs(l.reduce((n, [a, b]) => n + fTurn(a.at[0], b.at[0]), 0)) >= 359);
  const days = trips.filter(t => t.from && t.to).map(t => [t, Math.round((new Date(t.to) - new Date(t.from)) / 864e5) + 1]).sort((a, b) => b[1] - a[1])[0];
  const dateline = legs.find(([, l]) => l.some(([a, b]) => Math.abs(b.at[0] - a.at[0]) > 180)) || some(p => p[0] >= 120) && some(p => p[0] <= -120);
  const north = some(p => p[1] > 0), south = some(p => p[1] < 0), tripName = t => t.name || 'a trip';
  return [
    ['Lines crossed', [
      ['Equator', FEAT.equator, !!(north && south), north && south ? 'North and south of it' : 'Go both sides of it'],
      ['Arctic Circle', FEAT.arctic, hi?.[1] >= 66.56, hi?.[1] >= 66.56 ? hi[2] : 'Go north of 66½°'],
      ['Antarctic Circle', FEAT.antarctic, lo?.[1] <= -66.56, lo?.[1] <= -66.56 ? lo[2] : 'Go south of 66½°'],
      ['Date line', FEAT.date, !!dateline, dateline ? 'Been on both sides of it' : 'Go to places on both sides of it'],
      ['Four hemispheres', FEAT.four, !!(north && south && some(p => p[0] > 0) && some(p => p[0] < 0)), 'North, south, east and west'],
      ['Furthest north', FEAT.north, !!hi, hi ? `${hi[2]}, ${fLat(hi[1])}` : 'Tick a city or place'],
      ['Furthest south', FEAT.south, !!lo, lo ? `${lo[2]}, ${fLat(lo[1])}` : 'Tick a city or place']]],
    ['Journeys', [
      ['First trip', FEAT.trip, !!legs.length, legs.length ? tripName(legs.at(-1)[0]) : 'Add a trip with two stops'],
      ['Overland', FEAT.land, !!border, border || 'Cross a border by train, bus or car'],
      ['By sea', FEAT.sea, !!sea, sea || 'Take a boat on a trip'],
      ['Longest trip', FEAT.far, !!longest, longest ? `${Units.far(longest[1])}, ${tripName(longest[0])}` : 'Add a trip'],
      ['Longest time away', FEAT.time, !!days, days ? `${pl(days[1], 'day', 'days')}, ${tripName(days[0])}` : 'Add a trip with dates'],
      ['Around the world', FEAT.round, !!round, round ? tripName(round[0]) : 'One trip all the way round']]],
  ];
}
// Journeys are for people who don't count countries
const featCards = () => feat().filter(([h]) => h !== 'Journeys' || !totals()).map(([h, list]) => `<div class="card"><div class="ch"><h2>${h}</h2><span>${list.filter(f => f[2]).length} of ${list.length}</span></div><div class="mdls feat">${list.map(([n, art, got, more]) => `<div class="${got ? '' : 'off'}" role="img" aria-label="${esc(n)}, ${got ? 'done' : 'not yet'}. ${esc(more)}">${Medals.mini(art, got ? 3 : 0)}<span>${esc(n)}<small>${esc(more)}</small></span></div>`).join('')}</div></div>`).join('');
// Each letter climbs from bronze to diamond as its countries are been: quarters for four or more, thirds for three, halves for two
const letterTier = (got, n) => { if (!got) return 0; const steps = Math.min(n, 4), k = Math.floor(got / n * steps + 1e-9); return k >= steps ? 6 : [0, 1, 2, 3].slice(4 - steps)[k] ?? 0 };
function letterCard() {
  const az = azSet(), ls = letters(az).filter(l => l[1]).map(([l, n]) => { const cs = az.filter(c => c.p[0] === l.toLowerCase()), got = cs.filter(c => st(c.id) === 'been').length; return [l, n, got] });
  const full = ls.filter(l => l[2] === l[1]).length;
  return `<div class="card"><div class="ch"><h2>Full letters</h2><span>${full} of ${ls.length}</span></div><p class="sub">Go to the countries of a letter to take it from bronze to diamond.</p><div class="mdls feat">${ls.map(([l, n, got]) => { const t = letterTier(got, n); return `<div class="${t ? '' : 'off'}" role="img" aria-label="${l}, ${got} of ${n} countries">${Medals.letter(l, t)}<span>${l}<small>${got} of ${n}</small></span></div>` }).join('')}</div></div>`;
}
function drawBadges() {
  countBadges();
  const all = Object.values(ladders).flat(), me = findBadge('Countries'), l = me && level(me), up = me && ahead(me);
  const next = all.filter(b => ahead(b) && b[2]).sort((a, b) => b[2] / ahead(b) - a[2] / ahead(a)).slice(0, 2);
  const best = beenIn(C).filter(c => knows(c.id) > 0).sort((a, b) => knows(b.id) - knows(a.id) || visits(b.id) - visits(a.id) || inOrder(a.name, b.name)), lands = Medals.has('FR') ? `<div class="card"><div class="ch"><h2>Countries you know best</h2><span>${totals() && best.length || ''}</span></div>${best.length ? `<div class="mdls">${best.slice(0, allBest ? 300 : 6).map(c => `<button data-cid="${c.id}" aria-label="${esc(c.name)}, ${KNOW[knows(c.id)][1]}">${Medals.full(c.id, knows(c.id), KNOW[knows(c.id)][1])}<span>${esc(c.name)}</span></button>`).join('')}</div>${best.length > 6 && !allBest ? `<button class="btn alt wide" data-best>Show all ${best.length}</button>` : ''}` : '<p class="sub">Go to a country three times to become a Regular. Open a country to set how many times you have been.</p>'}</div>` : '';
  $('bb').innerHTML = (me ? `<button class="card rank" data-b="Countries">${badge(me)}<span><small>Your level</small><strong>${l ? nameAt(me, l) : 'Not started'}</strong>${bar(me[2], up || me[2])}<small>${up ? `${pl(up - me[2], 'more country', 'more countries')} to ${nameAt(me, l + 1)}` : `All ${me[2]} countries`}</small></span><span class="chev" aria-hidden="true">›</span></button>` : '')
    + (next.length ? `<div class="card"><h2>Up next</h2>${next.map(rung).join('')}</div>` : '')
    + lands + featCards() + letterCard()
    + Object.entries(ladders).map(([k, list]) => `<div class="card"><div class="ch"><h2>${k}</h2><span>${list.filter(tier).length} of ${list.length}</span></div><div class="mdls">${list.map(b => `<button class="${tier(b) ? '' : 'off'}" data-b="${b[0]}" aria-label="${said(b)}">${badge(b)}<span>${b[0]}</span></button>`).join('')}</div></div>`).join('');
}
// What a badge counts: [button data, picture, name, detail, been]
function partsOf(name) {
  const land = c => [`data-cid="${c.id}"`, `<span class="fl">${medalOf(c.id)}</span>`, c.name, (st(c.id) === 'been' && rec(c.id).y || []).join(', '), st(c.id) === 'been'], some = cs => { const b = cs.filter(c => st(c.id) === 'been'); return b.slice(0, 3).map(c => c.name).join(', ') + (b.length > 3 ? ` and ${b.length - 3} more` : '') };
  const spot = p => [`data-sp="${p[0]}"`, pin(p), p[1], [where(p), (log[p[0]]?.y || []).join(', ')].filter(Boolean).join(', '), seen.includes(p[0])], group = (t, cs) => ['', '', t, some(cs), !!some(cs)], set = countSet();
  switch (name) {
    case 'Countries': return set.map(land);
    case 'Small wonders': return C.filter(c => SMALL.includes(c.id)).map(land);
    case 'Continents': return CONTS.map(k => group(k, C.filter(c => c.cont === k && (k !== 'Antarctica' || c.id === 'AQ'))));
    case 'Both halves': return [['Northern half', 1], ['Southern half', -1]].map(([t, k]) => group(t, C.filter(c => inHalf(c, k))));
    case 'A to Z': return letters(azSet()).filter(l => l[1]).map(([l]) => group(l, azSet().filter(c => c.p[0] === l.toLowerCase())));
    case 'Cities': return towns.map(t => [`data-cid="${cityBy[t].c}"`, `<span class="fl">${medalOf(cityBy[t].c)}</span>`, cityName(t), byId[cityBy[t].c].name, true]);
    case 'Heritage trail': return [...new Set(inSet.unesco.flatMap(p => p.c))].map(id => { const s = inSet.unesco.filter(p => seen.includes(p[0]) && landOf(p) === id); return [`data-cid="${id}"`, `<span class="fl">${medalOf(id)}</span>`, byId[id].name, s.slice(0, 2).map(p => p[1]).join(', ') + (s.length > 2 ? ` and ${s.length - 2} more` : ''), !!s.length] });
    case 'The Arctic': case 'Antarctica': return POLAR[name].map(id => [id === 'site' ? 'data-set="arctic"' : id === 'foot' ? 'data-cid="AQ"' : `data-sp="${id}"`, id === 'site' ? pin(spotBy.u1149) : id === 'foot' ? `<span class="fl">${medalOf('AQ')}</span>` : pin(spotBy[id]), STEP[id].name || spotBy[id][1], stepText(id), STEP[id].on()]);
    default: return inSet[GOTO[name]].filter(p => !GONE.includes(p[0])).map(spot);
  }
}
function levelPage(b) {
  const x = b[3][step], got = b[2] >= x, all = POLAR[b[0]] ? partsOf(b[0]) : partsOf(b[0]).sort((p, q) => inOrder(p[2], q[2])), left = all.filter(p => !p[4]), t = nameAt(b, step + 1);
  const list = (title, ps) => ps.length ? `<div class="card"><h2>${title}</h2>${ps.map(([d, pic, name, more]) => `<${d ? 'button' : 'div'} class="part" ${d}>${pic}<span>${esc(name)}${more ? `<small>${esc(more)}</small>` : ''}</span>${d ? '<span class="chev" aria-hidden="true">›</span>' : ''}</${d ? 'button' : 'div'}>`).join('')}</div>` : '';
  return `<div class="hero">${Medals.medal(ART[b[0]], got ? metalOf(b, step + 1) : 0, x)}<h2>${t}</h2><p class="sub">${need(b, x)}. ${got ? 'Earned' + (earned(b, x) ? ` in ${earned(b, x)}` : '') : `${(x - b[2]).toLocaleString('en')} to go`}</p></div>${list(`Your ${some1(b[2], b[1])}`, all.filter(p => p[4]))}${got || left.length > 40 ? '' : list('Still to go', left)}${got || b[0] !== 'Cities' && left.length <= 40 ? '' : `<button class="btn alt" data-b="${b[0]}">${b[0] === 'Cities' ? 'Add a city' : 'Find more'}</button>`}`;
}
const seeText = b => { const to = GOTO[b[0]]; return POLAR[b[0]] ? 'Open the collection' : b[0] === 'A to Z' ? 'See the letters' : b[0] === 'Heritage trail' ? 'See the UNESCO sites' : b.pool === 1 ? 'See the place' : to === 't' ? 'See the cities' : to === 'c' ? 'See the countries' : `See the ${b.pool.toLocaleString('en')} places` };
function badgePage(b) {
  const l = level(b), n = ahead(b), t = tier(b);
  const steps = POLAR[b[0]]; return `<div class="hero">${badge(b)}<h2>${nameAt(b, l)}</h2><p class="sub">${n ? `${n - b[2]} more for ${lowAt(b, l + 1)}` : 'Every level earned'}</p></div>${steps ? `<div class="card spots"><h2>Steps</h2>${HEAD}${steps.map(stepRow).join('')}</div>` : ''}
    <div class="card">${b[3].map((x, i) => { const got = b[2] >= x, y = got && earned(b, x); return `<button class="lvl ${got ? '' : 'off'}" data-step="${i}">${Medals.mini(ART[b[0]], got ? metalOf(b, i + 1) : 0)}<span><strong>${nameAt(b, i + 1)}</strong><small>${need(b, x)}</small>${x === n ? bar(b[2], x) : ''}</span><span>${got ? y ? `Earned ${y}` : 'Earned' : `${(x - b[2]).toLocaleString('en')} to go`}<span class="chev" aria-hidden="true">›</span></span></button>` }).join('')}</div>
    <div class="acts"><button class="btn alt" data-b="${b[0]}">${seeText(b)}</button>${t ? '<button class="btn" data-share>Share</button>' : ''}</div>`;
}
// Newly earned badges, shown once the person has stopped tapping
let tiers = null, rules = '', fresh = [], wonTimer = 0, wonNow = null;
function checkWon() {
  const all = Object.values(ladders).flat(), key = JSON.stringify([goal.c, opts]);
  if (tiers && key === rules) all.forEach(b => { if (level(b) > (tiers[b[0]] || 0)) fresh = [...fresh.filter(n => n !== b[0]), b[0]] });
  tiers = Object.fromEntries(all.map(b => [b[0], Math.max(level(b), key === rules && tiers?.[b[0]] || 0)])); rules = key;
  if (fresh.length) { clearTimeout(wonTimer); wonTimer = setTimeout(showWon, 700) }
}
function showWon() {
  // In a trip, the badge waits until Undo has gone, so it never covers it
  if (['sheet', 'psh', 'shr', 'ask'].some(k => !$(k).hidden) || !$('trp').hidden && !$('toast').hidden && !$('tU').hidden || document.activeElement?.matches('input,textarea')) return wonTimer = setTimeout(showWon, 700);
  const got = fresh.map(findBadge).filter(b => b && tier(b)).sort((a, b) => tier(b) - tier(a)); fresh = []; if (!got.length) return;
  const b = wonNow = got[0]; $('wnM').innerHTML = badge(b); $('wnT').textContent = `${b[0]}, ${lowAt(b, level(b))}`;
  $('wnB').textContent = (b[2] === b.pool ? 'That is every single one. ' : '') + `You have earned it with ${some1(b[2], b[1])}.` + (got.length > 1 ? ` Also earned: ${got.slice(1).map(x => x[0]).join(', ')}.` : ''); $('won').hidden = false;
}
const closeWon = () => $('won').hidden = true;
$('wnX').onclick = closeWon; $('wnS').onclick = () => { closeWon(); shareBadge(wonNow) };
async function shareBadge(b) {
  await loadFont(); await Promise.all(['600', '800'].map(w => document.fonts.load(w + ' 40px Overpass')));
  const i = new Image(), svg = Medals.alone(badge(b), inkCss());
  await new Promise((ok, no) => { i.onload = ok; i.onerror = no; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) });
  const k = document.createElement('canvas'), x = k.getContext('2d'); k.width = k.height = 1080;
  const text = (t, y, z, w, c) => { x.font = `${w} ${z}px Overpass, sans-serif`; x.fillStyle = c; x.textAlign = 'center'; x.fillText(t, 540, y) };
  x.fillStyle = '#08191d'; x.fillRect(0, 0, 1080, 1080); x.drawImage(i, 225, 90, 630, 630);
  text(b[0], 840, 88, 800, '#eef7f5'); text(`${nameAt(b, level(b))}, ${some1(b[2], b[1])}`, 915, 46, 600, '#a5bfc1'); text('My Country Map', 1020, 34, 800, '#7fd3d8');
  const url = k.toDataURL('image/png'); if (native) native.sharePicture(url.split(',')[1]); else givePicture(url, 'my-badge.png')
}
const letters = set => [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(l => { const cs = set.filter(c => c.p[0] === l.toLowerCase()); return [l, cs.length, cs.some(c => st(c.id) === 'been') ? 'been' : cs.some(c => st(c.id) === 'want') ? 'want' : ''] });
// Its own tab: how far along, the alphabet, then what is left
const LETTER = {been: 'been', want: 'want to go', '': 'not yet'};
function drawAz() {
  const b = findBadge('A to Z'), az = azSet(), all = letters(az), none = all.filter(l => !l[1]).map(l => l[0]), left = all.filter(l => l[1] && l[2] !== 'been'), n = ahead(b);
  const rest = l => az.filter(c => c.p[0] === l.toLowerCase() && st(c.id) !== 'been'), more = all.filter(l => l[2] === 'been' && rest(l[0]).length), count = more.reduce((n, l) => n + rest(l[0]).length, 0);
  const names = l => { const cs = rest(l).sort((p, q) => (st(q.id) === 'want') - (st(p.id) === 'want') || inOrder(p.name, q.name)); return cs.slice(0, 3).map(c => esc(c.name)).join(', ') + (cs.length > 3 ? ` and ${cs.length - 3} more` : '') };
  const row = ([l, , s]) => `<button class="part" data-l="${l}"><b class="ltr ${s}">${l}</b><span>${names(l)}</span><span class="chev" aria-hidden="true">›</span></button>`;
  $('az').innerHTML = `<button class="card rank" data-b="A to Z">${badge(b)}<span><strong>${b[2]} of ${b.pool} letters</strong>${bar(b[2], n || b.pool)}<small>${n ? `${n - b[2]} more for ${lowAt(b, level(b) + 1)}` : 'Every letter found'}</small></span><span class="chev" aria-hidden="true">›</span></button>
    <div class="card"><h2>One country for each letter</h2><p class="sub">Tap a letter to see its countries. ${none.length ? `None start with ${none.join(' or ')}.` : ''}</p>
    <div id="abc">${all.map(([l, some, s]) => `<button class="${s}" data-l="${l}" ${some ? '' : 'disabled'} aria-label="${l}, ${some ? LETTER[s] : 'no countries'}">${l}</button>`).join('')}</div>
    <button class="btn wide" data-share><svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/></svg>Share my A to Z</button></div>
    ${left.length ? `<div class="card"><div class="ch"><h2>Letters to go</h2><span>${left.length}</span></div>${left.map(row).join('')}</div>` : ''}
    ${more.length ? `<div class="card" id="azM"><div class="ch"><h2>More in your letters</h2><span>${pl(count, 'country', 'countries')}</span></div>${more.map(row).join('')}</div>` : ''}`;
}
$('az').onclick = e => { const d = e.target.closest('button')?.dataset; if (!d) return; if (d.l) openAdd('c', '', d.l); else if (d.b) { group = d.b; openOpt('badge') } else openShare('az') };
$('bb').onclick = e => { const c = e.target.closest('[data-cid]')?.dataset.cid; if (c) { mark(); return open(c) } if (e.target.closest('[data-best]')) { allBest = true; return drawBadges() } const b = e.target.closest('[data-b]')?.dataset.b; if (b) { group = b; openOpt('badge') } };

// You
// The next year still ahead, or the first when all have passed
const planYear = c => (rec(c.id)?.y || []).find(y => y >= thisYear()) ?? firstYear(c);
const firstYear = c => Math.min(...(rec(c.id)?.y?.length ? rec(c.id).y : [Infinity]));
const RULE = {un: 'UN countries', all: 'countries and territories'};
const flags = cs => `<div class="flags">${cs.map(c => `<button data-id="${c.id}" aria-label="${esc(c.name)}">${medalOf(c.id)}</button>`).join('')}</div>`;
function drawYou() {
  const set = countSet(), been = beenIn(set), want = set.filter(c => st(c.id) === 'want'), n = been.length;
  const pc = percent(n, set.length);
  $('sN').textContent = n; $('sO').textContent = '/ ' + set.length; $('sW').textContent = pc; $('sA').innerHTML = bar(n, set.length);
  $('sT').textContent = `Based on ${set.length} ${RULE[goal.c]}`;
  const planned = want.filter(c => planYear(c) <= goal.y && planYear(c) >= thisYear()), tot = n + planned.length;
  $('gA').textContent = n; $('gO').textContent = '/ ' + goal.n; $('gD').textContent = `by the end of ${goal.y}`; $('sB').innerHTML = bar(n, goal.n, planned.length);
  $('sP').textContent = n >= goal.n ? `Goal of ${goal.n} reached.` : planned.length ? `Trips you have dated bring you to ${tot}` + (tot >= goal.n ? ', which gets you there.' : `, ${goal.n - tot} short.`) : `${goal.n - n} to go. Add a year to places you want to go to see your plan here.`;
  const Y = new Date().getFullYear(), all = beenIn(C), now = all.filter(c => rec(c.id).y?.includes(Y)), fresh = now.filter(c => firstYear(c) === Y).length;
  $('rc').innerHTML = `<h2>Your ${Y} in travel</h2>` + (now.length ? `<p class="sub">${pl(now.length, 'country', 'countries')}, ${fresh === now.length ? 'all new to you' : fresh ? `${fresh} of them new` : 'none of them new'}</p>${flags(now)}` : `<p class="sub">Add ${Y} to a country you have been to this year and it shows up here.</p>`);
  const by = {}, undated = been.filter(c => firstYear(c) === Infinity); let run = undated.length; const rows = [];
  [...been, ...want].forEach(c => { const y = st(c.id) === 'want' ? planYear(c) : firstYear(c); if (y < Infinity) (by[y] ??= []).push(c) });
  if (undated.length) rows.push(`<div class="yr"><b>No year</b>${flags(undated)}<span>${run}</span></div>`);
  for (const s of ['been', 'want']) Object.keys(by).sort().forEach(y => {
    const cs = by[y].filter(c => st(c.id) === s), late = s === 'want' && y < thisYear(); if (!cs.length) return;
    if (!late) run += cs.length; rows.push(`<div class="yr ${s === 'want' ? 'p' : ''}"><b>${y}${late ? '<small>not been</small>' : ''}</b>${flags(cs)}<span>${late ? '–' : run}</span></div>`);
  });
  $('sY').innerHTML = rows.join('');
  $('sYn').textContent = rows.length ? 'New countries each year and the running total. Grey years are plans, counted only while they are still ahead.' : 'Mark a country and add a year to start your timeline.';
  const mine = (go, title, sub, list, none) => `<button class="card my" data-go="${go}"><span class="ch"><h2>${title}</h2></span>${sub ? `<span class="sub">${sub}</span>` : ''}${list.slice(0, 3).map(([id, name, more]) => `<p><span class="fl">${medalOf(id)}</span><span>${esc(name)}${more ? `<small>${esc(more)}</small>` : ''}</span></p>`).join('')}<span class="more">${list.length > 3 ? `+ ${list.length - 3} more` : list.length ? '' : none}</span></button>`;
  const SHORT = {'North America': 'N. America', 'South America': 'S. America'};
  const conts = `<div class="card"><h2>My continents</h2>${CONTS.map(k => {
    const on = set.filter(c => c.cont === k), a = on.length ? on : C.filter(c => c.id === 'AQ'), b = beenIn(a).filter(c => c.cont === k).length;
    return `<div class="cont"><span>${SHORT[k] || k}</span>${bar(b, a.length)}<span>${b}/${a.length}</span><span>${percent(b, a.length)}%</span></div>`;
  }).join('')}</div>`;
  $('mine').innerHTML = mine('countries', 'My countries', all.some(c => !counts(c)) ? 'and places outside your total' : '', all.map(c => [c.id, c.name]), 'Add the countries you have been to')
    + conts
    + mine('cities', 'My cities', '', T.filter(t => towns.includes(t[0])).map(t => [t.c, cityName(t[0]), byId[t.c].name]), 'Add the cities you have been to')
    + mine('unesco', 'My UNESCO World Heritage sites', '', inSet.unesco.filter(p => seen.includes(p[0])).sort((a, b) => b[6] - a[6]).map(p => [p.c[0], p[1]]), 'Mark the UNESCO sites you have been to')
    + `<button class="card my" data-go="sets"><span class="ch"><h2>My collections</h2></span>${SHOWN.slice(1).map(v => [v, ...progress(v)]).map(([v, n, of]) => `<span class="cont two2"><span>${v.name}</span>${bar(n, of)}<span>${n}/${of}</span></span>`).join('')}</button>`;
}
$('mine').onclick = e => {
  const g = e.target.closest('[data-go]')?.dataset.go; if (!g) return;
  if (g === 'sets') { show('home'); setTab('collections') } else if (g === 'unesco') { openCol('unesco'); if (done(inSet.unesco)) { colF = 'yes'; drawCol() } } else { openAdd({countries: 'c', cities: 't'}[g]); if (g === 'countries' && tally()) { filt = 'been'; drawList() } }
};
const tally = () => beenIn(C).length;
const pages = [...$('pager').children], spots = [...$('dots').children];
const markDot = () => { const k = Math.round($('pager').scrollLeft / (pages[1].offsetLeft - pages[0].offsetLeft || 1)); spots.forEach((d, i) => d.setAttribute('aria-current', i === k)) };
$('pager').addEventListener('scroll', markDot, {passive: true}); markDot();
const turn = i => $('pager').scrollTo({left: pages[i].offsetLeft - pages[0].offsetLeft, behavior: calm ? 'auto' : 'smooth'});
spots.forEach((d, i) => d.onclick = () => turn(i));
$('pager').onkeydown = e => { const k = spots.findIndex(d => d.getAttribute('aria-current') === 'true'), to = k + ({ArrowRight: 1, ArrowLeft: -1}[e.key] || 0); if (to !== k && pages[to]) { e.preventDefault(); turn(to) } };
$('yAdd').onclick = () => openOpt('years');
$('you').onclick = e => { const b = e.target.closest('[data-id]'); if (b) open(b.dataset.id, true) };

// Settings
const FIELDS = [['n', 'gN'], ['y', 'gY']];
const COUNT = [['un', 'UN countries', 'The 193 members, Vatican City and Palestine'], ['all', 'All territories', 'Every country, territory and island on the map']];
function drawGoal() {
  $('gN').max = countSet().length; FIELDS.forEach(([k, id]) => { if (document.activeElement !== $(id)) $(id).value = goal[k] });
  $('vC').textContent = COUNT.find(c => c[0] === goal.c)[1]; $('unr').hidden = !copy.get(); $('vH').textContent = opts.home ? byId[opts.home].name : 'Not set'; $('vU').textContent = opts.uk === 4 ? 'As 4 countries' : 'As 1 country';
  document.documentElement.classList.toggle('nocount', !totals()); press('ttS', 'v', totals() ? 'on' : 'off');
  drawOpt();
}
const setTotals = on => { if (blocked()) return; const {nums, ...rest} = opts; opts = on ? rest : {...rest, nums: 0}; save(); render() };
$('ttS').onclick = e => { const v = e.target.dataset.v; if (v) setTotals(v === 'on') };
FIELDS.forEach(([k, id]) => $(id).onchange = () => {
  if (blocked()) return drawGoal();
  const el = $(id), v = Math.round(+el.value);
  if (!v || v < +el.min || v > +el.max) { el.value = goal[k]; return toast(`Pick a number from ${el.min} to ${el.max}.`) }
  goal = {...goal, [k]: v}; save(); render();
});
let page = '';
// The guide: an index with a search box, and one short page for each thing. Made from guide/README.md
let guideAt = '', guideQ = '', book = null; const SHOW = {'choose-your-home-country': ['Choose your home country', () => openOpt('home')], 'set-your-goal': ['Open Settings', () => show('settings')], 'add-the-countries-youve-been-to': ['Add countries', () => openAdd('c')], 'see-your-map': ['Open the map', () => show('home')], 'see-your-cities': ['Open Cities', () => { show('home'); setTab('cities') }], 'tick-off-unesco-sites-and-wonders': ['Open Collections', () => { show('home'); setTab('collections') }], 'check-your-badges': ['Open Badges', () => show('badges')], 'fill-your-a-to-z': ['Open A to Z', () => show('az')], 'see-your-totals': ['Open My totals', () => show(totals() ? 'you' : 'settings')], 'add-a-trip': ['Open Trips', () => show('trips')], 'turn-on-renders': ['Open Trips', () => show('trips')], 'export-and-import-trips': ['Open Settings', () => show('settings')], 'choose-how-borders-are-counted': ['Open Settings', () => show('settings')], 'save-a-backup': ['Open Settings', () => show('settings')], 'where-the-facts-come-from': ['See all sources', () => openOpt('src')], 'read-the-travel-pages': ['See an example: Japan', () => { $('opt').hidden = true; page = ''; open('JP'); $('tvB').scrollIntoView() }]};
const bookPages = () => book.flatMap(g => g.p.map(p => ({...p, g: g.g})));
async function drawGuide() {
  const want = page; if (!book) { $('oT').textContent = 'How to use the app'; $('oS').textContent = ''; $('oB').innerHTML = ''; try { book = await (await fetch('data/guide.json')).json() } catch { $('oB').innerHTML = '<div class="card empty"><p>The guide could not be opened. Try again.</p></div>'; return } if (page !== want) return }
  const all = bookPages(), at = all.findIndex(p => p.id === guideAt), p = all[at];
  if (page === 'guide' || !p) {
    $('oT').textContent = 'How to use the app'; $('oS').textContent = `${all.length} short pages. Tap one, or search.`;
    $('oB').innerHTML = '<input id="gq" type="search" placeholder="Search the guide" aria-label="Search the guide" autocomplete="off" enterkeyhint="search"><div id="gi"></div>';
    $('gq').value = guideQ; $('gq').oninput = () => { guideQ = $('gq').value; guideList() }; guideList(); return;
  }
  const near = (n, word) => n ? `<button class="btn alt" data-gp="${n.id}"><small>${word}</small>${esc(n.t)}</button>` : '<span></span>';
  $('oT').textContent = p.t; $('oS').textContent = `${p.g}, page ${at + 1} of ${all.length}`;
  $('oB').innerHTML = `<div class="card gp">${p.h}${SHOW[p.id] ? `<button class="btn wide" data-gs="${p.id}">${SHOW[p.id][0]}</button>` : ''}</div><div class="gn">${near(all[at - 1], 'Previous')}${near(all[at + 1], 'Next')}</div><button class="btn alt wide" data-gx>All pages</button>`;
}
function guideList() {
  const q = plain($('gq').value.trim()), words = h => plain(h.replace(/<[^>]+>/g, ' ')), all = bookPages(); let n = 0;
  const hit = p => !q || q.split(/\s+/).every(w => (words(p.t) + ' ' + words(p.h)).includes(w));
  $('gi').innerHTML = book.map(g => { const ps = g.p.filter(hit); n += ps.length; return ps.length ? `<div class="card sets"><h2>${esc(g.g)}</h2>${ps.map(p => `<button class="gl" data-gp="${p.id}"><b>${all.findIndex(x => x.id === p.id) + 1}</b><span>${esc(p.t)}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')}</div>` : '' }).join('') || `<div class="card empty"><h2>Nothing found</h2><p>Try another word, such as badge, year or backup.</p></div>`;
}
const openGuide = id => { mark(); front('opt'); guideAt = id; if (!id) guideQ = ''; page = id ? 'gp' : 'guide'; $('opt').hidden = false; $('opt').scrollTop = 0; drawOpt() };
// Help opens the guide at the page about what is on screen, in front of it, and Back returns there
let helping = false;
const helpFor = () => view === 'home' ? tab === 'cities' ? 'see-your-cities' : tab === 'collections' ? 'tick-off-unesco-sites-and-wonders' : countSet().some(c => rec(c.id)) ? 'see-your-map' : 'add-the-countries-youve-been-to' : view === 'trips' ? TR.help() : {badges: 'check-your-badges', az: 'fill-your-a-to-z', you: 'see-your-totals', settings: 'set-your-goal'}[view];
const setHelp = on => { helping = on; document.documentElement.classList.toggle('helping', on); document.documentElement.classList.toggle('overtrip', on && TR.steps() > 0) };
document.addEventListener('click', e => { const b = e.target.closest?.('[data-help]'); if (!b) return; flushNote(); openGuide(b.dataset.help || helpFor()); setHelp(true) });
const openOpt = p => { mark(); if (p === 'guide' && !restoring) guideQ = ''; front('opt'); page = p; $('opt').hidden = false; $('opt').scrollTop = 0; drawOpt() };
const pill = (attr, on, fl, name) => `<button ${attr} aria-pressed="${on}">${fl ? `<span aria-hidden="true">${fl}</span> ` : ''}${esc(name)}</button>`;
function drawOpt() {
  const deep = !!trail.at(-1)?.opt; $('oX').textContent = deep ? '‹' : '×'; $('oX').setAttribute('aria-label', deep ? 'Back' : 'Close');
  if ($('opt').hidden) return;
  const set = countSet(), n = beenIn(set).length;
  if (page === 'years') {
    const row = c => `<button class="item" data-yr="${c.id}"><span class="fl">${medalOf(c.id)}</span><span>${esc(c.name)}<small>${(rec(c.id).y || []).join(', ') || 'No year yet'}</small></span><span>Add</span></button>`;
    const by = s => (s === 'been' ? beenIn(C) : C.filter(c => st(c.id) === s)).sort((a, b) => (firstYear(b) === Infinity) - (firstYear(a) === Infinity) || inOrder(a.name, b.name));
    $('oT').textContent = 'Add a year'; $('oS').textContent = 'Tap a country to add the years you went, or plan when you will go.';
    $('oB').innerHTML = [['Been', by('been')], ['Want to go', by('want')]].filter(([, cs]) => cs.length).map(([t, cs]) => `<div class="card"><h2>${t}</h2>${cs.map(row).join('')}</div>`).join('') || '<p class="none">Mark a country as Been or Want to go first.</p>';
    return;
  }
  if (page === 'guide' || page === 'gp') return void drawGuide();
  if (page === 'privacy') { $('oT').textContent = 'Privacy'; $('oS').textContent = 'Last updated 29 December 2026'; $('oB').innerHTML = `<div class="card priv">${PRIVACY.map(t => `<p>${t}</p>`).join('')}</div>`; return }
  if (page === 'src') { $('oT').textContent = 'Sources'; $('oS').textContent = 'Where the lists, borders, weather, photos and words come from.'; $('oB').innerHTML = [...LISTS, ...TRAVEL, ...CITY, ...FILMS, ...SOURCES].map(([t, d, u]) => `<div class="card"><h2>${t}</h2><p class="sub">${d}</p>${u === '-' ? '' : `<p class="url">${u}</p>`}</div>`).join('') + '<p class="sub">This app is not connected with or endorsed by any of these organisations.</p><button class="btn alt wide" data-go="lic">Licences</button>'; return }
  if (page === 'lic') { $('oT').textContent = 'Licences'; $('oS').textContent = 'For the code, fonts, data and pictures in this app.'; $('oB').innerHTML = '<div class="card"><pre class="lic"></pre></div>'; fetch('LICENSES.txt').then(r => r.text()).then(t => { const p = $('oB').querySelector('.lic'); if (p) p.textContent = t }).catch(() => {}); return }
  if (page === 'level') { const b = findBadge(group); $('oT').textContent = group; $('oS').textContent = `${some1(b[2], b[1])} so far`; $('oB').innerHTML = levelPage(b); return }
  if (page === 'badge') { const b = findBadge(group); $('oT').textContent = group; $('oS').textContent = `${some1(b[2], b[1])} so far`; $('oB').innerHTML = badgePage(b); return }
  const names = {home: ['Where do you live?', 'Select only one: the country you live in now. Its cover goes on your passport.'], count: ['Country count', 'Choose what adds to your total.'], list: [`The ${set.length} that count`, 'Everything in your current total.'], cont: ['Countries on two continents', 'Choose which continent each one counts towards.'], uk: ['United Kingdom', 'Choose how it appears on the map and in your lists.'], dis: ['Disputed territories', 'Choose how each area appears on your map and in your totals. The app doesn’t take sides: you decide what you see.']};
  $('oT').textContent = names[page][0]; $('oS').textContent = names[page][1];
  const areas = list => list.map(([id, t, cs]) => `<div class="pick"><h3><span>${t}</span>${id === 'HK' || id === 'MO' ? '' : `<button data-at="${id}" aria-label="See ${t} on the map">Map</button>`}</h3><div class="chips" role="group" aria-label="${t}">${cs.map(v => pill(`data-d="${id}" data-v="${v}"`, chosen(id) === v, v && medalOf(v), v ? byId[v].name : id === '_KM' ? 'As controlled today' : 'No one country')).join('')}</div></div>`).join('');
  $('oB').innerHTML = page === 'count' ? `<div class="card"><div class="tot"><p><b>${n}</b><i>/ ${set.length}</i><span>counted</span></p><p><b>${percent(n, set.length)}</b><i>%</i><span>of the total</span></p></div></div>
    <div class="card" role="radiogroup" aria-label="What to count">${COUNT.map(([k, t, d]) => radio(`data-c="${k}"`, goal.c === k, '', `${t}<small>${d}</small>`)).join('')}</div><button class="btn alt" data-go="list">See the ${set.length} ${goal.c === 'all' ? 'territories' : 'countries'}</button>`
  : page === 'list' ? CONTS.map(k => { const cs = set.filter(c => c.cont === k); return cs.length ? `<div class="card"><div class="ch"><h2>${k}</h2><span>${set.filter(c => c.cont === k).length}</span></div>${cs.map(c => `<div class="item"><span class="fl">${medalOf(c.id)}</span><span>${esc(c.name)}</span><span>${st(c.id) === 'been' ? 'Been' : ''}</span></div>`).join('')}</div>` : '' }).join('')
  : page === 'cont' ? `<div class="card">${Object.keys(TWO).sort((a, b) => inOrder(byId[a].name, byId[b].name)).map(id => `<div class="pick"><h3>${medalOf(id)} ${esc(byId[id].name)}</h3><div class="chips">${TWO[id].map(k => pill(`data-w="${id}" data-v="${k}"`, byId[id].cont === k, '', k)).join('')}</div></div>`).join('')}</div>`
  : page === 'uk' ? `<div class="two uk">${[[1, 'As 1 country', 'Shown as the United Kingdom'], [4, 'As 4 countries', 'England, Scotland, Wales and Northern Ireland shown apart']].map(([v, t, d]) => `<button class="card" data-uk="${v}" aria-pressed="${opts.uk === v}">${ukMap(v)}<strong>${t}</strong><span>${d}</span></button>`).join('')}</div><p class="sub">The United Nations counts one United Kingdom, so your UN total still adds one. The total for all territories counts all four.</p>`
  : page === 'home' ? `<div class="card" role="radiogroup" aria-label="The country you live in now">${[['', 'No country'], ...C.filter(c => c.id !== 'AQ').sort((a, b) => inOrder(a.name, b.name)).map(c => [c.id, c.name])].map(([k, t]) => radio(`data-home="${k}"`, opts.home === k, k && medalOf(k), esc(t))).join('')}</div>`
  : `<div class="card"><label class="view"><span>Draw the map as one country claims it</span><select id="claim"><option value="">Choose a country</option>${[...new Set(DISPUTES.flatMap(d => d[2]))].filter(Boolean).sort((a, b) => inOrder(byId[a].name, byId[b].name)).map(k => `<option value="${k}">${esc(byId[k].name)}</option>`).join('')}</select></label></div>${Object.entries(AREAS).map(([k, list]) => `<div class="card"><h2>${k}</h2>${areas(list)}</div>`).join('')}<div class="card"><button class="btn alt" data-reset="1">Reset all</button></div><div class="card"><h2>Special regions</h2><p class="sub">Not disputed, but many travellers list them separately.</p>${areas(SPECIAL)}</div><button class="card next" data-go="src"><span><strong>Sources</strong><span class="sub">Where these areas, borders and lists come from</span></span><span class="chev" aria-hidden="true">›</span></button>`;
}
function ukMap(v) {
  const gs = topo.objects.g.geometries.filter(g => PARTS.includes(g.id)), all = {type: 'Feature', geometry: topojson.merge(topo, gs)}, p = d3.geoPath(d3.geoMercator().fitExtent([[4, 4], [116, 146]], all));
  const fill = {XEN: 'var(--been)', XSC: 'var(--teal)', XWA: 'var(--want)', XNI: 'var(--mist)'};
  return `<svg viewBox="0 0 120 150" aria-hidden="true">${v === 1 ? `<path d="${p(all)}" fill="var(--been)" stroke="none"/>` : gs.map(g => `<path d="${p(topojson.feature(topo, g))}" fill="${fill[g.id]}" stroke="var(--card)" stroke-width="1"/>`).join('')}</svg>`;
}
$('oB').onclick = e => {
  const gd = e.target.closest('[data-gp],[data-gs],[data-gx],[data-go],#oB [data-url]')?.dataset;
  if (gd && (page === 'guide' || page === 'gp')) { if (gd.gp) openGuide(gd.gp); else if (gd.gs) { mark(); $('opt').hidden = true; page = ''; SHOW[gd.gs][1]() } else if ('gx' in gd) openGuide(''); else if (gd.go) openOpt(gd.go); else web(gd.url); return }
  const bd = e.target.closest('[data-b]')?.dataset.b; if (bd) return goBadge(bd);
  if (e.target.closest('[data-share]')) return shareBadge(findBadge(group));
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, y = $('opt').scrollTop;
  if (d.at) return showArea(d.at);
  if (d.step) { mark(); step = +d.step; page = 'level'; drawOpt(); $('opt').scrollTop = 0; return }
  if (d.sp) return openPlace(d.sp);
  if (d.stp || d.stw) { flipStep(d.stp || d.stw, d.stp ? 'been' : 'want', true); $('opt').scrollTop = y; return }
  if (d.set) { mark(); page = ''; $('opt').hidden = true; show('home'); setTab('collections'); return openCol(d.set) }
  if (d.cid) return open(d.cid);
  if (d.yr) { open(d.yr); $('sheet').inert = false; return $('yI').focus() }
  if (!d.go && blocked()) return;
  if (d.go) { mark(); page = d.go; drawOpt(); $('opt').scrollTop = 0; return }
  if (d.home !== undefined) opts = {...opts, home: d.home};
  else if (d.reset) opts = {...opts, d: regions()};
  else if (d.c) goal = {...goal, c: d.c};
  else if (d.w) opts = {...opts, cont: {...opts.cont, [d.w]: d.v}};
  else if (d.d) opts = {...opts, d: {...opts.d, [d.d]: d.v}};
  else if (d.uk) { const was = st('GB') === 'been' && !PARTS.some(id => places[id]); opts = {...opts, uk: +d.uk}; const one = PARTS.filter(id => places[id]?.s === 'been'); if (opts.uk === 4 && places.GB?.s === 'been' && one.length === 1) places[one[0]] = visited(one[0]); if (opts.uk === 4 && was) setTimeout(() => toast('Now choose the UK nations you have been to, on the Map page.')) }
  if (JSON.stringify(opts) !== built) rebuild();
  if (fitGoal()) toast(`Your goal is now ${goal.n}, the most that can count.`);
  save(); render(); $('opt').scrollTop = y;
};
// Hong Kong and Macau are not disputed, so these keep their own choice
const regions = () => Object.fromEntries(SPECIAL.map(s => s[0]).filter(k => opts.d[k]).map(k => [k, opts.d[k]]));
$('oB').onchange = e => {
  const k = e.target.value; if (e.target.id !== 'claim' || !k || blocked()) return;
  opts = {...opts, d: {...regions(), ...Object.fromEntries(DISPUTES.filter(d => d[2].includes(k)).map(d => [d[0], k]))}}; rebuild(); fitGoal(); save(); render(); toast(`The map now follows ${byId[k].name}’s claims.`); $('claim')?.focus({preventScroll: true});
};
function showArea(id) {
  mark();
  const g = topo.objects.g.geometries.filter(g => id === '_KM' ? g.id in KASHMIR[''] : id === 'EH' ? g.id === 'EH' || g.id === '_WS' : g.id === id), c = byId[id], ll = g.length ? d3.geoCentroid(topojson.feature(topo, {type: 'GeometryCollection', geometries: g})) : c.ll;
  $('opt').hidden = true; page = ''; show('home'); setMode('flat'); setBig(!wide.matches);
  requestAnimationFrame(() => requestAnimationFrame(() => { fk = Math.min(30, Math.max(5, 26 - (g.length ? d3.geoBounds(topojson.feature(topo, {type: 'GeometryCollection', geometries: g})).flat() : [0, 0, 1, 1]).reduce((a, v, i) => a + (i < 2 ? -v : v), 0) * 1.4)); center(ll); draw() }));
}
$('oX').onclick = () => helping ? window.appBack() : goBack();
document.querySelectorAll('[data-url]').forEach(b => b.onclick = () => web(b.dataset.url));
document.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => openOpt(b.dataset.opt));
$('txt').onclick = () => {
  flushNote(); const b = beenIn(C), w = C.filter(c => st(c.id) === 'want'), line = c => '  ' + c.name + ((rec(c.id).y || []).length ? ` (${rec(c.id).y.join(', ')})` : '') + (rec(c.id).t ? `, ${rec(c.id).t} visits` : '') + (rec(c.id).n ? `: ${rec(c.id).n.replace(/\s+/g, ' ')}` : '');
  const spotLine = p => `  ${spotBy[p][1]}, ${where(spotBy[p])}` + (log[p]?.y?.length ? ` (${log[p].y.join(', ')})` : '');
  const tripLines = t => [`  ${t.name || 'My trip'}` + (TR.when(t) ? ` (${TR.when(t)})` : ''), ...t.stops.map((s, i) => { const c = byId[vis(s.c)]?.name; return `    ${i + 1}. ${s.n}${c && c !== s.n ? ', ' + c : ''}${i ? `, ${s.by === 'walk' ? 'on foot' : 'by ' + Film.MODES[s.by].toLowerCase()}` : ''}` })];
  const t = ['My Country Map', '', `Been: ${b.length}`, ...CONTS.flatMap(k => { const cs = b.filter(c => c.cont === k); return cs.length ? ['', `${k} (${cs.length})`, ...cs.map(line)] : [] }),
    '', `Want to go: ${w.length}`, ...w.map(line), '', `Cities: ${towns.length}`, ...towns.map(t => `  ${cityName(t)}, ${byId[cityBy[t].c].name}`), '', `Places been: ${seen.length}`, ...seen.map(spotLine), '', `Places I want to go: ${wish.length}`, ...wish.map(spotLine), ...(trips.length ? ['', `Trips: ${trips.length}`, ...trips.flatMap(tripLines)] : []), ''].join('\n');
  if (native) native.exportText(t); else saveAs(t, 'my-travels.txt')
};
$('copy').onclick = async () => {
  const b = beenIn(C); if (!b.length) return toast('There are no visited countries to copy yet.');
  const t = CONTS.map(k => [k, b.filter(c => c.cont === k)]).filter(a => a[1].length).map(([k, cs]) => `${k} (${cs.length}): ${cs.map(c => c.name).join(', ')}`).join('\n');
  try { await navigator.clipboard.writeText(t); toast('List copied') } catch { toast('Copying is blocked here') }
};

// Share picture
const LOOK = {
  light: {dim: 0.3, ring: '#0c2b3022', bg: '#eef3f2', card: '#fff', ink: '#0c2b30', soft: '#4b666a', sea: '#0e7c86', land: '#e3f0ec', been: '#ff5436'},
  dark: {dim: 0.4, ring: '#eef7f533', bg: '#08191d', card: '#11292f', ink: '#eef7f5', soft: '#a5bfc1', sea: '#0a3f47', land: '#3b6d72', been: '#ff6a4b', inks: {k: '#eef7f5', n: '#a9bdff', b: '#7cc4ff', a: '#8fe0ff', t: '#7fd3d8', g: '#7fcf9a', v: '#c3a8ff', m: '#ff9be0', r: '#ff8d74', d: '#ff9aa8', o: '#ffb26b', w: '#e0bd8f', s: '#b5c6cc'}},
  coral: {tile: '#2a0a04', onTile: '#fff', dim: 0.4, ring: '#2a0a0433', bg: '#ff5436', card: '#ff806a', ink: '#2a0a04', soft: '#4a150b', sea: '#0a5f68', land: '#e3f0ec', been: '#ff5436', inks: {all: '#2a0a04', r: '#0a4a52', d: '#0a4a52', o: '#0a4a52', b: '#0a4a52', t: '#0a4a52', g: '#0a4a52'}},
};
let look = 'light';
if (LOOK[pref('look')]) look = pref('look');
let proj = pref('proj') === 'merc' ? 'merc' : 'ee', below = PREFS.below.includes(pref('below')) ? pref('below') : 'flags', font64 = '';
const inkCss = () => font64 ? `<style>@font-face{font-family:Overpass;font-weight:800;src:url(data:font/woff2;base64,${font64})}</style>` : '';
async function loadFont() { if (font64) return; try { const b = new Uint8Array(await (await fetch('lib/overpass-latin-800-normal.woff2')).arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); font64 = btoa(t) } catch {} }
const asPic = (key, svg) => new Promise(ok => { const i = new Image(); i.onload = () => ok([key, i]); i.onerror = () => ok(null); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) });
// Stamps in inks that suit the card behind them
const stampPics = (list, as = look) => { const L = LOOK[as], ink = Object.fromEntries(Object.entries(INKS).map(([k, v]) => [v, L.inks?.[k] || L.inks?.all || v]));
  return Promise.all(list.map(c => asPic(c, stamp(c).replace('<svg class="stamp" ', '<svg xmlns="http://www.w3.org/2000/svg" width="416" height="296" font-family="Overpass, sans-serif" ').replace('style="', `style="--paper:${L.card};`).replace('<g fill="none"', inkCss() + '<g fill="none"').replace(/#[0-9a-f]{6}/g, h => ink[h] || h)))).then(a => a.filter(Boolean)) };
const art = {};
const flagPics = async (list, file) => { const all = art[file] ??= await (await fetch(`data/${file}.json`)).json(); const sized = s => /^<svg[^>]* width=/.test(s) ? s : s.replace(/^<svg/, () => { const [, , w, h] = s.match(/viewBox="([^"]+)"/)[1].split(/[ ,]+/); return `<svg width="${w}" height="${h}"` }); return (await Promise.all(list.map(c => asPic(c, sized(all[c.id]))))).filter(Boolean) };
// The flag grid follows the country count in Settings until changed here
let gridBy = '';
const gridSet = () => countSet(gridBy || goal.c);
let drawing = 0;
// No sharing until the picture matches the choices
const hold = on => $('pS').disabled = $('pD').disabled = on;
async function picture() {
  const run = ++drawing, latest = beenIn(countSet()).sort((a, b) => firstYear(a) - firstYear(b) || inOrder(a.name, b.name));
  hold(true);
  try {
    const pics = below === 'az' ? await flagPics(letters(azSet()).flatMap(l => beenAt(l[0]).slice(0, 3)), 'flags') : below === 'stamps' ? (await loadFont(), await stampPics(latest)) : below === 'none' ? [] : await flagPics([...(below === 'all' ? gridSet() : latest)].sort((a, b) => inOrder(a.name, b.name)), below === 'all' ? 'flags-wide' : 'flags');
    if (run !== drawing) return;
    (below === 'az' ? drawLetters : drawCard)(pics); hold(false);
  } catch { if (run === drawing) toast('The picture could not be made. Try another style.') }
}
// Flat Mercator: straight edges, so long borders like Russia's don't bow
const wrapLon = l => l < -169 ? l + 360 : l, // points only; shapes move whole
      mercY = la => -Math.log(Math.tan(Math.PI / 4 + Math.max(-85, Math.min(85, la)) * Math.PI / 360));
const shifted = new Map();
function flatMerc([[x0, y0], [x1, y1]]) {
  const k = Math.min((x1 - x0) / ((190.9 + 168.9) * Math.PI / 180), (y1 - y0) / (mercY(-56) - mercY(83.7))), ox = (x0 + x1) / 2 - k * (190.9 - 168.9) / 2 * Math.PI / 180, oy = (y0 + y1) / 2 - k * (mercY(83.7) + mercY(-56)) / 2;
  const p = ([l, la]) => [ox + k * wrapLon(l) * Math.PI / 180, oy + k * mercY(la)];
  p.scale = () => k;
  p.stream = d3.geoTransform({point(l, la) { const [X, Y] = p([l, la]); this.stream.point(X, Y) }});
  p.shift = f => {
    if (!shifted.has(f.id)) {
      const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      const moved = polys.map(r => { const ls = r[0].map(q => q[0]), wide = Math.max(...ls) - Math.min(...ls) > 180, east = d3.mean(ls) < -169;
        return r.map(ring => ring.map(([l, la]) => [(wide || east) && l < 0 ? l + 360 : l, la])) });
      shifted.set(f.id, {type: 'Feature', id: f.id, geometry: {type: 'MultiPolygon', coordinates: moved}});
    }
    return shifted.get(f.id);
  };
  return p;
}
const pen = (x, w, m, L) => {
  const text = (t, X, Y, z, col = L.ink, b = 800, al = 'left') => { x.font = `${b} ${z}px Overpass, "Segoe UI", sans-serif`; x.fillStyle = col; x.textAlign = al; const room = w - m - X; if (al === 'left' && x.measureText(t).width > room) x.font = `${b} ${Math.floor(z * room / x.measureText(t).width)}px Overpass, "Segoe UI", sans-serif`; x.fillText(t, X, Y); return x.measureText(t).width };
  const box = (X, Y, W, H, r, col) => { x.beginPath(); x.roundRect(X, Y, W, H, r); x.fillStyle = col; x.fill() };
  return {text, box};
};
function showCard(k) {
  $('pimg').src = k.toDataURL('image/png'); press('sw', 'w', look); press('pP', 'p', proj); press('pB', 'b', below); press('pU', 'u', gridBy || goal.c); $('pU').firstElementChild.textContent = `${countSet('un').length} countries`;
  $('pT').textContent = below === 'az' ? 'Share my A to Z' : 'Share my map'; $('pimg').alt = below === 'az' ? 'Your A to Z card' : 'Your map card';
  const map = !['all', 'az'].includes(below); $('shr').querySelectorAll('.onmap').forEach(e => e.hidden = !map); $('pW').parentElement.hidden = below === 'all'; $('pU').parentElement.hidden = below !== 'all' || !totals();
}
const beenAt = l => azSet().filter(c => c.p[0] === l.toLowerCase() && st(c.id) === 'been').sort((a, b) => firstYear(a) - firstYear(b) || inOrder(a.name, b.name));
// The alphabet, with the flags that earned each letter
function drawLetters(pics) {
  const w = 1080, m = 72, L = LOOK[look], k = document.createElement('canvas'), x = k.getContext('2d'), {text, box} = pen(x, w, m, L), all = letters(azSet()), pool = all.filter(l => l[1]).length, n = all.filter(l => l[2] === 'been').length;
  const cols = 6, gap = 16, z = (w - 2 * m - (cols - 1) * gap) / cols, tall = 172, top = 490, rows = Math.ceil(all.length / cols), flags = new Map(pics.map(([c, i]) => [c.id, i]));
  k.width = w; k.height = top + rows * (tall + gap) + 116; x.fillStyle = L.bg; x.fillRect(0, 0, w, k.height);
  text('My Country Map', m, 142, 40); const nw = text(n, m - 8, 420, 260);
  text(n === 1 ? 'letter' : 'letters', m + nw + 18, 326, 88); text(n === pool ? 'the whole alphabet of countries' : `of ${pool} in the A to Z of countries`, m + nw + 20, 408, 46, L.soft, 600);
  all.forEach(([l, some, s], i) => {
    const r = i / cols | 0, inRow = r === rows - 1 ? all.length - r * cols : cols, X = w / 2 + (i % cols - inRow / 2) * (z + gap) + gap / 2, Y = top + r * (tall + gap), been = s === 'been', want = s === 'want' && $('pW').checked;
    x.globalAlpha = some ? 1 : .4; box(X, Y, z, tall, 30, been ? L.tile || L.been : want ? '#ffc93c' : L.card);
    text(l, X + z / 2, Y + (been ? 92 : 112), been ? 78 : 72, been ? L.onTile || '#2a0a04' : want ? '#2c2000' : L.soft, 800, 'center'); x.globalAlpha = 1;
    const fs = been ? beenAt(l).slice(0, 3).filter(c => flags.has(c.id)) : [], d = 38;
    fs.forEach((c, j) => { const cx = X + z / 2 + (j - (fs.length - 1) / 2) * (d + 4), cy = Y + 134; x.drawImage(flags.get(c.id), cx - d / 2, cy - d / 2, d, d); x.beginPath(); x.arc(cx, cy, d / 2, 0, 7); x.lineWidth = 2; x.strokeStyle = '#2a0a0455'; x.stroke() });
  });
  text('Where have you been?', w / 2, k.height - 52, 36, L.soft, 600, 'center');
  showCard(k);
}
function drawCard(pics) {
  const w = 1080, m = 72, W = w - 2 * m, L = LOOK[look], full = below === 'all', k = document.createElement('canvas'), x = k.getContext('2d'), my = 500, mh = proj === 'merc' ? 640 : 540, sy = full ? 490 : my + mh + 24, by = totals() ? sy + 210 + 24 : sy;
  // Biggest stamps or flags that fit them all, then a card just big enough
  const N = pics.length, tall = below === 'stamps' ? .71 : full ? .72 : 1, room = (full ? 1786 : 1790) - by - 56, biggest = below === 'stamps' ? 290 : 96; let cols = 1, cell = 0;
  for (let q = 1; q <= N; q++) { const z = Math.min((W - 48) / q, biggest, room / Math.ceil(N / q) / tall); if (z > cell || !totals() && z === cell) { cell = z; cols = q } }
  const rows = Math.ceil(N / cols), sw = Math.min((W - 48) / cols, cell * 1.3), sh = cell * tall, bh = N ? rows * sh + 56 : 0, h = Math.round(by + (N ? bh + 24 : 0) + 110);
  k.width = w; k.height = h;
  const set = full ? gridSet() : countSet(), been = beenIn(set), n = been.length;
  const {text, box} = pen(x, w, m, L);
  x.fillStyle = L.bg; x.fillRect(0, 0, w, h);
  text('My Country Map', m, 142, 40);
  if (!totals()) { text('Where', m - 6, 290, 150); text('I’ve been', m - 6, 436, 150) } else {
  const word = n === 1 ? 'country' : 'countries', nw = text(n, m - 8, 420, 260);
  text(word, m + nw + 18, 326, 88); text(full ? `out of ${set.length}${(gridBy || goal.c) === 'all' ? ' with territories' : ''}` : n === goal.n ? `my goal of ${goal.n}, reached` : n > goal.n ? `past my goal of ${goal.n}` : `${goal.n - n} more to reach ${goal.n}`, m + nw + 20, 408, 46, L.soft, 600);
  }
  if (!full) {
  box(m, my, w - 2 * m, mh, 56, L.sea);
  x.save(); x.beginPath(); x.roundRect(m, my, w - 2 * m, mh, 56); x.clip();
  const land = feats.filter(f => f.id !== 'AQ'), p = proj === 'merc' ? flatMerc([[m + 18, my + 24], [w - m - 18, my + mh - 24]]) : d3.geoEqualEarth().rotate([-11, 0]).fitExtent([[m + 18, my + 24], [w - m - 18, my + mh - 24]], {type: 'FeatureCollection', features: land}), gp = d3.geoPath(proj === 'merc' ? p.stream : p, x), shape = proj === 'merc' ? f => p.shift(f) : f => f;
  const colr = id => shown(id) === 'been' ? L.been : $('pW').checked && st(id) === 'want' ? '#ffc93c' : L.land;
  land.forEach(f => { x.beginPath(); gp(shape(f)); x.fillStyle = colr(f.id); x.fill() });
  // Borders only, so seams inside a country never show
  x.beginPath(); gp(topojson.mesh(topo, topo.objects.g, (a, b) => a !== b && vis(a.id) !== vis(b.id))); x.strokeStyle = L.sea; x.lineWidth = 1.2; x.stroke();
  const dot = (q, r, col, ring, lw) => { x.beginPath(); x.arc(q[0], q[1], r, 0, 7); x.fillStyle = col; x.fill(); x.strokeStyle = ring; x.lineWidth = lw; x.stroke() };
  C.forEach(c => { if (c.id !== 'AQ' && colr(c.id) !== L.land && c.area * p.scale() ** 2 < 40) dot(p(c.ll), 6, colr(c.id), L.sea, 1.5) });
  if ($('pC').checked) towns.forEach(t => dot(p(cityBy[t].slice(3, 5)), 6, '#fff', '#0c2b30', 3));
  x.restore();
  }
  const conts = new Set(beenIn(C).filter(c => (c.cont !== 'Antarctica' || c.id === 'AQ')).map(c => c.cont)).size, gap = 24, cw = (w - 2 * m - 2 * gap) / 3;
  if (totals()) [[percent(n, set.length) + '%', 'of the world'], [conts, conts === 1 ? 'continent' : 'continents'], [towns.length, towns.length === 1 ? 'city' : 'cities']].forEach(([a, b], i) => {
    const X = m + i * (cw + gap); box(X, sy, cw, 210, 44, L.card); text(a, X + 34, sy + 106, 82); text(b, X + 34, sy + 162, 34, L.soft, 600);
  });
  if (N) {
    if (below !== 'flags') box(m, by, W, bh, 44, L.card);
    pics.forEach(([c, i], j) => {
      const r = j / cols | 0, inRow = r === rows - 1 ? N - r * cols : cols, cx = w / 2 + (j % cols - (inRow - 1) / 2) * sw, cy = by + (below === 'flags' ? 20 : 28) + (r + .5) * sh; x.save(); x.translate(cx, cy);
      if (full) {
        const fw = cell * .88, fh = fw * 2 / 3, edge = () => { x.beginPath(); x.roundRect(-fw / 2, -fh / 2, fw, fh, cell * .1) }; x.save(); edge(); x.clip();
        const off = st(c.id) !== 'been'; if (off) x.globalAlpha = L.dim; x.drawImage(i, -fw / 2, -fh / 2, fw, fh); if (off) { x.globalAlpha = 1; x.globalCompositeOperation = 'saturation'; x.fillStyle = '#808080'; x.fillRect(-fw / 2, -fh / 2, fw, fh) } x.restore(); edge(); x.lineWidth = 1.5; x.strokeStyle = L.ring; x.stroke();
      } else if (below === 'flags') { const z = cell * .4; x.drawImage(i, -z, -z, 2 * z, 2 * z); x.beginPath(); x.arc(0, 0, z, 0, 7); x.lineWidth = 2; x.strokeStyle = L.ring; x.stroke() }
      else { let hsh = 0; for (const ch of c.id) hsh = hsh * 31 + ch.charCodeAt(0); x.rotate(((hsh % 13) - 6) * Math.PI / 180); x.drawImage(i, -cell * .46, -sh * .46, cell * .92, sh * .92) }
      x.restore();
    });
  }
  text('Where have you been?', w / 2, h - 52, 36, L.soft, 600, 'center');
  showCard(k);
}
function setPrefs(p) {
  for (const k in p) pref(k, p[k]);
  if (p.look) look = p.look; if (p.proj) proj = p.proj; if (p.below) below = p.below; if (p.sort) sort = p.sort; if (p.map && p.map !== mapProj) setProj(p.map, true); if (p.mode && p.mode !== mode) setMode(p.mode);
}
const png = () => $('pimg').src.split(',')[1];
async function openShare(what) { hold(true); gridBy = ''; below = PREFS.below.includes(what) ? what : PREFS.below.includes(pref('below')) ? pref('below') : 'flags'; close(); $('shr').hidden = false; $('shr').scrollTop = 0; await Promise.all(['600', '800'].map(w => document.fonts.load(w + ' 40px Overpass'))); picture() }
$('pic').onclick = () => openShare(view === 'az' && 'az'); $('pic2').onclick = openShare;
$('pC').onchange = $('pW').onchange = picture; $('pX').onclick = () => $('shr').hidden = true;
$('sw').onclick = e => { const v = e.target.dataset.w; if (v) { look = v; pref('look', v); picture() } };
$('pP').onclick = e => { const v = e.target.dataset.p; if (v) { proj = v; pref('proj', v); picture() } };
$('pU').onclick = e => { const v = e.target.dataset.u; if (v) { gridBy = v; picture() } };
$('pB').onclick = e => { const v = e.target.dataset.b; if (v) { below = v; pref('below', v); picture() } };
const zoomPic = on => { $('shr').classList.toggle('zoomed', on); $('pZ').setAttribute('aria-label', on ? 'Close the large picture' : 'See the picture larger') };
$('pZ').onclick = () => zoomPic(!$('shr').classList.contains('zoomed'));
const download = () => givePicture($('pimg').src, 'my-country-map.png');
if (!native && !canShare(new File([''], 'map.png', {type: 'image/png'}))) { $('pD').hidden = true; $('pS').lastChild.textContent = 'Save picture' }
$('pS').onclick = () => native ? native.sharePicture(png()) : download();
$('pD').onclick = () => native ? native.savePicture(png()) : download();
$('bOut').onclick = () => { flushNote(); if (native) native.exportBackup(pack()); else saveAs(pack(), 'country-map-backup.json') };
$('unr').onclick = () => swapBack(false);
$('bIn').onclick = () => native ? native.importBackup() : $('bF').click();
$('bF').onchange = async () => { const f = $('bF').files[0]; if (f) window.onBackup(await f.text()); $('bF').value = '' };

// Focus
const WINDOWS = ['add', 'opt', 'col', 'stm', 'sheet', 'psh', 'shr', 'hi', 'tnw', 'trp', 'tst', 'tfd', 'tpn', 'rpk', 'rsh', 'ply', 'tph', 'ask', 'won'].map($), stack = [];
const roomy = matchMedia('(min-width:1100px) and (min-height:521px)');
const refind = f => f.at?.isConnected ? f.at : f.key && document.querySelector(f.key);
new MutationObserver(() => {
  let back = null;
  for (let i = stack.length - 1; i >= 0; i--) if (stack[i].el.hidden) { back = stack[i]; stack.splice(i, 1) }
  WINDOWS.filter(el => !el.hidden && !stack.some(w => w.el === el)).forEach(el => { const at = document.activeElement, d = at?.dataset?.id; stack.push({el, at, key: at?.id ? '#' + at.id : d && `[data-id="${d}"]`}); el.inert = false; if (!el.contains(at)) el.focus({preventScroll: true}) });
  const top = stack[stack.length - 1]?.el, modal = top && (top !== $('sheet') || stack.length > 1);
  [...document.body.children].forEach(e => { if (!['toast', 'warn'].includes(e.id) && e.tagName !== 'SCRIPT') e.inert = !!modal && e !== top && !(roomy.matches && e.id === 'nav' && ['add', 'opt', 'col', 'stm', 'shr', 'psh', 'sheet'].includes(top.id) || (roomy.matches || ['open', 'table'].includes(lay.name)) && e.id === 'map' && ['add', 'opt', 'col'].includes(top.id)) });
  if (back) refind(back)?.focus({preventScroll: true});
  tellBack();
}).observe(document.body, {subtree: true, attributes: true, attributeFilter: ['hidden']});

// A tap beside a country, a place or a new badge closes it
document.addEventListener('click', e => {
  if (e.target === $('won')) return closeWon(); if (![document.body, document.documentElement].includes(e.target)) return;
  if (!$('psh').hidden) closePlace(); else if (!$('sheet').hidden && stack.length > 1) close();
});
window.xyOf = ll => { const b = cv.getBoundingClientRect(), q = mode === 'globe' ? globe()(ll) : (([a, b]) => [a * fk + fx, b * fk + fy])(flat.p(ll)); return [q[0] + b.left, q[1] + b.top] }; // both for the tests
window.areaAt = ll => feats.filter(f => d3.geoContains(f, ll)).map(f => f.id); // for the tests

// Views
const TITLES = {home: 'My Country Map', badges: 'Badges', az: 'A to Z', trips: 'Trips', you: 'My totals', settings: 'Settings'};
function show(v) {
  if (v === 'settings') drawPics();
  if (v !== view) mark(); view = v; for (const k in TITLES) $(k).hidden = k !== v;
  if (wide.matches) $('home').before($('map')); else if ($('map').parentNode !== $('home')) $('home').prepend($('map')); // on phones it scrolls with the list
  $('map').hidden = !wide.matches && v !== 'home'; $('ttl').textContent = TITLES[v];
  $('nav').querySelectorAll('button').forEach(b => b.setAttribute('aria-current', b.dataset.v === (v === 'you' ? 'home' : v)));
  $('pic').hidden = v === 'trips'; $('plus').setAttribute('aria-label', v === 'trips' ? 'New trip or render' : 'Add a country, city or place');
  if (v === 'you') markDot(); if (v === 'trips') TR.draw(); keepPlace();
}
// Android starts the page again when dark mode, text size or language changes, and comes back here
const keepPlace = () => { if (ready) pref('at', JSON.stringify([view, tab, $('hi').hidden ? -1 : hiAt])) };
function backToPlace() {
  try { const [v, t, h] = JSON.parse(pref('at')); if (v in TITLES) show(v); if (['countries', 'cities', 'collections'].includes(t)) setTab(t); if (h > 0 && !$('hi').hidden) { hiHome = opts.home; hiAt = h; drawHi() } } catch {}
  trail.length = 0;
}
$('nav').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { if (LAYERS.some(k => !$(k).hidden)) mark(); close(); closePlace(); $('shr').hidden = true; LAYERS.forEach(k => $(k).hidden = true); page = ''; TR.close(); show(b.dataset.v); $(b.dataset.v).scrollTop = 0 } };
lay.on.push(() => { setBig(false); show(view); drawStamps() });
function render() {
  const was = document.activeElement, box = was?.closest('[id]:not(button)'), key = was !== document.body && was?.tagName === 'BUTTON' && !was.id && Object.entries(was.dataset).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join('');
  if (JSON.stringify(opts) !== built) rebuild(); drawHome(); drawBadges(); drawAz(); checkWon(); drawYou(); drawGoal(); drawList(); drawSheet(); drawOpt(); drawCol(); drawStamps(); TR.draw(); draw(); hiIce();
  if (key && !was.isConnected) (box.querySelector('button' + (was.classList.contains('tick') ? '.tick' : '') + key) || WINDOWS.filter(w => !w.hidden).pop())?.focus({preventScroll: true}); // keep the keyboard's place
}

// Welcome: home, a few choices, then the first countries
let hiAt = 0, hiAdded = '', hiHome = '', hiBeen = true, hiGoal = null;
const guess = () => { try { return new Intl.Locale(navigator.language).region } catch { return '' } };
// Units go by the home country, or the phone's region when no home is set. Britain keeps °C but counts distance in miles
const HOT = ['US', 'LR', 'BS', 'BZ', 'KY', 'PW', 'FM', 'MH'], homeLand = () => opts.home || guess();
window.Units = {hot: () => HOT.includes(homeLand()), miles: () => [...HOT, 'GB'].includes(homeLand()), far: (km, f = n => Math.round(n).toLocaleString('en')) => Units.miles() ? `${f(km / 1.609)}\u00a0mi` : `${f(km)}\u00a0km`};
function hello() { hiAt = 0; hiAdded = ''; hiGoal = {n: goal.n, y: Math.max(goal.y, thisYear())}; hiHome = opts.home; hiBeen = !opts.home || st(opts.home) === 'been'; $('hi').hidden = false; drawHi() }
function hiDone() { pref('hello', '1'); $('hi').hidden = true }
function hiBack() { if (hiAt) { hiAt--; drawHi() } else hiDone() }
// One country only, so these are radio buttons and not the ticks of the lists where many can be picked
const radio = (attr, on, pic, text) => `<button class="tk one ${on ? 'been' : ''}" ${attr} role="radio" aria-checked="${on}"><span class="fl">${pic}</span><span>${text}</span><span class="tick"><i></i></span></button>`;
const hiRow = c => radio(`data-home="${c.id}"`, hiHome === c.id, medalOf(c.id), esc(c.name));
function hiList() {
  const q = plain($('hiQ').value.trim()), all = C.filter(c => c.id !== 'AQ').sort((a, b) => inOrder(a.name, b.name)), first = [hiHome, guess()].map(id => all.find(c => c.id === id)).filter((c, i, a) => c && a.indexOf(c) === i);
  const list = q ? all.filter(c => c.p.includes(q)).sort((a, b) => b.p.startsWith(q) - a.p.startsWith(q)) : [...first, ...all.filter(c => !first.includes(c))];
  $('hiL').innerHTML = list.map(hiRow).join('') || '<p class="none">No country matches.</p>';
  $('hiO').hidden = !hiHome; if (hiHome) $('hiO').firstElementChild.textContent = `Also mark ${byId[hiHome].name} as been`;
}
function drawHi() {
  const seg = (k, v, list) => `<div class="seg" role="group" data-set="${k}">${list.map(([i, t]) => `<button data-v="${i}" aria-pressed="${v === i}">${t}</button>`).join('')}</div>`;
  $('hiN').textContent = `Step ${hiAt + 1} of 4`; $('hiT').textContent = ['Where do you live?', 'Do you like to count countries?', 'A few choices', 'Where have you been?'][hiAt]; $('hiS').textContent = ['Select only one: the country you live in now. You add the countries you’ve been to in step 4.', 'Some travellers love it, others would rather not. You can change it any time in Settings.', 'You can change these later in Settings.', 'Add your countries now, or bring back a backup.'][hiAt];
  $('hiB').innerHTML = [() => `<input id="hiQ" type="search" placeholder="Search countries" aria-label="Search countries" autocomplete="off"><label class="opt" id="hiO" hidden><span></span><input type="checkbox" id="hiC" role="switch" ${hiBeen ? 'checked' : ''}></label><div class="card" id="hiL" role="radiogroup" aria-label="The country you live in now"></div>`,
    () => `<div class="card" id="hiN2" role="radiogroup" aria-label="Count countries">${radio('data-ct="on"', totals(), '<span class="pv"><b>28</b><i></i></span>', 'Yes, show my totals<small>Countries, a goal and how much of the world you’ve seen</small>')}${radio('data-ct="off"', !totals(), '<span class="pv"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7 9 4zM9 4v13M15 7v13"/></svg></span>', 'No, just my map<small>Your places, trips and passport, without totals or goals</small>')}</div><p class="sub">Badges for going back to the same country stay either way.</p>`,
    () => `<div class="card fld num"><span>What to count</span>${seg('c', goal.c, [['un', `${countSet('un').length} countries`], ['all', 'All territories']])}<p class="sub" id="hiW">${COUNT.find(c => c[0] === goal.c)[2]}.</p></div><div class="card fld"><span>Map style</span>${seg('mode', mode === 'globe' ? 'globe' : mapProj, [['ee', 'Equal Earth'], ['merc', 'Mercator'], ['globe', 'Globe']])}</div><div class="card num"><h2>Your goal</h2><div class="form"><label>Countries<input id="hiG" type="number" inputmode="numeric" min="1" max="${countSet().length}" value="${esc(hiGoal.n)}"></label><label>By end of<input id="hiY" type="number" inputmode="numeric" min="${thisYear()}" max="2100" value="${esc(hiGoal.y)}"></label></div></div>`,
    () => `<div class="hero"><span class="fl">${opts.home ? medalOf(opts.home) : '🌍'}</span><p>${opts.home ? `Home is ${esc(byId[opts.home].name)}. ` : ''}Tick each country once and the map fills in. Years, cities, notes and trips can come later.</p></div><button class="btn" data-do="add">Add countries</button><div class="card"><button class="tk" id="hiI" aria-pressed="false"><span class="fl">${medalOf('AQ')}</span><span>Antarctica<small>Been there? It isn’t counted as a country</small></span><span class="tick"><i></i></span></button></div><button class="btn alt" data-do="restore">Restore a backup</button>`][hiAt]();
  if (!hiAt) { hiList(); $('hiQ').oninput = hiList; $('hiC').onchange = () => hiBeen = $('hiC').checked }
  if (hiAt === 2) [['hiG', 'n'], ['hiY', 'y']].forEach(([id, k]) => $(id).oninput = () => hiGoal[k] = $(id).value);
  $('hiP').hidden = !hiAt; $('hiF').textContent = ['Next', 'Next', 'Next', 'Look around first'][hiAt]; $('hiF').classList.toggle('alt', hiAt === 3); $('hi').scrollTop = 0; hiIce();
}
function hiIce() { const b = $('hiI'); if (!b) return; const on = st('AQ') === 'been'; b.classList.toggle('been', on); b.setAttribute('aria-pressed', on) }
function hiNext() {
  if (blocked()) return;
  if (hiAt === 0) {
    const go = () => {
      if (hiAdded && (hiAdded !== hiHome || !hiBeen)) { delete places[hiAdded]; hiAdded = '' } // a home picked by mistake
      opts = {...opts, home: hiHome}; if (hiHome && hiBeen && st(hiHome) !== 'been') { if (!places[hiHome]) hiAdded = hiHome; places[hiHome] = visited(hiHome) } save(); render(); hiAt = 1; drawHi();
    };
    return hiHome && hiBeen ? endPlan(hiHome, 'home', go) : go();
  }
  if (hiAt === 2 && totals()) {
    const n = Math.round(+$('hiG').value), y = Math.round(+$('hiY').value), top = countSet().length;
    if (!(n >= 1 && n <= top)) return toast(`Pick a goal from 1 to ${top}.`); if (!(y >= thisYear() && y <= 2100)) return toast(`Pick a year from ${thisYear()} to 2100.`);
    goal = {...goal, n, y}; save(); render();
  }
  if (hiAt === 3) return hiDone();
  hiAt++; drawHi();
}
$('hiX').onclick = hiDone; $('hiP').onclick = hiBack; $('hiF').onclick = hiNext; $('hiS2').onclick = hello;
$('hiB').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (b.id === 'hiI') return setStatus('AQ', st('AQ') === 'been' ? '' : 'been');
  if (d.ct) { setTotals(d.ct === 'on'); drawHi(); return $('hiB').querySelector(`[data-ct=${d.ct}]`).focus({preventScroll: true}) }
  if (d.home) { hiHome = d.home; hiList(); return $('hiL').querySelector(`[data-home="${d.home}"]`)?.focus({preventScroll: true}) }
  if (d.do === 'add') { hiDone(); show('home'); openAdd('c') } if (d.do === 'restore') { hiDone(); show('home'); $('bIn').click() }
  const k = b.parentElement.dataset.set; if (!k || blocked()) return;
  if (k === 'mode') { if (d.v === 'globe') setMode('globe'); else setProj(d.v) } else { goal = {...goal, c: d.v}; fitGoal(); save(); render(); $('hiW').textContent = COUNT.find(c => c[0] === goal.c)[2] + '.'; $('hiG').max = countSet().length }
  b.parentElement.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', o === b));
};

// Trips
const knownLand = c => typeof c === 'string' && (!!byId[c] || /^_[A-Z]{2}$/.test(c));
function markTrip(stops, year) {
  if (blocked()) return; const old = snap(), was = [tally(), towns.length];
  for (const s of stops) { const c = vis(s.c); if (!byId[c]) continue; if (st(c) !== 'been') places[c] = visited(c); if (year && year <= thisYear()) places[c] = {...places[c], y: yearsOf([...(places[c].y || []), year])}; if (cityBy[s.id] && !towns.includes(s.id)) towns = [...towns, s.id]; if (spotBy[s.id] && !seen.includes(s.id)) { seen = [...seen, s.id]; wish = wish.filter(v => v !== s.id) } }
  save(); render(); told(`Added ${listOf([[tally() - was[0], 'country', 'countries'], [towns.length - was[1], 'city', 'cities']].filter(a => a[0]).map(a => pl(...a))) || 'the places'} to your map`, undoOf(old));
}
const TR = Trips({$, esc, app: {totals,
  trips: () => trips, save: list => { if (blocked()) return false; trips = list; const ok = save(); TR.draw(); return ok }, saved: () => !unsaved && !stale, blocked, pref, toast, ask, plain, flag: medalOf, vis, pin, where, calm, mark: markTrip,
  fresh: (stops, year) => stops.some(s => byId[vis(s.c)] && (st(vis(s.c)) !== 'been' || year && year <= thisYear() && !rec(vis(s.c)).y?.includes(year)) || cityBy[s.id] && !towns.includes(s.id) || spotBy[s.id] && !seen.includes(s.id)),
  land: id => byId[id], lands: () => C, cities: () => T, spots: () => X.filter(p => !GONE.includes(p[0])), rank: t => T.indexOf(t), home: () => opts.home, mine: () => T.filter(t => towns.includes(t[0])),
  feats: () => feats, areaAt: ll => feats.find(f => f.id !== '__' && d3.geoContains(f, ll))?.id || '', borders: () => topojson.mesh(topo, topo.objects.g, (a, b) => a !== b && vis(a.id) !== vis(b.id)).coordinates,
  // Every saved text that may name a photo, so none is deleted that a copy still uses
  known: knownLand, locked: () => !!locked || unsaved || shut, kept: () => { try { return native ? native.load() + native.loadCopy() : Object.values(localStorage).join('\n') } catch { return null } }, stampPics: async ids => { await loadFont(); return (await stampPics(ids.map(id => byId[id]).filter(Boolean), 'light')).map(([c, i]) => [c.id, i]) },
  flagPics: async ids => (await flagPics(ids.map(id => byId[id]).filter(Boolean), 'flags-wide')).map(([c, i]) => [c.id, i]), keep: (blob, name) => saveBlob(blob, name), give: giveFile, canShare,
}});

// Start
const again = location.hash === '#again'; // read now, as the address changes once the page has loaded
async function start() {
  show('home'); readPal();
  try {
    const [cs, t, ts, ps] = await Promise.all(['countries', 'world', 'cities', 'places'].map(u => fetch(`data/${u}.json`).then(r => { if (!r.ok) throw 0; return r.json() })));
    ALL = cs; topo = t; T = ts; X = ps;
    T.forEach(t => { cityBy[t[0]] = t; t.p = plain(t[1] + ' ' + (CITY_ALSO[t[0]] || '')) }); X.forEach(p => spotBy[p[0]] = p); for (const [id, name] of Object.values(SAME)) if (spotBy[id]) spotBy[id].as = [spotBy[id].as, name].filter(Boolean).join(' ');
    ALL.forEach(c => { byId[c.id] = c; c.p = plain(c.name + ', ' + (ALSO[c.id] || '')) });
    rebuild();
  } catch { document.body.classList.add('failed'); $('hb').innerHTML = '<div class="card empty"><h2>The map did not load</h2><p>Check your internet, then try again.</p><button class="btn" id="again">Try again</button></div>'; $('again').onclick = () => location.reload(); return }
  sizeWatch.observe(cv); setMode(mode, true);
  if (W) { setupFlat(); homeFlat() }
  load();
  if (!locked && !pref('hello') && !Object.keys(places).length && !towns.length && !seen.length && !wish.length) hello();
  if (again) backToPlace(); else keepPlace();
  native?.ready?.(); const got = await Promise.all([Medals.open(), Travel.open(), City.open()]); if (got.some(Boolean)) render(); if (sel) drawTravel(); if (!$('hi').hidden && $('hiL')) hiList();
}
start();
}
