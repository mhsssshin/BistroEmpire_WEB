// Paint pass for baked sprites (D-008): the code-drawn characters and dishes get volume, a top-left key light, a warm
// rim on the lit edge and a soft ink outline, computed once at bake time from the sprite's own alpha. Only solid pixels
// are lit and outlined, so the soft ground shadows and steam stay as drawn. Pure pixel math on an ImageData; the
// per-frame cost is zero (the result lives in the atlas page).

const LIGHT = [255, 246, 228];
const DARK = [40, 22, 14];
const RIM = [255, 250, 235];
const INK = [42, 22, 12];

/** 2-pass box blur (a smooth tent, sigma ≈ r) of a w × h float field, clamped at the edges. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const b = Math.max(1, Math.round(r * 1.2));
  let a = src.slice(), t = new Float32Array(w * h);
  const norm = 1 / (2 * b + 1);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {           // horizontal
      const row = y * w;
      let acc = 0;
      for (let k = -b; k <= b; k++) acc += a[row + Math.min(w - 1, Math.max(0, k))]!;
      for (let x = 0; x < w; x++) {
        t[row + x] = acc * norm;
        acc += a[row + Math.min(w - 1, x + b + 1)]! - a[row + Math.max(0, x - b)]!;
      }
    }
    for (let x = 0; x < w; x++) {           // vertical
      let acc = 0;
      for (let k = -b; k <= b; k++) acc += t[Math.min(h - 1, Math.max(0, k)) * w + x]!;
      for (let y = 0; y < h; y++) {
        a[y * w + x] = acc * norm;
        acc += t[Math.min(h - 1, y + b + 1) * w + x]! - t[Math.max(0, y - b) * w + x]!;
      }
    }
  }
  return a;
}

/**
 * Light the sprite in `img` (non-premultiplied RGBA). `s` is the backing scale (px per world px): radii are in world
 * px so the look is the same at DPR 1 and 2.
 */
export function paintSprite(img: ImageData, s: number): void {
  const { width: w, height: h, data: d } = img;
  const n = w * h;
  if (n === 0) return;
  const A = new Float32Array(n), S = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = d[i * 4 + 3]! / 255;
    A[i] = a;
    S[i] = Math.min(1, Math.max(0, (a - 0.55) * 4));
  }
  const r1 = 1.6 * s;
  // three blurs: height field, its wider blur (core roundness) and a tight one shared by the rim and the outline
  const H = blur(S, w, h, r1), core = blur(H, w, h, 2.6 * s), edge = blur(S, w, h, 0.7 * s), grown = edge;
  const steep = r1 * 2.5;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, p = i * 4;
      const sol = S[i]!;
      // outline first: ink just outside the solid shape, under whatever was drawn there (shadows keep their tone)
      const ink = Math.min(1, Math.max(0, Math.min(1, grown[i]! * 3) - A[i]!)) * 0.9;
      if (sol <= 0) {
        if (ink > 0.01) {
          const pa = A[i]!, oa = pa + ink * (1 - pa);
          for (let c = 0; c < 3; c++) d[p + c] = (d[p + c]! * pa + INK[c]! * ink * (1 - pa)) / oa;
          d[p + 3] = oa * 255;
        }
        continue;
      }
      const gx = H[y * w + Math.min(w - 1, x + 1)]! - H[y * w + Math.max(0, x - 1)]!;
      const gy = H[Math.min(h - 1, y + 1) * w + x]! - H[Math.max(0, y - 1) * w + x]!;
      const g = Math.sqrt(gx * gx + gy * gy) + 1e-6;
      const lam = ((gx * 0.6 + gy * 0.8) / g) * Math.min(1, g * steep);   // + on edges facing the top-left light
      const amt = (lam * 0.28 + (core[i]! - 0.6) * 0.18) * sol;
      for (let c = 0; c < 3; c++) {
        const v = d[p + c]!;
        d[p + c] = amt >= 0 ? v + (LIGHT[c]! - v) * Math.min(1, amt) : v + (DARK[c]! - v) * Math.min(1, -amt);
      }
      const rim = Math.min(0.5, Math.max(0, lam) * Math.max(0, 1 - edge[i]!) * 4) * sol;
      if (rim > 0) for (let c = 0; c < 3; c++) d[p + c] = d[p + c]! + (RIM[c]! - d[p + c]!) * rim;
    }
  }
}
