// Bottleneck Hint (PRD v1.1 §2.1 G10, BALANCE §1). Every 120 ticks (2 s) the World looks at where customers are
// stuck right now and names the worst stage, so the label can never change more than once per 2 s:
//   kitchen — orders nobody has started cooking (demand not covered by pans, counters or hands)   → STAFF (chef)
//   food    — dishes ready on the counter while their customers wait                            → STAFF (runner)
//   tables  — CashStacks on tables (dirty tables), plus the queue when no table is free          → STAFF (cashier)
//   seats   — a dine-in customer at the front of the queue and no table free (PRD v2: they hold the line), the placed
//             guests mostly eating → table pads (mostly still waiting for food: the queue counts for the kitchen /
//             food stage instead). Only while a table pad is left to buy (T22).
// A stage is shown only when at least HINT_MIN customers/dishes/tables are stuck in it; ties go to the earlier stage
// in the pipeline (seats, kitchen, food, tables). Observed state rather than the throughput model: it is what the
// player can see, and it needs no averaging window.
import type { VenueDef } from '../../data/types';
import type { CustomerState } from '../agents/Customer';
import { demand, type StationRun } from './Stations';
import type { TableState } from './Tables';

export type HintKind = 'seats' | 'kitchen' | 'food' | 'tables';
export interface Hint {
  kind: HintKind;
  /** Station id (kitchen, food), table id (tables) or pad / door id (seats). */
  target: string;
  /** Stuck count behind the hint. */
  score: number;
}

export const HINT_EVERY_TICKS = 120;
export const HINT_MIN = 2;
const ORDER: readonly HintKind[] = ['seats', 'kitchen', 'food', 'tables'];

export interface BottleneckView {
  def: VenueDef;
  customers: readonly CustomerState[];
  tables: readonly TableState[];
  stations: readonly StationRun[];
  stationLevels: Readonly<Record<string, number>>;
  /** Dishes of a station in hands (player + runners). */
  carried(station: string): number;
  /** Ids of pads shown in the world (for the seats target). */
  availablePads: readonly string[];
}

export function evaluateBottleneck(v: BottleneckView): Hint | null {
  const best: Record<HintKind, { score: number; target: string }> = {
    seats: { score: 0, target: '' }, kitchen: { score: 0, target: '' }, food: { score: 0, target: '' }, tables: { score: 0, target: '' },
  };
  let kitchenTop = 0, foodTop = 0;
  for (const run of v.stations) {
    if ((v.stationLevels[run.id] ?? 0) <= 0) continue;
    const carried = v.carried(run.id);
    const uncooked = Math.max(0, demand(run.id, v.customers, run, carried));
    best.kitchen.score += uncooked;
    if (uncooked > kitchenTop) { kitchenTop = uncooked; best.kitchen.target = run.id; }
    let waiting = 0;
    for (const c of v.customers) if (c.phase === 'waiting' && c.order === run.id) waiting++;
    const stuck = Math.min(run.ready, Math.max(0, waiting - carried));
    best.food.score += stuck;
    if (stuck > foodTop) { foodTop = stuck; best.food.target = run.id; }
  }
  const queueing = v.customers.filter((c) => c.phase === 'queueing').length;
  const dirty = v.tables.filter((t) => t.unlocked && t.cash > 0);
  if (dirty.length > 0) {
    best.tables.score = dirty.length;
    best.tables.target = dirty[0]!.id;
  }
  const free = v.tables.some((t) => t.unlocked && t.clean && t.cash === 0 && t.occupant === null);
  // a queue in front of full tables, half or more of which only need clearing, waits for the clearing (T15)
  const open = v.tables.filter((t) => t.unlocked).length;
  if (queueing > 0 && !free && dirty.length > 0 && dirty.length * 2 >= open) best.tables.score += queueing;
  const front = v.customers.find((c) => c.phase === 'queueing' && c.slot === 0);
  if (queueing > 0 && !free && !!front && !front.takeaway && dirty.length === 0) {
    // Full tables whose guests mostly still wait for food are blocked by the kitchen or the delivery, not by seats:
    // the queue then adds to the stage holding those guests (T15: the plain rule said "seats" almost always early on).
    const seated = v.customers.filter((c) => (c.table !== null || c.pickup !== null) && c.phase !== 'queueing' && c.phase !== 'leaving');
    const hungry = seated.filter((c) => c.phase === 'ordering' || c.phase === 'waiting');
    if (hungry.length * 2 > seated.length) {
      const k: HintKind = best.food.score > best.kitchen.score ? 'food' : 'kitchen';
      best[k].score += queueing;
      if (!best[k].target) best[k].target = hungry.find((c) => c.order)?.order ?? v.def.stations[0] ?? '';
    } else {
      const pad = v.def.layout.pads.find((p) => p.effect.kind === 'unlock-table' && v.availablePads.includes(p.id));
      if (pad) { best.seats.score = queueing; best.seats.target = pad.id; }
    }
  }
  let pick: HintKind | null = null;
  for (const k of ORDER) if (best[k].score >= HINT_MIN && (pick === null || best[k].score > best[pick].score)) pick = k;
  return pick ? { kind: pick, target: best[pick].target, score: best[pick].score } : null;
}

/** The bottom tab whose content fixes the hint (null: the fix is a pad in the world). */
export function hintTab(kind: HintKind): 'staff' | null {
  return kind === 'seats' ? null : 'staff';
}
