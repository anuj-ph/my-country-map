{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const flag = id => String.fromCodePoint(...[...id].map(c => 127397 + c.charCodeAt(0)));
const CONTS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania', 'Antarctica'];
const REGIONAL = {AU: 'states and territories', BR: 'states', CA: 'provinces', CN: 'provinces', ID: 'provinces', IN: 'states and territories', RU: 'regions', US: 'states', ZA: 'provinces'};
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const wide = matchMedia('(min-width:860px)');

// ---------- state ----------
// places: {IN: {s: 'been'|'want', y: [years], n: note, r: [region codes]}}
let C = [], byId = {}, places = {}, goal = {n: 50, y: new Date().getFullYear() + 4, c: 'un'};
let ready = false, sel = null, view = 'map', filt = 'all', regs = null, regFor = null;
let mode = innerWidth < innerHeight ? 'globe' : 'flat';
try { mode = localStorage.getItem('mode') || mode } catch {}

const st = id => places[id]?.s || '';
const counts = c => goal.c === 'all' || c.un || (c.id === 'VA' && goal.c !== 'un') || (c.id === 'PS' && goal.c === 'obs');
const tally = s => C.filter(c => counts(c) && st(c.id) === s).length;

// ---------- saving: a file kept by the Android app, or localStorage in a desktop browser ----------
const LS = 'country-map', native = window.Android;
const pack = () => JSON.stringify({app: 'country-map', v: 1, places, goal});
function save() { try { native ? native.store(pack()) : localStorage.setItem(LS, pack()) } catch { toast('That change could not be saved. Check your phone’s free space.') } }
// Accepts only known countries and well-formed fields, so a damaged or edited file cannot break the app.
function unpack(text) {
  const d = JSON.parse(text); if (!d || typeof d.places !== 'object' || !d.places) throw new Error('not a backup');
  const p = {};
  for (const [id, v] of Object.entries(d.places)) if (byId[id] && ['been', 'want'].includes(v?.s)) {
    p[id] = {s: v.s};
    if (Array.isArray(v.y)) p[id].y = [...new Set(v.y.map(Number).filter(y => y >= 1900 && y <= 2100))].sort();
    if (typeof v.n === 'string') p[id].n = v.n.slice(0, 2000);
    if (Array.isArray(v.r)) p[id].r = v.r.filter(k => typeof k === 'string' && k.startsWith(id + '-'));
  }
  const g = d.goal || {}, n = Math.round(+g.n), y = Math.round(+g.y);
  return {places: p, goal: {n: n >= 1 && n <= 250 ? n : goal.n, y: y >= 2000 && y <= 2100 ? y : goal.y, c: ['un', 'unva', 'obs', 'all'].includes(g.c) ? g.c : goal.c}};
}
function load() {
  try { const t = native ? native.load() : localStorage.getItem(LS); if (t) ({places, goal} = unpack(t)) } catch { toast('Your saved countries could not be read. Restore a backup from Stats.') }
  ready = true; render();
}
window.onBackup = text => {
  let d; try { d = unpack(text) } catch { return toast('That file is not a backup from this app.') }
  const old = {places, goal}; flushNote(); ({places, goal} = d); save(); render();
  toast(`Restored ${Object.keys(places).length} countries`, () => { ({places, goal} = old); save(); render() });
};
window.onNote = t => toast(t);

function change(id, patch, msg) {
  if (!ready) return toast('Still loading your countries. Try again in a moment.');
  const old = places[id] && JSON.parse(JSON.stringify(places[id]));
  const next = {...places[id], ...patch};
  if (next.s) places[id] = next; else delete places[id];
  save(); render();
  if (msg) toast(msg, () => { if (old) places[id] = old; else delete places[id]; save(); render() });
}
function setStatus(id, s) {
  if (st(id) === s) return;
  const n = byId[id].name;
  change(id, s ? {s} : {s: ''}, s === 'been' ? `${n} marked as been` : s === 'want' ? `${n} is on your list` : `${n} cleared`);
}
let tTimer;
function toast(t, undo) {
  clearTimeout(tTimer); $('tT').textContent = t; $('tU').hidden = !undo; $('toast').hidden = false;
  $('tU').onclick = () => { undo(); $('toast').hidden = true };
  tTimer = setTimeout(() => $('toast').hidden = true, 5000);
}

// ---------- map ----------
const cv = $('cv'), ctx = cv.getContext('2d'), G = {type: 'Sphere'}, grat = d3.geoGraticule10();
let feats = [], W = 0, H = 0, rot = [-60, -18], gz = 1, flat = null, fk = 1, fx = 0, fy = 0, queued = false;
const css = v => { const e = $('map'); e.style.outlineColor = `var(--${v})`; const c = getComputedStyle(e).outlineColor; return c };
let pal = {};
const readPal = () => { for (const k of ['sea', 'deep', 'land', 'line', 'been', 'want']) pal[k] = css(k) };
const gR = () => Math.min(W * .46, H * .4) * gz;
const globe = () => d3.geoOrthographic().rotate(rot).scale(gR()).translate([W / 2, H * .53]).clipAngle(90).precision(.4);
const draw = () => { if (!queued) { queued = true; requestAnimationFrame(paint) } };

function setupFlat() {
  const p = d3.geoEqualEarth().rotate([-11, 0]).fitWidth(W * .98, G);
  const gp = d3.geoPath(p), b = gp.bounds(G);
  flat = {p, w: b[1][0] - b[0][0], h: b[1][1] - b[0][1], sphere: new Path2D(gp(G)), items: feats.map(f => ({id: f.id, d: new Path2D(gp(f) || '')}))};
}
function homeFlat() { fk = Math.max(1, H * .55 / flat.h); center([20, 18]) }
function center(ll) { const q = flat.p(ll); fx = W / 2 - q[0] * fk; fy = H * .53 - q[1] * fk; clampFlat() }
function clampFlat() {
  const w = W * fk, h = flat.h * fk;
  fx = Math.min(W * .5, Math.max(W * .5 - w, fx)); fy = Math.min(H * .53, Math.max(H * .53 - h, fy));
}
const TINY = 26; // smaller than this many square pixels gets a dot
function dots(c, pos, scale, r, showWant) {
  const f = c.area * scale * scale;
  return f < TINY && pos && (showWant || st(c.id) !== 'want');
}
function paint() {
  queued = false; if (!W || !feats.length) return;
  const dpr = Math.min(devicePixelRatio || 1, 2.5);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  let P, scale;
  const colour = id => pal[st(id)] || pal.land;
  if (mode === 'globe') {
    P = globe(); scale = P.scale(); const gp = d3.geoPath(P, ctx);
    ctx.beginPath(); gp(G); ctx.fillStyle = pal.sea; ctx.fill();
    ctx.beginPath(); gp(grat); ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = .7; ctx.stroke();
    for (const s of ['', 'want', 'been']) { ctx.beginPath(); feats.forEach(f => { if (st(f.id) === s) gp(f) }); ctx.fillStyle = pal[s] || pal.land; ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = .7; ctx.stroke() }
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
    small.push([c.id, q[0], q[1]]);
    ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 7); ctx.fillStyle = colour(c.id); ctx.fill();
    if (s || c.id === sel) { ctx.strokeStyle = c.id === sel ? '#fff' : pal.line; ctx.lineWidth = c.id === sel ? 2.5 : 1.2; ctx.stroke() }
  }
}
let small = [];
function pick(x, y, touch) {
  let best = null, bd = touch ? 13 : 8;
  small.forEach(([id, a, b]) => { const d = Math.hypot(a - x, b - y) - (st(id) ? 2 : 0); if (d < bd) { bd = d; best = id } });
  if (best) return best;
  let ll;
  if (mode === 'globe') { if (Math.hypot(x - W / 2, y - H * .53) > gR()) return null; ll = globe().invert([x, y]) }
  else ll = flat.p.invert([(x - fx) / fk, (y - fy) / fk]);
  if (!ll || isNaN(ll[0])) return null;
  const f = feats.find(f => f.id !== '__' && d3.geoContains(f, ll));
  return f ? f.id : null;
}
function zoomBy(f, x = W / 2, y = H * .53) {
  if (mode === 'globe') gz = Math.min(14, Math.max(.8, gz * f));
  else { const k = Math.min(40, Math.max(1, fk * f)); fx = x - (x - fx) * k / fk; fy = y - (y - fy) * k / fk; fk = k; clampFlat() }
  draw();
}
let fly;
function flyTo(ll) {
  cancelAnimationFrame(fly);
  const up = wide.matches ? 0 : .16; // keep the country above the sheet on phones
  const t0 = performance.now(), D = calm ? 1 : 500;
  if (mode === 'globe') {
    const a = [...rot], t = [-ll[0], Math.max(-80, Math.min(80, -ll[1] + up * 60 / gz))];
    let dx = ((t[0] - a[0] + 540) % 360 + 360) % 360 - 180;
    const go = now => { const k = Math.min(1, Math.max(0, now - t0) / D), e = 1 - (1 - k) ** 3; rot = [a[0] + dx * e, a[1] + (t[1] - a[1]) * e]; draw(); if (k < 1) fly = requestAnimationFrame(go) };
    fly = requestAnimationFrame(go);
  } else { center(ll); fy -= up * H * .8; clampFlat(); draw() }
}
// drag, pinch and tap
const pts = new Map(); let moved = 0, pinch = 0;
const at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] };
cv.addEventListener('pointerdown', e => { cancelAnimationFrame(fly); cv.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, at(e)); pinch = 0 });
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
  else { fx += dx / n; fy += dy / n; clampFlat() }
  draw();
});
const up = e => {
  if (!pts.has(e.pointerId)) return; const q = pts.get(e.pointerId); pts.delete(e.pointerId); pinch = 0;
  if (e.type === 'pointerup' && moved < 6 && !pts.size && feats.length) { const id = pick(q[0], q[1], e.pointerType !== 'mouse'); id ? open(id) : close() }
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => $('tip').hidden = true);
cv.addEventListener('wheel', e => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * .0016), ...at(e)) }, {passive: false});
$('zin').onclick = () => zoomBy(1.6); $('zout').onclick = () => zoomBy(1 / 1.6);
function setMode(m) {
  mode = m; try { localStorage.setItem('mode', m) } catch {}
  $('map').className = m; $('mode').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); draw();
}
$('mode').onclick = e => e.target.dataset.m && setMode(e.target.dataset.m);
const sizeWatch = new ResizeObserver(() => {
  const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || (w === W && h === H)) return;
  W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, 2.5); cv.width = w * dpr; cv.height = h * dpr;
  if (feats.length) { setupFlat(); homeFlat(); paint() }
});
const themeWatch = () => { readPal(); draw() };
new MutationObserver(themeWatch).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', themeWatch);

// ---------- country sheet ----------
let noteTimer = 0;
function open(id, go) { flushNote(); sel = id; $('nI').value = places[id]?.n || ''; $('yI').value = ''; $('sheet').hidden = false; $('sheet').scrollTop = 0; drawSheet(); draw(); if (go) flyTo(byId[id].ll) }
function close() { flushNote(); sel = null; $('sheet').hidden = true; draw() }
function flushNote() { if (noteTimer) { clearTimeout(noteTimer); noteTimer = 0; if (sel && places[sel]) save() } }
function drawSheet() {
  if (!sel) return;
  const c = byId[sel], p = places[sel], s = st(sel);
  $('cF').textContent = flag(c.id); $('cN').textContent = c.name;
  $('cS').textContent = [c.cont, c.un ? '' : c.id === 'VA' || c.id === 'PS' ? 'UN observer' : c.id === 'AQ' ? '' : 'not a UN member', c.cap && c.cap !== c.name ? 'capital ' + c.cap : ''].filter(Boolean).join(', ');
  $('st').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === s));
  $('yW').hidden = $('nW').hidden = !s;
  $('yL').textContent = s === 'want' ? 'Planned for' : 'Years visited';
  $('yC').innerHTML = (p?.y || []).map(y => `<button data-y="${+y}" aria-label="Remove ${+y}">${+y} ×</button>`).join('');
  if (document.activeElement !== $('nI') && !noteTimer) $('nI').value = p?.n || '';
  $('rB').hidden = !REGIONAL[sel];
  if (REGIONAL[sel]) $('rB').textContent = `Mark ${REGIONAL[sel]}` + (p?.r?.length ? ` (${p.r.length} so far)` : '');
}
$('cX').onclick = close;
$('st').onclick = e => { const s = e.target.dataset.s; if (s !== undefined) setStatus(sel, s) };
$('yF').onsubmit = e => { e.preventDefault(); const y = +$('yI').value; if (y >= 1900 && y <= 2100) { change(sel, {y: [...new Set([...(places[sel].y || []), y])].sort()}); $('yI').value = '' } };
$('yC').onclick = e => { const y = +e.target.dataset.y; if (y) change(sel, {y: places[sel].y.filter(v => v !== y)}, `${y} removed`) };
$('nI').oninput = () => { if (!ready || !places[sel]) return; places[sel] = {...places[sel], n: $('nI').value}; clearTimeout(noteTimer); noteTimer = setTimeout(flushNote, 700) };
$('nI').onblur = flushNote;
addEventListener('pagehide', flushNote);
// Returns true when there was something to close; the Android back gesture leaves the app otherwise.
window.appBack = () => {
  if (!$('shr').hidden) $('shr').hidden = true; else if (!$('reg').hidden) closeReg(); else if (!$('sheet').hidden) close();
  else if (!wide.matches && view !== 'map') show('map'); else return false;
  return true;
};
addEventListener('visibilitychange', () => document.hidden && flushNote());
addEventListener('keydown', e => { if (e.key === 'Escape') window.appBack() });

// ---------- states and provinces ----------
async function openReg(id) {
  if (!regs) try { const t = await (await fetch('data/regions.json')).json(); regs = topojson.feature(t, t.objects.g).features } catch { return toast('The region map did not load. Try again.') }
  regFor = id; $('reg').hidden = false; $('rN').textContent = byId[id].name;
  const fs = regs.filter(f => f.id.startsWith(id + '-')).sort((a, b) => a.properties.n.localeCompare(b.properties.n)), fc = {type: 'FeatureCollection', features: fs};
  const w = $('rsvg').clientWidth, h = $('rsvg').clientHeight, ll = byId[id].ll;
  const p = (id === 'US' ? d3.geoAlbersUsa() : d3.geoAzimuthalEqualArea().rotate([-ll[0], -ll[1]])).fitExtent([[12, 12], [w - 12, h - 12]], fc), gp = d3.geoPath(p);
  $('rsvg').setAttribute('viewBox', `0 0 ${w} ${h}`);
  $('rsvg').innerHTML = fs.map(f => `<path data-r="${esc(f.id)}" d="${gp(f) || ''}"><title>${esc(f.properties.n)}</title></path>`).join('');
  $('rch').innerHTML = fs.map(f => `<button data-r="${esc(f.id)}">${esc(f.properties.n)}</button>`).join('');
  drawReg();
}
function drawReg() {
  if (!regFor) return; const r = places[regFor]?.r || [];
  $('reg').querySelectorAll('[data-r]').forEach(e => { const on = r.includes(e.dataset.r); e.classList.toggle('on', on); if (e.tagName === 'BUTTON') e.setAttribute('aria-pressed', on) });
  $('rS').textContent = `${r.length} of ${$('rch').children.length} ${REGIONAL[regFor]}`;
}
const closeReg = () => { $('reg').hidden = true; regFor = null };
$('rB').onclick = () => openReg(sel); $('rX').onclick = closeReg;
$('reg').addEventListener('click', e => { const k = e.target.closest('[data-r]')?.dataset.r; if (!k) return; const r = places[regFor]?.r || []; change(regFor, r.includes(k) ? {r: r.filter(v => v !== k)} : {s: 'been', r: [...r, k]}) });

// ---------- list ----------
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function drawList() {
  const q = plain($('q').value.trim()), one = /^[a-z]$/.test(q);
  const hit = c => (!q || (one ? plain(c.name).startsWith(q) : plain(c.name + ' ' + c.cap).includes(q) || c.id.toLowerCase() === q)) && (filt === 'all' || (filt === 'not' ? !st(c.id) : st(c.id) === filt));
  $('rows').innerHTML = CONTS.map(k => {
    const all = C.filter(c => c.cont === k), cs = all.filter(hit); if (!cs.length) return '';
    return `<h3><span>${k}</span><span>${all.filter(c => st(c.id) === 'been').length} been</span></h3>` + cs.map(c => {
      const s = st(c.id), p = places[c.id], y = (p?.y || []).map(Number).join(', ');
      return `<div class="row ${s === 'been' || s === 'want' ? s : ''}"><button class="go" data-id="${c.id}"><span class="fl">${flag(c.id)}</span><span>${esc(c.name)}${s ? `<small>${s === 'want' ? 'Want to go' : 'Been'}${y ? ', ' + y : ''}</small>` : ''}</span></button><button class="tick" data-t="${c.id}" aria-pressed="${s === 'been'}" aria-label="Been to ${esc(c.name)}"><i></i></button></div>`;
    }).join('');
  }).join('') || '<p class="none">No countries match. Clear the search or pick another filter.</p>';
}
$('rows').onclick = e => { const g = e.target.closest('[data-id]'), t = e.target.closest('[data-t]'); if (g) open(g.dataset.id, true); if (t) { const id = t.dataset.t; setStatus(id, st(id) === 'been' ? '' : 'been'); $('rows').querySelector(`[data-t="${id}"]`)?.focus({preventScroll: true}) } };
$('q').oninput = drawList;
function setFilt(f) { filt = f; $('filt').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === f)); drawList() }
$('filt').onclick = e => e.target.dataset.f && setFilt(e.target.dataset.f);

// ---------- stats ----------
const firstYear = c => Math.min(...(places[c.id]?.y?.length ? places[c.id].y : [Infinity]));
const pl = (n, w, ws) => `${n} ${n === 1 ? w : ws}`;
const RULE = {un: 'UN member countries', unva: 'UN members and Vatican City', obs: 'UN members, Vatican City and Palestine', all: 'countries and territories'};
function drawStats() {
  const set = C.filter(counts), been = set.filter(c => st(c.id) === 'been'), want = set.filter(c => st(c.id) === 'want'), n = been.length;
  $('sN').textContent = n;
  $('sT').textContent = `of ${set.length} ${RULE[goal.c]}, ${Math.round(n / set.length * 100)}% of the world`;
  const planned = want.filter(c => firstYear(c) <= goal.y), w = Math.min(100, n / goal.n * 100);
  $('sB').innerHTML = `<i style="width:${w}%"></i><u style="width:${Math.min(100 - w, planned.length / goal.n * 100)}%"></u>`;
  const tot = n + planned.length;
  $('sP').textContent = n >= goal.n ? `Goal of ${goal.n} reached.` : `Goal: ${goal.n} by the end of ${goal.y}. ` + (planned.length ? `Trips you have dated bring you to ${tot}` + (tot >= goal.n ? ', which gets you there.' : `, ${goal.n - tot} short.`) : `${goal.n - n} to go.`);
  $('sC').innerHTML = CONTS.map(k => {
    const a = k === 'Antarctica' ? C.filter(c => c.id === 'AQ') : set.filter(c => c.cont === k); if (!a.length) return '';
    const b = a.filter(c => st(c.id) === 'been').length, t = a.filter(c => st(c.id) === 'want').length;
    return `<div class="cont"><span>${k}</span><span class="bar"><i style="width:${b / a.length * 100}%"></i><u style="width:${t / a.length * 100}%"></u></span><span>${b}/${a.length}</span></div>`;
  }).join('');
  const years = {}; let undated = been.filter(c => firstYear(c) === Infinity);
  [...been, ...want].forEach(c => { const y = firstYear(c); if (y < Infinity) (years[y] ??= []).push(c) });
  let run = undated.length;
  const fl = cs => cs.map(c => `<button data-id="${c.id}" aria-label="${esc(c.name)}" title="${esc(c.name)}">${flag(c.id)}</button>`).join('');
  const rows = [];
  if (undated.length) rows.push(`<div class="yr"><b>No year</b><div>${fl(undated)}</div><span>${run}</span></div>`);
  Object.keys(years).sort().forEach(y => { for (const s of ['been', 'want']) { const cs = years[y].filter(c => st(c.id) === s); if (cs.length) { run += cs.length; rows.push(`<div class="yr ${s === 'want' ? 'p' : ''}"><b>${y}</b><div>${fl(cs)}</div><span>${run}</span></div>`) } } });
  $('sY').innerHTML = rows.join('');
  $('sYn').textContent = rows.length ? 'New countries each year and the running total. Grey years are plans.' : 'Mark a country and add a year to start your timeline.';
  const L = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(l => { const cs = set.filter(c => plain(c.name)[0] === l.toLowerCase()); return [l, cs.length, cs.some(c => st(c.id) === 'been') ? 'been' : cs.some(c => st(c.id) === 'want') ? 'want' : ''] });
  $('abc').innerHTML = L.map(([l, k, s]) => `<button class="${s}" data-l="${l}" ${k ? '' : 'disabled'} aria-label="${l}, ${s === 'been' ? 'visited' : s === 'want' ? 'planned' : 'not yet'}">${l}</button>`).join('');
  const left = L.filter(a => a[1] && a[2] !== 'been').length;
  $('sAn').textContent = left ? `${pl(left, 'letter', 'letters')} still to visit. Tap one to see its countries.` : 'Every letter visited.';
  for (const [k, id] of [['n', 'gN'], ['y', 'gY'], ['c', 'gC']]) if (document.activeElement !== $(id)) $(id).value = goal[k];
}
$('sY').onclick = e => { const b = e.target.closest('[data-id]'); if (b) open(b.dataset.id, true) };
$('abc').onclick = e => { const l = e.target.dataset.l; if (l) { $('q').value = l; setFilt('all'); show('list') } };
for (const [k, id] of [['n', 'gN'], ['y', 'gY'], ['c', 'gC']]) $(id).onchange = () => {
  if (!ready) return; const v = k === 'c' ? $(id).value : +$(id).value, el = $(id);
  if (k !== 'c' && (!v || v < +el.min || v > +el.max)) { el.value = goal[k]; return }
  goal = {...goal, [k]: v}; save(); render();
};
$('copy').onclick = async () => {
  const b = C.filter(c => st(c.id) === 'been');
  const t = CONTS.map(k => [k, b.filter(c => c.cont === k)]).filter(a => a[1].length).map(([k, cs]) => `${k} (${cs.length}): ${cs.map(c => c.name).join(', ')}`).join('\n');
  try { await navigator.clipboard.writeText(t); toast('List copied') } catch { toast('Copying is blocked here') }
};

// ---------- share picture ----------

function picture() {
  const w = 1080, h = 1350, k = document.createElement('canvas'), x = k.getContext('2d'); k.width = w; k.height = h;
  const set = C.filter(counts), been = set.filter(c => st(c.id) === 'been'), sw = $('pW').checked, F = (z, b = 800) => x.font = `${b} ${z}px Overpass, "Segoe UI", sans-serif`;
  x.fillStyle = '#0e7c86'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#fff'; F(230); x.fillText(been.length, 60, 250); const nw = x.measureText(been.length).width;
  F(50); x.fillText(been.length === 1 ? 'country' : 'countries', 90 + nw, 190); F(34, 600); x.fillText(`${Math.round(been.length / set.length * 100)}% of the world`, 90 + nw, 244);
  const p = d3.geoEqualEarth().rotate([-11, 0]).fitExtent([[24, 320], [w - 24, 850]], G), gp = d3.geoPath(p, x);
  const colr = id => st(id) === 'been' ? '#ff5436' : sw && st(id) === 'want' ? '#ffc93c' : '#e3f0ec';
  feats.forEach(f => { x.beginPath(); gp(f); x.fillStyle = colr(f.id); x.fill(); x.strokeStyle = '#0e7c86'; x.lineWidth = .8; x.stroke() });
  C.forEach(c => { if (colr(c.id) !== '#e3f0ec' && c.area * p.scale() ** 2 < 40) { const q = p(c.ll); x.beginPath(); x.arc(q[0], q[1], 6, 0, 7); x.fillStyle = colr(c.id); x.fill(); x.strokeStyle = '#0e7c86'; x.lineWidth = 1.5; x.stroke() } });
  const cs = CONTS.slice(0, 6); cs.forEach((n, i) => { const a = 60 + (i % 3) * 330, b = 960 + (i / 3 | 0) * 120; x.fillStyle = '#fff'; F(54); x.fillText(been.filter(c => c.cont === n).length, a, b); F(28, 600); x.fillText(n, a, b + 38) });
  const fl = been.map(c => flag(c.id)), per = Math.max(18, Math.ceil(fl.length / 3)), sz = Math.min(46, 960 / per / 1.5); x.font = `${sz}px sans-serif`; x.fillStyle = '#fff';
  fl.forEach((f, i) => { if (i < per * 3) x.fillText(f, 60 + (i % per) * (960 / per), 1190 + (i / per | 0) * sz * 1.4) });
  $('pimg').src = k.toDataURL('image/png');
}
$('pic').onclick = async () => { $('shr').hidden = false; await Promise.all(['600', '800'].map(w => document.fonts.load(w + ' 40px Overpass'))); picture(); $('pS').hidden = !native };
$('pW').onchange = picture; $('pX').onclick = () => $('shr').hidden = true;
$('pS').onclick = () => native.sharePicture($('pimg').src.split(',')[1]);
$('bOut').onclick = () => { flushNote(); if (native) native.exportBackup(pack()); else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([pack()])); a.download = 'country-map-backup.json'; a.click() } };
$('bIn').onclick = () => native ? native.importBackup() : $('bF').click();
$('bF').onchange = async () => { const f = $('bF').files[0]; if (f) window.onBackup(await f.text()); $('bF').value = '' };

// ---------- views ----------
function show(v) {
  if (wide.matches && v === 'map') v = 'list';
  view = v; $('map').hidden = !wide.matches && v !== 'map'; $('list').hidden = v !== 'list'; $('stats').hidden = v !== 'stats';
  $('nav').querySelectorAll('button').forEach(b => b.setAttribute('aria-current', b.dataset.v === v));
}
$('nav').onclick = e => { if (e.target.dataset.v) { if (!wide.matches) close(); show(e.target.dataset.v) } };
wide.addEventListener('change', () => show(view));
function render() {
  const n = tally('been');
  if (ready) { $('num').textContent = n; $('sub').textContent = n ? `of your goal of ${goal.n} by ${goal.y}` : 'Tap a country to mark it' }
  drawList(); drawStats(); drawSheet(); drawReg(); draw();
}

// ---------- start ----------
async function start() {
  show(wide.matches ? 'stats' : 'map'); readPal();
  try {
    const [cs, t] = await Promise.all(['data/countries.json', 'data/world.json'].map(u => fetch(u).then(r => { if (!r.ok) throw 0; return r.json() })));
    C = cs; feats = topojson.feature(t, t.objects.g).features;
    const ar = {}; feats.forEach(f => ar[f.id] = d3.geoArea(f));
    C.forEach(c => { byId[c.id] = c; c.area = ar[c.id] || 0 });
  } catch { $('sub').textContent = 'The map did not load. Reopen the page to try again.'; return }
  sizeWatch.observe(cv); setMode(mode);
  if (W) { setupFlat(); homeFlat() }
  load();
}
start();
}
