// Painted environment art (D-008): one WebP atlas per venue, painted offline by scripts/art (npm run art) and inlined
// as a data URI chunk (no file paths, the single-file release keeps working). The static layer draws these when the
// venue's atlas has loaded and falls back to the vector art (venueEnv.ts) before that or if decoding fails.
import { ENV_FRAMES, ENV_K } from './envFrames';

type Loader = () => Promise<{ default: string }>;
const LOADERS: Record<string, Loader> = {
  'street-cart': () => import('../assets/env/street-cart.webp?inline'),
  'corner-diner': () => import('../assets/env/corner-diner.webp?inline'),
  'night-market': () => import('../assets/env/night-market.webp?inline'),
  'harbor-sushi': () => import('../assets/env/harbor-sushi.webp?inline'),
  'skyline-bistro': () => import('../assets/env/skyline-bistro.webp?inline'),
};

const images = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<boolean>>();
const parts = new Map<string, HTMLCanvasElement>();
let version = 0;

/** Bumps whenever a venue atlas finishes loading (the static layer cache keys on it). */
export function envVersion(): number { return version; }

/** Load (once) the atlas of a venue. Resolves true when it is ready, false if it could not load (vector fallback). */
export function loadEnv(venueId: string): Promise<boolean> {
  if (images.has(venueId)) return Promise.resolve(true);
  const known = pending.get(venueId);
  if (known) return known;
  const load = LOADERS[venueId];
  if (!load || typeof Image === 'undefined') return Promise.resolve(false);
  const p = load().then(async (m) => {
    const img = new Image();
    img.src = m.default;
    await img.decode();
    images.set(venueId, img);
    version++;
    return true;
  }).catch((e: unknown) => { console.warn('env art', venueId, e); return false; });
  pending.set(venueId, p);
  return p;
}

/** Whether the painted art of a venue is ready to draw. */
export function hasEnv(venueId: string): boolean { return images.has(venueId); }

/** Whether a venue's atlas has a given part. */
export function hasPart(venueId: string, name: string): boolean { return images.has(venueId) && !!ENV_FRAMES[venueId]?.[name]; }

/** The frame of a part cut into its own canvas (patterns need a whole image), cached. */
function part(venueId: string, name: string): HTMLCanvasElement | null {
  const key = `${venueId}/${name}`;
  const hit = parts.get(key);
  if (hit) return hit;
  const img = images.get(venueId), f = ENV_FRAMES[venueId]?.[name];
  if (!img || !f) return null;
  const cv = document.createElement('canvas');
  cv.width = f[2]; cv.height = f[3];
  cv.getContext('2d')?.drawImage(img, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
  parts.set(key, cv);
  return cv;
}

/**
 * Fill a world-px rectangle with a repeating painted part, anchored at (ax, ay) world px. Returns false (and draws
 * nothing) when the part is not available, so callers can fall back to the vector art.
 */
export function fillPart(c: CanvasRenderingContext2D, venueId: string, name: string, x: number, y: number, w: number, h: number,
  ax = 0, ay = 0): boolean {
  const cv = part(venueId, name);
  if (!cv) return false;
  const pat = c.createPattern(cv, 'repeat');
  if (!pat) return false;
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.translate(ax, ay);
  c.scale(1 / ENV_K, 1 / ENV_K);
  c.fillStyle = pat;
  c.fillRect((x - ax) * ENV_K, (y - ay) * ENV_K, w * ENV_K, h * ENV_K);
  c.restore();
  return true;
}

/** Draw a painted sprite part with its top-left at world (x, y), at its painted size ÷ ENV_K (or a given width). */
export function drawPart(c: CanvasRenderingContext2D, venueId: string, name: string, x: number, y: number, w?: number): boolean {
  const cv = part(venueId, name);
  if (!cv) return false;
  const ww = w ?? cv.width / ENV_K, hh = (ww / cv.width) * cv.height;
  c.drawImage(cv, x, y, ww, hh);
  return true;
}
