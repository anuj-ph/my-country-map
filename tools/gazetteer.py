"""Turns PyWorldAtlas place packs into a plain table, for places.py.

Packs: pyworldatlas-places-explorer.pack and pyworldatlas-places-world.pack from github.com/jcari-dev/pyworldatlas (releases),
built from the GeoNames gazetteer (CC BY 4.0).
python3 -I gazetteer.py out.tsv pack...
"""
import bz2, io, json, lzma, struct, sys, zipfile
import numpy as np

F = [{'id': lzma.FILTER_LZMA2, 'preset': 9 | lzma.PRESET_EXTREME}]


def ints(b):
    """Variable length numbers, all at once"""
    a = np.frombuffer(b, np.uint8); end = np.flatnonzero(a < 128); start = np.concatenate([[0], end[:-1] + 1]); n = end - start + 1
    out = np.zeros(len(end), np.int64)
    for k in range(int(n.max())):
        m = n > k; out[m] |= (a[start[m] + k].astype(np.int64) & 127) << (7 * k)
    return out


def signed(v): return np.where(v & 1, -(v >> 1) - 1, v >> 1)


out = open(sys.argv[1], 'w', encoding='utf8')
for path in sys.argv[2:]:
    raw = open(path, 'rb').read()
    if raw[:2] == b'PK': z = zipfile.ZipFile(io.BytesIO(raw)); raw = z.read(next(n for n in z.namelist() if n.endswith('places.pwpl')))
    n = struct.unpack_from('<I', raw, 4)[0]; h = json.loads(raw[8:8 + n]); at = 8 + n; col = {}
    for c in h['columns']:
        d = raw[at:at + c['size']]; at += c['size']; col[c['name']] = bz2.decompress(d) if c['codec'] == 'bz2' else lzma.decompress(d, format=lzma.FORMAT_RAW, filters=F)
    yx = signed(ints(col['coords'])).reshape(-1, 2).cumsum(0) / h['precision']; kinds = ints(col['kinds']).reshape(-1, 2)
    names, english = col['names'].decode().split('\n'), col['english'].decode().split('\n'); fame = col['fame']; assert len(names) == len(english) == len(yx) == len(fame) == h['count']
    codes, lands = h['codes'], h['countries']
    for i in range(h['count']): out.write(f'{names[i]}\t{english[i]}\t{codes[kinds[i, 0]]}\t{lands[kinds[i, 1]]}\t{yx[i, 0]:.4f}\t{yx[i, 1]:.4f}\t{fame[i]}\n')
    print(path, h['count'], h['precision'], h['meta'])
