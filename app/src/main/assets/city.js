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
const wet = mm => mm < 10 ? 'Dry' : mm < 50 ? 'A little' : mm < 125 ? 'Some' : mm < 250 ? 'A lot' : 'Very heavy';
const time = h => { const m = Math.round(h * 60); return m < 60 ? `about ${Math.round(m / 5) * 5} minutes` : `about ${Math.round(h * 2) / 2} ${Math.round(h * 2) / 2 === 1 ? 'hour' : 'hours'}` };
const ART = {train: 'M7 3h10a2 2 0 0 1 2 2v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2zM5 11h14M8.5 14.5h.01M15.500 14.500h.01M8 18l-2 3M16 18l2 3', bus: 'M6 4h12a2 2 0 0 1 2 2v11H4V6a2 2 0 0 1 2-2zM4 11h16M7.500 17v2.500M16.500 17v2.500M7.500 14h.01M16.500 14h.01', car: 'M4 16v-4l2-5.500h12L20 12v4zM4 12h16M7 16v2.500M17 16v2.500M7.500 14h.01M16.500 14h.01', ferry: 'M4 15l1.500 4h13L20 15l-8-2.500zM6 14V9h12v5M10 9V5h4v4', plane: 'M3 13l7-2V5.500a2 2 0 0 1 4 0V11l7 2v2.500l-7-1.500v4l2 1.500V21l-4-1-4 1v-1.500l2-1.500v-4l-7 1.500z'};
const VERB = {train: 'Train from', bus: 'Bus from', car: 'Drive from', ferry: 'Ferry from', plane: 'Fly from'};
const lane = (k, a, b) => `<div class="cway"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ART[k]}"/></svg><span><strong>${esc(a)}</strong><small>${esc(b)}</small></span></div>`;
const km = n => `about ${n < 10 ? Math.max(1, n) : Math.round(n / 5) * 5} km away`;
// month: the one picked. hot: temperatures in Fahrenheit. near: rows for places close by. land: the row that opens the country
function html(id, {month, hot, near, land, trips}) {
  const [known, way, air, w, W, crowd] = D.c[id] || ['', [], [], '', []], t = v => hot ? Math.round(v * 1.8 + 32) + '°F' : v + '°C';
  const ports = []; for (let i = 0; i < air.length; i += 2) ports.push([air[i], air[i + 1]]);
  const when = w && sect('When to go', `<p class="cbest">Best: ${best(w)}</p><div class="tvm" role="group" aria-label="Months">${MONTHS.map((m, i) => `<button class="m${w[i]}" data-mo="${i}" aria-pressed="${i === month}" aria-label="${m}, ${RATE[w[i]]}${crowd ? ', ' + BUSY[crowd[i]].toLowerCase() : ''}"><i></i>${m[0]}${crowd ? `<u class="u${crowd[i]}"><s></s><s></s><s></s></u>` : ''}</button>`).join('')}</div>`
    + (W.length ? `<div class="cmon" aria-live="polite"><strong>${MONTHS[month]}</strong><div class="tvk ${crowd ? 'four' : 'three'}"><div><small>Day</small><b>${t(W[month])}</b></div><div><small>Night</small><b>${t(W[12 + month])}</b></div><div><small>Rain</small><b>${wet(W[24 + month])}</b></div>${crowd ? `<div><small>Crowds</small><b>${BUSY[crowd[month]]}</b></div>` : ''}</div></div>` : '<p>The months ships sail there.</p>')
    + '<p class="key"><span class="m2"><i></i>Best</span><span class="m1"><i></i>Okay</span><span class="m0"><i></i>Less good</span></p>' + (crowd ? `<p class="key">${BUSY.map((b, i) => `<span><u class="u${i}"><s></s><s></s><s></s></u>${b}</span>`).join('')}</p>` : ''));
  const go = ports.length ? sect('Getting there', ports.map(([c, d], i) => lane('plane', `${D.air[c]} (${c})`, `${i ? "Another large airport" : "Nearest airport"}, ${km(d)}`)).join('')) : way.length ? sect('Getting there', lane(way[0], `${VERB[way[0]] || 'From'} ${way[1]}`, [way[2] && time(way[2]), 'No airport nearby'].filter(Boolean).join('. ').replace(/^./, c => c.toUpperCase()))) : '';
  return (known ? sect('Known for', `<p class="cknown">${esc(known)}</p>`) : '') + when + go + (near ? sect('World Heritage nearby', near) : '') + (trips ? sect('Your trips', trips) : '') + land
    + `<p class="srcs">Usual weather from 1991 to 2020. The best months go by weather only, not storms, crowds or holidays.${crowd ? ' Crowds are a guide to a usual year.' : ''} Check official travel advice before you go. <button data-src>See the sources</button></p>`;
}
// The month shown first: this one if it is a good time, or the next best one
const first = id => { const w = D?.c[id]?.[3] || '', m = new Date().getMonth(); for (let i = 0; i < 12; i++) if (w[(m + i) % 12] === '2') return (m + i) % 12; return m };
return {open, has, html, first, best};
})();
