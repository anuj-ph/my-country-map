if (location.protocol === 'http:' && location.hostname.endsWith('mycountrymap.com')) location.protocol = 'https:';
// Pictures for the home page. The app itself is at map/
{
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// Areas drawn as part of another country on this page
const OWNER = {_KI: 'IN', _KP: 'PK', _KS: 'IN', _KA: 'CN', _AP: 'IN', _HV: 'IN', _KL: 'IN', _BH: 'BT', _SE: 'JP', _DK: 'KR', _KU: 'RU', _PA: 'CN', _NB: 'MY', _GO: 'SY', _SF: 'SY', _TS: 'SA', _AM: 'IR', _CR: 'UA', _DO: 'UA', XTR: 'MD', XAB: 'GE', XSO: 'GE', XNC: 'CY', _OL: 'ES', _DA: 'RS', _RO: 'GB', XSL: 'SO', _HA: 'EG', _AB: 'SD', _IT: 'KE', _CE: 'ES', _TR: 'TF', _SI: 'TF', _DM: 'ER', _ES: 'GY', _CO: 'GY', _LA: 'GF', _BZ: 'BZ', _PI: 'AR', _AR: 'BR', _NA: 'UM', _BN: 'CO', _MH: 'NC', _SW: 'AS', _WK: 'UM', _WS: 'EH', XEN: 'GB', XSC: 'GB', XWA: 'GB', XNI: 'GB'};
const RANKS = [[1, 'Day tripper', 1], [5, 'Holidaymaker', 1], [10, 'Explorer', 2], [20, 'Wanderer', 2], [25, 'Adventurer', 3], [35, 'Pathfinder', 3], [50, 'Globetrotter', 4], [75, 'Voyager', 4], [100, 'Trailblazer', 5], [150, 'World citizen', 6], [195, 'Astronaut', 7]];
const METAL = [['var(--rule)', 'var(--rule)', 'var(--soft)', 'var(--card)'], ['#c98554', '#6b3a1b', '#ffe3cf', '#0a5f68'], ['#b9c9cc', '#46595d', '#fff', '#0a5f68'], ['#ffc93c', '#7a5600', '#fff3c9', '#0a5f68'], ['#e9e4f5', '#54487a', '#fff', '#54487a'], ['#7e8b9c', '#2b323d', '#e6edf5', '#2b323d'], ['#8fe6ff', '#0b5a86', '#e6faff', '#0b5a86'], ['#ff6a4b', '#1a1446', '#fff', '#1a1446']];
const SAMPLE = ['JP', 'IN', 'FR', 'TH', 'US', 'KE', 'BR', 'IT', 'AU', 'EG', 'PE', 'VN'], TRIPS = [...SAMPLE, 'ES', 'PT', 'GB', 'NO', 'TR', 'TZ', 'ID', 'NZ', 'CA', 'MX', 'GR'];
const C = {}, paint = () => ['sea', 'land', 'been', 'dim', 'cu', 'na', 'both'].forEach(k => C[k] = getComputedStyle(document.documentElement).getPropertyValue('--' + k).trim()); paint();
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { paint(); draw(); drawDots() });
const visible = id => { while (OWNER[id]) id = OWNER[id]; return id };

// Levels
const EDGE = [...Array(121)].map((_, i) => { const a = i * Math.PI / 60, r = 44 + 2.2 * Math.cos(a * 20); return (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1) }).join('L');
const FLAG = 'M7 21V4M7 5c4-2 7 2 11 0v8c-4 2-7-2-11 0';
const ROCKET = 'M12 2.500c3.500 3 4.500 7 3.500 11.500h-7C7.500 9.500 8.500 5.500 12 2.500zM8.300 11L5.500 14v3l3-1M15.700 11l2.800 3v3l-3-1M10.500 17l1.500 4 1.500-4';
const medal = (t, n) => { const [rim, dark, light, face] = METAL[t]; return `<svg viewBox="0 0 100 106" aria-hidden="true"><path fill="${rim}" d="M${EDGE}z"/><circle cx="50" cy="50" r="36" fill="${face}" stroke="${dark}" stroke-width="2"/><path d="${n === 195 ? ROCKET : FLAG}" transform="translate(28.400 23) scale(1.800)" fill="none" stroke="${t ? '#fff' : light}" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/><rect x="27" y="81" width="46" height="23" rx="11.500" fill="${dark}"/><text x="50" y="98" text-anchor="middle" font-size="16" font-weight="800" fill="${light}">${n}</text></svg>` };
$('track').innerHTML = RANKS.map(r => `<li>${medal(r[2], r[0])}<strong>${r[1]}</strong><span>${r[0] === 1 ? '1 country' : r[0] === 195 ? 'All 195' : r[0] + ' countries'}</span></li>`).join('');

// The globe turns once, slowly, then rests
const globe = $('globe'), g = globe.getContext('2d'), ball = d3.geoOrthographic().rotate([-20, -18]).precision(.4), path = d3.geoPath(ball, g);
let land, lines, been, rough, light, begun = 0, last = 0, seen = true;
// Specks turn inside out once simplified, and would fill the sea
const solid = (m, least) => ({...m, coordinates: m.coordinates.map(p => p.filter((ring, i) => { const a = d3.geoArea({type: 'Polygon', coordinates: [ring]}); return i ? a > 6 : a > least && a < 6 })).filter(p => p.length && d3.geoArea({type: 'Polygon', coordinates: [p[0]]}) < 6)});
// Far fewer points, for while the globe moves
function lighten(topo, only) {
  const [kx, ky] = topo.transform.scale, [ox, oy] = topo.transform.translate;
  const arcs = topo.arcs.map(a => { let x = 0, y = 0; const p = a.map(d => [(x += d[0]) * kx + ox, (y += d[1]) * ky + oy]), out = [p[0]]; for (const q of p.slice(1, -1)) { const l = out[out.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 1.2) out.push(q) } out.push(p[p.length - 1]); return out });
  return solid(topojson.merge({type: 'Topology', objects: topo.objects, arcs}, only), 1e-5);
}
function draw(moving) {
  const r = globe.getBoundingClientRect(), k = Math.min(devicePixelRatio, 2); if (!land || !r.width) return;
  if (globe.width !== Math.round(r.width * k)) { globe.width = globe.height = Math.round(r.width * k); ball.scale(r.width / 2 - 1).translate([r.width / 2, r.width / 2]) }
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, r.width, r.width);
  const fill = (s, c) => { g.beginPath(); path(s); g.fillStyle = c; g.fill() };
  fill({type: 'Sphere'}, C.sea); fill(moving ? rough : land, C.land); fill(moving ? light : been, C.been); if (moving) return;
  g.beginPath(); path(lines); g.strokeStyle = C.sea; g.lineWidth = .8; g.stroke();
}
function tick(t) {
  begun ||= t; const on = t - begun; if (on > 4500) return draw();
  if (seen && !document.hidden && t - last > 45) { ball.rotate([-20 - 60 * (1 - (1 - on / 4500) ** 2), -18]); last = t; draw(true) }
  requestAnimationFrame(tick);
}

// UNESCO sites
const dots = $('dots'), u = dots.getContext('2d'), flat = d3.geoEqualEarth().rotate([-11, 0]);
let sites = [];
function drawDots() {
  const r = dots.getBoundingClientRect(), k = Math.min(devicePixelRatio, 2); if (!land || !r.width) return;
  if (dots.width !== Math.round(r.width * k)) { dots.width = Math.round(r.width * k); dots.height = Math.round(r.height * k); flat.fitExtent([[4, 4], [r.width - 4, r.height - 4]], {type: 'Sphere'}); sites.forEach(s => s.p = flat(s)) }
  u.setTransform(k, 0, 0, k, 0, 0); u.clearRect(0, 0, r.width, r.height);
  u.beginPath(); d3.geoPath(flat, u)(land); u.fillStyle = C.dim; u.fill();
  const z = Math.max(1.7, r.width / 560);
  for (const s of sites) { u.beginPath(); u.arc(...s.p, z, 0, 7); u.fillStyle = {N: C.na, M: C.both}[s[2]] || C.cu; u.fill() }
}

(async () => {
  const {topo, stamps, sites: all} = await (await fetch('site/globe.json?c59673fa')).json(), shapes = topo.objects.g.geometries, gone = shapes.filter(s => TRIPS.includes(visible(s.id)));
  document.querySelectorAll('.leaf').forEach((l, i) => l.innerHTML = stamps.slice(i * 6, i * 6 + 6).map(stamp).join(''));
  land = solid(topojson.merge(topo, shapes), 1e-7); been = solid(topojson.merge(topo, gone), 1e-7); lines = topojson.mesh(topo, topo.objects.g, (a, b) => a !== b && visible(a.id) !== visible(b.id));
  sites = all; $('pan').scrollLeft = ($('pan').scrollWidth - $('pan').clientWidth) * .52;
  const near = new IntersectionObserver(e => { if (e[0].isIntersecting) { near.disconnect(); new ResizeObserver(drawDots).observe(dots) } }, {rootMargin: '600px'}); near.observe(dots);
  new ResizeObserver(() => draw()).observe(globe); new IntersectionObserver(e => seen = e[0].isIntersecting).observe(globe);
  if (calm) { ball.rotate([-80, -18]); return draw() }
  setTimeout(() => { rough = lighten(topo, shapes); light = lighten(topo, gone); requestAnimationFrame(tick) }, 300);
})().catch(() => {}); // the words and pictures still stand without it
}
