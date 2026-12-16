// Letterboxed 16:9 stage (AGENTS §4, ARCHITECTURE §5). Logical space is 1280×720; the frame is the largest 16:9 box
// that fits the container, the canvas backing store is CSS size × min(DPR, 2), and every draw call happens in logical
// units through the transform set by begin(). Size is re-checked on every known trigger and once per frame, because
// CrazyGames iframes and mobile browsers do not always fire resize.
export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;
export const MAX_DPR = 2;

export class Stage {
  readonly ctx: CanvasRenderingContext2D;
  cssW = 0;
  cssH = 0;
  dpr = 1;
  /** Backing-store pixels per logical pixel. */
  scale = 1;
  /** CSS px between the viewport's top-left corner and the stage's, so DOM placed in the UI layer can find the stage. */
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

  private layout(availW: number, availH: number, dpr: number): void {
    let w = Math.min(availW, Math.floor((availH * 16) / 9));
    let h = Math.round((w * 9) / 16);
    if (h > availH) { h = availH; w = Math.floor((h * 16) / 9); }
    w = Math.max(w, 16); h = Math.max(h, 9);
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    for (const el of [this.frameEl, this.canvas]) { el.style.width = `${w}px`; el.style.height = `${h}px`; }
    this.offsetX = Math.round((availW - w) / 2);
    this.offsetY = Math.round((availH - h) / 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.scale = this.canvas.width / LOGICAL_W;
    // CSS var for DOM layers (HUD) that size themselves in logical units. The UI layer sits outside #frame, so the
    // variable goes on the resize root too and both inherit it.
    this.frameEl.style.setProperty('--ui-scale', String(w / LOGICAL_W));
    this.root.style.setProperty('--ui-scale', String(w / LOGICAL_W));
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
    c.setTransform(this.scale, 0, 0, this.canvas.height / LOGICAL_H, 0, 0);
    return c;
  }
}
