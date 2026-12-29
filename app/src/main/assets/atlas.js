// The big place list: 700,000 towns, islands, beaches and sights, searched on the device. tools/places.py makes the file and explains its layout
window.Atlas = (() => {
const LETTERS = {ø: 'o', ł: 'l', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ð: 'd', þ: 'th', ı: 'i'};
// Plain letters: no accents, no apostrophes, one space for anything else. Line breaks stay
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’‘ʻʼ`´′ʿʾ]+/g, '').replace(/[øłđßæœðþı]/g, c => LETTERS[c]).replace(/[^a-z0-9\n]+/g, ' ');
const RAD = Math.PI / 180, km = ([a, b], [c, d]) => 12742 * Math.asin(Math.min(1, Math.sqrt(Math.sin((d - b) * RAD / 2) ** 2 + Math.cos(b * RAD) * Math.cos(d * RAD) * Math.sin((c - a) * RAD / 2) ** 2)));
const nap = () => new Promise(go => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); go() }; c.port2.postMessage(0) });
// Where each line of a text starts
const lines = (t, n) => { const at = new Uint32Array(n + 1); for (let i = 1, p = 0; i < n; i++) at[i] = p = t.indexOf('\n', p) + 1; at[n] = t.length + 1; return at };
const find = (at, p) => { let a = 0, b = at.length - 1; while (b - a > 1) { const m = a + b >> 1; if (at[m] <= p) a = m; else b = m } return a };

let book = null;
const open = () => book ??= read().catch(() => { book = null; return null });
// Kept as three long texts, not as objects, so it takes little memory. low: plain names, flat: the same without spaces
async function read() {
  const r = await fetch('globe/places.bin'); if (!r.ok) throw Error('places');
  const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), [n, h, t] = new Uint32Array(b, 0, 3), say = (a, z) => new TextDecoder().decode(new Uint8Array(b, a, z)), head = JSON.parse(say(12, h)), text = say(12 + h, t), row = new Uint8Array(b, 12 + h + t).slice(), at = lines(text, n), low = [];
  await nap(); for (let i = 0; i < n; i += 50000) { low.push(fold(text.slice(at[i], at[Math.min(n, i + 50000)] - 1))); await nap() }
  const L = '\n' + low.join('\n') + '\n', F = L.replaceAll(' ', ''); await nap(); const lowAt = lines(L.slice(1), n); await nap(); const flatAt = lines(F.slice(1), n), first = []; let k = 0; for (const g of head.groups) { first.push(k); k += g[2] } first.push(n); const starts = Uint32Array.from(first), spot = i => [(row[i] + row[n + i] * 256) / 180 - 180, (row[2 * n + i] + row[3 * n + i] * 256) / 360 - 90], w = i => row[5 * n + i] * 4;
  const also = head.also.flatMap(([i, ...s]) => s.map(s => [fold(s).replaceAll(' ', ''), i])), city = new Map(head.city.flatMap(([id, ...s]) => s.map(s => [fold(s).replaceAll(' ', ''), id])));
  return {n, L, F, lowAt, flatAt, also, city, star: new Set(head.star), w, at: spot, place: i => { const g = head.groups[find(starts, i)]; return {i, n: text.slice(at[i], at[i + 1] - 1), at: spot(i), c: g[0], r: g[1], k: head.kinds[row[4 * n + i]], w: w(i)} }};
}
// The best matches for some words. near: a place to prefer, only: how many km from it at most, land: a country it must be in
function seek(A, words, {near, only = 0, land, limit = 14} = {}) {
  const f = fold(words).trim(), q = f.replaceAll(' ', ''), hits = new Map(), short = q.length < 3; if (q.length < 2) return [];
  const hit = (i, base) => { if (hits.get(i)?.[0] >= base) return; hits.set(i, [base]) };
  for (let p = A.F.indexOf('\n' + q), n = 0; p >= 0 && n < 60000; p = A.F.indexOf('\n' + q, p + 1), n++) { const whole = A.F.charCodeAt(p + 1 + q.length) === 10; if (whole || !short) hit(find(A.flatAt, p), whole ? 170 : 100) }
  if (!short)
 for (let p = A.L.indexOf(' ' + f), n = 0; p >= 0 && n < 20000; p = A.L.indexOf(' ' + f, p + 1), n++) hit(find(A.lowAt, p), [10, 32].includes(A.L.charCodeAt(p + 1 + f.length)) ? 85 : 55);
  for (const [s, i] of A.also) if (short ? s === q : s.startsWith(q)) hit(i, s === q ? 160 : 90);
  const out = []; for (const [i, [base]] of hits) { let s = base + A.w(i) * .5; if (near) { const d = km(near, A.at(i)); if (only && d > only) continue; s += only ? 60 * (1 - d / only) : d < 150 ? 60 : d < 600 ? 40 : d < 2000 ? 12 : 0 } out.push([s, i, base]) }
  out.sort((a, b) => b[0] - a[0]); const list = []; for (const [s, i, base] of out) { const p = A.place(i); if (land && p.c !== land) continue; list.push({...p, s, base, whole: base >= 160}); if (list.length >= limit) break } return list;
}
// "papaya beach in el nido": the last words can say where. where() turns them into {at, only} or {land}. sure: the whole name was found elsewhere
function search(A, text, where, near, sure) {
  const all = seek(A, text, {near}), told = text.match(/^(.+?)(?:\s*,\s*|\s+(?:in|near|at)\s+)(.+)$/i), words = text.trim().split(/\s+/); if (!told && (sure || all.some(p => p.whole) || all.length > 3)) return all;
  const cuts = told ? [[told[1], told[2]]] : []; for (let i = words.length - 1; i > 0; i--) cuts.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
  for (const [a, b] of cuts) { const spot = where(b); if (!spot) continue; const got = seek(A, a, spot.land ? {land: spot.land} : {near: spot.at, only: spot.only || 120}).filter(p => told || p.whole || a.length > 4); if (got.length) return [...got.map(p => ({...p, here: true})), ...all.filter(p => !got.some(g => g.i === p.i))] }
  if (all.length) return all;
  // Zion National Park is filed as Zion
  const bare = fold(text).trim().replace(/^(mount|lake|the) | (national park|park|islands?|beach|falls|valley|lake|tso|castle|city|temple)$/g, ''); return bare !== fold(text).trim() && bare.length > 2 ? seek(A, bare, {near}).filter(p => p.whole || p.base >= 100) : all;
}
// The place that best says where a spot is: near, or well known and not much further. A smaller pull lets a better known place win from further away
function nearest(A, at, reach = 25, pull = 9) {
  const dy = reach / 111, dx = dy / Math.max(.05, Math.cos(at[1] * RAD)); let best = -1, top = -1e9, far = 0;
  for (let i = 0; i < A.n; i++) { const [x, y] = A.at(i); if (Math.abs(y - at[1]) > dy) continue; const g = Math.abs(x - at[0]); if (g > dx && g < 360 - dx) continue; const d = km(at, [x, y]); if (d > reach) continue; const s = A.w(i) * .5 - d * pull; if (s > top) { top = s; best = i; far = d } }
  return best < 0 ? null : {...A.place(best), km: far};
}
return {open, seek, search, nearest, fold, km};
})();
