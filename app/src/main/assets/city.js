// A city's page: what it's known for, when to go, how to get there and what is near. The words come from data/cityinfo.json
window.City = (() => {
let D = null;
async function open() { if (D) return true; try { const r = await fetch('data/cityinfo.json'); if (!r.ok) throw 0; D = await r.json() } catch { return false } return true }
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), has = id => !!D?.c[id];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], RATE = ['less good', 'okay', 'best'], BUSY = ['Quiet', 'Busy', 'Very busy'];
const sect = (title, inner, side = '') => `<section class="tv"><div class="ch"><h3>${title}</h3><span>${side}</span></div>${inner}</section>`;
// "Apr to Jun and Oct", also across New Year
function best(w) {
  const on = [...w].map(v => v === '2'); if (on.every(Boolean)) return 'all year'; const runs = [];
  for (let i = 0; i < 12; i++) if (on[i] && !on[(i + 11) % 12]) { let j = i; while (on[(j + 1) % 12]) j++; runs.push([i, j % 12]) }
  const n = i => runs.length > 1 ? MONTHS[i].slice(0, 3) : MONTHS[i], t = runs.map(([a, b]) => a === b ? n(a) : `${n(a)} to ${n(b)}`); return t.length > 1 ? t.slice(0, -1).join(', ') + ' and ' + t.at(-1) : t[0];
}
// Rain for the month in bands, as the usual total is only a guide
const wet = (mm, hot) => { const [b, u] = hot ? [[.5, 1, 2, 4, 6, 8, 12], 'in'] : [[10, 25, 50, 100, 150, 200, 300, 500], 'mm'], v = hot ? mm / 25.4 : mm, i = b.findIndex(x => v < x);
  return i === 0 ? `Under ${b[0]}\u00a0${u}` : i < 0 ? `Over ${b.at(-1)}\u00a0${u}` : `${b[i - 1]} to ${b[i]}\u00a0${u}` };
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], half = h => { const v = Math.round(h * 2) / 2; return Math.floor(v) + (v % 1 ? '½' : '') };
// Hours from sunrise to sunset on a day of the year, at this latitude
function light(lat, n) { const d = 23.44 * Math.sin(2 * Math.PI * (284 + n) / 365) * Math.PI / 180, f = lat * Math.PI / 180, c = (Math.sin(-.833 * Math.PI / 180) - Math.sin(f) * Math.sin(d)) / (Math.cos(f) * Math.cos(d)); return c >= 1 ? 0 : c <= -1 ? 24 : 24 / Math.PI * Math.acos(c) }
function daylight(lat, m) { const a = DAYS.slice(0, m).reduce((x, y) => x + y, 0), h = Array.from({length: DAYS[m]}, (_, i) => light(lat, a + i + 1)), lo = Math.min(...h), hi = Math.max(...h);
  if (hi === 0) return 'No sunrise'; if (lo === 24) return 'Sun all day'; const p = half(lo), q = half(hi); return p === q ? `About ${p}\u00a0hours` : `${p} to ${q}\u00a0hours` }
// The usual figure from the start to the end of the month, from the months either side
const span = (v, m, t) => { const a = (v[(m + 11) % 12] + v[m]) / 2, b = (v[m] + v[(m + 1) % 12]) / 2, l = t(Math.min(a, b, v[m])), h = t(Math.max(a, b, v[m])); return l === h ? `About ${h}°` : `${l} to ${h}°` };
const time = h => { const m = Math.round(h * 60); return m < 60 ? `about ${Math.round(m / 5) * 5} minutes` : `about ${Math.round(h * 2) / 2} ${Math.round(h * 2) / 2 === 1 ? 'hour' : 'hours'}` };
const ART = {train: 'M7 3h10a2 2 0 0 1 2 2v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2zM5 11h14M8.5 14.5h.01M15.500 14.500h.01M8 18l-2 3M16 18l2 3', bus: 'M6 4h12a2 2 0 0 1 2 2v11H4V6a2 2 0 0 1 2-2zM4 11h16M7.500 17v2.500M16.500 17v2.500M7.500 14h.01M16.500 14h.01', car: 'M4 16v-4l2-5.500h12L20 12v4zM4 12h16M7 16v2.500M17 16v2.500M7.500 14h.01M16.500 14h.01', ferry: 'M4 15l1.500 4h13L20 15l-8-2.500zM6 14V9h12v5M10 9V5h4v4', plane: 'M3 13l7-2V5.500a2 2 0 0 1 4 0V11l7 2v2.500l-7-1.500v4l2 1.500V21l-4-1-4 1v-1.500l2-1.500v-4l-7 1.500z'};
const VERB = {train: 'Train from', bus: 'Bus from', car: 'Drive from', ferry: 'Ferry from', boat: 'Boat from', plane: 'Fly from', walk: 'Walk from'};
ART.boat = ART.ferry; ART.walk = 'M13 4a1.500 1.500 0 1 0 0 .01M10 21l2-6 3 3v3M9 11l3-3 2 3 3 1M12 8l-1 5';
const lane = (k, a, b) => `<div class="cway"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ART[k]}"/></svg><span><strong>${esc(a)}</strong><small>${esc(b)}</small></span></div>`;
const km = n => `about ${Units.far(n, n => n < 10 ? Math.max(1, Math.round(n)) : Math.round(n / 5) * 5)} away`;
// month: the one picked. hot: temperatures in Fahrenheit. near: rows for places close by. land: the row that opens the country
function html(id, {month, lat, hot, near, land, trips}) {
  const [known, way, air, w, W, crowd] = D.c[id] || ['', [], [], '', []], t = v => Math.round(hot ? v * 1.8 + 32 : v), U = hot ? 'F' : 'C';
  const ports = []; for (let i = 0; i < air.length; i += 2) ports.push([air[i], air[i + 1]]);
  const when = w && sect('When to go', `<p class="cbest">Best: ${best(w)}</p><div class="tvm" role="group" aria-label="Months">${MONTHS.map((m, i) => `<button class="m${w[i]}${i === new Date().getMonth() ? ' now' : ''}" data-mo="${i}" aria-pressed="${i === month}" aria-label="${m}, ${RATE[w[i]]}${crowd ? ', ' + BUSY[crowd[i]].toLowerCase() : ''}"><i></i>${m[0]}${crowd ? `<u class="u${crowd[i]}"><s></s><s></s><s></s></u>` : ''}</button>`).join('')}</div><p class="tvn">Tap a month to see it. ${MONTHS[new Date().getMonth()]} is this month.</p>`
    + (W.length ? `<div class="cmon" aria-live="polite"><strong>${MONTHS[month]}</strong><div class="tvk"><div><small>Day</small><b>${span(W.slice(0, 12), month, t)}${U}</b></div><div><small>Night</small><b>${span(W.slice(12, 24), month, t)}${U}</b></div><div><small>Rain</small><b>${wet(W[24 + month], hot)}</b></div>${lat == null ? '' : `<div><small>Daylight</small><b>${daylight(lat, month)}</b></div>`}${crowd ? `<div><small>Crowds</small><b>${BUSY[crowd[month]]}</b></div>` : ''}</div></div>` : '<p>The months ships sail there.</p>')
    + '<p class="key"><span class="m2"><i></i>Best</span><span class="m1"><i></i>Okay</span><span class="m0"><i></i>Less good</span></p>' + (crowd ? `<p class="key">${BUSY.map((b, i) => `<span><u class="u${i}"><s></s><s></s><s></s></u>${b}</span>`).join('')}</p>` : ''));
  const go = ports.length ? sect('Getting there', ports.map(([c, d], i) => lane('plane', `${D.air[c]} (${c})`, `${i ? "Another large airport" : "Nearest airport"}, ${km(d)}`)).join('')) : way.length ? sect('Getting there', lane(way[0], `${VERB[way[0]] || 'From'} ${way[1]}`, [way[2] && time(way[2]), way[0] === 'plane' ? 'To the local airstrip' : 'No airport nearby'].filter(Boolean).join('. ').replace(/^./, c => c.toUpperCase()))) : '';
  return (known ? sect('Known for', `<p class="cknown">${esc(known)}</p>`) : '') + when + go + (near ? sect('World Heritage nearby', near) : '') + (trips ? sect('Your trips', trips) : '') + land
    + `<p class="srcs">Usual weather from 1991 to 2020. Ranges go from the start to the end of the month, and rain is the total for the month. The best months go by weather only, not storms, crowds or holidays.${crowd ? ' Crowds are a guide to a usual year.' : ''} Check official travel advice before you go. <button data-src>See the sources</button></p>`;
}
// The month shown first: this one if it is a good time, or the next best one
const first = id => { const w = D?.c[id]?.[3] || '', m = new Date().getMonth(); for (let i = 0; i < 12; i++) if (w[(m + i) % 12] === '2') return (m + i) % 12; return m };
return {open, has, html, first, best};
})();
