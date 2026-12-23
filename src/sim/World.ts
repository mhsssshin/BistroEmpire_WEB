// The simulation root (ARCHITECTURE §1, §9; PRD v2 food truck). Venue loading (grid, tables, stations, pads), the owner
// cooking inside the truck, crew, customers at the order window, tapped pads, police raids and the onboarding
// tutorial. There is no player character: input arrives only as commands (execute). tick() is the only mutator; every random draw comes from a labelled fork of the world seed,
// so adding draws to one system never shifts another.
import { Rng } from '../core/Rng';
import { balance } from '../data/balance';
import type { PadDef, StaffRole, VenueDef } from '../data/types';
import { serveCustomer, stepCustomer, type CustomerCtx, type CustomerState, type CustomerStats } from './agents/Customer';
import type { Command, CommandResult } from './commands';
import { runCommand } from './execute';
import { buildVenueState, type VenueState } from './venueState';
import { globalMult } from './economy';
import { NO_PERKS, type Perks } from './cards';
import { applyGrant, boostMult, buyBoost, buyMichelin, stepBoost } from './systems/Boost';
import { stepStars } from './systems/Stars';
import { MAX_PENDING_EVENTS, type SimEvent } from './events';
import { Grid } from './grid';
import type { MoveIntent } from './input';
import { hashState } from './hash';
import { availablePads, padCost, roundMoney } from './systems/Pads';
import { freshTutorial, onTutorialEvent, skipTutorial, type TutorialState } from './systems/Tutorial';
import { demand, freshStations, outputSlots, stepStation, type DishStats, type StationRun } from './systems/Stations';
import { flee, freshPolice, policeFine, stepPolice, truckClosed, type PoliceState } from './systems/Police';
import { compactQueue, freshSpawner, stepSpawner, type SpawnerState } from './systems/Spawner';
import { collectTable } from './systems/Tables';
import { walkTo } from './agents/walk';
import {
  autoIncomeAdd, autoIncomeRate, autoIncomeTick, chefStations, freshStaff, runnerCarried, spawnCashier, spawnRunner,
  staffCap, startCrew, stepCashier, stepRunner, type StaffCtx, type StaffState,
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
  /** Customers in the venue (not saved: a visit restarts with an empty venue). */
  customers: CustomerState[];
  spawner: SpawnerState;
  stats: CustomerStats;
  /** Cooking state per station of the venue (not saved: a visit starts with empty pans). */
  stations: StationRun[];
  dishes: DishStats;
  /** Wallet cash (the save wallet maps onto it in T09). */
  cash: number;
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
  /** PRD v2 §2: the station the owner is cooking at inside the truck (render), or null. */
  ownerAt: string | null;
  /** PRD v2 §2: ticks each table's CashStack has waited for a cashier (banks itself at table.autoClearSec). */
  tableWait: Record<string, number>;
  /** PRD v2 §3 police raids (session-wide, not saved). */
  police: PoliceState;
}
/** Previous-tick positions for render interpolation (not part of the hashed state). */
export interface Prev { x: number; y: number }

const freshStats = (): CustomerStats => ({ spawned: 0, seated: 0, served: 0, paid: 0, leftSad: 0, cashDropped: 0, cashCollected: 0 });

export class World {
  readonly seed: number;
  private rngs: { spawn: Rng; order: Rng; tip: Rng; look: Rng; rush: Rng; cook: Rng; police: Rng };
  state: WorldState;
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
      cook: root.fork('cook'), police: root.fork('police') };
    this.state = {
      tick: 0, rng: this.rngStates(), venue: null, customers: [], spawner: freshSpawner(), stats: freshStats(),
      stations: [], dishes: { cooked: 0, served: 0, wasted: 0 }, cash: 0, gems: 0, tutorial: freshTutorial(),
      staff: freshStaff(), autoIncome: new Array<number>(balance.staff.autoIncomeWindowSec).fill(0), hint: null,
      rush: freshRush(), goldenStars: 0, playBaseSec: 0, royaltyPerSec: 0, perks: { ...NO_PERKS },
      michelinLevel: 0, boostTicks: 0, ownerAt: null, tableWait: {}, police: freshPolice(),
    };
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
    if (!this.viewOnly) {
      // the free starter runner (PRD v2); a runner pad already done (pre-v2 saves too) is a hire on top of it
      const padRunner = def.layout.pads.some((p) => p.effect.kind === 'hire' && p.effect.role === 'runner' && v.padsDone.includes(p.id));
      v.hires.runner = Math.min(staffCap('runner', def), Math.max(v.hires.runner, startCrew('runner') + (padRunner ? 1 : 0)));
    }
    this.state.ownerAt = null;
    this.state.tableWait = {};
    this.state.customers = [];
    this.state.spawner = freshSpawner();
    this.state.stations = freshStations(def);
    this.state.staff = freshStaff();
    for (let i = 0; i < v.hires.runner; i++) spawnRunner(this.state.staff, def, grid);
    for (let i = 0; i < v.hires.cashier; i++) spawnCashier(this.state.staff, def, grid);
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
    if (cmd.kind === 'flee') return { ok: flee(this.state.police, (e) => this.emit(e)) };
    if (cmd.kind === 'buyPad') return { ok: this.buyPad(cmd.pad) };
    if (cmd.kind === 'buyBoost') return { ok: buyBoost(this.state) };
    if (cmd.kind === 'buyMichelin') return { ok: buyMichelin(this.state) };
    if (cmd.kind === 'grant') return { ok: applyGrant(this.state, cmd) };
    const v = this.state.venue, def = this.venueDef;
    if (!v || !def) return { ok: false };
    return runCommand(cmd, { state: this.state, venue: v, def, emit: (e) => this.emit(e), hire: (r) => this.hire(r) });
  }

  /** Tap a pad (PRD v2 §2): pay its whole price at once, then apply it. */
  private buyPad(id: string): boolean {
    const def = this.venueDef, v = this.state.venue;
    if (!def || !v) return false;
    const pad = availablePads(def, v).find((x) => x.id === id);
    if (!pad) return false;
    const cost = Math.max(0, padCost(pad, def) - (v.padPaid[pad.id] ?? 0));
    if (cost > this.state.cash + 1e-9 * Math.max(1, cost)) return false;
    this.state.cash = roundMoney(Math.max(0, this.state.cash - cost));
    this.emit({ type: 'PadPaid', pad: pad.id, amount: cost });
    v.padPaid[pad.id] = padCost(pad, def);
    this.settlePads();
    return true;
  }

  /** Complete every fully paid pad; a table waits until no customer stands on its tile (they never stand inside one). */
  private settlePads(): void {
    const def = this.venueDef, v = this.state.venue;
    if (!def || !v) return;
    for (const pad of availablePads(def, v)) {
      if ((v.padPaid[pad.id] ?? 0) < padCost(pad, def) - 1e-9) continue;
      if (pad.effect.kind === 'unlock-table' && this.state.customers.some((c) =>
        Math.floor(c.x) === pad.pos.x && Math.floor(c.y) === pad.pos.y)) continue;
      this.completePad(pad);
    }
  }

  private completePad(pad: PadDef): void {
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
    const v = this.state.venue, def = this.venueDef;
    if (!v || !def) return;
    const runners = this.state.staff.runners;
    const h = this.state.tutorial.done ? evaluateBottleneck({ def, customers: this.state.customers, tables: v.tables,
      stations: this.state.stations, stationLevels: v.stationLevels, availablePads: availablePads(def, v).map((x) => x.id),
      carried: (s) => runnerCarried(runners, s) }) : null;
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
      bank: (t, amount) => {
        const td = def.layout.tables.find((x) => x.id === t.id);
        this.bankCash(amount, t.id, td ? td.pos.x + 0.5 : 0, td ? td.pos.y + 0.5 : 0);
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
      bank: (amount, x, y) => this.bankCash(amount, '', x, y),
    };
  }

  /** Cash into the wallet from a take-away hand-over or a settled table (all of it is crew income in v2). */
  private bankCash(amount: number, table: string, x: number, y: number): void {
    const v = this.state.venue;
    this.state.cash = roundMoney(this.state.cash + amount);
    this.state.stats.cashCollected += amount;
    if (v) v.earned += amount;
    autoIncomeAdd(this.state.autoIncome, this.state.tick, amount / boostMult(this.state));   // offline: boost excluded
    this.emit({ type: 'CashBanked', table, amount, x, y });
  }

  /** Advance exactly one fixed step (1/60 s). The only mutator (ARCHITECTURE §9). `_intent` is ignored (PRD v2: no
   *  character control); it stays in the signature so replays and the stepper keep one call shape. */
  tick(_intent?: MoveIntent): void {
    autoIncomeTick(this.state.autoIncome, this.state.tick);
    const rush = this.state.rush;
    const live = this.state.tutorial.done && !!this.venueDef && !this.viewOnly;
    stepRush(rush, this.state.tick, live, this.rngs.rush, (e) => this.emit(e));
    if (this.viewOnly) { this.state.tick++; return; }
    const police = this.state.police;
    const wasClosed = truckClosed(police);
    if (stepPolice(police, live, this.rngs.police, (e) => this.emit(e)) === 'busted') {
      const fine = roundMoney(policeFine(this.state.cash, this.autoIncomePerSec()));
      this.state.cash = roundMoney(this.state.cash - fine);
      this.emit({ type: 'PoliceBusted', fine });
    }
    const closed = truckClosed(police);
    stepBoost(this.state);
    if (this.state.royaltyPerSec > 0) this.state.cash += this.state.royaltyPerSec / balance.fixedHz;
    const ctx = this.ctx();
    if (ctx && closed && !wasClosed) this.closeUp();
    if (ctx && this.venueDef && !closed) this.cook();
    const sctx = ctx ? this.staffCtx(ctx) : null;
    if (sctx && !closed) {
      const st = this.state.staff;
      for (const a of [...st.runners, ...st.cashiers]) this.prevStaff.set(a.id, { x: a.x, y: a.y });
      for (const r of st.runners) stepRunner(r, sctx, st.runners);
      for (const k of st.cashiers) stepCashier(k, sctx, st.cashiers);
      this.autoClearTables();
    }
    if (ctx && this.venueDef) {
      const cs = this.state.customers;
      for (const c of cs) {
        const pv = this.prevAgents.get(c.id);
        if (pv) { pv.x = c.x; pv.y = c.y; } else this.prevAgents.set(c.id, { x: c.x, y: c.y });
      }
      if (!closed && stepSpawner(this.state.spawner, cs, this.venueDef, ctx, this.rngs.spawn, this.rngs.look,
        { spawnMult: spawnMult(rush) * (1 + this.state.perks.spawnRate), criticDue: rush.criticDue })) rush.criticDue = false;
      for (const c of cs) stepCustomer(c, ctx);
      compactQueue(cs, this.venueDef, ctx.grid);
      this.settlePads();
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

  /**
   * Cooking (PRD v2 §2): every Chef cooks their station; the owner works one other station — the one with the most open
   * orders, else the first one with a free output slot (stocking ahead).
   */
  private cook(): void {
    const def = this.venueDef, v = this.state.venue;
    if (!def || !v) return;
    const chefs = chefStations(def, v.hires.chef, v.stationLevels);
    const pk = this.state.perks, perks = { cookSpeed: pk.cookSpeed, instantCook: pk.instantCook, rng: this.rngs.cook };
    const cookable = (run: StationRun) => !chefs.includes(run.id) && (v.stationLevels[run.id] ?? 0) > 0
      && run.ready < outputSlots(def, run.id);
    // the owner finishes the dish in the pan before moving on (half-cooked dishes everywhere would waste the owner)
    const cur = this.state.stations.find((r) => r.id === this.state.ownerAt);
    let owner: string | null = cur && cur.cooked > 0 && cookable(cur) ? cur.id : null;
    if (!owner) {
      let best = -Infinity;
      for (const run of this.state.stations) {
        if (!cookable(run)) continue;
        const d = demand(run.id, this.state.customers, run, runnerCarried(this.state.staff.runners, run.id));
        if (d > best) { best = d; owner = run.id; }
      }
    }
    this.state.ownerAt = owner;
    for (const run of this.state.stations) {
      const chef = chefs.includes(run.id) ? { cookLv: v.staffLv.chef.cook } : null;
      if (stepStation(run, def, v.stationLevels[run.id] ?? 0, run.id === owner, this.state.dishes, chef, perks)) {
        this.emit({ type: 'DishCooked', station: run.id });
      }
    }
  }

  /** No cashier yet: a table's CashStack banks itself after table.autoClearSec (PRD v2 §2). */
  private autoClearTables(): void {
    const v = this.state.venue, def = this.venueDef;
    if (!v || !def) return;
    const wait = this.state.tableWait;
    const limit = Math.round(balance.table.autoClearSec * balance.fixedHz);
    for (const t of v.tables) {
      if (t.cash <= 0) { delete wait[t.id]; continue; }
      if (this.state.staff.cashiers.length > 0) continue;
      wait[t.id] = (wait[t.id] ?? 0) + 1;
      if (wait[t.id]! < limit) continue;
      delete wait[t.id];
      const td = def.layout.tables.find((x) => x.id === t.id);
      this.bankCash(collectTable(t), t.id, td ? td.pos.x + 0.5 : 0, td ? td.pos.y + 0.5 : 0);
    }
  }

  /** The truck leaves (fled or busted): customers walk off without penalty, cash on the tables is banked. */
  private closeUp(): void {
    const v = this.state.venue, def = this.venueDef, grid = this.grid;
    if (!v || !def || !grid) return;
    for (const c of this.state.customers) {
      if (c.phase === 'leaving' || c.phase === 'gone') continue;
      if (c.table) { const t = v.tables.find((x) => x.id === c.table); if (t && t.occupant === c.id) t.occupant = null; }
      c.table = null; c.pickup = null; c.slot = null; c.order = null;
      c.phase = 'leaving';
      walkTo(c, def.layout.door, grid);
    }
    for (const t of v.tables) {
      if (t.cash <= 0) continue;
      const td = def.layout.tables.find((x) => x.id === t.id);
      this.bankCash(collectTable(t), t.id, td ? td.pos.x + 0.5 : 0, td ? td.pos.y + 0.5 : 0);
    }
    this.state.tableWait = {};
  }

  /** Give a waiting customer their dish. Called by systems inside tick() (the runner) and by tests. */
  serve(customerId: number, station: string): boolean {
    const c = this.state.customers.find((x) => x.id === customerId), ctx = this.ctx();
    return !!c && !!ctx && serveCustomer(c, station, ctx);
  }

  /** Collect a table cash stack and clean it; inside tick() only (cashier, auto-clear) or tests. */
  collect(tableId: string): number {
    const t = this.state.venue?.tables.find((x) => x.id === tableId);
    return t ? collectTable(t) : 0;
  }

  /** Events since the last call. */
  drainEvents(): SimEvent[] { const e = this.events; this.events = []; return e; }

  hash(): string { return hashState(this.state); }
}
