// The simulation root (ARCHITECTURE §1, §9). T04: venue loading (grid, tables, stations, pads). T05: the Player, moved
// by one MoveIntent per tick. T06: customers, spawner, tables. T07: stations, auto-interactions, cash. T08: pads and
// the onboarding tutorial. tick() is the only mutator; every random draw comes from a labelled fork of the world seed,
// so adding draws to one system never shifts another.
import { Rng } from '../core/Rng';
import { balance } from '../data/balance';
import type { PadDef, StaffRole, VenueDef } from '../data/types';
import { serveCustomer, stepCustomer, type CustomerCtx, type CustomerState, type CustomerStats } from './agents/Customer';
import { chooseInteraction, type Interaction } from './agents/Interact';
import { stepPlayer, spawnPlayer, type PlayerState } from './agents/Player';
import type { Command, CommandResult } from './commands';
import { runCommand } from './execute';
import { buildVenueState, type VenueState } from './venueState';
import { globalMult } from './economy';
import { NO_PERKS, type Perks } from './cards';
import { applyGrant, boostMult, buyBoost, buyMichelin, stepBoost } from './systems/Boost';
import { stepStars } from './systems/Stars';
import { MAX_PENDING_EVENTS, type SimEvent } from './events';
import { Grid } from './grid';
import { NO_INTENT, type MoveIntent } from './input';
import { hashState } from './hash';
import { availablePads, drainAmount, nudgeOff, padCost, roundMoney } from './systems/Pads';
import { freshTutorial, onTutorialEvent, skipTutorial, type TutorialState } from './systems/Tutorial';
import { freshStations, outputSlots, stepStation, type DishStats, type StationRun } from './systems/Stations';
import { compactQueue, freshSpawner, stepSpawner, type SpawnerState } from './systems/Spawner';
import { collectTable } from './systems/Tables';
import {
  autoIncomeAdd, autoIncomeRate, autoIncomeTick, chefStations, freshStaff, runnerCarried, spawnCashier, spawnRunner,
  staffCap, stepCashier, stepRunner, type StaffCtx, type StaffState,
} from './systems/Staff';
import { evaluateBottleneck, HINT_EVERY_TICKS, type Hint } from './systems/Bottleneck';
import { freshRush, rushTipMult, spawnMult, stepRush, type RushState } from './systems/Events';

export type { TableState } from './systems/Tables';

export type { VenueState } from './venueState';
export interface RngStates { spawn: number; order: number; tip: number; look: number; rush: number; cook: number }
export interface WorldState {
  tick: number;
  rng: RngStates;
  venue: VenueState | null;
  /** The owner; null until a venue is loaded. Not saved: every venue entry starts at the spawn tile. */
  player: PlayerState | null;
  /** Customers in the venue (not saved: a visit restarts with an empty venue). */
  customers: CustomerState[];
  spawner: SpawnerState;
  stats: CustomerStats;
  /** Cooking state per station of the venue (not saved: a visit starts with empty pans). */
  stations: StationRun[];
  dishes: DishStats;
  /** Wallet cash (the save wallet maps onto it in T09). */
  cash: number;
  /** What the player did on the last tick (render / tests). */
  lastAction: Interaction | null;
  /** Gems (earned from missions/cards in T19–T20; shown in the HUD from T08). */
  gems: number;
  /** First-session onboarding arrows (saved in T09). */
  tutorial: TutorialState;
  /** Runners and cashiers walking the venue (not saved: respawned from the hire counts on every visit). */
  staff: StaffState;
  /** Staff-only income per sim-second over the last balance.staff.autoIncomeWindowSec seconds (ring buffer). */
  autoIncome: number[];
  /** Bottleneck Hint (T12): re-evaluated every 120 ticks once the onboarding arrows are done. */
  hint: Hint | null;
  /** Lunch Rush / VIP Critic scheduler (T13); session-wide, survives venue changes. */
  rush: RushState;
  /** Golden Stars (T16): one per venue star, all venues, capped; recomputed from the stars on load. */
  goldenStars: number;
  /** Michelin level 0..5 and remaining 2× boost ticks (T20, saved). */
  michelinLevel: number;
  boostTicks: number;
  /** Total play seconds before this session (from the save): star times are playBaseSec + tick / 60. */
  playBaseSec: number;
  /** Franchise royalty from past venues (T17): 5% of their staff income at leave, paid every tick. */
  royaltyPerSec: number;
  /** Card passives (T19), set by the app from the save's cards. */
  perks: Perks;
}
/** Previous-tick positions for render interpolation (not part of the hashed state). */
export interface Prev { x: number; y: number }

const freshStats = (): CustomerStats => ({ spawned: 0, seated: 0, served: 0, paid: 0, leftSad: 0, cashDropped: 0, cashCollected: 0 });

export class World {
  readonly seed: number;
  private rngs: { spawn: Rng; order: Rng; tip: Rng; look: Rng; rush: Rng; cook: Rng };
  state: WorldState;
  prev: Prev;
  /** Customer positions at the previous tick, by id (render interpolation). */
  prevAgents = new Map<number, Prev>();
  /** Runner / cashier positions at the previous tick, by staff id (render interpolation). */
  prevStaff = new Map<number, Prev>();
  /** Definition of the loaded venue (static data, not hashed). */
  venueDef: VenueDef | null = null;
  /** Walkable grid of the loaded venue (derived from venueDef + state, not hashed). */
  grid: Grid | null = null;
  /** Visiting a past venue (T17): only the owner walks; no customers, purchases, stars or royalty — progress is untouched. */
  viewOnly = false;
  /** Events since the last drain (UI/audio consume them once per frame). */
  private events: SimEvent[] = [];

  constructor(seed: number) {
    this.seed = seed >>> 0;
    const root = new Rng(this.seed);
    this.rngs = { spawn: root.fork('spawn'), order: root.fork('order'), tip: root.fork('tip'), look: root.fork('look'), rush: root.fork('rush'),
      cook: root.fork('cook') };
    this.state = {
      tick: 0, rng: this.rngStates(), venue: null, player: null, customers: [], spawner: freshSpawner(), stats: freshStats(),
      stations: [], dishes: { cooked: 0, served: 0, wasted: 0 }, cash: 0, lastAction: null, gems: 0, tutorial: freshTutorial(),
      staff: freshStaff(), autoIncome: new Array<number>(balance.staff.autoIncomeWindowSec).fill(0), hint: null,
      rush: freshRush(), goldenStars: 0, playBaseSec: 0, royaltyPerSec: 0, perks: { ...NO_PERKS },
      michelinLevel: 0, boostTicks: 0,
    };
    this.prev = { x: 0, y: 0 };
  }

  get tickCount(): number { return this.state.tick; }

  private rngStates(): RngStates {
    const r = this.rngs;
    return { spawn: r.spawn.state, order: r.order.state, tip: r.tip.state, look: r.look.state, rush: r.rush.state, cook: r.cook.state };
  }

  /**
   * Enter a venue. With `saved` the venue resumes (T09/T17); otherwise it starts fresh: initial tables, the first
   * station at level 1, no pads done. Builds the walkable grid; unlocked tables block their tile. Customers and the
   * spawner always restart (a visit begins with an empty venue).
   */
  loadVenue(def: VenueDef, saved?: VenueState): void {
    const v = buildVenueState(def, saved);
    if (!saved) this.state.cash += def.seedCash;
    this.state.venue = v;
    this.venueDef = def;
    const grid = Grid.fromLayout(def.layout);
    for (const t of def.layout.tables) {
      if (v.tables.find((s) => s.id === t.id)?.unlocked) grid.setBlocked(t.pos.x, t.pos.y, true);
    }
    this.grid = grid;
    this.state.player = spawnPlayer(def.layout.playerSpawn);
    this.prev.x = this.state.player.x; this.prev.y = this.state.player.y;
    this.state.customers = [];
    this.state.spawner = freshSpawner();
    this.state.stations = freshStations(def);
    this.state.staff = freshStaff();
    for (let i = 0; i < v.hires.runner; i++) spawnRunner(this.state.staff, def, grid);
    for (let i = 0; i < v.hires.cashier; i++) spawnCashier(this.state.staff, def, grid);
    this.state.lastAction = null;
    this.prevAgents.clear();
  }

  /** Pads that are not done and whose requirements are all done (shown in the world). */
  availablePads(): PadDef[] {
    const v = this.state.venue, def = this.venueDef;
    return v && def ? availablePads(def, v) : [];
  }

  /** Every sim event goes through here: queued for the UI and fed to the tutorial. */
  private emit(e: SimEvent): void {
    this.events.push(e);
    if (this.events.length > MAX_PENDING_EVENTS) this.events.shift();
    if (this.venueDef) onTutorialEvent(this.state.tutorial, e, this.venueDef);
  }

  /** Opening any panel ends the onboarding arrows (PRD §2.2). Panels call this through the skipTutorial command. */
  skipTutorial(): void { skipTutorial(this.state.tutorial); }

  /**
   * Apply a panel command between ticks (the other mutator besides tick(), ARCHITECTURE §9). Purchases are atomic:
   * the whole plan is checked against the wallet first, then applied, or nothing changes.
   */
  execute(cmd: Command): CommandResult {
    if (cmd.kind === 'skipTutorial') { this.skipTutorial(); return { ok: true }; }
    if (this.viewOnly) return { ok: false };
    if (cmd.kind === 'buyBoost') return { ok: buyBoost(this.state) };
    if (cmd.kind === 'buyMichelin') return { ok: buyMichelin(this.state) };
    if (cmd.kind === 'grant') return { ok: applyGrant(this.state, cmd) };
    const v = this.state.venue, def = this.venueDef;
    if (!v || !def) return { ok: false };
    return runCommand(cmd, { state: this.state, venue: v, def, emit: (e) => this.emit(e), hire: (r) => this.hire(r) });
  }

  /** Pay into the pad under the player; complete fully paid pads whose tile is clear. */
  private stepPads(p: PlayerState, a: Interaction | null): void {
    const def = this.venueDef, v = this.state.venue, grid = this.grid;
    if (!def || !v || !grid) return;
    if (a?.kind === 'pad') {
      const pad = def.layout.pads.find((x) => x.id === a.pad);
      if (pad) {
        const amount = drainAmount(pad, def, v.padPaid[pad.id] ?? 0, this.state.cash);
        if (amount > 0) {
          this.state.cash = roundMoney(this.state.cash - amount);
          v.padPaid[pad.id] = roundMoney((v.padPaid[pad.id] ?? 0) + amount);
          this.emit({ type: 'PadPaid', pad: pad.id, amount });
        }
      }
    }
    for (const pad of availablePads(def, v)) {
      const paid = v.padPaid[pad.id] ?? 0;
      if (paid < padCost(pad, def) - 1e-9) continue;
      // a table needs its tile free of customers before it can appear (they never stand inside a table)
      if (pad.effect.kind === 'unlock-table' && this.state.customers.some((c) =>
        Math.floor(c.x) === pad.pos.x && Math.floor(c.y) === pad.pos.y)) continue;
      this.completePad(pad, p);
    }
  }

  private completePad(pad: PadDef, p: PlayerState): void {
    const def = this.venueDef, v = this.state.venue, grid = this.grid;
    if (!def || !v || !grid) return;
    delete v.padPaid[pad.id];
    v.padsDone.push(pad.id);
    const e = pad.effect;
    if (e.kind === 'unlock-table') {
      const t = v.tables.find((x) => x.id === e.tableId), td = def.layout.tables.find((x) => x.id === e.tableId);
      if (t && td) {
        t.unlocked = true;
        grid.setBlocked(td.pos.x, td.pos.y, true);
        nudgeOff(p, td.pos, grid);
      }
    } else if (e.kind === 'unlock-station') {
      v.stationLevels[e.stationId] = Math.max(1, v.stationLevels[e.stationId] ?? 0);
    } else if (e.kind === 'hire') {
      this.hire(e.role);
    }
    this.emit({ type: 'PadUnlocked', pad: pad.id, effect: e.kind });
  }

  /** Add one staff member of `role` (pad effect or STAFF panel); walking staff appear at their home tile. */
  private hire(role: StaffRole): void {
    const v = this.state.venue, def = this.venueDef, grid = this.grid;
    if (!v || !def || !grid || v.hires[role] >= staffCap(role, def)) return;
    v.hires[role]++;
    if (role === 'runner') spawnRunner(this.state.staff, def, grid);
    if (role === 'cashier') spawnCashier(this.state.staff, def, grid);
    this.emit({ type: 'StaffHired', role, count: v.hires[role] });
  }

  /** Re-evaluate the Bottleneck Hint; emits Bottleneck when it changes (so it can change at most every 2 s). */
  private updateHint(): void {
    const v = this.state.venue, def = this.venueDef, p = this.state.player;
    if (!v || !def) return;
    const runners = this.state.staff.runners;
    const h = this.state.tutorial.done ? evaluateBottleneck({ def, customers: this.state.customers, tables: v.tables,
      stations: this.state.stations, stationLevels: v.stationLevels, availablePads: availablePads(def, v).map((x) => x.id),
      carried: (s) => (p ? p.carry.filter((x) => x === s).length : 0) + runnerCarried(runners, s) }) : null;
    const old = this.state.hint;
    if (old?.kind === h?.kind && old?.target === h?.target) { this.state.hint = h; return; }
    this.state.hint = h;
    this.emit({ type: 'Bottleneck', kind: h ? h.kind : null, target: h ? h.target : null });
  }

  /** Every dish price: Golden Stars (+ Franchise Mogul points) × Celebrity Chef Aiko (BALANCE §1 globalMult; Michelin T20). */
  profitMult(): number {
    const p = this.state.perks;
    return globalMult(this.state.goldenStars, this.state.michelinLevel, p.allProfit, p.goldenStarPoints) * boostMult(this.state);
  }

  /** Staff-only income per second (rolling window), written to the save for offline/royalty (T18/T17). */
  autoIncomePerSec(): number { return autoIncomeRate(this.state.autoIncome); }

  private staffCtx(ctx: CustomerCtx): StaffCtx | null {
    const v = this.state.venue, def = this.venueDef;
    if (!v || !def) return null;
    return {
      def, grid: ctx.grid, tables: v.tables, stations: this.state.stations, customers: this.state.customers, levels: v.staffLv,
      perks: this.state.perks,
      serve: (c, station) => {
        if (!serveCustomer(c, station, ctx, 'runner')) return false;
        this.state.dishes.served++;
        return true;
      },
      bank: (t, amount, auto) => {
        this.state.cash = roundMoney(this.state.cash + amount);
        this.state.stats.cashCollected += amount; v.earned += amount;
        if (auto) autoIncomeAdd(this.state.autoIncome, this.state.tick, amount / boostMult(this.state));   // offline: boost excluded
        const td = def.layout.tables.find((x) => x.id === t.id);
        if (td) this.emit({ type: 'CashBanked', table: t.id, amount, x: td.pos.x + 0.5, y: td.pos.y + 0.5 });
      },
      emit: (e) => this.emit(e),
    };
  }

  private ctx(): CustomerCtx | null {
    const v = this.state.venue, def = this.venueDef, grid = this.grid;
    if (!v || !def || !grid) return null;
    return {
      grid, door: def.layout.door, tables: v.tables, stationLevels: v.stationLevels, stations: def.stations,
      priceMult: def.priceMult * this.profitMult(), rngOrder: this.rngs.order, rngTip: this.rngs.tip, stats: this.state.stats,
      tipMult: rushTipMult(this.state.rush), perks: this.state.perks, emit: (e) => this.emit(e),
    };
  }

  /** Advance exactly one fixed step (1/60 s). The only mutator (ARCHITECTURE §9). */
  tick(intent: MoveIntent = NO_INTENT): void {
    autoIncomeTick(this.state.autoIncome, this.state.tick);
    const rush = this.state.rush;
    const rushOn = this.state.tutorial.done && !!this.venueDef && !this.viewOnly;
    stepRush(rush, this.state.tick, rushOn, this.rngs.rush, (e) => this.emit(e));
    const p = this.state.player;
    if (p && this.grid) {
      this.prev.x = p.x; this.prev.y = p.y;
      stepPlayer(p, intent, this.grid, (this.viewOnly ? 1 : boostMult(this.state)) / balance.fixedHz);   // boost: 2× speed
    }
    if (this.viewOnly) { this.state.tick++; return; }
    stepBoost(this.state);
    if (this.state.royaltyPerSec > 0) this.state.cash += this.state.royaltyPerSec / balance.fixedHz;
    const ctx = this.ctx();
    if (ctx && this.venueDef && p) this.interact(p, ctx);
    const sctx = ctx ? this.staffCtx(ctx) : null;
    if (sctx) {
      const st = this.state.staff;
      for (const a of [...st.runners, ...st.cashiers]) this.prevStaff.set(a.id, { x: a.x, y: a.y });
      for (const r of st.runners) stepRunner(r, sctx, st.runners);
      for (const k of st.cashiers) stepCashier(k, sctx, st.cashiers);
    }
    if (ctx && this.venueDef) {
      const cs = this.state.customers;
      for (const c of cs) {
        const pv = this.prevAgents.get(c.id);
        if (pv) { pv.x = c.x; pv.y = c.y; } else this.prevAgents.set(c.id, { x: c.x, y: c.y });
      }
      if (stepSpawner(this.state.spawner, cs, this.venueDef, ctx, this.rngs.spawn, this.rngs.look,
        { spawnMult: spawnMult(rush) * (1 + this.state.perks.spawnRate), criticDue: rush.criticDue })) rush.criticDue = false;
      for (const c of cs) stepCustomer(c, ctx);
      compactQueue(cs, this.venueDef, ctx.grid);
      if (cs.some((c) => c.phase === 'gone')) {
        for (const c of cs) if (c.phase === 'gone') this.prevAgents.delete(c.id);
        this.state.customers = cs.filter((c) => c.phase !== 'gone');
      }
    }
    if (this.state.tick % HINT_EVERY_TICKS === 0) this.updateHint();
    if (this.venueDef) stepStars(this.state, this.venueDef, (e) => this.emit(e));
    this.state.tick++;
    this.state.rng = this.rngStates();
  }

  /** Player auto-interaction (ARCHITECTURE §4.6) and station cooking for this tick. */
  private interact(p: PlayerState, ctx: CustomerCtx): void {
    const def = this.venueDef, v = this.state.venue;
    if (!def || !v) return;
    const chefs = chefStations(def, v.hires.chef, v.stationLevels);
    const pk = this.state.perks, cook = { cookSpeed: pk.cookSpeed, instantCook: pk.instantCook, rng: this.rngs.cook };
    const a = chooseInteraction(p, { def, tables: v.tables, stations: this.state.stations, stationLevels: v.stationLevels,
      customers: this.state.customers, pads: availablePads(def, v), cash: this.state.cash, chefs });
    this.state.lastAction = a;
    let assisted: string | null = null;
    if (a?.kind === 'collect') {
      const t = v.tables.find((x) => x.id === a.table), td = def.layout.tables.find((x) => x.id === a.table);
      const amount = t ? collectTable(t) : 0;
      this.state.cash += amount;
      this.state.stats.cashCollected += amount; v.earned += amount;
      if (td) ctx.emit({ type: 'CashCollected', table: a.table, amount, x: td.pos.x + 0.5, y: td.pos.y + 0.5 });
    } else if (a?.kind === 'pickup') {
      const run = this.state.stations.find((r) => r.id === a.station);
      if (run && run.ready > 0) { run.ready--; p.carry.push(a.station); ctx.emit({ type: 'DishPickedUp', station: a.station }); }
    } else if (a?.kind === 'swap') {
      const run = this.state.stations.find((r) => r.id === a.station);
      const back = this.state.stations.find((r) => r.id === a.drop);
      const i = p.carry.indexOf(a.drop);
      if (run && run.ready > 0 && i >= 0) {
        p.carry.splice(i, 1);
        if (back && back.ready < outputSlots(def, back.id)) back.ready++;
        else this.state.dishes.wasted++;   // its station is full: the spare dish is thrown away
        ctx.emit({ type: 'DishReturned', station: a.drop });
        run.ready--; p.carry.push(a.station); ctx.emit({ type: 'DishPickedUp', station: a.station });
      }
    } else if (a?.kind === 'serve') {
      const c = this.state.customers.find((x) => x.id === a.customer);
      const i = p.carry.indexOf(a.station);
      if (c && i >= 0 && serveCustomer(c, a.station, ctx)) { p.carry.splice(i, 1); this.state.dishes.served++; }
    } else if (a?.kind === 'cook') {
      assisted = a.station;
    }
    this.stepPads(p, a);
    for (const run of this.state.stations) {
      const chef = chefs.includes(run.id) ? { cookLv: v.staffLv.chef.cook } : null;
      if (stepStation(run, def, v.stationLevels[run.id] ?? 0, run.id === assisted, this.state.dishes, chef, cook)) {
        ctx.emit({ type: 'DishCooked', station: run.id });
      }
    }
  }

  /** Give a waiting customer their dish. Called by systems inside tick() (T07 player, T11 runner) and by tests. */
  serve(customerId: number, station: string): boolean {
    const c = this.state.customers.find((x) => x.id === customerId), ctx = this.ctx();
    return !!c && !!ctx && serveCustomer(c, station, ctx);
  }

  /** Collect a table cash stack and clean it; inside tick() only (T07 player, T11 cashier) or tests. */
  collect(tableId: string): number {
    const t = this.state.venue?.tables.find((x) => x.id === tableId);
    return t ? collectTable(t) : 0;
  }

  /** Events since the last call. */
  drainEvents(): SimEvent[] { const e = this.events; this.events = []; return e; }

  hash(): string { return hashState(this.state); }
}
