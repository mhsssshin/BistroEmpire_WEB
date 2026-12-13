// Main loop (ARCHITECTURE §1, §9): rAF → FixedStepper → N × tick() → render(alpha).
// Two independent stop reasons:
//  - paused:    app states that freeze the sim (panels, modals, ad blocking). Set by the app.
//  - suspended: the page lost focus or became hidden (no SDK call). Set by bindLifecycle().
// Manual mode (?manual=1, tests): frames never advance the sim; only step(n) does.
import { FixedStepper } from './FixedStepper';

export interface EngineHost {
  /** requestAnimationFrame-like scheduler. */
  raf(cb: (t: number) => void): unknown;
  /** Monotonic milliseconds (performance.now in the browser). */
  now(): number;
}

export interface EngineClient {
  /** One fixed step of the sim. */
  tick(): void;
  /** Draw; alpha in [0,1) blends the previous and current tick. Called every frame, even when paused. */
  render(alpha: number, frameDtSec: number): void;
  /** Called at the start of every frame before ticking (stage size check, input sampling …). */
  beforeFrame?(): void;
}

export class Engine {
  readonly stepper = new FixedStepper();
  private running = false;
  private last = -1;
  private pausedBy = new Set<string>();
  private suspendedFlag = false;
  /** Frames rendered since start (for tests / perf logging). */
  frames = 0;

  constructor(private host: EngineHost, private client: EngineClient, readonly manual = false) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = -1;
    this.host.raf(this.frame);
  }

  stop(): void { this.running = false; }

  /** Ticks run since start (frames + manual steps). */
  get ticks(): number { return this.stepper.ticks + this.manualTicks; }
  private manualTicks = 0;

  get paused(): boolean { return this.pausedBy.size > 0; }
  get suspended(): boolean { return this.suspendedFlag; }
  /** True when frames advance the sim. */
  get live(): boolean { return !this.manual && !this.paused && !this.suspendedFlag; }

  /** Pause for a named reason (e.g. 'ad', 'panel'); the sim runs again when every reason is released. */
  setPaused(reason: string, on: boolean): void {
    const was = this.paused;
    if (on) this.pausedBy.add(reason); else this.pausedBy.delete(reason);
    if (was && !this.paused) this.stepper.resetAccumulator();
  }

  setSuspended(on: boolean): void {
    if (this.suspendedFlag && !on) { this.stepper.resetAccumulator(); this.last = -1; }
    this.suspendedFlag = on;
  }

  /** Run n ticks immediately (manual mode, tests). Ignores pause and suspension on purpose. */
  step(n: number): void {
    for (let i = 0; i < n; i++) { this.client.tick(); this.manualTicks++; }
  }

  /** One frame; public so tests can drive frames with chosen timestamps. */
  readonly frame = (t: number): void => {
    if (!this.running) return;
    const now = Number.isFinite(t) && t > 0 ? t : this.host.now();
    const dt = this.last < 0 ? 0 : (now - this.last) / 1000;
    this.last = now;
    try {
      this.client.beforeFrame?.();
      if (this.live) {
        const n = this.stepper.accumulate(dt);
        for (let i = 0; i < n; i++) this.client.tick();
      }
      this.client.render(this.live ? this.stepper.alpha : 1, dt);
    } catch (e) {
      console.error('frame failed', e);
    }
    this.frames++;
    this.host.raf(this.frame);
  };
}

interface LifecycleWindow { addEventListener(type: string, fn: () => void): void }
interface LifecycleDocument extends LifecycleWindow { readonly visibilityState: string }

/**
 * Suspend the sim when the window loses focus or the page is hidden, resume on focus / visible (ARCHITECTURE §4.1).
 * No SDK calls here: losing focus is not a gameplay stop.
 */
export function bindLifecycle(engine: Engine, win: LifecycleWindow, doc: LifecycleDocument, onChange?: (suspended: boolean) => void): void {
  let blurred = false;
  const update = () => {
    const s = blurred || doc.visibilityState === 'hidden';
    if (s !== engine.suspended) { engine.setSuspended(s); onChange?.(s); }
  };
  win.addEventListener('blur', () => { blurred = true; update(); });
  win.addEventListener('focus', () => { blurred = false; update(); });
  win.addEventListener('pagehide', () => { blurred = true; update(); });
  win.addEventListener('pageshow', () => { blurred = false; update(); });
  doc.addEventListener('visibilitychange', update);
  // The game is played with mouse/touch/keys inside the frame; any interaction means it has focus again.
  win.addEventListener('pointerdown', () => { if (blurred) { blurred = false; update(); } });
  update();
}
