// The Trips tab: stops, how you got to each, photos, and the video. app.js passes in what it shares
window.Trips = ({$, esc, app}) => {
const WAYS = Object.keys(Film.MODES), LINES = [['#ff5436', 'Coral'], ['#ffc93c', 'Yellow'], ['#5fe0c8', 'Mint'], ['#ffffff', 'White']], SPEEDS = ['0.5', '1', '2', '4', '8'], native = window.Android;
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, pl = (n, w, s = w + 's') => `${n.toLocaleString('en')} ${n === 1 ? w : s}`, num = n => Math.round(n).toLocaleString('en');
const PIN = 'M12 21.500S5 14.500 5 9.500a7 7 0 0 1 14 0c0 5-7 12-7 12zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5', CAM = 'M4 7.500h3.500L9 5h6l1.500 2.500H20v11H4zM12 9.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7', PLAY = 'M8 5l11 7-11 7z', HOLD = 'M8 5v14M16 5v14', AGAIN = 'M20 12a8 8 0 1 1-2.500-5.800M20 4v4.500h-4.500', WEB = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12h18M12 3c-6 6-6 12 0 18M12 3c6 6 6 12 0 18';
const list = () => app.trips(), find = id => list().find(t => t.id === id), title = t => t.name || 'My trip', yearOf = v => { const y = Math.round(+v); return y >= 1900 && y <= 2100 ? y : 0 }, newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let cur = null, at = -1, globe = null, board = null, thumbs = new Map(), run = 0;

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
const names = {id: c => app.vis(c), name: c => app.land(app.vis(c))?.name || '', at: c => app.land(app.vis(c))?.ll};
const cast = t => t.stops.map(s => ({name: s.n, ll: s.at, c: s.c, by: s.by, pics: s.pics || []}));
function world() {
  if (globe && !globe.lost) return globe;
  Film.setWorld(app.feats()); globe?.cv.remove(); globe = Film.Globe(); if (!globe) return null; globe.dropped = () => setTimeout(revive, 300); globe.sharp = sharp(); globe.shape('all', app.borders()); globe.loaded = () => { if (!$('ply').hidden) { if (!playing && !making) again() } else if (!$('trp').hidden) board?.draw(); if (!$('tpn').hidden) pinBoard?.draw() }; return globe;
}
const sharp = () => app.pref('sharp') !== 'off', lineOf = () => LINES.some(l => l[0] === app.pref('line')) ? app.pref('line') : LINES[0][0], speedOf = () => +(SPEEDS.includes(app.pref('speed')) ? app.pref('speed') : 1);
// Android can take the graphics away while the app is in the background
function revive() { if (!globe?.lost) return; if (!$('ply').hidden) { if (making) making.off = true; else start() } else if (!$('trp').hidden) board?.draw(); else if (!$('trips').hidden) cards() }
addEventListener('online', () => { if (globe) { globe.retry(); globe.loaded?.() } });
const edge = (id, g) => { if (!id) return null; if (!g.has(id)) { const f = app.feats().find(f => f.id === id); if (!f) return null; const q = f.geometry; g.shape(id, (q.type === 'Polygon' ? [q.coordinates] : q.coordinates).flat()) } return id };
const routes = t => Promise.all(t.stops.slice(1).map((s, i) => Film.route(t.stops[i].at, s.at, s.by)));

const credit = (id, g) => { const t = g?.close2 ? 'Map: NASA. Sentinel-2 cloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 and 2017)' : 'Map: NASA'; if ($(id).textContent !== t) $(id).textContent = t };

// The tab
const line1 = t => { const s = t.stops; return s.length ? s.length === 1 ? s[0].n : s[0].n === s[s.length - 1].n && s.length > 2 ? `${s[0].n} and back, by way of ${s[Math.floor(s.length / 2)].n}` : `${s[0].n} to ${s[s.length - 1].n}` : 'No stops yet' };
function draw() {
  const ts = list();
  $('tL').innerHTML = ts.map(t => `<button class="card trip" data-trip="${esc(t.id)}"><canvas width="720" height="360" hidden></canvas><span class="ch"><h2>${esc(title(t))}</h2><span>${t.y || ''}</span></span><span class="sub">${esc(line1(t))}${t.stops.length ? `, ${pl(t.stops.length, 'stop')}` : ''}</span></button>`).join('')
    || `<div class="card empty"><h2>Turn a trip into a video</h2><p>Add your stops, choose plane, train or car for each, and watch it play across the globe. Add photos and share it.</p></div>`;
  $('tNew').lastChild.textContent = ts.length ? 'New trip' : 'Make your first trip'; $('tOut').hidden = !ts.length;
  if (!$('trips').hidden) { cards(); setTimeout(tidy, 3000) } if (cur) { if (find(cur.id)) { cur = find(cur.id); if (!$('trp').hidden) drawTrip() } else shut() }
}
// A small map for each trip, one after another
async function cards() {
  const turn = ++run; for (const b of $('tL').querySelectorAll('.trip')) {
    const t = find(b.dataset.trip), k = b.querySelector('canvas'); if (!t || t.stops.length < 1) continue; const g = world(); if (!g) return;
    try { const S = cast(t).map(s => ({...s, v: Film.vec(s.ll)})), legs = await routes(t), pics = await smalls(t); if (turn !== run || !k.isConnected || !$('trp').hidden) return;
      const [a, w, y] = Film.fit(S, legs, 720, 360, [.12, .22, .88, .84]), c = Film.camera(a, w, y, 720, 360); await g.need(c); if (turn !== run) return; if (g.bare) return app.toast('The map needs internet the first time it is used in a browser.'); k.hidden = false; Film.overview(k.getContext('2d'), g, c, {S, legs, thumbs: pics, line: lineOf(), names, hush: true}) } catch {}
  }
}
const smalls = async t => { for (const s of t.stops) { const id = s.pics?.[0]; if (id && !thumbs.has(id)) try { thumbs.set(id, await photo(id, true)) } catch { thumbs.set(id, null) } } return thumbs };
// A new trip starts with its name and year
$('tNew').onclick = () => { if (app.blocked()) return; if (list().length >= 200) return app.toast('You can keep up to 200 trips.'); $('nwN').value = ''; $('nwY').value = new Date().getFullYear(); $('tnw').hidden = false; $('nwN').focus() };
$('nwX').onclick = () => back(); $('tnw').onclick = e => { if (e.target === $('tnw')) back() }; $('nwN').onkeydown = e => { if (e.key === 'Enter') $('nwY').focus() }; $('nwY').onkeydown = e => { if (e.key === 'Enter') $('nwG').click() };
$('nwG').onclick = () => { if (app.blocked()) return; const y = yearOf($('nwY').value), t = {id: newId(), name: $('nwN').value.trim().slice(0, 60), ...(y ? {y} : {}), stops: []}; document.activeElement?.blur?.(); $('tnw').hidden = true; app.save([t, ...list()]); openTrip(t.id); findStop() };
$('tL').onclick = e => { const id = e.target.closest('[data-trip]')?.dataset.trip; if (id) openTrip(id) };

// One trip
function openTrip(id) {
  globe?.retry(); $('tpH').checked = sharp(); cur = find(id); $('trp').hidden = false; $('trp').scrollTop = 0; run++;
  if (!board) { board = Film.Board($('tpC'), (x, c) => { const g = world(); const h = g && cur ? Film.overview(x, g, c, {S: board.S, legs: board.legs, thumbs, line: lineOf(), names}) : []; credit('tpG', g); return h }); board.S = []; board.legs = []; board.tap = j => { if (j !== null) openStop(j) }; board.moved = () => board.own = true; board.resized = () => { if (!board.own) frame() } }
  board.own = false; drawTrip();
}
function shut() { cur = null; at = -1; ['tnw', 'trp', 'tst', 'tfd', 'tpn', 'ply'].forEach(k => $(k).hidden = true); draw() }
function frame() { if (!board?.S.length || !$('tpC').width) return; const k = $('tpC'); [board.at, board.w, board.fy] = Film.fit(board.S, board.legs, k.width, k.height, [.13, .2, .87, .84]); board.draw() }
async function drawTrip() {
  const t = cur; if (document.activeElement !== $('tpN')) $('tpN').value = t.name; if (document.activeElement !== $('tpY')) $('tpY').value = t.y || ''; const S = t.stops, none = !S.length;
  $('tpC').hidden = $('tpG').hidden = none || !world(); $('tpP').hidden = S.length < 2; $('tpZ').hidden = none; $('tpM').hidden = !app.fresh(S, t.y); $('tpE').hidden = $('tpK').hidden = none;
  const meta = legs => { const lands = new Set(S.map(s => names.id(s.c)).filter(Boolean)).size; $('tpS').textContent = none ? 'Add the places you went, in order.' : [pl(S.length, 'stop'), lands && pl(lands, 'country', 'countries'), legs?.length && num(legs.reduce((s, l) => s + l.km, 0)) + ' km'].filter(Boolean).join(', ') };
  const row = (s, i, legs) => (i ? `<button class="tleg" data-way="${i}" aria-label="${Film.MODES[s.by]} to ${esc(s.n)}. Change">${Film.iconSvg(s.by)}<span>${Film.MODES[s.by]}${legs ? `, ${num(legs[i - 1].km)} km` : ''}</span></button>` : '')
    + `<button class="tstop" data-stop="${i}"><span class="tpic">${s.pics?.length ? `<img alt="" data-pic="${esc(s.pics[0])}">` : `<span class="fl">${s.c ? app.flag(names.id(s.c)) : ''}</span>`}</span><span>${esc(s.n)}<small>${esc([names.name(s.c) !== s.n && names.name(s.c), s.pics?.length && pl(s.pics.length, 'photo')].filter(Boolean).join(', '))}</small></span><span class="chev">›</span></button>`;
  const fill = legs => { const y = $('trp').scrollTop, f = document.activeElement?.dataset?.stop; $('tpL').innerHTML = S.map((s, i) => row(s, i, legs)).join(''); showPics($('tpL')); $('trp').scrollTop = y; if (f !== undefined) $('tpL').querySelector(`[data-stop="${f}"]`)?.focus({preventScroll: true}) };
  meta(); fill(); if (none) return; const legs = await routes(t), pics = await smalls(t); if (cur !== t || !pics) return;
  meta(legs); fill(legs); board.S = cast(t).map(s => ({...s, v: Film.vec(s.ll)})); board.legs = legs; board.size(); board.own ? board.draw() : frame();
}
function put(change, keep) { if (app.blocked()) return false; const t = {...cur, ...change}; if (!keep && board) board.own = false; app.save(list().map(o => o.id === t.id ? t : o)); return true }
$('tpN').onchange = () => put({name: $('tpN').value.trim().slice(0, 60)}, true); $('tpN').onkeydown = $('tpY').onkeydown = e => { if (e.key === 'Enter') e.target.blur() };
$('tpY').onchange = () => { const y = yearOf($('tpY').value); put({y: y || undefined}, true); $('tpY').value = y || '' };
$('tpX').onclick = () => back(); $('tpA').onclick = () => cur.stops.length < 200 ? findStop() : app.toast('A trip can have up to 200 stops.'); $('tpM').onclick = () => app.mark(cur.stops, cur.y); $('tpE').onclick = () => saveTrips([cur], title(cur));
$('tpZ').onclick = async () => { const t = cur, n = t.stops.flatMap(s => s.pics || []).length; if (app.blocked() || !await app.ask(`Delete ${title(t)}?`, ['The trip and its stops are removed.', ...(n ? ['Its photos are removed from this app. Your own copies are not touched.'] : [])], 'Delete')) return; app.save(list().filter(o => o.id !== t.id)); shut(); sweep(t.stops.flatMap(s => s.pics || [])) };
$('tpL').onclick = e => { const d = e.target.closest('button')?.dataset; if (d) openStop(+(d.stop ?? d.way)) };
$('tpP').onclick = () => openFilm(); $('tpH').onchange = () => { app.pref('sharp', $('tpH').checked ? 'on' : 'off'); if (globe) globe.sharp = sharp(); board?.draw() };

// One stop
function openStop(i) { at = i; $('tst').hidden = false; $('tst').scrollTop = 0; drawStop() }
function drawStop() {
  const s = cur?.stops[at]; if (!s) { $('tst').hidden = true; return } const p = s.pics || [];
  $('tsF').textContent = s.c ? app.flag(names.id(s.c)) : ''; if (document.activeElement !== $('tsN')) $('tsN').value = s.n; $('tsS').textContent = [`Stop ${at + 1} of ${cur.stops.length}`, names.name(s.c)].filter(Boolean).join(', ');
  $('tsW').hidden = !at; $('tsM').innerHTML = WAYS.map(w => `<button data-by="${w}" aria-pressed="${s.by === w}">${Film.iconSvg(w)}${Film.MODES[w]}</button>`).join('');
  $('tsP').innerHTML = p.map((id, j) => `<span><img alt="Photo ${j + 1}" data-pic="${esc(id)}"><button data-off="${j}" aria-label="Remove photo ${j + 1}">×</button></span>`).join('') + (p.length < 12 ? `<button class="addp" data-add="1">${svg(CAM)}Add photos</button>` : ''); showPics($('tsP'));
  $('tsU').disabled = at < 1; $('tsD').disabled = at > cur.stops.length - 2;
}
const edit = (i, change) => { const ok = put({stops: cur.stops.map((s, j) => j === i ? {...s, ...change} : s)}, true); if (!$('tst').hidden) drawStop(); return ok };
function shift(by) { const S = [...cur.stops], [s] = S.splice(at, 1); S.splice(at + by, 0, s); at += by; if (put({stops: ways(S)})) drawStop() }
const ways = S => S.map((s, i) => i && !s.by ? {...s, by: guess(S, i)} : s);
// Far or across the sea: a flight. A short crossing: a boat. Next door: on foot
const guess = (S, i) => { const d = Film.km(Film.vec(S[i - 1].at), Film.vec(S[i].at)), was = S[i - 1].by, wet = Film.wet(S[i - 1].at, S[i].at); return d > 700 || wet > .3 && d > 160 ? 'plane' : d < 3.5 ? 'walk' : wet > .3 ? 'boat' : ['train', 'car', 'bus', 'bike'].includes(was) ? was : 'car' };
$('tsN').onchange = () => { const n = $('tsN').value.trim().slice(0, 60); if (n) edit(at, {n}); else $('tsN').value = cur.stops[at].n }; $('tsN').onkeydown = e => { if (e.key === 'Enter') $('tsN').blur() };
$('tsX').onclick = () => back(); $('tsU').onclick = () => shift(-1); $('tsD').onclick = () => shift(1);
$('tsM').onclick = e => { const w = e.target.closest('[data-by]')?.dataset.by; if (w) edit(at, {by: w}) };
$('tsR').onclick = () => { if (app.blocked()) return; const old = cur, i = at, s = cur.stops[i]; $('tst').hidden = true; if (put({stops: ways(cur.stops.filter((_, j) => j !== i))})) { setTimeout(() => sweep(s.pics || []), 9000); app.toast(`${s.n} removed`, () => { const t = find(old.id); if (t) app.save(list().map(o => o.id === old.id ? {...o, stops: ways([...o.stops.slice(0, i), s, ...o.stops.slice(i)])} : o)) }) } };
// Deletes photos that no trip uses any more
function sweep(ids) { const used = new Set(list().flatMap(t => t.stops.flatMap(s => s.pics || []))); return dropPics(ids.filter(id => !used.has(id))) }
let swept = false;
async function tidy() { if (swept || !list().length || app.locked()) return; swept = true; try { const all = await store('readonly', s => s.getAllKeys()), kept = app.kept(); if (kept === null) return; await sweep(all.filter(id => !kept.includes(id))) } catch {} }
$('tsP').onclick = e => { const d = e.target.closest('button')?.dataset; if (!d) return; if (d.add) { if (!app.blocked()) { aim(); native ? native.pickPhotos() : $('tsI').click() } } else if (d.off) { const p = [...cur.stops[at].pics], [id] = p.splice(+d.off, 1); if (edit(at, {pics: p})) sweep([id]) } };
// Remembers which stop the photos are for, as the phone can take a while or even restart the app behind its photo picker
const aim = () => { const p = cur?.stops[at]; try { localStorage.aim = JSON.stringify({t: cur.id, i: at, n: p.n, at: p.at}) } catch {} };
const aimed = () => { try { const a = JSON.parse(localStorage.aim), t = find(a.t), is = s => s && s.at[0] === a.at[0] && s.at[1] === a.at[1], i = is(t?.stops[a.i]) ? a.i : t ? t.stops.findIndex(is) : -1; return i < 0 ? null : [a.t, i] } catch { return null } };
async function take(blobs, missed = 0) {
  const to = aimed(); if (!to) return app.toast('The stop for those photos is no longer there.'); const [t, first] = to, room = 12 - (find(t).stops[first].pics?.length || 0), ids = []; let bad = missed; if (blobs.length > 2) app.toast('Adding your photos…');
  for (const get of blobs.slice(0, room)) try { const p = await shrink(await get()), id = newId(); await store('readwrite', s => { s.put(p, id) }); ids.push(id) } catch { bad++ }
  const now = aimed(); if (!now) return dropPics(ids); if (ids.length) app.save(list().map(x => x.id === t ? {...x, stops: x.stops.map((s, j) => j === now[1] ? {...s, pics: [...(s.pics || []), ...ids].slice(0, 12)} : s)} : x)); if (!$('tst').hidden) drawStop();
  app.toast(bad ? `${pl(bad, 'photo')} could not be added.` : blobs.length > room ? 'A stop can have up to 12 photos.' : `${pl(ids.length, 'photo')} added`);
}
$('tsI').onchange = () => { const f = [...$('tsI').files]; $('tsI').value = ''; if (f.length) { if (!$('tst').hidden) aim(); take(f.map(x => async () => x)) } };
window.onPhotos = async (n, batch, missed) => { await take(Array.from({length: n}, (_, i) => async () => { const r = await fetch(`picked/${batch}/${i}`); if (!r.ok) throw 0; return r.blob() }), missed); native?.donePhotos(batch) };

// Finding a place. The big list opens with the search and stays on the device
let found = [], book = null, asked = '';
const answers = new Map();
function findStop() { $('tfd').hidden = false; $('tfd').scrollTop = 0; $('tfQ').value = ''; asked = ''; drawFind(); setTimeout(() => $('tfQ').focus()); openBook() }
let failed = false; // the big list did not open
function openBook() { if (book) return; failed = false; Atlas.open().then(b => { book = b; failed = !b; if (!$('tfd').hidden) drawFind() }) }
const asCity = t => ({n: t[1], sub: [t[5], names.name(t[2])].filter(Boolean).join(', '), at: [t[3], t[4]], c: t[2], id: t[0], ic: app.flag(names.id(t[2]))}), asSpot = p => ({n: p[10] && p[10].length < p[1].length ? p[10] : p[1], sub: app.where(p), at: [p[3], p[4]], c: p[2][0], id: p[0], ic: app.pin(p), raw: 1}), asLand = c => ({n: c.name, sub: 'Country', at: c.ll, c: c.id, id: '', ic: app.flag(c.id)});
const asPlace = p => ({n: p.n, sub: [p.k, p.r !== names.name(p.c) && p.r !== p.n && p.r, names.name(p.c)].filter(Boolean).join(', '), at: p.at.map(v => +v.toFixed(3)), c: p.c, id: '', ic: app.flag(names.id(p.c))});
const near = () => { const s = cur?.stops[cur.stops.length - 1]; return s?.at };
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
  const text = $('tfQ').value.trim(), S = cur.stops, last = S[S.length - 1], net = answers.get(text.toLowerCase()); let head = 'Matches';
  if (text) { found = match(text); if (net?.length && asked === text) { head = 'From OpenStreetMap'; found = [...net, ...found] } }
  else if (S.length) { head = 'Nearby and earlier stops'; const v = Film.vec(last.at), back = S.slice(0, -1).filter((s, i, a) => s.n !== last.n && a.findIndex(o => o.n === s.n) === i).slice(0, 3).map(s => ({n: s.n, sub: s === S[0] ? 'Back to the start' : 'Earlier stop', at: s.at, c: s.c, id: s.id, ic: s.c ? app.flag(names.id(s.c)) : ''})); found = [...back, ...app.cities().map(t => [Film.km(v, Film.vec([t[3], t[4]])), t]).filter(d => d[0] > 15 && d[0] < 900).sort((a, b) => a[0] - b[0]).slice(0, 60).sort((a, b) => app.rank(a[1]) - app.rank(b[1])).slice(0, 14).map(d => asCity(d[1]))] }
  else { head = 'Start from'; const home = app.home(), mine = app.mine(); found = [...app.cities().filter(t => home && names.id(t[2]) === home).slice(0, 6), ...mine.slice(0, 10)].filter((t, i, a) => a.indexOf(t) === i).map(asCity); if (!found.length) found = app.cities().slice(0, 14).map(asCity) }
  const row = (key, icon, name, sub) => `<button class="item" ${key}><span class="fl">${svg(icon)}</span><span>${name}<small>${sub}</small></span></button>`;
  const long = text.length > 2 || text.length > 1 && /[^\u0000-\u024f]/.test(text), web = long && !noNet && asked !== text ? row('data-net="1"', WEB, `Search online for “${esc(text)}”`, 'Asks OpenStreetMap, which sees only these words and your IP address') : '', pin = row('data-pin="1"', PIN, 'Put a pin on the map', 'For anywhere that is not on the list');
  const rows = found.map((o, i) => `<button class="item" data-f="${i}"><span class="fl">${o.ic}</span><span>${esc(o.n)}<small>${esc(o.sub)}</small></span></button>`).join('');
  $('tfR').innerHTML = text ? (rows ? `<h3>${head}</h3>` + rows : `<p class="none">${asked === text ? 'OpenStreetMap has no match either. Put a pin on the map instead.' : book ? 'Not on the list in the app.' : failed ? 'Only cities and UNESCO sites can be searched right now.' : 'Looking…'}</p>`) + (failed ? row('data-again="1"', AGAIN, 'Try the full list again', 'It did not open. In a browser it needs internet the first time') : '') + web + pin + (asked === text && net?.length ? '<p class="sub mid">© OpenStreetMap contributors</p>' : '') : pin + (rows ? `<h3>${head}</h3>` + rows : '');
}
// One question at a time, at least a second apart, and answers are kept, as OpenStreetMap asks. find.json on the website can move or stop this
let finder = null, lastAsk = 0, asking = false, noNet = false;
const FIND = 'https://nominatim.openstreetmap.org/search';
async function online() {
  const text = $('tfQ').value.trim(), key = text.toLowerCase(); if (asking || !text) return; $('tfQ').blur(); if (answers.has(key)) { asked = text; return drawFind() }
  asking = true; $('tfR').querySelector('[data-net] small').textContent = 'Asking OpenStreetMap…';
  try {
    let r; if (native) { r = await fetch('find?q=' + encodeURIComponent(key)); if (r.status === 410) finder = '' }
    else { finder ??= await fetch(location.origin + '/find.json').then(r => r.ok ? r.json() : {}).then(d => typeof d.url === 'string' && (!d.url || d.url.startsWith('https://')) ? d.url : FIND).catch(() => FIND); if (!finder) throw 0; await new Promise(go => setTimeout(go, Math.max(0, lastAsk + 1100 - Date.now()))); lastAsk = Date.now(); r = await fetch(`${finder}?format=jsonv2&addressdetails=1&limit=12&accept-language=en&q=${encodeURIComponent(key)}`, {cache: 'force-cache'}) }
    if (!r.ok) throw 0; const got = (await r.json()).filter(o => o && Number.isFinite(+o.lat) && Number.isFinite(+o.lon) && (o.name || o.display_name)).map(o => { const n = String(o.name || o.display_name.split(',')[0]).slice(0, 60), c = String(o.address?.country_code || '').toUpperCase(), a = o.address || {}, town = a.city || a.town || a.village || a.island || a.municipality || a.county; return {n, sub: [town !== n && town, a.state !== town && a.state, names.name(c) || a.country].filter(Boolean).join(', '), at: [+(+o.lon).toFixed(4), +(+o.lat).toFixed(4)], c: names.id(c) && names.name(c) ? c : app.areaAt([+o.lon, +o.lat]) || '', id: '', ic: names.name(c) ? app.flag(names.id(c)) : svg(PIN)} });
    if (answers.size > 60) answers.delete(answers.keys().next().value); answers.set(key, got.filter((o, i) => got.findIndex(p => p.n === o.n && Atlas.km(p.at, o.at) < 3) === i)); asked = text;
  } catch { noNet = finder === ''; app.toast(noNet ? 'The online search is switched off for now. Put a pin on the map instead.' : 'The online search did not answer. Check your internet, or put a pin on the map.') }
  asking = false; if (!$('tfd').hidden) { drawFind(); $('tfd').scrollTop = 0 }
}
$('tfQ').oninput = () => { drawFind(); $('tfd').scrollTop = 0 }; $('tfQ').onkeydown = e => { if (e.key === 'Enter') $('tfQ').blur() }; $('tfX').onclick = () => back();
$('tfR').onclick = e => { const d = e.target.closest('button')?.dataset; if (!d) return; if (d.pin) return openPin(); if (d.net) return online(); if (d.again) { openBook(); return drawFind() } const o = found[+d.f]; addStop({n: o.n.slice(0, 60), at: o.at, c: o.c, id: o.id}) };
function addStop(s) { const S = ways([...cur.stops, {...s, pics: []}]); if (!put({stops: S})) return; $('tfd').hidden = $('tpn').hidden = true; $('tpA').scrollIntoView({block: 'nearest'}) }

// A pin for anywhere else
let pinBoard = null;
function openPin() {
  if (!world()) return app.toast('This device can’t draw the map.'); $('tpn').hidden = false; $('tnN').value = $('tfQ').value.trim(); if (!pinBoard) { pinBoard = Film.Board($('tnC'), (x, c) => { x.setTransform(1, 0, 0, 1, 0, 0); const g = world(); if (g) x.drawImage(g.draw(c, [['all', .4, true]]), 0, 0); credit('tnG', g) }); pinBoard.moved = tell; pinBoard.tap = (_, ll) => { if (ll) { pinBoard.at = Film.vec(ll); tell(); pinBoard.draw() } } }
  const S = cur.stops, ll = S.length ? S[S.length - 1].at : app.land(app.home())?.ll || [15, 25]; pinBoard.at = Film.vec(ll); pinBoard.w = (S.length ? 900 : 5000) / 6371; tell(); requestAnimationFrame(() => { pinBoard.size(); pinBoard.draw() });
}
const spot = () => Film.geo(pinBoard.at), tell = () => { const id = app.areaAt(spot()); $('tnS').textContent = id ? app.land(id)?.name || '' : 'At sea' };
$('tnX').onclick = () => back(); $('tnI').onclick = () => pinBoard.zoom(.6); $('tnO').onclick = () => pinBoard.zoom(1.7);
$('tnA').onclick = () => { const [l, p] = spot(), id = app.areaAt([l, p]) || ''; addStop({n: $('tnN').value.trim().slice(0, 60) || app.land(id)?.name || 'At sea', at: [+l.toFixed(3), +p.toFixed(3)], c: id, id: ''}) };

// Watching it and making the video
let film = null, now = 0, playing = false, loop = 0, build = 0, making = null, made = null;
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, px = $('plC').getContext('2d'), wait = t => { let q = 0; return () => { if (q) return; q = 1; requestAnimationFrame(() => { q = 0; t() }) } }, again = wait(() => { if (film && !playing && !making && !$('ply').hidden) still() });
// The globe sits under the drawings, so a moving film never copies a whole picture
function stage(on) { const g = globe?.cv; for (const k of $('plU').querySelectorAll('canvas:not(#plC)')) if (!on || k !== g) k.remove(); if (on && g && !g.parentNode) $('plU').prepend(g); if (globe) globe.soft = false }
function fitStage(scale = 1) { const w = Math.round(Math.max(480, Math.min(1080, $('plC').clientWidth * (devicePixelRatio || 1) || 720)) * scale / 9) * 9; if ($('plC').width !== w) { $('plC').width = w; $('plC').height = w / 9 * 16 } }
function openFilm() { if (!world()) return app.toast('This device can’t draw the map.'); made = null; globe.retry(); $('ply').hidden = false; $('ply').scrollTop = 0; $('plT').textContent = title(cur); stage(true); fitStage(); drawOpts(); state(); start(true) }
function drawOpts() { $('plL').innerHTML = LINES.map(([c, n]) => `<button data-c="${c}" style="background:${c}" aria-label="${n}" aria-pressed="${lineOf() === c}"></button>`).join(''); $('plS').innerHTML = SPEEDS.map(k => `<button data-p="${k}" aria-pressed="${speedOf() === +k}">${k}x</button>`).join(''); $('plH').checked = sharp() }
const flagsFor = async t => new Map((await app.flagPics([...new Set(t.stops.map(s => names.id(s.c)).filter(Boolean))])));
const stampsFor = async t => new Map(await app.stampPics([...new Set(t.stops.map(s => names.id(s.c)).filter(Boolean))]));
async function start(first) {
  const turn = ++build, t = cur, share = film?.length ? now / film.length : 0; $('plM').hidden = false; $('plM').textContent = 'Getting the map ready…';
  try {
    if (!world()) throw 0; stage(true);
    await Promise.all(['600', '800'].map(w => document.fonts.load(w + ' 40px Overpass'))); const f = await Film.make({trip: {name: t.name, y: t.y, stops: cast(t)}, globe: world(), flags: await flagsFor(t), stamps: await stampsFor(t), home: app.home(), borders: edge, photo, names, line: lineOf()}); if (turn !== build || $('ply').hidden) return f.close();
    film?.close(); film = f; now = first ? 0 : share * f.length; $('plR').max = Math.round(f.length * 10); await f.ready(now, $('plC').width, $('plC').height); if (turn !== build || $('ply').hidden) return; $('plM').hidden = true; still(); if (first && !app.calm) play();
  } catch { if (turn === build) $('plM').textContent = 'The trip could not be drawn. Close it and try again.' }
}
function still() { if (!film) return; film.draw(px, now, $('plC').width, $('plC').height, true); const k = speedOf(); $('plR').value = Math.round(now * 10); $('plR').setAttribute('aria-valuetext', clock(now / k)); $('plN').textContent = `${clock(now / k)} / ${clock(film.length / k)}` }
function state() { $('plP').innerHTML = svg(playing ? HOLD : PLAY); $('plP').setAttribute('aria-label', playing ? 'Pause' : 'Play'); $('plW').hidden = !making; $('plB').hidden = $('plO').hidden = !!making; $('plV').hidden = !!making || !!made; $('plG').hidden = !made || !!making }
function play() { if (!film || making) return; if (now >= film.length - .05) now = 0; playing = true; globe.soft = true; state(); let was = performance.now(), asked = 0, slow = 0, seen = 0; const f = film; cancelAnimationFrame(loop);
  // A phone that cannot keep up gets a slightly smaller picture instead of a jumpy one
  const step = t => { if (!playing || film !== f) return; const gap = Math.max(0, t - was), k = speedOf(); was = t; now = Math.min(f.length, now + Math.min(.05, gap / 1000) * k); if (++seen > 20) { slow += gap > 30 ? 1 : slow > 0 ? -.5 : 0; if (slow > 24 && $('plC').width > 540) { fitStage($('plC').width > 800 ? .72 : .55); slow = seen = 0 } } if (t - asked > 250) { asked = t; f.ahead(now, $('plC').width, $('plC').height, k) } still(); if (now >= f.length) return pause(); loop = requestAnimationFrame(step) }; loop = requestAnimationFrame(step) }
function pause() { playing = false; cancelAnimationFrame(loop); if (globe) globe.soft = false; state(); again() }
$('plP').onclick = () => playing ? pause() : play(); $('plC').onclick = () => { if (!making) playing ? pause() : play() };
let seek = 0; $('plR').oninput = async () => { pause(); now = +$('plR').value / 10; still(); const k = ++seek, f = film; await f?.ready(now, $('plC').width, $('plC').height); if (k === seek && f === film && !playing) still() };
const redo = () => { made = null; pause(); start() };
$('plL').onclick = e => { const c = e.target.dataset.c; if (c) { app.pref('line', c); drawOpts(); redo() } }; $('plS').onclick = e => { const p = e.target.dataset.p; if (p && !making) { app.pref('speed', p); made = null; drawOpts(); state(); if (film) still() } };
$('plH').onchange = () => { app.pref('sharp', $('plH').checked ? 'on' : 'off'); $('tpH').checked = sharp(); if (globe) globe.sharp = sharp(); redo() };
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) pause() });

const fileName = t => [title(t), t.y && !title(t).includes(t.y) && t.y].filter(Boolean).join(' ').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'My trip';
const b64 = b => { let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(t) };
$('plV').onclick = async () => {
  if (!film || making) return; const job = making = {off: false}; pause(); const set = await Film.recorder().catch(() => null); if (job.off || !film || $('ply').hidden) { making = null; return state() } if (!set) { making = null; state(); return app.toast(native ? 'This phone can’t record video yet. Update Android System WebView in the Play Store, then try again.' : 'This browser can’t record video. Try the newest Chrome, Edge or Safari.') }
  const f = film, rate = speedOf(), parts = [], from = performance.now(); state(); show(0); let lock = null; if (native) { native.keepOn(true); native.fileStart(true) } else lock = await navigator.wakeLock?.request('screen').catch(() => null);
  function show(p) { const s = (performance.now() - from) / 1000, left = p > .04 ? s / p - s : 0; $('plA').firstElementChild.style.width = p * 100 + '%'; $('plK').textContent = `Making your video, ${Math.floor(p * 100)}%` + (left > 5 ? `. About ${left > 90 ? pl(Math.round(left / 60), 'minute') : pl(Math.ceil(left / 5) * 5, 'second')} left` : '') }
  let said = 0; try {
    const size = await Film.record(f, set, {rate, stopped: () => job.off || globe?.lost, progress: p => { if (performance.now() - said > 250) { said = performance.now(); show(p); now = p * f.length; px.setTransform(1, 0, 0, 1, 0, 0); px.globalAlpha = 1; px.drawImage(job.cv, 0, 0, $('plC').width, $('plC').height) } }, canvas: c => job.cv = c, put: async b => { if (native) { if (!native.filePart(true, b64(b))) throw Error('space') } else parts.push(new Blob([b])) }});
    if (size) made = {size, name: fileName(cur) + '.mp4', blob: native ? null : new Blob(parts, {type: 'video/mp4'})}; else if (!job.off) app.toast('The phone stopped the drawing. Keep the app open and try again.'); if (globe?.lost) setTimeout(revive, 400);
    if (made) app.toast(globe.offline && sharp() ? 'Your video is ready. There was no internet, so it uses the simpler map.' : 'Your video is ready');
  } catch (e) { app.toast(e.message === 'space' ? 'There is not enough free space for the video.' : 'The video could not be made. Try again.') }
  if (native) native.keepOn(false); lock?.release(); making = null; if (!made) now = 0; state(); $('plZ').textContent = made ? `${clock(f.length / rate)}, ${Math.max(1, Math.round(made.size / 1e6))} MB, no sound` : ''; if (film === f && !$('ply').hidden) { await f.ready(now, $('plC').width, $('plC').height); still() }
};
$('plY').onclick = () => { if (making) making.off = true }; $('plX').onclick = () => back();
$('plF').onclick = () => native ? native.shareFile(true, made.name) : app.give(made.blob, made.name); $('plD').onclick = () => native ? native.saveFile(true, made.name) : app.keep(made.blob, made.name);

// A trip file holds whole trips with their photos, to keep safe or open on another device
const asB64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob) });
let writing = false;
async function saveTrips(ts, name) {
  if (writing || !ts.length) return; writing = true; const parts = [], put = async text => { const b = new TextEncoder().encode(text); if (native) { for (let i = 0; i < b.length; i += 600000) if (!native.filePart(false, b64(b.subarray(i, i + 600000)))) throw Error('space') } else parts.push(new Blob([b])) }, ids = [...new Set(ts.flatMap(t => t.stops.flatMap(s => s.pics || [])))];
  try {
    if (ids.length > 6) app.toast('Getting the photos ready…'); if (native) native.fileStart(false); await put(`{"app":"my-country-map","file":"trips","v":1,"trips":${JSON.stringify(ts)},"photos":{`); let any = '';
    for (const id of ids) { const p = await getPic(id).catch(() => null); if (!p) continue; await put(`${any}${JSON.stringify(id)}:"${await asB64(p.b)}"`); any = ',' } await put('}}');
    const file = (name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'My trip') + ' trip.json'; if (native) native.saveFile(false, file); else app.keep(new Blob(parts, {type: 'application/json'}), file);
  } catch (e) { app.toast(e.message === 'space' ? 'There is not enough free space for the file.' : 'The file could not be made. Try again.') } writing = false;
}
async function readTrips(get) {
  if (app.blocked()) return; let d; try { d = JSON.parse(await (await get()).text()) } catch { return app.toast('That is not a trip file from this app.') }
  const mine = d?.app === 'my-country-map' && d.file === 'trips', got = mine || d?.app === 'country-map' ? read(d.trips, app.known) : []; if (!got.length) return app.toast('There are no trips in that file.');
  const old = got.filter(t => find(t.id)), swap = old.length && await app.ask(old.length === 1 ? `Replace ${title(find(old[0].id))}?` : `Replace ${old.length} trips?`, ['The file has a trip that is already here. Replace it with the one in the file, or keep yours.'], 'Replace', 'Keep mine'), use = got.filter(t => !find(t.id) || swap); if (!use.length) return;
  const pics = mine && d.photos && typeof d.photos === 'object' ? d.photos : {}, ids = [...new Set(use.flatMap(t => t.stops.flatMap(s => s.pics)))]; let lost = 0; if (ids.length > 6) app.toast('Opening the photos…');
  for (const id of ids) try { if (typeof pics[id] !== 'string') { if (!await getPic(id)) lost++; continue } const t = atob(pics[id]), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); const p = await shrink(new Blob([a], {type: 'image/jpeg'}), true); await store('readwrite', s => { s.put(p, id) }); thumbs.delete(id); if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id) } } catch { lost++ }
  const keep = new Set(ids), gone = use.flatMap(t => find(t.id)?.stops.flatMap(s => s.pics || []) || []).filter(id => !keep.has(id)), now = list(); app.save([...use.filter(t => !now.some(o => o.id === t.id)), ...now.map(o => use.find(t => t.id === o.id) || o)]); dropPics(gone);
  app.toast(`${use.length === 1 ? title(use[0]) : pl(use.length, 'trip')} opened` + (lost ? `. ${pl(lost, 'photo')} ${lost === 1 ? 'is' : 'are'} not in the file` : ''));
}
$('tIn').onclick = () => { if (!app.blocked()) native ? native.openTrip() : $('tF').click() }; $('tF').onchange = () => { const f = $('tF').files[0]; $('tF').value = ''; if (f) readTrips(async () => f) };
window.onTripFile = async () => { await readTrips(() => fetch('trip-in?' + Date.now())); native?.doneTrip() }; $('tOut').onclick = () => saveTrips(list(), list().length === 1 ? title(list()[0]) : 'All my trips');

// Closes the top window. False when none is open
function back() {
  if (!$('ply').hidden) { if (making) app.ask('Stop making the video?', ['What is done so far is thrown away.'], 'Stop').then(y => { if (y && making) { making.off = true; leave() } }); else leave(); return true }
  if (!$('tnw').hidden) { document.activeElement?.blur?.(); $('tnw').hidden = true; return true }
  for (const k of ['tpn', 'tfd', 'tst']) if (!$(k).hidden) { document.activeElement?.blur?.(); $(k).hidden = true; if (k === 'tfd' && !cur.stops.length && !cur.name) { app.save(list().filter(t => t.id !== cur.id)); shut() } return true }
  if (!$('trp').hidden) { document.activeElement?.blur?.(); shut(); return true } return false;
}
function leave() { pause(); build++; stage(false); $('ply').hidden = true; film?.close(); film = null; made = null; board?.draw() }
// Checks trips from a backup, and leaves out what it does not know
const once = () => { const had = new Set(); return id => { const v = typeof id === 'string' && /^\w{1,24}$/.test(id) && !had.has(id) ? id : newId(); had.add(v); return v } };
const read = (a, known, id = once()) => (Array.isArray(a) ? a : []).filter(t => t && typeof t === 'object').slice(0, 200).map(t => ({id: id(t.id), name: typeof t.name === 'string' ? t.name.slice(0, 60) : '', ...(yearOf(t.y) ? {y: yearOf(t.y)} : {}),
  stops: (Array.isArray(t.stops) ? t.stops : []).filter(s => s && typeof s.n === 'string' && Array.isArray(s.at) && s.at.length === 2 && Math.abs(+s.at[0]) <= 180 && Math.abs(+s.at[1]) <= 90).slice(0, 200).map((s, i) => ({n: s.n.slice(0, 60), at: s.at.map(Number), c: known(s.c) ? s.c : '', id: ['string', 'number'].includes(typeof s.id) ? s.id : '', ...(i ? {by: WAYS.includes(s.by) ? s.by : 'plane'} : WAYS.includes(s.by) ? {by: s.by} : {}), pics: (Array.isArray(s.pics) ? s.pics : []).filter(p => typeof p === 'string' && /^\w{1,24}$/.test(p)).slice(0, 12)}))}));
return {draw, back, read, close: () => { $('tnw').hidden = true; if (cur) { if (making) making.off = true; leave(); shut() } }, steps: () => ['tnw', 'trp', 'tst', 'tfd', 'tpn', 'ply'].filter(k => !$(k).hidden).length};
};
