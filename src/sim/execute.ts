// Panel commands (ARCHITECTURE §9): applied by World.execute between ticks, the only mutator besides tick(). Purchases
// are atomic: the whole plan is checked against the wallet first, then applied, or nothing changes.
import type { StaffRole, VenueDef } from '../data/types';
import type { Command, CommandResult } from './commands';
import type { SimEvent } from './events';
import { roundMoney } from './systems/Pads';
import { bumpLevel, planHire, planUpgrade } from './systems/Staff';
import { milestonesCrossed, planStationBuy } from './systems/Upgrades';
import type { VenueState } from './World';

export interface CommandHost {
  state: { cash: number };
  venue: VenueState;
  def: VenueDef;
  emit(e: SimEvent): void;
  /** Spawn one staff member of the role (capped) and emit StaffHired. */
  hire(role: StaffRole): void;
}

export function runCommand(cmd: Exclude<Command, { kind: 'skipTutorial' | 'buyBoost' | 'buyMichelin' | 'grant' | 'buyPad' | 'flee' }>,
  h: CommandHost): CommandResult {
  const { state, venue: v, def } = h;
  if (cmd.kind === 'hireStaff') {
    const plan = planHire(cmd.role, def, v.hires, v.stationLevels, state.cash);
    if (!plan.ok) return { ok: false };
    state.cash = Math.max(0, roundMoney(state.cash - plan.cost));
    h.hire(cmd.role);
    return { ok: true, cost: plan.cost };
  }
  if (cmd.kind === 'upgradeStaff') {
    const plan = planUpgrade(cmd.role, cmd.stat, def, v.hires, v.staffLv, state.cash);
    if (!plan.ok) return { ok: false };
    state.cash = Math.max(0, roundMoney(state.cash - plan.cost));
    bumpLevel(v.staffLv, cmd.role, cmd.stat);
    h.emit({ type: 'StaffUpgraded', role: cmd.role, stat: cmd.stat, level: plan.level + 1 });
    return { ok: true, cost: plan.cost, levels: 1 };
  }
  const from = v.stationLevels[cmd.station] ?? 0;
  const plan = planStationBuy(def, cmd.station, from, state.cash, cmd.mode);
  if (plan.count <= 0 || plan.cost > state.cash + 1e-9 * Math.max(1, state.cash)) return { ok: false };
  const to = from + plan.count;
  state.cash = Math.max(0, roundMoney(state.cash - plan.cost));
  v.stationLevels[cmd.station] = to;
  h.emit({ type: 'StationLeveled', station: cmd.station, from, to, cost: plan.cost });
  for (const [level, tier] of milestonesCrossed(cmd.station, from, to)) {
    h.emit({ type: 'MilestoneReached', station: cmd.station, level, tier });
  }
  return { ok: true, levels: plan.count, cost: plan.cost };
}
