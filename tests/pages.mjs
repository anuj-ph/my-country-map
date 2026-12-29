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
const page = (path, title, about, inner, up = '../') => `<!DOCTYPE html>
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
<body class="doc">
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
export function pages({guide, trips, privacy, licences}) {
  return {
    'guide/index.html': page('guide', 'How to use the app', 'Pictures and steps for every part of My Country Map.', body(links(guide, '../').replaceAll('(TRIPS.md', '(trips/'))),
    'guide/trips/index.html': page('guide/trips', 'Trips and Renders', 'How to add your trips to My Country Map and turn them into videos.', body(links(trips, '../../').replaceAll('(README.md', '(../').replaceAll('src="images/', 'src="../images/')), '../../'),
    'privacy/index.html': page('privacy', 'Privacy policy', 'My Country Map has no accounts, ads or analytics, and never receives your travels.', body(privacy.replace('# Privacy policy for My Country Map', '# Privacy policy'))),
    'licences/index.html': page('licences', 'Licences', 'The software, fonts and data used in My Country Map.', `<h1>Licences</h1>\n<pre>${xml(licences.trim())}</pre>`),
  };
}
