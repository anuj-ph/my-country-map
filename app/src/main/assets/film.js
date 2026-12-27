// Trip films: a satellite globe, the route between stops, and the video file
window.Film = (() => {
const RAD = Math.PI / 180, KM = 6371, FPS = 30, native = window.Android;
const NASA = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_ShadedRelief_Bathymetry/default/500m/';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k) };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = a => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n] };
const vec = ([l, p]) => { l *= RAD; p *= RAD; const c = Math.cos(p); return [c * Math.cos(l), Math.sin(p), -c * Math.sin(l)] };
const geo = v => [Math.atan2(-v[2], v[0]) / RAD, Math.asin(clamp(v[1], -1, 1)) / RAD];
const km = (a, b) => 2 * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2)) * KM;
const slerp = (a, b, k) => { const w = Math.acos(clamp(dot(a, b), -1, 1)); if (w < 1e-6) return a; const s = Math.sin(w), x = Math.sin((1 - k) * w) / s, y = Math.sin(k * w) / s; return [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y] };
// The same place on both sides of the world has no single shortest way
const arc = (a, b, step = 1.2) => { if (dot(a, b) < -.9999) b = unit(add(b, [.02, .03, .02], 1)); const n = Math.max(1, Math.ceil(km(a, b) / (step * 111))); return Array.from({length: n + 1}, (_, i) => slerp(a, b, i / n)) };
const nap = () => new Promise(done => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); done() }; c.port2.postMessage(0) });

// Camera. at: point looked at, w: width of the view in earth radii, fy: how far down the picture that point sits
function camera(at, w, fy, W, H) {
  const [l] = geo(at), U = at, E = [-Math.sin(l * RAD), 0, -Math.cos(l * RAD)], N = unit([-U[1] * U[0], 1 - U[1] * U[1], -U[1] * U[2]]);
  const S = W * 1.7, d = w * S / W, a = mix(46, 20, ease((Math.log(w) + 2.2) / 3)) * RAD, sa = Math.sin(a), ca = Math.cos(a);
  return {at, w, S, d, E, N, W, H, cx: W / 2, cy: fy * H, F: add([0, 0, 0], [-U[0] * ca + N[0] * sa, -U[1] * ca + N[1] * sa, -U[2] * ca + N[2] * sa], 1), V: [N[0] * ca + U[0] * sa, N[1] * ca + U[1] * sa, N[2] * ca + U[2] * sa],
    C: [U[0] + d * (U[0] * ca - N[0] * sa), U[1] + d * (U[1] * ca - N[1] * sa), U[2] + d * (U[2] * ca - N[2] * sa)]};
}
const seen = (c, p) => dot(p, c.C) > 1;
function project(c, p) { const q = [p[0] - c.C[0], p[1] - c.C[1], p[2] - c.C[2]], z = dot(q, c.F); return [c.cx + dot(q, c.E) / z * c.S, c.cy - dot(q, c.V) / z * c.S, z] }
// The place under a point of the picture, or null for the sky
function pickAt(c, x, y) {
  const r = unit(add(add(c.F, c.E, (x - c.cx) / c.S), c.V, (c.cy - y) / c.S)), b = dot(r, c.C), q = b * b - dot(c.C, c.C) + 1;
  return q < 0 ? null : geo(add(c.C, r, -b - Math.sqrt(q)));
}

// Globe
const SKY = `precision highp float;varying vec2 q;uniform vec3 C,E,V,F;uniform vec4 k;
void main(){vec3 r=normalize(F+E*(q.x-k.x)*k.z+V*(q.y-k.y)*k.w);float t=-dot(r,C),b=length(C+r*max(t,0.));
float g=b>1.?exp((1.-b)*26.):1.;gl_FragColor=vec4(mix(vec3(.031,.071,.086),vec3(.36,.68,.86),g*.75),1.);}`;
const LAND = `precision highp float;varying vec3 p;varying vec2 uv;uniform vec3 C;uniform sampler2D t;
void main(){if(dot(p,C)<1.)discard;vec3 c=texture2D(t,uv).rgb;
float s=smoothstep(.03,.13,c.b-c.r)*smoothstep(-.02,.05,c.b-c.g);float d=smoothstep(.03,.46,c.b);
vec3 sea=mix(vec3(.066,.215,.375),vec3(.12,.42,.58),d*.9);vec3 land=pow(c,vec3(.8))*1.08;land=mix(vec3(dot(land,vec3(.3,.59,.11))),land,1.12);
c=mix(land,sea,s);float h=1.-dot(normalize(C-p),p);c=mix(c,vec3(.5,.74,.88),h*h*h*.62);gl_FragColor=vec4(c,1.);}`;
const TILE = `attribute vec2 a;uniform vec4 b;uniform vec3 C,E,V,F;uniform vec4 k;varying vec3 p;varying vec2 uv;
void main(){float l=b.x+a.x*b.z,f=b.y-a.y*b.z,c=cos(f);p=vec3(c*cos(l),sin(f),-c*sin(l));uv=a;vec3 q=p-C;float z=dot(q,F);gl_Position=vec4(dot(q,E)*k.x,dot(q,V)*k.y+k.z*z,z*k.w-.0001,z);}`;
const LINE = `attribute vec3 a;uniform vec3 C,E,V,F;uniform vec4 k;uniform vec2 o;varying vec3 p;
void main(){p=a;vec3 q=a-C;float z=dot(q,F);gl_Position=vec4(dot(q,E)*k.x+o.x*z,dot(q,V)*k.y+(k.z+o.y)*z,z*k.w-.0001,z);}`;
const INK = 'precision highp float;varying vec3 p;uniform vec3 C;uniform float o2;void main(){if(dot(p,C)<1.)discard;gl_FragColor=vec4(vec3(1.)*o2,o2);}';
const QUAD = 'attribute vec2 a;varying vec2 q;void main(){q=a;gl_Position=vec4(a,0.,1.);}';
const TOP = 7, HELD = 4; // sharpest level, and the sharpest one packed with the app

function Globe() {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl', {antialias: true, alpha: false, preserveDrawingBuffer: true}); if (!gl) return null;
  const G = 20, prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h) } gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || 'shader');
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n) } return {p, u} };
  const sky = prog(QUAD, SKY), land = prog(TILE, LAND), line = prog(LINE, INK), buf = (d, t = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b };
  const quad = buf(new Float32Array([-1, -1, 3, -1, -1, 3])), g = [], ix = [];
  for (let y = 0; y <= G; y++) for (let x = 0; x <= G; x++) { g.push(x / G, y / G); if (x < G && y < G) { const i = y * (G + 1) + x; ix.push(i, i + 1, i + G + 1, i + 1, i + G + 2, i + G + 1) } }
  const grid = buf(new Float32Array(g)), index = buf(new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER), tiles = new Map(), shapes = new Map();
  let misses = 0, tick = 0, gone = false, busy = 0; const queue = [];
  // Eight pictures from the internet at a time, the newest wanted first
  const turn = () => new Promise(go => { busy < 8 ? (busy++, go()) : queue.push(go) }), next = () => { const go = queue.pop(); go ? go() : busy-- };
  cv.addEventListener('webglcontextlost', () => gone = true);

  const me = {cv, sharp: true, get lost() { return gone }, get offline() { return misses > 5 }, retry: () => { misses = 0; for (const [k, t] of tiles) if (t.bad) tiles.delete(k) }};
  const limit = () => me.sharp && misses <= 5 ? TOP : HELD;
  async function load(z, r, c) {
    const k = `${z}/${r}/${c}`; let t = tiles.get(k); if (t && (t.tex || t.wait || t.bad > Date.now())) return t.wait;
    tiles.set(k, t = {used: tick});
    return t.wait = (async () => {
      const far = z > HELD; if (far) await turn(); const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
      try {
        if (far && misses > 5) throw 0;
        const a = await fetch(z <= HELD ? `globe/${z}/${r}-${c}.webp` : native ? `sat/${k}` : `${NASA}${k}.jpeg`, {signal: stop.signal, cache: 'force-cache'}); if (!a.ok) throw 0;
        const pic = await createImageBitmap(await a.blob()); if (gone) return;
        t.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, pic); pic.close(); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (z > HELD) misses = 0; me.loaded?.();
      } catch { t.bad = Date.now() + 20000; if (z > HELD) misses++ } finally { clearTimeout(timer); t.wait = null; if (far) next() }
    })();
  }
  // Tiles this view needs, coarse ones first
  me.tiles = c => {
    const out = [], top = limit(), [L, B] = geo(c.at), ang = (a, b) => Math.acos(clamp(dot(a, b), -1, 1)), rim = ang(c.at, unit(c.C)) + Math.acos(1 / Math.hypot(...c.C));
    const far = Math.max(...[[0, 0], [.5, 0], [1, 0], [0, .5], [1, .5], [0, 1], [.5, 1], [1, 1]].map(([x, y]) => { const g = pickAt(c, x * c.W, y * c.H); return g ? ang(c.at, vec(g)) : rim })) + .01;
    const visit = (z, r, q) => {
      const s = 288 / 2 ** z, w = -180 + q * s, n = 90 - r * s, l = ((L - w - s / 2 + 540) % 360 + 360) % 360 - 180, close = vec([w + s / 2 + clamp(l, -s / 2, s / 2), clamp(B, n - s, n)]);
      let near = Math.hypot(close[0] - c.C[0], close[1] - c.C[1], close[2] - c.C[2]), any = ang(close, c.at) < far, all = true, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
        const p = vec([w + i / 4 * s, n - j / 4 * s]), [x, y, d] = project(c, p); if (d <= .001 || !seen(c, p)) { all = false; continue }
        if (x > 0 && y > 0 && x < c.W && y < c.H) any = true; near = Math.min(near, d); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      if (!any || all && (x1 < 0 || y1 < 0 || x0 > c.W || y0 > c.H)) return;
      out.push([z, r, q]);
      if (z < top && s / 512 > near / c.S / RAD * 1.25) for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) visit(z + 1, 2 * r + a, 2 * q + b);
    };
    for (let r = 0; r < 5; r++) for (let q = 0; q < 10; q++) visit(3, r, q);
    return out.sort((a, b) => a[0] - b[0]);
  };
  me.need = c => Promise.all(me.tiles(c).map(t => load(...t)));
  // Border lines: {id: [[lon, lat], ...] lines}
  me.shape = (id, lines) => { const a = []; for (const l of lines) for (let i = 1; i < l.length; i++) a.push(...vec(l[i - 1]), ...vec(l[i])); shapes.set(id, {b: buf(new Float32Array(a)), n: a.length / 3}) };
  me.has = id => shapes.has(id);
  me.draw = (c, borders = []) => {
    tick++; if (cv.width !== c.W || cv.height !== c.H) { cv.width = c.W; cv.height = c.H }
    const cam = ({p, u}) => { gl.useProgram(p); for (const k of 'CEVF') if (u[k]) gl.uniform3fv(u[k], c[k]) }, K = [2 * c.S / c.W, 2 * c.S / c.H, 1 - 2 * c.cy / c.H, 0];
    gl.viewport(0, 0, c.W, c.H); gl.enableVertexAttribArray(0); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    cam(sky); gl.uniform4f(sky.u.k, 0, K[2], 1 / K[0], 1 / K[1]); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    cam(land); gl.uniform4fv(land.u.k, K); gl.bindBuffer(gl.ARRAY_BUFFER, grid); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    for (const [z, r, q] of me.tiles(c)) {
      const t = tiles.get(`${z}/${r}/${q}`); if (!t?.tex) { load(z, r, q); continue }
      t.used = tick; const s = 288 / 2 ** z; gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform4f(land.u.b, (-180 + q * s) * RAD, (90 - r * s) * RAD, s * RAD, 0); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
    }
    cam(line); gl.uniform4fv(line.u.k, K); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const [id, alpha, wide] of borders) {
      const s = shapes.get(id); if (!s?.n || alpha < .01) continue; gl.uniform1f(line.u.o2, alpha); gl.bindBuffer(gl.ARRAY_BUFFER, s.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      for (const [x, y] of wide ? [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]] : [[0, 0]]) { gl.uniform2f(line.u.o, x * 2 / c.W, y * 2 / c.H); gl.drawArrays(gl.LINES, 0, s.n) }
    }
    if (tiles.size > 84) for (const [k, t] of [...tiles].sort((a, b) => a[1].used - b[1].used).slice(0, tiles.size - 66)) if (!t.wait && t.used < tick && k[0] !== '3') { if (t.tex) gl.deleteTexture(t.tex); tiles.delete(k) }
    return cv;
  };
  me.free = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  return me;
}

// Roads and railways
const nets = {};
const net = name => nets[name] ??= fetch(`globe/${name}.bin`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer() }).then(lines).catch(() => { delete nets[name]; return null });
// See tools/network.py for the layout
function lines(ab) {
  const b = new Uint8Array(ab), P = [], L = [], at = new Map(), ends = []; let i = 0, x = 0, y = 0;
  const v = () => { let r = 0, k = 1, c; do { c = b[i++]; r += (c & 127) * k; k *= 128 } while (c > 127); return r % 2 ? -(r + 1) / 2 : r / 2 };
  const node = p => { const k = (P[p * 2] + 36000) * 40000 + P[p * 2 + 1] + 18000; let n = at.get(k); if (n === undefined) { at.set(k, n = ends.length); ends.push([]) } return n };
  while (i < b.length) { const h = v(), n = h >> 2, from = P.length / 2; let len = 0; for (let j = 0; j < n; j++) { x += v(); y += v(); if (j) len += gap(P[P.length - 2], P[P.length - 1], x, y); P.push(x, y) } L.push({from, to: from + n - 1, kind: h & 3, len}) }
  L.forEach((l, k) => { l.a = node(l.from); l.b = node(l.to); ends[l.a].push(k); ends[l.b].push(k) });
  const group = new Int32Array(ends.length).fill(-1); let g = 0;
  for (let s = 0; s < ends.length; s++) if (group[s] < 0) { const todo = [s]; group[s] = g; while (todo.length) for (const k of ends[todo.pop()]) for (const n of [L[k].a, L[k].b]) if (group[n] < 0) { group[n] = g; todo.push(n) } g++ }
  const where = new Float64Array(ends.length * 2); L.forEach(l => { for (const [n, p] of [[l.a, l.from], [l.b, l.to]]) { where[n * 2] = P[p * 2]; where[n * 2 + 1] = P[p * 2 + 1] } });
  return {P, L, ends, group, groups: g, where};
}
const U = .005, gap = (x, y, X, Y) => Math.hypot((X - x) * Math.cos((y + Y) / 2 * U * RAD), Y - y) * U * 111.2;
function Heap() { const h = []; return {get n() { return h.length }, push(k, v) { let i = h.length; h.push([k, v]); while (i) { const p = i - 1 >> 1; if (h[p][0] <= k) break; h[i] = h[p]; h[i = p] = [k, v] } }, pop() { const t = h[0], e = h.pop(); if (h.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[c][0] >= e[0]) break; h[i] = h[c]; i = c } h[i] = e } return t } } }
const SLOW = [1, 1.12, 1.3, 2.2]; // major, minor, small, ferry
function along(N, A, B) {
  const straight = km(vec(A), vec(B)), reach = Math.max(25, Math.min(90, straight * .35)), a = [A[0] / U, A[1] / U], b = [B[0] / U, B[1] / U], best = Array.from({length: N.groups}, () => null);
  N.L.forEach((l, k) => { for (let p = l.from; p <= l.to; p++) { const x = N.P[p * 2], y = N.P[p * 2 + 1]; for (const [w, q] of [[0, a], [1, b]]) { if (Math.abs(y - q[1]) * U * 111 > reach) continue; const d = gap(x, y, ...q); if (d > reach) continue; const s = best[N.group[l.a]] ??= []; if (!s[w] || d < s[w][0]) s[w] = [d, k, p] } } });
  const ok = best.filter(s => s?.[0] && s[1]).sort((s, t) => s[0][0] + s[1][0] - t[0][0] - t[1][0])[0]; if (!ok) return null;
  const [[, ka, pa], [, kb, pb]] = ok, pts = (p, q) => { const o = []; for (let i = p; p <= q ? i <= q : i >= q; i += p <= q ? 1 : -1) o.push([N.P[i * 2] * U, N.P[i * 2 + 1] * U]); return o }, len = (p, q) => { let d = 0; for (let i = Math.min(p, q); i < Math.max(p, q); i++) d += gap(N.P[i * 2], N.P[i * 2 + 1], N.P[i * 2 + 2], N.P[i * 2 + 3]); return d };
  if (ka === kb) return [A, ...pts(pa, pb), B];
  const cost = new Map(), from = new Map(), heap = Heap(), left = n => gap(N.where[n * 2], N.where[n * 2 + 1], N.P[pb * 2], N.P[pb * 2 + 1]), la = N.L[ka], lb = N.L[kb], s = SLOW[la.kind], e = SLOW[lb.kind];
  const put = (n, c, f) => { if (c < (cost.get(n) ?? 1e9)) { cost.set(n, c); from.set(n, f); heap.push(c + left(n), n) } };
  put(la.a, len(la.from, pa) * s, -1); put(la.b, len(pa, la.to) * s, -2);
  const last = new Map([[lb.a, len(lb.from, pb) * e], [lb.b, len(pb, lb.to) * e]]); let end = -1, bestEnd = 1e9;
  while (heap.n) { const [f, n] = heap.pop(); if (f >= bestEnd) break; const c = cost.get(n); if (f > c + left(n) + 1e-6) continue; if (last.has(n) && c + last.get(n) < bestEnd) { bestEnd = c + last.get(n); end = n } for (const k of N.ends[n]) { const l = N.L[k]; put(l.a === n ? l.b : l.a, c + l.len * SLOW[l.kind], k) } }
  if (end < 0) return null;
  const back = []; let n = end; for (;;) { const k = from.get(n); if (k < 0) { back.push(k === -1 ? pts(pa, la.from) : pts(pa, la.to)); break } const l = N.L[k]; if (l.b === n) { back.push(pts(l.from, l.to)); n = l.a } else { back.push(pts(l.to, l.from)); n = l.b } }
  return [A, ...back.reverse().flat(), ...(end === lb.a ? pts(lb.from, pb) : pts(lb.to, pb)), B];
}

// Sea lanes: a quarter-degree chart with land closed off and the main straits and canals open
const STRAITS = [[-6.6, 35.9, -4.6, 36], [32.3, 31.6, 32.4, 30.4, 32.6, 29.7, 33.3, 28.3], [43, 12.9, 43.4, 12.5], [25.6, 39.7, 26.4, 40.2, 27.6, 40.7, 29, 40.9, 29.1, 41.4], [102.6, 1.7, 103.6, 1.1, 104.6, 1.3], [-80.1, 9.6, -79.7, 9.1, -79.4, 8.6], [10.6, 57.8, 11.2, 56.6, 10.9, 55.4, 11, 54.6, 12.2, 54.5], [12.6, 56.2, 12.7, 55.4], [0.6, 50.6, 2, 51.3], [-75.6, -52.6, -71, -53.6, -68.5, -52.5], [-70.8, -53.2, -71, -53.7], [-68.4, -54.9, -67, -55, -65.6, -55.2], [140.6, -10.6, 143.4, -10.4], [139.6, 41.4, 141.4, 41.5], [55.6, 25.6, 56.6, 26.6, 57.4, 25.4], [114.8, -8.9, 115.7, -8.2], [172.8, -40.7, 174.5, -41, 174.8, -41.7]];
let chart = null, world = [];
const CW = 1440, CH = 720, cell = ([l, p]) => [Math.floor(((l + 180) % 360 + 360) % 360 * 4) % CW, clamp(Math.floor((90 - p) * 4), 0, CH - 1)], mid = i => [(i % CW + .5) / 4 - 180, 90 - (Math.floor(i / CW) + .5) / 4];
function sea() {
  if (chart) return chart;
  const k = document.createElement('canvas'), x = k.getContext('2d', {willReadFrequently: true}); k.width = CW; k.height = CH; const gp = d3.geoPath(d3.geoEquirectangular().scale(CW / 2 / Math.PI).translate([CW / 2, CH / 2]), x);
  world.forEach(f => { x.beginPath(); gp(f); x.fill() });
  x.globalCompositeOperation = 'destination-out'; x.lineWidth = 1.6; x.lineJoin = 'round'; for (const s of STRAITS) { x.beginPath(); for (let i = 0; i < s.length; i += 2) x.lineTo((s[i] + 180) * 4, (90 - s[i + 1]) * 4); x.stroke() }
  const d = x.getImageData(0, 0, CW, CH).data; chart = new Uint8Array(CW * CH); for (let i = 0; i < chart.length; i++) chart[i] = d[i * 4 + 3] > 110 ? 1 : 0; return chart;
}
function sail(A, B) {
  const m = sea(), near = p => { const [x, y] = cell(p); let best = -1, bd = 1e9; for (let j = -14; j <= 14; j++) for (let i = -20; i <= 20; i++) { const Y = y + j; if (Y < 0 || Y >= CH) continue; const n = Y * CW + (x + i + CW) % CW; if (m[n]) continue; const d = km(vec(p), vec(mid(n))); if (d < bd) { bd = d; best = n } } return bd < 70 ? best : -1 }, a = near(A), b = near(B); // further inland it is a river trip
  if (a < 0 || b < 0) return null;
  const goal = vec(mid(b)), cost = new Float32Array(CW * CH).fill(1e9), from = new Int32Array(CW * CH).fill(-1), heap = Heap(), left = n => km(vec(mid(n)), goal); cost[a] = 0; heap.push(left(a), a);
  while (heap.n) {
    const [f, n] = heap.pop(); if (n === b) break; if (f > cost[n] + left(n) + .5) continue; const x = n % CW, y = Math.floor(n / CW), c = Math.cos((90 - (y + .5) / 4) * RAD);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const Y = y + j; if (!i && !j || Y < 20 || Y > 670) continue; const t = Y * CW + (x + i + CW) % CW; if (m[t] || i && j && m[y * CW + (x + i + CW) % CW] && m[Y * CW + x]) continue;
      const shore = m[Y * CW + (x + i + 1 + CW) % CW] || m[Y * CW + (x + i - 1 + CW) % CW] || m[(Y - 1) * CW + (x + i + CW) % CW] || m[(Y + 1) * CW + (x + i + CW) % CW], q = cost[n] + 27.8 * Math.hypot(i * c, j) * (shore ? 1.7 : 1); if (q < cost[t] - .01) { cost[t] = q; from[t] = n; heap.push(q + left(t), t) } }
  }
  if (from[b] < 0 && a !== b) return null;
  let way = []; for (let n = b; n >= 0; n = from[n]) way.push(n); way = way.reverse().map(mid);
  // Pulls the line straight wherever open water allows it
  const clear = (p, q) => { const s = arc(vec(p), vec(q), .1); return s.every(v => { const [x, y] = cell(geo(v)); return !m[y * CW + x] }) }, out = [way[0]];
  for (let i = 0; i < way.length - 1;) { let j = Math.min(way.length - 1, i + 260); while (j > i + 1 && !clear(way[i], way[j])) j = i + Math.max(1, Math.floor((j - i) * .7)); out.push(way[j]); i = j }
  return [A, ...out, B];
}
const MODES = {plane: 'Plane', train: 'Train', car: 'Car', bus: 'Bus', boat: 'Boat', bike: 'Bike', walk: 'Walk'};
const found = new Map();
// {p: points, d: km from the start at each, km, real: follows roads, rails or sea lanes}
async function route(A, B, mode) {
  const key = [mode, ...A, ...B].join(); if (found.has(key)) return found.get(key);
  const a = vec(A), b = vec(B), direct = km(a, b); let way = null, lost = false;
  if (direct > 1 && (direct < 9000 || mode === 'boat')) {
    if (mode === 'boat') way = sail(A, B); else if (['car', 'bus', 'bike', 'train'].includes(mode)) { const N = await net(mode === 'train' ? 'rail' : 'roads'); if (N) way = along(N, A, B); else lost = true }
  }
  let p = (way || [A, B]).map(vec); const long = q => q.reduce((s, v, i) => i ? s + km(q[i - 1], v) : 0, 0);
  if (way && mode !== 'boat' && long(p) > direct * 3 + 40) { way = null; p = [a, b] }
  if (way) for (let r = 0; r < (mode === 'boat' ? 3 : 1); r++) p = [p[0], ...p.slice(1).flatMap((v, i) => [unit(add(p[i], [v[0] - p[i][0], v[1] - p[i][1], v[2] - p[i][2]], .25)), unit(add(p[i], [v[0] - p[i][0], v[1] - p[i][1], v[2] - p[i][2]], .75))]), p[p.length - 1]];
  p = p.flatMap((v, i) => i ? arc(p[i - 1], v).slice(1) : [v]).filter((v, i, q) => !i || i === q.length - 1 || km(v, q[i - 1]) > .02); if (p.length < 2) p = [a, b];
  const d = [0]; for (let i = 1; i < p.length; i++) d.push(d[i - 1] + km(p[i - 1], p[i]));
  const r = {p, d, km: d[d.length - 1], direct, real: !!way}; if (!lost) found.set(key, r); return r;
}
function on(r, at) {
  at = clamp(at, 0, r.km); let a = 0, b = r.d.length - 1; while (b - a > 1) { const m = a + b >> 1; if (r.d[m] <= at) a = m; else b = m }
  return {i: a, v: r.d[b] > r.d[a] ? slerp(r.p[a], r.p[b], (at - r.d[a]) / (r.d[b] - r.d[a])) : r.p[a]};
}

// Vehicles, as coloured faces. x forward, y right, z up. on: details painted on a face, two: seen from both sides
const MODEL = (() => {
  const face = (c, p, on = []) => ({p, c, on}), flip = f => ({...f, p: f.p.map(([x, y, z]) => [x, -y, z]).reverse(), on: f.on.map(flip)}), both = f => ({...f, two: 1});
  const W = '#f7f9f8', R = '#ff5436', G = '#22343a', S = '#c9d6d6', D = '#39474c';
  const box = (x0, x1, y, z0, z1, side, top = side, {nose = 0, tail = 0, inset = 0, on = [], front = [], roof = []} = {}) => { const l = face(side, [[x0, -y, z0], [x1, -y, z0], [x1 - nose, -y + inset, z1], [x0 + tail, -y + inset, z1]], on);
    return [l, flip(l), face(side, [[x1, -y, z0], [x1, y, z0], [x1 - nose, y - inset, z1], [x1 - nose, -y + inset, z1]], front), face(side, [[x0, y, z0], [x0, -y, z0], [x0 + tail, -y + inset, z1], [x0 + tail, y - inset, z1]]), face(top, [[x0 + tail, -y + inset, z1], [x1 - nose, -y + inset, z1], [x1 - nose, y - inset, z1], [x0 + tail, y - inset, z1]], roof)] };
  const strip = (c, x0, x1, y, z0, z1) => face(c, [[x0, -y, z0], [x1, -y, z0], [x1, -y, z1], [x0, -y, z1]]), panes = (n, x0, x1, y, z0, z1) => Array.from({length: n}, (_, i) => { const w = (x1 - x0) / n; return strip(G, x0 + i * w + w * .09, x0 + (i + 1) * w - w * .09, y, z0, z1) });
  const wheel = (x, y, r) => face('#141d20', Array.from({length: 10}, (_, i) => [x + Math.cos(i / 5 * Math.PI) * r, -y, r + Math.sin(i / 5 * Math.PI) * r]));
  const tube = (rings, col, y = 0) => { const n = 10, r = rings.map(([x, s, z]) => Array.from({length: n}, (_, i) => [x, y + Math.cos(i / n * 2 * Math.PI) * s, z + Math.sin(i / n * 2 * Math.PI) * s])), f = []; for (let k = 1; k < r.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push(face(typeof col === 'function' ? col(k, i) : col, [r[k - 1][i], r[k - 1][j], r[k][j], r[k][i]])) } return f };
  const wing = both(face(S, [[.24, .08, 0], [-.12, .92, .07], [-.28, .92, .07], [-.2, .08, 0]], [both(face(R, [[-.075, .8, .062], [-.12, .92, .07], [-.28, .92, .07], [-.265, .8, .062]]))])), stab = both(face(S, [[-.68, .04, .1], [-.86, .36, .13], [-.95, .36, .13], [-.88, .04, .1]]));
  const carriage = (x0, x1, nose, tail) => box(x0, x1, .15, .02, .34, W, W, {nose, tail, inset: .02, on: [strip(R, x0 + tail * .2, x1 - nose * .2, .15, .06, .12), ...panes(nose || tail ? 4 : 5, x0 + .04 + tail, x1 - .04 - nose, .14, .19, .28)], front: nose ? [face(G, [[x1 - nose * .45, -.12, .16], [x1 - nose * .45, .12, .16], [x1 - nose * .85, .11, .29], [x1 - nose * .85, -.11, .29]])] : [], roof: [face(S, [[x0 + tail + .08, -.05, .34], [x1 - nose - .08, -.05, .34], [x1 - nose - .08, .05, .34], [x0 + tail + .08, .05, .34]])]});
  const hull = [face(R, [[-.9, -.2, 0], [.5, -.2, 0], [.6, -.27, .22], [-.95, -.27, .22]]), face(R, [[.5, -.2, 0], [.85, 0, 0], [1.05, 0, .24], [.6, -.27, .22]])];
  return {
    plane: {size: 122, up: .34, faces: [...tube([[-1, .015, .12], [-.8, .07, .08], [-.5, .115, .03], [.55, .12, .02], [.8, .1, .01], [.95, .05, -.01], [1, .01, -.02]], k => k > 5 ? G : W), wing, flip(wing), stab, flip(stab), both(face(R, [[-.6, 0, .1], [-.86, 0, .46], [-1, 0, .46], [-.94, 0, .1]])), ...tube([[0, .045, -.07], [.24, .06, -.07]], D, .36), ...tube([[0, .045, -.07], [.24, .06, -.07]], D, -.36)]},
    train: {size: 124, up: 0, faces: [...carriage(-1.05, -.4, 0, .1), ...carriage(-.34, .3, 0, 0), ...carriage(.36, 1.1, .3, 0)]},
    bus: {size: 86, up: 0, faces: box(-.85, .85, .26, .05, .6, R, W, {nose: .03, on: [strip(W, -.85, .85, .26, .34, .6), ...panes(6, -.8, .8, .26, .36, .54), wheel(-.5, .26, .12), wheel(.52, .26, .12)], front: [face(G, [[.835, -.23, .28], [.835, .23, .28], [.823, .23, .54], [.823, -.23, .54]])], roof: [face(S, [[-.6, -.12, .6], [-.1, -.12, .6], [-.1, .12, .6], [-.6, .12, .6]])]})},
    car: {size: 72, up: 0, faces: [...box(-.78, .78, .33, .08, .33, R, R, {nose: .06, tail: .03, inset: .03, on: [wheel(-.46, .33, .15), wheel(.48, .33, .15)]}), ...box(-.55, .36, .29, .33, .57, G, W, {nose: .26, tail: .16, inset: .05})]},
    boat: {size: 108, up: 0, faces: [...hull, ...hull.map(flip), face(R, [[-.9, .2, 0], [-.9, -.2, 0], [-.95, -.27, .22], [-.95, .27, .22]]), face(S, [[-.95, -.27, .22], [.6, -.27, .22], [1.05, 0, .24], [.6, .27, .22], [-.95, .27, .22]]), ...box(-.7, .42, .2, .22, .36, W, W, {nose: .06, tail: .02, on: panes(7, -.66, .34, .2, .26, .32)}), ...box(-.6, .28, .16, .36, .48, W, W, {nose: .08, tail: .02}), ...box(-.4, -.2, .07, .48, .68, R, G)]},
  };
})();
const ICONS = {
  plane: 'M12 2.500c1 0 1.500 1.200 1.500 3v4l7.500 4.500v2l-7.500-2.300V18l2.500 2v1.500l-4-1-4 1V20l2.500-2v-4.300L3 16v-2l7.500-4.500v-4c0-1.800.5-3 1.500-3z', train: 'M7 3.500h10a2 2 0 0 1 2 2V14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5.500a2 2 0 0 1 2-2zM5 10h14M12 3.500V10M8.500 17L6 21M15.500 17l2.500 4M8.500 13.500v.01M15.500 13.500v.01',
  car: 'M4 16.500v-4L6 7a2 2 0 0 1 2-1.500h8A2 2 0 0 1 18 7l2 5.500v4zM4.500 12h15M5.500 16.500V19M18.500 16.500V19M7.500 14.300v.01M16.500 14.300v.01', bus: 'M6 4h12a2 2 0 0 1 2 2v11H4V6a2 2 0 0 1 2-2zM4 12h16M12 4v8M7 17v2.500M17 17v2.500M7.500 14.600v.01M16.500 14.600v.01',
  boat: 'M4 13.500l8-3 8 3-2 4.500H6zM7 12.300V7.500h10v4.800M12 7.500V4M3 21.500c2-1.500 4-1.500 6 0 2-1.500 4-1.500 6 0 2-1.500 4-1.500 6 0', bike: 'M5.500 13a4 4 0 1 0 0 8 4 4 0 0 0 0-8M18.500 13a4 4 0 1 0 0 8 4 4 0 0 0 0-8M5.500 17l4-8h6l3 8M9.500 9l4 8h-8M14 5.500h2.500l1.500 3.500',
  walk: 'M13 3.500a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200M12 9l-1.500 6 3.500 3 1 4M10.500 15L8 21.500M12 9l-3.500 2-1 3M12 9l2.500 3 3 1',
};
const LIGHT = unit([.35, -.45, .85]);
function vehicle(x, c, mode, v, ahead, size, color) {
  if (!seen(c, v) || size < .02) return; const px = c.W / 1080 * size, [X, Y, z] = project(c, v);
  if (!MODEL[mode]) {
    const r = 38 * px; x.save(); x.translate(X, Y); x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 14 * px; x.fill(); x.shadowBlur = 0; x.lineWidth = 6 * px; x.strokeStyle = color; x.stroke();
    x.scale(r / 17, r / 17); x.translate(-12, -12.7); x.lineWidth = 1.9; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#0c2b30'; x.stroke(new Path2D(ICONS[mode])); return x.restore();
  }
  const m = MODEL[mode], s = m.size * px * z / c.S, up = v, f = unit(add(ahead, up, -dot(ahead, up))), r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]];
  if (!isFinite(f[0]) || Math.hypot(...add(ahead, up, -dot(ahead, up))) < 1e-9) return;
  const spot = p => add(add(add(v, f, p[0] * s), r, p[1] * s), up, (m.up + p[2]) * s), flat = p => project(c, add(add(add(v, f, p[0] * s), r, p[1] * s), up, .001 * s));
  const path = ps => { ps.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath() };
  x.save(); x.lineJoin = 'round'; x.fillStyle = 'rgba(0,10,14,.34)'; x.beginPath();
  if (m.up) for (const g of m.faces) { let q = g.p.map(p => flat([p[0] - .14, p[1] + .12])); if (q.reduce((t, a, i) => { const b = q[(i + 1) % q.length]; return t + a[0] * b[1] - b[0] * a[1] }, 0) < 0) q = q.reverse(); path(q) }
  else { const w = {car: .8, bus: .88}[mode] || 1.08, y = {car: .36, bus: .3, train: .2}[mode] || .28; path([[-w, -y], [w, -y], [w, y + .08], [-w, y + .08]].map(flat)) }
  x.fill(); x.lineWidth = .7 * c.W / 1080;
  const paint = (g, l) => { x.fillStyle = x.strokeStyle = tint(g.c, l); x.beginPath(); path(g.p.map(p => project(c, spot(p)))); x.fill(); x.stroke(); g.on.forEach(o => paint(o, l)) };
  m.faces.map(g => {
    const [a, b, d] = g.p, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], h = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = unit([e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]]), k = g.p.length, o = spot([0, 1, 2].map(i => g.p.reduce((t, p) => t + p[i], 0) / k)), N = add(add(add([0, 0, 0], f, n[0]), r, n[1]), up, n[2]), to = [c.C[0] - o[0], c.C[1] - o[1], c.C[2] - o[2]];
    return {g, z: Math.hypot(...to), on: g.two || dot(N, to) > 0, l: .66 + .34 * clamp(Math.abs(dot(n, LIGHT)) * 1.2, 0, 1)};
  }).filter(g => g.on).sort((a, b) => b.z - a.z).forEach(({g, l}) => paint(g, l));
  x.restore();
}
const tint = (h, l) => `rgb(${[1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * l)).join()})`;

// The whole trip at once: photos as circles, how you travelled along the way
const trail = (x, c, W, H, r, to) => { const o = on(r, to); let pen = false; const step = p => { if (!seen(c, p)) { pen = false; return } const [a, b] = project(c, p); if (Math.abs(a) > 6 * W || Math.abs(b) > 6 * H) { pen = false; return } pen ? x.lineTo(a, b) : x.moveTo(a, b); pen = true }; for (let j = 0; j <= o.i; j++) step(r.p[j]); step(o.v) };
function stroke(x, q, line) { x.lineJoin = x.lineCap = 'round'; x.strokeStyle = 'rgba(3,18,24,.42)'; x.lineWidth = 13 * q; x.stroke(); x.strokeStyle = line; x.lineWidth = 7.5 * q; x.stroke() }
function dotAt(x, a, b, r, w, line) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = line; x.fill(); x.lineWidth = w; x.strokeStyle = '#fff'; x.stroke() }
function marks(x, c, {S, legs, thumbs, line, q, W, H}) {
  const hits = [], big = [], at = S.map(s => { if (!seen(c, s.v)) return null; const [a, b] = project(c, s.v); return a > -60 * q && b > -60 * q && a < W + 60 * q && b < H + 60 * q ? [a, b] : null });
  S.forEach((s, j) => { const p = at[j], t = s.pics?.length && thumbs.get(s.pics[0]); if (p && t && big.every(o => Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) > 58 * q)) big.push({j, p, t}) });
  at.forEach((p, j) => { if (p) { dotAt(x, ...p, 11 * q, 4 * q, line); hits.push([j, ...p, 24 * q]) } });
  legs.forEach((l, j) => { const m = on(l, l.km / 2).v; if (!at[j] || !at[j + 1] || !seen(c, m)) return; const [a, b] = project(c, m), far = Math.hypot(at[j][0] - at[j + 1][0], at[j][1] - at[j + 1][1]); if (far < 120 * q || big.some(o => Math.hypot(o.p[0] - a, o.p[1] - b) < 72 * q)) return;
    x.beginPath(); x.arc(a, b, 27 * q, 0, 7); x.fillStyle = '#0a5f68'; x.fill(); x.lineWidth = 3 * q; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke(); x.save(); x.translate(a, b); x.scale(1.42 * q, 1.42 * q); x.translate(-12, -12.3); x.lineWidth = 1.9; x.strokeStyle = '#fff'; x.stroke(new Path2D(ICONS[S[j + 1].by])); x.restore() });
  for (const {j, p: [a, b], t} of big.reverse()) { const r = 45 * q; x.save(); x.beginPath(); x.arc(a, b, r, 0, 7); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 14 * q; x.fillStyle = '#fff'; x.fill(); x.shadowBlur = 0; x.beginPath(); x.arc(a, b, r - 5 * q, 0, 7); x.clip(); x.drawImage(t, a - r, b - r, 2 * r, 2 * r); x.restore(); hits.unshift([j, a, b, r]) }
  return hits;
}
// A view that takes in every stop: [middle, width in earth radii, how far down]
function fit(S, legs, W, H, [x0, y0, x1, y1]) {
  const all = [...S.map(s => s.v), ...legs.flatMap(l => l.p.filter((_, i) => i % 8 === 0))], y = (y0 + y1) / 2; let at = unit(all.reduce((a, v) => add(a, v, 1), [0, 0, 0]));
  if (Math.min(...all.map(v => dot(at, v))) < .4) { // too far apart, so the side of the world with the most stops
    let best = -1; for (let l = -180; l < 180; l += 10) for (const p of [-18, 0, 15, 28]) { const v = vec([l, p]), n = S.reduce((t, s) => t + clamp(dot(v, s.v) * 1.5 - .15, 0, 1), 0); if (n > best + .001) { best = n; at = v } } return [at, 11800 / KM, y];
  }
  const good = w => { const c = camera(at, w, y, W, H); return all.every(v => { if (!seen(c, v)) return false; const [a, b] = project(c, v); return a > x0 * W && a < x1 * W && b > y0 * H && b < y1 * H }) };
  let w = 0; for (let turn = 0; turn < 4; turn++) {
    let lo = 90 / KM, hi = 11800 / KM; for (let i = 0; i < 18; i++) { const m = Math.sqrt(lo * hi); good(m) ? hi = m : lo = m } w = hi;
    const c = camera(at, w, y, W, H), ps = all.filter(v => seen(c, v)).map(v => project(c, v)); if (!ps.length) break; const X = ps.map(p => p[0]), Y = ps.map(p => p[1]), g = pickAt(c, (Math.min(...X) + Math.max(...X)) / 2 + (.5 - (x0 + x1) / 2) * W, (Math.min(...Y) + Math.max(...Y)) / 2); if (g) at = vec(g);
  }
  return [at, w, y];
}
// The trip's own map. Returns the stops to tap: [stop, x, y, reach]
function overview(x, globe, c, {S, legs, thumbs, line, names, hush}) {
  const {W, H} = c, q = Math.min(W, H * 1.1) / 760; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.drawImage(globe.draw(c, [['all', .34, W > 700]]), 0, 0);
  for (const flat of [false, true]) { x.beginPath(); legs.forEach((l, j) => { if ((S[j + 1].by === 'plane') === flat) trail(x, c, W, H, l, l.km) }); x.lineCap = 'round'; if (flat) x.setLineDash([12 * q, 17 * q]); stroke(x, q, line); x.setLineDash([]) }
  const hits = marks(x, c, {S, legs, thumbs, line, q, W, H});
  if (!hush) { x.font = `800 ${30 * q}px Overpass, "Segoe UI", sans-serif`; x.textAlign = 'center'; const had = hits.map(h => [h[1], h[2], h[3]]); for (const id of new Set(S.map(s => names.id(s.c)).filter(Boolean))) { const ll = names.at(id); if (!ll || !seen(c, vec(ll))) continue; const [a, b] = project(c, vec(ll)), t = names.name(id), w = x.measureText(t).width / 2; if (a < w || a > W - w || b < 40 * q || b > H - 20 * q || had.some(h => Math.abs(h[0] - a) < h[2] + w && Math.abs(h[1] - b + 8 * q) < h[2] + 20 * q)) continue; had.push([a, b, w]); x.lineWidth = 7 * q; x.lineJoin = 'round'; x.strokeStyle = 'rgba(4,24,30,.75)'; x.strokeText(t, a, b); x.fillStyle = '#fff'; x.fillText(t, a, b) } }
  return hits;
}
// Turns the globe under a finger or mouse
function Board(cv, paint) {
  const x = cv.getContext('2d', {alpha: false}), pts = new Map(); let queued = false, moved = 0, wide = 0; const me = {at: [1, 0, 0], w: 1, fy: .5, hits: [], min: 60 / KM, max: 13000 / KM};
  const xy = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * cv.width / b.width, (e.clientY - b.top) * cv.height / b.height] };
  me.cam = () => camera(me.at, me.w, me.fy, cv.width, cv.height); me.draw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (cv.isConnected && cv.clientWidth) me.hits = paint(x, me.cam()) || [] }) };
  me.size = () => { const k = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * k), h = Math.round(cv.clientHeight * k); if (w && h && (w !== cv.width || h !== cv.height)) { cv.width = w; cv.height = h; return true } return false };
  me.zoom = f => { me.w = clamp(me.w * f, me.min, me.max); me.moved?.(); me.draw() };
  const turn = (p, q) => { const c = me.cam(), a = pickAt(c, ...p), b = pickAt(c, ...q); if (!a || !b) return; const [l, f] = geo(me.at); let d = a[0] - b[0]; if (d > 180) d -= 360; if (d < -180) d += 360; me.at = vec([l + clamp(d, -40, 40), clamp(f + a[1] - b[1], -84, 84)]); me.moved?.() };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, xy(e)); wide = 0 });
  cv.addEventListener('pointermove', e => { const o = pts.get(e.pointerId); if (!o) return; const q = xy(e); pts.set(e.pointerId, q); moved += Math.hypot(q[0] - o[0], q[1] - o[1]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (wide) me.zoom(wide / d); wide = d; moved = 99 } else if (moved > 8) turn(o, q); me.draw() });
  const up = e => { pts.delete(e.pointerId); wide = 0 }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('click', e => { if (moved > 8) return; const [a, b] = xy(e), h = me.hits.find(h => Math.hypot(h[1] - a, h[2] - b) < h[3] + 8); me.tap?.(h ? h[0] : null, pickAt(me.cam(), a, b)) });
  cv.addEventListener('wheel', e => { e.preventDefault(); me.zoom(Math.exp(e.deltaY * .0015)) }, {passive: false});
  new ResizeObserver(() => { if (me.size()) { me.resized?.(); me.draw() } }).observe(cv);
  return me;
}

// Photos side by side or stacked, whichever fills the space best
function pack(sizes, W, H, g) {
  const n = sizes.length, ways = {1: [[1]], 2: [[2], [1, 1]], 3: [[3], [1, 2], [2, 1], [1, 1, 1]], 4: [[2, 2], [1, 3], [3, 1], [1, 2, 1], [4]]}[n]; let best = null;
  for (const rows of ways) {
    let i = 0; const hs = rows.map(k => { const a = sizes.slice(i, i += k).reduce((s, [w, h]) => s + w / h, 0); return [(W - g * (k - 1)) / a, k] }), tall = hs.reduce((s, h) => s + h[0], 0), room = H - g * (rows.length - 1), f = Math.min(1, room / tall);
    const area = hs.reduce((s, [h, k]) => s + h * f * f * (W - g * (k - 1)), 0); if (!best || area > best.area) best = {area, rows, hs, f};
  }
  const out = [], full = best.hs.reduce((s, h) => s + h[0] * best.f, 0) + g * (best.rows.length - 1); let i = 0, y = (H - full) / 2;
  for (const [h, k] of best.hs) { const z = h * best.f, ws = sizes.slice(i, i += k).map(([w, t]) => w / t * z); let x = (W - ws.reduce((s, w) => s + w, 0) - g * (k - 1)) / 2; for (const w of ws) { out.push([x, y, w, z]); x += w + g } y += z + g }
  return out;
}

// One film: works out the timing, then draws any moment of it
const PACE = {slow: 1.4, normal: 1, fast: .7};
const fmt = n => Math.round(n).toLocaleString('en');
async function make({trip, globe, flags, borders, photo, names, line = '#1fa2ff', pace = 'normal'}) {
  const S = trip.stops.map(s => ({...s, v: vec(s.ll)})), legs = []; for (let i = 1; i < S.length; i++) { legs.push(await route(S[i - 1].ll, S[i].ll, S[i].by)); await nap() }
  const k = PACE[pace] || 1, total = legs.reduce((s, l) => s + l.km, 0), pages = S.map(s => { const o = []; for (let i = 0; i < (s.pics || []).length; i += 4) o.push(s.pics.slice(i, i + 4)); return o });
  const wide = i => clamp(1.25 * Math.min(...[legs[i - 1], legs[i]].filter(Boolean).map(l => l.direct), 2400), 130, 2400), cut = []; let t = 0;
  S.forEach((s, i) => {
    const show = pages[i].map(p => (1.25 + .5 * p.length) * k); s.t0 = t; t += (i ? .35 : 1.9) * k; s.pages = show.map((d, j) => { const p = {t0: t, t1: t += d, ids: pages[i][j]}; return p }); t += (show.length ? .25 : i ? 1.15 : .5) * k; s.t1 = t;
    cut.push({stop: i, t0: s.t0, t1: t}); if (legs[i]) { const d = clamp(1.5 + .5 * Math.log(1 + legs[i].km / 60), 1.9, 4.6) * k; cut.push({leg: i, t0: t, t1: t += d}) }
  });
  const end = t, length = t + 4 * k, frames = Math.ceil(length * FPS), outro = fit(S, legs, 1080, 1920, [.1, .15, .9, .72]), thumbs = new Map();
  for (const s of S) if (s.pics?.length) { const b = await photo(s.pics[0], true).catch(() => null); if (b) thumbs.set(s.pics[0], b) }
  // Where the camera is at each frame, then smoothed so nothing jerks
  const P = [[], [], []], Z = [], Y = [];
  for (let n = 0, c = 0; n < frames; n++) {
    const now = n / FPS; while (c < cut.length - 1 && now >= cut[c].t1) c++; const e = cut[c]; let v, w, y = .5;
    if (now >= end) { v = slerp(S[S.length - 1].v, outro[0], ease((now - end) / (1.6 * k))); w = outro[1] * KM; y = outro[2] }
    else if (e.stop !== undefined) { const s = S[e.stop], q = (now - e.t0) / (e.t1 - e.t0); v = s.v; w = wide(e.stop) * mix(1.06, .9, q); if (!e.stop) w *= mix(2.6, 1, ease(now / (1.7 * k))); if (s.pages.some(p => now > p.t0 - 1 && now < p.t1 + .3)) y = .27 }
    else { const l = legs[e.leg], u = (now - e.t0) / (e.t1 - e.t0), a = Math.log(wide(e.leg) * .9), b = Math.log(wide(e.leg + 1) * 1.06), m = Math.max(a, b, Math.log(clamp(l.direct * .95, 130, 8200))); if (u > .7 && S[e.leg + 1].pages.length) y = .27; v = on(l, l.km * go(u)).v; w = Math.exp(u < .5 ? mix(a, m, ease(u / .4)) : mix(m, b, ease((u - .55) / .45))) }
    for (let i = 0; i < 3; i++) P[i].push(v[i]); Z.push(Math.log(w / KM)); Y.push(y);
  }
  const smooth = (a, r) => { for (let pass = 0; pass < 2; pass++) { const s = [0]; a.forEach((v, i) => s.push(s[i] + v)); a = a.map((_, i) => { const h = Math.min(r, i, a.length - 1 - i); return (s[i + h + 1] - s[i - h]) / (2 * h + 1) }) } return a };
  const X3 = P.map(a => smooth(a, 7)), Zs = smooth(Z, 13), Ys = smooth(Y, 8);
  const view = (now, W, H) => { const n = clamp(Math.round(now * FPS), 0, frames - 1); return camera(unit([X3[0][n], X3[1][n], X3[2][n]]), Math.exp(Zs[n]), Ys[n], W, H) };
  // Only the photos needed soon are kept open
  const open = new Map();
  const shots = async now => {
    const want = new Set(S.flatMap(s => s.pages.filter(p => p.t0 < now + 4 && p.t1 > now - 1).flatMap(p => p.ids)));
    for (const [id, p] of open) if (!want.has(id)) { open.delete(id); p.then(b => b?.close?.()) }
    await Promise.all([...want].map(async id => { if (!open.has(id)) { const p = photo(id).catch(() => null); open.set(id, p); p.then(b => p.pic = b) } await open.get(id) }));
  };

  function draw(x, now, W, H) {
    now = clamp(now, 0, length); const c = view(now, W, H), q = W / 1080, i = cut.findIndex(e => now < e.t1), e = cut[i < 0 ? cut.length - 1 : i], done = now >= end, leg = e.leg, u = leg === undefined ? 1 : (now - e.t0) / (e.t1 - e.t0), here = leg === undefined ? e.stop : u > .5 ? leg + 1 : leg, calm = done ? 0 : 1;
    const away = clamp((Math.log(c.w * KM) - 6.2) / 2, 0, 1), edge = borders(names.id(S[here].c), globe);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.drawImage(globe.draw(c, [['all', mix(.3, .2, away), W > 700], ...(edge ? [[edge, .85 * calm * ease(leg === undefined ? 1 : Math.abs(u - .5) * 4) * clamp((c.w * KM - 280) / 700, .12, 1), W > 700]] : [])]), 0, 0);
   
    const reach = leg === undefined ? e.stop : leg, run = leg === undefined ? 0 : legs[leg].km * go(u);
    x.beginPath(); for (let j = 0; j < (done ? legs.length : reach); j++) trail(x, c, W, H, legs[j], legs[j].km); if (leg !== undefined) trail(x, c, W, H, legs[leg], run); stroke(x, q, line);
    // Stops
    S.forEach((s, j) => {
      const next = leg !== undefined && j === leg + 1 && u > .4, on = done || j <= reach; if (!on && !next || !seen(c, s.v)) return;
      const [a, b] = project(c, s.v), arrived = now - s.t0, big = j === here && !done; if (a < -50 || b < -50 || a > W + 50 || b > H + 50) return;
      if (big && j && arrived > 0 && arrived < .9) { x.beginPath(); x.arc(a, b, mix(12, 52, ease(arrived / .9)) * q, 0, 7); x.globalAlpha = 1 - arrived / .9; x.lineWidth = 6 * q; x.strokeStyle = '#fff'; x.stroke(); x.globalAlpha = 1 }
      x.globalAlpha = next && !on ? ease((u - .4) * 6) : 1; dotAt(x, a, b, (big ? 14 : 9) * q, (big ? 5 : 3) * q, line); x.globalAlpha = 1;
    });
    if (done) { x.globalAlpha = ease((now - end - .5 * k) / .6); marks(x, c, {S, legs, thumbs, line, q, W, H}); x.globalAlpha = 1 }
    if (leg !== undefined) { const r = legs[leg], h = Math.min(Math.max(c.w * KM * .02, .3), r.km / 4), a = on(r, run - h).v, b = on(r, run + h).v; vehicle(x, c, S[leg + 1].by, on(r, run).v, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ease(u * 9) * ease((1 - u) * 11), line) }
    // Names
    const plate = (j, alpha) => {
      const s = S[j]; if (alpha < .01 || !seen(c, s.v)) return; const [a, b] = project(c, s.v), land = names.name(s.c), only = !land || land === s.name; x.globalAlpha = alpha; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      let z = 46 * q; const F = (n, w) => x.font = `${w} ${n}px Overpass, "Segoe UI", sans-serif`; F(z, 800); let tw = x.measureText(s.name).width; const most = 900 * q; if (tw > most) { z *= most / tw; F(z, 800); tw = most }
      const pic = flags.get(names.id(s.c)), fw = pic ? 51 * q : 0, gapx = pic ? 16 * q : 0; F(35 * q, 600); const cw = only ? 0 : x.measureText(land).width, bw = Math.max(tw + (only ? fw + gapx : 0), cw + fw + gapx) + 56 * q, bh = (only ? 88 : 138) * q, bx = clamp(a - bw / 2, 24 * q, W - bw - 24 * q), by = b - 44 * q - bh;
      x.beginPath(); x.roundRect(bx, by, bw, bh, 26 * q); x.fillStyle = 'rgba(6,24,29,.72)'; x.fill();
      const flagAt = (X, Y) => { if (!pic) return; x.save(); x.beginPath(); x.roundRect(X, Y, fw, 34 * q, 6 * q); x.clip(); x.drawImage(pic, X, Y, fw, 34 * q); x.restore() };
      F(z, 800); x.fillStyle = '#fff'; if (only) { const X = bx + (bw - tw - fw - gapx) / 2; flagAt(X, by + 27 * q); x.fillText(s.name, X + fw + gapx, by + 60 * q) } else { x.fillText(s.name, bx + (bw - tw) / 2, by + 60 * q); const X = bx + (bw - cw - fw - gapx) / 2; flagAt(X, by + 80 * q); F(35 * q, 600); x.fillStyle = '#d5e6e6'; x.fillText(land, X + fw + gapx, by + 110 * q) }
      const got = j && legs[j - 1], since = now - s.t0; if (got && since > 0) { const m = `+${fmt(got.km)} km`; x.globalAlpha = alpha * ease(since / .35); F(32 * q, 800); const mw = x.measureText(m).width + 36 * q; x.beginPath(); x.roundRect(a - mw / 2, b + 32 * q, mw, 54 * q, 27 * q); x.fillStyle = 'rgba(6,24,29,.72)'; x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(m, a, b + 70 * q) }
      x.globalAlpha = 1;
    };
    if (done) plate(S.length - 1, 1 - ease((now - end) / .4)); else if (leg === undefined) plate(e.stop, 1); else { plate(leg, 1 - ease(u * 5)); plate(leg + 1, ease((u - .5) * 5)) }
    // Photos
    for (const s of S) for (const p of s.pages) {
      if (now < p.t0 || now > p.t1 + .3) continue; const pics = p.ids.map(id => open.get(id)?.pic).filter(Boolean); if (!pics.length) continue;
      const top = H * .27 + 112 * q, m = 44 * q, spots = pack(pics.map(b => [b.width, b.height]), W - 2 * m, H - top - 64 * q, 18 * q), out = ease((now - p.t1) / .3);
      pics.forEach((b, j) => { const [X, Y, w, h] = spots[j], a = ease((now - p.t0 - j * .11) / .38), r = Math.min(30 * q, w / 8), z = mix(.93, 1, a); if (!a) return; x.save(); x.globalAlpha = a * (1 - out); x.translate(m + X + w / 2, top + Y + h / 2 + mix(46, 0, a) * q); x.scale(z, z);
        x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, r); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 30 * q; x.fillStyle = '#0c2b30'; x.fill(); x.shadowBlur = 0; x.shadowColor = 'transparent'; x.clip(); x.drawImage(b, -w / 2, -h / 2, w, h); x.restore() });
    }
    // Opening and closing words
    const big = (t, y, z, w = 800, col = '#fff') => { x.textAlign = 'center'; x.font = `${w} ${z * q}px Overpass, "Segoe UI", sans-serif`; const wide = x.measureText(t).width, f = Math.min(1, 960 * q / wide); if (f < 1) x.font = `${w} ${z * q * f}px Overpass, "Segoe UI", sans-serif`; x.shadowColor = 'rgba(0,16,20,.75)'; x.shadowBlur = 22 * q; x.fillStyle = col; x.fillText(t, W / 2, y * H); x.shadowBlur = 0; x.shadowColor = 'transparent' };
    const title = Math.min(ease(now / .4 + .35), 1 - ease((now - 1.5 * k) / .4)); if (trip.name && title > .01) { x.globalAlpha = title; big(trip.name, .135, 84); x.globalAlpha = 1 }
    if (done) { x.globalAlpha = ease((now - end - .7 * k) / .5); if (trip.name) big(trip.name, .095, 72); big(`${fmt(total)} km`, .82, 118); const lands = new Set(S.map(s => names.id(s.c)).filter(Boolean)).size; big(`${S.length} stops` + (lands > 1 ? `, ${lands} countries` : ''), .862, 46, 600, '#d5e6e6'); big('My Country Map', .945, 36, 800, '#fff'); x.globalAlpha = 1 }
  }
  const ready = async (now, W, H) => { await Promise.all([globe.need(view(now, W, H)), shots(now)]) };
  // Fetches what the next moments need, without waiting
  const ahead = (now, W, H) => { shots(now); for (const d of [.4, .9, 1.5, 2.2]) if (now + d < length) globe.need(view(now + d, W, H)) };
  return {length, frames, total, legs, stops: S, draw, ready, ahead, close: () => { for (const p of open.values()) p.then(b => b?.close?.()); open.clear(); for (const b of thumbs.values()) b.close?.() }};
}
const go = u => mix(u, ease(u), .85);

// The MP4 file, written piece by piece so long films never sit in memory
function Mp4(W, H, put) {
  const T = 90000, u32 = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255], u16 = n => [n >> 8 & 255, n & 255], str = s => [...s].map(c => c.charCodeAt(0)), flat = a => { const n = a.reduce((s, b) => s + b.length, 0), o = new Uint8Array(n); let i = 0; for (const b of a) { o.set(b, i); i += b.length } return o };
  const box = (t, ...b) => { const d = flat(b.map(x => x instanceof Uint8Array ? x : Uint8Array.from(x))); return flat([Uint8Array.from([...u32(d.length + 8), ...str(t)]), d]) }, full = (t, v, ...b) => box(t, u32(v), ...b);
  const list = (a, f) => { const o = new Uint8Array(4 + a.length * f), d = new DataView(o.buffer); d.setUint32(0, a.length); return [o, d] };
  let at = 0, held = [], size = 0, config = null, color = null; const sizes = [], keys = [], pieces = []; // pieces: [offset, samples]
  const out = async b => { at += b.length; await put(b) };
  const flush = async () => { if (!held.length) return; const n = held.length, d = box('mdat', ...held); pieces.push([at + 8, n]); held = []; size = 0; await out(d) };
  return {
    start: () => out(box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41'))),
    async add(data, key, meta) { if (meta?.decoderConfig?.description) { const d = meta.decoderConfig.description; config = new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0)); color = meta.decoderConfig.colorSpace } sizes.push(data.length); if (key) keys.push(sizes.length); held.push(data); size += data.length; if (size > 700000) await flush() },
    async end() {
      await flush(); const n = sizes.length, D = n * T / FPS, matrix = [...u32(65536), ...u32(0), ...u32(0), ...u32(0), ...u32(65536), ...u32(0), ...u32(0), ...u32(0), ...u32(1 << 30)];
      const [stsz, a] = list(sizes, 4); sizes.forEach((s, i) => a.setUint32(4 + i * 4, s)); const [stss, b] = list(keys, 4); keys.forEach((s, i) => b.setUint32(4 + i * 4, s)); const [stco, c] = list(pieces, 4); pieces.forEach((p, i) => c.setUint32(4 + i * 4, p[0]));
      const runs = pieces.map((p, i) => [i + 1, p[1]]).filter((r, i, l) => !i || l[i - 1][1] !== r[1]), [stsc, e] = list(runs, 12); runs.forEach((r, i) => { e.setUint32(4 + i * 12, r[0]); e.setUint32(8 + i * 12, r[1]); e.setUint32(12 + i * 12, 1) });
      const PRI = {bt709: 1, smpte170m: 6, bt470bg: 5}, TRC = {bt709: 1, smpte170m: 6, 'iec61966-2-1': 13}, MAT = {bt709: 1, smpte170m: 6, bt470bg: 5}, colr = box('colr', str('nclx'), u16(PRI[color?.primaries] || 1), u16(TRC[color?.transfer] || 1), u16(MAT[color?.matrix] || 1), [color?.fullRange ? 128 : 0]);
      const avc1 = box('avc1', [0, 0, 0, 0, 0, 0, ...u16(1)], new Uint8Array(16), u16(W), u16(H), u32(72 << 16), u32(72 << 16), u32(0), u16(1), new Uint8Array(32), u16(24), [255, 255], box('avcC', config), colr);
      const stbl = box('stbl', full('stsd', 0, u32(1), avc1), full('stts', 0, u32(1), u32(n), u32(T / FPS)), full('stss', 0, stss), full('stsc', 0, stsc), full('stsz', 0, u32(0), stsz), full('stco', 0, stco));
      const mdia = box('mdia', full('mdhd', 0, u32(0), u32(0), u32(T), u32(D), u16(21956), u16(0)), full('hdlr', 0, u32(0), str('vide'), new Uint8Array(12), str('Video\0')), box('minf', full('vmhd', 1, new Uint8Array(8)), box('dinf', full('dref', 0, u32(1), full('url ', 1))), stbl));
      await out(box('moov', full('mvhd', 0, u32(0), u32(0), u32(T), u32(D), u32(65536), u16(256), new Uint8Array(10), matrix, new Uint8Array(24), u32(2)), box('trak', full('tkhd', 3, u32(0), u32(0), u32(1), u32(0), u32(D), new Uint8Array(8), u16(0), u16(0), u16(0), u16(0), matrix, u32(W * 65536), u32(H * 65536)), mdia))); return at;
    },
  };
}
// The best H.264 setting this device can record
async function recorder() {
  if (!window.VideoEncoder) return null;
  for (const [W, H, codec, bitrate] of [[1080, 1920, 'avc1.640028', 9e6], [1080, 1920, 'avc1.4d0028', 9e6], [1080, 1920, 'avc1.42e028', 9e6], [720, 1280, 'avc1.4d001f', 5e6], [720, 1280, 'avc1.42e01f', 5e6]]) {
    const c = {codec, width: W, height: H, bitrate, framerate: FPS, avc: {format: 'avc'}}; try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c } catch {}
  }
  return null;
}
async function record(film, config, {put, progress, stopped, canvas}) {
  const {width: W, height: H} = config, cv = document.createElement('canvas'), x = cv.getContext('2d', {alpha: false}), file = Mp4(W, H, put); cv.width = W; cv.height = H; canvas?.(cv); let wrong = null, writes = file.start();
  const enc = new VideoEncoder({error: e => wrong = e, output(chunk, meta) { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); writes = writes.then(() => file.add(d, chunk.type === 'key', meta)).catch(e => { wrong ??= e }) }}); enc.configure(config);
  try {
    for (let n = 0; n < film.frames; n++) {
      if (stopped()) return 0; const now = n / FPS; if (n % 10 === 0) film.ahead(now, W, H); await film.ready(now, W, H); film.draw(x, now, W, H);
      const f = new VideoFrame(cv, {timestamp: Math.round(n * 1e6 / FPS), duration: Math.round(1e6 / FPS)}); enc.encode(f, {keyFrame: n % 60 === 0}); f.close();
      while (enc.encodeQueueSize > 5 && !wrong) await new Promise(r => setTimeout(r, 4)); if (n % 3 === 0) await nap(); if (wrong) throw wrong; progress((n + 1) / film.frames);
    }
    await enc.flush(); await writes; if (wrong) throw wrong; return await file.end();
  } finally { if (enc.state !== 'closed') enc.close() }
}
return {Globe, Board, make, route, fit, overview, recorder, record, camera, pickAt, project, MODES, ICONS, vec, geo, km, FPS, setWorld: f => { world = f; chart = null }};
})();
