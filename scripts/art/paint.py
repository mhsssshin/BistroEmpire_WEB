"""Painting helpers for the baked environment art (D-008). numpy + Pillow only, deterministic (fixed seeds).

Images are float32 arrays H x W x 4 (RGBA, 0..255, straight alpha). Everything that tiles is built from periodic noise
so it wraps seamlessly."""
from __future__ import annotations
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SS = 3  # supersampling for shape masks


# ------------------------------------------------------------------ basics
def rgb(h: str) -> np.ndarray:
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def blank(w: int, h: int, color: str | None = None, a: float = 0) -> np.ndarray:
    im = np.zeros((h, w, 4), np.float32)
    if color:
        im[:, :, :3] = rgb(color)
        im[:, :, 3] = 255 if a == 0 else a
    return im


def mix(a, b, t):
    return a + (b - a) * t


def over(dst: np.ndarray, src: np.ndarray, x: int = 0, y: int = 0, alpha: float = 1.0) -> np.ndarray:
    """Composite src over dst at (x, y) (clipped)."""
    H, W = dst.shape[:2]
    h, w = src.shape[:2]
    x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, W), min(y + h, H)
    if x0 >= x1 or y0 >= y1:
        return dst
    s = src[y0 - y:y1 - y, x0 - x:x1 - x]
    d = dst[y0:y1, x0:x1]
    sa = s[:, :, 3:4] / 255 * alpha
    da = d[:, :, 3:4] / 255
    oa = sa + da * (1 - sa)
    oc = (s[:, :, :3] * sa + d[:, :, :3] * da * (1 - sa)) / np.maximum(oa, 1e-6)
    d[:, :, :3] = oc
    d[:, :, 3:4] = oa * 255
    return dst


def paint(dst: np.ndarray, mask: np.ndarray, color, alpha: float = 1.0) -> np.ndarray:
    """Fill colour (hex, rgb array, or H x W x 3 array) through a 0..1 mask over dst."""
    col = rgb(color) if isinstance(color, str) else np.asarray(color, np.float32)
    src = np.zeros_like(dst)
    src[:, :, :3] = col
    src[:, :, 3] = np.clip(mask, 0, 1) * 255
    return over(dst, src, 0, 0, alpha)


def _box1d(a: np.ndarray, r: int, axis: int) -> np.ndarray:
    """Box filter of radius r along one axis of an already padded array (valid part has the same size minus 2r)."""
    c = np.cumsum(a, axis=axis, dtype=np.float64)
    c = np.concatenate([np.zeros_like(np.take(c, [0], axis=axis)), c], axis=axis)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, n + 1), axis=axis)
    lo = np.take(c, np.arange(0, n - 2 * r), axis=axis)
    return ((hi - lo) / (2 * r + 1)).astype(np.float32)


def blur(a: np.ndarray, r: float, wrap: bool = False) -> np.ndarray:
    """Approximate Gaussian blur (sigma ~ r) of a 2-D array, or of each channel of a 3-D one; wrap=True for tiles."""
    if r <= 0.3:
        return a
    if a.ndim == 3:
        return np.dstack([blur(a[:, :, i], r, wrap) for i in range(a.shape[2])])
    # three box passes: each box radius b gives variance b(b+1)/3; pick b so 3 passes ~ sigma^2
    b = max(1, int(round((np.sqrt(4 * r * r + 1) - 1) / 2)))
    out = a.astype(np.float32)
    mode = 'wrap' if wrap else 'edge'
    for _ in range(3):
        out = _box1d(np.pad(out, ((0, 0), (b, b)), mode=mode), b, 1)
        out = _box1d(np.pad(out, ((b, b), (0, 0)), mode=mode), b, 0)
    return out


# ------------------------------------------------------------------ noise
def value_noise(w: int, h: int, cells_x: int, cells_y: int, seed: int) -> np.ndarray:
    """Periodic smooth value noise in 0..1 (wraps at w x h)."""
    rng = np.random.default_rng(seed)
    g = rng.random((cells_y, cells_x)).astype(np.float32)
    ys = np.arange(h, dtype=np.float32) / h * cells_y
    xs = np.arange(w, dtype=np.float32) / w * cells_x
    y0 = np.floor(ys).astype(int); x0 = np.floor(xs).astype(int)
    ty = ys - y0; tx = xs - x0
    ty = ty * ty * (3 - 2 * ty); tx = tx * tx * (3 - 2 * tx)
    y1 = (y0 + 1) % cells_y; x1 = (x0 + 1) % cells_x
    y0 %= cells_y; x0 %= cells_x
    a = g[np.ix_(y0, x0)]; b = g[np.ix_(y0, x1)]; c = g[np.ix_(y1, x0)]; d = g[np.ix_(y1, x1)]
    top = a + (b - a) * tx[None, :]
    bot = c + (d - c) * tx[None, :]
    return top + (bot - top) * ty[:, None]


def fbm(w: int, h: int, base: int, octaves: int, seed: int, gain: float = 0.5, aspect: float = 1.0) -> np.ndarray:
    """Fractal periodic noise, 0..1. `base` cells across the width; aspect > 1 stretches along x (wood grain)."""
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        cx = max(1, int(round(base * 2 ** o / aspect)))
        cy = max(1, int(round(base * 2 ** o * h / w)))
        out += value_noise(w, h, cx, cy, seed + o * 101) * amp
        tot += amp
        amp *= gain
    return out / tot


# ------------------------------------------------------------------ shapes (antialiased masks)
def _mask(w: int, h: int, draw_fn) -> np.ndarray:
    im = Image.new('L', (w * SS, h * SS), 0)
    draw_fn(ImageDraw.Draw(im), SS)
    im = im.resize((w, h), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def rrect_mask(w: int, h: int, x: float, y: float, rw: float, rh: float, r: float) -> np.ndarray:
    return _mask(w, h, lambda d, s: d.rounded_rectangle([x * s, y * s, (x + rw) * s - 1, (y + rh) * s - 1], radius=r * s, fill=255))


def ellipse_mask(w: int, h: int, cx: float, cy: float, rx: float, ry: float) -> np.ndarray:
    return _mask(w, h, lambda d, s: d.ellipse([(cx - rx) * s, (cy - ry) * s, (cx + rx) * s, (cy + ry) * s], fill=255))


def poly_mask(w: int, h: int, pts) -> np.ndarray:
    return _mask(w, h, lambda d, s: d.polygon([(px * s, py * s) for px, py in pts], fill=255))


def rect_mask(w: int, h: int, x: float, y: float, rw: float, rh: float) -> np.ndarray:
    return rrect_mask(w, h, x, y, rw, rh, 0.01)


# ------------------------------------------------------------------ lighting
def bevel(mask: np.ndarray, radius: float, light=(-0.6, -0.8), wrap: bool = False) -> np.ndarray:
    """Pillow-shaped relief of a mask: -1 (shadow side) .. +1 (lit side), light from the top-left by default."""
    hgt = blur(mask, radius, wrap)
    if wrap:   # central differences that wrap, so tiles have no seam column/row at their borders
        gx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * 0.5
        gy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * 0.5
    else:
        gy, gx = np.gradient(hgt)
    n = np.sqrt(gx * gx + gy * gy) + 1e-6
    k = (gx * light[0] + gy * light[1]) / n
    edge = np.clip(n * radius * 2.2, 0, 1)
    return -k * edge * mask


def shade_rgb(col: np.ndarray, amt: np.ndarray) -> np.ndarray:
    """amt > 0 lightens toward a warm white, < 0 darkens toward a warm brown (2-D amt broadcast over RGB)."""
    a = amt[:, :, None] if np.ndim(amt) == 2 else amt
    light = np.array([255, 246, 228], np.float32)
    dark = np.array([40, 22, 14], np.float32)
    return np.where(a >= 0, col + (light - col) * np.clip(a, 0, 1), col + (dark - col) * np.clip(-a, 0, 1))


def material(w: int, h: int, base: str, var: np.ndarray, var_amt: float) -> np.ndarray:
    """Base colour modulated by a 0..1 variation field (centred), as an opaque image."""
    im = blank(w, h, base)
    im[:, :, :3] = shade_rgb(im[:, :, :3], (var - 0.5) * 2 * var_amt)
    return im


def apply_light(im: np.ndarray, amt: np.ndarray) -> np.ndarray:
    im[:, :, :3] = shade_rgb(im[:, :, :3], amt)
    return im


def drop_shadow(w: int, h: int, mask: np.ndarray, dx: float, dy: float, r: float, a: float) -> np.ndarray:
    m = np.roll(np.roll(mask, int(round(dy)), 0), int(round(dx)), 1)
    m = blur(m, r) * a
    sh = blank(w, h)
    sh[:, :, :3] = rgb('#2a140a')
    sh[:, :, 3] = np.clip(m, 0, 1) * 255
    return sh


# ------------------------------------------------------------------ io
def save_png(path, im: np.ndarray) -> None:
    Image.fromarray(np.clip(im, 0, 255).astype(np.uint8), 'RGBA').save(path)


def to_pil(im: np.ndarray) -> Image.Image:
    return Image.fromarray(np.clip(im, 0, 255).astype(np.uint8), 'RGBA')
