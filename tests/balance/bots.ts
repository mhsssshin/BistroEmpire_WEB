// Balance bots (BALANCE §3, PRD v2): they manage the truck headless through the same commands as a person — tapping
// pads (buyPad), panel purchases and FLEE! via World.execute. There is no character to steer (PRD v2), so step()
// always returns NO_INTENT.
//   casual: reacts every 2.5 s, buys the cheapest thing it can afford (the cheapest step of the HUD's next star first,
//           T22), ignores the bottleneck hint, taps FLEE! after its reaction time.
//   good:   reacts every 1.0 s, follows the bottleneck hint, buys the best income-per-cost (estimate.ts), saves up
//           for the best option.
//   admax / noad: need ads, gems and boosts (T19–T23); until then they play exactly like good (stub rows).
import { balance } from '../../src/data/balance';
import { STAFF } from '../../src/data/staff';
import type { PadDef, StaffRole, StaffStat } from '../../src/data/types';
import type { Command } from '../../src/sim/commands';
import { NO_INTENT, type MoveIntent } from '../../src/sim/input';
import { padCost } from '../../src/sim/systems/Pads';
import { planHire, planUpgrade, type StaffLevels } from '../../src/sim/systems/Staff';
import { planStationBuy } from '../../src/sim/systems/Upgrades';
import type { HintKind } from '../../src/sim/systems/Bottleneck';
import type { World } from '../../src/sim/World';
import { incomeEstimate, type EstState } from './estimate';
import { nextStarGoal } from '../../src/sim/systems/Stars';

export type BotName = 'casual' | 'good' | 'admax' | 'noad';

export interface BotProfile { reactSec: number; policy: 'cheapest' | 'value'; followHint: boolean }
export const PROFILES: Record<BotName, BotProfile> = {
  casual: { reactSec: 2.5, policy: 'cheapest', followHint: false },
  good: { reactSec: 1.0, policy: 'value', followHint: true },
  admax: { reactSec: 1.0, policy: 'value', followHint: true },
  noad: { reactSec: 1.0, policy: 'value', followHint: true },
};

export interface Option { cost: number; value: number; cmd?: Command; pad?: PadDef }

/** The good bot "follows the bottleneck hint" (BALANCE §3): options that fix the shown stage count this much more. */
const HINT_BOOST = 3;
/** ...and works toward the next star the HUD shows (T22): options that advance one of its conditions. */
const STAR_BOOST = 4;

/** True if buying the option moves a condition of the venue's next star goal. */
export function advancesStar(w: World, o: Option): boolean {
  const def = w.venueDef!, v = w.state.venue!;
  const goal = nextStarGoal(v, def);
  if (!goal) return false;
  for (const c of goal.conds) {
    if (c.kind === 'stations' && o.pad?.effect.kind === 'unlock-station') return true;
    if (c.kind === 'tables' && o.pad?.effect.kind === 'unlock-table') return true;
    if (c.kind === 'hires') {
      const role = o.pad?.effect.kind === 'hire' ? o.pad.effect.role : o.cmd?.kind === 'hireStaff' ? o.cmd.role : null;
      if (role && (!c.role || c.role === role)) return true;
    }
    if (c.kind === 'levels' && o.cmd?.kind === 'buyStation' && (v.stationLevels[o.cmd.station] ?? 0) < c.level) return true;
    if (c.kind === 'levels' && o.pad?.effect.kind === 'unlock-station') return true;
  }
  return false;
}
const FIX: Record<HintKind, StaffRole | 'table'> = { seats: 'table', kitchen: 'chef', food: 'runner', tables: 'cashier' };
function fixes(o: Option, kind: HintKind): boolean {
  const f = FIX[kind];
  if (o.pad) return f === 'table' ? o.pad.effect.kind === 'unlock-table' : o.pad.effect.kind === 'hire' && o.pad.effect.role === f;
  const c = o.cmd;
  return !!c && (c.kind === 'hireStaff' || c.kind === 'upgradeStaff') && c.role === f;
}

export class Bot {
  private nextThink = 0;
  /** Tick at which the bot noticed the current police warning (it taps FLEE! one reaction time later). */
  private sawPolice = -1;
  /** (tick, banked cash) at recent thinks: measured income for the saving rule. */
  private earned: [number, number][] = [];
  /** Saving for the franchise fee (T22 full game): no purchases. */
  hold = false;
  constructor(readonly name: BotName, readonly profile: BotProfile = PROFILES[name]) {}

  /** One tick: react to a police warning, maybe think (one purchase). Never steers (PRD v2). */
  step(w: World): MoveIntent {
    const pol = w.state.police;
    if (pol.phase === 'warning') {
      if (this.sawPolice < 0) this.sawPolice = w.state.tick;
      if (w.state.tick - this.sawPolice >= Math.round(Math.min(this.profile.reactSec, 4) * balance.fixedHz)) w.execute({ kind: 'flee' });
    } else this.sawPolice = -1;
    if (w.state.tick >= this.nextThink) {
      this.nextThink = w.state.tick + Math.round(this.profile.reactSec * balance.fixedHz);
      this.think(w);
    }
    return NO_INTENT;
  }

  private think(w: World): void {
    this.earned.push([w.state.tick, w.state.stats.cashCollected]);
    if (this.earned.length > 40) this.earned.shift();
    const opts = options(w);
    const hint = this.profile.followHint ? w.state.hint : null;
    if (hint) for (const o of opts) if (fixes(o, hint.kind)) o.value *= HINT_BOOST;
    if (this.profile.followHint) for (const o of opts) if (advancesStar(w, o)) o.value *= STAR_BOOST;
    const pick = this.hold ? null : this.choose(w, opts);
    if (pick?.cmd) w.execute(pick.cmd);
    else if (pick?.pad) w.execute({ kind: 'buyPad', pad: pick.pad.id });
  }

  /** casual: the cheapest thing it can afford. good: the best value, saving for it. */
  private choose(w: World, opts: Option[]): Option | null {
    if (!opts.length) return null;
    const cash = w.state.cash;
    if (this.profile.policy === 'cheapest') {
      // a casual player reads the HUD's "Next ★" line (T22): its cheapest step first, else the cheapest thing
      const star = opts.filter((o) => advancesStar(w, o)).sort((a, b) => a.cost - b.cost)[0];
      const cheap = [...opts].sort((a, b) => a.cost - b.cost)[0]!;
      // while saving for the star step it still buys small things (≤ 20% of it), like a person tapping what glows
      const o = star && (star.cost <= cash || cheap.cost > 0.2 * star.cost) ? star : cheap;
      return o.cost <= cash ? o : null;
    }
    const sorted = [...opts].sort((a, b) => b.value - a.value);
    const top = sorted[0]!;
    if (top.cost <= cash) return top;
    // saving: a reasonable player only waits for the top item when it is near; otherwise they buy the best thing
    // they can afford now (a cheap item that pays back nearly as well hardly delays the top one either way)
    const wait = (top.cost - cash) / Math.max(1e-6, this.incomePerSec(w));
    for (const o of sorted) {
      if (o.cost > cash) continue;
      if (wait > 45 || (o.cost <= 0.25 * top.cost && o.value >= 0.2 * top.value)) return o;
    }
    return null;
  }

  private incomePerSec(w: World): number {
    const a = this.earned[0];
    if (!a || w.state.tick - a[0] < 60) return 1;
    return (w.state.stats.cashCollected - a[1]) / ((w.state.tick - a[0]) / balance.fixedHz);
  }
}

/** Unbought pads and panel items, valued by Δincome/s per cost under the estimate. */
export function options(w: World): Option[] {
  const def = w.venueDef!, v = w.state.venue!;
  const base: EstState = { tables: v.tables.filter((t) => t.unlocked).length, levels: { ...v.stationLevels },
    hires: { ...v.hires }, staffLv: JSON.parse(JSON.stringify(v.staffLv)) as StaffLevels };
  const now = incomeEstimate(def, base);
  const gain = (f: (s: EstState) => void) => { const s = JSON.parse(JSON.stringify(base)) as EstState; f(s); return incomeEstimate(def, s) - now; };
  // unlocks also open the next pads: a small floor keeps the chain moving when the model sees no direct gain
  const floor = 0.02 * Math.max(now, 0.5);
  const out: Option[] = [];
  for (const pad of w.availablePads()) {
    const left = padCost(pad, def) - (v.padPaid[pad.id] ?? 0);
    const e = pad.effect;
    const g = e.kind === 'unlock-table' ? gain((s) => { s.tables++; })
      : e.kind === 'unlock-station' ? gain((s) => { s.levels[e.stationId] = 1; })
      : e.kind === 'hire' ? gain((s) => { s.hires[e.role]++; }) : 0;
    out.push({ cost: left, value: (Math.max(0, g) + floor) / Math.max(1, left), pad });
  }
  for (const id of def.stations) {
    const lv = v.stationLevels[id] ?? 0;
    if (lv <= 0) continue;
    const plan = planStationBuy(def, id, lv, 1e300, 'x1');
    if (plan.count <= 0) continue;
    out.push({ cost: plan.cost, value: gain((s) => { s.levels[id] = lv + 1; }) / plan.cost, cmd: { kind: 'buyStation', station: id, mode: 'x1' } });
  }
  for (const role of ['chef', 'runner', 'cashier'] as StaffRole[]) {
    if (v.hires[role] <= 0) continue;
    const h = planHire(role, def, v.hires, v.stationLevels, 1e300);
    if (h.ok) out.push({ cost: h.cost, value: (gain((s) => { s.hires[role]++; }) + floor * 0.5) / h.cost, cmd: { kind: 'hireStaff', role } });
    for (const u of STAFF[role].upgrades) {
      const pl = planUpgrade(role, u.id as StaffStat, def, v.hires, v.staffLv, 1e300);
      if (!pl.ok) continue;
      const g = gain((s) => { (s.staffLv[role] as Record<string, number>)[u.id] = pl.level + 1; });
      out.push({ cost: pl.cost, value: (g + floor * 0.25) / pl.cost, cmd: { kind: 'upgradeStaff', role, stat: u.id as StaffStat } });
    }
  }
  return out.filter((o) => o.cost > 0 && Number.isFinite(o.cost));
}
