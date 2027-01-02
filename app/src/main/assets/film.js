// Trip films: a satellite globe, the route between stops, and the video file
window.Film = (() => {
const RAD = Math.PI / 180, KM = 6371, FPS = 30, native = window.Android;
const NASA = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_ShadedRelief_Bathymetry/default/500m/', EOX = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless/default/WGS84/';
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
// mo: 0 on the globe, 1 on a flat Mercator map that touches it at the point looked at. tilt: 0 looks straight down
const mer = y => Math.atanh(clamp(y, -.99627, .99627)), turnOf = r => r - 2 * Math.PI * Math.round(r / 2 / Math.PI);
function bend(c, p, l = turnOf(Math.atan2(-p[2], p[0]) - c.L0), m = mer(p[1])) { const x = c.k0 * l, y = c.k0 * (m - c.m0), t = c.mo; return [0, 1, 2].map(i => mix(p[i], c.at[i] + c.E[i] * x + c.N[i] * y, t)) }
function camera(at, w, fy, W, H, mo = 0, tilt = 1) {
  const [l] = geo(at), U = at, E = [-Math.sin(l * RAD), 0, -Math.cos(l * RAD)], N = unit([-U[1] * U[0], 1 - U[1] * U[1], -U[1] * U[2]]);
  const d = w * 1.7, S = Math.min(W, H) * 1.7, a = mix(58, 30, ease((Math.log(w) + 2.2) / 3)) * RAD * tilt, sa = Math.sin(a), ca = Math.cos(a);
  return {at, w, S, d, E, N, W, H, mo, L0: l * RAD, m0: mer(at[1]), k0: Math.hypot(at[0], at[2]), cx: W / 2, cy: fy * H, F: add([0, 0, 0], [-U[0] * ca + N[0] * sa, -U[1] * ca + N[1] * sa, -U[2] * ca + N[2] * sa], 1), V: [N[0] * ca + U[0] * sa, N[1] * ca + U[1] * sa, N[2] * ca + U[2] * sa],
    C: [U[0] + d * (U[0] * ca - N[0] * sa), U[1] + d * (U[1] * ca - N[1] * sa), U[2] + d * (U[2] * ca - N[2] * sa)]};
}
// On a half-opened globe a place can be seen when its side of the sheet faces the camera
function seen(c, p) {
  if (!c.mo) return dot(p, c.C) > 1; const r = Math.max(.02, Math.hypot(p[0], p[2])), t = c.mo, a = [p[2], 0, -p[0]].map((v, i) => mix(v, c.E[i] * c.k0, t)), b = [-p[1] * p[0], r * r, -p[1] * p[2]].map((v, i) => mix(v, c.N[i] * c.k0, t)), q = bend(c, p);
  return (a[1] * b[2] - a[2] * b[1]) * (c.C[0] - q[0]) + (a[2] * b[0] - a[0] * b[2]) * (c.C[1] - q[1]) + (a[0] * b[1] - a[1] * b[0]) * (c.C[2] - q[2]) > 0;
}
const project = (c, p) => put2d(c, c.mo ? bend(c, p) : p);
function put2d(c, p) { const q = [p[0] - c.C[0], p[1] - c.C[1], p[2] - c.C[2]], z = dot(q, c.F); return [c.cx + dot(q, c.E) / z * c.S, c.cy - dot(q, c.V) / z * c.S, z] }
// The place under a point of the picture, or null for the sky
function pickAt(c, x, y) {
  const r = unit(add(add(c.F, c.E, (x - c.cx) / c.S), c.V, (c.cy - y) / c.S));
  if (c.mo) { const f = -dot(add(c.C, c.at, -1), c.at) / dot(r, c.at), g = add(add(c.C, r, f), c.at, -1); return f > 0 ? [(c.L0 + dot(g, c.E) / c.k0) / RAD, Math.asin(Math.tanh(c.m0 + dot(g, c.N) / c.k0)) / RAD] : null }
  const b = dot(r, c.C), q = b * b - dot(c.C, c.C) + 1;
  return q < 0 ? null : geo(add(c.C, r, -b - Math.sqrt(q)));
}

// Globe
const SKY = `precision highp float;varying vec2 q;uniform vec3 C,E,V,F;uniform vec4 k;uniform float mo;
void main(){vec3 r=normalize(F+E*(q.x-k.x)*k.z+V*(q.y-k.y)*k.w);float t=-dot(r,C),b=length(C+r*max(t,0.));
float g=b>1.?exp((1.-b)*26.):1.;gl_FragColor=vec4(mix(mix(vec3(.02,.075,.09),vec3(.035,.15,.19),mo),vec3(.30,.70,.78),g*.75*max(0.,1.-mo*2.5)),1.);}`;
// NASA's colours turned into this app's: deep teal sea, brighter land. wet: how much of a pixel is sea
const TONE = `precision highp float;varying vec3 p;varying vec2 uv;varying float far,face;uniform vec3 C;uniform float o2,mo;uniform vec2 pole;uniform sampler2D t;
float wet(vec3 c){return smoothstep(.03,.13,c.b-c.r)*smoothstep(-.02,.05,c.b-c.g);}
vec3 tone(vec3 c){float s=wet(c),d=smoothstep(.03,.46,c.b);vec3 sea=mix(vec3(.040,.205,.300),vec3(.09,.45,.54),d*.9);vec3 land=pow(c,vec3(.8))*1.08;land=mix(vec3(dot(land,vec3(.3,.59,.11))),land,1.12);
land=mix(land,c*.97,smoothstep(.55,.9,dot(c,vec3(.333))));return mix(land,sea,s);}
vec3 air(vec3 c){float h=min(1.,1.-dot(normalize(C-p),p));c=mix(c,vec3(.48,.78,.86),h*h*h*.62*(1.-mo));return mix(c,mix(vec3(.02,.075,.09),vec3(.035,.15,.19),mo),smoothstep(0.,.18,mo)*max(smoothstep(pole.x,pole.x+.07,p.y),smoothstep(pole.y,pole.y+.07,-p.y)));}`;
const LAND = TONE + 'void main(){if(face<0.)discard;gl_FragColor=vec4(air(tone(texture2D(t,uv,-.5).rgb)),1.)*o2;}';
// Sentinel-2 over land and along the coast. Its open sea has cloud smears, so NASA's sea stays there until the ground is very close.
// Its forests are nearly as dark and blue as water, which has clearly more blue than green. Land is warmed to match NASA's. bad: spoilt areas to leave out, g: how much of it shows
const NEAR = TONE + `uniform sampler2D n;uniform vec4 m,bad[2];uniform float f,g;
void main(){vec2 w=m.xy+uv*m.zw;if(face<0.||min(w.x,w.y)<0.||max(w.x,w.y)>=1.)discard;vec3 a=texture2D(n,w).rgb,b=tone(a),c=texture2D(t,uv,-.4).rgb;
float l=dot(c,vec3(.3,.59,.11)),dry=smoothstep(-.01,.05,max(c.r,c.g)-c.b),reef=smoothstep(.09,.2,min(c.g,c.b)-c.r),blue=smoothstep(.0,.07,c.b-c.r)*(1.-dry);
float lake=smoothstep(.06,.1,c.b-c.r),sea=wet(a);blue*=smoothstep(mix(1.15,.85,sea),mix(1.4,1.1,sea),c.b/max(c.g,.01));
vec3 s=pow(c,vec3(.74))*1.12;s=mix(vec3(dot(s,vec3(.3,.59,.11))),s,1.1);s=mix(s,s*vec3(.93,.95,1.)*.94,smoothstep(.55,.95,l));s*=mix(vec3(1.),vec3(1.07,1.,.8),(1.-blue)*(1.-lake)*(1.-smoothstep(.3,.6,l)));
s=mix(s,mix(vec3(.040,.205,.300),vec3(.09,.45,.54),clamp(l*2.6,0.,1.)),blue*(1.-reef)*mix(.88,.75,smoothstep(2.6e-6,6.e-6,far*f)));
float ok=smoothstep(bad[0].w*.8,bad[0].w,distance(p,bad[0].xyz))*smoothstep(bad[1].w*.8,bad[1].w,distance(p,bad[1].xyz));
float k=g*ok*max(1.-wet(a),max(max(dry*smoothstep(.02,.08,l),reef),1.-smoothstep(2.6e-6,6.e-6,far*f)))*step(.004,l)*(1.-smoothstep(4.1e-5,5.6e-5,far*f));gl_FragColor=vec4(air(mix(b,s,k)),1.)*o2*min(1.,k*8.);}`;
// Corners are measured from each picture's middle, which keeps them steady close to the ground
// flat2: the same corner on the flat map, G: the middle of the picture there
const FACE = `uniform vec3 N0;uniform float mo,k0;float side(vec3 p,vec3 q){float r=max(.02,length(p.xz));return -dot(cross(mix(vec3(p.z,0.,-p.x),E*k0,mo),mix(vec3(-p.y*p.x,r*r,-p.y*p.z),N0*k0,mo)),q);}`;
const TILE = `attribute vec3 a;attribute vec2 b,flat2;uniform vec3 O,D,E,V,F,C,G;uniform vec4 k;varying vec3 p;varying vec2 uv;varying float far,face;${FACE}
void main(){p=a+O;uv=b;vec3 q=a+D;face=dot(p,C)-1.;if(mo>0.){q=mix(q,G+(E*flat2.x+N0*flat2.y)*k0,mo);face=side(p,q);}far=length(q);float z=dot(q,F);gl_Position=vec4(dot(q,E)*k.x,dot(q,V)*k.y+k.z*z,-.0001,z);}`;
// A line across the back edge of the flat map would run over the whole picture, so nothing is drawn next to that edge
const LINE = `attribute vec3 a;uniform vec3 C,E,V,F,U0;uniform vec4 k;uniform vec2 o;uniform float m0,turn;uniform vec2 pole;varying float face;varying vec3 back;${FACE}
void main(){vec3 q=a-C;face=dot(a,C)-1.;back=vec3(0.,1.,1.);if(mo>0.){back.xy=vec2(dot(a,E),dot(a.xz,normalize(U0.xz)))/max(.001,length(a.xz));float y=clamp(a.y,-.99627,.99627);
q=mix(q,U0-C+E*k0*(atan(back.x,back.y)+turn)+N0*k0*(.5*log((1.+y)/(1.-y))-m0),mo);face=side(a,q);back.z=1.-smoothstep(0.,.18,mo)*max(smoothstep(pole.x,pole.x+.07,a.y),smoothstep(pole.y,pole.y+.07,-a.y));}float z=dot(q,F);gl_Position=vec4(dot(q,E)*k.x+o.x*z,dot(q,V)*k.y+(k.z+o.y)*z,-.0001,z);}`;
const INK = 'precision highp float;varying float face;varying vec3 back;uniform float o2;void main(){if(face<0.||back.y<-.9985)discard;gl_FragColor=vec4(1.)*o2*back.z;}';
// A country's area in a see-through colour, once per pixel, and not over the sea
const WASH = TONE + 'uniform sampler2D n;uniform vec4 m;uniform vec3 col;void main(){vec2 w=m.xy+uv*m.zw;if(face<0.||min(w.x,w.y)<0.||max(w.x,w.y)>1.)discard;gl_FragColor=vec4(col,1.)*texture2D(n,w).a*(1.-wet(texture2D(t,uv).rgb))*o2;}';
const QUAD = 'attribute vec2 a;varying vec2 q;void main(){q=a;gl_Position=vec4(a,0.,1.);}';
const CORAL = '#ff5436'; // the second colour of the vehicles, before a route colour is chosen
const TOP = 7, HELD = 4; // NASA: sharpest level, and the sharpest one packed with the app
const CLOSE = [255, 316]; // Sentinel-2 fades in between these widths of the view, in km. No stop is shown from in between, so the picture never changes while the camera rests
// Broken pictures in Sentinel-2 cloudless itself: [longitude, latitude, km]
const FAULTS = [[-113.9, 49.95, 57], [-112.64, 49.7, 38]].flatMap(([l, p, r]) => [...vec([l, p]), r / KM]);
const FINE = [8, 13], SEE = 5.6e-5, NORTH = 75; // Sentinel-2: levels used, the ground size of a pixel (in earth radii) where it starts to show, and where cloud spoils it

function Globe() {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl', {antialias: true, alpha: false, stencil: true}); if (!gl) return null;
  const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h) } gl.bindAttribLocation(p, 0, 'a'); gl.bindAttribLocation(p, 1, 'b'); gl.bindAttribLocation(p, 2, 'flat2'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || 'shader');
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n) } return {p, u} };
  const sky = prog(QUAD, SKY), land = prog(TILE, LAND), near = prog(TILE, NEAR), wash = prog(TILE, WASH), line = prog(LINE, INK), buf = (d, t = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b };
  const quad = buf(new Float32Array([-1, -1, 3, -1, -1, 3])), tiles = new Map(), shapes = new Map(), nets = {}, lean = gl.getExtension('EXT_texture_filter_anisotropic'), most = lean ? Math.min(8, gl.getParameter(lean.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
  const mesh = G => nets[G] ??= (() => { const g = [], ix = []; for (let y = 0; y <= G; y++) for (let x = 0; x <= G; x++) { g.push(x / G, y / G); if (x < G && y < G) { const i = y * (G + 1) + x; ix.push(i, i + 1, i + G + 1, i + 1, i + G + 2, i + G + 1) } } return {uv: buf(new Float32Array(g)), ix: buf(new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER), n: ix.length} })();
  const sheet = ([w, n, s], G) => { const o = vec([w + s / 2, n - s / 2]), l = (w + s / 2) * RAD, m = mer(o[1]), a = new Float32Array((G + 1) ** 2 * 5); let i = 0; for (let y = 0; y <= G; y++) for (let x = 0; x <= G; x++) { const p = vec([w + x / G * s, n - y / G * s]); a[i++] = p[0] - o[0]; a[i++] = p[1] - o[1]; a[i++] = p[2] - o[2]; a[i++] = (x / G - .5) * s * RAD; a[i++] = mer(p[1]) - m } return {o, l, m, G, b: buf(a)} };
  const area = (z, r, q, fine) => { const s = (fine ? 180 : 288) / 2 ** z; return [-180 + q * s, 90 - r * s, s] }, name = (z, r, q, fine) => `${fine ? 'n' : ''}${z}/${r}/${q}`;
  const misses = {far: 0, fine: 0}; let tick = 0, gone = false, busy = 0, soft = false; const queue = [], slots = [];
  // Ten pictures from the internet at a time, the newest wanted first
  const turn = () => new Promise(go => { busy < 10 ? (busy++, go()) : queue.push(go) }), next = () => { const go = queue.pop(); go ? go() : busy-- };
  cv.addEventListener('webglcontextlost', () => { gone = true; me.dropped?.() });

  const me = {cv, sharp: true, get lost() { return gone }, get offline() { return misses.far > 5 }, retry: () => { misses.far = misses.fine = 0; for (const [k, t] of tiles) if (t.bad) tiles.delete(k) },
    // While a film plays, new pictures arrive a few per frame and fade in, so the motion never stops for them
    get soft() { return soft }, set soft(v) { soft = v; if (!v) while (slots.length) slots.shift()() }, plain: false, get fine() { return me.sharp && !me.plain && misses.far <= 5 && misses.fine <= 5 }, bare: false,
    // While a video is made: the names of the pictures already on the phone, so no frame waits for the internet
    only: null};
  const limit = sharp => sharp && misses.far <= 5 ? TOP : HELD, small = navigator.deviceMemory <= 4 ? 1.3 : .95; // a phone with little memory gets fewer, larger pictures
  const home = (z, r, c, fine) => z <= HELD && !fine ? `globe/${z}/${r}-${c}.webp` : native ? `${fine ? 'near' : 'sat'}/${z}/${r}/${c}` : fine ? `${EOX}${z}/${r}/${c}.jpg` : `${NASA}${z}/${r}/${c}.jpeg`;
  async function load(z, r, c, fine) {
    const k = name(z, r, c, fine); if (me.only && (fine || z > HELD) && !me.only.has(k) && !tiles.get(k)?.tex) return; let t = tiles.get(k); if (t && (t.tex || t.wait || t.bad > Date.now())) return t.wait;
    tiles.set(k, t = {used: tick, fine});
    return t.wait = (async () => {
      const far = fine || z > HELD, m = fine ? 'fine' : 'far'; if (far) await turn(); const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
      try {
        if (far && misses[m] > 5) throw 0;
        const a = await fetch(home(z, r, c, fine), {signal: stop.signal, cache: 'force-cache'}); if (!a.ok) throw 0;
        const pic = await createImageBitmap(await a.blob()); if (soft) await new Promise(go => slots.push(go)); if (gone) return;
        t.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, pic); pic.close(); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (lean) gl.texParameterf(gl.TEXTURE_2D, lean.TEXTURE_MAX_ANISOTROPY_EXT, most);
        t.at = sheet(area(z, r, c, fine), fine ? 6 : 20); t.born = performance.now(); if (far) misses[m] = 0; me.bare = false; me.loaded?.();
      } catch { t.bad = Date.now() + 20000; if (far) misses[m]++; else me.bare = true } finally { clearTimeout(timer); t.wait = null; if (far) next() }
    })();
  }
  // A ball around each tile tells whether it can be in the picture, and how near it is
  const balls = new Map(), ball = (z, r, q, fine) => { const k = name(z, r, q, fine); let o = balls.get(k); if (!o) { const [w, n, s] = area(z, r, q, fine), m = vec([w + s / 2, n - s / 2]); let R = 0; for (const a of [0, .5, 1]) for (const b of [0, .5, 1]) { const p = vec([w + a * s, n - b * s]); R = Math.max(R, Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2])) } if (balls.size > 6000) balls.clear(); balls.set(k, o = [m[0], m[1], m[2], R]) } return o };
  // The same on a map that is opening, where it changes with every frame. o: which copy of the world, as a flat one repeats
  const ball2 = (c, z, r, q, fine, o) => { const [w, n, s] = area(z, r, q, fine), l = turnOf((w + s / 2) * RAD - c.L0) + o * 2 * Math.PI, P = []; for (const a of [-.5, 0, .5]) for (const b of [0, .5, 1]) { const p = vec([w + (a + .5) * s, n - b * s]); P.push(bend(c, p, l + a * s * RAD)) } const m = P[4]; return [...m, 1.1 * Math.max(...P.map(p => Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2])))] };
  const eye = c => { const {C, E, V, F, S, W, H, cx, cy} = c, far = Math.hypot(...C), sides = [[S, 0, cx], [-S, 0, W - cx], [0, -S, cy], [0, S, H - cy]].map(([e, v, f]) => { const l = Math.hypot(e, v, f); return [(E[0] * e + V[0] * v + F[0] * f) / l, (E[1] * e + V[1] * v + F[1] * f) / l, (E[2] * e + V[2] * v + F[2] * f) / l] });
    // The distance to a ball in view, or 0 for one that is not
    return ([x, y, z, R]) => { if (!c.mo && x * C[0] + y * C[1] + z * C[2] + R * far < 1) return 0; const a = x - C[0], b = y - C[1], d = z - C[2]; for (const n of sides) if (a * n[0] + b * n[1] + d * n[2] < -R) return 0; return Math.max(Math.hypot(a, b, d) - R * .75, c.mo ? c.d * .8 : far - 1) } };
  // Towards the poles tiles get narrow, so they need to be split less
  const narrow = (r, z, c) => { const k = Math.max(.02, Math.cos((90 - (r + .5) * 288 / 2 ** z) * RAD)); return c.mo ? mix(k ** .55, c.k0 / Math.max(.17, k), c.mo) : k ** .55 };
  // Tiles this view needs, coarse ones first
  // sharp: whether the internet may be asked, for drawing one picture without changing the setting
  me.tiles = (c, sharp = me.sharp) => {
    const out = [], top = limit(sharp), look = eye(c), visit = (z, r, q, o) => { const near = look(c.mo ? ball2(c, z, r, q, false, o) : ball(z, r, q)); if (!near) return; const t = [z, r, q]; t.o = o; out.push(t); if (z < top && 288 / 2 ** z / 512 * narrow(r, z, c) > near / c.S / RAD * small) for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) visit(z + 1, 2 * r + a, 2 * q + b, o) };
    for (const o of c.mo > .5 ? [0, -1, 1] : [0]) for (let r = 0; r < 5; r++) for (let q = 0; q < 10; q++) visit(3, r, q, o); return out.sort((a, b) => a[0] - b[0]);
  };
  // The same for Sentinel-2, only where the ground is close enough. It has no pictures south of 60 degrees
  me.close = (c, sharp = me.sharp) => {
    if (!sharp || !me.fine || c.d / c.S > SEE || c.w * KM > CLOSE[1] || c.mo && c.mo < 1) return []; const [L] = geo(c.at); let l0 = 1e9, l1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 12; j++) { const g = pickAt(c, i / 6 * c.W, j / 12 * c.H); if (!g) continue; const p = vec(g); if (Math.hypot(p[0] - c.C[0], p[1] - c.C[1], p[2] - c.C[2]) / c.S > SEE * 1.15) continue; const l = ((g[0] - L + 540) % 360 + 360) % 360 - 180; l0 = Math.min(l0, l); l1 = Math.max(l1, l); b0 = Math.min(b0, g[1]); b1 = Math.max(b1, g[1]) }
    if (l0 > l1) return []; const [z0, z1] = FINE, s = 180 / 2 ** z0, n = 360 / s, out = [];
    const look = eye(c), visit = (z, r, q) => {
      const [, t, s] = area(z, r, q, true); if (t <= -60 || t - s >= NORTH) return; const foot = look(c.mo ? ball2(c, z, r, q, true, 0) : ball(z, r, q, true)) / c.S; if (!foot || foot > SEE) return;
      if (z < z1 && s * RAD / 256 > foot * 1.5) for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) visit(z + 1, 2 * r + a, 2 * q + b); else out.push([z, r, q]);
    };
    for (let r = Math.floor((90 - b1) / s - .3); r <= (90 - b0) / s + .3; r++) for (let q = Math.floor((L + l0 + 180) / s - .3); q <= (L + l1 + 180) / s + .3; q++) visit(z0, r, (q + n) % n);
    return out;
  };
  me.need = (c, sharp) => Promise.all([...me.tiles(c, sharp).map(t => load(...t)), ...me.close(c, sharp).map(t => load(...t, true))]);
  // The pictures from the internet this view needs: [name, address]
  me.far = c => [...me.tiles(c).filter(t => t[0] > HELD), ...me.close(c).map(t => [...t, true])].map(t => [name(...t), home(...t)]);
  // Border lines: {id: [[lon, lat], ...] lines}
  me.shape = (id, lines) => { if (id !== 'all') rings.set(id, lines); const a = []; for (const l of lines) for (let i = 1; i < l.length; i++) a.push(...vec(l[i - 1]), ...vec(l[i])); shapes.set(id, {b: buf(new Float32Array(a)), n: a.length / 3}) };
  const rings = new Map(); let mask = null;
  // The country as a picture in longitude and latitude. Parts across the date line move next to the rest
  const maskOf = id => {
    if (mask?.id === id) return mask; const L = rings.get(id); if (!L) return null; if (mask) gl.deleteTexture(mask.tex);
    const mid = Math.round(L.reduce((a, l) => l.length > a.length ? l : a, [])[0][0]), R = L.map(l => { const d = l[Math.floor(l.length / 2)][0] - mid, by = d > 180 ? -360 : d < -180 ? 360 : 0; return l.map(([x, y]) => [x + by, y]) }); let w = 1e9, e = -1e9, s = 1e9, n = -1e9;
    for (const l of R) for (const [x, y] of l) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y) } const pad = Math.max(e - w, n - s) * .01 + .01; w -= pad; e += pad; s -= pad; n += pad;
    const f = 2048 / Math.max(e - w, n - s), k = document.createElement('canvas'), x = k.getContext('2d'); k.width = Math.ceil((e - w) * f); k.height = Math.ceil((n - s) * f); x.beginPath(); for (const l of R) { l.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo']((a - w) * f, (n - b) * f)); x.closePath() } x.fill('evenodd');
    const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, gl.ALPHA, gl.UNSIGNED_BYTE, k); for (const p of ['WRAP_S', 'WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + p], gl.CLAMP_TO_EDGE); for (const p of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + p], gl.LINEAR);
    return mask = {id, tex, w, e, s, n};
  };
  me.has = id => shapes.has(id);
  // Several countries as one
  me.join = ids => { const id = ids.join('+'); if (!shapes.has(id)) me.shape(id, ids.flatMap(i => rings.get(i) || [])); return id };
  // True when the last picture drawn had Sentinel-2 in it
  me.close2 = false;
  me.draw = (c, borders = [], sharp = me.sharp, tint) => {
    tick++; for (let i = 0; i < 3 && slots.length; i++) slots.shift()(); if (cv.width !== c.W || cv.height !== c.H) { cv.width = c.W; cv.height = c.H }
    const now = performance.now(), cam = ({p, u}) => { gl.useProgram(p); for (const k of 'CEVF') if (u[k]) gl.uniform3fv(u[k], c[k]); if (u.mo) gl.uniform1f(u.mo, c.mo); if (u.pole) gl.uniform2fv(u.pole, c.pole || [.93, .86]); if (u.k0) gl.uniform1f(u.k0, c.k0); if (u.m0) gl.uniform1f(u.m0, c.m0); if (u.N0) gl.uniform3fv(u.N0, c.N); if (u.U0) gl.uniform3fv(u.U0, c.at) }, K = [2 * c.S / c.W, 2 * c.S / c.H, 1 - 2 * c.cy / c.H, 0];
    const put = (u, t, a, copy = 0) => { const o = t.at.o, m = mesh(t.at.G); if (c.mo) { const X = c.k0 * (turnOf(t.at.l - c.L0) + copy * 2 * Math.PI), Y = c.k0 * (t.at.m - c.m0); gl.uniform3f(u.G, ...[0, 1, 2].map(i => c.at[i] - c.C[i] + c.E[i] * X + c.N[i] * Y)) } gl.uniform1f(u.o2, a); gl.uniform3fv(u.O, o); gl.uniform3f(u.D, o[0] - c.C[0], o[1] - c.C[1], o[2] - c.C[2]); gl.bindBuffer(gl.ARRAY_BUFFER, t.at.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 20, 12); gl.bindBuffer(gl.ARRAY_BUFFER, m.uv); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ix); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0) }, age = t => soft ? clamp((now - t.born) / 260, .02, 1) : 1;
    gl.viewport(0, 0, c.W, c.H); gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    cam(sky); gl.uniform4f(sky.u.k, 0, K[2], 1 / K[0], 1 / K[1]); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.activeTexture(gl.TEXTURE0);
    cam(land); gl.uniform4fv(land.u.k, K); gl.uniform1i(land.u.t, 0);
    const all = me.tiles(c, sharp); for (const [i, [z, r, q]] of all.entries()) { const t = tiles.get(name(z, r, q)); if (!t?.tex) { load(z, r, q); continue } t.used = tick; gl.bindTexture(gl.TEXTURE_2D, t.tex); put(land.u, t, z < 4 ? 1 : age(t), all[i].o) }
    const fine = new Map(); for (const [z, r, q] of me.close(c, sharp)) { const k = name(z, r, q, true), t = tiles.get(k); if (t?.tex) fine.set(k, [z, r, q, t]); else { load(z, r, q, true); for (let i = 1; z - i >= FINE[0]; i++) { const a = [z - i, r >> i, q >> i], up = tiles.get(name(...a, true)); if (up?.tex) { fine.set(name(...a, true), [...a, up]); break } } } if (t?.tex && soft && now - t.born < 260 && z > FINE[0]) { const a = [z - 1, r >> 1, q >> 1], up = tiles.get(name(...a, true)); if (up?.tex) fine.set(name(...a, true), [...a, up]) } }
    if (me.close2 = fine.size > 0) {
      cam(near); gl.uniform4fv(near.u.k, K); gl.uniform1i(near.u.t, 0); gl.uniform1i(near.u.n, 1); gl.uniform1f(near.u.f, 1 / c.S); gl.uniform4fv(near.u['bad[0]'], FAULTS); gl.uniform1f(near.u.g, 1 - ease((c.w * KM - CLOSE[0]) / (CLOSE[1] - CLOSE[0])));
      for (const [z, r, q, t] of [...fine.values()].sort((a, b) => a[0] - b[0])) {
        const [w, n, s] = area(z, r, q, true), G = 288 / 2 ** TOP, had = new Set(); t.used = tick;
        for (let y = Math.floor((90 - n) / G + 1e-6); y <= (90 - n + s) / G - 1e-6; y++) for (let x = Math.floor((w + 180) / G + 1e-6); x <= (w + s + 180) / G - 1e-6; x++) for (let i = 0; TOP - i >= 3; i++) {
          const k = name(TOP - i, y >> i, x >> i), u = tiles.get(k); if (had.has(k)) break; if (!u?.tex) continue; had.add(k); u.used = tick; const [W, N, S] = area(TOP - i, y >> i, x >> i);
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, u.tex); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform4f(near.u.m, (w - W) / S, (N - n) / S, s / S, s / S); put(near.u, t, age(t)); break;
        }
      }
    }
    // tint: {id, col, a}. The sharpest picture of each spot goes first and the stencil keeps the rest out
    const M = tint?.a > .004 && maskOf(tint.id); if (M) {
      gl.enable(gl.STENCIL_TEST); gl.clearStencil(0); gl.clear(gl.STENCIL_BUFFER_BIT); gl.stencilFunc(gl.EQUAL, 0, 1); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      cam(wash); gl.uniform4fv(wash.u.k, K); gl.uniform1i(wash.u.t, 0); gl.uniform1i(wash.u.n, 1); gl.uniform3fv(wash.u.col, tint.col); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, M.tex); gl.activeTexture(gl.TEXTURE0);
      for (const cell of all.reverse()) { const [z, r, q] = cell, t = tiles.get(name(z, r, q)); if (!t?.tex) continue; let [w, n, s] = area(z, r, q); while (w + s / 2 - (M.w + M.e) / 2 > 180) w -= 360; while (w + s / 2 - (M.w + M.e) / 2 < -180) w += 360; gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform4f(wash.u.m, (w - M.w) / (M.e - M.w), (M.n - n) / (M.n - M.s), s / (M.e - M.w), s / (M.n - M.s)); put(wash.u, t, tint.a, cell.o) }
      gl.disable(gl.STENCIL_TEST);
    }
    gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); cam(line); gl.uniform4fv(line.u.k, K);
    for (const [id, alpha, wide] of borders) {
      const s = shapes.get(id); if (!s?.n || alpha < .01) continue; gl.uniform1f(line.u.o2, alpha); gl.bindBuffer(gl.ARRAY_BUFFER, s.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      for (const [x, y] of wide ? [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]] : [[0, 0]]) { gl.uniform2f(line.u.o, x * 2 / c.W, y * 2 / c.H); for (const o of c.mo > .5 && c.w * c.W / Math.min(c.W, c.H) > 2 * c.k0 ? [0, -1, 1] : [0]) { gl.uniform1f(line.u.turn, o * 2 * Math.PI); gl.drawArrays(gl.LINES, 0, s.n) } }
    }
    // A NASA picture takes four times the memory of a Sentinel-2 one
    let held = 0; for (const t of tiles.values()) held += t.fine ? 1 : 4; if (held > 620) for (const [k, t] of [...tiles].sort((a, b) => a[1].used - b[1].used)) { if (held < 480) break; if (t.wait || t.used >= tick || k[0] === '3') continue; if (t.tex) { gl.deleteTexture(t.tex); gl.deleteBuffer(t.at.b) } tiles.delete(k); held -= t.fine ? 1 : 4 }
    return cv;
  };
  me.free = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  return me;
}

let icon; // the app's icon, for the end of a video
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
// How much of the straight way between two places is open sea, from 0 to 1
const wet = (A, B) => { const m = sea(), s = arc(vec(A), vec(B), .1).slice(1, -1); return s.length ? s.filter(v => { const [x, y] = cell(geo(v)); return !m[y * CW + x] }).length / s.length : 0 };
const MODES = {plane: 'Plane', train: 'Train', car: 'Car', bus: 'Bus', boat: 'Boat', bike: 'Bike', walk: 'Walk'};
const found = new Map();
// {p: points, d: km from the start at each, km, real: follows roads, rails or sea lanes}
async function route(A, B, mode) {
  const key = [mode, ...A, ...B].join(); if (found.has(key)) return found.get(key);
  const a = vec(A), b = vec(B), direct = km(a, b); let way = null, lost = false;
  if (direct > 1 && (direct < 9000 || mode === 'boat')) {
    if (mode === 'boat') way = direct > 45 ? sail(A, B) : null; else if (['car', 'bus', 'bike', 'train'].includes(mode)) { const N = await net(mode === 'train' ? 'rail' : 'roads'); if (N) way = along(N, A, B); else lost = true }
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
  const W = '#ffffff', C = CORAL, T = '#0a5f68', D = '#12353b', M = '#cfe6e2', Y = '#ffd666';
  const box = (x0, x1, y, z0, z1, side, top = side, {nose = 0, tail = 0, inset = 0, on = [], front = []} = {}) => { const l = face(side, [[x0, -y, z0], [x1, -y, z0], [x1 - nose, -y + inset, z1], [x0 + tail, -y + inset, z1]], on);
    return [l, flip(l), face(side, [[x1, -y, z0], [x1, y, z0], [x1 - nose, y - inset, z1], [x1 - nose, -y + inset, z1]], front), face(side, [[x0, y, z0], [x0, -y, z0], [x0 + tail, -y + inset, z1], [x0 + tail, y - inset, z1]]), face(top, [[x0 + tail, -y + inset, z1], [x1 - nose, -y + inset, z1], [x1 - nose, y - inset, z1], [x0 + tail, y - inset, z1]])] };
  const panes = (n, x0, x1, y, z0, z1, c = D) => Array.from({length: n}, (_, i) => { const w = (x1 - x0) / n, a = x0 + i * w + w * .1, b = x0 + (i + 1) * w - w * .1; return face(c, [[a, -y, z0], [b, -y, z0], [b, -y, z1], [a, -y, z1]]) });
  const disc = (c, x, y, z, r) => face(c, Array.from({length: 12}, (_, i) => [x + Math.cos(i / 6 * Math.PI) * r, -y, z + Math.sin(i / 6 * Math.PI) * r])), wheels = (y, r, ...xs) => xs.flatMap(x => { const w = {...disc(D, x, y, r, r), on: [disc(W, x, y, r, r * .42)]}; return [w, flip(w)] });
  // A body with rounded sides, from rings [x, half width, half height, middle]. e: how boxy. paint(ring, height from -1 to 1) gives the colour
  const loft = (rings, e, paint, y0 = 0) => { const n = 14, at = rings.map(([x, w, h, z]) => Array.from({length: n}, (_, i) => { const t = (i + .5) / n * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); return [x, y0 + Math.sign(c) * Math.abs(c) ** e * w, z + Math.sign(s) * Math.abs(s) ** e * h] })), f = [];
    for (let k = 1; k < at.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push(face(paint(k, Math.sin((i + 1) / n * 2 * Math.PI)), [at[k - 1][i], at[k - 1][j], at[k][j], at[k][i]])) } f.push(face(paint(1, 0), [...at[0]]), face(paint(at.length - 1, 0), [...at[at.length - 1]].reverse())); return f };
  const coach = (from, to, n) => { const w = (to - from) / n, xs = [from]; for (let i = 0; i < n; i++) xs.push(from + i * w + w * .82, from + (i + 1) * w); return xs };
  const livery = (glass, k, s) => s > .62 ? W : s > .08 ? glass(k) ? D : W : s > -.3 ? W : C;
  const lead = [...coach(-.45, .42, 4).map(x => [x, .2, .21, .24]), [.66, .19, .19, .22], [.9, .15, .145, .175], [1.08, .095, .09, .12], [1.16, .03, .035, .07]], rear = coach(-1.5, -.55, 4).map(x => [x, .2, .21, .24]);
  const wing = both(face(W, [[.3, .1, 0], [-.12, .96, .08], [-.34, .96, .08], [-.22, .1, 0]], [both(face(C, [[-.02, .74, .06], [-.12, .96, .08], [-.34, .96, .08], [-.31, .74, .06]]))])), stab = both(face(W, [[-.62, .05, .12], [-.84, .42, .15], [-.98, .42, .15], [-.9, .05, .12]]));
  const hull = [face(C, [[-.95, -.24, 0], [.5, -.24, 0], [.62, -.32, .26], [-1, -.32, .26]]), face(C, [[.5, -.24, 0], [.88, 0, 0], [1.1, 0, .3], [.62, -.32, .26]])];
  return {
    plane: {size: 52, up: .34, faces: [...loft([[-1.02, .02, .03, .13], [-.8, .08, .09, .08], [-.45, .145, .15, .02], [.5, .15, .155, 0], [.74, .13, .13, -.01], [.92, .085, .08, -.03], [1.02, .02, .02, -.04]], 1, (k, s) => k === 5 && s > .3 ? D : s < -.45 ? C : W), wing, flip(wing), stab, flip(stab), both(face(C, [[-.56, 0, .12], [-.86, 0, .54], [-1.04, 0, .54], [-.96, 0, .1]])), ...[-.42, .42].flatMap(y => loft([[-.02, .06, .06, -.08], [.28, .08, .08, -.08]], 1, () => T, y))]},
    train: {size: 45, up: 0, wide: [-1.5, 1.16, .2], faces: [...loft(rear, .45, (k, s) => livery(k => k % 2 === 1, k, s)), ...loft(lead, .45, (k, s) => k < 9 ? livery(k => k % 2 === 1, k, s) : k === 9 ? s > .3 ? D : s > -.3 ? W : C : k === 10 ? s > -.3 ? W : C : s > .2 ? W : C)]},
    bus: {size: 57, up: 0, wide: [-.9, .92, .29], faces: [...box(-.9, .92, .28, .1, .4, C, C, {on: [], front: [face(Y, [[.921, -.23, .18], [.921, -.12, .18], [.921, -.12, .26], [.921, -.23, .26]]), face(Y, [[.921, .12, .18], [.921, .23, .18], [.921, .23, .26], [.921, .12, .26]])]}), ...box(-.9, .92, .28, .4, .74, W, W, {nose: .04, tail: .02, inset: .02, on: panes(5, -.86, .84, .27, .45, .67), front: [face(D, [[.915, -.24, .43], [.915, .24, .43], [.885, .23, .69], [.885, -.23, .69]])]}), ...wheels(.29, .15, -.52, .54)]},
    car: {size: 56, up: 0, wide: [-.82, .84, .36], faces: [...box(-.82, .84, .35, .12, .4, C, C, {nose: .08, tail: .04, inset: .04, front: [face(Y, [[.82, -.3, .22], [.82, -.17, .22], [.8, -.17, .32], [.8, -.3, .32]]), face(Y, [[.82, .17, .22], [.82, .3, .22], [.8, .3, .32], [.8, .17, .32]])]}), ...box(-.6, .42, .31, .4, .68, D, W, {nose: .28, tail: .16, inset: .06}), ...wheels(.36, .17, -.48, .5)]},
    boat: {size: 50, up: 0, wide: [-1, 1.05, .3], faces: [...hull, ...hull.map(flip), face(C, [[-.95, .24, 0], [-.95, -.24, 0], [-1, -.32, .26], [-1, .32, .26]]), face(M, [[-1, -.32, .26], [.62, -.32, .26], [1.1, 0, .3], [.62, .32, .26], [-1, .32, .26]]), ...box(-.78, .46, .24, .27, .46, W, W, {nose: .08, tail: .02, on: panes(6, -.72, .36, .24, .32, .41)}), ...box(-.62, .3, .18, .46, .62, W, W, {nose: .1, tail: .02, on: panes(4, -.56, .18, .18, .49, .58, T)}), ...box(-.42, -.18, .09, .62, .86, C, D)]},
  };
})();
// How you travelled, drawn for this app in two colours on a 24 grid. a: main shape, b: coral shape, line: coral or main strokes
const ICONS = {
  plane: {turn: -24, a: 'M2.600 7.400h1.900c.6 0 1.100.3 1.400.7l2.200 2.900h9.700c2.300 0 4.200 1.100 4.700 2.600.2.700-.3 1.300-1 1.300H6.700c-1.600 0-2.900-1-3.300-2.500L1.800 8.500c-.2-.6.200-1.100.8-1.100zM17.600 12.200h2.600c-.5-.4-1.300-.7-2.200-.7z', b: 'M9.600 13h5.200l-4.300 6.400H8.300c-.5 0-.8-.5-.7-.9zM11 10.300h3.400l-1.900-3.500h-1.700c-.4 0-.6.3-.6.700z'},
  train: {a: 'M2 5.500h9.800c5.200 0 9.600 3.600 10.200 8.300H2zM4 8v3h3V8zM8.500 8v3h3V8zM13 8v3h5.300C17.100 9.200 15.200 8.100 13 8z', b: 'M2 14.800h20c-.1 1.500-1.200 2.700-2.800 2.700H2z', line: [['b', 'M2.500 20.500h19']]},
  car: {a: 'M2 16.800v-3.600c0-1.300.9-2.300 2.100-2.500l2.400-.4 2.300-3.200A3 3 0 0 1 11.200 5.800h3.500c1.100 0 2.200.6 2.800 1.500l1.900 3 1 .3c1 .3 1.600 1.200 1.600 2.200v4zM9 10.300h3.500V7.700h-1.300c-.3 0-.6.1-.8.4zM14.200 7.700v2.600h3l-1.400-2.200c-.2-.3-.5-.4-.8-.4z', b: 'M7.200 14.200a2.900 2.900 0 1 1 0 5.800 2.900 2.900 0 0 1 0-5.800zM17 14.200a2.900 2.900 0 1 1 0 5.800 2.900 2.900 0 0 1 0-5.800z'},
  bus: {a: 'M3.500 4.500h15.300c1.700 0 3 1.200 3.100 2.900l.1 9.400H2V6c0-.8.7-1.500 1.500-1.500zM4 6.800v4h3.500v-4zM9 6.800v4h3.500v-4zM14 6.800v4h6l-.2-3c0-.6-.5-1-1.100-1z', b: 'M6.800 14.200a2.900 2.900 0 1 1 0 5.800 2.900 2.900 0 0 1 0-5.800zM17.200 14.200a2.900 2.900 0 1 1 0 5.800 2.900 2.900 0 0 1 0-5.800z'},
  boat: {a: 'M5 11h13l2 3.200H4zM7.500 6.500h7.300l1.700 3.500h-9zM2 15.200h20l-1.500 3H4.300z', b: 'M9 2.500h3.200v3H9z', line: [['b', 'M2 21.200c1.700-1.300 3.300-1.300 5 0s3.300 1.300 5 0 3.300-1.300 5 0 3.300 1.300 5 0']]},
  bike: {a: '', b: '', line: [['a', 'M5.700 12.600a4.200 4.200 0 1 0 0 8.400 4.200 4.200 0 0 0 0-8.400M18.300 12.600a4.200 4.200 0 1 0 0 8.400 4.200 4.200 0 0 0 0-8.400'], ['b', 'M5.700 16.800L9.200 9.500h6.300l2.800 7.300M9.200 9.500l3.300 7.300H5.700M12.500 16.800l3-7.300M15.500 9.500l-1-4h2.700'], ['a', 'M7.300 7h3.400']]},
  walk: {a: 'M8 2.500c2.300 0 3.700 1.900 3.700 4.600 0 2-.7 3.300-.9 4.900l-5 .5C5.300 10.600 4 9 4 6.800 4 4.200 5.700 2.500 8 2.500zM6 13.700l4.700-.5c.2 2.300-.4 3.800-2 4-1.700.2-2.500-1.200-2.700-3.500z', b: 'M16 6.500c2.300 0 4 1.700 4 4.300 0 2.200-1.300 3.800-1.800 5.700l-5-.5c-.2-1.600-.9-2.900-.9-4.900 0-2.700 1.400-4.600 3.700-4.600zM18 17.700c-.2 2.300-1 3.700-2.700 3.500-1.600-.2-2.200-1.700-2-4z'},
};
const iconSvg = w => { const i = ICONS[w]; return `<svg class="way" viewBox="0 0 24 24" aria-hidden="true"><g${i.turn ? ` transform="rotate(${i.turn} 12 12)"` : ''}>${i.a ? `<path class="a" fill-rule="evenodd" d="${i.a}"/>` : ''}${i.b ? `<path class="b" d="${i.b}"/>` : ''}${(i.line || []).map(([c, d]) => `<path class="l${c}" d="${d}"/>`).join('')}</g></svg>` };
function drawIcon(x, w, X, Y, size, a, b) { const i = ICONS[w], z = size / 24; x.save(); x.translate(X, Y); x.scale(z, z); if (i.turn) x.rotate(i.turn * RAD); x.translate(-12, -12); x.lineWidth = 2; x.lineCap = x.lineJoin = 'round'; if (i.a) { x.fillStyle = a; x.fill(new Path2D(i.a), 'evenodd') } if (i.b) { x.fillStyle = b; x.fill(new Path2D(i.b)) } for (const [c, d] of i.line || []) { x.strokeStyle = c === 'a' ? a : b; x.stroke(new Path2D(d)) } x.restore() }
// The scalloped seal the app's badges use
function seal(x, X, Y, r, col, edge) { x.beginPath(); const n = 16; for (let i = 0; i < n * 8; i++) { const t = i / n / 4 * Math.PI, k = r * (1 + .055 * Math.cos(t * n)); i ? x.lineTo(X + Math.cos(t) * k, Y + Math.sin(t) * k) : x.moveTo(X + k, Y) } x.closePath(); if (edge) { x.lineWidth = r * .2; x.lineJoin = 'round'; x.strokeStyle = edge; x.stroke() } x.fillStyle = col; x.fill() }
const LIGHT = unit([.35, -.45, .85]);
let pad = null;
// The vehicles and small details take the colour of the route. White would not show on their white, so there it is grey. [details, words on white]
const TONES = {'#ff5436': ['#ff5436', '#c93a1f'], '#ffc93c': ['#ffc93c', '#8a6400'], '#5fe0c8': ['#3fc9b0', '#0a7a68'], '#ffffff': ['#93b0b3', '#3f5c60']}; let accent = '#ff5436';
// show: 0 to 1, fades and grows the whole vehicle as one piece. lift: 0 on the ground, 1 at full height
function vehicle(x, c, mode, v, ahead, show, lift = 1) {
  if (!seen(c, v) || show < .01) return; const px = Math.min(c.W, c.H) / 1080, [X, Y, z] = project(c, v); if (X < -200 || Y < -200 || X > c.W + 200 || Y > c.H + 200) return;
  if (show < .995) { const R = Math.ceil(170 * px); pad ??= document.createElement('canvas'); if (pad.width !== 2 * R) pad.width = pad.height = 2 * R; const p = pad.getContext('2d'); p.setTransform(1, 0, 0, 1, 0, 0); p.clearRect(0, 0, 2 * R, 2 * R); p.translate(R - X, R - Y); vehicle(p, c, mode, v, ahead, 1, lift); const k = mix(.72, 1, show); x.save(); x.globalAlpha = show; x.drawImage(pad, X - R * k, Y - R * k, 2 * R * k, 2 * R * k); return x.restore() }
  const m = MODEL[mode];
  if (!m) { const r = 31 * px; x.save(); x.shadowColor = 'rgba(0,16,20,.4)'; x.shadowBlur = 12 * px; seal(x, X, Y, r, '#fff', '#fff'); x.shadowColor = 'transparent'; drawIcon(x, mode, X, Y, 42 * px, '#0a5f68', accent); return x.restore() }
  const s = m.size * px * z / c.S, up = v, f0 = add(ahead, up, -dot(ahead, up)); if (!(Math.hypot(...f0) > 1e-9)) return; const f = unit(f0), r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]], high = m.up * lift;
  const spot = p => add(add(add(v, f, p[0] * s), r, p[1] * s), up, (high + p[2]) * s), flat = p => project(c, add(add(add(v, f, p[0] * s), r, p[1] * s), up, .001 * s)), path = (g, ps) => { ps.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath() };
  x.save(); x.lineJoin = 'round'; x.fillStyle = 'rgba(0,16,20,.3)'; x.beginPath();
  if (m.up) for (const g of m.faces) { let q = g.p.map(p => flat([p[0] - .14 * lift, p[1] + .12 * lift])); if (q.reduce((t, a, i) => { const b = q[(i + 1) % q.length]; return t + a[0] * b[1] - b[0] * a[1] }, 0) < 0) q = q.reverse(); path(x, q) }
  else { const [a, b, w] = m.wide; path(x, [[a - .12, -w - .1], [b + .12, -w - .1], [b + .12, w + .2], [a - .12, w + .2]].map(flat)) }
  x.fill();
  const shown = m.faces.map(g => {
    const [a, b, d] = g.p, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], h = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = unit([e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]]), k = g.p.length, o = spot([0, 1, 2].map(i => g.p.reduce((t, p) => t + p[i], 0) / k)), N = add(add(add([0, 0, 0], f, n[0]), r, n[1]), up, n[2]), to = [c.C[0] - o[0], c.C[1] - o[1], c.C[2] - o[2]];
    return {g, z: Math.hypot(...to), on: g.two || dot(N, to) > 0, l: .74 + .26 * clamp(dot(n, LIGHT) * .7 + .55, 0, 1), q: g.p.map(p => project(c, spot(p)))};
  }).filter(g => g.on).sort((a, b) => b.z - a.z);
  // The white edge of a sticker, then the vehicle on it
  x.beginPath(); for (const g of shown) path(x, g.q); x.strokeStyle = '#fff'; x.lineWidth = 7 * px; x.stroke(); x.lineWidth = .6 * px;
  const paint = (g, l, q) => { x.fillStyle = x.strokeStyle = tint(g.c === CORAL ? accent : g.c, l); x.beginPath(); path(x, q); x.fill(); x.stroke(); g.on.forEach(o => paint(o, l, o.p.map(p => project(c, spot(p))))) };
  shown.forEach(({g, l, q}) => paint(g, l, q)); x.restore();
}
const tint = (h, l) => `rgb(${[1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * l)).join()})`;

// The whole trip at once: photos as circles, how you travelled along the way
// A long line next to a camera close to the ground has points behind the camera, or very far outside the picture. Each piece is cut to the part in front and nearby
function trail(x, c, W, H, r, to) {
  const o = on(r, to), near = c.d * .05, w0 = -6 * W, w1 = 7 * W, h0 = -6 * W, h1 = H + 6 * W; let a = null, pen = false;
  const step = v => {
    let b = seen(c, v) ? v : null; const was = a; if (b && c.mo) { b = bend(c, v); b.l = turnOf(Math.atan2(-v[2], v[0]) - c.L0); if (was && Math.abs(b.l - was.l) > Math.PI) { a = b; pen = false; return } } a = b; if (!b || !was) { pen = false; return } let p = was, q = b; const depth = v => dot([v[0] - c.C[0], v[1] - c.C[1], v[2] - c.C[2]], c.F), zp = depth(p), zq = depth(q); if (zp < near && zq < near) { pen = false; return }
    const at = t => [0, 1, 2].map(i => mix(was[i], b[i], t)); let whole = true; if (zp < near) { p = at((near - zp) / (zq - zp)); pen = false } else if (zq < near) { q = at((near - zp) / (zq - zp)); whole = false }
    const [X0, Y0] = put2d(c, p), [X1, Y1] = put2d(c, q), dx = X1 - X0, dy = Y1 - Y0; let t0 = 0, t1 = 1;
    for (const [d, s] of [[-dx, X0 - w0], [dx, w1 - X0], [-dy, Y0 - h0], [dy, h1 - Y0]]) { if (!d) { if (s < 0) t1 = -1 } else if (d < 0) t0 = Math.max(t0, s / d); else t1 = Math.min(t1, s / d) }
    if (t0 >= t1) { pen = false; return } if (!pen || t0 > 0) x.moveTo(X0 + dx * t0, Y0 + dy * t0); x.lineTo(X0 + dx * t1, Y0 + dy * t1); pen = whole && t1 === 1;
  };
  for (let i = 0; i <= o.i; i++) step(r.p[i]); step(o.v);
}
// The route is drawn like one on a printed map: a colour with a white edge
const rim = line => line.toLowerCase() === '#ffffff' ? '#0a5f68' : '#fff';
function stroke(x, q, line) { x.lineJoin = x.lineCap = 'round'; x.strokeStyle = 'rgba(0,16,20,.28)'; x.lineWidth = 19 * q; x.stroke(); x.strokeStyle = rim(line); x.lineWidth = 14 * q; x.stroke(); x.strokeStyle = line; x.lineWidth = 7.5 * q; x.stroke() }
function dotAt(x, a, b, r, w, line) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = line; x.fill(); x.lineWidth = w; x.strokeStyle = rim(line); x.stroke() }
function marks(x, c, {S, legs, thumbs, line, q, W, H}) {
  const hits = [], big = [], at = S.map(s => { if (!seen(c, s.v)) return null; const [a, b] = project(c, s.v); return a > -60 * q && b > -60 * q && a < W + 60 * q && b < H + 60 * q ? [a, b] : null });
  S.forEach((s, j) => { const p = at[j], t = s.pics?.length && thumbs.get(s.pics[0]); if (p && t && big.every(o => Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) > 58 * q)) big.push({j, p, t}) });
  at.forEach((p, j) => { if (p) { dotAt(x, ...p, 11 * q, 4 * q, line); hits.push([j, ...p, 24 * q]) } });
  legs.forEach((l, j) => { const m = on(l, l.km / 2).v; if (!at[j] || !at[j + 1] || !seen(c, m)) return; const [a, b] = project(c, m), far = Math.hypot(at[j][0] - at[j + 1][0], at[j][1] - at[j + 1][1]); if (far < 120 * q || big.some(o => Math.hypot(o.p[0] - a, o.p[1] - b) < 72 * q)) return;
    x.save(); x.shadowColor = 'rgba(0,16,20,.4)'; x.shadowBlur = 10 * q; seal(x, a, b, 29 * q, '#fff'); x.restore(); drawIcon(x, S[j + 1].by, a, b, 37 * q, '#0a5f68', accent) });
  for (const {j, p: [a, b], t} of big.reverse()) { const r = 43 * q; x.save(); x.translate(a, b); x.rotate((j % 2 ? 1 : -1) * .06); print(x, t, 2 * r, 2 * r, 6 * q, 14 * q); x.restore(); hits.unshift([j, a, b, r]) }
  return hits;
}
// A photo as a paper print with a white edge, around the middle of the picture
function print(x, pic, w, h, edge, blur) { x.shadowColor = 'rgba(0,16,20,.5)'; x.shadowBlur = blur; x.shadowOffsetY = blur * .3; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, edge * .7); x.fill(); x.shadowColor = 'transparent'; x.shadowBlur = x.shadowOffsetY = 0; x.imageSmoothingQuality = 'high'; x.drawImage(pic, edge - w / 2, edge - h / 2, w - 2 * edge, h - 2 * edge) }
// A view that takes in every stop: [middle, width in earth radii, how far down]
function fit(S, legs, W, H, [x0, y0, x1, y1]) {
  const all = [...S.map(s => s.v), ...legs.flatMap(l => l.p.filter((_, i) => i % 8 === 0))], y = (y0 + y1) / 2; let at = unit(all.reduce((a, v) => add(a, v, 1), [0, 0, 0]));
  if (Math.min(...all.map(v => dot(at, v))) < .4) { // too far apart, so the side of the world with the most stops
    let best = -1; for (let l = -180; l < 180; l += 10) for (const p of [-35, -18, 0, 15, 28, 38]) { const v = vec([l, p]), n = S.reduce((t, s) => t + Math.max(0, dot(v, s.v)) ** .7, 0); if (n > best + .001) { best = n; at = v } } return [at, 11800 / KM, y];
  }
  const good = w => { const c = camera(at, w, y, W, H); return all.every(v => { if (!seen(c, v)) return false; const [a, b] = project(c, v); return a > x0 * W && a < x1 * W && b > y0 * H && b < y1 * H }) };
  let w = 0; for (let turn = 0; turn < 4; turn++) {
    let lo = 7 / KM, hi = 11800 / KM; for (let i = 0; i < 18; i++) { const m = Math.sqrt(lo * hi); good(m) ? hi = m : lo = m } w = hi;
    const c = camera(at, w, y, W, H), ps = all.filter(v => seen(c, v)).map(v => project(c, v)); if (!ps.length) break; const X = ps.map(p => p[0]), Y = ps.map(p => p[1]), g = pickAt(c, (Math.min(...X) + Math.max(...X)) / 2 + (.5 - (x0 + x1) / 2) * W, (Math.min(...Y) + Math.max(...Y)) / 2); if (g) at = vec(g);
  }
  return [at, w, y];
}
// The same on a flat map: the stops and every bend of the route, with the seam of the map in the widest gap between them
function fitFlat(S, legs, W, H, [x0, y0, x1, y1]) {
  const all = [...S.map(s => s.v), ...legs.flatMap(l => l.p)].map(v => [Math.atan2(-v[2], v[0]), mer(clamp(v[1], -.97, .97))]), L = all.map(p => p[0]).sort((a, b) => a - b), M = Math.min(W, H);
  let gap = L[0] + 2 * Math.PI - L[L.length - 1], from = L[0]; for (let i = 1; i < L.length; i++) if (L[i] - L[i - 1] > gap) { gap = L[i] - L[i - 1]; from = L[i] }
  const m = all.map(p => p[1]), a = Math.min(...m), b = Math.max(...m), wide = 2 * Math.PI - gap, at = vec([(from + wide / 2) / RAD, Math.asin(Math.tanh((a + b) / 2)) / RAD]), k = Math.hypot(at[0], at[2]);
  return [at, clamp(M * k * Math.max(wide / (x1 - x0) / W, (b - a) / (y1 - y0) / H), 7 / KM, Math.max(2 * Math.PI * k * M / W, M * k * (b - a) / (y1 - y0) / H)), (y0 + y1) / 2];
}
// Turns the globe under a finger or mouse
function Board(cv, paint) {
  const x = cv.getContext('2d', {alpha: false}), pts = new Map(); let queued = false, moved = 0, wide = 0; const me = {at: [1, 0, 0], w: 1, fy: .5, min: 14 / KM, max: 13000 / KM};
  const xy = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * cv.width / b.width, (e.clientY - b.top) * cv.height / b.height] };
  me.cam = () => camera(me.at, me.w, me.fy, cv.width, cv.height); me.draw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (cv.isConnected && cv.clientWidth) paint(x, me.cam()) }) };
  me.size = () => { const k = Math.min(devicePixelRatio || 1, 2.6), w = Math.round(cv.clientWidth * k), h = Math.round(cv.clientHeight * k); if (w && h && (w !== cv.width || h !== cv.height)) { cv.width = w; cv.height = h; return true } return false };
  me.zoom = f => { me.w = clamp(me.w * f, me.min, me.max); me.moved?.(); me.draw() };
  const turn = (p, q) => { const c = me.cam(), a = pickAt(c, ...p), b = pickAt(c, ...q); if (!a || !b) return; const [l, f] = geo(me.at); let d = a[0] - b[0]; if (d > 180) d -= 360; if (d < -180) d += 360; me.at = vec([l + clamp(d, -40, 40), clamp(f + a[1] - b[1], -84, 84)]); me.moved?.() };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, xy(e)); wide = 0 });
  cv.addEventListener('pointermove', e => { const o = pts.get(e.pointerId); if (!o) return; const q = xy(e); pts.set(e.pointerId, q); moved += Math.hypot(q[0] - o[0], q[1] - o[1]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (wide) me.zoom(wide / d); wide = d; moved = 99 } else if (moved > 8) turn(o, q); me.draw() });
  const up = e => { pts.delete(e.pointerId); wide = 0 }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('click', e => { if (moved > 8) return; me.tap?.(pickAt(me.cam(), ...xy(e))) });
  cv.addEventListener('wheel', e => { e.preventDefault(); me.zoom(Math.exp(e.deltaY * .0015)) }, {passive: false});
  new ResizeObserver(() => { if (me.size()) me.draw() }).observe(cv);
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
// Seconds at 1x for a leg that crosses the picture once. Planes are quickest, then trains, then cars, and boats take their time
const GAIT = {plane: 1, train: 1.25, car: 1.5, bus: 1.6, bike: 1.8, walk: 1.9, boat: 2.1};
const seconds = (l, by) => GAIT[by] * clamp(l.km / cruise(l), .45, 2.2) ** .6 * (1 + .07 * Math.log(1 + l.km / 300)), cruise = l => clamp(l.direct * .95, 75, 8200);
const fmt = n => Math.round(n).toLocaleString('en');
async function make({trip, globe, flags, borders, photo, names, stamps = new Map(), home = '', line = '#ff5436', wide: lying = false}) {
  const S = trip.stops.map(s => ({...s, v: vec(s.ll)})), legs = []; for (let i = 1; i < S.length; i++) { legs.push(await route(S[i - 1].ll, S[i].ll, S[i].by)); await nap() }
  const k = .5, total = legs.reduce((s, l) => s + l.km, 0), pages = S.map(s => { const o = []; for (let i = 0; i < (s.pics || []).length; i += 4) o.push(s.pics.slice(i, i + 4)); return o });
  // How close the camera goes. Decided by the map that was asked for, never by how the connection is doing right now
  // A trip within one area, such as a day of island hopping, is shown from much closer than one across countries
  const span = Math.max(...S.map(a => Math.max(...S.map(b => km(a.v, b.v))))), plain = !globe.sharp || globe.plain, far = clamp(span * 1.7, 16, 240), tight = (plain ? Math.min(42, far) : clamp(span * .4, 6, 42)) / 42; // the standard map is soft up close, but a small trip still has to fill the picture
  const floor = i => S[i].ll[1] < -60 || S[i].ll[1] > NORTH || plain ? far : 42 * tight, mid = l => Math.max(cruise(l) > 75 ? cruise(l) : 0, clamp(l.direct * 1.3, 75 * tight, 75)), rest = w => plain || w < 235 || w > 355 ? w : w < 290 ? 235 : 355, wide = i => rest(clamp(.5 * Math.min(...[legs[i - 1], legs[i]].filter(Boolean).map(l => l.direct), 2400), floor(i), 620)), cut = []; let t = 0;
  // The first arrival in each country away from home gets that country's stamp
  const met = new Set([home, names.id(S[0]?.c)]); S.forEach((s, i) => { const id = names.id(s.c); if (i && id && !met.has(id) && stamps.get(id) && !pages[i].length) s.stamp = stamps.get(id); met.add(id) });
  S.forEach((s, i) => {
    const show = pages[i].map(p => (1.25 + .5 * p.length) * k); s.t0 = t; t += (i ? .35 : 1.9) * k; s.pages = show.map((d, j) => { const p = {t0: t, t1: t += d, ids: pages[i][j]}; return p }); t += (show.length ? .25 : i ? s.stamp ? 1.9 : 1.15 : .5) * k; s.t1 = t;
    cut.push({stop: i, t0: s.t0, t1: t}); if (legs[i]) { cut.push({leg: i, t0: t, t1: t += seconds(legs[i], S[i + 1].by)}) }
  });
  const logo = await (icon ??= fetch('globe/logo.webp').then(async r => r.ok ? createImageBitmap(await r.blob()) : null).catch(() => icon = null));
  // The ending, always at 1x: the camera pulls back until the earth is a ball, the ball opens into a flat map, and the camera lands on the route.
  // A long trip ends with continents in view and a day among islands close above them
  const outro = lying ? fitFlat(S, legs, 1920, 1080, [.1, .28, .9, .64]) : fitFlat(S, legs, 1080, 1920, [.12, .2, .88, .7]), ball = 11000 / KM, last = wide(S.length - 1) / KM;
  const up = .9 + .11 * Math.max(0, Math.log(ball / last)), opens = up - .15, flat = opens + 1.15, down = opens + .6, lands = down + .8 + .13 * Math.abs(Math.log(ball / outro[1])), end = t, length = t + lands + 2.4, frames = Math.ceil(length * FPS);
  const been = [...new Set(S.map(s => names.id(s.c)).filter(Boolean))];
  // Where the camera is at each frame, then smoothed so nothing jerks
  const P = [[], [], []], Z = [], Y = [];
  for (let n = 0, c = 0; n < frames; n++) {
    const now = n / FPS; while (c < cut.length - 1 && now >= cut[c].t1) c++; const e = cut[c]; let v, w, y = .5;
    if (now >= end) { const s = now - end; v = slerp(S[S.length - 1].v, outro[0], ease((s - up * .35) / (up * .8))); w = KM * Math.exp(s < down ? mix(Math.log(last * .9), Math.log(ball), ease(s / up)) : mix(Math.log(ball), Math.log(outro[1]), ease((s - down) / (lands - down)))); y = mix(.5, outro[2], ease((s - opens) / 1)) }
    else if (e.stop !== undefined) { const s = S[e.stop], q = (now - e.t0) / (e.t1 - e.t0); v = s.v; w = wide(e.stop) * mix(1.06, .9, q); if (!e.stop) w *= Math.max(2.6, 70 / w) ** (1 - ease(now / (1.7 * k))); if (s.pages.some(p => now > p.t0 - 1 && now < p.t1 + .3)) y = .27 }
    else { const l = legs[e.leg], u = (now - e.t0) / (e.t1 - e.t0), a = Math.log(wide(e.leg) * .9), b = Math.log(wide(e.leg + 1) * 1.06), m = Math.max(a, b, Math.log(Math.max(mid(l), floor(e.leg), floor(e.leg + 1)))); if (u > .7 && S[e.leg + 1].pages.length) y = .27; v = on(l, l.km * go(u)).v; w = Math.exp(u < .5 ? mix(a, m, ease(u / .4)) : mix(m, b, ease((u - .55) / .45))) }
    for (let i = 0; i < 3; i++) P[i].push(v[i]); Z.push(Math.log(w / KM)); Y.push(y);
  }
  const smooth = (a, r) => { for (let pass = 0; pass < 2; pass++) { const s = [0]; a.forEach((v, i) => s.push(s[i] + v)); a = a.map((_, i) => { const h = Math.min(r, i, a.length - 1 - i); return (s[i + h + 1] - s[i - h]) / (2 * h + 1) }) } return a };
  const X3 = P.map(a => smooth(a, 5));
  // On a long flight the smooth camera falls behind, so it stays far enough out to keep the plane well inside the picture
  for (let n = 0; n < frames; n++) { const lag = km(unit(X3.map(a => a[n])), P.map(a => a[n])); if (lag > 1 && n < end * FPS) Z[n] = Math.max(Z[n], Math.log(Math.min(lag / .14, 9000) / KM)) }
  const Zs = smooth(Z, 9), Ys = smooth(Y, 7);
  // Between two frames the camera is in between too, so every speed is smooth
  // Landing in another country lights it up in white, and it stays lit until the trip leaves it
  const col = [1, 3, 5].map(i => parseInt(line.slice(i, i + 2), 16) / 255), white = [1, 1, 1], entered = S.flatMap((s, i) => { const id = names.id(s.c); return i && id && id !== names.id(S[i - 1].c) ? [{id, t: s.t0, i}] : [] });
  entered.forEach(e => { let j = e.i; while (j + 1 < S.length && names.id(S[j + 1].c) === e.id) j++; e.out = j + 1 < S.length ? S[j].t1 + .25 * (cut.find(c => c.leg === j)?.t1 - S[j].t1 || 0) : end });
  const tintAt = now => { const e = entered.find(e => now > e.t - .3 && now < e.out + .35); return e && {id: e.id, col: white, a: .3 * ease((now - e.t + .3) / .3) * (1 - ease((now - e.out) / .35))} };
  // The flat map fades out towards the poles, further out when the route goes there
  const pole = [1, -1].map((d, i) => Math.max([.93, .86][i], Math.min(.995, Math.max(...S.map(s => d * s.v[1])) + .06)));
  const view = (now, W, H) => { const f = clamp(now * FPS, 0, frames - 1), n = Math.floor(f), m = Math.min(n + 1, frames - 1), at = a => mix(a[n], a[m], f - n); const mo = ease((now - end - opens) / (flat - opens)); return Object.assign(camera(unit(X3.map(at)), Math.exp(at(Zs)), at(Ys), W, H, mo, 1 - ease((now - end - opens * .6) / (flat - opens * .6))), {pole}) };
  // Only the photos needed soon are kept open
  const open = new Map(); let near = false;
  const shots = async now => {
    const want = new Set(S.flatMap(s => s.pages.filter(p => p.t0 < now + 4 && p.t1 > now - 1).flatMap(p => p.ids)));
    for (const [id, p] of open) if (!want.has(id)) { open.delete(id); p.then(b => b?.close?.()) }
    await Promise.all([...want].map(async id => { if (!open.has(id)) { const p = photo(id).catch(() => null); open.set(id, p); p.then(b => p.pic = b) } await open.get(id) }));
  };

  // Where each name goes on the closing map: beside its dot, clear of the other names, the dots and the words above and below. The first and last stop choose first
  let placed = null;
  const labels = (x, W, H) => {
    if (placed?.W === W) return placed.list; const q = Math.min(W, H) / 1080, c = view(length, W, H), tall = H > W, had = new Set(), list = [], box = [], z = 34 * q, at = S.map(s => project(c, s.v)), n = S.length;
    const order = [n - 1, 0, ...S.keys()].filter(j => { const k = S[j].name + S[j].ll.map(v => v.toFixed(1)); return !had.has(k) && had.add(k) }), dots = at.map(([a, b]) => [a - 12 * q, b - 12 * q, a + 12 * q, b + 12 * q]); x.font = `700 ${z}px Overpass, "Segoe UI", sans-serif`;
    for (const j of order) {
      let t = S[j].name; while (x.measureText(t).width > 420 * q && t.length > 8) t = t.slice(0, -2).trim() + '…'; const w = x.measureText(t).width, [a, b] = at[j];
      for (const [dx, dy] of [[-w / 2, -24 * q], [-w / 2, 24 * q + z * .78], [22 * q, z * .35], [-w - 22 * q, z * .35], [10 * q, -22 * q], [-w - 10 * q, -22 * q], [10 * q, 22 * q + z * .78], [-w - 10 * q, 22 * q + z * .78]]) {
        const r = [a + dx - 6 * q, b + dy - z * .8, a + dx + w + 6 * q, b + dy + z * .25], hit = o => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1];
        if (r[0] < 20 * q || r[2] > W - 20 * q || r[1] < H * (tall ? .13 : .18) || r[3] > H * (tall ? .775 : .71) || box.some(hit) || dots.some(hit)) continue; box.push(r); list.push({j, t, dx, dy}); break;
      }
    }
    placed = {W, list}; return list;
  };

  // under: the globe is its own canvas below this one, so only the drawings go here
  function draw(x, now, W, H, under) {
    now = clamp(now, 0, length); const c = view(now, W, H), q = Math.min(W, H) / 1080, tall = H >= W, i = cut.findIndex(e => now < e.t1), e = cut[i < 0 ? cut.length - 1 : i], done = now >= end, leg = e.leg, u = leg === undefined ? 1 : (now - e.t0) / (e.t1 - e.t0), here = leg === undefined ? e.stop : u > .5 ? leg + 1 : leg, calm = done ? 0 : 1;
    const away = clamp((Math.log(c.w * KM) - 6.2) / 2, 0, 1), edge = borders(names.id(S[here].c), globe), lines = clamp((c.w * KM - 45) / 90, 0, 1); // drawn too roughly to be seen from close
    accent = TONES[line]?.[0] || line; const ids = done ? been.filter(id => borders(id, globe)) : [], all = ids.length && globe.join(ids), lit = ease((now - end - opens) / .8) * clamp((c.w * KM - 150) / 1200, 0, 1), tint = all ? {id: all, col, a: .42 * lit} : tintAt(now); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; const map = globe.draw(c, [['all', mix(.3, .2, away) * lines, q > .65], ...(all ? [[all, .8 * lit, q > .65]] : []), ...(edge ? [[edge, .85 * lines * calm * ease(leg === undefined ? 1 : Math.abs(u - .5) * 4) * clamp((c.w * KM - 280) / 700, .75, 1), q > .65]] : [])], undefined, tint && (all || borders(tint.id, globe)) ? tint : null); under ? x.clearRect(0, 0, W, H) : x.drawImage(map, 0, 0); if (globe.close2) near = true;
    const reach = leg === undefined ? e.stop : leg, run = leg === undefined ? 0 : legs[leg].km * go(u);
    // The way ahead as small white dots
    if (leg !== undefined) { const f = ease((now - e.t0) / .25) * ease((e.t1 - now) / .25); if (f > .01) { x.save(); x.beginPath(); trail(x, c, W, H, legs[leg], legs[leg].km); x.setLineDash([.1, 19 * q]); x.lineCap = 'round'; x.lineWidth = 7 * q; x.globalAlpha = .85 * f; x.strokeStyle = '#fff'; x.stroke(); x.restore() } }
    x.beginPath(); for (let j = 0; j < (done ? legs.length : reach); j++) trail(x, c, W, H, legs[j], legs[j].km); if (leg !== undefined) trail(x, c, W, H, legs[leg], run); stroke(x, q, line);
    // Stops
    S.forEach((s, j) => {
      const next = leg !== undefined && j === leg + 1 && u > .4, on = done || j <= reach; if (!on && !next || !seen(c, s.v)) return;
      const [a, b] = project(c, s.v), arrived = now - s.t0, big = j === here && !done; if (a < -50 || b < -50 || a > W + 50 || b > H + 50) return;
      const pop = big && j && arrived > 0 ? 1 + .5 * Math.sin(clamp(arrived / .3, 0, 1) * Math.PI) : 1;
      x.globalAlpha = next && !on ? ease((u - .4) * 6) : 1; dotAt(x, a, b, (big ? 13 : 9) * q * pop, (big ? 6 : 4) * q, line); x.globalAlpha = 1;
    });
    if (leg !== undefined) { const r = legs[leg], h = Math.min(Math.max(c.w * KM * .02, .3), r.km / 4), a = on(r, run - h).v, b = on(r, run + h).v; const since = now - e.t0, left = e.t1 - now, by = S[leg + 1].by; vehicle(x, c, by, on(r, run).v, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ease(since / .24) * ease(left / .24), ease(since / .55) * ease(left / .55)) }
    // Names
const plate = (j, alpha) => {
      const s = S[j]; if (alpha < .01 || !seen(c, s.v)) return; const [a, b] = project(c, s.v), land = names.name(s.c), only = !land || land === s.name, F = (n, w) => x.font = `${w} ${n}px Overpass, "Segoe UI", sans-serif`; x.save(); x.globalAlpha = alpha; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
      // A paper ticket: the place on top, then the flag, country and distance under a tear line
      let z = 50 * q; F(z, 800); let tw = x.measureText(s.name).width; const most = 860 * q; if (tw > most) { z *= most / tw; F(z, 800); tw = most }
      const pic = flags.get(names.id(s.c)), got = j ? Units.far(legs[j - 1].km, fmt) : '', fw = pic ? 48 * q : 0, g = 14 * q; F(32 * q, 600); const cw = only ? 0 : x.measureText(land).width, kw = got ? x.measureText(got).width : 0, row = [fw, cw, kw].filter(Boolean), low = row.reduce((t, w) => t + w, 0) + g * (row.length - 1) + (kw && (fw || cw) ? 18 * q : 0);
      const bw = Math.max(tw, low) + 64 * q, top = 78 * q, bh = row.length ? 138 * q : 86 * q, rise = mix(14, 0, alpha) * q, bx = clamp(a - bw / 2, 24 * q, W - bw - 24 * q), by = b - 46 * q - bh + rise, tip = clamp(a, bx + 40 * q, bx + bw - 40 * q), n = 11 * q, rd = 20 * q;
      x.beginPath(); x.moveTo(bx + rd, by); x.arcTo(bx + bw, by, bx + bw, by + rd, rd); if (row.length) { x.lineTo(bx + bw, by + top - n); x.arc(bx + bw, by + top, n, -Math.PI / 2, Math.PI / 2, true) } x.arcTo(bx + bw, by + bh, bx + bw - rd, by + bh, rd); x.lineTo(tip + 15 * q, by + bh); x.lineTo(tip, by + bh + 17 * q); x.lineTo(tip - 15 * q, by + bh); x.arcTo(bx, by + bh, bx, by + bh - rd, rd); if (row.length) { x.lineTo(bx, by + top + n); x.arc(bx, by + top, n, Math.PI / 2, -Math.PI / 2, true) } x.arcTo(bx, by, bx + rd, by, rd); x.closePath();
      x.shadowColor = 'rgba(0,16,20,.45)'; x.shadowBlur = 22 * q; x.shadowOffsetY = 5 * q; x.fillStyle = '#fff'; x.fill(); x.shadowColor = 'transparent'; x.shadowBlur = x.shadowOffsetY = 0; F(z, 800); x.fillStyle = '#0c2b30'; x.fillText(s.name, bx + (bw - tw) / 2, by + 58 * q);
      if (row.length) {
        x.beginPath(); x.setLineDash([7 * q, 8 * q]); x.lineWidth = 2.5 * q; x.strokeStyle = '#c3d6d5'; x.moveTo(bx + 22 * q, by + top); x.lineTo(bx + bw - 22 * q, by + top); x.stroke(); x.setLineDash([]); let X = bx + (bw - low) / 2; const Y = by + 119 * q; F(32 * q, 600);
        if (pic) { x.save(); x.beginPath(); x.roundRect(X, by + 92 * q, fw, 32 * q, 5 * q); x.clip(); x.drawImage(pic, X, by + 92 * q, fw, 32 * q); x.restore(); x.lineWidth = 1.5 * q; x.strokeStyle = 'rgba(12,43,48,.18)'; x.stroke(); X += fw + g }
        if (cw) { x.fillStyle = '#3f5c60'; x.fillText(land, X, Y); X += cw + g } if (kw) { if (fw || cw) { x.beginPath(); x.arc(X + 2 * q, by + 108 * q, 4 * q, 0, 7); x.fillStyle = accent; x.fill(); X += 18 * q } F(32 * q, 800); x.fillStyle = TONES[line]?.[1] || '#c93a1f'; x.fillText(got, X, Y) }
      }
      x.restore();
    };
    if (done) plate(S.length - 1, 1 - ease((now - end) / .4)); else if (leg === undefined) plate(e.stop, 1); else { plate(leg, 1 - ease((now - e.t0) / .22)); plate(leg + 1, ease((now - e.t1 + .42) / .3)) }
    // The country's stamp comes down on arrival
    const st = S[here].stamp, hit = now - S[here].t0 - .1 * k; if (st && !done && hit > 0 && now < S[here].t1 + .25) { const f = ease(hit / .13), w = 372 * q, h = w * st.height / st.width + 28 * q, z = mix(1.9, 1, f); x.save(); x.globalAlpha = f * (1 - ease((now - S[here].t1) / .22)); x.translate(W * .5 + 150 * q, H * .665); x.rotate(-.13); x.scale(z, z); x.shadowColor = 'rgba(0,16,20,.5)'; x.shadowBlur = 26 * q; x.fillStyle = '#fffdf7'; x.beginPath(); x.roundRect(-w / 2 - 14 * q, -h / 2, w + 28 * q, h, 12 * q); x.fill(); x.shadowColor = 'transparent'; x.drawImage(st, -w / 2, -h / 2 + 14 * q, w, h - 28 * q); x.restore() }
    // Photos
    for (const s of S) for (const p of s.pages) {
      if (now < p.t0 || now > p.t1 + .3) continue; const pics = p.ids.map(id => open.get(id)?.pic).filter(Boolean); if (!pics.length) continue;
      const top = H * .27 + 104 * q, m = 40 * q, e = 13 * q, spots = pack(pics.map(b => [b.width, b.height]), W - 2 * m, H - top - 70 * q, 26 * q), out = ease((now - p.t1) / .2);
      pics.forEach((b, j) => { const [X, Y, w, h] = spots[j], a = ease((now - p.t0 - j * .07) / .24), z = mix(1.14, 1, a); if (!a) return; x.save(); x.globalAlpha = a * (1 - out); x.translate(m + X + w / 2, top + Y + h / 2 - mix(30, 0, a) * q); x.rotate(((j + p.ids[0].charCodeAt(p.ids[0].length - 1)) % 2 ? 1 : -1) * mix(.06, .017 + .006 * (j % 3), a)); x.scale(z, z); print(x, b, w, h, e, 30 * q); x.restore() });
    }
    // Opening and closing words, on a soft shade so they can be read over snow
    const shade = (y0, y1, k) => { if (k < .01) return; const g = x.createLinearGradient(0, y0 * H, 0, y1 * H); g.addColorStop(0, 'rgba(3,24,30,.86)'); g.addColorStop(.45, 'rgba(3,24,30,.62)'); g.addColorStop(1, 'rgba(3,24,30,0)'); x.globalAlpha = k; x.fillStyle = g; x.fillRect(0, Math.min(y0, y1) * H, W, Math.abs(y1 - y0) * H); x.globalAlpha = 1 };
    const big = (t, y, z, w = 800, col = '#fff', most = 960) => { x.textAlign = 'center'; x.font = `${w} ${z * q}px Overpass, "Segoe UI", sans-serif`; const wide = x.measureText(t).width, f = Math.min(1, most * q / wide); if (f < 1) x.font = `${w} ${z * q * f}px Overpass, "Segoe UI", sans-serif`; x.shadowColor = 'rgba(0,16,20,.75)'; x.shadowBlur = 22 * q; x.fillStyle = col; x.fillText(t, W / 2, y * H); x.shadowBlur = 0; x.shadowColor = 'transparent' };
    // The app's icon and name side by side, centred together
    const brand = y => { const side = 60 * q, gap = 16 * q; x.font = `800 ${40 * q}px Overpass, "Segoe UI", sans-serif`; const w = x.measureText('My Country Map').width, L = W / 2 - (w + (logo ? side + gap : 0)) / 2; x.shadowColor = 'rgba(0,16,20,.75)'; x.shadowBlur = 22 * q; if (logo) { x.imageSmoothingQuality = 'high'; x.drawImage(logo, L, y * H - 14 * q - side / 2, side, side) } x.textAlign = 'left'; x.fillStyle = '#fff'; x.fillText('My Country Map', L + (logo ? side + gap : 0), y * H); x.textAlign = 'center'; x.shadowBlur = 0; x.shadowColor = 'transparent' };
    // The trip's name with its year on a small coral tag above
    const heads = (y, z) => { if (trip.name) big(trip.name, y, z); if (!trip.y) return; const t = String(trip.y), Z = (trip.name ? 34 : 60) * q, Y = trip.name ? y * H - z * q - 22 * q : y * H; x.font = `800 ${Z}px Overpass, "Segoe UI", sans-serif`; const w = x.measureText(t).width + Z; x.beginPath(); x.roundRect(W / 2 - w / 2, Y - Z * .98, w, Z * 1.36, Z * .3); x.fillStyle = '#ff5436'; x.fill(); x.textAlign = 'center'; x.fillStyle = '#2a0a04'; x.fillText(t, W / 2, Y + Z * .06) };
    // The totals side by side, with a thin line between them
    const totals = (list, y) => { const F = (z, w) => x.font = `${w} ${z * q}px Overpass, "Segoe UI", sans-serif`, W1 = list.map(([n, t]) => { F(88, 800); const a = x.measureText(n).width; F(34, 600); return Math.max(a, x.measureText(t).width) }), g = 76 * q; let X = W / 2 - (W1.reduce((a, b) => a + b, 0) + g * (list.length - 1)) / 2; x.textAlign = 'center'; list.forEach(([n, t], i) => { const m = X + W1[i] / 2; if (i) { x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(X - g / 2 - q, y * H - 70 * q, 2 * q, 118 * q) } F(88, 800); x.fillStyle = '#fff'; x.fillText(n, m, y * H); F(34, 600); x.fillStyle = '#d5e6e6'; x.fillText(t, m, y * H + 48 * q); X += W1[i] + g }) };
    const title = Math.min(ease(now / .4 + .35), 1 - ease((now - 1.5 * k) / .4)); if ((trip.name || trip.y) && title > .01) { shade(0, tall ? .24 : .4, title); x.globalAlpha = title; heads(tall ? .135 : .16, 84); x.globalAlpha = 1 }
    if (done) {
      const f = ease((now - end - flat) / .5), n = been.length, many = (n, t) => [fmt(n), t + (n === 1 ? '' : 's')]; if (f > .01) {
        shade(0, tall ? .22 : .34, f); shade(1, tall ? .66 : .56, f);
        // The names of the places on the flat map, each where it covers no other
        if (now > end + lands - .5) for (const {j, t, dx, dy} of labels(x, W, H)) { const f = ease((now - end - lands + .35 - j / S.length * .5) / .35); if (f < .01) continue; const [a, b] = project(c, S[j].v); x.globalAlpha = f; x.font = `700 ${34 * q}px Overpass, "Segoe UI", sans-serif`; x.textAlign = 'left'; x.lineJoin = 'round'; x.lineWidth = 8 * q; x.strokeStyle = 'rgba(3,24,30,.88)'; x.strokeText(t, a + dx, b + dy); x.fillStyle = '#fff'; x.fillText(t, a + dx, b + dy); x.globalAlpha = 1 }
        x.globalAlpha = f; heads(tall ? .105 : .14, 72); totals([many(S.length, 'stop'), ...(n > 1 && !document.documentElement.classList.contains('nocount') ? [[fmt(n), 'countries']] : []), Units.miles() ? [fmt(total / 1.609), 'miles'] : [fmt(total), 'km']], tall ? .835 : .835); brand(tall ? .92 : .945);
        if (near) { const a = 'Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH', b = '(Contains modified Copernicus Sentinel data 2016 & 2017). NASA Blue Marble.'; if (tall) { big(a, .952, 21, 600, '#d5e6e6'); big(b, .965, 21, 600, '#d5e6e6') } else big(`${a} ${b}`, .982, 18, 600, '#d5e6e6', 1800) } x.globalAlpha = 1
      }
    }
  }
  // The chosen speed is for the journey. The ending keeps its own pace, so it can be read
  const secs = (now, rate) => Math.min(now, end) / rate + Math.max(0, now - end), moment = (s, rate) => Math.min(length, s * rate < end ? s * rate : end + s - end / rate);
  const ready = async (now, W, H) => { await Promise.all([globe.need(view(now, W, H)), shots(now)]) };
  // Fetches what the next moments need, without waiting
  const ahead = (now, W, H, rate = 1) => { shots(now); for (const d of [.4, .9, 1.5, 2.2].map(d => d * Math.max(1, rate * .7))) if (now + d < length) globe.need(view(now + d, W, H)) };
  // Every picture from the internet the video needs, NASA's first: a video can do without the rest
  const wants = async (W, H, rate, stopped) => { const all = new Map(), n = Math.ceil(secs(length, rate) * FPS); if (globe.sharp) for (let i = 0; i < n; i++) { if (i % 12 === 0) { await nap(); if (stopped()) break } for (const [k, u] of globe.far(view(moment(i / FPS, rate), W, H))) all.set(k, u) } return new Map([...all].sort((a, b) => (a[0][0] === 'n') - (b[0][0] === 'n'))) };
  return {length, secs, moment, end, total, legs, stops: S, draw, ready, ahead, wants, plain: globe.plain, small: span < 100, close: () => { for (const p of open.values()) p.then(b => b?.close?.()); open.clear() }};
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
// The best H.264 setting this device can record. After a setting that failed: the best smaller one, or the next at the smallest size
async function recorder(failed, wide = failed?.width > failed?.height) {
  if (!window.VideoEncoder) return null;
  const all = [[1080, 1920, 'avc1.640028', 14e6], [1080, 1920, 'avc1.4d0028', 14e6], [1080, 1920, 'avc1.42e028', 12e6], [720, 1280, 'avc1.4d001f', 7e6], [720, 1280, 'avc1.42e01f', 7e6]], was = failed ? all.findIndex(a => a[2] === failed.codec) : -1;
  for (const [W, H, codec, bitrate] of !failed ? all : Math.min(failed.width, failed.height ?? 1e9) > 720 ? all.slice(3) : was < 0 ? [] : all.slice(was + 1)) {
    const c = {codec, width: wide ? H : W, height: wide ? W : H, bitrate, framerate: FPS, avc: {format: 'avc'}}; try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c } catch {}
  }
  return null;
}
async function record(film, config, {put, progress, stopped, canvas, rate = 1}) {
  const {width: W, height: H} = config, cv = document.createElement('canvas'), x = cv.getContext('2d', {alpha: false}), file = Mp4(W, H, put); cv.width = W; cv.height = H; canvas?.(cv); let wrong = null, writes = file.start();
  const coder = () => Error('coder'), enc = new VideoEncoder({error: () => wrong ??= coder(), output(chunk, meta) { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); writes = writes.then(() => file.add(d, chunk.type === 'key', meta)).catch(e => { wrong ??= e }) }});
  const inTime = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => t = setTimeout(() => no(coder()), ms))]).finally(() => clearTimeout(t)) };
  try {
    try { enc.configure(config) } catch { throw coder() }
    const frames = Math.ceil(film.secs(film.length, rate) * FPS); for (let n = 0; n < frames; n++) {
      if (stopped()) return 0; const now = film.moment(n / FPS, rate); if (n % 10 === 0) film.ahead(now, W, H, rate); await film.ready(now, W, H); film.draw(x, now, W, H);
      const f = new VideoFrame(cv, {timestamp: Math.round(n * 1e6 / FPS), duration: Math.round(1e6 / FPS)}); try { enc.encode(f, {keyFrame: n % 60 === 0}) } catch { wrong ??= coder() } f.close();
      for (const t = Date.now(); enc.encodeQueueSize > 5 && !wrong && !stopped();) { if (Date.now() - t > 20000) throw coder(); await new Promise(r => { enc.addEventListener('dequeue', r, {once: true}); setTimeout(r, 4) }) } if (n % 3 === 0) await nap(); if (wrong) throw wrong; progress((n + 1) / frames);
    }
    try { await inTime(enc.flush(), 30000) } catch (e) { throw wrong ?? coder() } await writes; if (wrong) throw wrong; return await file.end();
  } finally { if (enc.state !== 'closed') enc.close(); await writes.catch(() => {}) } // nothing of this try may land in the next one's file
}
return {Globe, Board, make, route, fit, recorder, record, camera, trail, pickAt, project, MODES, iconSvg, GAIT, wet, vec, geo, km, FPS, setWorld: f => { world = f; chart = null }};
})();
