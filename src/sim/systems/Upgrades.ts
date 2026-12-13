// Station level-ups (PRD v1.1 §3.3, T10). ×1 and ×10 are all-or-nothing for exactly that many levels (fewer only when
// the station is closer than that to its max level); MAX buys as many as the wallet affords. A purchase never spends
// more than the wallet and either happens whole or not at all (tests/economy.test.ts).
import { stationById } from '../../data/stations';
import type { VenueDef } from '../../data/types';
import { affordableLevels, milestonesReached, stationBulkCost } from '../economy';

export type BuyMode = 'x1' | 'x10' | 'max';

export interface BuyPlan {
  /** Levels this purchase adds (0 = cannot buy). */
  count: number;
  cost: number;
  /** Levels the mode asks for (for the button label when unaffordable). */
  wanted: number;
}

/** What pressing `mode` on a station would buy now. Locked stations (level 0) are unlocked by pads, not here. */
export function planStationBuy(def: VenueDef, stationId: string, level: number, cash: number, mode: BuyMode): BuyPlan {
  const st = stationById(stationId);
  if (!st || level <= 0 || level >= st.maxLevel || !def.stations.includes(stationId)) return { count: 0, cost: 0, wanted: 0 };
  const left = st.maxLevel - level;
  if (mode === 'max') {
    const a = affordableLevels(st.baseCost, def.costMult, level, st.maxLevel, cash);
    return { count: a.count, cost: a.cost, wanted: Math.max(1, a.count) };
  }
  const wanted = Math.min(mode === 'x10' ? 10 : 1, left);
  const cost = stationBulkCost(st.baseCost, def.costMult, level, wanted);
  return cost <= cash + 1e-9 * Math.max(1, cash) ? { count: wanted, cost, wanted } : { count: 0, cost, wanted };
}

/** Milestones (10/25/50/100) crossed going from `from` to `to`, as [level, tier] pairs. */
export function milestonesCrossed(stationId: string, from: number, to: number): [number, number][] {
  const st = stationById(stationId);
  if (!st) return [];
  const out: [number, number][] = [];
  for (const at of st.milestones) if (from < at && to >= at) out.push([at, milestonesReached(at, st.milestones)]);
  return out;
}
