{
const $ = id => document.getElementById(id), DATA = 'app/src/main/assets/data/', KEY = 'country-map', PICKS = 'country-map-start';
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v) } catch { return null } };
// Who each disputed or outlying area belongs to on the app's first map
const OWNER = {_KI: 'IN', _KP: 'PK', _KS: 'IN', _KA: 'CN', _AP: 'IN', _HV: 'IN', _KL: 'IN', _BH: 'BT', _SE: 'JP', _DK: 'KR', _KU: 'RU', _PA: 'CN', _NB: 'MY', _GO: 'SY', _SF: 'SY', _TS: 'SA', _AM: 'IR', _CR: 'UA', _DO: 'UA', XTR: 'MD', XAB: 'GE', XSO: 'GE', XNC: 'CY', _OL: 'ES', _DA: 'RS', _RO: 'GB', XSL: 'SO', _HA: 'EG', _AB: 'SD', _IT: 'KE', _CE: 'ES', _TR: 'TF', _SI: 'TF', _DM: 'ER', _ES: 'GY', _CO: 'GY', _LA: 'GF', _BZ: 'BZ', _PI: 'AR', _AR: 'BR', _NA: 'UM', _BN: 'CO', _MH: 'NC', _SW: 'AS', _WK: 'UM', _WS: 'EH', XEN: 'GB', XSC: 'GB', XWA: 'GB', XNI: 'GB'};
const RANKS = [[1, 'Day tripper', 1], [5, 'Holidaymaker', 1], [10, 'Explorer', 2], [20, 'Wanderer', 2], [25, 'Adventurer', 3], [35, 'Pathfinder', 3], [50, 'Globetrotter', 4], [75, 'Voyager', 4], [100, 'Trailblazer', 5], [150, 'World citizen', 6], [195, 'Astronaut', 7]];
const METAL = [['var(--rule)', 'var(--rule)', 'var(--soft)', 'var(--card)'], ['#c98554', '#6b3a1b', '#ffe3cf', '#0a5f68'], ['#b9c9cc', '#46595d', '#fff', '#0a5f68'], ['#ffc93c', '#7a5600', '#fff3c9', '#0a5f68'], ['#e9e4f5', '#54487a', '#fff', '#54487a'], ['#7e8b9c', '#2b323d', '#e6edf5', '#2b323d'], ['#8fe6ff', '#0b5a86', '#e6faff', '#0b5a86'], ['#ff6a4b', '#1a1446', '#fff', '#1a1446']];
const SAMPLE = ['JP', 'IN', 'FR', 'TH', 'US', 'KE', 'BR', 'IT', 'AU', 'EG', 'PE', 'VN'];
const colour = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const C = {}, paint = () => ['sea', 'land', 'been', 'want', 'dim', 'cu', 'na', 'ink'].forEach(k => C[k] = colour('--' + k)); paint();
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { paint(); draw(); drawDots() });

let list = [], by = {}, geo = [], land, lines, been = [], want = [], mine = false;
const counts = c => c.un || c.id === 'VA' || c.id === 'PS';
const visible = id => { while (OWNER[id]) id = OWNER[id]; return id };

// Someone who already uses the app here sees their own map
function load() {
  try {
    const d = JSON.parse(store(KEY));
    const at = s => Object.keys(d.places).filter(id => d.places[id].s === s && by[visible(id)]).sort((a, b) => (d.places[a].y?.[0] ?? 9999) - (d.places[b].y?.[0] ?? 9999)).map(visible).filter((x, i, a) => a.indexOf(x) === i);
    been = at('been'); want = at('want'); mine = been.length + want.length > 0;
  } catch {}
  if (!mine) try { been = JSON.parse(store(PICKS) || '[]').filter(id => by[id]) } catch {}
}
const pack = () => JSON.stringify({app: 'country-map', v: 5, places: Object.fromEntries(been.map(id => [id, {s: 'been'}])), towns: [], seen: [], wish: [], log: {}, goal: {n: 50, y: new Date().getFullYear() + 4, c: 'un'}, opts: {uk: 1, d: {}, cont: {}, home: ''}, prefs: {}});
$('start').onclick = () => { if (!mine && been.length && !store(KEY)) { store(KEY, pack()); store(PICKS, '[]') } };

function toggle(id) {
  if (mine) return;
  const add = !been.includes(id);
  been = add ? [...been, id] : been.filter(x => x !== id);
  store(PICKS, JSON.stringify(been));
  if (add) press(id); else document.querySelector(`.slip[data-id="${id}"]`)?.remove();
  shade(); draw(); tell();
}

// Score, passport and levels
function press(id, fresh = true) {
  const d = document.createElement('div'); d.className = 'slip' + (fresh ? ' new' : ''); d.dataset.id = id; d.style.setProperty('--a', (been.indexOf(id) * 47 % 15 - 7) + 'deg'); d.innerHTML = stamp(by[id]);
  $('stamps').append(d); while ($('stamps').children.length > 3) $('stamps').firstChild.remove();
}
function tell() {
  const n = been.filter(id => counts(by[id])).length, now = RANKS.filter(r => n >= r[0]).pop(), next = RANKS.find(r => n < r[0]);
  $('n').textContent = n; $('of').textContent = 'of 195 countries';
  $('rank').textContent = !n ? '' : next ? `${now[1]}. ${next[0] - n} more to ${next[1]}.` : 'Astronaut. That’s every one of them.';
  $('start').textContent = mine ? 'Open my map' : n ? `Keep ${n === 1 ? 'this country' : `these ${n} countries`}` : 'Start my map';
  if (been.length) $('pt').textContent = `${mine ? 'Here are your stamps' : 'These are the stamps you’ve just earned'}${been.length > 12 ? ', starting with the first 12' : ''}. In the app they go into a passport in the order you travelled, and you can turn its pages.`;
  const show = [...been.slice(0, 12)]; if (!show.length) show.push(...SAMPLE);
  document.querySelectorAll('.leaf').forEach((l, i) => l.innerHTML = show.slice(i * 6, i * 6 + 6).map(id => stamp(by[id])).join(''));
  $('track').innerHTML = RANKS.map(r => `<li class="${n >= r[0] ? 'done' : ''} ${r === now ? 'me' : ''}">${medal(n >= r[0] || !n ? r[2] : 0, r[0])}<strong>${r[1]}</strong><span>${r[0] === 1 ? '1 country' : r[0] === 195 ? 'All 195' : r[0] + ' countries'}${r === now ? '<br>You are here' : ''}</span></li>`).join('');
}
const EDGE = [...Array(121)].map((_, i) => { const a = i * Math.PI / 60, r = 44 + 2.2 * Math.cos(a * 20); return (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1) }).join('L');
const FLAG = 'M7 21V4M7 5c4-2 7 2 11 0v8c-4 2-7-2-11 0';
const ROCKET = 'M12 2.500c3.500 3 4.500 7 3.500 11.500h-7C7.500 9.500 8.500 5.500 12 2.500zM8.300 11L5.500 14v3l3-1M15.700 11l2.800 3v3l-3-1M10.500 17l1.500 4 1.500-4';
const medal = (t, n) => { const [rim, dark, light, face] = METAL[t]; return `<svg viewBox="0 0 100 106" aria-hidden="true"><path fill="${rim}" d="M${EDGE}z"/><circle cx="50" cy="50" r="36" fill="${face}" stroke="${dark}" stroke-width="2"/><path d="${n === 195 ? ROCKET : FLAG}" transform="translate(28.400 23) scale(1.800)" fill="none" stroke="${t ? '#fff' : light}" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/><rect x="27" y="81" width="46" height="23" rx="11.500" fill="${dark}"/><text x="50" y="98" text-anchor="middle" font-size="16" font-weight="800" fill="${light}">${n}</text></svg>` };

// The globe
const globe = $('globe'), g = globe.getContext('2d'), ball = d3.geoOrthographic().rotate([-60, -18]).precision(.4), path = d3.geoPath(ball, g);
let W, H, spin = !calm, onScreen = true, beenShape, wantShape, drag, last = 0;
const small = matchMedia('(max-width:900px)');
const shade = () => { const pick = ids => ({type: 'FeatureCollection', features: geo.filter(f => ids.includes(f.properties.v))}); beenShape = pick(been); wantShape = pick(want) };
function size() {
  const r = globe.getBoundingClientRect(), k = Math.min(devicePixelRatio, 2); W = r.width; H = r.height; globe.width = W * k; globe.height = H * k; g.setTransform(k, 0, 0, k, 0, 0);
  if (small.matches) ball.scale(Math.min(W, H) / 2 - 6).translate([W / 2, H / 2]); else ball.scale(Math.min(W * .33, H * .5)).translate([W * .72, H * .6]);
  draw();
}
function draw() {
  if (!land) return;
  g.clearRect(0, 0, W, H);
  g.beginPath(); path({type: 'Sphere'}); g.fillStyle = C.sea; g.fill();
  const fill = (s, c) => { g.beginPath(); path(s); g.fillStyle = c; g.fill() };
  fill(land, C.land); fill(wantShape, C.want); fill(beenShape, C.been);
  g.beginPath(); path(lines); g.strokeStyle = C.sea; g.lineWidth = .8; g.stroke();
}
function tick(t) {
  if (spin && onScreen && !drag && !document.hidden && t - last > 32) { const r = ball.rotate(); ball.rotate([r[0] + Math.min(t - last, 60) * .004, r[1]]); last = t; draw() }
  requestAnimationFrame(tick);
}
const spot = e => { const r = globe.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] };
function under([x, y]) {
  const [cx, cy] = ball.translate(); if (Math.hypot(x - cx, y - cy) > ball.scale()) return null;
  const at = ball.invert([x, y]), hit = geo.find(f => d3.geoContains(f, at)); if (hit) return hit.properties.v;
  let best = null, near = 16; // tiny islands
  for (const c of list) { if (OWNER[c.id] || d3.geoDistance(c.ll, at) > 1) continue; const p = ball(c.ll), d = Math.hypot(p[0] - x, p[1] - y); if (d < near) { near = d; best = c.id } }
  return best;
}
const label = (id, [x, y]) => { const t = $('tip'); t.hidden = !id; if (id) { t.textContent = by[id].name + (been.includes(id) ? ', been' : want.includes(id) ? ', want to go' : ''); t.style.left = Math.max(80, Math.min(W - 80, x)) + 'px'; t.style.top = globe.offsetTop + y + 'px' } };
globe.onpointerdown = e => { drag = {p: spot(e), r: ball.rotate(), far: 0}; try { globe.setPointerCapture(e.pointerId) } catch {} };
globe.onpointermove = e => {
  const p = spot(e);
  if (drag) {
    const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1], k = 180 / Math.PI / ball.scale(); drag.far = Math.max(drag.far, Math.hypot(dx, dy));
    if (drag.far > 5) { spin = false; $('tip').hidden = true; ball.rotate([drag.r[0] + dx * k, Math.max(-85, Math.min(85, drag.r[1] - dy * k))]); draw() }
  } else if (e.pointerType === 'mouse' && land) { const id = under(p); if (id) spin = false; globe.classList.toggle('on', !!id && !mine); label(id, p) }
};
globe.onpointerup = e => { const d = drag; drag = null; if (!d || d.far > 5 || !land) return; const p = spot(e), id = under(p); if (id) { spin = false; toggle(id); label(id, p) } };
globe.onpointercancel = () => drag = null;
globe.onpointerleave = () => { $('tip').hidden = true };

$('find').onsubmit = e => {
  e.preventDefault(); const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(), q = plain($('q').value); if (!q) return $('q').focus();
  const ok = list.filter(c => !OWNER[c.id]), c = ok.find(c => plain(c.name) === q) || ok.find(c => plain(c.name).startsWith(q)) || ok.find(c => plain(c.name).includes(q));
  $('q').setCustomValidity(c ? '' : 'No country has that name. Check the spelling.'); if (!c) return $('q').reportValidity();
  spin = false; ball.rotate([-c.ll[0], -Math.max(-60, Math.min(60, c.ll[1]))]); if (!been.includes(c.id)) toggle(c.id); else draw(); $('q').value = '';
};
$('q').oninput = () => $('q').setCustomValidity('');

// UNESCO sites
const dots = $('dots'), u = dots.getContext('2d'), flat = d3.geoEqualEarth().rotate([-11, 0]); let sites = [], over = null;
function drawDots() {
  const r = dots.getBoundingClientRect(), k = Math.min(devicePixelRatio, 2); if (!land || !r.width) return;
  if (dots.width !== Math.round(r.width * k)) { dots.width = Math.round(r.width * k); dots.height = Math.round(r.height * k); flat.fitExtent([[4, 4], [r.width - 4, r.height - 4]], {type: 'Sphere'}); sites.forEach(s => s.p = flat([s[3], s[4]])) }
  u.setTransform(k, 0, 0, k, 0, 0); u.clearRect(0, 0, r.width, r.height);
  u.beginPath(); d3.geoPath(flat, u)(land); u.fillStyle = C.dim; u.fill();
  const z = Math.max(1.7, r.width / 560);
  for (const s of sites) { u.beginPath(); u.arc(...s.p, z, 0, 7); u.fillStyle = s[5] === 'N' ? C.na : C.cu; u.fill() }
  if (over) { u.beginPath(); u.arc(...over.p, z * 2.6, 0, 7); u.fillStyle = C.been; u.fill(); u.lineWidth = 2.5; u.strokeStyle = C.ink; u.stroke() }
}
dots.onpointermove = dots.onpointerdown = e => {
  const r = dots.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let near = 30, s = null;
  for (const q of sites) { const d = Math.hypot(q.p[0] - x, q.p[1] - y); if (d < near) { near = d; s = q } }
  if (s && s !== over) { over = s; $('near').textContent = `${s[1]}, ${s[2].length > 2 ? `${by[s[2][0]].name} and ${s[2].length - 1} more` : s[2].map(c => by[c].name).join(' and ')}.`; drawDots() }
};

(async () => {
  const [cs, topo, ps] = await Promise.all(['countries', 'world', 'places'].map(f => fetch(DATA + f + '.json').then(r => r.json())));
  list = cs; cs.forEach(c => by[c.id] = c);
  const obj = topo.objects.g; geo = topojson.feature(topo, obj).features; geo.forEach((f, i) => f.properties = {v: visible(f.id ?? obj.geometries[i].id)});
  land = topojson.merge(topo, obj.geometries); lines = topojson.mesh(topo, obj, (a, b) => a !== b && visible(a.id) !== visible(b.id));
  sites = ps.filter(p => p[0][0] === 'u');
  $('names').innerHTML = cs.filter(c => !OWNER[c.id]).map(c => `<option>${c.name}`).join('');
  load(); shade(); tell(); been.slice(-3).forEach(id => press(id, false));
  if (mine) { $('find').hidden = true; document.querySelector('.say>p').textContent = 'Welcome back. This is your map so far.'; $('h').textContent = 'Where to next?' }
  new ResizeObserver(size).observe(globe); new ResizeObserver(drawDots).observe(dots); new IntersectionObserver(e => onScreen = e[0].isIntersecting).observe(globe); requestAnimationFrame(tick);
})().catch(() => { document.querySelector('.say>p').textContent = 'The map did not load. Check your internet, then reload the page.' });
}
