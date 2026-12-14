// Balance bots (BALANCE §3): they play the real sim headless, through the same inputs as a person — one MoveIntent per
// tick (walk a grid path to a target; the auto-interactions do the rest) and panel commands via World.execute.
//   casual: reacts every 2.5 s, buys the cheapest thing it can afford (the cheapest step of the HUD's next star first,
//           T22), walks to the nearest cash, ignores the bottleneck hint.
//   good:   reacts every 1.0 s, follows the bottleneck hint, buys the best income-per-cost (estimate.ts), collects
//           cash on the way, saves up for the best option.
//   admax / noad: need ads, gems and boosts (T19–T23); until then they play exactly like good (stub rows).
import { balance } from '../../src/data/balance';
import { STAFF } from '../../src/data/staff';
import type { PadDef, StaffRole, StaffStat } from '../../src/data/types';
import type { Command } from '../../src/sim/commands';
import { makeIntent, NO_INTENT, type MoveIntent } from '../../src/sim/input';
import { padCost } from '../../src/sim/systems/Pads';
import { planHire, planUpgrade, type StaffLevels } from '../../src/sim/systems/Staff';
import { planStationBuy } from '../../src/sim/systems/Upgrades';
import type { HintKind } from '../../src/sim/systems/Bottleneck';
import type { World } from '../../src/sim/World';
import { incomeEstimate, type EstState } from './estimate';
import { nextStarGoal } from '../../src/sim/systems/Stars';

export type BotName = 'casual' | 'good' | 'admax' | 'noad';
interface Spot { x: number; y: number }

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
  private goal: Spot | null = null;
  private path: Spot[] = [];
  private nextThink = 0;
  /** (tick, banked cash) at recent thinks: measured income for the saving rule. */
  private earned: [number, number][] = [];
  /** Saving for the franchise fee (T22 full game): no purchases, still serves and collects. */
  hold = false;
  constructor(readonly name: BotName, readonly profile: BotProfile = PROFILES[name]) {}

  /** One tick: maybe think (panel purchase + where to walk), then steer along the path. */
  step(w: World): MoveIntent {
    if (w.state.tick >= this.nextThink) {
      this.nextThink = w.state.tick + Math.round(this.profile.reactSec * balance.fixedHz);
      this.think(w);
    }
    return this.steer(w);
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
    const target = this.target(w, pick?.pad ?? null);
    if (target && (!this.goal || target.x !== this.goal.x || target.y !== this.goal.y)) {
      this.goal = target;
      const p = w.state.player!;
      const path = w.grid!.findPath({ x: Math.floor(p.x), y: Math.floor(p.y) }, { x: Math.floor(target.x), y: Math.floor(target.y) });
      this.path = path ? path.slice(1).map((s) => ({ x: s.x + 0.5, y: s.y + 0.5 })) : [];
      if (this.path.length) this.path[this.path.length - 1] = target;
      else this.path = [target];
    }
  }

  /** casual: the cheapest thing (walks to a pad, buys a panel item when it can). good: the best value, saving for it. */
  private choose(w: World, opts: Option[]): Option | null {
    if (!opts.length) return null;
    const cash = w.state.cash;
    if (this.profile.policy === 'cheapest') {
      // a casual player reads the HUD's "Next ★" line (T22): its cheapest step first, else the cheapest thing
      const star = opts.filter((o) => advancesStar(w, o)).sort((a, b) => a.cost - b.cost)[0];
      const cheap = [...opts].sort((a, b) => a.cost - b.cost)[0]!;
      // while saving for the star step it still buys small things (≤ 20% of it), like a person tapping what glows
      const o = star && (star.cost <= cash || cheap.cost > 0.2 * star.cost) ? star : cheap;
      return o.pad || o.cost <= cash ? o : null;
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
    // a far pad is paid in at the end, not dripped into: dripped cash could not buy the cheap items meanwhile
    if (wait > 45 && sorted.some((o) => o.cost <= 0.25 * top.cost)) return null;
    return top.pad ? top : null;
  }

  /** Where to walk: cash first, then a pad it can pay in full, then food duties, else the pad it saves for / the grill. */
  private target(w: World, pad: PadDef | null): Spot | null {
    const def = w.venueDef!, v = w.state.venue!, p = w.state.player!;
    const tableSpot = (id: string): Spot | null => {
      const td = def.layout.tables.find((t) => t.id === id);
      return td ? { x: td.pos.x + 0.5, y: td.pos.y - 0.4 } : null;
    };
    const near = (a: Spot) => Math.hypot(a.x - p.x, a.y - p.y);
    const hint = this.profile.followHint ? w.state.hint : null;
    const cashTables = v.tables.filter((t) => t.cash > 0).map((t) => tableSpot(t.id)).filter((s): s is Spot => !!s);
    // with a cashier the good bot leaves tables to them unless the hint says they pile up
    const skipCash = v.hires.cashier > 0 && hint?.kind !== 'tables';
    // casual runs to every stack; good collects in a route: when two tables wait, guests queue, or nothing else to do
    const queue = w.state.customers.some((c) => c.phase === 'queueing');
    const urgentCash = this.profile.policy === 'cheapest' || cashTables.length >= 2 || queue;
    if (cashTables.length && !skipCash && urgentCash) return cashTables.sort((a, b) => near(a) - near(b))[0]!;
    if (pad && w.state.cash >= padCost(pad, def) - (v.padPaid[pad.id] ?? 0) - 1e-6) return { x: pad.pos.x + 0.5, y: pad.pos.y + 0.5 };
    for (const c of w.state.customers) {
      if (c.phase === 'waiting' && c.order && p.carry.includes(c.order) && c.table) return tableSpot(c.table);
    }
    const chefs = new Set(def.stations.slice(0, v.hires.chef));
    let best: { s: Spot; score: number } | null = null;
    for (const run of w.state.stations) {
      const slot = def.layout.stationSlots[run.id];
      if (!slot || (v.stationLevels[run.id] ?? 0) <= 0) continue;
      const waiting = w.state.customers.filter((c) => (c.phase === 'waiting' || c.phase === 'ordering') && c.order === run.id).length;
      const need = waiting - p.carry.filter((x) => x === run.id).length;
      if (need <= 0) continue;
      if (run.ready <= 0 && chefs.has(run.id)) continue;          // the chef cooks it; nothing to pick up yet
      const s = { x: slot.pos.x + 0.5, y: slot.pos.y + 1.3 };
      const score = need * 10 - near(s) + (hint?.target === run.id ? 15 : 0);
      if (!best || score > best.score) best = { s, score };
    }
    if (best) return best.s;
    if (cashTables.length && !skipCash) return cashTables.sort((a, b) => near(a) - near(b))[0]!;
    const first = def.layout.stationSlots[def.stations[0]!];
    return first ? { x: first.pos.x + 0.5, y: first.pos.y + 1.3 } : null;
  }

  private incomePerSec(w: World): number {
    const a = this.earned[0];
    if (!a || w.state.tick - a[0] < 60) return 1;
    return (w.state.stats.cashCollected - a[1]) / ((w.state.tick - a[0]) / balance.fixedHz);
  }

  private steer(w: World): MoveIntent {
    const p = w.state.player!;
    while (this.path.length) {
      const n = this.path[0]!;
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d > (this.path.length === 1 ? 0.2 : 0.35)) return makeIntent((n.x - p.x) / d, (n.y - p.y) / d);
      this.path.shift();
    }
    return NO_INTENT;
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
