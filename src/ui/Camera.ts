// Camera over the venue (ARCHITECTURE §1): logical 1280×720 view into the world (tiles × 64 px). Clamped to the
// venue bounds; a world smaller than the view is centred. follow() keeps a dead zone so small moves don't scroll (T05).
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

  /** Move only as far as needed to keep the point inside a centred dead zone (fractions of the view). */
  follow(px: number, py: number, dzx = 0.2, dzy = 0.18): void {
    const left = this.x + this.viewW * (0.5 - dzx), right = this.x + this.viewW * (0.5 + dzx);
    const top = this.y + this.viewH * (0.5 - dzy), bottom = this.y + this.viewH * (0.5 + dzy);
    if (px < left) this.x -= left - px; else if (px > right) this.x += px - right;
    if (py < top) this.y -= top - py; else if (py > bottom) this.y += py - bottom;
    this.clamp();
  }

  private clamp(): void {
    this.x = this.worldW <= this.viewW ? (this.worldW - this.viewW) / 2 : Math.min(Math.max(this.x, 0), this.worldW - this.viewW);
    this.y = this.worldH <= this.viewH ? (this.worldH - this.viewH) / 2 : Math.min(Math.max(this.y, 0), this.worldH - this.viewH);
  }
}
