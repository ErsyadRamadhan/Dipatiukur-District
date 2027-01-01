"""Author the packed street material. All pigment, wear and relief is baked offline."""
import math
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from surface_atlas import HEIGHT, WIDTH, PAD, STRIPS, WORK


def saturate(field):
    return np.clip(field, 0, 1)


def tone(rgb, value):
    return np.array(rgb, dtype=np.float32) + value[..., None]


def blend(a, b, alpha):
    return a + (b - a) * saturate(alpha)[..., None]


def band(name, w):
    h = HEIGHT
    seed = 1843 + list(STRIPS).index(name) * 197
    rng = np.random.default_rng(seed)
    rand = random.Random(seed)
    y, x = np.mgrid[:h, :w].astype('f')
    x, y = (x + .5) / w, (y + .5) / h

    def noise(nx, ny):
        # Periodic value noise keeps the far end of every strip seamless.
        grid = rng.standard_normal((ny, nx), dtype=np.float32)
        def axis(size, n):
            t = (np.arange(size, dtype='f') + .5) * (n / size)
            i = t.astype('i')
            t -= i
            return i, (i + 1) % n, t * t * (3 - 2 * t)
        i, ii, u = axis(w, nx)
        j, jj, v = axis(h, ny)
        a = grid[:, i] * (1 - u) + grid[:, ii] * u
        return a[j] * (1 - v[:, None]) + a[jj] * v[:, None]

    small = rng.standard_normal((h, w), dtype=np.float32)
    spots = rng.random((h, w), dtype=np.float32)
    edge = np.minimum(x, 1 - x)
    if name == 'asphalt':
        # Multiple grain sizes, compacted wheel tracks and dirt at the gutter.
        grain = 10 * small + 5 * noise(w // 2, h // 2) + 3 * noise(w // 5, h // 5)
        grain += 2.5 * noise(67, 83) + 3 * noise(19, 23) + 4 * noise(5, 8)
        grain += (spots > .968) * 20 - (spots < .045) * 22
        a = tone([82, 81, 80], grain)
        wander = x + .002 * noise(3, 4) + .001 * noise(13, 8)
        for center in (.142, .269, .40, .59, .721, .852):
            t = (wander - center) / .029
            tyre = np.exp(-t*t) * (5 + 2.8 * noise(110, 4) + .8 * noise(5, 9))
            a -= tyre[..., None]
        stain = saturate(.52 + .21 * noise(40, 14) + .09 * noise(155, 60))
        a -= (np.exp(-edge * 65) * (23 + 18 * stain))[..., None]
        a = blend(a, tone([130, 118, 97], grain), stain * np.exp(-abs(edge - .019) * 60) * .48)
        # Fine, branching repair lines, including loose aggregate along their edges.
        mask = Image.new('L', (w, h))
        pen = ImageDraw.Draw(mask)
        def split(px, py, direction, count, value, fork=True):
            line = [(px, py)]
            for _ in range(count):
                direction += rand.uniform(-.36, .36)
                px += math.cos(direction) * rand.uniform(2, 9) + rand.uniform(-1.7, 1.7)
                py += math.sin(direction) * rand.uniform(2, 9) + rand.uniform(-1.7, 1.7)
                if not (15 < py < h - 15):
                    break
                line.append((px, py))
                if fork and rand.random() < .085:
                    split(px, py, direction + rand.choice([-1, 1]), rand.randint(3, 14), 98, False)
            if len(line) > 1:
                pen.line(line, value, 1)
        for i in range(22):
            split(rand.choice([.08, .29, .61, .85, .95]) * w + rand.uniform(-40, 40),
                  rand.uniform(50, h - 50), rand.uniform(0, math.tau), rand.randint(7, 46), rand.randint(96, 240))
        fissure = np.asarray(mask, dtype='f') / 255
        seal = np.asarray(mask.filter(ImageFilter.GaussianBlur(2.4)), dtype='f') / 255
        a -= (fissure * 37 + seal * 35)[..., None]
        # Small resurfaced patches with chipped, irregular margins.
        ripple = .001 * small + .003 * noise(90, 110)
        for px, py, rx, ry in [(.05, .28, .04, .063), (.776, .62, .076, .044), (.28, .82, .024, .037)]:
            d = np.maximum(abs(x - px) - rx, abs(y - py + .018 * (x - px)) - ry) + ripple
            a -= (saturate(-d * 310) * 8 + 12 * saturate(1 - abs(d) * 560))[..., None]
        return a

    dust = 5 * small + 4 * noise(max(4, w // 5), 96) + 4 * noise(4, 14)
    if name in ('TILES', 'SLABS', 'PAVERS', 'PATTERNED_TILES', 'UnikomMedallion', 'CampusGrooves'):
        nx, ny, tint = {
            'TILES': (6, 24, [155, 147, 134]),
            'SLABS': (4, 16, [160, 157, 147]),
            'PAVERS': (10, 64, [146, 129, 112]),
            'PATTERNED_TILES': (6, 24, [162, 158, 149]),
            'UnikomMedallion': (6, 24, [143, 141, 133]),
            'CampusGrooves': (2, 6, [139, 138, 128]),
        }[name]
        ty = y * ny
        row = ty.astype('i')
        tx = x * nx + ((row % 2) * .5 if name == 'PAVERS' else 0)
        tile = rng.standard_normal((ny, nx + 1))[row, tx.astype('i')]
        sx, sy = tx % 1, ty % 1
        # Work in texels to keep joint relief at a readable scale in the distance.
        dx, dy = np.minimum(sx, 1 - sx) * w / nx, np.minimum(sy, 1 - sy) * h / ny
        ridge = np.minimum(dx, dy) + .2 * small
        joint = saturate(1.5 - ridge)
        relief = np.where(dx < dy, np.sign(.5 - sx), np.sign(.5 - sy))
        shade = dust + 8 * tile + relief * saturate(2.9 - ridge) * 19
        shade -= np.exp(-edge * 22) * (25 + 4 * noise(5, 22))
        shade -= saturate(-noise(14, 49) - 1.75) * 20
        a = tone(tint, shade)
        if name == 'PATTERNED_TILES':
            rust = (row % 8 == 0) | (tx.astype('i') == 4)
            a = blend(a, tone([164, 103, 76], shade), rust * .85)
            a = blend(a, tone([96, 92, 86], shade), (row % 8 == 1) * .8)
        if name == 'PAVERS':
            a = blend(a, tone([145, 102, 81], shade), (tile < -.62) * .63)
        a = blend(a, tone([66, 61, 51], dust), .81 * joint)
        if name == 'UnikomMedallion':
            v = (y * 3) % 1
            r = np.hypot((x - .5) * 2.12, (v - .5) * 2.95)
            a = blend(a, tone([217, 209, 186], dust), (r < .42) * .95)
            a = blend(a, tone([97, 86, 64], dust), (abs(r - .36) < .012) | (abs(r - .44) < .022))
            phi = np.arctan2((v - .5) * 2.95, (x - .5) * 2.12)
            a = blend(a, tone([176, 155, 116], dust), r < .16 + .07 * np.cos(8 * phi))
            a = blend(a, tone([217, 211, 198], dust), (v < .059) | (v > .941))
        if name == 'CampusGrooves':
            ribs = np.sin(y * 48 * math.tau)
            a += (ribs * 13 - saturate(-ribs * 3) * 14)[..., None]
        return a
    if name == 'kerb':
        phase = y * 12
        light = (phase.astype('i') % 2) == 0
        chips = saturate(noise(22, 220) + .44 * small - 1.33)
        value = np.where(light, 196, 45) - 27 * (1 - x) ** 3 + 1.6 * dust
        a = tone([2, 1, 0], value)
        a = blend(a, tone([118, 113, 104], dust), chips)
        return blend(a, tone([49, 46, 40], dust), saturate(1.6 - abs((phase + .5) % 1 - .5) * 95))
    if name == 'Tactile':
        rib = (x * 4) % 1
        t = (y * 16) % 1
        bevel = np.minimum(np.minimum(rib, 1 - rib), np.minimum(t, 1 - t) * 3)
        relief = saturate((bevel - .16) * 15) * 19
        relief += np.where(rib < .5, 40, -52) * saturate(1 - abs(bevel - .22) * 11)
        joint = saturate(1.7 - np.minimum(t, 1 - t) * 70)
        return tone([200, 146, 32], dust + relief - 84 * joint - 30 * np.exp(-edge * 25))
    if name == 'Grates':
        t = (8 * y) % 1
        cross = (10 * t) % 1
        outer = np.minimum(edge, np.minimum(t, 1 - t) * 1.85)
        slot = (outer > .10) & (cross > .23) & (cross < .88)
        shade = np.where((cross < .08) | (abs(outer - .075) < .01), 60, 0)
        a = tone([65, 61, 54], dust + shade)
        return blend(a, tone([16, 17, 16], dust * .28), slot | (outer < .032))
    if name in ('yellow', 'white'):
        color = [206, 202, 190] if name == 'white' else [218, 169, 57]
        worn = saturate(.56 * noise(14, 74) + .24 * small - .84)
        worn += (spots < .055) * .7 + np.exp(-edge * 28) * (.54 + .16 * small)
        return blend(tone(color, dust * 1.3), tone([84, 82, 78], dust), worn)
    if name == 'cycle':
        glyph = Image.new('L', (w, h))
        pen = ImageDraw.Draw(glyph)
        for i in range(3):
            # Coordinates of the two rims, fork, frame, saddle and handlebar.
            def point(u, v):
                return (round(w * u), round((i + .5) * h / 3 + (v - .5) * w))
            def line(*points):
                pen.line([point(*p) for p in points], fill=255, width=6, joint='curve')
            for u in (.255, .745):
                pen.ellipse([point(u - .155, .44), point(u + .155, .75)], outline=255, width=6)
            line((.255, .595), (.40, .35), (.52, .595), (.255, .595))
            line((.52, .595), (.65, .35), (.40, .35), (.37, .29))
            line((.32, .29), (.43, .29))
            line((.745, .595), (.62, .23), (.72, .23))
        a = blend(tone([81, 134, 101], dust * 1.6), tone([218, 215, 200], dust),
                  np.asarray(glyph, dtype='f') / 255)
        worn = (spots < .09) * .68 + saturate(noise(23, 65) - 1.25) * .46
        return blend(a, tone([84, 82, 78], dust), worn + np.exp(-edge * 21) * .6)
    if name == 'grass':
        return tone([79, 99, 60], dust * 1.8 + 6 * noise(9, 61))
    raise KeyError(name)


if __name__ == '__main__':
    WORK.mkdir(parents=True, exist_ok=True)
    image = Image.new('RGB', (WIDTH, HEIGHT))
    offset = 0
    for key, (width, _) in STRIPS.items():
        a = band(key, width - 2 * PAD)
        pixels = np.pad(a.clip(0, 255).astype('uint8'), ((0, 0), (PAD, PAD), (0, 0)), mode='edge')
        image.paste(Image.fromarray(pixels), (offset, 0))
        offset += width
    image.save(WORK / 'Bandung-Surfaces.webp', quality=87, method=6)
    print('Baked', image.size, (WORK / 'Bandung-Surfaces.webp').stat().st_size, 'bytes')
