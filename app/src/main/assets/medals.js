// Every badge: a flat medal with a laurel that grows and a star for each level. Drawn for this app
window.Medals = (() => {
// rim: the metal. line: its outline on a light page, where pale metals would fade. face: behind the laurel and icon. ink: laurel, stars, icon and words. plate: behind a number
const LOOKS = [
  {rim: '#cd7f32', line: '#9a5a1d', face: '#0a5f68', ink: '#ffe3cf', plate: '#6b3a1b'},
  {rim: '#c0c0c0', line: '#8d9296', face: '#0a5f68', ink: '#ffffff', plate: '#46595d'},
  {rim: '#d4af37', line: '#a3821b', face: '#0a5f68', ink: '#fff3c9', plate: '#7a5600'},
  {rim: '#e5e4e2', line: '#a5a29b', face: '#54487a', ink: '#ffffff', plate: '#54487a'},
  {rim: '#b9f2ff', line: '#5fb4c8', face: '#0b5a86', ink: '#e6faff', plate: '#0b5a86'},
  {rim: '#5a626a', line: '#3b4249', face: '#2b323d', ink: '#e6edf5', plate: '#2b323d'},
  {rim: '#ff6a4b', line: '#c9432a', face: '#1a1446', ink: '#ffffff', plate: '#1a1446'},
  {rim: 'var(--mdr)', line: 'var(--mdr)', face: 'var(--fill)', ink: 'var(--off)', mark: 'var(--soft)', plate: 'var(--soft)', number: 'var(--card)'},
  {rim: '#2fbf87', line: '#157a52', face: '#0b4a36', ink: '#e4fff2', plate: '#0b4a36'}];
// Bronze to diamond for countries, then titanium, astronaut, locked and home. LEVEL: stars and leaves on each side, for the other badges
const LOCKED = 7, HOME = 8, TIERS = [LOCKED, 0, 1, 2, 3, 5, 4, 6], LEVEL = [[1, 5], [2, 8], [3, 11], [4, 12], [6, 13], [5, 13], [7, 13], [0, 5], [0, 13]];
const n2 = v => +v.toFixed(2), turn = 2 * Math.PI, at = (r, a, c = 120) => [n2(c + r * Math.cos(a)), n2(c + r * Math.sin(a))];
const edge = (n, r, d, c) => 'M' + Array.from({length: n * 8}, (_, i) => { const a = i / (n * 8) * turn; return at(r + d * Math.cos(a * n), a, c).join(' ') }).join('L') + 'Z', COIN = edge(48, 108, 2.4), RIM = edge(28, 47, 1.9, 50);
const STAR = 'M' + Array.from({length: 10}, (_, i) => at(i % 2 ? 3 : 6.6, i * Math.PI / 5 - Math.PI / 2, 0).join(' ')).join('L') + 'Z';
document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><style>:root{--mdr:#a9bcbc;--wish:#b51bb8;${LOOKS.map((m, i) => `--md${i}:${m.line}`).join(';')}}@media(prefers-color-scheme:dark){:root{--mdr:#4a6b72;--wish:#f050f0;${LOOKS.map((m, i) => `--md${i}:none`).join(';')}}}</style><defs><path id="mdt" d="M36.500 120A83.500 83.500 0 0 0 203.500 120"/></defs></svg>`);
const paint = (l, k) => `style="fill:${LOOKS[l][k]}"`, edged = (l, w) => `style="fill:${LOOKS[l].rim};stroke:var(--md${l},none)" stroke-width="${w}"`, ring = (r, f) => `<circle cx="120" cy="120" r="${r}" ${f}/>`, ink = l => `style="fill:${LOOKS[l].ink}"`;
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
const base = (l, inner, [s, leaves] = LEVEL[l]) => { const c = LOOKS[l].ink;
  return `<path d="${COIN}" ${edged(l, 2.2)}/>${TRIM[l] || ''}` + ring(95.5, `style="fill:${c}" ${l === LOCKED ? 'opacity=".4"' : ''}`) + ring(94, paint(l, 'face')) + ring(90.5, `style="fill:none;stroke:${c}" stroke-width="1" opacity=".45"`) + laurel(l, leaves)
    + Array.from({length: s}, (_, i) => { const a = (i - (s - 1) / 2) * (s > 5 ? .168 : .188); return `<path d="${STAR}" transform="translate(${at(78, a - Math.PI / 2).join(' ')}) rotate(${n2(a * 180 / Math.PI)})" ${ink(l)}/>` }).join('') + ring(64.5, paint(l, 'rim')) + ring(60.2, ink(l)) + inner };

// Countries: the flag in the middle. l is 0 to 4, or 5 for home
let flags = null; const urls = {};
const flag = id => urls[id] ??= URL.createObjectURL(new Blob([flags[id]], {type: 'image/svg+xml'}));
async function open(own) { if (own) flags = own; if (flags) return true; try { const r = await fetch('data/flags.json'); if (!r.ok) throw 0; flags = await r.json() } catch { return false } return true }
const has = id => !!flags?.[id];
const metal = l => l > 4 ? HOME : l, HOUSE = `<path d="M0-9L10 0H7V8H2.200V2.500H-2.200V8H-7V0H-10Z" transform="translate(120 43) scale(1.150)" ${ink(HOME)}/>`;
// Want to go: a wavy rim made of dashes, not earned yet. Not yet: a plain grey rim
const WAVES = edge(16, 44.8, 2.6, 50), pic = id => `<image href="${flag(id)}" x="14" y="14" width="72" height="72"/>`;
const plan = id => `<svg class="mdl msm" viewBox="0 0 100 100" aria-hidden="true"><path d="${WAVES}" style="fill:var(--wish);fill-opacity:.2"/><path d="${WAVES}" pathLength="16" style="fill:none;stroke:var(--wish);stroke-width:5;stroke-dasharray:.56 .44;stroke-dashoffset:.28;stroke-linecap:round"/><image href="${flag(id)}" x="15" y="15" width="70" height="70"/></svg>`;
const plainOne = id => `<svg class="mdl msm" viewBox="0 0 100 100" aria-hidden="true"><path d="${RIM}" style="fill:var(--mdr)"/><circle cx="50" cy="50" r="39" style="fill:var(--card)"/>${pic(id)}</svg>`;
const small = (id, l) => l === 'want' ? plan(id) : l === '' ? plainOne(id) : `<svg class="mdl msm" viewBox="0 0 100 100" aria-hidden="true"><path d="${RIM}" ${edged(metal(l), 1.6)}/><circle cx="50" cy="50" r="39" ${paint(metal(l), 'face')}/><image href="${flag(id)}" x="14" y="14" width="72" height="72"/></svg>`;
const full = (id, l, title) => `<svg class="mdl mbig" viewBox="0 0 240 240" aria-hidden="true">${base(metal(l), `<image href="${flag(id)}" x="61" y="61" width="118" height="118"/>${l > 4 ? HOUSE : ''}`, l > 4 ? LEVEL[HOME] : [l + 1, [5, 8, 11, 13, 14][l]])}<text font-size="${l > 4 ? 15 : 13}" font-weight="800" letter-spacing="${l > 4 ? 3 : 1.9}" text-anchor="middle" ${ink(metal(l))}><textPath href="#mdt" startOffset="50%">${title.toUpperCase()}</textPath></text></svg>`;

// Everything else: an icon in the middle and its number below. t: 0 locked, 1 bronze to 6 diamond, 7 astronaut
const icon = (art, l, x, z, w) => `<g transform="translate(${x} ${x}) scale(${z})" style="fill:none;stroke:${LOOKS[l].mark || LOOKS[l].ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${art}"/></g>`;
const mini = (art, t) => { const l = TIERS[t]; return `<svg class="mdl" viewBox="0 0 100 100" aria-hidden="true"><path d="${RIM}" ${edged(l, 1.6)}/><circle cx="50" cy="50" r="39" ${ink(l)}/><circle cx="50" cy="50" r="37.500" ${paint(l, 'face')}/>${icon(art, l, 26, 2, 1.8)}</svg>` };
function medal(art, t, n) {
  const l = TIERS[t], m = LOOKS[l], text = String(n), w = 46 + text.length * 17;
  return `<svg class="mdl mbig" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" font-family="Overpass, sans-serif" aria-hidden="true">${base(l, ring(58.6, paint(l, 'face')) + icon(art, l, 78, 3.5, 1.7))}<rect x="${120 - w / 2}" y="173" width="${w}" height="50" rx="25" style="fill:${m.ink}"/><rect x="${123 - w / 2}" y="176" width="${w - 6}" height="44" rx="22" style="fill:${m.plate}"/><text x="120" y="209" text-anchor="middle" font-size="32" font-weight="800" style="fill:${m.number || m.ink}">${text}</text></svg>`;
}
// One that stands alone, for a picture on a dark page
const alone = (svg, css) => svg.replace('<svg class="mdl mbig"', '<svg width="1000" height="1000"').replace(/>/, `>${css}`);
// A small badge with a letter on it, for A to Z
const letter = (ch, t) => { const l = TIERS[t]; return `<svg class="mdl" viewBox="0 0 100 100" aria-hidden="true"><path d="${RIM}" ${edged(l, 1.6)}/><circle cx="50" cy="50" r="39" ${ink(l)}/><circle cx="50" cy="50" r="37.500" ${paint(l, 'face')}/><text x="50" y="63" text-anchor="middle" font-size="38" font-weight="800" font-family="Overpass, sans-serif" style="fill:${LOOKS[l].mark || LOOKS[l].ink}">${ch}</text></svg>` };
return {open, has, small, full, medal, mini, letter, alone};
})();
