"""Makes the map tiles packed with the app: assets/globe/{level}/{row}-{col}.webp, on NASA's own tile grid.

Colour: NASA Blue Marble Next Generation (public domain), 5400 x 2700, from the basemap_data package on PyPI.
Mountains: Natural Earth SR_HR, coasts: ne_10m_land, ne_10m_minor_islands and ne_10m_lakes (public domain), from github.com/nvkelso.
python3 globe.py bmng.jpg SR_HR.tif folder-with-geojson out
"""
import json, os, sys
import cv2, numpy as np

os.environ['OPENCV_IO_MAX_IMAGE_PIXELS'] = str(2 ** 40)
marble, relief, shapes, out = sys.argv[1:5]
W, H = 10240, 5120

img = cv2.imread(marble)
sr = cv2.resize(cv2.imread(relief, cv2.IMREAD_GRAYSCALE), (W, H), interpolation=cv2.INTER_AREA)


def fill(mask, name, value):
    s = 16  # sub-pixel bits
    for f in json.load(open(f'{shapes}/{name}.json'))['features']:
        g = f['geometry']
        if not g:
            continue
        for poly in [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']:
            rings = [np.round((np.array(r)[:, :2] * [1, -1] + [180, 90]) * [W / 360, H / 180] * s - s / 2).astype(np.int32) for r in poly]
            cv2.fillPoly(mask, rings, value, cv2.LINE_AA, 4)


land = np.zeros((H, W), np.uint8)
fill(land, 'ne_10m_land', 255)
fill(land, 'ne_10m_minor_islands', 255)
fill(land, 'ne_10m_lakes', 0)


# Spreads land colour over the sea and sea colour over the land, so the sharper coast has clean colour on both sides
def spread(keep):
    small = cv2.resize(keep, (5400, 2700), interpolation=cv2.INTER_AREA)
    k = (cv2.erode(small, np.ones((3, 3), np.uint8)) > 250).astype(np.float32)
    done, have = img.astype(np.float32) * k[..., None], k.copy()
    for size in (5, 15, 45, 135):
        w = cv2.blur(k, (size, size))
        c = cv2.blur(img.astype(np.float32) * k[..., None], (size, size)) / np.maximum(w, 1e-6)[..., None]
        new = (have == 0) & (w > 1e-4)
        done[new] = c[new]
        have[new] = 1
    done[have == 0] = img[have == 0]
    return cv2.resize(np.clip(done, 0, 255).astype(np.uint8), (W, H), interpolation=cv2.INTER_CUBIC)


ground, sea = spread(land), spread(255 - land)
flat = 207
shade = cv2.LUT(sr, np.clip((np.arange(256) / flat) ** 1.15 * 128, 0, 255).astype(np.uint8))
ground = cv2.multiply(ground, cv2.merge([shade] * 3), scale=1 / 128)
a = cv2.merge([land] * 3)
world = cv2.add(cv2.multiply(ground, a, scale=1 / 255), cv2.multiply(sea, 255 - a, scale=1 / 255))
cv2.imwrite(f'{out}/world.png', world, [cv2.IMWRITE_PNG_COMPRESSION, 1])

total = 0
for level, cols, q in ((3, 10, 62), (4, 20, 58)):
    im = world if level == 4 else cv2.resize(world, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
    os.makedirs(f'{out}/{level}', exist_ok=True)
    for r in range(cols // 2):
        for c in range(cols):
            f = f'{out}/{level}/{r}-{c}.webp'
            cv2.imwrite(f, im[r * 512:r * 512 + 512, c * 512:c * 512 + 512], [cv2.IMWRITE_WEBP_QUALITY, q])
            total += os.path.getsize(f)
print(f'{total / 1e6:.2f} MB')
