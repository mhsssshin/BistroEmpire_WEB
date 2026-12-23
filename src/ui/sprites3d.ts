// 3D-rendered sprite sheet (D-009): characters, dishes, tables and stations pre-rendered offline in Blender from CC0
// Kenney models (scripts/art/build_sprites.py) into one WebP with a frame table. Frames are resampled into the runtime
// atlas at the backing scale on first use; until the sheet has decoded, callers fall back to the code-drawn art.
import { atlas } from './atlas';
import { SPRITE3D } from './sprite3dFrames';

let sheet: HTMLImageElement | null = null;
let pending: Promise<void> | null = null;

/** Decode the sheet once (idempotent). Resolves when it can be drawn, or quietly on failure (fallback art stays). */
export function loadSprites3d(): Promise<void> {
  if (pending) return pending;
  pending = (async () => {
    try {
      const url = (await import('../assets/sprites/sprites3d.webp?inline')).default as string;
      if (!url) return;
      const im = new Image();
      im.src = url;
      await im.decode();
      sheet = im;
    } catch (e) {
      console.warn('sprites3d: load failed, keeping code-drawn art', e);
    }
  })();
  return pending;
}

export function has3d(): boolean { return sheet !== null; }

/**
 * Draw frame `name` with its anchor at world (wx, wy), mirrored when `flip`, at `scale` × its natural world size.
 * The frame is resampled once into the runtime sprite atlas at the backing scale (high-quality smoothing, mirrored
 * copies get their own key) and blitted 1:1 after that, so a busy venue costs what the code-drawn sprites did.
 * Returns false (and draws nothing) when the sheet or the frame is missing, so the caller can draw its fallback.
 */
export function draw3d(c: CanvasRenderingContext2D, name: string, wx: number, wy: number, flip = false, scale = 1): boolean {
  const f = SPRITE3D[name];
  const im = sheet;
  if (!im || !f) return false;
  const [x, y, w, h, ax, ay, k] = f;
  const s = k * scale;
  const x0 = flip ? -(w - ax) * s : -ax * s, y0 = -ay * s;
  atlas.draw(c, `3d|${name}|${scale}|${flip ? 1 : 0}`, wx, wy, x0, y0, w * s, h * s, (g) => {
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    if (flip) g.scale(-1, 1);
    g.drawImage(im, x, y, w, h, -ax * s, -ay * s, w * s, h * s);
  });
  return true;
}

/** Soft contact shadow under a standing character (the renders have none, so they would float). */
export function footShadow(c: CanvasRenderingContext2D, wx: number, wy: number, rx = 15, ry = 5.5): void {
  c.fillStyle = 'rgba(45, 25, 12, 0.24)';
  c.beginPath();
  c.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}
