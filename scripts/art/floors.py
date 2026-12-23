"""Painted floors (D-008): one seamless patch of PATCH x PATCH tiles per venue floor kind."""
from __future__ import annotations
import numpy as np
import paint as P

K = 2.5            # painted px per world px
TILE = int(64 * K)  # 160
PATCH = 4           # tiles per patch side
S = TILE * PATCH    # 640


def _wrap_rects(w, h, rects, r):
    """Union mask of rounded rects that may cross the right/bottom edge (drawn again shifted, so the patch tiles)."""
    m = np.zeros((h, w), np.float32)
    for (x, y, rw, rh) in rects:
        for ox in (0, -w):
            for oy in (0, -h):
                if x + ox < w and x + ox + rw > 0 and y + oy < h and y + oy + rh > 0:
                    m = np.maximum(m, P.rrect_mask(w, h, x + ox, y + oy, rw, rh, r))
    return m


def _label_fill(w, h, rects, values):
    """Per-pixel value of the rect covering it (last wins), wrapping like _wrap_rects; 0 elsewhere."""
    out = np.zeros((h, w), np.float32)
    for (x, y, rw, rh), v in zip(rects, values):
        for ox in (0, -w):
            for oy in (0, -h):
                x0, y0 = int(round(x + ox)), int(round(y + oy))
                x1, y1 = int(round(x + ox + rw)), int(round(y + oy + rh))
                out[max(y0, 0):max(min(y1, h), 0), max(x0, 0):max(min(x1, w), 0)] = v
    return out


def _grain_specks(w, h, seed, density, dark=True):
    rng = np.random.default_rng(seed)
    m = np.zeros((h, w), np.float32)
    n = int(w * h * density)
    ys, xs = rng.integers(0, h, n), rng.integers(0, w, n)
    m[ys, xs] = rng.random(n)
    return P.blur(m, 0.8, wrap=True) * (2.2 if dark else 1.6)


def rough_edges(mask, seed, amt=0.55, soft=3.0, scale=18):
    """Chip and wobble the edges of a mask (stone, slab) with periodic noise."""
    h, w = mask.shape
    n = P.fbm(w, h, scale, 3, seed) - 0.5
    m = P.blur(mask, soft, wrap=True) - 0.5 + n * amt
    return np.clip(m * 6 + 0.5, 0, 1)


def stone_surface(col, stones, seed, pits=0.002, crack_n=10, relief=0.5, calm=1.0):
    """Weathered stone finish over an opaque colour image: mottling, pits with lit rims, crisp top-left edge light,
    broad edge shading, a few hairline cracks. Works in place."""
    h, w = stones.shape
    rng = np.random.default_rng(seed)
    mott = P.fbm(w, h, 10, 5, seed + 1, gain=0.6)
    big = P.fbm(w, h, 4, 3, seed + 7)
    P.apply_light(col, ((mott - 0.5) * 0.34 + np.clip(0.5 - big, 0, 1) * -0.25) * calm)
    # dirt in the low spots: a brown-grey film
    dirt = np.clip((P.fbm(w, h, 14, 4, seed + 8) - 0.55) * 3, 0, 1)
    col[:, :, :3] = P.mix(col[:, :, :3], P.rgb('#6b5544'), dirt[:, :, None] * 0.25 * calm)
    # pits: small dark dents with a light rim on their lower-right (light from the top-left)
    pm = np.zeros((h, w), np.float32)
    n = int(w * h * pits)
    ys, xs = rng.integers(0, h, n), rng.integers(0, w, n)
    pm[ys, xs] = rng.random(n) ** 3          # mostly faint, a few deep
    pm = np.clip(P.blur(pm, 1.0, wrap=True) * 8, 0, 1)
    pit_rel = P.bevel(pm, 1.2, wrap=True)
    P.apply_light(col, (-pm * 0.35 - pit_rel * 0.25) * stones)
    # cracks: thin wandering dark lines
    cr = np.zeros((h, w), np.float32)
    for _ in range(crack_n):
        x, y = rng.uniform(0, w), rng.uniform(0, h)
        ang = rng.uniform(0, np.pi * 2)
        for _ in range(int(rng.uniform(12, 40))):
            ang += rng.normal(0, 0.45)
            x = (x + np.cos(ang) * 1.6) % w; y = (y + np.sin(ang) * 1.6) % h
            cr[int(y), int(x)] = 1
    cr = np.clip(P.blur(cr, 0.6, wrap=True) * 3, 0, 1)
    P.apply_light(col, -cr * 0.35 * stones)
    # edges: broad roll-off + crisp highlight on the lit rim, darker worn far rim
    broad = P.bevel(stones, 5, wrap=True)
    crisp = P.bevel(stones, 1.4, wrap=True)
    P.apply_light(col, (broad * 0.30 + np.clip(crisp, 0, 1) * 0.45 * relief - np.clip(-crisp, 0, 1) * 0.35) * stones)
    return col


def grout_layer(w, h, base, seed, moss=None):
    g = P.blank(w, h, base)
    P.apply_light(g, (P.fbm(w, h, 24, 4, seed) - 0.5) * 0.5)
    if moss is not None:
        mm = np.clip((P.fbm(w, h, 7, 4, seed + 1) - 0.58) * 5, 0, 1)
        g[:, :, :3] = P.mix(g[:, :, :3], P.rgb(moss), mm[:, :, None] * 0.6)
    return g


def paving(base='#c98f5a', seed=1):
    """Warm sandstone flagstones in running-bond rows: chipped edges, per-stone hue, pits, cracks, mossy grout."""
    w = h = S
    rng = np.random.default_rng(seed)
    row_h = TILE * 0.8          # 5 rows a patch: big calm stones, so characters read on top
    rects, tints, hues = [], [], []
    for r in range(int(h / row_h)):
        x = rng.uniform(0, w)          # full-width offset: joints must not line up at the patch edge
        start = x
        while x < start + w - 1:
            sw = rng.choice([1.0, 1.3, 0.8, 1.6]) * TILE * 0.85
            sw = min(sw, start + w - x)
            if start + w - x - sw < TILE * 0.35:
                sw = start + w - x
            rects.append((x, r * row_h, sw, row_h))
            tints.append(rng.uniform(-1, 1)); hues.append(rng.uniform(0, 1))
            x += sw
    g = 3.0
    stones = _wrap_rects(w, h, [(x + g, y + g, rw - 2 * g, rh - 2 * g) for x, y, rw, rh in rects], 12)
    stones = rough_edges(stones, seed + 2, amt=0.45)
    tint = _label_fill(w, h, rects, tints)
    hue = _label_fill(w, h, rects, hues)
    warm, cool = P.rgb(base), P.rgb('#c8b49a')
    col = P.blank(w, h, base)
    col[:, :, :3] = P.mix(warm, cool, (hue ** 2)[:, :, None] * 0.45)
    P.apply_light(col, tint * 0.05)
    stone_surface(col, stones, seed + 5, crack_n=6, relief=0.4, calm=0.55)
    out = grout_layer(w, h, '#8a5d3b', seed + 8, moss='#6f7a40')
    P.apply_light(out, -P.blur(1 - stones, 2.0, wrap=True) * 0.25)
    # soft contact shadow of each stone on the grout (light from the top-left)
    sh = np.roll(np.roll(stones, 2, 0), 2, 1)
    P.apply_light(out, -P.blur(sh, 1.5, wrap=True) * 0.25)
    return P.paint(out, stones, col[:, :, :3])


def checker(seed=2):
    """Glossy diner tiles: cream and cherry checks, bevelled grout, a soft sheen."""
    w = h = S
    q = TILE / 2
    n = int(w / q)
    cream, cherry = P.rgb('#f6ead6'), P.rgb('#d64a4f')
    col = P.blank(w, h, '#000000')
    yy, xx = np.mgrid[0:h, 0:w]
    cell = ((xx // q).astype(int) + (yy // q).astype(int)) % 2
    col[:, :, :3] = np.where(cell[:, :, None] == 1, cherry, cream)
    var = P.fbm(w, h, 8, 4, seed)
    P.apply_light(col, (var - 0.5) * 0.12)
    g = 2.2
    tiles = _wrap_rects(w, h, [(i * q + g, j * q + g, q - 2 * g, q - 2 * g) for i in range(n) for j in range(n)], 5)
    P.apply_light(col, P.bevel(tiles, 3, wrap=True) * 0.5)
    sheen = P.fbm(w, h, 3, 2, seed + 4)
    P.apply_light(col, np.clip(sheen - 0.55, 0, 1) * 0.5 * tiles)
    out = P.blank(w, h, '#bdb2a4')
    P.apply_light(out, -P.blur(1 - tiles, 2, wrap=True) * 0.2)
    return P.paint(out, tiles, col[:, :, :3])


def grid(base='#3d3a58', seed=3):
    """Night-market stone: calm indigo slabs in a running bond, each with its own tone, lit by warm lantern sheen."""
    w = h = S
    g = 3.0
    rng = np.random.default_rng(seed)
    rects, tints = [], []
    sw = w / 3                                  # running bond: three slabs a row (4/3 tile), rows offset by half a slab
    for r in range(PATCH):
        x = (r % 2) * sw / 2
        for _ in range(3):
            rects.append((x, r * TILE, sw, TILE)); tints.append(rng.uniform(-1, 1))
            x += sw
    rects = [(x % w, y, rw, rh) for x, y, rw, rh in rects]
    slabs = _wrap_rects(w, h, [(x + g, y + g, rw - 2 * g, rh - 2 * g) for x, y, rw, rh in rects], 7)
    tint = _label_fill(w, h, rects, np.array(tints))
    slabs = rough_edges(slabs, seed + 4, amt=0.2)
    col = P.material(w, h, base, P.fbm(w, h, 6, 4, seed), 0.08)
    P.apply_light(col, tint * 0.1)
    stone_surface(col, slabs, seed + 5, pits=0.002, crack_n=5, relief=0.65, calm=0.7)
    sheen = np.clip(P.fbm(w, h, 2, 2, seed + 6) - 0.5, 0, 1) * 0.8   # broad, soft amber reflections
    col[:, :, :3] = col[:, :, :3] + sheen[:, :, None] * np.array([46, 26, 6], np.float32) * slabs[:, :, None]
    out = P.blank(w, h, '#17173a')
    return P.paint(out, slabs, col[:, :, :3])


def deck(base='#7d8f8c', seed=4):
    """Weathered harbour timber: long planks with grain, knots, staggered butt joints and nail heads."""
    w = h = S
    ph = TILE / 3
    rng = np.random.default_rng(seed)
    rects, tints = [], []
    for r in range(int(h / ph)):
        x = rng.uniform(0, w)
        for _ in range(2):
            rects.append((x, r * ph, w / 2, ph)); tints.append(rng.uniform(-1, 1))
            x += w / 2
    g = 1.8
    planks = _wrap_rects(w, h, [((x % w) + g, y + g, rw - 2 * g, rh - 2 * g) for x, y, rw, rh in rects], 3)
    tint = _label_fill(w, h, [((x % w), y, rw, rh) for x, y, rw, rh in rects], tints)
    grain = P.fbm(w, h, 3, 6, seed + 1, aspect=14)
    streak = np.sin((P.fbm(w, h, 2, 3, seed + 2, aspect=10) * 40 + np.arange(h)[:, None] * 0.35)) * 0.5 + 0.5
    hue = _label_fill(w, h, [((x % w), y, rw, rh) for x, y, rw, rh in rects], [rng.uniform(0, 1) for _ in rects])
    col = P.blank(w, h, base)
    col[:, :, :3] = P.mix(P.rgb(base), P.rgb('#9b8a6e'), (hue ** 1.5)[:, :, None] * 0.7)   # grey-teal to sun-bleached tan
    P.apply_light(col, (grain - 0.5) * 0.45 + tint * 0.10 + (streak - 0.5) * 0.14)
    dark_lines = np.clip((1 - np.abs(P.fbm(w, h, 2, 5, seed + 5, aspect=18) * 2 - 1) - 0.9) * 8, 0, 1)
    P.apply_light(col, -dark_lines * 0.3)
    P.apply_light(col, P.bevel(planks, 2.5, wrap=True) * 0.4)
    # nail heads at both ends of each plank
    nails = np.zeros((h, w), np.float32)
    for (x, y, rw, rh) in rects:
        for nx in (x % w + 10, (x % w + rw - 10) % w):
            for ny in (y + rh * 0.3, y + rh * 0.7):
                nails = np.maximum(nails, P.ellipse_mask(w, h, nx, ny, 2.6, 2.6))
    P.apply_light(col, -nails * 0.45)
    out = P.blank(w, h, '#26302f')
    return P.paint(out, planks, col[:, :, :3])


def marble(base='#ece8e1', seed=5):
    """Polished white marble slabs with soft grey veins and gold inlay seams."""
    w = h = S
    q = TILE * 2
    # ridged noise: thin wandering veins (1 - |2n - 1| peaks along the noise's mid line)
    r1 = 1 - np.abs(P.fbm(w, h, 3, 6, seed, gain=0.55) * 2 - 1)
    r2 = 1 - np.abs(P.fbm(w, h, 5, 5, seed + 3, gain=0.5) * 2 - 1)
    veins = np.clip((r1 - 0.93) * 14, 0, 1) ** 1.3
    fine = np.clip((r2 - 0.9) * 10, 0, 1)
    col = P.material(w, h, base, P.fbm(w, h, 4, 4, seed + 1), 0.06)
    P.apply_light(col, -P.blur(veins, 2.5, wrap=True) * 0.12 - veins * 0.16 - fine * 0.08)
    sheen = np.clip(P.fbm(w, h, 2, 2, seed + 7) - 0.5, 0, 1)
    P.apply_light(col, sheen * 0.35)
    g = 2.0
    n = int(w / q)
    slabs = _wrap_rects(w, h, [(i * q + g, j * q + g, q - 2 * g, q - 2 * g) for i in range(n) for j in range(n)], 2)
    P.apply_light(col, P.bevel(slabs, 2, wrap=True) * 0.25)
    out = P.blank(w, h, '#c9a640')
    shine = P.fbm(w, h, 30, 2, seed + 9)
    P.apply_light(out, (shine - 0.5) * 0.4)
    return P.paint(out, slabs, col[:, :, :3])


def P_hex(c) -> str:
    c = np.clip(np.asarray(c), 0, 255).astype(int)
    return '#%02x%02x%02x' % tuple(c[:3])


FLOORS = {'paving': paving, 'checker': checker, 'grid': grid, 'deck': deck, 'marble': marble}
