// Fixed 60 Hz stepper (AGENTS §2, ARCHITECTURE §9). Frame time goes in, whole ticks come out; nothing in the sim
// ever sees frame time. One frame contributes at most MAX_FRAME_SEC (0.25 s = 15 ticks) so a long hitch or a tab
// switch cannot cause a spiral of death; anything beyond is dropped, not deferred.
export const TICK_HZ = 60;
export const FIXED_DT = 1 / TICK_HZ;
export const MAX_FRAME_SEC = 0.25;
export const MAX_STEPS_PER_FRAME = Math.round(MAX_FRAME_SEC * TICK_HZ); // 15

/** Seconds → ticks, the only conversion the game uses (AGENTS §2). */
export const secToTicks = (s: number): number => Math.round(s * TICK_HZ);

// The accumulator counts ticks (not seconds). A tick is released when the accumulator is within EPS of a whole
// tick, so frame sequences that add up to the same exact time (e.g. 1650 frames of 1/165 s = 10 s) give the same
// count despite float rounding in each frame's dt (frame-pattern independence, TEST_PLAN §2).
const EPS = 1e-6;

export class FixedStepper {
  private acc = 0; // in ticks, [0, 1) between frames
  /** Total ticks produced since creation. */
  ticks = 0;
  /** Frames whose time was clipped at MAX_FRAME_SEC. */
  clipped = 0;

  /** Add frame time, return the number of fixed steps to run now (0..15). */
  accumulate(dtSec: number): number {
    if (!(dtSec > 0)) return 0; // NaN, negative (clock went backwards) or zero
    if (dtSec > MAX_FRAME_SEC) { dtSec = MAX_FRAME_SEC; this.clipped++; }
    this.acc += dtSec * TICK_HZ;
    let n = Math.floor(this.acc + EPS);
    if (n > MAX_STEPS_PER_FRAME) n = MAX_STEPS_PER_FRAME;
    this.acc -= n;
    if (this.acc < 0) this.acc = 0;          // absorbed rounding below a whole tick
    if (this.acc >= 1) this.acc = 1 - EPS;   // only after the cap: never carry a backlog
    this.ticks += n;
    return n;
  }

  /** Interpolation factor 0..1 between the previous and the current tick, for rendering. */
  get alpha(): number { return this.acc; }

  /** Forget the partial tick (used on resume so the first frame after a pause does not jump). */
  resetAccumulator(): void { this.acc = 0; }
}
