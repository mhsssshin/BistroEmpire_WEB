// Keyboard, mouse drag and floating touch joystick → one MoveIntent per tick (PRD §2.3, ARCHITECTURE §6).
// - Keys by event.code (physical position), so AZERTY's Z/Q/S/D work without a layout table. Escape is never bound:
//   CrazyGames uses it to leave fullscreen (AGENTS §5.10).
// - Arrows, Space and Tab call preventDefault so the page (or the CrazyGames page around the iframe) never scrolls
//   and focus never leaves the game.
// - Mouse: press and drag anywhere = move toward the pointer, relative to the press point. Touch: the same gesture
//   with a visible floating joystick. The joystick is enabled when the SDK says mobile/tablet, or after the first real
//   touch event — never by touch *detection* (AGENTS §5.9).
// Pointer handlers do not call preventDefault on pointerdown: inside an iframe that would stop the frame from taking
// keyboard focus.
import { balance } from '../data/balance';
import { makeIntent, type MoveIntent } from '../sim/input';
import { LOGICAL_W } from './Stage';

type Listener = (e: Event) => void;
export interface InputTarget { addEventListener(type: string, fn: Listener, opts?: AddEventListenerOptions): void }
export interface InputSurface extends InputTarget {
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  setPointerCapture?(id: number): void;
}

/** Keys that never reach the browser (no scroll, no focus change). */
export const PREVENTED_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);
const UP = ['KeyW', 'ArrowUp'], DOWN = ['KeyS', 'ArrowDown'], LEFT = ['KeyA', 'ArrowLeft'], RIGHT = ['KeyD', 'ArrowRight'];

export interface JoystickView {
  /** A drag is in progress. */
  active: boolean;
  /** Draw the joystick for the current drag (touch UI enabled). */
  visible: boolean;
  /** Press point and knob in logical stage px. */
  ox: number; oy: number; kx: number; ky: number;
}

interface KeyLike { code?: string; repeat?: boolean }
interface PointerLike { pointerId?: number; pointerType?: string; button?: number; clientX?: number; clientY?: number }

export class InputManager {
  /** Movement is read only while playing; panels/modals (T08) turn it off. Keys stay prevented either way. */
  active = true;
  /** Floating joystick allowed: SDK device type is mobile/tablet, or a touch event arrived. */
  joystickEnabled: boolean;
  readonly joystick: JoystickView = { active: false, visible: false, ox: 0, oy: 0, kx: 0, ky: 0 };
  private keys = new Set<string>();
  private pointerId: number | null = null;
  private dragX = 0;
  private dragY = 0;

  /**
   * logicalPerCss: logical px per CSS px of the surface (the adaptive stage, v1.1); default = the classic 1280-wide
   * frame, which unit tests use.
   */
  constructor(win: InputTarget, private surface: InputSurface, mobileDevice: boolean,
    private logicalPerCss: ((cssW: number) => number) | null = null) {
    this.joystickEnabled = mobileDevice;
    win.addEventListener('keydown', (e) => this.onKey(e, true));
    win.addEventListener('keyup', (e) => this.onKey(e, false));
    win.addEventListener('blur', () => this.reset());
    // iOS pinch gesture events (touch-action: none covers the rest).
    win.addEventListener('gesturestart', (e) => e.preventDefault());
    surface.addEventListener('pointerdown', (e) => this.onDown(e));
    win.addEventListener('pointermove', (e) => this.onMove(e));
    win.addEventListener('pointerup', (e) => this.onUp(e));
    win.addEventListener('pointercancel', (e) => this.onUp(e));
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Drop every held key and drag (focus lost, page hidden, a modal opened). */
  reset(): void {
    this.keys.clear();
    this.pointerId = null;
    this.joystick.active = false;
    this.joystick.visible = false;
  }

  /** Intent for the next tick. Keys win over a drag when both are held. */
  intent(): MoveIntent {
    if (!this.active) return makeIntent(0, 0);
    const any = (codes: string[]) => codes.some((c) => this.keys.has(c));
    const kx = (any(RIGHT) ? 1 : 0) - (any(LEFT) ? 1 : 0);
    const ky = (any(DOWN) ? 1 : 0) - (any(UP) ? 1 : 0);
    if (kx !== 0 || ky !== 0) { const m = Math.hypot(kx, ky); return makeIntent(kx / m, ky / m); }
    if (!this.joystick.active) return makeIntent(0, 0);
    const R = balance.input.joystickRadius, dz = balance.input.deadZone;
    const m = Math.hypot(this.dragX, this.dragY) / R;
    if (m <= dz) return makeIntent(0, 0);
    const k = Math.min(1, (m - dz) / (1 - dz)) / m / R; // rescale so speed starts at 0 just outside the dead zone
    return makeIntent(this.dragX * k, this.dragY * k);
  }

  private onKey(ev: Event, down: boolean): void {
    const code = (ev as KeyLike).code ?? '';
    if (PREVENTED_KEYS.has(code)) ev.preventDefault();
    if (down) this.keys.add(code); else this.keys.delete(code);
  }

  private toLogical(e: PointerLike): [number, number] {
    const r = this.surface.getBoundingClientRect();
    const s = this.logicalPerCss ? this.logicalPerCss(r.width) : r.width > 0 ? LOGICAL_W / r.width : 1;
    return [((e.clientX ?? 0) - r.left) * s, ((e.clientY ?? 0) - r.top) * s];
  }

  private onDown(ev: Event): void {
    const e = ev as PointerLike;
    if (e.pointerType === 'touch') this.joystickEnabled = true;
    if (this.pointerId !== null) return; // first finger steers; others are ignored
    if (e.pointerType === 'mouse' && (e.button ?? 0) !== 0) return;
    const id = e.pointerId ?? 1;
    this.pointerId = id;
    const [x, y] = this.toLogical(e);
    Object.assign(this.joystick, { active: true, visible: this.joystickEnabled, ox: x, oy: y, kx: x, ky: y });
    this.dragX = 0; this.dragY = 0;
    try { this.surface.setPointerCapture?.(id); } catch { /* capture is a nicety */ }
  }

  private onMove(ev: Event): void {
    const e = ev as PointerLike;
    if (this.pointerId === null || (e.pointerId ?? 1) !== this.pointerId) return;
    const [x, y] = this.toLogical(e);
    const j = this.joystick, R = balance.input.joystickRadius;
    this.dragX = x - j.ox; this.dragY = y - j.oy;
    const m = Math.hypot(this.dragX, this.dragY);
    const k = m > R ? R / m : 1;
    j.kx = j.ox + this.dragX * k; j.ky = j.oy + this.dragY * k;
  }

  private onUp(ev: Event): void {
    const e = ev as PointerLike;
    if (this.pointerId === null || (e.pointerId ?? 1) !== this.pointerId) return;
    this.pointerId = null;
    this.joystick.active = false;
    this.joystick.visible = false;
    this.dragX = 0; this.dragY = 0;
  }
}
