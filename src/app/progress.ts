// Save ↔ world mapping (T09, ARCHITECTURE §7). Loading puts the wallet, tutorial and the current venue's pads/levels/
// staff into a fresh World; capturing writes them back. Lifetime counters are the saved base plus what this session's
// World counted since load (the World's own stats restart every session). Customers, pans and table cash are not saved:
// a visit restarts with an empty venue (ARCHITECTURE §3), so nothing derived from them is stored.
import { newVenueSave, type SaveV1, type StaffSave, type VenueSave } from '../core/SaveManager';
import { venueById } from '../data/venues';
import type { StaffRole, VenueDef } from '../data/types';
import { freshTable } from '../sim/systems/Tables';
import { freshTutorial } from '../sim/systems/Tutorial';
import type { StaffLevels } from '../sim/systems/Staff';
import type { VenueState, World } from '../sim/World';
import { goldenStarsFrom } from '../sim/systems/Stars';
import { cardPassives } from '../sim/cards';
import { boostCapTicks } from '../sim/systems/Boost';

/** VenueState for `World.loadVenue` from a saved venue; tables follow the layout plus table pads already done. */
export function venueStateFromSave(def: VenueDef, vs: VenueSave): VenueState {
  const unlockedByPad = new Set<string>();
  for (const pad of def.layout.pads) {
    if (pad.effect.kind === 'unlock-table' && vs.padsDone.includes(pad.id)) unlockedByPad.add(pad.effect.tableId);
  }
  const stationLevels = Object.fromEntries(def.stations.map((id, i) => [id, vs.stationLevels[id] ?? (i === 0 ? 1 : 0)]));
  if ((stationLevels[def.stations[0]] ?? 0) < 1) stationLevels[def.stations[0]] = 1; // the first station is never locked
  return {
    id: def.id,
    layoutVersion: def.layout.version,
    tables: def.layout.tables.map((td) => {
      const t = freshTable(td);
      if (unlockedByPad.has(td.id)) t.unlocked = true;
      return t;
    }),
    padsDone: [...vs.padsDone],
    padPaid: { ...vs.padPaid },
    hires: { chef: Object.keys(vs.staff.chef).length, runner: vs.staff.runner.length, cashier: vs.staff.cashier.length },
    stationLevels,
    staffLv: staffLevelsFromSave(vs.staff),
    earned: vs.earned,
    stars: vs.stars,
    starAt: vs.starClaimedAt.slice(0, vs.stars),
  };
}

/** Per-role upgrade levels (T11: upgrades are per role) from the saved staff entries: the highest of each stat. */
export function staffLevelsFromSave(s: StaffSave): StaffLevels {
  const max = (xs: number[]) => xs.reduce((a, b) => Math.max(a, b), 0);
  const chefs = Object.values(s.chef);
  return {
    chef: { cook: max(chefs.map((c) => c.cook)) },
    runner: { speed: max(s.runner.map((r) => r.speed)), carry: max(s.runner.map((r) => r.carry)) },
    cashier: { speed: max(s.cashier.map((c) => c.speed)), settle: max(s.cashier.map((c) => c.settle)) },
  };
}

/**
 * Staff records for the save from the World's hire counts and role levels (every entry of a role carries the role's
 * levels). Chefs are assigned to the venue's stations in menu order (one chef per station, PRD §3.3).
 */
export function staffToSave(def: VenueDef, hires: Record<StaffRole, number>, lv: StaffLevels): StaffSave {
  const chef: StaffSave['chef'] = {};
  def.stations.slice(0, Math.min(hires.chef, def.stations.length)).forEach((id) => { chef[id] = { speed: 0, cook: lv.chef.cook }; });
  return {
    chef,
    runner: Array.from({ length: hires.runner }, () => ({ speed: lv.runner.speed, carry: lv.runner.carry })),
    cashier: Array.from({ length: hires.cashier }, () => ({ speed: lv.cashier.speed, settle: lv.cashier.settle })),
  };
}

export class Progress {
  private base: { playSec: number; lifetimeCash: number; served: number; left: number };

  constructor(private save: SaveV1) {
    this.base = { playSec: save.playSec, lifetimeCash: save.wallet.lifetimeCash,
      served: save.stats.served, left: save.stats.customersLeft };
  }

  /** Put the save into a fresh World: wallet, tutorial, current venue. Returns the venue definition loaded. */
  apply(world: World): VenueDef {
    const s = this.save;
    const def = venueById(s.currentVenue) ?? venueById('street-cart');
    if (!def) throw new Error('venue 1 data missing');
    world.state.cash = s.wallet.cash;
    world.state.gems = s.wallet.gems;
    const tu = freshTutorial();
    tu.step = s.tutorial.step;
    tu.done = s.tutorial.done;
    tu.reached = Array.from({ length: Math.max(0, s.tutorial.step - 1) }, (_, i) => i + 1);
    world.state.tutorial = tu;
    // Golden Stars are never trusted from the save: recomputed from the venues' stars (T16)
    world.state.goldenStars = goldenStarsFrom(Object.values(s.venues).map((x) => x?.stars ?? 0));
    world.state.playBaseSec = s.playSec;
    world.state.royaltyPerSec = s.royaltyPerSec;
    world.state.perks = cardPassives(s.cards);
    world.state.michelinLevel = s.michelinLevel;
    world.state.boostTicks = Math.min(boostCapTicks(), s.boost.remainingTicks);
    const vs = s.venues[def.id];
    world.loadVenue(def, vs ? venueStateFromSave(def, vs) : undefined);   // a first visit adds the seed cash
    // the staff-income window starts at the saved rate (T18): a short session must not save 0 and void the next
    // offline claim; it moves to the measured rate as the window refills
    world.state.autoIncome.fill(Math.max(0, s.autoIncomePerSec));
    return def;
  }

  /** Write the World back into the save object (in place) and return it. */
  capture(world: World): SaveV1 {
    const s = this.save, w = world.state, v = w.venue, def = world.venueDef;
    const collected = w.stats.cashCollected;
    s.playSec = this.base.playSec + w.tick / 60;
    s.wallet.cash = w.cash;
    s.wallet.gems = w.gems;
    s.michelinLevel = w.michelinLevel;
    s.boost.remainingTicks = w.boostTicks;
    s.wallet.lifetimeCash = this.base.lifetimeCash + collected;
    s.tutorial = { done: w.tutorial.done, step: w.tutorial.step };
    s.stats.served = this.base.served + w.stats.served;
    s.stats.customersLeft = this.base.left + w.stats.leftSad;
    if (!world.viewOnly) s.autoIncomePerSec = world.autoIncomePerSec();
    s.goldenStars = w.goldenStars;
    // a past venue being visited (T17) is view-only: neither it nor the current venue is written from the world
    if (v && def && !world.viewOnly) {
      s.currentVenue = v.id;
      const prev: VenueSave = s.venues[v.id] ?? newVenueSave();
      s.venues[v.id] = {
        ...prev,
        padsDone: [...v.padsDone],
        padPaid: { ...v.padPaid },
        stationLevels: { ...v.stationLevels },
        staff: staffToSave(def, v.hires, v.staffLv),
        earned: v.earned,
        stars: v.stars,
        starClaimedAt: [...v.starAt],
      };
    }
    return s;
  }
}

/**
 * Save policy (ARCHITECTURE §7): every 15 s of Playing (sim ticks, so pauses and ads do not count), at once on
 * progress events, forced on pagehide / hidden. The SaveManager coalesces to ≤ 1 write per second; a request that
 * lands inside that window is written by the next pump().
 */
export class Autosave {
  private wanted = false;
  private lastTick = 0;

  constructor(
    private saves: { canWrite: boolean; save(s: SaveV1, force?: boolean): boolean },
    private capture: () => SaveV1,
    private intervalTicks = 15 * 60,
  ) {}

  /** Ask for a save soon (progress event or settings change). */
  request(): void { this.wanted = true; }

  /** Once per frame: periodic save by sim time, and any waiting request when the write window allows. */
  pump(tick: number): void {
    if (tick < this.lastTick) this.lastTick = tick;
    if (tick - this.lastTick >= this.intervalTicks) { this.wanted = true; this.lastTick = tick; }
    if (this.wanted && this.saves.canWrite) {
      this.saves.save(this.capture(), true);
      this.wanted = false;
    }
  }

  /** Leaving the page: write now regardless of the window. */
  flushNow(): void {
    this.saves.save(this.capture(), true);
    this.wanted = false;
  }
}

/** Events that make progress worth saving at once (pads/hires now; stars, venues, crates… with their cards). */
export const SAVE_EVENTS = new Set<string>(['PadUnlocked', 'StationLeveled', 'StarEarned']);
