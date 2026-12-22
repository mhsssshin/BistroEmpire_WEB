// Camera over the venue (ARCHITECTURE §1): a view of viewW × viewH logical px (the adaptive stage, v1.1) into the world
// (tiles × 64 px). Clamped to the venue bounds; a world smaller than the view is centred. follow() keeps a dead zone so
// small moves don't scroll (T05).
// Insets: the HUD (top) and the dock (bottom) float over the canvas, so the view may scroll `top` logical px above the
// world and `bottom` below it; then the counter row can sit under the HUD's band instead of behind it. main.ts measures
// the DOM and sets them on every layout.
/** Default insets before the DOM has been measured (logical px). */
export const TOP_INSET = 112;
export const BOTTOM_INSET = 72;

export class Camera {
  x = 0;
  y = 0;
  viewW = 1280;
  viewH = 720;
  top = TOP_INSET;
  bottom = BOTTOM_INSET;
  private worldW = 1280;
  private worldH = 720;

  setView(w: number, h: number): void { this.viewW = w; this.viewH = h; }
  setInsets(top: number, bottom: number): void { this.top = Math.max(0, top); this.bottom = Math.max(0, bottom); }
  setWorld(w: number, h: number): void { this.worldW = w; this.worldH = h; this.clamp(); }

  /**
   * Snap to a world point: centred across, and low in the free band (62 %) so the counter rows above the player — where
   * the first goals are — are on screen from the first frame (then clamp).
   */
  centerOn(px: number, py: number): void {
    this.x = px - this.viewW / 2;
    this.y = py - (this.top + (this.viewH - this.top - this.bottom) * 0.62);
    this.clamp();
  }

  /** Move only as far as needed to keep the point inside the dead zone (fractions of the free band). */
  follow(px: number, py: number, dzx = 0.16, top0 = 0.3, bottom0 = 0.72): void {
    const left = this.x + this.viewW * (0.5 - dzx), right = this.x + this.viewW * (0.5 + dzx);
    const band = this.viewH - this.top - this.bottom;
    const top = this.y + this.top + band * top0, bottom = this.y + this.top + band * bottom0;
    if (px < left) this.x -= left - px; else if (px > right) this.x += px - right;
    if (py < top) this.y -= top - py; else if (py > bottom) this.y += py - bottom;
    this.clamp();
  }

  /**
   * Vertical framing that favours the counter: the view's free band starts at world y `focusTop` (the row above the
   * stations) whenever the player is in the upper part of the room, and only scrolls down once the player walks below
   * 85 % of the band (or back up past 15 %).
   */
  idealY(py: number, focusTop: number): number {
    const band = this.viewH - this.top - this.bottom;
    const pref = focusTop - this.top;
    return Math.min(Math.max(pref, py - this.top - band * 0.85), py - this.top - band * 0.15);
  }

  /** Follow across with the dead zone; ease down/up toward idealY (render-time only; never affects the sim). */
  track(px: number, py: number, focusTop: number, dt: number): void {
    const left = this.x + this.viewW * 0.34, right = this.x + this.viewW * 0.66;
    if (px < left) this.x -= left - px; else if (px > right) this.x += px - right;
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 7);
    this.y += (this.idealY(py, focusTop) - this.y) * k;
    this.clamp();
  }

  /** Snap (first frame, venue change): across centred on the player, down at idealY. */
  snap(px: number, py: number, focusTop: number): void {
    this.x = px - this.viewW / 2; this.y = this.idealY(py, focusTop); this.clamp();
  }

  private clamp(): void {
    // a little street/backdrop margin left and right on wide views so the venue never looks cut by the screen edge
    this.x = this.worldW <= this.viewW ? (this.worldW - this.viewW) / 2 : Math.min(Math.max(this.x, 0), this.worldW - this.viewW);
    const h = this.worldH + this.top + this.bottom;
    this.y = h <= this.viewH ? (this.worldH - this.viewH) / 2 + (this.bottom - this.top) / 2
      : Math.min(Math.max(this.y, -this.top), this.worldH - this.viewH + this.bottom);
  }
}
