// Country badges: the country's flag in a medal, finer with each level. Drawn for this app
window.Medals = (() => {
// Metal from light to dark, then the ring behind the laurel
const METALS = [['#ffe2c6', '#d8935f', '#8a4f27', '#f0b88a', '#6b3a1b', '#2b1a12', '#4a2c1c'], ['#fff', '#c6d1d5', '#7f929b', '#f3f7f8', '#51636b', '#1b2a30', '#33474f'], ['#fff7d2', '#f4c44e', '#a87411', '#ffe38f', '#6f4d00', '#0a3a3f', '#0f5a60'], ['#fff', '#ddd8ee', '#8d83b0', '#f8f6ff', '#4f4676', '#231d42', '#40376b'], ['#f4feff', '#94e2f8', '#2580b4', '#d2f7ff', '#0a4672', '#06263f', '#0c4a74']];
const n2 = v => +v.toFixed(2), at = (r, a, c = 120) => [n2(c + r * Math.cos(a)), n2(c + r * Math.sin(a))], turn = 2 * Math.PI;
const edge = (n, r, d, c) => 'M' + Array.from({length: n * 6}, (_, i) => { const a = i / (n * 6) * turn; return at(r + d * Math.cos(a * n), a, c).join(' ') }).join('L') + 'Z', COIN = edge(90, 97, 1.2), RIM = edge(40, 47, 1.3, 50);
const stops = l => l.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('');
const DEFS = METALS.map((m, i) => `<linearGradient id="md${i}a" x1=".12" y1=".04" x2=".88" y2=".96">${stops([[0, m[0]], [.25, m[1]], [.46, m[2]], [.6, m[3]], [.78, m[1]], [1, m[4]]])}</linearGradient><linearGradient id="md${i}b" x1=".88" y1=".96" x2=".12" y2=".04">${stops([[0, m[0]], [.4, m[1]], [.75, m[2]], [1, m[4]]])}</linearGradient><radialGradient id="md${i}c" cx=".5" cy=".28" r=".8">${stops([[0, m[6]], [1, m[5]]])}</radialGradient>`).join('')
  + `<radialGradient id="mdd" cx=".5" cy=".42" r=".58">${stops([[.55, '#000', 0], [.88, '#000', .16], [1, '#000', .5]])}</radialGradient><linearGradient id="mdg" x2="0" y2="1">${stops([[0, '#fff', .3], [1, '#fff', .02]])}</linearGradient><linearGradient id="mds" x2="0" y2="1">${stops([[0, '#fff', .3], [.5, '#fff', 0], [1, '#000', .3]])}</linearGradient><path id="mdt" d="M38 120A82 82 0 0 0 202 120"/><clipPath id="mdf"><circle cx="120" cy="120" r="57"/></clipPath>`;
let flags = null; const urls = {};
const flag = id => urls[id] ??= URL.createObjectURL(new Blob([flags[id]], {type: 'image/svg+xml'}));
async function open() {
  if (flags) return true; try { const r = await fetch('data/flags.json'); if (!r.ok) throw 0; flags = await r.json() } catch { return false }
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${DEFS}</defs></svg>`); return true;
}
const has = id => !!flags?.[id], paint = (l, k) => `fill="url(#md${l}${k}) ${METALS[l][{a: 1, b: 2, c: 5}[k]]}"`, ring = (r, f) => `<circle cx="120" cy="120" r="${r}" ${f}/>`;
// For lists: the metal and the flag only
const small = (id, l) => `<svg class="mdl msm" viewBox="0 0 100 100" aria-hidden="true"><path d="${RIM}" ${paint(l, 'a')}/><circle cx="50" cy="50" r="38.500" fill="${METALS[l][4]}"/><image href="${flag(id)}" x="13.500" y="13.500" width="73" height="73"/><circle cx="50" cy="50" r="36.500" fill="url(#mds)"/></svg>`;
function laurel(m, n) {
  let o = ''; for (const side of [1, -1]) {
    const on = t => at(77.5, (side > 0 ? 0 : Math.PI) + side * t); o += `<path d="M${Array.from({length: 21}, (_, i) => on(.7 - i / 20 * (n * .118 + .02)).join(' ')).join('L')}" fill="none" stroke="${m[1]}" stroke-width="1.100"/>`;
    for (let i = 0; i < n; i++) { const t = .65 - i * .118, dir = side * t * 180 / Math.PI + (side > 0 ? 0 : 360); for (const q of [-36, 36]) o += `<path d="M0 0C2.900-2.400 3.300-6.600 0-10C-3.300-6.600-2.900-2.400 0 0Z" transform="translate(${on(t).join(' ')}) rotate(${n2(dir + q)})" fill="${m[i % 2]}"/>` }
  } return o;
}
const stone = ([x, y]) => `<g transform="translate(${x} ${y})"><circle r="4.700" fill="#0a4672"/><circle r="3.600" fill="#bff3ff"/><path d="M0-3.600L-2.560-2.560L0 0Z" fill="#fff"/><path d="M-3.600 0L-2.560-2.560L0 0Z" fill="#fff" opacity=".75"/><path d="M3.600 0L2.560 2.560L0 0ZM0 3.600L-2.560 2.560L0 0Z" fill="#3aa3d6" opacity=".75"/><circle r="1.370" fill="#f4feff"/></g>`;
function full(id, l, title) {
  const m = METALS[l], [x, y] = at(77.5, -Math.PI / 2), dots = (n, r, z, f) => Array.from({length: n}, (_, i) => { const p = at(r, i * turn / n - Math.PI / 2); return `<circle cx="${p[0]}" cy="${p[1]}" r="${z}" ${f}/>` }).join('');
  return `<svg class="mdl mbig" viewBox="0 0 240 240" aria-hidden="true">${l > 2 ? ring(111, `${paint(l, 'a')} stroke="${m[4]}" stroke-width=".9"`) + ring(108.5, paint(l, 'b')) + ring(106.8, `fill="${m[4]}" opacity="${l > 3 ? .82 : .7}"`) : ''}<path d="${COIN}" ${paint(l, 'a')} stroke="${m[4]}" stroke-width=".9"/>${l === 3 ? dots(48, 102.2, 2.3, paint(l, 'a')) : l === 4 ? Array.from({length: 36}, (_, i) => stone(at(102.4, i * turn / 36 - Math.PI / 2))).join('') : ''}`
    + ring(93, paint(l, 'b')) + ring(89.5, `fill="${m[4]}"`) + ring(88.5, paint(l, 'c')) + ring(86, `fill="none" stroke="${m[1]}" stroke-width=".9"`) + dots(60, 65.5, 1.1, `fill="${m[1]}"`) + laurel(m, [5, 8, 11, 13, 14][l])
    + (l > 2 ? `<g transform="translate(${x} ${y})"><path d="M0-7.500L5.500 0L0 7.500L-5.500 0Z" fill="${m[1]}"/><path d="M0-7.500L5.500 0H-5.500Z" fill="${m[0]}"/></g>` : '')
    + `<text font-size="12.500" font-weight="800" letter-spacing="1.900" text-anchor="middle" fill="${m[1]}"><textPath href="#mdt" startOffset="50%">${title.toUpperCase()}</textPath></text>`
    + ring(62.5, paint(l, 'b')) + ring(60, paint(l, 'a')) + ring(57.8, `fill="${m[4]}"`) + `<image href="${flag(id)}" x="62" y="62" width="116" height="116"/>` + ring(57, 'fill="url(#mdd)"') + `<path d="M64 118C62 82 88 62 120 62s58 20 56 56C160 98 142 92 120 92S80 98 64 118Z" fill="url(#mdg)" clip-path="url(#mdf)"/></svg>`;
}
return {open, has, small, full};
})();
