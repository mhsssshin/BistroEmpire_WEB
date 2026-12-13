// What the STAFF panel shows (PRD v1.1 §3.3, T11): per role the count and cap, the next hire (or why not), and the
// role's upgrades with level, effect and cost. Pure, unit-tested.
import { STAFF, STAFF_ROLES } from '../data/staff';
import { stationById } from '../data/stations';
import type { StaffRole, StaffStat } from '../data/types';
import { padCost } from '../sim/systems/Pads';
import { planHire, planUpgrade, staffCap, type HirePlan, type UpgradePlan } from '../sim/systems/Staff';
import type { World } from '../sim/World';

export interface StaffUpgradeRow { stat: StaffStat; plan: UpgradePlan; perLevel: number }
export interface StaffRow {
  role: StaffRole;
  count: number;
  cap: number;
  hire: HirePlan;
  /** For the first hire: the pad that brings it, with its price. */
  pad: { id: string; cost: number } | null;
  /** For a chef blocked by a locked station: that station's menu key. */
  needStation: string | null;
  upgrades: StaffUpgradeRow[];
}

export function staffModel(w: World): StaffRow[] {
  const def = w.venueDef, v = w.state.venue;
  if (!def || !v) return [];
  return STAFF_ROLES.map((role) => {
    const hire = planHire(role, def, v.hires, v.stationLevels, w.state.cash);
    const pad = def.layout.pads.find((p) => p.effect.kind === 'hire' && p.effect.role === role);
    const blocked = role === 'chef' && hire.reason === 'station' ? def.stations[v.hires.chef] : undefined;
    return {
      role, count: v.hires[role], cap: staffCap(role, def), hire,
      pad: hire.reason === 'pad' && pad ? { id: pad.id, cost: padCost(pad, def) } : null,
      needStation: blocked ? stationById(blocked)?.menuKey ?? blocked : null,
      upgrades: STAFF[role].upgrades.map((u) => ({
        stat: u.id, perLevel: u.perLevel, plan: planUpgrade(role, u.id, def, v.hires, v.staffLv, w.state.cash),
      })),
    };
  });
}
