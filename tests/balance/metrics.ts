// Per-run metrics of the balance bots and the "cheapest next thing" used by B5.
import { stationById } from '../../src/data/stations';
import { STAFF } from '../../src/data/staff';
import type { StaffRole, StaffStat } from '../../src/data/types';
import { padCost } from '../../src/sim/systems/Pads';
import { planHire, planUpgrade } from '../../src/sim/systems/Staff';
import { planStationBuy } from '../../src/sim/systems/Upgrades';
import type { World } from '../../src/sim/World';

export interface RunMetrics {
  seed: number;
  firstServe: number | null;
  firstPad: number | null;
  firstHire: number | null;
  /** Sim seconds of every purchase (pad unlock, station level, hire, staff upgrade). */
  purchases: number[];
  spawned: number;
  sad: number;
  hints: Record<'seats' | 'kitchen' | 'food' | 'tables' | 'none', number>;
  /** B5 samples: was the cheapest thing affordable within 40 s? */
  affordable: boolean[];
  ms: number;
  padsDone: number;
  venueDoneSec: number | null;
  finalCash: number;
  incomePerSec: number;
  /** B10/B11 (T18): staff-only income at the end, 8 h / 20 h offline claims (1×), purchases the 8 h claim buys. */
  /** B9 (T20): gems earned (stars, missions, achievements; no ads) and 15◆ boosts bought. */
  gemsEarned: number;
  starGems: number;
  achGems: number;
  boosts: number;
  autoIncomePerSec: number;
  offline8h: number;
  offline20h: number;
  returnBuys: number;
}

/** Price of the cheapest thing the player could buy next (pad remainder, station level, hire, staff upgrade). */
export function cheapestCost(w: World): number {
  const def = w.venueDef!, v = w.state.venue!;
  let best = Infinity;
  for (const pad of w.availablePads()) best = Math.min(best, padCost(pad, def) - (v.padPaid[pad.id] ?? 0));
  for (const id of def.stations) {
    const lv = v.stationLevels[id] ?? 0;
    if (lv <= 0 || !stationById(id)) continue;
    const plan = planStationBuy(def, id, lv, 1e300, 'x1');
    if (plan.count > 0) best = Math.min(best, plan.cost);
  }
  for (const role of ['chef', 'runner', 'cashier'] as StaffRole[]) {
    if (v.hires[role] <= 0) continue;
    const h = planHire(role, def, v.hires, v.stationLevels, 1e300);
    if (h.ok) best = Math.min(best, h.cost);
    for (const u of STAFF[role].upgrades) {
      const p = planUpgrade(role, u.id as StaffStat, def, v.hires, v.staffLv, 1e300);
      if (p.ok) best = Math.min(best, p.cost);
    }
  }
  return best;
}
