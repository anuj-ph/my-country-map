// Every badge: a flat medal with a laurel that grows and a star for each level. Drawn for this app
window.Medals = (() => {
// rim: on a dark page. deep: the rim on a light page. ring: behind the laurel. ink: laurel, stars and words. disc and mark: the middle of a badge with an icon. plate: behind a number
const LOOKS = [
  {rim: ['#ffc48c', '#ef8a5a', '#c2553c'], deep: ['#e07b42', '#b94c2a', '#7d2a1f'], ring: ['#8f3b34', '#4c1c2b'], ink: '#ffd9b8', disc: ['#d4693c', '#9c3a28']},
  {rim: ['#dfe9f0', '#a9bfcf', '#7690a8'], deep: ['#8199ad', '#5c7489', '#374c62'], ring: ['#4f6a85', '#24364f'], ink: '#f0f6fa', disc: ['#7f98ad', '#4e677e']},
  {rim: ['#ffe98a', '#ffc13d', '#f58a1f'], deep: ['#eda411', '#d47a08', '#a14c04'], ring: ['#12867f', '#0a4358'], ink: '#ffe48f', disc: ['#d98a0c', '#a85306']},
  {rim: ['#f3e4ff', '#c2a6fa', '#8a6bea'], deep: ['#a47bf0', '#7447d6', '#4a249c'], ring: ['#6a48c8', '#33207a'], ink: '#efe3ff', disc: ['#9468ea', '#5a30b8']},
  {rim: ['#fff', '#cdeef8', '#b7b9ee'], deep: ['#83c0d6', '#6c9ec6', '#867fc4'], ring: ['#f6fcff', '#c4dceb'], ink: '#27506e', disc: ['#fff', '#d5eaf5'], mark: '#27506e', plate: '#27506e'},
  {rim: ['#d3dae3', '#939fae', '#5d6877'], deep: ['#6f7a8a', '#4a5463', '#2a313c'], ring: ['#3d4654', '#171c25'], ink: '#e6edf5', disc: ['#6a7686', '#3c4552']},
  {rim: ['#ffb199', '#ff6a4b', '#d23c70'], deep: ['#f0593a', '#cf3557', '#7d1f6b'], ring: ['#33287f', '#100b3d'], ink: '#ffe08a', disc: ['#e8503f', '#94265f']},
  {rim: ['#36575e', '#36575e', '#2c4b52'], deep: ['#b3c4c4', '#a9bcbc', '#9db2b2'], ring: ['var(--fill)', 'var(--fill)'], ink: 'var(--off)', disc: ['var(--card)', 'var(--card)'], mark: 'var(--soft)', plate: 'var(--soft)'}];
const DIAMOND = 4, LOCKED = 7, TIERS = [LOCKED, 0, 1, 2, 3, 5, DIAMOND, 6], RANK = [1, 2, 3, 4, 5, 4, 5, 0]; // stars for each look
const n2 = v => +v.toFixed(2), turn = 2 * Math.PI, at = (r, a, c = 120) => [n2(c + r * Math.cos(a)), n2(c + r * Math.sin(a))];
const edge = (n, r, d, c) => 'M' + Array.from({length: n * 8}, (_, i) => { const a = i / (n * 8) * turn; return at(r + d * Math.cos(a * n), a, c).join(' ') }).join('L') + 'Z', COIN = edge(48, 108, 2.4), RIM = edge(28, 47, 1.9, 50);
const STAR = 'M' + Array.from({length: 10}, (_, i) => at(i % 2 ? 3 : 6.6, i * Math.PI / 5 - Math.PI / 2, 0).join(' ')).join('L') + 'Z';
const stops = l => l.map((c, i) => `<stop offset="${i / (l.length - 1)}" style="stop-color:${c}"/>`).join(''), slant = (id, l) => `<linearGradient id="${id}" x1=".1" y1="0" x2=".9" y2="1">${stops(l)}</linearGradient>`;
const defs = rim => LOOKS.map((m, i) => slant(`md${i}a`, rim(i)) + slant(`md${i}b`, m.ring) + slant(`md${i}c`, m.disc)).join('') + '<path id="mdt" d="M36.500 120A83.500 83.500 0 0 0 203.500 120"/>';
const vars = k => LOOKS.map((m, i) => m[k].map((c, j) => `--md${i}${j}:${c}`).join(';')).join(';');
document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><style>:root{${vars('deep')}}@media(prefers-color-scheme:dark){:root{${vars('rim')}}}</style><defs>${defs(i => [0, 1, 2].map(j => `var(--md${i}${j})`))}</defs></svg>`);
const paint = (l, k) => `fill="url(#md${l}${k})"`, ring = (r, f) => `<circle cx="120" cy="120" r="${r}" ${f}/>`, ink = l => `style="fill:${LOOKS[l].ink}"`;
function laurel(l, n) {
  const c = LOOKS[l].ink; let o = ''; for (const side of [1, -1]) {
    const on = t => at(78.5, (side > 0 ? 0 : Math.PI) + side * t); o += `<path d="M${Array.from({length: 21}, (_, i) => on(.68 - i / 20 * (n * .118 + .02)).join(' ')).join('L')}" style="fill:none;stroke:${c}" stroke-width="1.300" stroke-linecap="round"/>`;
    for (let i = 0; i < n; i++) { const t = .63 - i * .118, dir = side * t * 180 / Math.PI + (side > 0 ? 0 : 360); for (const q of [-36, 36]) o += `<path d="M0 0C3.100-2.500 3.500-7 0-10.600C-3.500-7-3.100-2.500 0 0Z" transform="translate(${on(t).join(' ')}) rotate(${n2(dir + q)})" ${ink(l)}/>` }
  } return o;
}
// What the rim carries: dots, cut facets or stars
const round = (n, draw) => Array.from({length: n}, (_, i) => draw(i * turn / n - Math.PI / 2)).join('');
const dots = f => round(48, a => { const [x, y] = at(101.2, a); return `<circle cx="${x}" cy="${y}" r="2" fill="${f}" opacity=".85"/>` });
const facets = round(24, a => `<path d="M${at(96, a - turn / 48).join(' ')}L${at(107, a).join(' ')}L${at(96, a + turn / 48).join(' ')}Z" fill="#fff" opacity=".72"/><path d="M${at(107, a).join(' ')}L${at(96, a + turn / 48).join(' ')}L${at(107, a + turn / 24).join(' ')}Z" fill="#7fa9cf" opacity=".3"/>`);
const TRIM = {3: dots('#fff'), 4: facets, 5: dots('#c9d3df'), 6: dots('#ffe08a')};
const base = (l, inner) => { const s = RANK[l], c = LOOKS[l].ink;
  return `<path d="${COIN}" ${paint(l, 'a')}/>${TRIM[l] || ''}` + ring(95.5, `style="fill:${c}" ${l === LOCKED ? 'opacity=".4"' : ''}`) + ring(94, paint(l, 'b')) + ring(90.5, `style="fill:none;stroke:${c}" stroke-width="1" opacity=".45"`) + laurel(l, [5, 5, 8, 11, 13, 14][s])
    + Array.from({length: s}, (_, i) => { const a = (i - (s - 1) / 2) * .188; return `<path d="${STAR}" transform="translate(${at(78, a - Math.PI / 2).join(' ')}) rotate(${n2(a * 180 / Math.PI)})" ${ink(l)}/>` }).join('') + ring(64.5, paint(l, 'a')) + ring(60.2, ink(l)) + inner };

// Countries: the flag in the middle. l is 0 to 4
let flags = null; const urls = {};
const flag = id => urls[id] ??= URL.createObjectURL(new Blob([flags[id]], {type: 'image/svg+xml'}));
async function open() { if (flags) return true; try { const r = await fetch('data/flags.json'); if (!r.ok) throw 0; flags = await r.json() } catch { return false } return true }
const has = id => !!flags?.[id];
const small = (id, l) => `<svg class="mdl msm" viewBox="0 0 100 100" aria-hidden="true"><path d="${RIM}" ${paint(l, 'a')}/><circle cx="50" cy="50" r="39" ${paint(l, 'b')}/><image href="${flag(id)}" x="14" y="14" width="72" height="72"/></svg>`;
const full = (id, l, title) => `<svg class="mdl mbig" viewBox="0 0 240 240" aria-hidden="true">${base(l, `<image href="${flag(id)}" x="61" y="61" width="118" height="118"/>`)}<text font-size="13" font-weight="800" letter-spacing="1.900" text-anchor="middle" ${ink(l)}><textPath href="#mdt" startOffset="50%">${title.toUpperCase()}</textPath></text></svg>`;

// Everything else: an icon in the middle and its number below. t: 0 locked, 1 bronze to 6 diamond, 7 astronaut
const icon = (art, l, x, z, w) => `<g transform="translate(${x} ${x}) scale(${z})" style="fill:none;stroke:${LOOKS[l].mark || '#fff'}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${art}"/></g>`;
const mini = (art, t) => { const l = TIERS[t]; return `<svg class="mdl" viewBox="0 0 100 100" aria-hidden="true"><path d="${RIM}" ${paint(l, 'a')}/><circle cx="50" cy="50" r="39" ${ink(l)}/><circle cx="50" cy="50" r="37.500" ${paint(l, 'c')}/>${icon(art, l, 26, 2, 1.8)}</svg>` };
function medal(art, t, n) {
  const l = TIERS[t], m = LOOKS[l], text = String(n), w = 34 + text.length * 13;
  return `<svg class="mdl mbig" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" font-family="Overpass, sans-serif" aria-hidden="true">${base(l, ring(58.6, paint(l, 'c')) + icon(art, l, 78, 3.5, 1.7))}<rect x="${120 - w / 2}" y="184" width="${w}" height="38" rx="19" style="fill:${m.ink}"/><rect x="${122.5 - w / 2}" y="186.500" width="${w - 5}" height="33" rx="16.500" style="fill:${m.plate || m.ring[1]}"/><text x="120" y="211" text-anchor="middle" font-size="24" font-weight="800" style="fill:${l === LOCKED ? 'var(--card)' : l === DIAMOND ? '#fff' : m.ink}">${text}</text></svg>`;
}
// One that stands alone, for a picture on a dark page
const alone = (svg, css) => svg.replace('<svg class="mdl mbig"', '<svg width="1000" height="1000"').replace(/>/, `>${css}<defs>${defs(i => LOOKS[i].rim)}</defs>`);
return {open, has, small, full, medal, mini, alone};
})();
