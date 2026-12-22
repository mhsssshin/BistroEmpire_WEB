// Full-viewport adaptive stage (v1.1 UI overhaul, ARCHITECTURE §5). The canvas covers the whole container at every
// aspect ratio — no letterbox — so a phone in portrait gets a tall view instead of a 219 px strip. Logical units are
// world pixels (64 per tile): the shorter side of the viewport always spans VIEW_SHORT logical px (portrait a little
// more, so a tile stays thumb-sized), the longer side follows the aspect ratio. The backing store is CSS size ×
// min(DPR, 2) and every draw call happens in logical units through the transform set by begin(). Size is re-checked on
// every known trigger and once per frame, because CrazyGames iframes and mobile browsers do not always fire resize.

/** Reference logical size of the classic 16:9 frame; the DOM still derives --ui-scale from it. */
export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;
export const MAX_DPR = 2;
/** Logical px across the shorter viewport side (landscape: 10 tiles tall — characters 1.1–1.7× the old 16:9 frame). */
export const VIEW_SHORT = 640;
/** Portrait phones: logical px across the width (9 tiles). */
export const VIEW_SHORT_PORTRAIT = 576;
/** Smallest on-screen tile (CSS px): phones in landscape / portrait. */
export const MIN_TILE_CSS = 50;
export const MIN_TILE_CSS_PORTRAIT = 46;

export class Stage {
  readonly ctx: CanvasRenderingContext2D;
  cssW = 0;
  cssH = 0;
  dpr = 1;
  /** Backing-store pixels per logical pixel. */
  scale = 1;
  /** Logical size of the view (world px the camera shows). */
  logicalW = LOGICAL_W;
  logicalH = LOGICAL_H;
  /** CSS px per logical px. */
  cssPerLogical = 1;
  /** The canvas fills the container; kept for DOM layers that used to find a letterboxed stage. */
  offsetX = 0;
  offsetY = 0;
  /** Number of layouts done (static caches rebuild when this changes). */
  layoutVersion = 0;
  private lastKey = '';
  private dprQuery: MediaQueryList | null = null;

  constructor(private root: HTMLElement, private frameEl: HTMLElement, readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D not available');
    this.ctx = ctx;
    const check = () => this.check();
    addEventListener('resize', check);
    addEventListener('orientationchange', () => { check(); setTimeout(check, 250); });
    window.visualViewport?.addEventListener('resize', check);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(check).observe(root);
    canvas.addEventListener('contextrestored', () => { this.lastKey = ''; check(); });
    this.check();
  }

  /** Re-layout if the container size or DPR changed. Cheap; called every frame. */
  check(): boolean {
    const w = this.root.clientWidth, h = this.root.clientHeight;
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), MAX_DPR);
    const key = `${w}x${h}@${dpr}`;
    if (key === this.lastKey) return false;
    this.lastKey = key;
    this.layout(w, h, dpr);
    return true;
  }

  get portrait(): boolean { return this.cssH > this.cssW; }

  private layout(availW: number, availH: number, dpr: number): void {
    const w = Math.max(availW, 16), h = Math.max(availH, 9);
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    for (const el of [this.frameEl, this.canvas]) { el.style.width = `${w}px`; el.style.height = `${h}px`; }
    this.offsetX = 0;
    this.offsetY = 0;
    // small screens zoom in further so a tile never drops under MIN_TILE_CSS px (thumb-sized characters on phones)
    const cap = h > w ? VIEW_SHORT_PORTRAIT : VIEW_SHORT;
    const short = Math.min(cap, (Math.min(w, h) / (h > w ? MIN_TILE_CSS_PORTRAIT : MIN_TILE_CSS)) * 64);
    const k = Math.min(w, h) / short;                       // CSS px per logical px
    this.cssPerLogical = k;
    this.logicalW = w / k;
    this.logicalH = h / k;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.scale = (this.canvas.width / w) * k;
    // DOM sizes some decorations from the classic 16:9 frame; the HUD itself uses CSS clamp() on the viewport.
    const ui = Math.min(w / LOGICAL_W, h / LOGICAL_H);
    this.frameEl.style.setProperty('--ui-scale', String(ui));
    this.root.style.setProperty('--ui-scale', String(ui));
    this.root.classList.toggle('portrait', h > w);
    this.layoutVersion++;
    this.watchDpr(dpr);
  }

  private watchDpr(dpr: number): void {
    const q = matchMedia(`(resolution: ${dpr}dppx)`);
    if (this.dprQuery === q) return;
    this.dprQuery = q;
    q.addEventListener?.('change', () => this.check(), { once: true });
  }

  /** Start a frame: opaque clear, then logical-unit transform. */
  begin(clearColor: string): CanvasRenderingContext2D {
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.fillStyle = clearColor;
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    return c;
  }
}
