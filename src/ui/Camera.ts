// Camera over the venue (ARCHITECTURE §1): logical 1280×720 view into the world (tiles × 64 px). Clamped to the
// venue bounds; a world smaller than the view is centred. follow() keeps a dead zone so small moves don't scroll (T05).
// T27: the view may scroll TOP_INSET logical px above the world and BOTTOM_INSET below it, so the counter row can sit
// below the HUD's left block (cash, stars, goal lines) and the bottom rows above the tab bar; the vertical dead zone is
// in the lower-middle of the view so walking to the counter scrolls the counter clear of the HUD.
/** Logical px the HUD's left block covers at the smallest sizes (3 lines at 800×450 ≈ 168 px, stations start ≈ 96 px). */
export const TOP_INSET = 112;
/** Logical px the tab bar covers at the smallest sizes (≈ 80 px at 800×450). */
export const BOTTOM_INSET = 72;
import { LOGICAL_H, LOGICAL_W } from '../core/Stage';

export class Camera {
  x = 0;
  y = 0;
  readonly viewW = LOGICAL_W;
  readonly viewH = LOGICAL_H;
  private worldW = LOGICAL_W;
  private worldH = LOGICAL_H;

  setWorld(w: number, h: number): void { this.worldW = w; this.worldH = h; this.clamp(); }

  /** Put a world point at the centre of the view (then clamp). */
  centerOn(px: number, py: number): void { this.x = px - this.viewW / 2; this.y = py - this.viewH / 2; this.clamp(); }

  /** Move only as far as needed to keep the point inside the dead zone (fractions of the view: x centred, y 0.44–0.68). */
  follow(px: number, py: number, dzx = 0.2, top0 = 0.44, bottom0 = 0.68): void {
    const left = this.x + this.viewW * (0.5 - dzx), right = this.x + this.viewW * (0.5 + dzx);
    const top = this.y + this.viewH * top0, bottom = this.y + this.viewH * bottom0;
    if (px < left) this.x -= left - px; else if (px > right) this.x += px - right;
    if (py < top) this.y -= top - py; else if (py > bottom) this.y += py - bottom;
    this.clamp();
  }

  private clamp(): void {
    this.x = this.worldW <= this.viewW ? (this.worldW - this.viewW) / 2 : Math.min(Math.max(this.x, 0), this.worldW - this.viewW);
    const h = this.worldH + TOP_INSET + BOTTOM_INSET;
    this.y = h <= this.viewH ? (this.worldH - this.viewH) / 2 + (BOTTOM_INSET - TOP_INSET) / 2
      : Math.min(Math.max(this.y, -TOP_INSET), this.worldH - this.viewH + BOTTOM_INSET);
  }
}
