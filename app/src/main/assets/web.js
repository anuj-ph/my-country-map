// The browser version. The Android app skips all of this.
if (!window.Android) {
  const here = new URL('.', document.currentScript.src), root = new URL('../../../../', here), hosted = here.pathname.endsWith('/app/src/main/assets/');
  const html = document.documentElement, add = (tag, attrs) => document.head.append(Object.assign(document.createElement(tag), attrs));
  html.classList.add('web');
  if (location.protocol === 'http:' && location.hostname.endsWith('mycountrymap.com')) location.protocol = 'https:'; // the two would keep separate maps

  // The page moves to a short address once loaded, so files are found from here
  const get = window.fetch;
  window.fetch = (u, o) => get(typeof u === 'string' ? new URL(u, here) : u, {cache: 'no-cache', ...o});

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
      history.replaceState(null, '', new URL('map/', root));
      const home = Object.assign(document.createElement('a'), {id: 'site', href: root, ariaLabel: 'My Country Map website', title: 'Website'});
      home.append(Object.assign(new Image(48, 48), {src: new URL('map/icon-192.png', root), alt: ''}));
      document.getElementById('nav').prepend(home);
      navigator.serviceWorker?.register(new URL('sw.js', root)).catch(() => {});
      navigator.storage?.persist?.().catch(() => {});
      // On iPhone, an app on the Home Screen keeps its own data, apart from Safari's
      const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
      let seen; try { seen = localStorage.ios } catch {}
      if (iPhone && !navigator.standalone && !seen) {
        const tip = Object.assign(document.createElement('div'), {id: 'ios', role: 'status'});
        tip.innerHTML = '<p><strong>Add this to your Home Screen first.</strong> In Safari, tap Share, then Add to Home Screen, and open it from there. Travels you add on this page don’t move across.</p><button class="btn alt">Stay here</button>';
        tip.lastChild.onclick = () => { try { localStorage.ios = '1' } catch {} tip.remove() };
        document.body.append(tip);
      }
    });
  }
}
