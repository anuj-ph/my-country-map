// Trips from photos: reads when and where each photo was taken, on this device, and works out the trips. No photo leaves the device
window.Snaps = (() => {
const DAY = 864e5, time = d => Date.parse(d + 'Z'), day = d => Math.floor(time(d) / DAY), km = (a, b) => Atlas.km(a, b);
// [when, latitude, longitude] as cameras write them. null when a photo has no date or no place
function tidy([d, lat, lon]) {
  const m = String(d || '').match(/^(\d{4})[:-](\d\d)[:-](\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d))?)?/); lat = +(lat ?? NaN); lon = +(lon ?? NaN); if (!m || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180) || Math.abs(lat) < .001 && Math.abs(lon) < .001) return null;
  const s = `${m[1]}-${m[2]}-${m[3]}T${m[4] || '12'}:${m[5] || '00'}:${m[6] || '00'}`; return +m[1] >= 1900 && !isNaN(time(s)) && new Date(time(s)).toISOString().startsWith(s.slice(0, 10)) ? {d: s, at: [+lon.toFixed(4), +lat.toFixed(4)]} : null;
}
// Date and place from the notes a camera keeps inside a picture (Exif), in browsers. Android reads them itself
function exif(buf) {
  const v = new DataView(buf), b = new Uint8Array(buf); let p = -1; for (let i = 0; i < b.length - 14; i++) if (b[i] === 69 && b[i + 1] === 120 && b[i + 2] === 105 && b[i + 3] === 102 && !b[i + 4] && !b[i + 5] && (b[i + 6] === 73 && b[i + 7] === 73 || b[i + 6] === 77 && b[i + 7] === 77)) { p = i + 6; break } if (p < 0) return null;
  const le = b[p] === 73, u2 = o => v.getUint16(p + o, le), u4 = o => v.getUint32(p + o, le), dir = o => { const m = new Map(); if (!o) return m; for (let i = 0, n = Math.min(300, u2(o)); i < n; i++) m.set(u2(o + 2 + i * 12), o + 2 + i * 12); return m };
  const text = e => { const n = u4(e + 4), o = n > 4 ? u4(e + 8) : e + 8; return String.fromCharCode(...b.subarray(p + o, p + o + Math.min(n, 40))).replace(/\0.*$/s, '') }, deg = e => { const o = u4(e + 8); return [0, 1, 2].reduce((s, i) => s + u4(o + i * 8) / (u4(o + i * 8 + 4) || 1) / 60 ** i, 0) };
  const top = dir(u4(4)), sub = top.has(0x8769) ? dir(u4(top.get(0x8769) + 8)) : new Map(), gps = top.has(0x8825) ? dir(u4(top.get(0x8825) + 8)) : new Map(), at = sub.get(0x9003) ?? sub.get(0x9004) ?? top.get(0x0132); if (at === undefined) return null;
  return gps.has(2) && gps.has(4) ? [text(at), deg(gps.get(2)) * (gps.has(1) && text(gps.get(1))[0] === 'S' ? -1 : 1), deg(gps.get(4)) * (gps.has(3) && text(gps.get(3))[0] === 'W' ? -1 : 1)] : [text(at)];
}
async function read(file) { for (const part of [file.slice(0, 262144), file.slice(0, 4194304)]) try { const e = exif(await part.arrayBuffer()); if (e) return e } catch {} return [] }
// Where someone lives: a place with photos on ten days or more, spread over two months or more. The one with the most days always counts.
// Another, such as a family home, only while there are photos there in five or more months of that year, so a long visit stays part of its trip
function homes(list) {
  const out = []; let rest = list; while (out.length < 4) {
    const cells = new Map(); for (const s of rest) { const k = Math.round(s.at[0] * 4) + ',' + Math.round(s.at[1] * 4); if (!cells.has(k)) cells.set(k, {days: new Set(), at: s.at}); cells.get(k).days.add(day(s.d)) }
    const best = [...cells.values()].sort((a, b) => b.days.size - a.days.size)[0]; if (!best) break; const here = rest.filter(s => km(best.at, s.at) < 30), days = new Set(here.map(s => day(s.d))); if (days.size < 10 || Math.max(...days) - Math.min(...days) < 60) break; out.push({at: best.at, days: out.length ? [...days] : null}); rest = rest.filter(s => km(best.at, s.at) >= 40);
  } return out;
}
// Photos to trips. Nearby photos are one stop, and more than five days without a photo starts another trip
function plan(photos) {
  const list = photos.filter(Boolean).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0), base = homes(list), runs = [], lives = (h, d) => !h.days || new Set(h.days.filter(x => Math.abs(x - d) < 183).map(x => Math.floor(x / 30.44))).size > 4, near = (s, r) => base.find(h => km(h.at, s.at) < r && lives(h, day(s.d))); let run = null, home = 0;
  for (const s of list) { if (near(s, 40)) { home++; run = null; continue } if (!run || day(s.d) - day(run[run.length - 1].d) > 5) runs.push(run = []); run.push(s) }
  const trips = []; for (const r of runs) {
    if (base.length && !r.some(s => !near(s, 60))) { home += r.length; continue }
    let stops = []; for (const s of r) { const a = stops[stops.length - 1]; if (a && km(a.at, s.at) <= 12) { a.n++; a.to = s.d } else stops.push({at: s.at, n: 1, from: s.d, to: s.d}) }
    // Many photos on one long drive: the three places of that day with the most time and photos are enough
    const days = Map.groupBy ? Map.groupBy(stops, s => day(s.from)) : stops.reduce((m, s) => m.set(day(s.from), [...m.get(day(s.from)) || [], s]), new Map()), score = s => (time(s.to) - time(s.from)) / 36e5 + s.n / 4;
    for (const d of days.values()) if (d.length > 3) { const keep = new Set([...d].sort((a, b) => score(b) - score(a)).slice(0, 3)); stops = stops.filter(s => !d.includes(s) || keep.has(s)) }
    trips.push({from: r[0].d.slice(0, 10), to: r[r.length - 1].d.slice(0, 10), photos: r.length, stops: join(stops, (a, b) => km(a.at, b.at) <= 12)});
  } return {trips, home};
}
const join = (stops, same) => stops.reduce((o, s) => { const a = o[o.length - 1]; if (a && same(a, s)) { a.n += s.n; a.to = s.to } else o.push({...s}); return o }, []);
return {tidy, exif, read, plan, join};
})();
