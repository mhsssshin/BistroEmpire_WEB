// What the UPGRADES panel shows (PRD v1.1 §3.3, T10): per station of the current venue its level, price now → next,
// the three buy buttons, and progress toward the next milestone (price ×2 + new look). Pure, unit-tested.
import { stationById } from '../data/stations';
import type { PadDef } from '../data/types';
import { dishPrice, globalMult, milestonesReached, nextMilestone } from '../sim/economy';
import { padCost } from '../sim/systems/Pads';
import { planStationBuy, type BuyMode, type BuyPlan } from '../sim/systems/Upgrades';
import type { World } from '../sim/World';

export interface StationRow {
  id: string;
  icon: string;
  nameKey: string;
  level: number;
  maxLevel: number;
  locked: boolean;
  /** Pad that unlocks a locked station, with its price. */
  unlockPad: { id: string; cost: number } | null;
  price: number;
  /** Price after one more level (null at max level). */
  nextPrice: number | null;
  tier: number;
  /** Next milestone level and progress toward it from the previous one (0..1); null when all are reached. */
  milestone: { at: number; from: number; frac: number } | null;
  buy: Record<BuyMode, BuyPlan>;
}

export function upgradesModel(w: World): StationRow[] {
  const def = w.venueDef, v = w.state.venue;
  if (!def || !v) return [];
  const cash = w.state.cash;
  const mult = def.priceMult * globalMult(w.state.goldenStars, 0);   // prices as customers pay them (T16)
  return def.stations.map((id) => {
    const st = stationById(id);
    const level = v.stationLevels[id] ?? 0;
    const ms = st ? st.milestones : [];
    const maxLevel = st ? st.maxLevel : 0;
    const pad: PadDef | undefined = def.layout.pads.find((p) => p.effect.kind === 'unlock-station' && p.effect.stationId === id);
    const next = nextMilestone(level, ms);
    const prevAt = [...ms].reverse().find((m) => m <= level) ?? 0;
    return {
      id, icon: st ? st.icon : id, nameKey: st ? st.menuKey : id, level, maxLevel, locked: level <= 0,
      unlockPad: level <= 0 && pad ? { id: pad.id, cost: padCost(pad, def) } : null,
      price: st ? dishPrice(st.basePrice, Math.max(1, level), mult, ms) : 0,
      nextPrice: st && level > 0 && level < maxLevel ? dishPrice(st.basePrice, level + 1, mult, ms) : null,
      tier: milestonesReached(level, ms),
      milestone: next === null || level <= 0 ? null : { at: next, from: prevAt, frac: (level - prevAt) / (next - prevAt) },
      buy: {
        x1: planStationBuy(def, id, level, cash, 'x1'),
        x10: planStationBuy(def, id, level, cash, 'x10'),
        max: planStationBuy(def, id, level, cash, 'max'),
      },
    };
  });
}
