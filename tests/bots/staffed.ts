// Test helper: Venue 1 with every pad done (6 tables, 4 stations) and the given staff (PRD v2: the owner cooks one
// station inside the truck; the runner count is exact — `runners: 0` removes the free starter for no-delivery setups).
import { venueStateFromSave } from '../../src/app/progress';
import { newVenueSave } from '../../src/core/SaveManager';
import { VENUE_1 } from '../../src/data/venues';
import { World } from '../../src/sim/World';

export interface StaffSetup { chefs: number; runners: number; cashiers: number; tables?: number; stations?: number;
  levels?: { cook?: number; speed?: number; carry?: number; settle?: number };
  /** Override Venue 1's arrival interval (a crowded venue, like a rush). */
  intervalSec?: number }

export function staffedWorld(seed: number, s: StaffSetup): World {
  const vs = newVenueSave();
  const tables = s.tables ?? 6, stations = s.stations ?? 4;
  vs.padsDone = VENUE_1.layout.pads.filter((p) => p.effect.kind !== 'unlock-table'
    || VENUE_1.layout.tables.findIndex((t) => t.id === (p.effect as { tableId: string }).tableId) < tables).map((p) => p.id);
  VENUE_1.stations.forEach((id, i) => { vs.stationLevels[id] = i < stations ? 1 : 0; });
  const L = s.levels ?? {};
  VENUE_1.stations.slice(0, s.chefs).forEach((id) => { vs.staff.chef[id] = { speed: 0, cook: L.cook ?? 0 }; });
  vs.staff.runner = Array.from({ length: s.runners }, () => ({ speed: L.speed ?? 0, carry: L.carry ?? 0 }));
  vs.staff.cashier = Array.from({ length: s.cashiers }, () => ({ speed: L.speed ?? 0, settle: L.settle ?? 0 }));
  const def = s.intervalSec ? { ...VENUE_1, spawn: { ...VENUE_1.spawn, baseIntervalSec: s.intervalSec } } : VENUE_1;
  const w = new World(seed);
  w.loadVenue(def, venueStateFromSave(def, vs));
  w.state.tutorial.done = true;
  w.state.police.nextIn = 1e9;                                // no raids: police tests drive them on purpose
  // exactly the runners asked for: loadVenue tops up to the free starter (+1 for the done runner pad); 0 = nobody delivers
  const n = Math.min(s.runners, w.state.venue!.hires.runner);
  w.state.venue!.hires.runner = n; w.state.staff.runners = w.state.staff.runners.slice(0, n);
  return w;
}

/** Dishes are never created or lost: cooked = on stations + carried + served. */
export function dishBalance(w: World): number {
  let ready = 0, carried = 0;
  for (const r of w.state.stations) ready += r.ready;
  for (const r of w.state.staff.runners) carried += r.carry.length;
  return w.state.dishes.cooked - ready - carried - w.state.dishes.served - w.state.dishes.wasted;
}

/** Cash is never created or lost: dropped on tables = banked + still on tables. */
export function cashBalance(w: World): number {
  let onTables = 0;
  for (const t of w.state.venue!.tables) onTables += t.cash;
  return w.state.stats.cashDropped - w.state.stats.cashCollected - onTables;
}
