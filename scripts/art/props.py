"""Painted environment pieces (D-008): wall strips, windows, awnings, counters, edging, fences and decor.
All sizes in painted px (K px per world px, see floors.K)."""
from __future__ import annotations
import numpy as np
import paint as P
from floors import K, TILE, _wrap_rects, _label_fill, rough_edges, stone_surface


def px(world: float) -> int:
    return int(round(world * K))


# ------------------------------------------------------------------ shared object finish
def outline(mask: np.ndarray, width: float) -> np.ndarray:
    """A band just outside a mask (for cartoon outlines)."""
    grown = np.clip(P.blur(mask, width * 0.6) * 3.2, 0, 1)
    return np.clip(grown - mask, 0, 1)


def solid(w, h, mask, base, var_seed=0, var=0.12, relief=0.5, radius=3.0, grad=0.18, ink='#3a2214', ink_w=2.2,
          ink_a=0.8) -> np.ndarray:
    """A shaded cartoon solid: base colour, soft noise, top-lit gradient, bevel relief and a dark ink outline."""
    col = P.blank(w, h, base)
    if var:
        P.apply_light(col, (P.fbm(w, h, 8, 4, var_seed) - 0.5) * var * 2)
    ys = np.where(mask.any(axis=1))[0]
    if len(ys):
        y0, y1 = ys[0], ys[-1] + 1
        t = np.clip((np.arange(h) - y0) / max(1, y1 - y0), 0, 1)
        P.apply_light(col, np.repeat((0.5 - t)[:, None], w, 1) * grad * 2)
    P.apply_light(col, P.bevel(mask, radius) * relief)
    out = P.blank(w, h)
    if ink_w > 0:
        out = P.paint(out, outline(mask, ink_w), ink, ink_a)
    return P.paint(out, mask, col[:, :, :3])


def leaves(w, h, cx, cy, rx, ry, seed, n=90, dark='#2f6b34', mid='#4f9a4a', light='#8fd06a', size=7.0):
    """A leafy clump: many small rotated leaves, darker underneath, lit from the top-left, with a few highlights."""
    rng = np.random.default_rng(seed)
    out = P.blank(w, h)
    pts = []
    for _ in range(n):
        a, r = rng.uniform(0, np.pi * 2), np.sqrt(rng.uniform(0, 1))
        pts.append((cx + np.cos(a) * rx * r, cy + np.sin(a) * ry * r))
    pts.sort(key=lambda p: p[1])                 # back (top) to front (bottom)
    shadow = np.zeros((h, w), np.float32)
    for x, y in pts:
        ang = rng.uniform(0, np.pi)
        L, Wd = size * rng.uniform(0.8, 1.3), size * rng.uniform(0.45, 0.6)
        ca, sa = np.cos(ang), np.sin(ang)
        # rounded leaf with a pointed tip: an ellipse pinched toward +x
        ts = np.linspace(0, np.pi * 2, 14, endpoint=False)
        lx = L * np.cos(ts)
        ly = Wd * np.sin(ts) * (1 - 0.35 * np.cos(ts)) * np.where(np.cos(ts) > 0.85, 0.5, 1)
        poly = [(x + ca * a - sa * b, y + sa * a + ca * b) for a, b in zip(lx, ly)]
        m = P.poly_mask(w, h, poly)
        depth = np.clip((y - (cy - ry)) / (2 * ry), 0, 1)
        lit = np.clip(((cx - x) / rx * 0.5 + (cy - y) / ry * 0.6) * 0.5 + 0.5, 0, 1)
        c0 = P.mix(P.rgb(mid), P.rgb(light), lit * 0.8)
        c0 = P.mix(c0, P.rgb(dark), (1 - lit) * 0.55)
        c0 = c0 * (0.92 + rng.uniform(0, 0.16))
        out = P.paint(out, m, c0)
        shadow = np.maximum(shadow, m)
    # inner shadow between leaves: darken where the clump is dense but away from the lit rim
    dens = P.blur(shadow, 4)
    out[:, :, :3] = P.shade_rgb(out[:, :, :3], -(np.clip(dens - 0.75, 0, 1)) * 0.6)
    ink = P.paint(P.blank(w, h), outline(shadow, 1.6), '#1d3d1f', 0.75)
    return P.over(ink, out)


def stamp(dst, src, x, y):
    return P.over(dst, src, int(round(x)), int(round(y)))


# ------------------------------------------------------------------ back wall (Street Cart: bricks)
def wall_bricks(base='#6b4428', seed=21, tiles=4):
    w, h = TILE * tiles, px(128)
    bh, bw = px(16), px(48)
    rng = np.random.default_rng(seed)
    rects, tints = [], []
    for r in range(int(np.ceil(h / bh))):
        off = 0 if r % 2 else bw / 2
        for i in range(-1, int(w / bw) + 1):
            rects.append((i * bw + off, r * bh, bw, bh)); tints.append(rng.uniform(-1, 1))
    g = 2.2
    bricks = np.zeros((h, w), np.float32)
    for (x, y, rw, rh) in rects:
        if x + rw > 0 and x < w:
            bricks = np.maximum(bricks, P.rrect_mask(w, h, x + g, y + g, rw - 2 * g, rh - 2 * g, 3))
    bricks = np.clip(P.blur(bricks, 1.2) * 1.4 - 0.15, 0, 1)
    tint = np.zeros((h, w), np.float32)
    for (x, y, rw, rh), t in zip(rects, tints):
        x0, x1 = max(int(x), 0), min(int(x + rw), w)
        if x0 < x1:
            tint[int(y):int(y + rh), x0:x1] = t
    col = P.blank(w, h, '#9a5a3a')
    col[:, :, :3] = P.mix(P.rgb('#9a5a3a'), P.rgb('#b9714a'), ((tint + 1) / 2)[:, :, None])
    stone_surface(col, bricks, seed + 3, pits=0.002, crack_n=4, relief=0.5, calm=0.8)
    mortar = P.blank(w, h, '#d8c3a5')
    P.apply_light(mortar, (P.fbm(w, h, 30, 3, seed + 4) - 0.5) * 0.4)
    out = P.paint(mortar, bricks, col[:, :, :3])
    # soot toward the top, warm bounce near the counter
    t = np.linspace(0, 1, h)[:, None]
    P.apply_light(out, np.repeat(-(1 - t) * 0.25 + t * 0.06, w, 1))
    return out


def window_warm(seed=22):
    """A shop window lit from inside: wooden frame, warm glass with a soft interior, mullions, sill and a flower box."""
    ww, wh = px(1.6 * 64), px(44)
    m = px(7)
    w, h = ww + 2 * m, wh + 2 * m + px(12)
    frame = P.rrect_mask(w, h, 0, 0, w, wh + 2 * m, px(5))
    glass_m = P.rrect_mask(w, h, m, m, ww, wh, px(3))
    out = solid(w, h, frame, '#6d4123', seed, relief=0.6, ink='#2a160a')
    glass = P.blank(w, h, '#ffe1a0')
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    glow = np.exp(-(((xx - w * 0.5) / (ww * 0.45)) ** 2 + ((yy - m - wh * 0.6) / (wh * 0.6)) ** 2))
    glass[:, :, :3] = P.mix(P.rgb('#c9873e'), P.rgb('#fff0c2'), glow[:, :, None])
    # interior silhouettes: shelves and jars
    for i in range(5):
        x0 = m + ww * (0.1 + i * 0.18)
        jar = P.rrect_mask(w, h, x0, m + wh * 0.42, ww * 0.08, wh * 0.28, 4)
        glass = P.paint(glass, jar, '#a8642c', 0.55)
    shelf = P.rect_mask(w, h, m, m + wh * 0.72, ww, 4)
    glass = P.paint(glass, shelf, '#7a4520', 0.7)
    # diagonal reflection streaks
    streak = np.clip(1 - np.abs(((xx - yy * 0.6) % (ww * 0.9)) - ww * 0.18) / (ww * 0.06), 0, 1)
    glass[:, :, :3] = P.mix(glass[:, :, :3], np.array([255, 255, 255], np.float32), streak[:, :, None] * 0.35)
    out = P.paint(out, glass_m, glass[:, :, :3])
    mull = np.maximum(P.rect_mask(w, h, m + ww / 2 - 3, m, 6, wh), P.rect_mask(w, h, m, m + wh * 0.45 - 3, ww, 6))
    out = P.over(out, solid(w, h, mull * glass_m, '#6d4123', seed + 1, relief=0.4, ink_w=0))
    sill = P.rrect_mask(w, h, -2, wh + 2 * m - px(3), w + 4, px(6), 3)
    out = P.over(out, solid(w, h, sill, '#c99a62', seed + 2, ink='#3a2214'))
    box = P.rrect_mask(w, h, px(8), wh + 2 * m + px(2), w - px(16), px(9), 3)
    blooms = leaves(w, h, w / 2, wh + 2 * m + px(1), w * 0.38, px(5), seed + 3, n=70, size=6)
    out = P.over(out, blooms)
    out = P.over(out, solid(w, h, box, '#9b5a2e', seed + 4, ink='#3a1d0c'))
    rng = np.random.default_rng(seed + 5)
    for _ in range(9):
        fx, fy = rng.uniform(px(14), w - px(14)), wh + 2 * m + rng.uniform(-px(4), px(2))
        fl = P.ellipse_mask(w, h, fx, fy, 4.5, 4.5)
        out = P.over(out, solid(w, h, fl, ['#ff7a8a', '#ffd24a', '#ffffff'][_ % 3], ink_w=1.2, relief=0.4, var=0))
    return out


# ------------------------------------------------------------------ awning (stripes, scalloped hem)
def awning_stripes(accent='#f0a81c', cream='#fff1d6', seed=23):
    """Seamless 2-stripe period (64 world px): fabric folds, scalloped hem with a rim, soft top shadow."""
    w = TILE  # 64 world px = one tile = one mustard + one cream stripe
    top, bot = px(62), px(134)
    h = bot - top + px(17)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    body = (yy < bot - top).astype(np.float32)
    sc = np.zeros((h, w), np.float32)
    for i in range(-1, 3):
        sc = np.maximum(sc, P.ellipse_mask(w, h, i * px(32) + px(16), bot - top, px(16), px(16)))
    mask = np.clip(np.maximum(body, sc * (yy >= bot - top - 1)), 0, 1)
    stripe = ((xx // px(32)) % 2).astype(int)
    col = P.blank(w, h, '#000000')
    col[:, :, :3] = np.where(stripe[:, :, None] == 0, P.rgb(accent), P.rgb(cream))
    # folds: each stripe bulges (lit left edge, shaded right edge)
    u = (xx % px(32)) / px(32)
    P.apply_light(col, (0.5 - u) * 0.5 + np.sin(u * np.pi) * 0.12 - np.clip(1 - u * 8, 0, 1) * 0.25)
    # vertical gradient: shadowed under the roof, sunlit lower
    t = yy / h
    P.apply_light(col, -(1 - t) * 0.22 + t * 0.06)
    P.apply_light(col, (P.fbm(w, h, 6, 4, seed) - 0.5) * 0.10)
    # hem: rolled rim along the scallops
    rim = np.clip(mask - np.clip(P.blur(mask, 2.0) * 1.0 - 0.0, 0, 1) * 0 , 0, 1)
    edge = outline(1 - mask, 3.0) * mask
    P.apply_light(col, -edge * 0.3)
    out = P.paint(P.blank(w, h), outline(mask, 2.0), '#5a3418', 0.85)
    out = P.paint(out, mask, col[:, :, :3])
    return out


# ------------------------------------------------------------------ counter (Street Cart: warm wood)
def counter_wood(top='#a4552f', front='#5e2f18', trim='#3e1f0f', seed=24, tiles=4):
    """Seamless counter strip: plank work surface (34 world px) over a boarded front (20) with a trim rail."""
    w = TILE * tiles
    ht, hf = px(34), px(20)
    y0 = px(10)
    h = y0 + ht + hf
    out = P.blank(w, h)
    # surface planks running along the counter
    rects = []
    rng = np.random.default_rng(seed)
    for r in range(3):
        x = rng.uniform(0, w)
        rects += [((x) % w, y0 + r * ht / 3, w * 0.6, ht / 3), ((x + w * 0.6) % w, y0 + r * ht / 3, w * 0.4, ht / 3)]
    planks = _wrap_rects(w, h, [(x + 1.4, y + 1.4, rw - 2.8, rh - 2.8) for x, y, rw, rh in rects], 2)
    planks *= (np.arange(h) >= y0)[:, None]
    tint = _label_fill(w, h, rects, rng.uniform(-1, 1, len(rects)))
    grain = P.fbm(w, h, 3, 6, seed + 1, aspect=12)
    lines = np.clip((1 - np.abs(P.fbm(w, h, 2, 5, seed + 2, aspect=16) * 2 - 1) - 0.88) * 7, 0, 1)
    col = P.blank(w, h, top)
    P.apply_light(col, (grain - 0.5) * 0.55 + tint * 0.12 - lines * 0.35)
    P.apply_light(col, P.bevel(planks, 2.0, wrap=True) * 0.5)
    # a soft sheen band on the surface
    t = (np.arange(h) - y0) / ht
    P.apply_light(col, np.repeat(np.clip(0.35 - np.abs(t - 0.3), 0, 1)[:, None] * 0.5, w, 1))
    surf = np.zeros((h, w), np.float32); surf[y0:y0 + ht] = 1
    out = P.paint(out, surf, '#3b2112')
    out = P.paint(out, planks, col[:, :, :3])
    # front: vertical boards, darker, shaded under the lip
    fr = P.blank(w, h, front)
    xx = np.arange(w)[None, :].repeat(h, 0)
    bw = px(16)
    u = (xx % bw) / bw
    P.apply_light(fr, (0.5 - u) * 0.16 + (P.fbm(w, h, 3, 5, seed + 3, aspect=0.1) - 0.5) * 0.25)
    seam = np.clip(1.6 - np.abs(xx % bw - 0.5), 0, 1)
    P.apply_light(fr, -seam * 0.45)
    ty = (np.arange(h) - (y0 + ht)) / hf
    P.apply_light(fr, np.repeat(-np.clip(1 - ty * 3, 0, 1)[:, None] * 0.35, w, 1))
    front_m = np.zeros((h, w), np.float32); front_m[y0 + ht:] = 1
    out = P.paint(out, front_m, fr[:, :, :3])
    # trim rail at the lip
    rail = np.zeros((h, w), np.float32); rail[y0 + ht - 2:y0 + ht + px(3)] = 1
    rc = P.blank(w, h, trim)
    ry = (np.arange(h) - (y0 + ht - 2)) / px(4)
    P.apply_light(rc, np.repeat((0.5 - np.clip(ry, 0, 1))[:, None] * 0.7, w, 1))
    out = P.paint(out, rail, rc[:, :, :3])
    # shadow of the awning/lip on the very top
    top_sh = np.zeros((h, w), np.float32); top_sh[:y0 + px(4)] = np.linspace(0.6, 0, y0 + px(4))[:, None]
    P.apply_light(out, -top_sh * 0.5)
    return out


def cabinet(side='#b98552', seed=25):
    """A closed side cabinet cell (no work surface): framed door panel."""
    w = TILE
    h = px(10) + px(34) + px(20)
    m = np.zeros((h, w), np.float32); m[px(10):] = 1
    out = solid(w, h, m, side, seed, relief=0.3, ink_w=0, grad=0.25)
    door = P.rrect_mask(w, h, px(8), px(16), w - px(16), h - px(22), 4)
    out = P.over(out, solid(w, h, door, side, seed + 1, relief=0.7, ink='#5a3418', ink_w=1.5, ink_a=0.6))
    knob = P.ellipse_mask(w, h, w - px(15), h * 0.62, 4, 4)
    return P.over(out, solid(w, h, knob, '#e8c070', relief=0.8, ink_w=1, var=0))


# ------------------------------------------------------------------ side edging and the street edge
def planter(seed=26, flowers=4):
    """Wooden planter box overflowing with leaves and a few flowers (one tile)."""
    w = h = TILE
    box = P.rrect_mask(w, h, px(4), px(30), w - px(8), px(30), px(3))
    out = P.blank(w, h)
    out = P.over(out, P.drop_shadow(w, h, box, 4, 6, 4, 0.35))
    bx = solid(w, h, box, '#8a5530', seed, relief=0.5, ink='#3a1d0c')
    slats = np.zeros((h, w), np.float32)
    for k in range(3):
        slats = np.maximum(slats, P.rect_mask(w, h, px(4), px(30) + k * px(10), w - px(8), 2))
    bx = P.paint(bx, slats * box, '#4a2a12', 0.6)
    out = P.over(out, bx)
    out = P.over(out, leaves(w, h, w * 0.5, px(26), w * 0.46, px(17), seed + 1, n=170, size=px(3.0)))
    rng = np.random.default_rng(seed + 2)
    for i in range(flowers):
        fx, fy = rng.uniform(px(12), w - px(12)), rng.uniform(px(14), px(32))
        out = P.over(out, solid(w, h, P.ellipse_mask(w, h, fx, fy, 5.5, 5.5), ['#ff8fa3', '#ffd24a', '#ffffff', '#ff8fa3'][i],
                                ink_w=1.2, relief=0.5, var=0))
    return out


def picket(seed=27):
    """One tile of picket fence (two rails, three pointed pickets), transparent elsewhere."""
    w = h = TILE
    out = P.blank(w, h)
    m = np.zeros((h, w), np.float32)
    rails = np.maximum(P.rect_mask(w, h, 0, px(18), w, px(8)), P.rect_mask(w, h, 0, px(38), w, px(8)))
    for ox in (6, 30, 54):
        cx = px(ox)
        pk = P.poly_mask(w, h, [(cx - px(3.5), px(56)), (cx - px(3.5), px(10)), (cx, px(5)), (cx + px(3.5), px(10)), (cx + px(3.5), px(56))])
        m = np.maximum(m, pk)
    allm = np.maximum(m, rails)
    out = P.over(out, P.drop_shadow(w, h, allm, 6, 8, 3, 0.3))
    out = P.over(out, solid(w, h, rails, '#a8743f', seed, relief=0.5, ink='#3a1d0c', grad=0.1))
    out = P.over(out, solid(w, h, m, '#c48a4e', seed + 1, relief=0.6, ink='#3a1d0c', grad=0.3))
    return out


# ------------------------------------------------------------------ decor
def crate(seed=28):
    w, h = TILE, TILE
    out = P.blank(w, h)
    box = P.rrect_mask(w, h, px(9), px(22), px(46), px(36), 3)
    out = P.over(out, P.drop_shadow(w, h, box, 4, 6, 4, 0.35))
    out = P.over(out, solid(w, h, box, '#b07a42', seed, relief=0.5, ink='#3a1d0c'))
    sl = np.zeros((h, w), np.float32)
    for k in (1, 2):
        sl = np.maximum(sl, P.rect_mask(w, h, px(9), px(22) + k * px(12), px(46), 2))
    out = P.paint(out, sl * box, '#5a3418', 0.6)
    rng = np.random.default_rng(seed)
    for i in range(7):
        fx, fy = px(14) + i * px(6) + rng.uniform(-3, 3), px(20) - rng.uniform(0, px(6))
        col = ['#ffb627', '#ff8c1a', '#ffd24a'][i % 3]
        out = P.over(out, solid(w, h, P.ellipse_mask(w, h, fx, fy, px(4.6), px(4.6)), col, ink_w=1.3, relief=0.7, var=0.05))
    return out


def menu_board(seed=29):
    w, h = TILE, TILE
    out = P.blank(w, h)
    fr = P.rrect_mask(w, h, px(6), px(3), px(52), px(46), 4)
    out = P.over(out, P.drop_shadow(w, h, fr, 4, 6, 4, 0.35))
    out = P.over(out, solid(w, h, fr, '#6d4123', seed, relief=0.6, ink='#2a160a'))
    board = P.rrect_mask(w, h, px(10), px(7), px(44), px(38), 2)
    bc = P.blank(w, h, '#2f3b34')
    P.apply_light(bc, (P.fbm(w, h, 10, 4, seed + 1) - 0.5) * 0.25)
    out = P.paint(out, board, bc[:, :, :3])
    rng = np.random.default_rng(seed + 2)
    chalk = np.zeros((h, w), np.float32)
    for k in range(4):   # abstract chalk lines (no text): a dish doodle + price dashes
        y = px(14) + k * px(8)
        x0, x1 = px(15), px(15) + (px(26) if k % 2 else px(34))
        for x in np.linspace(x0, x1, 30):
            chalk[int(y + rng.normal(0, 0.6)), int(x)] = 1
    chalk = np.clip(P.blur(chalk, 0.9) * 3, 0, 1)
    out = P.paint(out, chalk * board, '#f4ecd8', 0.9)
    return out


def potted_plant(seed=30):
    w, h = TILE, TILE
    out = P.blank(w, h)
    pot = P.poly_mask(w, h, [(px(18), px(36)), (px(46), px(36)), (px(42), px(58)), (px(22), px(58))])
    out = P.over(out, P.drop_shadow(w, h, pot, 4, 5, 4, 0.35))
    out = P.over(out, leaves(w, h, w / 2, px(24), px(17), px(15), seed, n=130, size=px(3.2)))
    out = P.over(out, solid(w, h, pot, '#c0603a', seed + 1, relief=0.6, ink='#4a1d0c'))
    rim = P.rrect_mask(w, h, px(16), px(34), px(32), px(5), 2)
    return P.over(out, solid(w, h, rim, '#d4744a', seed + 2, relief=0.6, ink='#4a1d0c', ink_w=1.4))


def lamp_post(accent='#f2b632', seed=31):
    """Iron lamp post with a glowing lantern head (drawn from 20 world px above its tile)."""
    w, h = TILE, px(64 + 34)
    oy = px(34)    # the tile top sits this far down the sprite
    out = P.blank(w, h)
    post = P.rrect_mask(w, h, px(29), oy - px(14), px(6), px(62), 2)
    base = P.rrect_mask(w, h, px(23), oy + px(44), px(18), px(7), 3)
    out = P.over(out, P.drop_shadow(w, h, np.maximum(post, base), 5, 4, 4, 0.3))
    out = P.over(out, solid(w, h, post, '#33343c', seed, relief=0.7, ink='#111111', grad=0.2))
    out = P.over(out, solid(w, h, base, '#3d3e47', seed + 1, relief=0.7, ink='#111111'))
    cx, cy = px(32), oy - px(22)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    halo = np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (px(16) ** 2)))
    hl = P.blank(w, h, '#ffe39a'); hl[:, :, 3] = halo * 150
    out = P.over(out, hl)
    cage = P.rrect_mask(w, h, cx - px(9), cy - px(11), px(18), px(22), px(5))
    out = P.over(out, solid(w, h, cage, '#2b2c33', seed + 2, relief=0.5, ink='#111111'))
    glass = P.rrect_mask(w, h, cx - px(6.5), cy - px(8), px(13), px(16), px(4))
    gl = P.blank(w, h, '#fff2c4')
    core = np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (px(6) ** 2)))
    gl[:, :, :3] = P.mix(P.rgb(accent), P.rgb('#fffbe8'), core[:, :, None])
    out = P.paint(out, glass, gl[:, :, :3])
    cap = P.poly_mask(w, h, [(cx - px(11), cy - px(10)), (cx, cy - px(17)), (cx + px(11), cy - px(10))])
    return P.over(out, solid(w, h, cap, '#2b2c33', seed + 3, relief=0.6, ink='#111111', ink_w=1.4))


def register(accent='#d9572b', seed=32):
    w, h = TILE, px(64 + 8)
    oy = px(8)
    out = P.blank(w, h)
    body = P.rrect_mask(w, h, px(10), oy - px(6), px(44), px(34), px(6))
    out = P.over(out, P.drop_shadow(w, h, body, 3, 5, 3, 0.35))
    out = P.over(out, solid(w, h, body, '#3d3d46', seed, relief=0.6, ink='#141418'))
    scr = P.rrect_mask(w, h, px(16), oy, px(32), px(12), 3)
    sc = P.blank(w, h, '#7fd1b9')
    P.apply_light(sc, np.repeat(np.linspace(0.3, -0.2, h)[:, None], w, 1))
    out = P.paint(out, scr, sc[:, :, :3])
    for k in range(3):
        key = P.rrect_mask(w, h, px(16 + k * 12), oy + px(16), px(8), px(5), 2)
        out = P.over(out, solid(w, h, key, '#e8e2d6', relief=0.6, ink_w=1, var=0))
    drawer = P.rrect_mask(w, h, px(8), oy + px(24), px(48), px(16), 4)
    return P.over(out, solid(w, h, drawer, accent, seed + 1, relief=0.6, ink='#4a1d0c'))
