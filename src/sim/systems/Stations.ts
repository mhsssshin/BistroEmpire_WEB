// Stations: orders, cooking progress and output slots (ARCHITECTURE §4.3, PRD §2.1).
// - Demand ("order queue") is derived, never stored: waiting customers who ordered this station minus the dishes
//   already on their way (on the output slots, carried, or in the pan). A customer who leaves sad simply stops counting.
// - Without a Chef a station cooks only on ticks when the Player assists it (stands in its interact radius). Player
//   assist also cooks ahead of demand until the output slots are full, so the first plate can be ready when the first
//   customer sits (PRD §2.2 first serve ≤ 10 s). Chefs (T11) cook only for demand.
// - Dishes are fungible per station: any waiting customer who ordered skewers takes any skewers.
import { stationById } from '../../data/stations';
import type { VenueDef } from '../../data/types';
import type { CustomerState } from '../agents/Customer';
import { ticks } from '../agents/Customer';

export interface StationRun {
  id: string;
  /** Ticks cooked on the current dish (0 = nothing in the pan). Integer, so cookSec × 60 ticks is exact. */
  cooked: number;
  /** Dishes ready on the output slots. */
  ready: number;
}

export interface DishStats { cooked: number; served: number }

export function freshStations(def: VenueDef): StationRun[] {
  return def.stations.map((id) => ({ id, cooked: 0, ready: 0 }));
}

export function outputSlots(def: VenueDef, id: string): number {
  return def.layout.stationSlots[id]?.outputSlots ?? 0;
}

/** Orders still needing a dish from this station. `carried` = dishes of this station in hands. */
export function demand(id: string, customers: readonly CustomerState[], run: StationRun, carried: number): number {
  let waiting = 0;
  for (const c of customers) if ((c.phase === 'waiting' || c.phase === 'ordering') && c.order === id) waiting++;
  return waiting - run.ready - carried - (run.cooked > 0 ? 1 : 0);
}

export function cookTicks(id: string): number {
  const st = stationById(id);
  return ticks(st ? st.cookSec : 3);
}

/** Cooking progress 0..1 for rendering. */
export function progressOf(run: StationRun): number { return run.cooked / cookTicks(run.id); }

/**
 * True if cooking may advance this tick: the station is unlocked, an output slot is free, and someone works it.
 * Today only the player's assist exists; T11 adds a Chef who cooks while demand() > 0.
 */
export function canCook(run: StationRun, def: VenueDef, level: number, assisted: boolean): boolean {
  if (level <= 0 || run.ready >= outputSlots(def, run.id)) return false;
  return assisted;
}

/** Advance one tick; returns true if a dish was finished and placed on an output slot. */
export function stepStation(run: StationRun, def: VenueDef, level: number, assisted: boolean, stats: DishStats): boolean {
  if (!canCook(run, def, level, assisted)) return false;
  if (++run.cooked < cookTicks(run.id)) return false;
  run.cooked = 0;
  run.ready++;
  stats.cooked++;
  return true;
}
