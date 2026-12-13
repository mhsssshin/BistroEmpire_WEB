// World stub for M0 (T02): a tick counter and one rng-driven dummy entity, enough to prove the loop, interpolation
// and determinism plumbing. Venue, agents and systems replace the dummy from T04 on (ARCHITECTURE §1).
import { Rng } from '../core/Rng';
import { hashState } from './hash';

export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;

export interface DummyEntity { x: number; y: number; vx: number; vy: number; turnIn: number }
export interface WorldState { tick: number; rngState: number; dummy: DummyEntity }
/** Previous-tick positions for render interpolation (not part of the hashed state). */
export interface Prev { x: number; y: number }

export class World {
  readonly seed: number;
  private rng: Rng;
  state: WorldState;
  prev: Prev;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.rng = new Rng(this.seed).fork('dummy');
    this.state = { tick: 0, rngState: this.rng.state, dummy: { x: LOGICAL_W / 2, y: LOGICAL_H / 2, vx: 0, vy: 0, turnIn: 0 } };
    this.prev = { x: this.state.dummy.x, y: this.state.dummy.y };
  }

  get tickCount(): number { return this.state.tick; }

  /** Advance exactly one fixed step (1/60 s). The only mutator. */
  tick(): void {
    const d = this.state.dummy;
    this.prev.x = d.x; this.prev.y = d.y;
    if (d.turnIn <= 0) {
      const a = this.rng.next() * Math.PI * 2;
      const speed = 60 + this.rng.next() * 120; // logical px per second
      d.vx = Math.cos(a) * speed; d.vy = Math.sin(a) * speed;
      d.turnIn = 30 + this.rng.int(90);
    }
    d.turnIn--;
    d.x += d.vx / 60; d.y += d.vy / 60;
    if (d.x < 40 || d.x > LOGICAL_W - 40) { d.vx = -d.vx; d.x = Math.min(LOGICAL_W - 40, Math.max(40, d.x)); }
    if (d.y < 40 || d.y > LOGICAL_H - 40) { d.vy = -d.vy; d.y = Math.min(LOGICAL_H - 40, Math.max(40, d.y)); }
    this.state.tick++;
    this.state.rngState = this.rng.state;
  }

  hash(): string { return hashState(this.state); }
}
