"""Packs Natural Earth's roads or railways into one small file the app can find routes in.

Data: ne_10m_roads and ne_10m_railroads (public domain), from github.com/nvkelso/natural-earth-vector.
python3 network.py ne_10m_roads.geojson roads.bin
File: for each line, its class then its points, as steps of 0.005 degrees (see lines() in film.js). Lines meet at their ends.
"""
import json, sys
import numpy as np, shapely
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

src, out = sys.argv[1:3]
STEP, KEEP, GAP = .005, .008, .07
# Crossings the data leaves out: Dover, Bass Strait, Gibraltar, Cook Strait, Messina, Bali
FERRIES = [] if 'rail' in src else [[(1.32, 51.13), (1.87, 50.95)], [(144.93, -37.84), (144.66, -38.35), (146.37, -41.17)], [(-5.80, 35.79), (-5.44, 36.13)], [(174.79, -41.27), (174.01, -41.28)], [(15.56, 38.20), (15.64, 38.22)], [(114.40, -8.14), (114.44, -8.17)]]
CLASS = {'Major Highway': 0, 'Beltway': 0, 'Bypass': 0, 'Secondary Highway': 1, 'Ferry Route': 3, 'Ferry, seasonal': 3}

lines, kind = [], []
for f in json.load(open(src))['features']:
    g = f['geometry']
    if not g:
        continue
    k = CLASS.get(f['properties'].get('type'), 0 if 'rwdb_rr_id' in f['properties'] else 2)
    for l in [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']:
        l = [p[:2] for p in l]
        if len(l) > 1:
            lines.append(shapely.LineString(l)); kind.append(k)
lines += [shapely.LineString(f) for f in FERRIES]; kind = np.array(kind + [3] * len(FERRIES))


def split(l):  # a new line at every crossing
    return shapely.get_parts(shapely.line_merge(shapely.union_all(l, grid_size=STEP)))


# A dead end just short of another line is joined to it
parts = split(shapely.simplify(np.array(lines), KEEP))
ends = shapely.points(np.concatenate([shapely.get_coordinates(shapely.get_point(parts, i)) for i in (0, -1)]))
own = np.tile(np.arange(len(parts)), 2); names, idx, n = np.unique(shapely.get_coordinates(ends).round(6), axis=0, return_inverse=True, return_counts=True)
links, near = [], shapely.STRtree(parts)
for i in np.nonzero(n[idx.ravel()] == 1)[0]:
    c = [k for k in near.query(ends[i], 'dwithin', GAP) if k != own[i]]
    if c:
        links.append(shapely.shortest_line(ends[i], parts[min(c, key=lambda k: shapely.distance(ends[i], parts[k]))]))
links = [l for l in links if l.length > 1e-9]
parts = split(np.concatenate([parts, [shapely.LineString([l.coords[0], [b + (b - a) * .02 for a, b in zip(l.coords[0], l.coords[1])]]) for l in links]]))
tree = shapely.STRtree(np.array(lines))
a, b = tree.query_nearest(shapely.line_interpolate_point(parts, .5, normalized=True), all_matches=False)
cls = np.full(len(parts), 2); cls[a] = kind[b]

pts = [np.round(shapely.get_coordinates(p) / STEP).astype(int) for p in parts]
ends = np.array([q for p in pts for q in (p[0], p[-1])]); names, idx = np.unique(ends, axis=0, return_inverse=True); idx = idx.ravel()
comp = connected_components(coo_matrix((np.ones(len(pts)), (idx[::2], idx[1::2])), shape=(len(names),) * 2), directed=False)[1]
# Loose scraps are no use for a route
size = np.bincount(comp); ok = size[comp[idx[::2]]] > 8
pts = [p for p, k in zip(pts, ok) if k]; cls = cls[np.array(ok)]


def var(v):
    v = (v << 1) ^ (v >> 63); o = bytearray()
    while v > 127:
        o.append(v & 127 | 128); v >>= 7
    o.append(v); return o


data, x, y = bytearray(), 0, 0
for i in np.lexsort(([p[0][0] // 200 for p in pts], [p[0][1] // 200 for p in pts])):
    p = pts[i]; data += var((len(p) << 2 | int(cls[i])))
    for q in p:
        data += var(int(q[0]) - x) + var(int(q[1]) - y); x, y = int(q[0]), int(q[1])
open(out, 'wb').write(data)
print(len(pts), 'lines', sum(map(len, pts)), 'points', len(links), 'joins', len(data) / 1e6, 'MB')
