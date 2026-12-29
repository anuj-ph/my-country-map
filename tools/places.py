"""Packs the places a trip can stop at that are not in cities.json: towns, villages, islands, lakes, peaks and sights.

Towns: GeoNames cities500 (CC BY 4.0), from the geonamescache package on PyPI.
Islands, villages, lakes, peaks and regions: OpenStreetMap names (ODbL), from github.com/OSMNames/OSMNames, release v2.0.4, cut down with
  zcat planet-latest_geonames.tsv.gz | awk -f places.awk > osm.tsv
Beaches, waterfalls, castles, ruins, Arctic coasts and the like: GeoNames gazetteer (CC BY 4.0), as world.tsv from gazetteer.py.
Antarctica: SCAR Composite Gazetteer of Antarctica (CC BY 4.0), data/names.csv from github.com/Tristan-Hotham/antarctica-names (CC BY 4.0).
python3 places.py cities500.json osm.tsv world.tsv names.csv ../app/src/main/assets/data out.bin
known.txt: names travellers look for. They come first in the search.
Layout: see read() in atlas.js.
"""
import csv, gzip, json, math, os, re, struct, sys, unicodedata
from collections import defaultdict
import numpy as np
from scipy.spatial import cKDTree

towns, osm, world, south, data, out = sys.argv[1:7]
# The app keeps these apart from the country they are filed under
PARTS = {'IN': ['IN', '_KI'], 'PK': ['PK', '_KP'], 'GB': ['GB', 'XEN', 'XSC', 'XWA', 'XNI'], 'GE': ['GE', 'XAB', 'XSO'], 'CY': ['CY', 'XNC']}
MOST = 700000  # villages with the least to say, and the closest to a bigger place, are left out beyond this
KINDS = ['', 'Island', 'Lake', 'Mountain', 'Volcano', 'Bay', 'Region', 'Desert', 'Point', 'Harbour', 'Channel', 'Glacier', 'Station', 'Place', 'Beach', 'Waterfall', 'Hot spring', 'Cave', 'Canyon', 'Fjord', 'Lagoon', 'Reef', 'Cape', 'Peninsula', 'Pass', 'Park', 'Reserve', 'Castle', 'Fort', 'Palace', 'Ruins', 'Ancient site', 'Historic site', 'Monument', 'Museum', 'Lighthouse', 'Temple', 'Cove', 'Valley', 'River', 'Cliff', 'Hill']
LATIN = re.compile(r"^[A-Za-z\u00c0-\u024f\u1e00-\u1eff'’ʻ‘.,()\-–/& 0-9]+$")
plain = lambda s: re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFD', s.lower().replace('ø', 'o').replace('đ', 'd').replace('ł', 'l').replace('ß', 'ss').replace('æ', 'ae')).encode('ascii', 'ignore').decode())
xyz = lambda a: np.stack([np.cos(np.radians(a[:, 1])) * np.cos(np.radians(a[:, 0])), np.cos(np.radians(a[:, 1])) * np.sin(np.radians(a[:, 0])), np.sin(np.radians(a[:, 1]))], 1) * 6371
AWAY = {'fr': 'GP MQ GF RE YT PM BL MF NC PF WF TF', 'us': 'PR VI GU AS MP', 'gb': 'JE GG IM GI', 'nl': 'AW CW SX BQ', 'dk': 'FO GL', 'no': 'SJ', 'cn': 'HK MO TW', 'fi': 'AX', 'au': 'NF CX CC', 'nz': 'CK NU TK'}
countries = {c['id'] for c in json.load(open(f'{data}/countries.json'))}


simple = lambda s: ' '.join(re.findall(r'[a-z0-9]+', unicodedata.normalize('NFD', s.lower().replace("'", '').replace('’', '')).encode('ascii', 'ignore').decode()))
def latin(name, others):
    """The name in Latin letters. Some places are signed in three scripts at once"""
    if LATIN.match(name):
        return name.strip()
    words = ' '.join(w for w in name.split() if LATIN.match(w)).strip(' -/,')
    if len(words) > 2:
        return words
    return next((o.strip() for o in others.split(',') if len(o.strip()) > 2 and LATIN.match(o.strip())), '')


states = {c: v['name'] for c, v in json.load(open(towns.replace('cities500', 'us_states'))).items()}
rows = []  # name, lon, lat, country, kind, rank, state
for c in json.load(open(towns)).values():
    p = c['population']; rows.append([re.sub(r'\s*\(.*?\)', '', c['name']), c['longitude'], c['latitude'], c['countrycode'], 0, min(255, int(28 * math.log10(p + 1)) + 20) if p else 60, states.get(c['admin1code'], '') if c['countrycode'] == 'US' else '', p, c.get('alternatenames', [])])
base = len(rows)
near = cKDTree(xyz(np.array([r[1:3] for r in rows]))); cc = [r[3] for r in rows]

seats, extra = [], []
for l in open(osm, encoding='utf8'):
    f = l.rstrip('\n').split('\t')
    if len(f) < 14:
        continue
    name, others, kind, lon, lat, imp, state, land, wiki, data_id, w, s, e, n = f[:14]
    lon, lat, imp = float(lon), float(lat), float(imp or 0); known = bool(wiki or data_id); k, big = -1, 0
    across = math.hypot((float(e) - float(w)) * math.cos(math.radians(lat)), float(n) - float(s)) * 111 if w and e else 0
    if state and kind in ('place=town', 'place=village', 'place=city'):
        seats.append((lon, lat, land.upper(), state if LATIN.match(state) else ''))
    if kind == 'place=island' or kind == 'multiple=islet':
        if known or across > 1.2 or (others and across > .5) or land == 'aq': k, big = 1, 95 + min(60, 14 * math.log2(1 + across))
    elif kind in ('place=city', 'place=town'): k, big = 0, 95
    elif kind in ('place=village', 'place=hamlet', 'place=suburb', 'place=quarter', 'boundary=administrative'):
        if known or kind == 'place=village' and (not LATIN.match(name) or others and LATIN.match(others.split(',')[0])): k, big = 0, 55 if kind != 'place=suburb' else 45
    elif kind in ('natural=water',):
        if known or across > 5: k, big = 2, 70 if known else 50
    elif kind in ('natural=peak', 'natural=hill'):
        if known: k, big = 3, 65
    elif kind == 'natural=volcano': k, big = 4, 60 + 15 * known
    elif kind == 'natural=bay': k, big = 5, 60 + 20 * known
    elif kind in ('multiple=region', 'multiple=locality'):
        if wiki: k, big = 6, 70
    elif kind == 'natural=desert': k, big = 7, 80
    if k < 0 or not (abs(lon) <= 180 and abs(lat) <= 90):
        continue
    name = latin(name, others)
    if len(name) < 2 or len(name) > 46 or name[0].isdigit():
        continue
    if k == 1:
        name = re.sub(r'\s+Island$', '', name) if plain(name) in ('boracayisland', 'siargaoisland') else name
    rank = min(255, int(big + (110 * imp if known else 0))); extra.append([name, lon, lat, land.upper(), k, rank, state if LATIN.match(state or '-') else '', 0, [o for o in others.split(',') if LATIN.match(o)] if k or known else []])
print(base, 'towns', len(extra), 'from OpenStreetMap', len(seats), 'for regions')

# Antarctica, one entry a feature. English names first, the others can still be typed
FEATURE = {'Island': 1, 'Islands': 1, 'Island group': 1, 'Archipelago': 1, 'Rock': 1, 'Lake': 2, 'Bay': 5, 'Cove': 9, 'Harbour': 9, 'Harbor': 9, 'Anchorage': 9, 'Port': 9, 'Inlet': 5, 'Fjord': 5, 'Sound': 5, 'Point': 8, 'Cape': 8, 'Headland': 8, 'Peninsula': 8, 'Beach': 8, 'Channel': 10, 'Strait': 10, 'Passage': 10, 'Glacier': 11, 'Ice shelf': 11, 'Mountain': 3, 'Peak': 3, 'Mount': 3, 'Hill': 3, 'Mountains': 3, 'Nunatak': 3, 'Station': 12, 'Base': 12, 'Hut': 12}
WORD = [(1, 'island|islet|rocks?$'), (9, 'harbou?r|cove|port |anchorage'), (5, r'\bbay|inlet|fjord|sound'), (10, 'channel|strait|passage'), (8, r'point|cape |head$|peninsula|beach'), (12, 'station|base|hut|refuge'), (11, 'glacier|ice'), (3, 'mount|peak|nunatak|hill')]
RANK = {1: 78, 9: 80, 5: 78, 10: 80, 8: 74, 12: 76, 11: 52, 3: 50, 2: 52}
def region(lat, lon):
    if -63.6 < lat < -61 and -63.5 < lon < -53.5: return 'South Shetland Islands'
    if lat > -61.5 and -48 < lon < -43: return 'South Orkney Islands'
    if -69.9 < lat < -66.8 and -70.5 < lon < -66: return 'Marguerite Bay'
    if -75 < lat < -62.5 and -76 < lon < -55: return 'Antarctic Peninsula'
    if lon > 160 or lon < -150: return 'Ross Sea'
    if -20 < lon < 45: return 'Queen Maud Land'
    return 'West Antarctica' if lon < -20 else 'East Antarctica'
feats = defaultdict(list)
for x in csv.DictReader(open(south, encoding='utf8')):
    if x['lat'] and x['lon'] and LATIN.match(x['name']): feats[x['fid']].append(x)
extra = [r for r in extra if r[3] != 'AQ']
for f in feats.values():
    f.sort(key=lambda x: ['United Kingdom', 'United States', 'Australia', 'New Zealand'].index(x['gaz']) if x['gaz'] in ('United Kingdom', 'United States', 'Australia', 'New Zealand') else 9 + (',' in x['name']))
    x = f[0]; name = ' '.join(reversed(x['name'].split(', '))) if x['name'].count(',') == 1 else x['name']; k = FEATURE.get(x['ftype'].split(',')[0].strip().capitalize(), -1)
    if k < 0: k = next((i for i, w in WORD if re.search(w, name.lower())), 13)
    if len(name) > 46 or '/' in name: continue
    extra.append([name, float(x['lon']), float(x['lat']), 'AQ', k, RANK.get(k, 40) + min(24, 4 * len(f)), region(float(x['lat']), float(x['lon'])), 0, [y['name'] for y in f[1:]]])
print(len(feats), 'in Antarctica')

# The gazetteer: everything of the kinds people travel for, the well known of the rest, and all the names along Arctic coasts
CODES = {'Beach': 'T.BCH T.BCHS', 'Waterfall': 'H.FLLS', 'Hot spring': 'H.SPNT H.GYSR', 'Cave': 'S.CAVE T.CAVE', 'Canyon': 'T.CNYN T.GRGE', 'Fjord': 'H.FJD H.FJDS', 'Lagoon': 'H.LGN', 'Castle': 'S.CSTL', 'Fort': 'S.FT', 'Palace': 'S.PAL', 'Ancient site': 'S.ANS S.PYR S.PYRS S.TMB', 'Historic site': 'S.HSTS', 'Monument': 'S.MNMT', 'Lighthouse': 'S.LTHSE', 'Temple': 'S.TMPL S.SHRN S.PGDA S.MSTY', 'Glacier': 'H.GLCR', 'Reserve': 'L.RESN L.RESW'}
KNOWN = {'Island': 'T.ISL T.ISLET T.ISLS T.ATOL', 'Bay': 'H.BAY H.BAYS H.GULF H.SD H.INLT H.BGHT', 'Cove': 'H.COVE', 'Point': 'T.PT T.HDLD', 'Cape': 'T.CAPE', 'Peninsula': 'T.PEN T.SPIT', 'Channel': 'H.CHN H.STRT', 'Harbour': 'H.HBR', 'Reef': 'H.RF', 'Lake': 'H.LK H.LKS H.RSV', 'Mountain': 'T.MT T.PK T.MTS T.MESA', 'Hill': 'T.HLL T.HLLS', 'Volcano': 'T.VLC', 'Pass': 'T.PASS', 'Park': 'L.PRK S.ZOO S.GDN', 'Ruins': 'S.RUIN', 'Museum': 'S.MUS', 'Valley': 'T.VAL', 'River': 'H.STM', 'Desert': 'T.DSRT T.ERG', 'Cliff': 'T.CLF', 'Region': 'L.RGN T.PLN', 'Station': 'S.STNB'}
of = {c: (KINDS.index(k), free) for free, d in ((1, CODES), (0, KNOWN)) for k, v in d.items() for c in v.split()}
of.update({c: (0, 0) for c in 'P.PPL P.PPLL P.PPLX P.PPLA2 P.PPLA3 P.PPLA4 P.PPLS P.STLMT'.split()})
COAST = {KINDS.index(k) for k in ('Island', 'Bay', 'Cove', 'Point', 'Cape', 'Peninsula', 'Channel', 'Harbour', 'Station', 'Glacier', 'Fjord')}
arctic = lambda land, y: land in ('SJ', 'GL') or y > 62 and land == 'CA' or y > 66.4 and land in ('RU', 'US')
gaz = []
for l in open(world, encoding='utf8'):
    f = l.rstrip('\n').split('\t'); hit = of.get(f[2])
    if not hit or f[3] == 'AQ' or not f[3]: continue
    (k, free), fame, x, y = hit, int(f[6]), float(f[5]), float(f[4]); name = f[1] or f[0]; cold = k in COAST and arctic(f[3], y) or not k and f[3] in ('SJ', 'GL')
    if not (free or fame >= (5 if k else 6) or cold or fame and k == 1) or KINDS[k] == 'River' and fame < 6 or not LATIN.match(name) or not 2 < len(name) <= 46 or name[0].isdigit(): continue
    gaz.append([name, x, y, f[3], k, (90 if k == KINDS.index('Beach') or not k else 76 if free else 69 if k == 1 and fame < 5 and not cold else 64) + (0 if k == 1 and fame < 5 else min(60, fame * 4)), '', 0, [f[0]] if f[1] else []])
print(len(gaz), 'from the gazetteer')
# Places people travel to that the lists above leave out or misplace, chosen and checked by hand (famous.tsv)
fame = [('Merzouga', 'MA', '', 31.10, -4.01, ''), ('Ny-Ålesund', 'SJ', '', 78.92, 11.93, ''), ('Magdalenefjorden', 'SJ', 'Fjord', 79.57, 10.95, ''), ('Kelingking Beach', 'ID', 'Beach', -8.75, 115.47, ''), ('Papaya Beach', 'PH', 'Beach', 11.173, 119.382, '')]
for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'famous.tsv'), encoding='utf8'):
    f = l.rstrip('\n').split('\t'); fame.append((f[0], f[3], f[2], float(f[4]), float(f[5]), f[1]))
for name, land, kind, y, x, others in fame: gaz.append([name, x, y, land, KINDS.index(kind), 180, '', 0, [o for o in others.split('|') if o]])

# Territories that OpenStreetMap files under another country
d, i = near.query(xyz(np.array([r[1:3] for r in extra])))
for r, a, b in zip(extra, d, i):
    if r[3].lower() in AWAY and cc[b] in AWAY[r[3].lower()].split() and a < 400: r[3] = cc[b]
# The region each town is in, from the closest known place in the same country
seat = cKDTree(xyz(np.array([s[:2] for s in seats]))); d, i = seat.query(xyz(np.array([r[1:3] for r in rows])), k=4)
for r, a, b in zip(rows, d, i):
    r[6] = r[6] or next((seats[y][3] for x, y in zip(a, b) if x < 25 and seats[y][2] == r[3]), '')
d, i = seat.query(xyz(np.array([r[1:3] for r in gaz])), k=3)
for r, a, b in zip(gaz, d, i): r[6] = next((seats[y][3] for x, y in zip(a, b) if x < 80 and seats[y][2] == r[3]), '')

# One entry for each place: the city list first, then towns, then the rest
cell = lambda lon, lat: (int(lon * 4), int(lat * 4)); seen = defaultdict(list)
same = lambda key, lon, lat, km: next(((x, y, c) for i in (-1, 0, 1) for j in (-1, 0, 1) for x, y, c in seen.get((key, int(lon * 4) + i, int(lat * 4) + j), ()) if math.hypot((lon - x) * math.cos(math.radians(lat)), lat - y) * 111 < km), None)
def mark(key, lon, lat, city=0): seen[(key, *cell(lon, lat))].append((lon, lat, city))
for t in json.load(open(f'{data}/cities.json')): mark(plain(t[1]), t[3], t[4], t[0])
lift = {}  # already on the list, and in famous.tsv too
def other(r, key):  # other names worth typing, such as Bombay
    names, had = [], set()
    for o in r[8]:
        q = plain(o)
        if len(q) > 3 and len(o) < 32 and LATIN.match(o) and o.isascii() and not q.startswith(key[:5]) and not key.startswith(q) and q not in had: had.add(q); names.append(o)
    return names[:12 if r[7] > 1e6 else 6]


# Boracay and Boracay Island are one
core = lambda s: plain(re.sub(r"\b(islands?|islets?|isla|ilha|isola|ile|île|pulau|pulo|ko|koh|gili|lakes?|lago|lac|laguna|danau|mount|mt|monte|mont|cerro|gunung|jabal|falls|waterfalls?|cape|cabo|bay|point|glacier|gletscher|beach|national|park|castle|the|of|de|la|el)\b\.?", ' ', s.lower()))
keep, city = [], {}
for r in sorted(rows, key=lambda r: -r[5]) + sorted(extra + gaz, key=lambda r: -r[5]):
    key = plain(r[0]); r[6] = '' if r[6] in ('Metropolitan France',) else r[6]
    if len(key) < 2 or r[3] not in countries and r[3] != 'AQ': continue
    names = other(r, key)[:3] if r[3] == 'AQ' else other(r, key) if r[7] > 250000 or r[4] or r[7] == 0 and r[8] and r[5] > 100 else []; twin = same(key, r[1], r[2], 2 if r[3] == 'AQ' else 2 if r[5] == 180 and r[4] != 1 else 14 if r[4] in (0, 1) else 6)
    c = f'{r[4] if r[4] != 14 else 0}:{core(r[0])}' if r[4] else ''
    if not twin and c and len(c) > 4 and r[5] != 180 and r[3] != 'AQ' and same(c, r[1], r[2], 16 if r[4] == 1 else 7): continue
    if twin:
        if twin[2] and names and twin[2] not in city: city[twin[2]] = names
        if r[5] == 180: lift[twin] = names + lift.get(twin, [])
        continue
    mark(key, r[1], r[2]); c and mark(c, r[1], r[2]); keep.append((r[3], r[6][:40], r[0], r[1], r[2], r[4], r[5], names, r[4] == 0 and not r[7] and len(r[8]) < 3 and r[5] < 90 or r[4] == 1 and r[5] == 69))
keep = [(*r[:6], 180, [*r[7], *lift[r[3], r[4], 0]], False) if (r[3], r[4], 0) in lift else r for r in keep]
small = [r for r in keep if r[8]]; keep = [r for r in keep if not r[8]]; print(len(keep), 'to keep', len(small), 'small ones')
d, _ = cKDTree(xyz(np.array([r[3:5] for r in keep]))).query(xyz(np.array([r[3:5] for r in small]))); keep += [r for _, r in sorted(zip(d, small), key=lambda z: -z[1][6] - 7 * math.log2(1 + z[0]))][:max(0, MOST - len(keep))]
# Names people look for go to the front: here, and as a list of city ids for the ones in cities.json
index, star, lost, words = defaultdict(list), {t[2] for t in lift if t[2]}, 0, defaultdict(list)
for i, r in enumerate(keep):
    for n in [r[2], *r[7]]: index[plain(n)].append(i)
    for w in set(simple(r[2]).split()): words[r[0], w].append(i)
cities = defaultdict(list)
for t in json.load(open(f'{data}/cities.json')): cities[plain(t[1])].append((t[0], t[2]))
for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'known.txt'), encoding='utf8'):
    if l[0] == '#': continue
    ccs, names = l.rstrip('\n').split(': ', 1); ccs = [c for x in ccs.split() for c in PARTS.get(x, [x])]
    for n in names.split('; '):
        key = plain(n); mine = [i for i in index.get(key, ()) if keep[i][0] in ccs]; town = [c for c, land in cities.get(key, ()) if land in ccs]
        if town: star.add(town[0])
        elif mine: i = max(mine, key=lambda i: keep[i][6]); keep[i] = (*keep[i][:6], 232, *keep[i][7:])
        else:
            # Koh Lanta is filed as Ko Lanta Yai, Kremlin as Kazan Kremlin: the best-known one that holds the same words also gets the name as typed
            want = ['ko' if w == 'koh' else w for w in simple(n).split()]; near = [i for c in ccs for i in words.get((c, want[0]), ()) if f" {' '.join(want)} " in f' {simple(keep[i][2])} '] if len(key) > 3 else []
            if near: i = max(near, key=lambda i: (keep[i][6], -len(keep[i][2]))); keep[i] = (*keep[i][:6], 232, [*keep[i][7], n], *keep[i][8:]); print('  ', n, '->', keep[i][2], keep[i][0])
            else: lost += 1
for i, r in enumerate(keep):
    if r[6] == 180: keep[i] = (*r[:6], 232, *r[7:])
print(len(star), 'well-known cities', lost, 'known names under another spelling')
keep.sort(key=lambda r: (r[0], r[1], plain(r[2])))
groups = []
for r in keep:
    if not groups or groups[-1][:2] != [r[0], r[1]]: groups.append([r[0], r[1], 0])
    groups[-1][2] += 1
also = [[i, *r[7]] for i, r in enumerate(keep) if r[7]]
head = json.dumps({'groups': groups, 'kinds': KINDS, 'also': also, 'city': [[c, *n] for c, n in city.items()], 'star': sorted(star)}, ensure_ascii=False, separators=(',', ':')).encode()
text = '\n'.join(r[2] for r in keep).encode()
lon = np.round((np.array([r[3] for r in keep]) + 180) * 180).clip(0, 65535).astype('<u2'); lat = np.round((np.array([r[4] for r in keep]) + 90) * 360).clip(0, 65535).astype('<u2')
planes = b''.join(a.astype('<u2').tobytes()[k::2] for a in (lon, lat) for k in (0, 1)) + bytes(r[5] for r in keep) + bytes(r[6] // 4 for r in keep)
raw = struct.pack('<III', len(keep), len(head), len(text)) + head + text + planes
open(out, 'wb').write(gzip.compress(raw, 9, mtime=0)); print(len(keep), 'places', len(also), 'with other names', len(open(out, 'rb').read()) / 1e6, 'MB,', len(raw) / 1e6, 'unpacked')
from collections import Counter; print(Counter(KINDS[r[5]] or 'Town' for r in keep))
