// The Trips tab: stops, how you got to each, photos, and the video. app.js passes in what it shares
window.Trips = ({$, esc, app}) => {
const WAYS = Object.keys(Film.MODES), LINES = [['#1fa2ff', 'Blue'], ['#ff5436', 'Coral'], ['#ffc93c', 'Yellow'], ['#ffffff', 'White']], PACES = [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']], native = window.Android;
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, pl = (n, w, s = w + 's') => `${n.toLocaleString('en')} ${n === 1 ? w : s}`, num = n => Math.round(n).toLocaleString('en');
const PIN = 'M12 21.500S5 14.500 5 9.500a7 7 0 0 1 14 0c0 5-7 12-7 12zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5', CAM = 'M4 7.500h3.500L9 5h6l1.500 2.500H20v11H4zM12 9.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7', PLAY = 'M8 5l11 7-11 7z', HOLD = 'M8 5v14M16 5v14';
const list = () => app.trips(), find = id => list().find(t => t.id === id), title = t => t.name || 'My trip', newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let cur = null, at = -1, globe = null, board = null, thumbs = new Map(), run = 0;

// Photos stay on the device, in the browser's own database. b: large, s: small
const db = () => new Promise((ok, no) => { const q = indexedDB.open('trip-photos', 1); q.onupgradeneeded = () => q.result.createObjectStore('p'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) });
let shelf = null;
const store = async (mode, f) => { const d = await (shelf ??= db().catch(e => { shelf = null; throw e })); return new Promise((ok, no) => { const t = d.transaction('p', mode), r = f(t.objectStore('p')); t.oncomplete = () => ok(r?.result); t.onabort = t.onerror = () => no(t.error) }) };
const getPic = id => store('readonly', s => s.get(id)), dropPics = ids => ids.length && store('readwrite', s => { ids.forEach(id => s.delete(id)) }).catch(() => {});
const photo = async (id, small) => { const p = await getPic(id); if (!p) throw Error('gone'); return createImageBitmap(small ? p.s : p.b) };
async function shrink(blob) {
  const pic = await createImageBitmap(blob), cut = (w, h, X, Y, W, H, q) => new Promise((ok, no) => { const k = document.createElement('canvas'); k.width = w; k.height = h; k.getContext('2d').drawImage(pic, X, Y, W, H, 0, 0, w, h); k.toBlob(b => b ? ok(b) : no(Error('photo')), 'image/jpeg', q) });
  const f = Math.min(1, 1500 / Math.max(pic.width, pic.height)), z = Math.min(pic.width, pic.height); const b = await cut(Math.round(pic.width * f), Math.round(pic.height * f), 0, 0, pic.width, pic.height, .85), s = await cut(240, 240, (pic.width - z) / 2, (pic.height - z) / 2, z, z, .8); pic.close(); return {b, s};
}
const urls = new Map();
const showPic = async (img, id) => { try { if (!urls.has(id)) urls.set(id, URL.createObjectURL((await getPic(id)).s)); img.src = urls.get(id) } catch { img.replaceWith(Object.assign(document.createElement('span'), {className: 'lost', textContent: 'Photo not on this device'})) } };
const showPics = box => box.querySelectorAll('img[data-pic]').forEach(i => showPic(i, i.dataset.pic));

// What the map and the video need to know
const names = {id: c => app.vis(c), name: c => app.land(app.vis(c))?.name || '', at: c => app.land(app.vis(c))?.ll};
const cast = t => t.stops.map(s => ({name: s.n, ll: s.at, c: s.c, by: s.by, pics: s.pics || []}));
function world() {
  if (globe && !globe.lost) return globe;
  Film.setWorld(app.feats()); globe = Film.Globe(); if (!globe) return null; globe.sharp = sharp(); globe.shape('all', app.borders()); globe.loaded = () => { if (!$('trp').hidden && $('ply').hidden) board?.draw(); if (!$('tpn').hidden) pinBoard?.draw() }; return globe;
}
const sharp = () => app.pref('sharp') !== 'off', lineOf = () => LINES.some(l => l[0] === app.pref('line')) ? app.pref('line') : LINES[0][0], paceOf = () => PACES.some(p => p[0] === app.pref('pace')) ? app.pref('pace') : 'normal';
const edge = (id, g) => { if (!id) return null; if (!g.has(id)) { const f = app.feats().find(f => f.id === id); if (!f) return null; const q = f.geometry; g.shape(id, (q.type === 'Polygon' ? [q.coordinates] : q.coordinates).flat()) } return id };
const routes = t => Promise.all(t.stops.slice(1).map((s, i) => Film.route(t.stops[i].at, s.at, s.by)));

// The tab
const line1 = t => { const s = t.stops; return s.length ? s.length === 1 ? s[0].n : s[0].n === s[s.length - 1].n && s.length > 2 ? `${s[0].n} and back, by way of ${s[Math.floor(s.length / 2)].n}` : `${s[0].n} to ${s[s.length - 1].n}` : 'No stops yet' };
function draw() {
  const ts = list();
  $('tL').innerHTML = ts.map(t => `<button class="card trip" data-trip="${esc(t.id)}"><canvas width="720" height="360" hidden></canvas><span class="ch"><h2>${esc(title(t))}</h2><span>${pl(t.stops.length, 'stop')}</span></span><span class="sub">${esc(line1(t))}</span></button>`).join('')
    || `<div class="card empty"><h2>Turn a trip into a video</h2><p>Add your stops, choose plane, train or car for each, and watch it play across the globe. Add photos and share it.</p></div>`;
  $('tNew').lastChild.textContent = ts.length ? 'New trip' : 'Make your first trip';
  if (!$('trips').hidden) cards(); if (cur) { if (find(cur.id)) { cur = find(cur.id); if (!$('trp').hidden) drawTrip() } else shut() }
}
// A small map for each trip, one after another
async function cards() {
  const turn = ++run; for (const b of $('tL').querySelectorAll('.trip')) {
    const t = find(b.dataset.trip), k = b.querySelector('canvas'); if (!t || t.stops.length < 1) continue; const g = world(); if (!g) return;
    try { const S = cast(t).map(s => ({...s, v: Film.vec(s.ll)})), legs = await routes(t), pics = await smalls(t); if (turn !== run || !k.isConnected || !$('trp').hidden) return;
      const [a, w, y] = Film.fit(S, legs, 720, 360, [.12, .22, .88, .84]), c = Film.camera(a, w, y, 720, 360), was = g.sharp; g.sharp = false; try { await g.need(c); if (turn !== run) return; k.hidden = false; Film.overview(k.getContext('2d'), g, c, {S, legs, thumbs: pics, line: lineOf(), names, hush: true}) } finally { g.sharp = was } } catch {}
  }
}
const smalls = async t => { for (const s of t.stops) { const id = s.pics?.[0]; if (id && !thumbs.has(id)) try { thumbs.set(id, await photo(id, true)) } catch { thumbs.set(id, null) } } return thumbs };
$('tNew').onclick = () => { if (app.blocked()) return; const t = {id: newId(), name: '', stops: []}; app.save([t, ...list()]); openTrip(t.id); findStop() };
$('tL').onclick = e => { const id = e.target.closest('[data-trip]')?.dataset.trip; if (id) openTrip(id) };

// One trip
function openTrip(id) {
  cur = find(id); $('trp').hidden = false; $('trp').scrollTop = 0; run++;
  if (!board) { board = Film.Board($('tpC'), (x, c) => { const g = world(); return g && cur ? Film.overview(x, g, c, {S: board.S, legs: board.legs, thumbs, line: lineOf(), names}) : [] }); board.S = []; board.legs = []; board.tap = j => { if (j !== null) openStop(j) }; board.moved = () => board.own = true; board.resized = () => { if (!board.own) frame() } }
  board.own = false; drawTrip();
}
function shut() { cur = null; at = -1; ['trp', 'tst', 'tfd', 'tpn', 'ply'].forEach(k => $(k).hidden = true); draw() }
function frame() { if (!board?.S.length || !$('tpC').width) return; const k = $('tpC'); [board.at, board.w, board.fy] = Film.fit(board.S, board.legs, k.width, k.height, [.13, .2, .87, .84]); board.draw() }
async function drawTrip() {
  const t = cur; if (document.activeElement !== $('tpN')) $('tpN').value = t.name; const S = t.stops, none = !S.length;
  $('tpC').hidden = none || !world(); $('tpP').hidden = S.length < 2; $('tpZ').hidden = none; $('tpM').hidden = !app.fresh(S);
  const meta = legs => { const lands = new Set(S.map(s => names.id(s.c)).filter(Boolean)).size; $('tpS').textContent = none ? 'Add the places you went, in order.' : [pl(S.length, 'stop'), lands && pl(lands, 'country', 'countries'), legs?.length && num(legs.reduce((s, l) => s + l.km, 0)) + ' km'].filter(Boolean).join(', ') };
  const row = (s, i, legs) => (i ? `<button class="tleg" data-way="${i}" aria-label="${Film.MODES[s.by]} to ${esc(s.n)}. Change">${svg(Film.ICONS[s.by])}<span>${Film.MODES[s.by]}${legs ? `, ${num(legs[i - 1].km)} km` : ''}</span></button>` : '')
    + `<button class="tstop" data-stop="${i}"><span class="tpic">${s.pics?.length ? `<img alt="" data-pic="${esc(s.pics[0])}">` : `<span class="fl">${s.c ? app.flag(names.id(s.c)) : ''}</span>`}</span><span>${esc(s.n)}<small>${esc([names.name(s.c) !== s.n && names.name(s.c), s.pics?.length && pl(s.pics.length, 'photo')].filter(Boolean).join(', '))}</small></span><span class="chev">›</span></button>`;
  const fill = legs => { const y = $('trp').scrollTop, f = document.activeElement?.dataset?.stop; $('tpL').innerHTML = S.map((s, i) => row(s, i, legs)).join(''); showPics($('tpL')); $('trp').scrollTop = y; if (f !== undefined) $('tpL').querySelector(`[data-stop="${f}"]`)?.focus({preventScroll: true}) };
  meta(); fill(); if (none) return; const legs = await routes(t), pics = await smalls(t); if (cur !== t || !pics) return;
  meta(legs); fill(legs); board.S = cast(t).map(s => ({...s, v: Film.vec(s.ll)})); board.legs = legs; board.size(); board.own ? board.draw() : frame();
}
function put(change, keep) { if (app.blocked()) return false; const t = {...cur, ...change}; if (!keep && board) board.own = false; app.save(list().map(o => o.id === t.id ? t : o)); return true }
$('tpN').onchange = () => put({name: $('tpN').value.trim().slice(0, 60)}, true); $('tpN').onkeydown = e => { if (e.key === 'Enter') $('tpN').blur() };
$('tpX').onclick = () => back(); $('tpA').onclick = () => findStop(); $('tpM').onclick = () => app.mark(cur.stops);
$('tpZ').onclick = async () => { const t = cur, n = t.stops.flatMap(s => s.pics || []).length; if (app.blocked() || !await app.ask(`Delete ${title(t)}?`, ['The trip and its stops are removed.', ...(n ? ['Its photos are removed from this app. Your own copies are not touched.'] : [])], 'Delete')) return; dropPics(t.stops.flatMap(s => s.pics || [])); app.save(list().filter(o => o.id !== t.id)); shut() };
$('tpL').onclick = e => { const d = e.target.closest('button')?.dataset; if (d) openStop(+(d.stop ?? d.way)) };
$('tpP').onclick = () => openFilm();

// One stop
function openStop(i) { at = i; $('tst').hidden = false; $('tst').scrollTop = 0; drawStop() }
function drawStop() {
  const s = cur?.stops[at]; if (!s) { $('tst').hidden = true; return } const p = s.pics || [];
  $('tsF').textContent = s.c ? app.flag(names.id(s.c)) : ''; if (document.activeElement !== $('tsN')) $('tsN').value = s.n; $('tsS').textContent = [`Stop ${at + 1} of ${cur.stops.length}`, names.name(s.c)].filter(Boolean).join(', ');
  $('tsW').hidden = !at; $('tsM').innerHTML = WAYS.map(w => `<button data-by="${w}" aria-pressed="${s.by === w}">${svg(Film.ICONS[w])}${Film.MODES[w]}</button>`).join('');
  $('tsP').innerHTML = p.map((id, j) => `<span><img alt="Photo ${j + 1}" data-pic="${esc(id)}"><button data-off="${j}" aria-label="Remove photo ${j + 1}">×</button></span>`).join('') + (p.length < 12 ? `<button class="addp" data-add="1">${svg(CAM)}Add photos</button>` : ''); showPics($('tsP'));
  $('tsU').disabled = at < 1; $('tsD').disabled = at > cur.stops.length - 2;
}
const edit = (i, change) => { const ok = put({stops: cur.stops.map((s, j) => j === i ? {...s, ...change} : s)}, true); if (!$('tst').hidden) drawStop(); return ok };
function shift(by) { const S = [...cur.stops], [s] = S.splice(at, 1); S.splice(at + by, 0, s); at += by; if (put({stops: ways(S)})) drawStop() }
const ways = S => S.map((s, i) => i && !s.by ? {...s, by: guess(S, i)} : s);
const guess = (S, i) => { const d = Film.km(Film.vec(S[i - 1].at), Film.vec(S[i].at)), was = S[i - 1].by; return d > 700 ? 'plane' : was && was !== 'plane' ? was : 'car' };
$('tsN').onchange = () => { const n = $('tsN').value.trim().slice(0, 60); if (n) edit(at, {n}); else $('tsN').value = cur.stops[at].n }; $('tsN').onkeydown = e => { if (e.key === 'Enter') $('tsN').blur() };
$('tsX').onclick = () => back(); $('tsU').onclick = () => shift(-1); $('tsD').onclick = () => shift(1);
$('tsM').onclick = e => { const w = e.target.closest('[data-by]')?.dataset.by; if (w) edit(at, {by: w}) };
$('tsR').onclick = () => { if (app.blocked()) return; const old = cur, i = at, s = cur.stops[i]; $('tst').hidden = true; if (put({stops: ways(cur.stops.filter((_, j) => j !== i))})) app.toast(`${s.n} removed`, () => { const t = find(old.id); if (t) app.save(list().map(o => o.id === old.id ? {...o, stops: ways([...o.stops.slice(0, i), s, ...o.stops.slice(i)])} : o)) }) };
$('tsP').onclick = e => { const d = e.target.closest('button')?.dataset; if (!d) return; if (d.add) { if (!app.blocked()) native ? native.pickPhotos() : $('tsI').click() } else if (d.off) { const p = [...cur.stops[at].pics], [id] = p.splice(+d.off, 1); if (edit(at, {pics: p})) dropPics([id]) } };
async function take(blobs) {
  const t = cur?.id, i = at, room = 12 - (cur?.stops[i]?.pics?.length || 0), ids = []; let bad = 0; if (!t || i < 0) return; if (blobs.length > 2) app.toast('Adding your photos…');
  for (const get of blobs.slice(0, room)) try { const p = await shrink(await get()), id = newId(); await store('readwrite', s => { s.put(p, id) }); ids.push(id) } catch { bad++ }
  const o = find(t); if (!o?.stops[i]) return dropPics(ids); if (ids.length) app.save(list().map(x => x.id === t ? {...x, stops: x.stops.map((s, j) => j === i ? {...s, pics: [...(s.pics || []), ...ids]} : s)} : x)); if (!$('tst').hidden) drawStop();
  app.toast(bad ? `${pl(bad, 'photo')} could not be added.` : blobs.length > room ? 'A stop can have up to 12 photos.' : `${pl(ids.length, 'photo')} added`);
}
$('tsI').onchange = () => { const f = [...$('tsI').files]; $('tsI').value = ''; take(f.map(x => async () => x)) };
window.onPhotos = n => take(Array.from({length: n}, (_, i) => async () => (await fetch(`picked/${i}?${Date.now()}`)).blob()));

// Finding a place
let found = [];
function findStop() { $('tfd').hidden = false; $('tfd').scrollTop = 0; $('tfQ').value = ''; drawFind(); setTimeout(() => $('tfQ').focus()) }
const asCity = t => ({n: t[1], sub: [t[5], names.name(t[2])].filter(Boolean).join(', '), at: [t[3], t[4]], c: t[2], id: t[0], ic: app.flag(names.id(t[2]))}), asSpot = p => ({n: p[10] && p[10].length < p[1].length ? p[10] : p[1], sub: app.where(p), at: [p[3], p[4]], c: p[2][0], id: p[0], ic: app.pin(p), raw: 1}), asLand = c => ({n: c.name, sub: 'Country', at: c.ll, c: c.id, id: '', ic: app.flag(c.id)});
function drawFind() {
  const q = app.plain($('tfQ').value.trim()), S = cur.stops, last = S[S.length - 1]; let head = 'Matches';
  if (q) { const rank = (a, b) => b.p.startsWith(q) - a.p.startsWith(q), cs = app.cities().filter(t => t.p.includes(q)).sort(rank).slice(0, 30).map(asCity), ps = app.spots().filter(p => p.p.includes(q)).sort((a, b) => b[6] - a[6]).slice(0, 12).map(asSpot), ls = app.lands().filter(c => c.p.includes(q)).sort(rank).slice(0, 4).map(asLand); const near = o => app.plain(o.n).startsWith(q); found = [...cs.filter(near).slice(0, 12), ...ls.filter(near), ...ps.filter(near), ...cs.filter(o => !near(o)).slice(0, 12), ...ps.filter(o => !near(o)), ...ls.filter(o => !near(o))] }
  else if (S.length) { head = 'Nearby and earlier stops'; const v = Film.vec(last.at), back = S.slice(0, -1).filter((s, i, a) => s.n !== last.n && a.findIndex(o => o.n === s.n) === i).slice(0, 3).map(s => ({n: s.n, sub: s === S[0] ? 'Back to the start' : 'Earlier stop', at: s.at, c: s.c, id: s.id, ic: s.c ? app.flag(names.id(s.c)) : ''})); found = [...back, ...app.cities().map(t => [Film.km(v, Film.vec([t[3], t[4]])), t]).filter(d => d[0] > 15 && d[0] < 900).sort((a, b) => a[0] - b[0]).slice(0, 60).sort((a, b) => app.rank(a[1]) - app.rank(b[1])).slice(0, 14).map(d => asCity(d[1]))] }
  else { head = 'Start from'; const home = app.home(), mine = app.mine(); found = [...app.cities().filter(t => home && names.id(t[2]) === home).slice(0, 6), ...mine.slice(0, 10)].filter((t, i, a) => a.indexOf(t) === i).map(asCity); if (!found.length) found = app.cities().slice(0, 14).map(asCity) }
  $('tfR').innerHTML = `<button class="item" data-pin="1"><span class="fl">${svg(PIN)}</span><span>Put a pin on the map<small>For anywhere that is not on the list</small></span></button>` + (found.length ? `<h3>${head}</h3>` + found.map((o, i) => `<button class="item" data-f="${i}"><span class="fl">${o.ic}</span><span>${esc(o.n)}<small>${esc(o.sub)}</small></span></button>`).join('') : '<p class="none">Nothing matches. Put a pin on the map instead.</p>');
}
$('tfQ').oninput = () => { drawFind(); $('tfd').scrollTop = 0 }; $('tfX').onclick = () => back();
$('tfR').onclick = e => { const d = e.target.closest('button')?.dataset; if (!d) return; if (d.pin) return openPin(); const o = found[+d.f]; addStop({n: o.n.slice(0, 60), at: o.at, c: o.c, id: o.id}) };
function addStop(s) { const S = ways([...cur.stops, {...s, pics: []}]); if (!put({stops: S})) return; $('tfd').hidden = $('tpn').hidden = true; if (S.length > 1) app.toast(`${s.n} added, by ${Film.MODES[S[S.length - 1].by].toLowerCase()}`); $('tpA').scrollIntoView({block: 'nearest'}) }

// A pin for anywhere else
let pinBoard = null;
function openPin() {
  if (!world()) return app.toast('This device can’t draw the map.'); $('tpn').hidden = false; $('tnN').value = $('tfQ').value.trim(); if (!pinBoard) { pinBoard = Film.Board($('tnC'), (x, c) => { x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(world().draw(c, [['all', .4, true]]), 0, 0) }); pinBoard.moved = tell; pinBoard.tap = (_, ll) => { if (ll) { pinBoard.at = Film.vec(ll); tell(); pinBoard.draw() } } }
  const S = cur.stops, ll = S.length ? S[S.length - 1].at : app.land(app.home())?.ll || [15, 25]; pinBoard.at = Film.vec(ll); pinBoard.w = (S.length ? 900 : 5000) / 6371; tell(); requestAnimationFrame(() => { pinBoard.size(); pinBoard.draw() });
}
const spot = () => Film.geo(pinBoard.at), tell = () => { const id = app.areaAt(spot()); $('tnS').textContent = id ? app.land(id)?.name || '' : 'At sea' };
$('tnX').onclick = () => back(); $('tnI').onclick = () => pinBoard.zoom(.6); $('tnO').onclick = () => pinBoard.zoom(1.7);
$('tnA').onclick = () => { const [l, p] = spot(), id = app.areaAt([l, p]) || ''; addStop({n: $('tnN').value.trim().slice(0, 60) || app.land(id)?.name || 'At sea', at: [+l.toFixed(3), +p.toFixed(3)], c: id, id: ''}) };

// Watching it and making the video
let film = null, now = 0, playing = false, loop = 0, build = 0, making = null, made = null;
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, px = $('plC').getContext('2d', {alpha: false});
function openFilm() { if (!world()) return app.toast('This device can’t draw the map.'); made = null; globe.retry(); $('ply').hidden = false; $('ply').scrollTop = 0; $('plT').textContent = title(cur); drawOpts(); state(); start(true) }
function drawOpts() { $('plL').innerHTML = LINES.map(([c, n]) => `<button data-c="${c}" style="background:${c}" aria-label="${n}" aria-pressed="${lineOf() === c}"></button>`).join(''); $('plS').innerHTML = PACES.map(([k, n]) => `<button data-p="${k}" aria-pressed="${paceOf() === k}">${n}</button>`).join(''); $('plH').checked = sharp() }
const flagsFor = async t => new Map((await app.flagPics([...new Set(t.stops.map(s => names.id(s.c)).filter(Boolean))])));
async function start(first) {
  const turn = ++build, t = cur, share = film?.length ? now / film.length : 0; $('plM').hidden = false; $('plM').textContent = 'Getting the map ready…';
  try {
    await Promise.all(['600', '800'].map(w => document.fonts.load(w + ' 40px Overpass'))); const f = await Film.make({trip: {name: t.name, stops: cast(t)}, globe: world(), flags: await flagsFor(t), borders: edge, photo, names, line: lineOf(), pace: paceOf()}); if (turn !== build || $('ply').hidden) return f.close();
    film?.close(); film = f; now = first ? 0 : share * f.length; $('plR').max = Math.round(f.length * 10); await f.ready(now, $('plC').width, $('plC').height); if (turn !== build || $('ply').hidden) return; $('plM').hidden = true; still(); if (first && !app.calm) play();
  } catch { if (turn === build) $('plM').textContent = 'The trip could not be drawn. Close it and try again.' }
}
function still() { if (!film) return; film.draw(px, now, $('plC').width, $('plC').height); $('plR').value = Math.round(now * 10); $('plR').setAttribute('aria-valuetext', clock(now)); $('plN').textContent = `${clock(now)} / ${clock(film.length)}` }
function state() { $('plP').innerHTML = svg(playing ? HOLD : PLAY); $('plP').setAttribute('aria-label', playing ? 'Pause' : 'Play'); $('plW').hidden = !making; $('plB').hidden = $('plO').hidden = !!making; $('plV').hidden = !!making || !!made; $('plG').hidden = !made || !!making }
function play() { if (!film || making) return; if (now >= film.length - .05) now = 0; playing = true; state(); let was = performance.now(), asked = 0; const f = film; cancelAnimationFrame(loop);
  const step = t => { if (!playing || film !== f) return; now = Math.min(f.length, now + Math.min(.1, (t - was) / 1000)); was = t; if (t - asked > 350) { asked = t; f.ahead(now, $('plC').width, $('plC').height) } still(); if (now >= f.length) { playing = false; return state() } loop = requestAnimationFrame(step) }; loop = requestAnimationFrame(step) }
function pause() { playing = false; cancelAnimationFrame(loop); state() }
$('plP').onclick = () => playing ? pause() : play(); $('plC').onclick = () => { if (!making) playing ? pause() : play() };
let seek = 0; $('plR').oninput = async () => { pause(); now = +$('plR').value / 10; still(); const k = ++seek, f = film; await f?.ready(now, $('plC').width, $('plC').height); if (k === seek && f === film && !playing) still() };
const redo = () => { made = null; pause(); start() };
$('plL').onclick = e => { const c = e.target.dataset.c; if (c) { app.pref('line', c); drawOpts(); redo() } }; $('plS').onclick = e => { const p = e.target.dataset.p; if (p) { app.pref('pace', p); drawOpts(); redo() } };
$('plH').onchange = () => { app.pref('sharp', $('plH').checked ? 'on' : 'off'); if (globe) globe.sharp = sharp(); redo() };
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) pause() });

const b64 = b => { let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(t) };
$('plV').onclick = async () => {
  if (!film || making) return; pause(); const set = await Film.recorder(); if (!set) return app.toast(native ? 'This phone can’t record video yet. Update Android System WebView in the Play Store, then try again.' : 'This browser can’t record video. Try the newest Chrome, Edge or Safari.');
  const f = film, job = making = {off: false}, parts = [], from = performance.now(); state(); show(0); let lock = null; if (native) { native.keepOn(true); native.videoStart() } else lock = await navigator.wakeLock?.request('screen').catch(() => null);
  function show(p) { const s = (performance.now() - from) / 1000, left = p > .04 ? s / p - s : 0; $('plA').firstElementChild.style.width = p * 100 + '%'; $('plK').textContent = `Making your video, ${Math.floor(p * 100)}%` + (left > 5 ? `. About ${left > 90 ? pl(Math.round(left / 60), 'minute') : pl(Math.ceil(left / 5) * 5, 'second')} left` : '') }
  let said = 0; try {
    const size = await Film.record(f, set, {stopped: () => job.off || globe?.lost, progress: p => { if (performance.now() - said > 250) { said = performance.now(); show(p); now = p * f.length; px.drawImage(job.cv, 0, 0, $('plC').width, $('plC').height) } }, canvas: c => job.cv = c, put: async b => { if (native) { if (!native.videoPart(b64(b))) throw Error('space') } else parts.push(new Blob([b])) }});
    if (size) made = {size, name: (title(cur).replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'My trip') + '.mp4', blob: native ? null : new Blob(parts, {type: 'video/mp4'})}; else if (!job.off) app.toast('The phone stopped the drawing. Keep the app open and try again.');
    if (made) app.toast(globe.offline && sharp() ? 'Your video is ready. There was no internet, so it uses the simpler map.' : 'Your video is ready');
  } catch (e) { app.toast(e.message === 'space' ? 'There is not enough free space for the video.' : 'The video could not be made. Try again.') }
  if (native) native.keepOn(false); lock?.release(); making = null; if (!made) now = 0; state(); $('plZ').textContent = made ? `${clock(f.length)}, ${Math.max(1, Math.round(made.size / 1e6))} MB, no sound` : ''; if (film === f && !$('ply').hidden) { await f.ready(now, $('plC').width, $('plC').height); still() }
};
$('plY').onclick = () => { if (making) making.off = true }; $('plX').onclick = () => back();
$('plF').onclick = () => native ? native.shareVideo(made.name) : app.give(made.blob, made.name); $('plD').onclick = () => native ? native.saveVideo(made.name) : app.keep(made.blob, made.name);

// Closes the top window. False when none is open
function back() {
  if (!$('ply').hidden) { if (making) app.ask('Stop making the video?', ['What is done so far is thrown away.'], 'Stop').then(y => { if (y && making) { making.off = true; leave() } }); else leave(); return true }
  for (const k of ['tpn', 'tfd', 'tst']) if (!$(k).hidden) { document.activeElement?.blur?.(); $(k).hidden = true; if (k === 'tfd' && !cur.stops.length && !cur.name) { app.save(list().filter(t => t.id !== cur.id)); shut() } return true }
  if (!$('trp').hidden) { document.activeElement?.blur?.(); shut(); return true } return false;
}
function leave() { pause(); build++; $('ply').hidden = true; film?.close(); film = null; made = null; board?.draw() }
// Checks trips from a backup, and leaves out what it does not know
const read = (a, known) => (Array.isArray(a) ? a : []).filter(t => t && typeof t === 'object').slice(0, 200).map(t => ({id: typeof t.id === 'string' && /^\w{1,24}$/.test(t.id) ? t.id : newId(), name: typeof t.name === 'string' ? t.name.slice(0, 60) : '',
  stops: (Array.isArray(t.stops) ? t.stops : []).filter(s => s && typeof s.n === 'string' && Array.isArray(s.at) && s.at.length === 2 && Math.abs(+s.at[0]) <= 180 && Math.abs(+s.at[1]) <= 90).slice(0, 200).map((s, i) => ({n: s.n.slice(0, 60), at: s.at.map(Number), c: known(s.c) ? s.c : '', id: ['string', 'number'].includes(typeof s.id) ? s.id : '', ...(i ? {by: WAYS.includes(s.by) ? s.by : 'plane'} : WAYS.includes(s.by) ? {by: s.by} : {}), pics: (Array.isArray(s.pics) ? s.pics : []).filter(p => typeof p === 'string' && /^\w{1,24}$/.test(p)).slice(0, 12)}))}));
return {draw, back, read, close: () => { if (cur) { if (making) making.off = true; leave(); shut() } }, steps: () => ['trp', 'tst', 'tfd', 'tpn', 'ply'].filter(k => !$(k).hidden).length};
};
