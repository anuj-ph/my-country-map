// The travel section of a country page: facts, months, sights, animals, food, phrases. The words come from data/travel.json
window.Travel = (() => {
let D = null;
async function open() { if (D) return true; try { const r = await fetch('data/travel.json'); if (!r.ok) throw 0; D = await r.json() } catch { return false } return true }
const has = id => !!D?.c[id], esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const FOLD = {'ø': 'o', 'đ': 'd', 'ł': 'l', 'ı': 'i', 'æ': 'ae', 'ß': 'ss', 'þ': 'th', 'ð': 'd'};
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[øđłıæßþð]/g, c => FOLD[c]).replace(/[^a-z0-9]/g, '').slice(0, 60);
const key = (id, name) => `${id}.${slug(name)}`;
const TIP = {n: 'Not expected', r: 'Round up the bill', s: 'Small tips welcome', t: 'About 10%, if you like', 10: 'About 10%', 15: 'About 15%', u: '15 to 20%', i: 'Often on the bill'};
const SAY = ['Hello', 'Thank you', 'Delicious', 'Cheers', 'Goodbye', 'Please', 'Yes', 'No', 'Excuse me', 'Sorry', 'Good morning', 'Good night', 'How are you?', 'My name is…', 'Nice to meet you', 'Do you speak English?', 'I don’t understand', 'Please write it down', 'Where is…?', 'Toilet', 'Train station', 'Airport', 'Left', 'Right', 'Please stop here', 'Please take me here', 'Water', 'The menu, please', 'The bill, please', 'I don’t eat meat', 'Not spicy', 'I’m allergic to…', 'How much is it?', 'Too expensive', 'I’ll take this one', 'Can I pay by card?', 'Help!', 'Please call a doctor', 'Please call the police', 'I’m lost'];
const GROUPS = [['', 0, 4], ['Basics', 4, 12], ['Talking', 12, 18], ['Getting around', 18, 26], ['Eating', 26, 32], ['Shopping', 32, 36], ['Emergencies', 36, 40]];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], RATE = ['less good', 'okay', 'best'];
// "April to May, September and October": the best months in words
function best(w) {
  const on = [...w].map(c => c === '2'), runs = []; if (on.every(Boolean)) return 'Good all year'; if (!on.some(Boolean)) return '';
  const from = on.findIndex((v, i) => v && !on[(i + 11) % 12]); for (let k = 0; k < 12; k++) { const i = (from + k) % 12; if (!on[i]) continue; const last = runs[runs.length - 1]; if (last && (last[1] + 1) % 12 === i) last[1] = i; else runs.push([i, i]) }
  const t = runs.map(([a, b]) => a === b ? MONTHS[a] : `${MONTHS[a]} ${(a + 1) % 12 === b ? 'and' : 'to'} ${MONTHS[b]}`); return `Best: ${t.length > 1 ? t.slice(0, -1).join(', ') + ' and ' + t[t.length - 1] : t[0]}`;
}
const sect = (title, inner, count = '', cls = '') => `<section class="tv ${cls}"><div class="ch"><h3>${title}</h3><span>${count}</span></div>${inner}</section>`;
const dot = (on, attr, name, what) => `<button class="tick" ${attr} aria-pressed="${on}" aria-label="${what} ${esc(name)}"><i></i></button>`;
const line = (id, [name, note, site], what, mark) => {
  const on = site ? mark.seen(site) : mark.ticked(key(id, name)), text = `<span>${site ? `<u>${esc(name)}</u>` : esc(name)}<small>${esc(note)}</small></span>`, attr = site ? `data-ts="${site}"` : `data-tk="${key(id, name)}"`;
  return `<div class="tvr ${on ? 'been' : ''}">${site ? `<button class="go" data-tp="${site}">${text}</button>` : `<div class="go">${text}</div>`}${dot(on, attr, name, what)}</div>`;
};
const list = (id, rows, what, done, title, mark) => sect(title, rows.map(r => line(id, r, what, mark)).join(''), `${rows.filter(r => r[2] ? mark.seen(r[2]) : mark.ticked(key(id, r[0]))).length} of ${rows.length} ${done}`);
const say = (code, i) => { const p = D.l[code][i + 1]; return p ? `<div class="tvq"><span>${SAY[i]}</span><b lang="${code}" dir="auto">${esc(Array.isArray(p) ? p[0] : p)}</b>${Array.isArray(p) ? `<i>${esc(p[1])}</i>` : ''}</div>` : '' };
const languages = id => (D.c[id].sp || []).filter(k => D.l[k]);
function phrases(id, code, all) {
  const ls = languages(id); if (!ls.length) return ''; if (!ls.includes(code)) code = ls[0]; const n = D.l[code].slice(5).filter(Boolean).length;
  const chips = ls.length > 1 ? `<div class="chips" role="group" aria-label="Language">${ls.map(k => `<button data-tl="${k}" aria-pressed="${k === code}">${D.l[k][0]}</button>`).join('')}</div>` : '';
  const body = GROUPS.filter(g => all || !g[0]).map(([g, a, b]) => { const rows = Array.from({length: b - a}, (_, i) => say(code, a + i)).join(''); return rows && (g ? `<h4>${g}</h4>` : '') + rows }).join('');
  return sect('Say it', chips + body + (n ? `<button class="btn alt wide" data-tm aria-expanded="${all}">${all ? 'Show less' : `More, ${n} ${n === 1 ? 'phrase' : 'phrases'}`}</button>` : ''), ls.length > 1 ? '' : D.l[code][0]);
}
const facts = rows => `<dl>${rows.filter(r => r[1]).map(([a, b, more]) => `<div><dt>${a}</dt><dd>${esc(b)}${more ? `<small>${esc(more)}</small>` : ''}</dd></div>`).join('')}</dl>`;
// mark: {seen(site), ticked(key)}. lang: the language picked. all: every phrase is shown
function html(c, mark, lang, all) {
  const t = D.c[c.id]; if (!t) return ''; const [of = '', more = ''] = t.of || [], ice = c.id === 'AQ';
  const tiles = [['Plugs', t.pl && t.v ? `${t.pl}, ${t.v} V` : ''], ['Tap water', {T: 'Safe in cities', B: 'Drink bottled or boiled'}[t.w]], ['Tipping', TIP[t.tip]], ['Cars drive', !ice && {l: 'On the left', r: 'On the right'}[t.side]], ['Calling code', t.call], ['Emergencies', t.sos]].filter(x => x[1]);
  const w = t.wh, when = w ? sect('When to visit', `<div class="tvm" role="img" aria-label="${MONTHS.map((m, i) => `${m} ${RATE[w[i]]}`).join(', ')}">${MONTHS.map((m, i) => `<span class="m${w[i]}"><i></i>${m[0]}</span>`).join('')}</div><p>${best(w)}</p><p class="key"><span class="m2"><i></i>Best</span><span class="m1"><i></i>Okay</span><span class="m0"><i></i>Less good</span></p><small class="srcs">${ice ? 'The months ships sail there.' : `By usual temperature and rain${t.wp && t.wp !== 'whole country' ? ` in ${esc(t.wp)}` : ' across the country'}, 1991 to 2020. Storm seasons and holidays aren’t counted. Data: World Bank climate portal and Wikipedia.`}</small>`) : '';
  return `<div class="line tvl"><h2 class="tvh">${esc(c.name)}, for travellers</h2><button class="x hq" data-help="read-the-travel-pages" aria-label="Help with this section">?</button></div>` + sect('Vital facts', facts([['Capital', c.cap], ['Currency', t.cur], [/,| and |\d/.test(of) ? 'Official languages' : 'Official language', of, more]])) + when
    + (t.see ? list(c.id, t.see, 'Seen', 'seen', 'Major attractions', mark) : '') + (t.wild ? list(c.id, t.wild, 'Spotted', 'spotted', 'Native animals', mark) : '') + (t.eat ? list(c.id, t.eat, 'Tried', 'tried', ice ? 'On board' : 'Local food', mark) : '')
    + phrases(c.id, lang, all) + (tiles.length ? sect('Good to know', `<div class="tvk">${tiles.map(([a, b]) => `<div><small>${a}</small><b>${esc(b)}</b></div>`).join('')}</div>${t.note ? `<p>${esc(t.note)}</p>` : ''}`) : '') + (t.buy ? sect('Bring home', `<p>${esc(t.buy)}</p>`) : '')
    + '<p class="srcs">Details can change, so check official travel advice before you go. <button data-tr>See the sources</button></p>';
}
// How many of a country's things are ticked, by kind
const names = k => { const [id, s] = k.split('.'), t = D?.c[id]; for (const [kind, n] of [['see', 'Seen'], ['wild', 'Spotted'], ['eat', 'Tried']]) { const r = t?.[kind]?.find(x => slug(x[0]) === s); if (r) return [n, r[0], id] } return null };
return {open, has, html, names, languages, slug};
})();
