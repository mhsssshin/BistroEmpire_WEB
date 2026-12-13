// The simulation root (ARCHITECTURE §1). T04: venue loading (grid, tables, stations, pads). T05: the Player, moved by
// one MoveIntent per tick. The rng-driven dummy from T02 stays as the rng determinism probe until customers (T06)
// consume the rng; it is never drawn. TODO(T06): remove the dummy.
import { Rng } from '../core/Rng';
import { balance } from '../data/balance';
import type { PadDef, VenueDef, VenueId } from '../data/types';
import { stepPlayer, spawnPlayer, type PlayerState } from './agents/Player';
import { Grid } from './grid';
import { NO_INTENT, type MoveIntent } from './input';
import { hashState } from './hash';

export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;

export interface DummyEntity { x: number; y: number; vx: number; vy: number; turnIn: number }
export interface TableState { id: string; unlocked: boolean }
/** Saved/hashed per-venue state (subset of DATA_SCHEMAS VenueSave; T09 maps it to the save). */
export interface VenueState {
  id: VenueId;
  layoutVersion: number;
  tables: TableState[];
  padsDone: string[];
  /** 0 = locked; the first station starts at level 1. */
  stationLevels: Record<string, number>;
}
export interface WorldState {
  tick: number; rngState: number; dummy: DummyEntity; venue: VenueState | null;
  /** The owner; null until a venue is loaded. Not saved: every venue entry starts at the spawn tile. */
  player: PlayerState | null;
}
/** Previous-tick positions for render interpolation (not part of the hashed state). */
export interface Prev { x: number; y: number }

export class World {
  readonly seed: number;
  private rng: Rng;
  state: WorldState;
  prev: Prev;
  /** Definition of the loaded venue (static data, not hashed). */
  venueDef: VenueDef | null = null;
  /** Walkable grid of the loaded venue (derived from venueDef + state, not hashed). */
  grid: Grid | null = null;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.rng = new Rng(this.seed).fork('dummy');
    this.state = { tick: 0, rngState: this.rng.state, dummy: { x: LOGICAL_W / 2, y: LOGICAL_H / 2, vx: 0, vy: 0, turnIn: 0 }, venue: null, player: null };
    this.prev = { x: 0, y: 0 };
  }

  get tickCount(): number { return this.state.tick; }

  /**
   * Enter a venue. With `saved` the venue resumes (T09/T17); otherwise it starts fresh: initial tables, the first
   * station at level 1, no pads done. Builds the walkable grid; unlocked tables block their tile.
   */
  loadVenue(def: VenueDef, saved?: VenueState): void {
    const fresh: VenueState = {
      id: def.id,
      layoutVersion: def.layout.version,
      tables: def.layout.tables.map((t) => ({ id: t.id, unlocked: t.initiallyUnlocked })),
      padsDone: [],
      stationLevels: Object.fromEntries(def.stations.map((id, i) => [id, i === 0 ? 1 : 0])),
    };
    this.state.venue = saved ? { ...fresh, ...saved, layoutVersion: def.layout.version } : fresh;
    this.venueDef = def;
    const grid = Grid.fromLayout(def.layout);
    for (const t of def.layout.tables) {
      if (this.state.venue.tables.find((s) => s.id === t.id)?.unlocked) grid.setBlocked(t.pos.x, t.pos.y, true);
    }
    this.grid = grid;
    this.state.player = spawnPlayer(def.layout.playerSpawn);
    this.prev.x = this.state.player.x; this.prev.y = this.state.player.y;
  }

  /** Pads that are not done and whose requirements are all done (shown in the world). */
  availablePads(): PadDef[] {
    const v = this.state.venue, def = this.venueDef;
    if (!v || !def) return [];
    const done = new Set(v.padsDone);
    return def.layout.pads.filter((p) => !done.has(p.id) && p.requires.every((r) => done.has(r)));
  }

  /** Advance exactly one fixed step (1/60 s). The only mutator (ARCHITECTURE §9). */
  tick(intent: MoveIntent = NO_INTENT): void {
    const p = this.state.player;
    if (p && this.grid) {
      this.prev.x = p.x; this.prev.y = p.y;
      stepPlayer(p, intent, this.grid, 1 / balance.fixedHz);
    }
    const d = this.state.dummy;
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
