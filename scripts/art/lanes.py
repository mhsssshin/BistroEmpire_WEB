"""Painted service lanes (D-008): seamless strips LANE_W tiles wide x 1 tile, the walkway in front of the counter."""
from __future__ import annotations
import numpy as np
import paint as P
from floors import TILE, _wrap_rects, _label_fill, rough_edges, stone_surface

LANE_TILES = 4
W, H = TILE * LANE_TILES, TILE


def _wood(w, h, base, seed, rects, gap=1.6, r=2.5, light=0.45, gap_col='#2b170c'):
    rng = np.random.default_rng(seed)
    boards = _wrap_rects(w, h, [(x + gap, y + gap, rw - 2 * gap, rh - 2 * gap) for x, y, rw, rh in rects], r)
    tint = _label_fill(w, h, rects, rng.uniform(-1, 1, len(rects)))
    grain = P.fbm(w, h, 3, 6, seed + 1, aspect=12)
    lines = np.clip((1 - np.abs(P.fbm(w, h, 2, 5, seed + 2, aspect=16) * 2 - 1) - 0.88) * 7, 0, 1)
    col = P.blank(w, h, base)
    P.apply_light(col, (grain - 0.5) * 0.4 + tint * 0.12 - lines * 0.28)
    P.apply_light(col, P.bevel(boards, 2.2, wrap=True) * light)
    out = P.blank(w, h, gap_col)
    return P.paint(out, boards, col[:, :, :3])


def planks(seed=11):
    """Light honey deck boards running toward the counter (across the lane), so the lane reads apart from the
    lengthwise counter top."""
    rects = []
    bw = TILE / 3
    for i in range(int(round(W / bw))):
        rects.append((i * bw, 0, bw, H))
    im = _wood(H, W, '#c4955f', seed, [(y, x, h, w) for (x, y, w, h) in rects], gap=0.9, light=0.25, gap_col='#6e4426')   # paint lengthwise, rotate
    return np.ascontiguousarray(np.rot90(im, 1))


def boards(seed=12):
    """Dark stained boards with an amber reflection from the lanterns."""
    rects = []
    rng = np.random.default_rng(seed)
    for r in range(4):
        x = rng.uniform(0, W)
        rects += [((x) % W, r * H / 4, W * 0.5, H / 4), ((x + W * 0.5) % W, r * H / 4, W * 0.5, H / 4)]
    im = _wood(W, H, '#5b3a2a', seed, rects, light=0.35)
    glow = np.clip(P.fbm(W, H, 4, 3, seed + 5) - 0.4, 0, 1)
    im[:, :, :3] += glow[:, :, None] * np.array([80, 44, 10], np.float32)
    return im


def chequer(seed=13):
    """Black-and-white diner tile band."""
    q = TILE / 4
    yy, xx = np.mgrid[0:H, 0:W]
    cell = ((xx // q).astype(int) + (yy // q).astype(int)) % 2
    col = P.blank(W, H, '#000000')
    col[:, :, :3] = np.where(cell[:, :, None] == 1, P.rgb('#2a2a30'), P.rgb('#f4f1ea'))
    P.apply_light(col, (P.fbm(W, H, 8, 4, seed) - 0.5) * 0.12)
    n_x, n_y = int(W / q), int(H / q)
    tiles = _wrap_rects(W, H, [(i * q + 1.5, j * q + 1.5, q - 3, q - 3) for i in range(n_x) for j in range(n_y)], 3)
    P.apply_light(col, P.bevel(tiles, 2.2, wrap=True) * 0.45)
    sheen = np.clip(P.fbm(W, H, 3, 2, seed + 3) - 0.55, 0, 1)
    P.apply_light(col, sheen * 0.5 * tiles)
    return P.paint(P.blank(W, H, '#9d968c'), tiles, col[:, :, :3])


def tatami(seed=14):
    """Woven rush mats with dark cloth borders (top and bottom)."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    weave = (np.sin(xx * 1.9) * 0.5 + 0.5) * 0.6 + (P.fbm(W, H, 40, 2, seed) - 0.5) * 0.5
    col = P.blank(W, H, '#cdb98a')
    P.apply_light(col, (weave - 0.3) * 0.25 + (P.fbm(W, H, 4, 3, seed + 1) - 0.5) * 0.15)
    mats = _wrap_rects(W, H, [(i * TILE * 2 + 2, 10, TILE * 2 - 4, H - 20) for i in range(LANE_TILES // 2)], 2)
    P.apply_light(col, P.bevel(mats, 2.5, wrap=True) * 0.35)
    out = P.blank(W, H, '#2f4a52')
    P.apply_light(out, (P.fbm(W, H, 30, 3, seed + 2) - 0.5) * 0.3)
    return P.paint(out, mats, col[:, :, :3])


def parquet(seed=15):
    """Herringbone walnut with a gold inlay along the counter."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    u = TILE / 4
    # herringbone: two board directions alternating along x + y diagonals
    a = ((xx + yy) // (u * 2)).astype(int)
    b = ((xx - yy) // (u * 2)).astype(int)
    dirn = (a + b) % 2
    hue = P.value_noise(W, H, int(W / u), int(H / u), seed)
    col = P.blank(W, H, '#6b4a2e')
    grain_x = P.fbm(W, H, 3, 5, seed + 1, aspect=10)
    grain_y = np.rot90(P.fbm(H, W, 3, 5, seed + 2, aspect=10)) if H == W else P.fbm(W, H, 10, 5, seed + 2)
    grain = np.where(dirn == 1, grain_x, grain_y)
    P.apply_light(col, (grain - 0.5) * 0.35 + (hue - 0.5) * 0.25)
    seams = np.minimum(np.abs(((xx + yy) % (u * 2)) - 1), np.abs(((xx - yy) % (u * 2)) - 1))
    P.apply_light(col, -np.clip(1.5 - seams, 0, 1) * 0.35)
    inlay = P.rect_mask(W, H, 0, 5, W, 5)
    gold = P.blank(W, H, '#d4af37')
    P.apply_light(gold, (P.fbm(W, H, 40, 2, seed + 3) - 0.5) * 0.5)
    return P.paint(col, inlay, gold[:, :, :3])


LANES = {'planks': planks, 'chequer': chequer, 'boards': boards, 'tatami': tatami, 'parquet': parquet}
