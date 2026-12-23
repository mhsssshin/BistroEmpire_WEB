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
import { cookSecEff } from '../economy';
import type { Rng } from '../../core/Rng';

export interface StationRun {
  id: string;
  /** Ticks cooked on the current dish (0 = nothing in the pan). Integer, so cookSec × 60 ticks is exact. */
  cooked: number;
  /** Dishes ready on the output slots. */
  ready: number;
  /** Ticks the current dish needs (set when it goes in the pan: a chef's cook level speeds it up); 0 when empty. */
  need: number;
}

/** wasted = spare dishes thrown away by a full-hands swap whose station had no free output slot. */
export interface DishStats { cooked: number; served: number; wasted: number }

export function freshStations(def: VenueDef): StationRun[] {
  return def.stations.map((id) => ({ id, cooked: 0, ready: 0, need: 0 }));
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

/** Ticks per dish: cookSec / (1 + 0.3 + 0.05·chef cookLv) × (1 − Sharp Knives) (BALANCE §2; null = the owner). */
export function cookTicks(id: string, chefCookLv: number | null = null, sharpKnives = 0): number {
  const st = stationById(id);
  const sec = st ? st.cookSec : 3;
  return Math.max(1, ticks(cookSecEff(sec, chefCookLv, sharpKnives)));
}

/** Card passives for cooking (T19): Sharp Knives (cook time) and Head Chef Rosa (instant cook chance, seeded). */
export interface CookPerks { cookSpeed: number; instantCook: number; rng: Rng }

/** Cooking progress 0..1 for rendering. */
export function progressOf(run: StationRun): number { return run.cooked / (run.need || cookTicks(run.id)); }

/** A chef working the station: their cook level. */
export interface ChefAt { cookLv: number }

/**
 * True if cooking may advance this tick: the station is unlocked, an output slot is free, and someone works it —
 * the player's assist or a Chef. Both cook ahead of demand until the output slots are full (v1.1: a Chef that waited
 * for orders felt slower than the owner, who stocks the counter).
 */
export function canCook(run: StationRun, def: VenueDef, level: number, assisted: boolean, chef: ChefAt | null = null): boolean {
  if (level <= 0 || run.ready >= outputSlots(def, run.id)) return false;
  if (chef) return true;
  return assisted;
}

/** Advance one tick; returns true if a dish was finished and placed on an output slot. */
export function stepStation(run: StationRun, def: VenueDef, level: number, assisted: boolean, stats: DishStats,
  chef: ChefAt | null = null, perks: CookPerks | null = null): boolean {
  if (!canCook(run, def, level, assisted, chef)) return false;
  if (run.cooked === 0) {
    run.need = cookTicks(run.id, chef ? chef.cookLv : null, perks?.cookSpeed ?? 0);
    // instant cook: drawn only when the card is owned, so a game without it keeps the same streams
    if (perks && perks.instantCook > 0 && perks.rng.chance(perks.instantCook)) run.need = 1;
  }
  if (++run.cooked < run.need) return false;
  run.cooked = 0;
  run.need = 0;
  run.ready++;
  stats.cooked++;
  return true;
}
