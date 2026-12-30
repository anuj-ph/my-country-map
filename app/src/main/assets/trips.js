// The Trips tab. Trips is what you type: names, years, stops and how you got to each. Renders turns a trip into a video, on this device
// and only if wanted. app.js passes in what it shares
window.Trips = ({$, esc, app}) => {
const WAYS = Object.keys(Film.MODES), LINES = [['#ff5436', 'Coral'], ['#ffc93c', 'Yellow'], ['#5fe0c8', 'Mint'], ['#ffffff', 'White']], SPEEDS = ['0.5', '1', '2', '4', '8'], native = window.Android, rec = native || window.Studio;
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, pl = (n, w, s = w + 's') => `${n.toLocaleString('en')} ${n === 1 ? w : s}`, num = n => Math.round(n).toLocaleString('en');
const PIN = 'M12 21.500S5 14.500 5 9.500a7 7 0 0 1 14 0c0 5-7 12-7 12zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5', CAM = 'M4 7.500h3.500L9 5h6l1.500 2.500H20v11H4zM12 9.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7', PLAY = 'M8 5l11 7-11 7z', HOLD = 'M8 5v14M16 5v14', AGAIN = 'M20 12a8 8 0 1 1-2.500-5.800M20 4v4.500h-4.500';
const list = () => app.trips(), find = id => list().find(t => t.id === id), title = t => t.name || 'My trip', yearOf = v => { const y = Math.round(+v); return y >= 1900 && y <= 2100 ? y : 0 }, newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// A trip has a start and end date, as 2026-12-20. y is the year it starts, or a year on its own for older trips
const iso = v => { const d = typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && yearOf(v.slice(0, 4)) && new Date(v); return d && !isNaN(d) && d.toISOString().slice(0, 10) === v ? v : '' };
const dated = (from, to, y) => { from = iso(from); to = iso(to); if (from && to < from) to = ''; y = yearOf((from || to).slice(0, 4)) || yearOf(y); return {from: from || undefined, to: to || undefined, y: y || undefined} };
const say = (d, o) => new Date(d).toLocaleDateString('en-GB', {timeZone: 'UTC', ...o}), D = {day: 'numeric'}, M = {...D, month: 'short'}, F = {...M, year: 'numeric'};
const when = ({from, to, y}) => from && to ? from === to ? say(from, F) : `${say(from, from.slice(0, 7) === to.slice(0, 7) ? D : from.slice(0, 4) === to.slice(0, 4) ? M : F)} to ${say(to, F)}` : from ? `From ${say(from, F)}` : to ? `Until ${say(to, F)}` : y ? String(y) : '';
let cur = null, at = -1, globe = null;

// Photos stay on the device, in the browser's own database. b: large, s: small
const db = () => new Promise((ok, no) => { const q = indexedDB.open('trip-photos', 1); q.onupgradeneeded = () => q.result.createObjectStore('p'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) });
let shelf = null;
const store = async (mode, f) => { const d = await (shelf ??= db().catch(e => { shelf = null; throw e })); return new Promise((ok, no) => { const t = d.transaction('p', mode), r = f(t.objectStore('p')); t.oncomplete = () => ok(r?.result); t.onabort = t.onerror = () => no(t.error) }) };
const getPic = id => store('readonly', s => s.get(id)), dropPics = ids => ids.length && store('readwrite', s => { ids.forEach(id => s.delete(id)) }).catch(() => {});
const photo = async (id, small) => { const p = await getPic(id); if (!p) throw Error('gone'); return createImageBitmap(small ? p.s : p.b) };
async function shrink(blob, whole) {
  const pic = await createImageBitmap(blob), cut = (w, h, X, Y, W, H, q) => new Promise((ok, no) => { const k = document.createElement('canvas'); k.width = w; k.height = h; k.getContext('2d').drawImage(pic, X, Y, W, H, 0, 0, w, h); k.toBlob(b => b ? ok(b) : no(Error('photo')), 'image/jpeg', q) });
  const f = Math.min(1, 1500 / Math.max(pic.width, pic.height)), z = Math.min(pic.width, pic.height); const b = whole ? blob : await cut(Math.round(pic.width * f), Math.round(pic.height * f), 0, 0, pic.width, pic.height, .85), s = await cut(240, 240, (pic.width - z) / 2, (pic.height - z) / 2, z, z, .8); pic.close(); return {b, s};
}
const urls = new Map();
const showPic = async (img, id) => { try { if (!urls.has(id)) urls.set(id, URL.createObjectURL((await getPic(id)).s)); img.src = urls.get(id) } catch { img.replaceWith(Object.assign(document.createElement('span'), {className: 'lost', textContent: 'Photo not on this device'})) } };
const showPics = box => box.querySelectorAll('img[data-pic]').forEach(i => showPic(i, i.dataset.pic));

// What the map and the video need to know
const names = {id: c => app.vis(c), name: c => app.land(app.vis(c))?.name || ''};
const cast = t => t.stops.map(s => ({name: s.n, ll: s.at, c: s.c, by: s.by, pics: s.pics || []}));
// Where land and sea are, for routes and for guessing how you got somewhere
let told = null; const tell = () => { const f = app.feats(); if (f !== told) Film.setWorld(told = f) };
function world() {
  if (globe && !globe.lost) return globe;
  tell(); globe?.cv.remove(); globe = Film.Globe(); if (!globe) return null; globe.dropped = () => setTimeout(revive, 300); globe.sharp = sharp(); globe.shape('all', app.borders()); globe.loaded = () => { if (!$('ply').hidden && !playing && !making) again(); if (!$('tpn').hidden) pinBoard?.draw() }; return globe;
}
const sharp = () => app.pref('sharp') !== 'off', lineOf = () => LINES.some(l => l[0] === app.pref('line')) ? app.pref('line') : LINES[0][0], wideOf = () => app.pref('shape') === 'wide', speedOf = () => +(SPEEDS.includes(app.pref('speed')) ? app.pref('speed') : 1);
// Android can take the graphics away while the app is in the background
function revive() { if (!globe?.lost) return; if (!$('ply').hidden) { if (making) making.off = true; else start() } else if (!$('tpn').hidden) pinBoard?.draw() }
addEventListener('online', () => { if (globe) { globe.retry(); globe.loaded?.() } });
const edge = (id, g) => { if (!id) return null; if (!g.has(id)) { const f = app.feats().find(f => f.id === id); if (!f) return null; const q = f.geometry; g.shape(id, (q.type === 'Polygon' ? [q.coordinates] : q.coordinates).flat()) } return id };
const routes = t => { tell(); return Promise.all(t.stops.slice(1).map((s, i) => Film.route(t.stops[i].at, s.at, s.by))) };

const credit = (id, g) => { const t = g?.close2 ? 'Map: NASA. Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 and 2017)' : 'Map: NASA'; if ($(id).textContent !== t) $(id).textContent = t };

// The tab
const canRender = () => app.pref('renders') !== 'off', ready = () => list().filter(t => t.stops.length > 1); let pane = 'trips';
const line1 = t => { const s = t.stops; return s.length ? s.length === 1 ? s[0].n : s[0].n === s[s.length - 1].n && s.length > 2 ? `${s[0].n} and back, by way of ${s[Math.floor(s.length / 2)].n}` : `${s[0].n} to ${s[s.length - 1].n}` : 'No stops yet' };
const flags = t => [...new Set(t.stops.map(s => names.id(s.c)).filter(Boolean))].map(c => app.flag(c)).filter(Boolean).slice(0, 12).join(' ');
const byDate = ts => [...ts].sort((a, b) => (b.from || b.to || String(b.y || '')).localeCompare(a.from || a.to || String(a.y || '')));
function draw() {
  const ts = list(); if (!canRender()) pane = 'trips'; $('tSeg').hidden = !canRender(); $('tSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === pane)); $('tPa').hidden = pane !== 'trips'; $('tPb').hidden = pane === 'trips';
  const S = ts.flatMap(t => t.stops), lands = new Set(S.map(s => names.id(s.c)).filter(Boolean)).size, fig = (n, w) => `<div class="card"><b class="fig">${n}</b><span>${w}</span></div>`; $('tFig').hidden = !ts.length; $('tFig').innerHTML = fig(ts.length, ts.length === 1 ? 'trip' : 'trips') + (app.totals() ? fig(lands, lands === 1 ? 'country' : 'countries') : '');
  // Newest first, by date
  $('tL').innerHTML = byDate(ts).map(t => `<div class="swipe"><span aria-hidden="true">Delete</span><button class="card my trip" data-trip="${esc(t.id)}"><span class="ch"><h2>${esc(title(t))}</h2></span>${when(t) && `<strong>${when(t)}</strong>`}<span class="sub">${esc(line1(t))}${t.stops.length ? `, ${pl(t.stops.length, 'stop')}` : ''}</span>${flags(t) && `<span class="flags" aria-hidden="true">${flags(t)}</span>`}</button></div>`).join('')
    || `<div class="card empty"><h2>Keep your trips</h2><p>Name a trip, add its dates and your stops in order. Your trips are part of your backup.</p></div>`;
  $('tNew').lastChild.textContent = 'Add your first trip'; $('tNew').hidden = !!ts.length;
  if (!$('trips').hidden) { if (pane === 'renders') drawRenders(); setTimeout(tidy, 3000) } if (cur) { if (find(cur.id)) { cur = find(cur.id); if (!$('trp').hidden) drawTrip(); if (!$('ply').hidden) drawShots() } else shut() }
}
$('tSeg').onclick = e => { const p = e.target.closest('button')?.dataset.p; if (p) { pane = p; draw(); $('trips').scrollTop = 0 } };
// A new trip starts with its name and dates
const newTrip = $('tNew').onclick = () => { if (app.blocked()) return; if (list().length >= 200) return app.toast('You can keep up to 200 trips.'); $('tnw').hidden = false; $('nwE').min = $('nwS').value; $('nwN').focus() };
$('nwX').onclick = () => back(); $('tnw').onclick = e => { if (e.target === $('tnw')) back() }; $('nwN').onkeydown = e => { if (e.key === 'Enter') e.target.blur() };
// The end can't come before the start. A start moved past the end takes the end along, so the trip keeps its length. An end moved before the start goes back to what it was
const set = {}; // the dates last accepted, by field
function order(from, to, moved) {
  const a = $(from).value, b = $(to).value, day = 864e5; if (a && !iso(a) || b && !iso(b)) return false; // a year still being typed
  if (a && b && b < a) { if (moved === to) { $(to).value = set[to] >= a ? set[to] : ''; app.toast('The end date is before the start date.') } else { $(to).value = new Date(+new Date(a) + (set[from] && set[from] <= b ? new Date(b) - new Date(set[from]) : 0)).toISOString().slice(0, 10); app.toast(`End date moved to ${say($(to).value, F)}`) } }
  set[from] = $(from).value; set[to] = $(to).value; $(to).min = a; return true;
}
$('nwS').onchange = $('nwE').onchange = e => order('nwS', 'nwE', e.target.id);
// What was typed stays in the form until the trip is made
const wipe = () => { for (const k of ['nwN', 'nwS', 'nwE']) { $(k).value = ''; delete set[k] } };
$('nwG').onclick = () => { if (app.blocked()) return; const t = {id: newId(), name: $('nwN').value.trim().slice(0, 60), ...dated($('nwS').value, $('nwE').value), stops: []}; document.activeElement?.blur?.(); $('tnw').hidden = true; wipe(); app.save([t, ...list()]); openTrip(t.id); findStop() };
$('tL').onclick = e => { const id = e.target.closest('[data-trip]')?.dataset.trip; if (id && !slid) openTrip(id) };
// A trip pushed to the left with a finger is deleted, and can be brought back for a few seconds. One held down asks first
let slid = false, held = 0;
{
  let card = null, hold = 0, x = 0, y = 0, dx = 0, t0 = 0; const place = v => { dx = Math.min(0, v); card.style.transform = dx ? `translateX(${dx}px)` : ''; card.parentElement.classList.toggle('on', dx < 0); card.parentElement.classList.toggle('far', far()) };
  const far = () => -dx > card.offsetWidth * .4 || -dx > 60 && -dx / (performance.now() - t0) > .7;
  const late = () => new Promise(r => setTimeout(r, 400)); // an animation can be held up
  const drop = async (c, home) => { const w = c.parentElement, id = c.dataset.trip, ms = app.calm ? 1 : 170, go = home ? 'none' : 'translateX(-105%)'; await Promise.race([c.animate([{transform: c.style.transform || 'none'}, {transform: go}], {duration: ms, easing: 'ease-out'}).finished.catch(() => {}), late()]); c.style.transform = home ? '' : go;
    if (home) return w.classList.remove('on', 'far'); await Promise.race([w.animate([{height: w.offsetHeight + 'px'}, {height: 0}], {duration: ms, easing: 'ease-in-out'}).finished.catch(() => {}), late()]); if (!remove(id)) { c.style.transform = ''; w.classList.remove('on', 'far') } };
  $('tL').addEventListener('pointerdown', e => { slid = false; if (card || e.pointerType === 'mouse' || !e.isPrimary) return; const c = e.target.closest('.trip'); if (!c) return; card = c; x = e.clientX; y = e.clientY; dx = 0; t0 = performance.now(); clearTimeout(hold); hold = setTimeout(() => { if (card !== c || slid) return; card = null; slid = true; const t = find(c.dataset.trip); if (t) askDelete(t) }, 550) });
  $('tL').addEventListener('pointermove', e => { if (!card || !e.isPrimary) return; const a = e.clientX - x, b = Math.abs(e.clientY - y); if (!slid) { if (b > 12 && b > -a || a > 12) { card = null; clearTimeout(hold); return } if (a > -12 || -a < b * 1.3) return; slid = true; card.setPointerCapture?.(e.pointerId) } place(a + 12) });
  const end = go => e => { if (!card || !e.isPrimary) return; clearTimeout(hold); const c = card, yes = go && slid && far(); card = null; if (slid) drop(c, !yes || app.blocked()) }; $('tL').addEventListener('pointerup', end(true)); $('tL').addEventListener('pointercancel', end(false)); $('tL').addEventListener('contextmenu', e => { if (e.target.closest('.trip')) e.preventDefault() });
}
async function askDelete(t) {
  const pics = t.stops.flatMap(s => s.pics || []); if (app.blocked() || !await app.ask(`Delete ${title(t)}?`, ['The trip and its stops are removed.', ...(pics.length ? ['Its photos are removed from this app. Your own copies are not touched.'] : []), ...(rendersOf(t.id).length ? ['Videos you made of it stay in Renders.'] : [])], 'Delete')) return;
  app.save(list().filter(o => o.id !== t.id)); shut(); sweep(pics);
}
function remove(id) {
  const old = list(), i = old.findIndex(t => t.id === id), t = old[i]; if (!t || app.blocked()) return false; const pics = t.stops.flatMap(s => s.pics || []); held = Date.now() + 9000; app.save(old.filter(o => o.id !== id)); if (pics.length) setTimeout(() => sweep(pics), 9000);
  app.toast(`${title(t)} deleted`, () => { if (!find(id)) app.save([...list().slice(0, i), t, ...list().slice(i)]) }); return true;
}

// One trip
function openTrip(id) { cur = find(id); $('trp').hidden = false; $('trp').scrollTop = 0; drawTrip() }
const LAYERS = ['tnw', 'snp', 'trp', 'tst', 'tfd', 'tpn', 'rpk', 'rsh', 'ply', 'tph'];
function shut() { cur = null; at = -1; LAYERS.forEach(k => $(k).hidden = true); draw() }
async function drawTrip() {
  const t = cur; if (document.activeElement !== $('tpN')) $('tpN').value = t.name; for (const [k, v] of [['tpF', t.from], ['tpT', t.to]]) if (document.activeElement !== $(k)) $(k).value = v || ''; $('tpT').min = t.from || ''; const S = t.stops, none = !S.length;
  $('tpV').hidden = S.length < 2 || !canRender(); $('tpZ').hidden = none; $('tpM').hidden = !app.fresh(S, t.y);
  const meta = legs => { const lands = new Set(S.map(s => names.id(s.c)).filter(Boolean)).size; $('tpS').textContent = none ? 'Add the places you went, in order.' : [!t.from && !t.to && t.y, pl(S.length, 'stop'), lands && pl(lands, 'country', 'countries'), legs?.length && Units.far(legs.reduce((s, l) => s + l.km, 0), num)].filter(Boolean).join(', ') };
  const row = (s, i, legs) => (i ? `<div class="tgap"><button class="tleg" data-way="${i}" aria-label="${Film.MODES[s.by]}${legs ? `, ${Units.far(legs[i - 1].km, num)}` : ''} to ${esc(s.n)}. Change">${Film.iconSvg(s.by)}<span>${Film.MODES[s.by]}${legs ? `, ${Units.far(legs[i - 1].km, num)}` : ''}</span></button><button class="tadd" data-gap="${i}" aria-label="Add a stop between ${esc(S[i - 1].n)} and ${esc(s.n)}">+</button></div>` : '')
    + `<button class="tstop" data-stop="${i}"><span class="tpic"><span class="fl">${s.c ? app.flag(names.id(s.c)) : ''}</span></span><span>${esc(s.n)}<small>${esc(names.name(s.c) !== s.n ? names.name(s.c) : '')}</small></span><span class="chev">›</span></button>`;
  const fill = legs => { const y = $('trp').scrollTop, f = document.activeElement?.dataset?.stop; $('tpL').hidden = none; $('tpL').innerHTML = S.map((s, i) => row(s, i, legs)).join(''); $('trp').scrollTop = y; if (f !== undefined) $('tpL').querySelector(`[data-stop="${f}"]`)?.focus({preventScroll: true}) };
  meta(); fill(); if (none) return; const legs = await routes(t); if (cur !== t) return; meta(legs); fill(legs);
}
function put(change) { if (app.blocked()) return false; const t = {...cur, ...change}; app.save(list().map(o => o.id === t.id ? t : o)); return true }
// The name still being typed, put into another tab's trips
const typing = all => { const box = document.activeElement, t = cur && !$('trp').hidden && Array.isArray(all) && all.find(t => t?.id === cur.id), v = box?.value?.trim().slice(0, 60); if (!t) return false; if (box === $('tpN')) t.name = v; else if (box === $('tsN') && v && t.stops?.[at]?.n === cur.stops[at]?.n) t.stops[at].n = v; else return false; return true };
$('tpN').onchange = () => put({name: $('tpN').value.trim().slice(0, 60)}); $('tpN').onkeydown = e => { if (e.key === 'Enter') e.target.blur() };
$('tpF').onchange = $('tpT').onchange = e => { set.tpF = cur.from; set.tpT = cur.to; if (order('tpF', 'tpT', e.target.id)) put(dated($('tpF').value, $('tpT').value, cur.from || cur.to ? 0 : cur.y)) };
$('tpX').onclick = () => back(); $('tpA').onclick = () => findStop(); $('tpM').onclick = () => app.mark(cur.stops, cur.y); // Every change is kept as it is made, so this only says so and goes back to the list
$('tpE').onclick = () => { document.activeElement?.blur?.(); if (app.blocked()) return; pane = 'trips'; shut(); if (!app.locked()) app.toast('Trip saved') };
$('tpZ').onclick = () => askDelete(cur);
$('tpL').onclick = e => { const d = e.target.closest('button')?.dataset; if (d) d.gap ? findStop(+d.gap) : openStop(+(d.stop ?? d.way)) };
$('tpV').onclick = async () => { const t = cur; if (app.pref('renders') !== 'on') { if (!await app.ask('Turn on renders?', ABOUT, 'Turn on')) return; app.pref('renders', 'on') } if (cur === t) openFilm(t.id) };

// One stop
function openStop(i) { at = i; $('tst').hidden = false; $('tst').scrollTop = 0; drawStop() }
function drawStop() {
  const s = cur?.stops[at]; if (!s) { $('tst').hidden = true; return }
  $('tsF').innerHTML = s.c ? app.flag(names.id(s.c)) : ''; if (document.activeElement !== $('tsN')) $('tsN').value = s.n; $('tsS').textContent = [`Stop ${at + 1} of ${cur.stops.length}`, names.name(s.c)].filter(Boolean).join(', ');
  $('tsW').hidden = !at; $('tsM').innerHTML = WAYS.map(w => `<button data-by="${w}" aria-pressed="${s.by === w}">${Film.iconSvg(w)}${Film.MODES[w]}</button>`).join('');
  $('tsU').disabled = at < 1; $('tsD').disabled = at > cur.stops.length - 2;
}
const edit = (i, change) => { const ok = put({stops: cur.stops.map((s, j) => j === i ? {...s, ...change} : s)}); if (!$('tst').hidden) drawStop(); return ok };
function shift(by) { const S = [...cur.stops], [s] = S.splice(at, 1); S.splice(at + by, 0, s); at += by; if (put({stops: ways(S)})) drawStop() }
const ways = S => { tell(); const out = []; for (const s of S) out.push(out.length && !s.by ? {...s, by: guess(out[out.length - 1], s)} : s); return out };
// Far or across the sea: a flight. A short crossing: a boat. Next door: on foot
const guess = (a, b, was = a.by) => { const d = Film.km(Film.vec(a.at), Film.vec(b.at)), wet = Film.wet(a.at, b.at); return d > 700 || wet > .3 && d > 160 ? 'plane' : d < 3.5 ? 'walk' : wet > .3 ? 'boat' : ['train', 'car', 'bus', 'bike'].includes(was) ? was : 'car' };
$('tsN').onchange = () => { const n = $('tsN').value.trim().slice(0, 60); if (n) edit(at, {n}); else $('tsN').value = cur.stops[at].n }; $('tsN').onkeydown = e => { if (e.key === 'Enter') $('tsN').blur() };
$('tsX').onclick = () => back(); $('tsA').onclick = () => { $('tst').hidden = true; findStop(at) }; $('tsU').onclick = () => shift(-1); $('tsD').onclick = () => shift(1);
$('tsM').onclick = e => { const w = e.target.closest('[data-by]')?.dataset.by; if (w) edit(at, {by: w}) };
$('tsR').onclick = () => { if (app.blocked()) return; const old = cur, i = at, s = cur.stops[i]; $('tst').hidden = true; if (put({stops: ways(cur.stops.filter((_, j) => j !== i))})) { setTimeout(() => sweep(s.pics || []), 9000); app.toast(`${s.n} removed`, () => { const t = find(old.id); if (t) app.save(list().map(o => o.id === old.id ? {...o, stops: ways([...o.stops.slice(0, i), s, ...o.stops.slice(i)])} : o)) }) } };
// Deletes photos that no trip uses any more
function sweep(ids) { if (!app.saved()) return; const used = new Set(list().flatMap(t => t.stops.flatMap(s => s.pics || []))); return dropPics(ids.filter(id => !used.has(id))) }
let swept = false;
// Monaco and other city states added before 6.7 were a few km off, sometimes out at sea
function mend() {
  let n = 0; const T = list().map(t => ({...t, stops: t.stops.map(s => { const c = !s.id && app.land(names.id(s.c)); if (!c || s.n !== c.name || s.at[0] !== c.ll[0] || s.at[1] !== c.ll[1]) return s; const at = heart(c); if (at === c.ll) return s; n++; return {...s, at} })})); if (n) app.save(T);
}
async function tidy() { if (swept || !list().length || app.locked() || Date.now() < held) return; swept = true; mend(); try { const all = await store('readonly', s => s.getAllKeys()), kept = app.kept(); if (kept === null) return; await sweep(all.filter(id => !kept.includes(id))) } catch {} }
// Finding a place. The big list opens with the search and stays on the device
let found = [], book = null;
let gap = 0; // where the new stop goes
function findStop(i = cur.stops.length) {
  if (cur.stops.length >= 200) return app.toast('A trip can have up to 200 stops.'); gap = i; const a = cur.stops[i - 1], b = cur.stops[i]; $('tfS').hidden = !b; $('tfS').textContent = b ? a ? `Between ${a.n} and ${b.n}` : `Before ${b.n}` : '';
  $('tfd').hidden = false; $('tfd').scrollTop = 0; $('tfQ').value = ''; drawFind(); setTimeout(() => $('tfQ').focus()); openBook();
}
let failed = false; // the big list did not open
function openBook() { if (book) return; failed = false; return Atlas.open().then(b => { book = b; failed = !b; if (!$('tfd').hidden) drawFind() }) }
// Where a country is as a stop. For a city state that is the city, as the middle of the country is only roughly known
const heart = c => app.cities().find(t => t[1] === c.name && names.id(t[2]) === c.id)?.slice(3, 5) || c.ll;
const asCity = t => ({n: t[1], sub: [t[5], names.name(t[2])].filter(Boolean).join(', '), at: [t[3], t[4]], c: t[2], id: t[0], ic: app.flag(names.id(t[2]))}), asSpot = p => ({n: p[10] && p[10].length < p[1].length ? p[10] : p[1], sub: app.where(p), at: [p[3], p[4]], c: p[2][0], id: p[0], ic: app.pin(p), raw: 1}), asLand = c => ({n: c.name, sub: 'Country', at: heart(c), c: c.id, id: '', ic: app.flag(c.id)});
const asPlace = p => ({n: p.n, sub: [p.k, p.r !== names.name(p.c) && p.r !== p.n && p.r, names.name(p.c)].filter(Boolean).join(', '), at: p.at.map(v => +v.toFixed(3)), c: p.c, id: '', ic: app.flag(names.id(p.c))});
const near = () => (cur?.stops[gap - 1] || cur?.stops[gap])?.at;
// The place that the last words of a search name, such as El Nido in "papaya beach el nido"
function area(words) {
  const f = Atlas.fold(words).trim(); if (f.length < 3) return null; const at = near(), is = (name, p) => p.startsWith(f) && Atlas.fold(name).trim() === f, t = app.cities().filter(t => is(t[1], t.p)).sort((a, b) => at ? Atlas.km(at, [a[3], a[4]]) - Atlas.km(at, [b[3], b[4]]) : 0)[0], c = app.lands().find(c => is(c.name, c.p)); if (c) return {land: c.id};
  if (t) return {at: [t[3], t[4]]}; const p = Atlas.seek(book, words, {near: at, limit: 1})[0]; return p?.whole ? {at: p.at} : null;
}
const bare = s => s.replace(/ (national park|islands?|falls|beach|city|valley|province|mountains?|lake|castle|bay|town)$/, '').replaceAll(' ', '');
// Best first: how well the name fits, how well known the place is, and how near it is to the last stop
function match(text) {
  const q = app.plain(text), f = Atlas.fold(text).trim(), t = f.replaceAll(' ', ''); if (!t) return []; const at = near(), alias = book?.city.get(t), out = [], loose = t.length > 4;
  const close = p => { if (!at) return 0; const d = Atlas.km(at, p); return d < 150 ? 60 : d < 600 ? 40 : d < 2000 ? 12 : 0 };
  // whole: the name itself, or another name for it. also: its other names, separated by commas
  const fits = (name, also = '') => { const n = Atlas.fold(name).trim(), k = n.replaceAll(' ', ''); return k === t ? 200 : bare(n) === t ? 185 : also.split(',').some(a => Atlas.fold(a).replaceAll(' ', '') === t) ? 150 : k.startsWith(t) ? 95 : ` ${n}`.includes(` ${f}`) ? 60 : ` ${Atlas.fold(also)}`.includes(` ${f}`) ? 45 : 25 };
  let sure = false; const add = (o, fit, fame, more = 0) => { if (fit > 149) sure = true; out.push({...o, s: (fit === 200 && fame < 80 ? loose ? 185 : 130 : fit) + fame + close(o.at) + more}) }, has = o => o.p.includes(q) || t.length > 2 && (o.q ??= Atlas.fold(o.p).replaceAll(' ', '')).includes(t);
  app.cities().forEach((c, i) => { if (has(c) || c[0] === alias) add(asCity(c), c[0] === alias ? 150 : fits(c[1], c.p.slice(app.plain(c[1]).length)), Math.min(150, 115 - Math.min(50, i / 30) + (book?.star.has(c[0]) ? 60 : 0))) });
  for (const c of app.lands()) if (has(c)) add(asLand(c), fits(c.name, c.p), 140); for (const p of app.spots()) if (has(p)) add(asSpot(p), Math.max(fits(p[1], p.as), p[10] ? fits(p[10]) : 0, fits(p[1].split(/, | and /)[0]) - 5), 105);
  if (book) for (const p of Atlas.search(book, text, area, at, sure)) add(asPlace(p), {170: 200, 160: 150, 100: 95, 90: 70, 85: 60}[p.base] || 45, p.w * .5, p.here ? 400 : 0);
  out.sort((a, b) => b.s - a.s); const key = o => bare(Atlas.fold(o.n).trim()), list = []; for (const o of out) { const k = key(o); if (!list.some(a => a.k === k && Atlas.km(a.at, o.at) < 25)) list.push({...o, k}); if (list.length > 39) break } return list;
}
function drawFind() {
  const text = $('tfQ').value.trim(), S = gap ? cur.stops.slice(0, gap) : cur.stops.slice(0, 1), last = S[S.length - 1]; let head = 'Matches';
  if (text) found = match(text);
  else if (S.length) { head = 'Nearby and earlier stops'; const v = Film.vec(last.at), back = S.slice(0, -1).filter((s, i, a) => s.n !== last.n && a.findIndex(o => o.n === s.n) === i).slice(0, 3).map(s => ({n: s.n, sub: s === S[0] ? 'Back to the start' : 'Earlier stop', at: s.at, c: s.c, id: s.id, ic: s.c ? app.flag(names.id(s.c)) : ''})); found = [...back, ...app.cities().map(t => [Film.km(v, Film.vec([t[3], t[4]])), t]).filter(d => d[0] > 15 && d[0] < 900).sort((a, b) => a[0] - b[0]).slice(0, 60).sort((a, b) => app.rank(a[1]) - app.rank(b[1])).slice(0, 14).map(d => asCity(d[1]))] }
  else { head = 'Start from'; const home = app.home(), mine = app.mine(); found = [...app.cities().filter(t => home && names.id(t[2]) === home).slice(0, 6), ...mine.slice(0, 10)].filter((t, i, a) => a.indexOf(t) === i).map(asCity); if (!found.length) found = app.cities().slice(0, 14).map(asCity) }
  const row = (key, icon, name, sub) => `<button class="item" ${key}><span class="fl">${svg(icon)}</span><span>${name}<small>${sub}</small></span></button>`;
  const pin = row('data-pin="1"', PIN, 'Put a pin on the map', 'For anywhere that is not on the list');
  const rows = found.map((o, i) => `<button class="item" data-f="${i}"><span class="fl">${o.ic}</span><span>${esc(o.n)}<small>${esc(o.sub)}</small></span></button>`).join('');
  $('tfR').innerHTML = text ? (rows ? `<h3>${head}</h3>` + rows : `<p class="none">${book ? 'Not on the list.' : failed ? 'Only cities and UNESCO sites can be searched right now.' : 'Looking…'}</p>`) + (failed ? row('data-again="1"', AGAIN, 'Try the full list again', 'It did not open. In a browser it needs internet the first time') : '') + pin : pin + (rows ? `<h3>${head}</h3>` + rows : '');
}
$('tfQ').oninput = () => { drawFind(); $('tfd').scrollTop = 0 }; $('tfQ').onkeydown = e => { if (e.key === 'Enter') $('tfQ').blur() }; $('tfX').onclick = () => back();
$('tfR').onclick = e => { const d = e.target.closest('button')?.dataset; if (!d) return; if (d.pin) return openPin(); if (d.again) { openBook(); return drawFind() } const o = found[+d.f]; addStop({n: o.n.slice(0, 60), at: o.at, c: o.c, id: o.id}) };
function addStop(s) {
  tell(); const S = [...cur.stops], a = S[gap - 1], b = S[gap], one = {...s, ...(a ? {by: guess(a, s, b?.by || a.by)} : {}), pics: []};
  // The way to the next stop was a guess for a longer leg, so it is guessed again. One that was chosen stays
  if (a && b && b.by === guess(a, b)) S[gap] = {...b, by: guess(one, b)}; S.splice(gap, 0, one); if (!put({stops: ways(S)})) return;
  $('tfd').hidden = $('tpn').hidden = true; (b ? $('tpL').querySelector(`[data-stop="${gap}"]`) : $('tpA')).scrollIntoView({block: b ? 'center' : 'nearest'});
}

// A pin for anywhere else
let pinBoard = null;
async function openPin() {
  if (!world()) return app.toast('This device can’t draw the map.'); globe.retry(); $('tnH').checked = sharp(); $('tpn').hidden = false; $('tnN').value = $('tfQ').value.trim(); if (!pinBoard) { pinBoard = Film.Board($('tnC'), (x, c) => { x.setTransform(1, 0, 0, 1, 0, 0); const g = world(); if (g) x.drawImage(g.draw(c, [['all', .4, true]]), 0, 0); credit('tnG', g) }); pinBoard.moved = where; pinBoard.tap = ll => { if (ll) { pinBoard.at = Film.vec(ll); where(); pinBoard.draw() } } }
  const S = cur.stops, ll = near() || app.land(app.home())?.ll || [15, 25]; pinBoard.at = Film.vec(ll); pinBoard.w = (S.length ? 900 : 5000) / 6371; where(); requestAnimationFrame(() => { pinBoard.size(); pinBoard.draw() });
  await globe.need(pinBoard.cam()); if (globe.bare && !$('tpn').hidden) app.toast('The map needs internet the first time it is used in a browser.');
}
$('tnH').onchange = () => { app.pref('sharp', $('tnH').checked ? 'on' : 'off'); globe.sharp = sharp(); pinBoard.draw() };
const spot = () => Film.geo(pinBoard.at), where = () => { const id = app.areaAt(spot()); $('tnS').textContent = id ? app.land(id)?.name || '' : 'At sea' };
$('tnX').onclick = () => back(); $('tnI').onclick = () => pinBoard.zoom(.6); $('tnO').onclick = () => pinBoard.zoom(1.7);
$('tnA').onclick = () => { const [l, p] = spot(), id = app.areaAt([l, p]) || ''; addStop({n: $('tnN').value.trim().slice(0, 60) || app.land(id)?.name || 'At sea', at: [+l.toFixed(3), +p.toFixed(3)], c: id, id: ''}) };

// Renders: the videos made so far, kept by the app until deleted
const ABOUT = ['Play a trip across a satellite globe with your photos, and make a video of it.', 'Videos are made and kept on this device. The map loads sharper pictures from the internet, which you can turn off.'];
let vids = [], shown = null; const still0 = id => native ? 'render/' + id : rec.picture(id);
const allRenders = () => { try { return JSON.parse(rec.renders()).filter(v => v && typeof v.id === 'string').sort((a, b) => b.t - a.t) } catch { return [] } }, rendersOf = id => allRenders().filter(v => v.trip === id);
const mb = n => `${Math.max(1, Math.round(n / 1e6)).toLocaleString('en')}\u00a0MB`, day = v => new Date(v.t).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'}), about = v => `${clock(v.s)}, ${mb(v.b)}`;
function drawRenders() {
  const on = app.pref('renders') === 'on'; $('rnI').hidden = on; $('rnO').hidden = !on; if (!on) return; vids = allRenders(); const none = !ready().length; $('rnA').hidden = none || !!vids.length; $('rnF').hidden = !vids.length; $('rnF').innerHTML = `<div class="card"><b class="fig">${vids.length}</b><span>${vids.length === 1 ? 'video' : 'videos'}</span></div><div class="card"><b class="fig">${Math.max(1, Math.round(vids.reduce((n, v) => n + v.b, 0) / 1e6))}</b><span>MB on this device</span></div>`;
  $('rnL').innerHTML = vids.map((v, i) => `<button data-v="${i}"><img alt="" src="${esc(still0(v.id))}"><span>${esc(String(v.n))}<small>${day(v)}</small><small>${about(v)}</small></span></button>`).join('');
  $('rnE').textContent = vids.length ? 'Videos are not part of a backup.' : none ? 'Add a trip with at least two stops first. Then make a video of it here.' : 'Pick a trip, add photos if you like, and make a video. It stays here until you delete it.';
}
$('rnY').onclick = () => { app.pref('renders', 'on'); draw() }; $('rnN').onclick = () => { app.pref('renders', 'off'); draw(); app.toast('Renders is hidden. You can turn it on in Settings.') };
const newRender = $('rnA').onclick = () => { const ts = ready(); if (ts.length === 1) return openFilm(ts[0].id); $('rpL').innerHTML = ts.map(t => `<button class="item" data-trip="${esc(t.id)}"><span></span><span>${esc(title(t))}<small>${esc([when(t), line1(t)].filter(Boolean).join(', '))}</small></span></button>`).join(''); $('rpk').hidden = false };
$('rpL').onclick = e => { const id = e.target.closest('[data-trip]')?.dataset.trip; if (id) { $('rpk').hidden = true; openFilm(id) } };
$('rnL').onclick = e => { const v = vids[e.target.closest('[data-v]')?.dataset.v]; if (v) openRender(v) };
function openRender(v) { shown = v; $('rsT').textContent = v.n; $('rsS').textContent = `${day(v)}, ${about(v)}, no sound`; $('rsI').src = still0(v.id); unwatch(); $('rsP').classList.toggle('lying', !!v.w); $('rsh').hidden = false }
// In a browser the video plays right there, in place of its picture
let link = ''; function unwatch() { $('rsV').pause(); $('rsV').removeAttribute('src'); $('rsV').load(); if (link) URL.revokeObjectURL(link); link = ''; $('rsV').hidden = true; $('rsP').hidden = $('rsW').hidden = false }
const fileOf = async v => { try { const b = await rec.file(v.id); if (b) return b } catch {} app.toast('This video is no longer in this browser.') };
async function watch(v) { if (native) return native.watchRender(v.id); const b = await fileOf(v); if (!b || shown !== v || $('rsh').hidden) return; unwatch(); const e = $('rsV'); e.classList.toggle('lying', !!v.w); e.src = link = URL.createObjectURL(b); e.hidden = false; $('rsP').hidden = $('rsW').hidden = true; e.focus({preventScroll: true}); e.play().catch(() => {}) }
const share = async v => { if (native) return native.shareRender(v.id); const b = await fileOf(v); if (b) app.give(b, v.n + '.mp4') }, saveVid = async v => { if (native) return native.saveRender(v.id); const b = await fileOf(v); if (b) app.keep(b, v.n + '.mp4') };
if (!native) { new MutationObserver(() => { if ($('rsh').hidden) unwatch() }).observe($('rsh'), {attributeFilter: ['hidden']}); rec.ready.then(() => draw()); if (!app.canShare(new File([''], 'a.mp4', {type: 'video/mp4'}))) { $('rsF').hidden = $('plD').hidden = true; $('plF').lastChild.textContent = 'Save video' } }
$('rsW').onclick = $('rsP').onclick = () => watch(shown); $('rsF').onclick = () => share(shown); $('rsD').onclick = () => saveVid(shown);
$('rsZ').onclick = async () => { const v = shown; if (!await app.ask('Delete this video?', ['It is removed from this app. Copies you saved or shared are not touched, and your trip stays.'], 'Delete')) return; rec.dropRender(v.id); $('rsh').hidden = true; draw(); app.toast('Video deleted') };
for (const [k, x] of [['rpk', 'rpX'], ['rsh', 'rsX']]) { $(x).onclick = () => back(); $(k).onclick = e => { if (e.target === $(k)) back() } }

// The photos of one stop, only used in videos
let fresh = false; // photos changed since the film was drawn
function drawShots() { $('plJ').innerHTML = cur.stops.map((s, i) => `<button class="tstop" data-shot="${i}"><span class="tpic">${s.pics?.length ? `<img alt="" data-pic="${esc(s.pics[0])}">` : svg(CAM)}</span><span>${esc(s.n)}<small>${s.pics?.length ? pl(s.pics.length, 'photo') : 'Add photos'}</small></span><span class="chev">›</span></button>`).join(''); showPics($('plJ')) }
$('plJ').onclick = e => { const i = e.target.closest('[data-shot]')?.dataset.shot; if (i !== undefined) { pause(); at = +i; $('tph').hidden = false; $('tph').scrollTop = 0; drawPics() } };
function drawPics() {
  const s = cur?.stops[at]; if (!s) { $('tph').hidden = true; return } const p = s.pics || []; $('tqN').textContent = s.n; $('tqS').textContent = p.length ? `${p.length} of 12 photos` : 'Up to 12 photos';
  $('tqP').innerHTML = p.map((id, j) => `<span><img alt="Photo ${j + 1}" data-pic="${esc(id)}"><button data-off="${j}" aria-label="Remove photo ${j + 1}">×</button></span>`).join('') + (p.length < 12 ? `<button class="addp" data-add="1">${svg(CAM)}Add photos</button>` : ''); showPics($('tqP'));
}
$('tqX').onclick = () => back();
$('tqP').onclick = e => { const d = e.target.closest('button')?.dataset; if (!d) return; if (d.add) { if (!app.blocked()) { aim(); if (native) native.pickPhotos(); else $('tqF').click() } } else if (d.off) { const p = [...cur.stops[at].pics], [id] = p.splice(+d.off, 1); if (edit(at, {pics: p})) { fresh = true; drawPics(); sweep([id]) } } };
// Remembers which stop the photos are for, as the phone can take a while or even restart the app behind its photo picker
const aim = () => { const p = cur?.stops[at]; try { localStorage.aim = JSON.stringify({t: cur.id, i: at, n: p.n, at: p.at}) } catch {} };
const aimed = () => { try { const a = JSON.parse(localStorage.aim), t = find(a.t), is = s => s && s.at[0] === a.at[0] && s.at[1] === a.at[1], i = is(t?.stops[a.i]) ? a.i : t ? t.stops.findIndex(is) : -1; return i < 0 ? null : [a.t, i] } catch { return null } };
async function take(blobs, missed = 0) {
  const to = aimed(); if (!to) return app.toast('The stop for those photos is no longer there.'); const [t, first] = to, room = 12 - (find(t).stops[first].pics?.length || 0), ids = []; let bad = missed; if (blobs.length > 2) app.toast('Adding your photos…');
  for (const get of blobs.slice(0, room)) try { const p = await shrink(await get()), id = newId(); await store('readwrite', s => { s.put(p, id) }); ids.push(id) } catch { bad++ }
  const now = aimed(); if (!now) return dropPics(ids); if (ids.length) app.save(list().map(x => x.id === t ? {...x, stops: x.stops.map((s, j) => j === now[1] ? {...s, pics: [...(s.pics || []), ...ids].slice(0, 12)} : s)} : x)); if (ids.length && !$('ply').hidden) { fresh = true; if ($('tph').hidden) redo(); else drawPics() }
  app.toast(bad ? `${pl(bad, 'photo')} could not be added.` : blobs.length > room ? 'A stop can have up to 12 photos.' : `${pl(ids.length, 'photo')} added`);
}
$('tqF').onchange = async () => { const l = [...$('tqF').files]; $('tqF').value = ''; if (l.length) await take(l.map(f => async () => f)) };
window.onPhotos = async (n, batch, missed) => { await take(Array.from({length: n}, (_, i) => async () => { const r = await fetch(`picked/${batch}/${i}`); if (!r.ok) throw 0; return r.blob() }), missed); native.donePhotos(batch) };

// Watching it and making the video
let film = null, now = 0, playing = false, loop = 0, build = 0, making = null, made = null;
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, px = $('plC').getContext('2d'), wait = t => { let q = 0; return () => { if (q) return; q = 1; requestAnimationFrame(() => { q = 0; t() }) } }, again = wait(() => { if (film && !playing && !making && !$('ply').hidden) still() });
// The globe sits under the drawings, so a moving film never copies a whole picture
function stage(on) { const g = globe?.cv; for (const k of $('plU').querySelectorAll('canvas:not(#plC)')) if (!on || k !== g) k.remove(); if (on && g && !g.parentNode) $('plU').prepend(g); if (globe) globe.soft = false }
function fitStage(scale = 1) { $('ply').classList.toggle('lying', wideOf()); const w = Math.round(Math.max(480, Math.min(1080, Math.min($('plC').clientWidth, $('plC').clientHeight) * (devicePixelRatio || 1) || 720)) * scale / 9) * 9; const [W, H] = wideOf() ? [w / 9 * 16, w] : [w, w / 9 * 16]; if ($('plC').width !== W || $('plC').height !== H) { $('plC').width = W; $('plC').height = H } }
function openFilm(id) { if (!world()) return app.toast('This device can’t draw the map.'); cur = find(id); made = null; globe.retry(); $('ply').hidden = false; $('ply').scrollTop = 0; $('plT').textContent = title(cur); stage(true); fitStage(); drawOpts(); drawShots(); state(); start(true) }
function drawOpts() { $('plL').innerHTML = LINES.map(([c, n]) => `<button data-c="${c}" style="background:${c}" aria-label="${n}" aria-pressed="${lineOf() === c}"></button>`).join(''); $('plS').innerHTML = SPEEDS.map(k => `<button data-p="${k}" aria-pressed="${speedOf() === +k}">${k}x</button>`).join(''); $('plH').checked = sharp(); for (const b of $('plSh').children) b.setAttribute('aria-pressed', (b.dataset.sh === 'wide') === wideOf()) }
const flagsFor = async t => new Map((await app.flagPics([...new Set(t.stops.map(s => names.id(s.c)).filter(Boolean))])));
const stampsFor = async t => new Map(await app.stampPics([...new Set(t.stops.map(s => names.id(s.c)).filter(Boolean))]));
const filmOf = async t => Film.make({trip: {name: t.name, y: t.y, stops: cast(t)}, globe: world(), flags: await flagsFor(t), stamps: await stampsFor(t), home: app.home(), borders: edge, photo, names, line: lineOf(), wide: wideOf()});
async function start(first) {
  fresh = false; const turn = ++build, t = cur, share = film?.length ? now / film.length : 0; $('plM').hidden = false; $('plM').textContent = 'Getting the map ready…';
  try {
    if (!world()) throw 0; stage(true);
    await Promise.all(['600', '800'].map(w => document.fonts.load(w + ' 40px Overpass'))); const f = await filmOf(t); if (turn !== build || $('ply').hidden) return f.close();
    setTimeout(() => { if (turn === build && !$('plM').hidden && sharp()) $('plM').textContent = 'Downloading high-resolution map. Please wait…' }, 6000);
    film?.close(); film = f; now = first ? 0 : share * f.length; $('plR').max = Math.round(f.length * 10); await f.ready(now, $('plC').width, $('plC').height); if (turn !== build || $('ply').hidden) return; $('plM').hidden = true; still(); if (first && !app.calm) play();
  } catch { if (turn === build) $('plM').textContent = 'The trip could not be drawn. Close it and try again.' }
}
function still() { if (!film) return; film.draw(px, now, $('plC').width, $('plC').height, true); const k = speedOf(); $('plR').value = Math.round(now * 10); $('plR').setAttribute('aria-valuetext', clock(film.secs(now, k))); $('plN').textContent = `${clock(film.secs(now, k))} / ${clock(film.secs(film.length, k))}` }
function state() { $('plP').innerHTML = svg(playing ? HOLD : PLAY); $('plP').setAttribute('aria-label', playing ? 'Pause' : 'Play'); $('ply').classList.toggle('busy', !!making); $('plW').hidden = !making; $('plB').hidden = $('plO').hidden = !!making; $('plV').parentNode.hidden = !!making || !!made; $('plG').hidden = !made || !!making }
function play() { if (!film || making) return; if (now >= film.length - .05) now = 0; playing = true; globe.soft = true; state(); let was = performance.now(), asked = 0, slow = 0, seen = 0; const f = film; cancelAnimationFrame(loop);
  // A phone that cannot keep up gets a slightly smaller picture instead of a jumpy one
  const step = t => { if (!playing || film !== f) return; const gap = Math.max(0, t - was), k = speedOf(); was = t; now = Math.min(f.length, now + Math.min(.05, gap / 1000) * (now < f.end ? k : 1)); if (++seen > 20) { slow += gap > 30 ? 1 : slow > 0 ? -.5 : 0; const side = Math.min($('plC').width, $('plC').height); if (slow > 24 && side > 540) { fitStage(side > 800 ? .72 : .55); slow = seen = 0 } } if (t - asked > 250) { asked = t; f.ahead(now, $('plC').width, $('plC').height, k) } still(); if (now >= f.length) return pause(); loop = requestAnimationFrame(step) }; loop = requestAnimationFrame(step) }
function pause() { playing = false; cancelAnimationFrame(loop); if (globe) globe.soft = false; state(); again() }
$('plP').onclick = () => playing ? pause() : play(); $('plC').onclick = () => { if (!making) playing ? pause() : play() };
let seek = 0; $('plR').oninput = async () => { pause(); now = +$('plR').value / 10; still(); const k = ++seek, f = film; await f?.ready(now, $('plC').width, $('plC').height); if (k === seek && f === film && !playing) still() };
const redo = () => { made = null; pause(); start() };
$('plL').onclick = e => { const c = e.target.dataset.c; if (c) { app.pref('line', c); drawOpts(); redo() } }; $('plS').onclick = e => { const p = e.target.dataset.p; if (p && !making) { app.pref('speed', p); made = null; drawOpts(); state(); if (film) still() } };
$('plSh').onclick = e => { const v = e.target.dataset.sh; if (v && !making && (v === 'wide') !== wideOf()) { app.pref('shape', v); drawOpts(); fitStage(); redo() } };
$('plH').onchange = () => { app.pref('sharp', $('plH').checked ? 'on' : 'off'); if (globe) globe.sharp = sharp(); redo() };
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) pause() });

const fileName = t => [title(t), t.y && !title(t).includes(t.y) && t.y].filter(Boolean).join(' ').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'My trip';
const b64 = b => { let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(t) };
const soon = s => s > 5 ? `About ${s > 90 ? pl(Math.round(s / 60), 'minute') : pl(Math.ceil(s / 5) * 5, 'second')} left. ` : '';
// Downloads the map before the video is drawn, and says so: on a slow connection this is most of the wait. Gives the names of the pictures that came
async function getMaps(want, job) {
  const all = [...want], have = new Set(), from = performance.now(); let i = 0, failed = 0, row = 0, last = from, skip = null; const off = new Promise(go => { skip = go }), late = () => have.size > all.length * .95 && performance.now() - last > 6000, over = () => job.off || job.skip || row > (have.size ? 24 : 7) || late(); // the last few are not worth a long wait
  const say = () => { const n = have.size, t = performance.now(), s = (t - from) / 1000; $('plA').firstElementChild.style.width = (n + failed) / all.length * 100 + '%'; $('plE').textContent = 'Step 1 of 2'; $('plK').textContent = `Downloading high-resolution map, ${Math.floor((n + failed) / all.length * 100)}%`; $('plI').textContent = t - last > 8000 ? 'Your connection is slow. Wait, or use the standard map.' : (n > 15 && s > 3 ? soon(s / n * (all.length - n - failed)) : '') + keep(); phone(`Step 1 of 2: downloading map, ${Math.floor((n + failed) / all.length * 100)}%`, (n + failed) / all.length * 100); if (job.off || late()) skip() };
  const one = async () => { while (i < all.length && !over()) { const [k, u] = all[i++]; let ok = false; for (let n = 0; n < 3 && !ok && !over(); n++) { if (n) await new Promise(r => setTimeout(r, 700 * n)); const c = new AbortController(), w = setTimeout(() => c.abort(), 30000); try { const r = await fetch(u, {signal: c.signal, cache: 'force-cache'}); if (r.ok) { await r.arrayBuffer(); ok = true } } catch {} clearTimeout(w) } if (ok) { have.add(k); row = 0; last = performance.now() } else { failed++; row++ } } };
  $('plKs').hidden = false; $('plKs').onclick = () => { job.skip = true; skip() }; say(); const tick = setInterval(say, 300);
  await Promise.race([Promise.all(Array.from({length: 6}, one)), off]); clearInterval(tick); $('plKs').hidden = true; $('plI').textContent = keep(); job.less = have.size < all.length; return new Set(have);
}
const keep = () => !native ? 'Keep this page open until it’s done.' : native.canNote() ? 'You can use other apps. We’ll notify you.' : 'You can use other apps while you wait.';
// The notification that stays while a video is made. At most one change a second, as Android drops more
let rang = 0; const phone = (text, p, first) => { const n = Date.now(); if (!first && n - rang < 1000) return; rang = n; rec.renderNote(text, Math.round(p)) }; window.onStopRender = () => { if (making) making.off = true };
$('plV').onclick = async () => {
  if (!film || making) return; const job = making = {off: false}; pause(); let set = await Film.recorder(null, wideOf()).catch(() => null); if (job.off || !film || $('ply').hidden) { making = null; return state() } if (!set) { making = null; state(); return app.toast(native ? 'This phone can’t record video yet. Update Android System WebView in the Play Store, then try again.' : 'This browser can’t make videos. Try the newest Chrome, Edge or Safari.') }
  let f = film; const g = globe, rate = speedOf(), t = cur; let from = 0, step = ''; now = 0; still(); state(); $('plA').firstElementChild.style.width = 0; $('plE').textContent = ''; $('plK').textContent = 'Preparing your video…'; rec.keepOn(true); rec.fileStart(true); phone('Preparing', -1, true); let bad = '', once = false;
  function show(p) { const s = (performance.now() - from) / 1000, left = p > .04 ? s / p - s : 0; $('plA').firstElementChild.style.width = p * 100 + '%'; $('plE').textContent = step; $('plK').textContent = `Rendering your video, ${Math.floor(p * 100)}%`; $('plI').textContent = soon(left) + keep(); phone(`${step ? step + ': r' : 'R'}endering, ${Math.floor(p * 100)}%${left > 5 ? '. ' + soon(left).trim() : ''}`, p * 100) }
  let said = 0; try {
    if (f.plain) { const near = await filmOf(t); if (job.off || film !== f) near.close(); else { f.close(); film = f = near } } // the last try used the standard map
    let size = 0; for (;;) {
      g.retry(); const want = await f.wants(set.width, set.height, rate, () => job.off); if (want.size && !job.off) { step = 'Step 2 of 2'; g.only = await getMaps(want, job); g.retry();
        // Without the close-up pictures the camera stays further out, where the standard map is still sharp
        if (job.less && g.only.size < want.size * (f.small && !job.skip ? .3 : .9) && !job.off) { g.plain = job.plain = true; const wide = await filmOf(t); if (job.off || film !== f) wide.close(); else { f.close(); film = f = wide } } } from = performance.now(); rang = 0; show(0);
      try { size = await Film.record(f, set, {rate, stopped: () => job.off || globe?.lost, progress: p => { if (performance.now() - said > 250) { said = performance.now(); show(p); now = p * f.length; px.setTransform(1, 0, 0, 1, 0, 0); px.globalAlpha = 1; px.drawImage(job.cv, 0, 0, $('plC').width, $('plC').height) } }, canvas: c => job.cv = c, put: async b => { if (!rec.filePart(true, native ? b64(b) : b)) throw Error('space') }}); break }
      // The phone's video recorder refused this size or stopped answering. A smaller one nearly always works
      catch (e) { if (job.off) break; set = e.message === 'coder' && !globe?.lost ? await Film.recorder(set).catch(() => null) : null; if (!set) throw e; rec.fileStart(true) }
    }
    if (size) { const v = {id: newId(), trip: t.id, n: fileName(t), t: Date.now(), s: f.secs(f.length, rate), b: size, ...(set.width > set.height ? {w: 1} : {})}; const kept = await rec.keepRender(v.id, JSON.stringify(v), poster(job.cv)); if (!kept) throw Error('space'); once = kept === 'once'; made = v } else if (!job.off) app.toast(bad = 'The drawing was stopped. Keep the app open and try again.'); if (globe?.lost) setTimeout(revive, 400);
    if (made) app.toast(once ? 'Your video is ready. Save it now, as this browser has no room to keep it.' : job.plain ? 'Your video is ready. It uses the standard map.' : 'Your video is ready, and kept in Renders');
  } catch (e) { app.toast(bad = e.message === 'space' ? 'There is not enough free space for the video.' : 'The video could not be made. Try again.') }
  g.only = null; g.plain = false; rec.renderEnd(made ? 'Your video is ready' : bad && 'The video was not made', made ? `${title(t)}. Tap to watch, save or share it.` : bad); rec.keepOn(false); making = null; if (!made) now = 0; state(); $('plZ').textContent = made ? `${clock(made.s)}, ${mb(made.b)}, no sound.${once ? '' : ' Kept in Renders.'}` : ''; if (film === f && !$('ply').hidden) { await f.ready(now, $('plC').width, $('plC').height); still() }
};
$('plY').onclick = () => { if (making) making.off = true }; $('plX').onclick = () => back();
$('plF').onclick = () => share(made); $('plD').onclick = () => saveVid(made);
// A small picture for the list, from the last moment of the video: the whole route
function poster(cv) { const k = document.createElement('canvas'); const wide = cv.width > cv.height; k.width = wide ? 640 : 360; k.height = wide ? 360 : 640; k.getContext('2d').drawImage(cv, 0, 0, k.width, k.height); return k.toDataURL('image/jpeg', .82).split(',')[1] }

// Export and import, in Settings: whole trips with their photos, to keep safe or open on another device
const asB64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob) });
let writing = false;
async function saveTrips() {
  const ts = list(); if (!ts.length) return app.toast('There are no trips to export yet.'); if (writing) return; writing = true; const parts = [], put = async text => { const b = new TextEncoder().encode(text); if (native) { for (let i = 0; i < b.length; i += 600000) if (!native.filePart(false, b64(b.subarray(i, i + 600000)))) throw Error('space') } else parts.push(new Blob([b])) }, ids = [...new Set(ts.flatMap(t => t.stops.flatMap(s => s.pics || [])))];
  // A photo that is gone, or photos too large for a file this app can open again, are said before the file is made
  let have = [], size = 0, small = false; for (const id of ids) { const p = await getPic(id).catch(() => null); if (p?.b) { have.push(id); size += p.b.size * 1.34 } }
  const gone = ids.filter(id => !have.includes(id)), ask = (...q) => app.ask(...q).catch(() => false);
  if (size > 235e6) { small = await ask('Export without photos?', ['Your photos are too large for one file. The file can hold your trips, dates and stops. The photos stay in this app.'], 'Export without photos'); if (!small) { writing = false; return } }
  else if (gone.length && !await ask(`${pl(gone.length, 'photo')} missing`, [`${gone.length === 1 ? 'It is' : 'They are'} no longer on this device, so the file can’t hold ${gone.length === 1 ? 'it' : 'them'}. In ${ts.filter(t => t.stops.some(s => s.pics?.some(p => gone.includes(p)))).map(title).slice(0, 5).join(', ')}.`], 'Export anyway')) { writing = false; return }
  try {
    if (ids.length > 6) app.toast('Getting the photos ready…'); if (native) native.fileStart(false); await put(`{"app":"my-country-map","file":"trips","v":1,"trips":${JSON.stringify(ts)},"photos":{`); let any = '';
    for (const id of small ? [] : ids) { const p = await getPic(id).catch(() => null); if (!p) continue; await put(`${any}${JSON.stringify(id)}:"${await asB64(p.b)}"`); any = ',' } await put('}}');
    const file = 'My trips.json'; if (native) native.saveTrip(file); else app.keep(new Blob(parts, {type: 'application/json'}), file);
  } catch (e) { app.toast(e.message === 'space' ? 'There is not enough free space for the file.' : 'The file could not be made. Try again.') } writing = false;
}
async function readTrips(get) {
  if (app.blocked()) return; let d; try { d = JSON.parse(await (await get()).text()) } catch { return app.toast('That file has no trips from this app.') }
  if (d?.app === 'my-country-map' && d.v > 1 || d?.app === 'country-map' && d.v > 6) return app.toast('That file is from a newer version of the app. Update the app, then try again.');
  const mine = d?.app === 'my-country-map' && d.file === 'trips', got = mine || d?.app === 'country-map' ? read(d.trips, app.known) : []; if (!got.length) return app.toast('There are no trips in that file.');
  const old = got.filter(t => find(t.id)), swap = old.length && await app.ask(old.length === 1 ? `Replace ${title(find(old[0].id))}?` : `Replace ${old.length} trips?`, ['The file has a trip that is already here. Replace it with the one in the file, or keep yours.'], 'Replace', 'Keep mine'), use = got.filter(t => !find(t.id) || swap); if (!use.length) return;
  const over = list().length + use.filter(t => !find(t.id)).length - 200; if (over > 0) return void app.ask('Too many trips', [`You can keep up to 200 trips. This file would take you ${pl(over, 'trip')} over, so nothing was imported. Delete some trips first, then import it again.`], 'OK');
  const pics = mine && d.photos && typeof d.photos === 'object' ? d.photos : {}, ids = [...new Set(use.flatMap(t => t.stops.flatMap(s => s.pics)))]; const fresh = new Map(); let lost = 0; if (ids.length > 6) app.toast('Opening the photos…');
  for (const id of ids) try { if (typeof pics[id] !== 'string') { if (!await getPic(id)) lost++; continue } const t = atob(pics[id]), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); const p = await shrink(new Blob([a], {type: 'image/jpeg'}), true); const to = newId(); await store('readwrite', s => { s.put(p, to) }); fresh.set(id, to) } catch { lost++ }
  // The photos went in under new names, so until the trips are saved the old trips and photos are both still whole
  for (const t of use) for (const s of t.stops) s.pics = s.pics.map(id => fresh.get(id) || id);
  const now = list(), gone = use.flatMap(t => now.find(o => o.id === t.id)?.stops.flatMap(s => s.pics || []) || []);
  if (!app.save([...use.filter(t => !now.some(o => o.id === t.id)), ...now.map(o => use.find(t => t.id === o.id) || o)])) { app.save(now); dropPics([...fresh.values()]); return app.toast('Nothing was imported, as there is no space to save it. Your trips are as they were.') }
  sweep(gone);
  app.toast(`${use.length === 1 ? title(use[0]) : pl(use.length, 'trip')} imported` + (lost ? `. ${pl(lost, 'photo')} ${lost === 1 ? 'is' : 'are'} not in the file` : ''));
}
$('tIn').onclick = () => { if (!app.blocked()) native ? native.openTrip() : $('tF').click() }; $('tF').onchange = () => { const f = $('tF').files[0]; $('tF').value = ''; if (f) readTrips(async () => f) };
window.onTripFile = async () => { await readTrips(() => fetch('trip-in?' + Date.now())); native?.doneTrip() }; $('tOut').onclick = saveTrips;

// Trips from photos. Only the date and place of each photo is read, on the device
let snaps = 0, drafts = [], off = new Set();
const stopSnaps = () => { snaps++ }, openSnaps = $('tSn').onclick = () => { if (app.blocked()) return; stopSnaps(); drafts = []; $('snp').hidden = false; $('snp').scrollTop = 0; snapsAt('') };
$('snX').onclick = () => back();
// '' before photos are picked, 'busy' while they are read, 'done' with the trips found
function snapsAt(now) { $('snG').hidden = now !== ''; $('snW').hidden = now !== 'busy'; $('snR').hidden = now !== 'done'; $('snP').hidden = now === 'busy'; $('snP').textContent = now === 'done' && drafts.length ? keepText() : now === 'done' ? 'Choose other photos' : 'Choose photos' }
const keepText = () => { const n = drafts.length - off.size; return n ? `Add ${pl(n, 'trip')}` : 'Choose at least one trip' };
const step = (head, text, done) => { $('snE').textContent = head; $('snK').textContent = text; $('snA').firstElementChild.style.width = done * 100 + '%' };
window.onPlaceStep = (i, n) => { if (!$('snp').hidden && !$('snW').hidden) step('Step 1 of 2', `Reading dates and places, ${num(i)} of ${num(n)}`, i / n) };
// From Android: a list of [when, latitude, longitude]
// hidden: Android keeps their places back until it is allowed
window.onPlaces = async (list, hidden) => {
  if ($('snp').hidden) openSnaps(); const run = snaps;
  if (hidden && await app.ask('Let the app see where they were taken?', ['Android hides the place saved in a photo until you allow it. It asks about photos and videos, but the app only looks at the ones you pick.', 'It reads their dates and places on this phone. No photo is ever uploaded.'], 'Continue')) return native.allowPlaces(); if (run === snaps) sortSnaps(list);
};
window.onPlaceStart = n => { if ($('snp').hidden) openSnaps(); snapsAt('busy'); onPlaceStep(0, n) };
$('snF').onchange = async () => {
  const files = [...$('snF').files], run = ++snaps, list = []; $('snF').value = ''; if (!files.length) return; onPlaceStart(files.length);
  for (let i = 0; i < files.length; i++) { list.push(await Snaps.read(files[i])); if (run !== snaps) return; if (i % 5 === 4) onPlaceStep(i + 1, files.length) } sortSnaps(list);
};
// The name for a spot: a city there, then a famous place, then the nearest city or anything else on the big list
function nameOf(at) {
  const close = (list, spot) => { let best = null, far = 1e9; for (const o of list) { const p = spot(o); if (Math.abs(p[1] - at[1]) > 1) continue; const d = Atlas.km(at, p); if (d < far) { far = d; best = o } } return [best, far] }, city = ([t]) => ({n: t[1], at: [t[3], t[4]], c: t[2], id: t[0]});
  const near = close(app.cities(), t => [t[3], t[4]]); if (near[1] <= 8) return city(near); const s = close(app.spots(), p => [p[3], p[4]]); if (s[1] <= 6) { const p = s[0]; return {n: (p[10] && p[10].length < p[1].length ? p[10] : p[1]).slice(0, 60), at: [p[3], p[4]], c: p[2].find(c => names.id(c) === app.areaAt(at)) || p[2][0], id: p[0]} }
  if (near[1] <= 15) return city(near); const p = book && Atlas.nearest(book, at, 25, 4); if (p) return {n: p.n.slice(0, 60), at: p.at.map(v => +v.toFixed(3)), c: p.c, id: ''}; if (near[1] <= 50) return city(near);
  const c = app.areaAt(at) || ''; return {n: app.land(c)?.name || 'At sea', at: at.map(v => +v.toFixed(3)), c, id: ''};
}
const andList = a => a.length > 3 ? `${a.slice(0, 2).join(', ')} and ${a.length - 2} more` : a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '';
async function sortSnaps(raw) {
  const run = ++snaps, good = raw.map(Snaps.tidy).filter(Boolean), {trips: found, home} = Snaps.plan(good); snapsAt('busy'); step('Step 2 of 2', 'Naming your stops', 0); await openBook(); if (run !== snaps) return; drafts = []; off = new Set();
  const all = found.reduce((n, t) => n + t.stops.length, 0); let done = 0;
  for (const t of found) {
    const S = []; for (const s of t.stops) { const o = nameOf(s.at), last = S[S.length - 1]; if (!last || last.n !== o.n) S.push({...o, pics: []}); if (++done % 4 === 0) { step('Step 2 of 2', `Naming your stops, ${num(done)} of ${num(all)}`, done / all); await new Promise(go => setTimeout(go)); if (run !== snaps) return } }
    const lands = [...new Set(S.map(s => names.name(s.c)).filter(Boolean))], spots = [...new Set(S.map(s => s.n))], places = lands.length === 1 && spots.length > 3 && lands[0] !== names.name(app.home()) || lands.length > 1 ? lands : spots; // a short trip is named after its stops
    drafts.push({id: newId(), name: andList(places).slice(0, 60), ...dated(t.from, t.to), stops: ways(S.slice(0, 200)), photos: t.photos});
  }
  drafts.reverse(); drafts.forEach(t => { if (t.stops.length < 2 && (t.from === t.to || !t.stops[0].c) || list().some(o => o.from === t.from && o.to === t.to)) off.add(t.id) });
  const lost = raw.length - good.length, note = [lost && `${pl(lost, 'photo')} had no date or place saved, so ${lost === 1 ? 'it was' : 'they were'} left out.`, home && `${pl(home, 'photo')} near home ${home === 1 ? 'was' : 'were'} left out.`].filter(Boolean).join(' ');
  $('snR').innerHTML = drafts.length ? `<div class="card"><h2>${pl(drafts.length, 'trip')} found</h2>${note && `<p class="sub">${note}</p>`}${drafts.map(row1).join('')}</div>`
    : `<div class="card"><h2>No trips found</h2><p class="sub">${good.length ? 'All of these photos were taken near home. ' + note : raw.length ? `None of the ${pl(raw.length, 'photo')} had both a date and a place. Pick photos taken with a phone that had location turned on. Pictures sent through chat apps lose their place.` : 'No photo was picked.'}</p></div>`;
  $('snp').scrollTop = 0; snapsAt('done');
}
const row1 = t => `<button class="tk ${off.has(t.id) ? '' : 'been'}" data-id="${t.id}" aria-pressed="${!off.has(t.id)}"><span class="fl">${app.flag(names.id(t.stops.find(s => s.c)?.c || '')) || ''}</span><span>${esc(t.name)}<small>${when(t)}, ${pl(t.stops.length, 'stop')}, ${pl(t.photos, 'photo')}</small>${andList([...new Set(t.stops.map(s => s.n))]) === t.name ? '' : `<small>${esc(andList([...new Set(t.stops.map(s => s.n))]))}</small>`}</span><span class="tick"><i></i></span></button>`;
$('snR').onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; const id = b.dataset.id; if (!off.delete(id)) off.add(id); b.classList.toggle('been', !off.has(id)); b.setAttribute('aria-pressed', !off.has(id)); $('snP').textContent = keepText() };
$('snP').onclick = () => {
  if (app.blocked()) return; if (!drafts.length) return native ? native.pickPlaces() : $('snF').click();
  const use = drafts.filter(t => !off.has(t.id)), room = 200 - list().length; if (!use.length) return app.toast('Choose at least one trip.'); if (use.length > room) return app.toast(`You can keep up to 200 trips. There is room for ${room}.`);
  app.save([...use.map(({photos, ...t}) => t), ...list()]); $('snp').hidden = true; stopSnaps(); drafts = []; pane = 'trips'; draw(); app.toast(use.length === 1 ? `${title(use[0])} added` : `${pl(use.length, 'trip')} added`); if (use.length === 1) openTrip(use[0].id);
};

// Closes the top window. False when none is open
function back() {
  const open = k => !$(k).hidden, close = k => { document.activeElement?.blur?.(); $(k).hidden = true; return true };
  if (open('tph')) { close('tph'); if (fresh) redo(); return true }
  if (open('ply')) { if (making) app.ask('Stop rendering the video?', ['What is done so far is thrown away.'], 'Stop').then(y => { if (y && making) { making.off = true; leave() } }); else leave(); return true }
  if (open('snp') && !open('trp')) { stopSnaps(); return close('snp') }
  for (const k of ['rsh', 'rpk', 'tnw']) if (open(k)) return close(k);
  for (const k of ['tpn', 'tfd', 'tst']) if (open(k)) { close(k); if (k === 'tfd' && !cur.stops.length && !cur.name) { app.save(list().filter(t => t.id !== cur.id)); shut() } return true }
  if (open('trp')) { close('trp'); if (!cur.stops.length && cur.name) app.toast(`${cur.name} is kept in Trips. Add its stops any time.`); shut(); return true } return false;
}
function leave() { pause(); build++; stage(false); $('ply').hidden = $('tph').hidden = true; film?.close(); film = null; made = null; if ($('trp').hidden) { cur = null; draw() } }
// Checks trips from a backup, and leaves out what it does not know
const once = () => { const had = new Set(); return id => { const v = typeof id === 'string' && /^\w{1,24}$/.test(id) && !had.has(id) ? id : newId(); had.add(v); return v } };
const read = (a, known, id = once()) => (Array.isArray(a) ? a : []).filter(t => t && typeof t === 'object').slice(0, 5000).map(t => ({id: id(t.id), name: typeof t.name === 'string' ? t.name.slice(0, 60) : '', ...Object.fromEntries(Object.entries(dated(t.from, t.to, t.y)).filter(e => e[1])),
  stops: (Array.isArray(t.stops) ? t.stops : []).filter(s => s && typeof s.n === 'string' && Array.isArray(s.at) && s.at.length === 2 && Math.abs(+s.at[0]) <= 180 && Math.abs(+s.at[1]) <= 90).slice(0, 200).map((s, i) => ({n: s.n.slice(0, 60), at: s.at.map(Number), c: known(s.c) ? s.c : '', id: ['string', 'number'].includes(typeof s.id) ? s.id : '', ...(i ? {by: WAYS.includes(s.by) ? s.by : 'plane'} : WAYS.includes(s.by) ? {by: s.by} : {}), pics: (Array.isArray(s.pics) ? s.pics : []).filter(p => typeof p === 'string' && /^\w{1,24}$/.test(p)).slice(0, 12)}))}));
return {draw, back, read, when, typing, help: () => pane === 'renders' ? app.pref('renders') === 'on' ? 'find-your-videos' : 'turn-on-renders' : 'add-a-trip', latest: () => { const t = byDate(list())[0]; return t && [t.id, title(t), when(t)] }, add: () => pane === 'renders' && app.pref('renders') === 'on' && ready().length ? newRender() : newTrip(), open: id => { pane = 'trips'; draw(); openTrip(id) }, at: id => list().filter(t => t.stops.some(s => +s.id === id)).map(t => [t.id, title(t)]), in: c => list().filter(t => t.stops.some(s => names.id(s.c) === c)).map(t => [t.id, title(t)]), close: () => { pane = 'trips'; if (making) making.off = true; if (!$('ply').hidden) leave(); if (LAYERS.some(k => !$(k).hidden)) shut() }, steps: () => LAYERS.filter(k => !$(k).hidden).length};
};
