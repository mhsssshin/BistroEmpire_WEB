// Floating virtual joystick (PRD §2.3, ARCHITECTURE §6): a ring at the press point and a knob that follows the finger,
// radius = balance.input.joystickRadius logical px. DOM, not canvas, so it sits above the world without a redraw and
// e2e tests can read its box. Shown only while a touch-enabled drag is active.
import { balance } from '../data/balance';
import type { JoystickView } from '../core/InputManager';
import { LOGICAL_W } from '../core/Stage';

export class Joystick {
  readonly el: HTMLDivElement;
  private knob: HTMLDivElement;
  private shown = false;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.id = 'joystick';
    this.el.className = 'hidden';
    this.knob = document.createElement('div');
    this.knob.className = 'knob';
    this.el.appendChild(this.knob);
    parent.appendChild(this.el);
  }

  /** Called once per frame with the stage's CSS width and its offset inside the UI layer (letterboxed screens). */
  update(v: JoystickView, cssW: number, offX = 0, offY = 0): void {
    if (!v.visible) {
      if (this.shown) { this.el.className = 'hidden'; this.shown = false; }
      return;
    }
    const s = cssW / LOGICAL_W, R = balance.input.joystickRadius * s;
    const st = this.el.style;
    st.width = st.height = `${2 * R}px`;
    st.left = `${offX + v.ox * s - R}px`;
    st.top = `${offY + v.oy * s - R}px`;
    const kr = R * 0.45;
    const ks = this.knob.style;
    ks.width = ks.height = `${2 * kr}px`;
    ks.left = `${(v.kx - v.ox) * s + R - kr}px`;
    ks.top = `${(v.ky - v.oy) * s + R - kr}px`;
    if (!this.shown) { this.el.className = ''; this.shown = true; }
  }
}
