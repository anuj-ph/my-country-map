// The website's guide, privacy and licences pages, made from the same files the app and GitHub use
const xml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const slug = s => s.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
const inline = s => xml(s).replace(/ · /g, ', ').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/\[(.+?)\]\((.+?)\)/g, (_, t, u) => `<a href="${u}">${t}</a>`);

function body(md) {
  return md.trim().split(/\n{2,}/).map(part => {
    if (part.startsWith('<img ')) { const [, src, alt] = part.match(/src="(.+?)".*alt="(.+?)"/); return `<img src="${src}" width="280" height="560" loading="lazy" alt="${alt}">` }
    const head = part.match(/^(#+) (.+)$/); if (head) return `<h${head[1].length} id="${slug(head[2])}">${inline(head[2])}</h${head[1].length}>`;
    const lines = part.split('\n'); if (/^1\. /.test(part)) return `<ol>\n${lines.map(l => `<li>${inline(l.replace(/^\d+\. /, ''))}</li>`).join('\n')}\n</ol>`;
    if (/^- /.test(part)) return `<ul>\n${lines.map(l => `<li>${inline(l.slice(2))}</li>`).join('\n')}\n</ul>`;
    return `<p>${inline(lines.join(' '))}</p>`;
  }).join('\n');
}
const foot = up => `<footer>
  <a href="${up}guide/">How to use the app</a>
  <a href="${up}docs/#report">Report a problem</a>
  <a href="${up}privacy/">Privacy policy</a>
  <a href="${up}licences/">Licences</a>
</footer>`;
const page = (path, title, about, inner, up = '../', kind = 'doc') => `<!DOCTYPE html>
<!-- Made by tests/pages.mjs. Change the source file, then run node tests/hash.mjs -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}: My Country Map</title>
<meta name="description" content="${about}">
<link rel="canonical" href="https://mycountrymap.com/${path}/">
<meta name="theme-color" content="#eef3f2" media="(prefers-color-scheme:light)">
<meta name="theme-color" content="#08191d" media="(prefers-color-scheme:dark)">
<link rel="icon" href="${up}map/icon-192.png">
<link rel="stylesheet" href="${up}site/home.css">
</head>
<body class="${kind}">
<header id="bar">
  <a class="name" href="${up}"><img src="${up}map/icon-192.png" width="40" height="40" alt="">My Country Map</a>
  <a class="open" href="${up}map/">Open web app</a>
</header>
<main id="${path.split('/')[0]}">
${inner}
</main>
${foot(up)}
</body>
</html>
`;
// Links between the guide's files, from the page they end up on
const links = (md, up) => md.replaceAll('(JOIN-THE-TEST.md)', `(${up}docs/)`).replaceAll('(https://mycountrymap.com/', `(${up}`).replaceAll('(../PRIVACY.md)', `(${up}privacy/)`);
// The same guide inside the app: groups of short pages. Links to other pages turn into buttons
export function inApp(...files) {
  const out = []; for (const md of files.filter(Boolean)) for (const part of md.split(/\n(?=## )/).slice(1)) {
    const [head, ...pages] = part.split(/\n(?=### )/);
    out.push({g: head.split('\n')[0].slice(3), p: pages.map(p => { const nl = p.indexOf('\n'), t = p.slice(4, nl); return {t, id: slug(t), h: body(p.slice(nl).replaceAll('(JOIN-THE-TEST.md)', '(https://mycountrymap.com/docs/)').replaceAll('(../PRIVACY.md)', '(app:privacy)'))
      .replace(/<a href="(?:README\.md|TRIPS\.md)?#([\w-]+)">/g, '<a data-gp="$1">').replace(/<a href="TRIPS\.md">/g, '<a data-gp="add-a-trip">').replace(/<a href="README\.md">/g, '<a data-gp="get-the-app">').replace(/<a href="app:(\w+)">/g, '<a data-go="$1">').replace(/<a href="(https:.+?)">/g, '<a data-url="$1">').replace(/<a data-/g, '<button data-').replace(/<\/a>/g, '</button>').replace(/src="images\/(.+?)\.png" width="280" height="560"/g, 'src="guide/$1.webp"')} })});
  } return JSON.stringify(out);
}
// The guide on the website: one page with an index, a search box, and each topic's picture beside its steps
function handbook(...files) {
  const groups = files.flatMap(md => md.split(/\n(?=## )/).slice(1).map(part => { const [head, ...list] = part.split(/\n(?=### )/); return {t: head.split('\n')[0].slice(3), list: list.map(p => { const nl = p.indexOf('\n'), t = p.slice(4, nl);
    return {t, id: slug(t), h: body(links(p.slice(nl), '../')).replace(/<a href="(?:README|TRIPS)\.md#/g, '<a href="#').replace(/<a href="TRIPS\.md"/g, '<a href="#add-a-trip"').replace(/<a href="README\.md"/g, '<a href="#get-the-app"')} })} })), n = groups.reduce((a, g) => a + g.list.length, 0); let i = 0;
  const topic = t => { const pics = [...t.h.matchAll(/<img [^>]+>\n?/g)].map(m => m[0].trim()); return `<article id="${t.id}"${pics.length ? ' class="pic"' : ''}><div><h3><a href="#${t.id}"><span>${++i}</span>${inline(t.t)}</a></h3>\n${t.h.replace(/<img [^>]+>\n?/g, '')}\n</div>${pics.length ? `<figure>${pics.join('')}</figure>` : ''}</article>` };
  return `<div class="top"><h1>How to use My Country Map</h1>
<p>${n} short topics with pictures. The purple numbers in a picture match the steps beside it. The trips shown are made up.</p>
<p>The same guide is in the app and works without internet: go to <strong>Settings &gt; How to use the app</strong>.</p></div>
<div class="book"><nav aria-label="Topics"><input id="find" type="search" placeholder="Search the guide" aria-label="Search the guide" autocomplete="off" hidden>
<details open><summary>All topics</summary>${groups.map(g => `<section><h2><a href="#${slug(g.t)}">${inline(g.t)}</a></h2><ul>${g.list.map(t => `<li><a href="#${t.id}">${inline(t.t)}</a></li>`).join('')}</ul></section>`).join('\n')}</details></nav>
<div class="topics"><p id="none" role="status" hidden>Nothing found. Try another word, such as badge, year or backup.</p>
${groups.map(g => `<section id="${slug(g.t)}"><h2>${inline(g.t)}</h2>\n${g.list.map(topic).join('\n')}\n</section>`).join('\n')}</div></div>
<script>
{
  const all = [...document.querySelectorAll('article')], box = document.getElementById('find'), menu = document.querySelector('.book details'), small = matchMedia('(max-width:900px)'), link = id => document.querySelector('.book nav li a[href="#' + id + '"]');
  const flat = s => s.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/’/g, "'").toLowerCase(), words = new Map(all.map(a => [a, flat(a.textContent + ' ' + [...a.querySelectorAll('img')].map(i => i.alt).join(' '))]));
  box.hidden = false; const fold = () => { menu.open = !small.matches || !!box.value }; fold(); small.addEventListener('change', fold);
  box.oninput = () => { const q = flat(box.value.trim()).split(/\\s+/); let n = 0; for (const a of all) { const on = q.every(w => words.get(a).includes(w)); a.hidden = !on; link(a.id).parentElement.hidden = !on; n += on } for (const s of document.querySelectorAll('.book section')) s.hidden = ![...s.querySelectorAll('article,li')].some(e => !e.hidden && !e.closest('article li,article ul')); document.getElementById('none').hidden = !!n; if (small.matches) menu.open = !!box.value && n > 0 };
  box.onkeydown = e => { if (e.key === 'Escape') { box.value = ''; box.oninput() } };
  document.querySelector('.book').addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; const to = document.getElementById(a.hash.slice(1)); if (to?.hidden || to?.closest('[hidden]')) { box.value = ''; box.oninput() } if (small.matches && a.closest('nav')) menu.open = false });
  // The topic being read is marked in the index
  let now;
  const eye = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { now?.removeAttribute('aria-current'); now = link(e.target.id); now.setAttribute('aria-current', 'true'); if (!small.matches) { const n = document.querySelector('.book nav'), r = now.getBoundingClientRect(), b = n.getBoundingClientRect(); if (r.top < b.top + 60 || r.bottom > b.bottom - 20) n.scrollTop += r.top - b.top - b.height / 2 } } }, {rootMargin: '-15% 0px -75%'}); all.forEach(a => eye.observe(a));
}
</script>`;
}
// The trips guide had its own page before. Old links still land on the right topic
const moved = `<!DOCTYPE html>
<!-- Made by tests/pages.mjs -->
<html lang="en"><head><meta charset="utf-8"><title>Trips and Renders: My Country Map</title><link rel="canonical" href="https://mycountrymap.com/guide/"><meta http-equiv="refresh" content="1;url=../#trips"><script>location.replace('../' + (location.hash || '#trips'))</script></head>
<body><p><a href="../#trips">Trips and Renders are now part of the guide</a></p></body></html>
`;
export function pages({guide, trips, privacy, licences}) {
  return {
    'guide/index.html': page('guide', 'How to use the app', 'Pictures and steps for every part of My Country Map.', handbook(guide, trips), '../', 'doc guide'),
    'guide/trips/index.html': moved,
    'privacy/index.html': page('privacy', 'Privacy policy', 'My Country Map has no accounts, ads or analytics, and never receives your travels.', body(privacy.replace('# Privacy policy for My Country Map', '# Privacy policy'))),
    'licences/index.html': page('licences', 'Licences', 'The software, fonts and data used in My Country Map.', `<h1>Licences</h1>\n<pre>${xml(licences.trim())}</pre>`),
  };
}
