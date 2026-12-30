// The browser version. The Android app skips all of this.
if (!window.Android) {
  const here = new URL('.', document.currentScript.src), root = new URL('../../../../', here), hosted = here.pathname.endsWith('/app/src/main/assets/');
  const html = document.documentElement, add = (tag, attrs) => document.head.append(Object.assign(document.createElement(tag), attrs));
  html.classList.add('web');
  if (location.protocol === 'http:' && location.hostname.endsWith('mycountrymap.com')) location.protocol = 'https:'; // the two would keep separate maps

  // The page moves to a short address once loaded, so files are found from here
  // The codes change with each file's contents, so an update never mixes old and new data. Filled in by tests/hash.mjs
  const CODES = {'data/countries.json': '5320c263', 'data/world.json': '49f82dcc', 'data/cities.json': '7f779c85', 'data/places.json': 'd0041884', 'data/info.json': '2d4f8cff', 'data/flags.json': '5e779354', 'data/flags-wide.json': 'fcd91fca', 'data/travel.json': '1618f786', 'data/guide.json': '8f3b6a46'};
  const get = window.fetch;
  window.fetch = (u, o) => get(typeof u === 'string' ? new URL(CODES[u] ? `${u}?${CODES[u]}` : u, here) : u, CODES[u] ? o : {cache: 'no-cache', ...o});

  // The browser's Back button closes what is open before it leaves the app. One history entry for each step back.
  let steps = 0, skip = 0;
  const go = n => { skip++; steps = n; history.go(n - (history.state?.steps || 0)) };
  window.onBackSteps = () => {
    const want = window.backSteps();
    if (skip) return;
    if (want < steps) go(want); else while (steps < want) history.pushState({steps: ++steps}, '');
  };
  addEventListener('popstate', e => {
    const at = e.state?.steps || 0; if (skip) { skip--; return window.onBackSteps() }
    let n = steps - at; steps = at; while (n-- > 0) window.appBack();
    if (window.backSteps() < steps) go(window.backSteps());
  });

  // Windows has no flag emoji
  const g = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
  g.font = '20px sans-serif'; g.fillText('\u{1F1EF}\u{1F1F5}', 0, 20);
  const px = g.getImageData(0, 0, 40, 30).data; let colour = false;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] && Math.abs(px[i] - px[i + 1]) > 40) { colour = true; break }
  if (!colour) add('style', {textContent: `@font-face{font-family:Flags;src:url(${new URL('lib/flags.woff2', here)});unicode-range:U+1F1E6-1F1FF,U+1F3F4,U+E0062-E0063,U+E0065,U+E0067,U+E006C,U+E006E,U+E0073-E0074,U+E0077,U+E007F}body{font-family:Flags,Overpass,"Segoe UI",system-ui,sans-serif}`});

  addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-web]').forEach(p => p.textContent = p.dataset.web));
  if (hosted) {
    document.querySelector('meta[name=viewport]').content += ',viewport-fit=cover';
    add('link', {rel: 'manifest', href: new URL('map/app.webmanifest', root)});
    add('link', {rel: 'apple-touch-icon', href: new URL('map/icon-180.png', root)});
    add('link', {rel: 'icon', href: new URL('map/icon-192.png', root)});
    addEventListener('load', () => {
      steps = history.state?.steps || 0; history.replaceState(history.state, '', new URL('map/', root));
      const home = Object.assign(document.createElement('a'), {id: 'site', href: root, ariaLabel: 'My Country Map website', title: 'Website'});
      home.append(Object.assign(new Image(48, 48), {src: new URL('map/icon-192.png', root), alt: ''}));
      document.getElementById('nav').prepend(home);
      navigator.serviceWorker?.register(new URL('sw.js', root)).catch(() => {});
      // On a slow connection the saved copy opens first. Once the new one is ready, switch to it, but never while something is open
      if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', async () => {
        const mine = document.querySelector('script[src*="app.js"]').getAttribute('src'), next = await get(new URL('index.html', here)).then(r => r.text()).catch(() => mine);
        if (next.includes(mine)) return;
        const swap = () => { if (document.hidden || !window.backSteps?.() && !document.activeElement?.matches('input,textarea')) location.reload(); else setTimeout(swap, 5000) };
        swap();
      });
      // On iPhone, an app on the Home Screen keeps its own data, apart from Safari's
      const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
      let seen; try { seen = localStorage.ios } catch {}
      if (iPhone && !navigator.standalone && !seen) {
        const tip = Object.assign(document.createElement('div'), {id: 'ios'});
        tip.innerHTML = '<p><strong>Tip: add this to your Home Screen</strong>It then opens like an app. In Safari, tap Share, then Add to Home Screen. It starts empty there, so move your travels with a backup from Settings.</p><button aria-label="Close this tip">×</button>';
        tip.lastChild.onclick = () => { try { localStorage.ios = '1' } catch {} tip.remove() };
        document.getElementById('hb').before(tip);
      }
    });
  }
}
