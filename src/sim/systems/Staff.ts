// Staff (ARCHITECTURE §4.3–4.5, PRD v1.1 §2.1 Stage B, §3.3). Chef, Runner and Cashier automate the three
// bottleneck stages: cooking, delivery and table turnover.
// - Chef n works station n (menu order) once that station is unlocked; a chef's station cooks only while it has
//   demand, at cookSec / (1 + 0.05·cookLv). The player does not cook-assist a chef's station.
// - Runner: idle → toStation (reserves up to carry-cap waiting customers of a station with ready dishes) → picks up
//   → delivering (nearest target first; a dish whose customer left is re-assigned to another waiting customer of the
//   same station, or carried back) → idle. Every dish goes to a customer who ordered that station.
// - Cashier: idle → toTable (a table with a CashStack no other cashier targets) → settling → the cash goes to the
//   register pile, which is banked at once while a cashier exists (ARCHITECTURE §4.5) → idle.
// Upgrades are per role (all runners share the runner levels); the save keeps them on every staff entry.
import { balance } from '../../data/balance';
import { STAFF } from '../../data/staff';
import type { StaffRole, StaffStat, Vec2, VenueDef } from '../../data/types';
import { runnerCarry, staffSpeed } from '../economy';
import type { Perks } from '../cards';
import type { SimEvent } from '../events';
import type { Grid } from '../grid';
import { ticks, wantsDish, type CustomerState } from '../agents/Customer';
import { tileOf, walkStep, walkTo, type Walker } from '../agents/walk';
import { outputSlots, type StationRun } from './Stations';
import { collectTable, type TableState } from './Tables';

export interface StaffLevels {
  chef: { cook: number };
  runner: { speed: number; carry: number };
  cashier: { speed: number; settle: number };
}
export const freshStaffLevels = (): StaffLevels => ({ chef: { cook: 0 }, runner: { speed: 0, carry: 0 }, cashier: { speed: 0, settle: 0 } });

export interface CarriedDish { station: string; customer: number | null }

export interface RunnerState extends Walker {
  id: number;
  phase: 'idle' | 'toStation' | 'delivering' | 'returning';
  station: string | null;
  /** Customers this runner is fetching dishes for (before pickup). */
  reserved: number[];
  carry: CarriedDish[];
  /** Ticks of hand-over left (pickup / serve). */
  timer: number;
  home: Vec2;
}

export interface CashierState extends Walker {
  id: number;
  phase: 'idle' | 'toTable' | 'settling';
  table: string | null;
  timer: number;
  home: Vec2;
}

export interface StaffState { runners: RunnerState[]; cashiers: CashierState[]; nextId: number }
export const freshStaff = (): StaffState => ({ runners: [], cashiers: [], nextId: 1 });

/** What staff steps need from the world. */
export interface StaffCtx {
  def: VenueDef;
  grid: Grid;
  tables: TableState[];
  stations: StationRun[];
  customers: CustomerState[];
  levels: StaffLevels;
  /** Card passives (T19): runner speed and carry. */
  perks?: Perks;
  /** Serve a waiting customer (Customer.serveCustomer, marked as served by a runner). */
  serve(c: CustomerState, station: string): boolean;
  /** Bank a settled CashStack (register pile → wallet); auto = it came from a runner-served customer. */
  bank(table: TableState, amount: number, auto: boolean): void;
  emit(e: SimEvent): void;
}

// ------------------------------------------------------------------ roles, caps, costs

/** Most staff of a role this venue can have (chef: one per station). */
export function staffCap(role: StaffRole, def: VenueDef): number {
  return role === 'chef' ? Math.min(STAFF.chef.maxPerVenue, def.stations.length) : STAFF[role].maxPerVenue;
}

/** Stations with a working chef: chef n works station n, once unlocked. */
export function chefStations(def: VenueDef, chefs: number, levels: Readonly<Record<string, number>>): string[] {
  return def.stations.slice(0, Math.min(chefs, def.stations.length)).filter((id) => (levels[id] ?? 0) > 0);
}

export interface HirePlan { ok: boolean; cost: number; reason: 'ok' | 'pad' | 'cap' | 'station' | 'cash' }

/** The next hire of `role` from the panel. The first one of each role is its pad. */
/** Free crew every truck starts with (PRD v2 §2: one runner). */
export function startCrew(role: StaffRole): number {
  return (balance.startCrew as Partial<Record<StaffRole, number>>)[role] ?? 0;
}

export function planHire(role: StaffRole, def: VenueDef, hires: Readonly<Record<StaffRole, number>>,
  levels: Readonly<Record<string, number>>, cash: number): HirePlan {
  const n = hires[role] ?? 0;
  const cost = (STAFF[role].hireCost[n] ?? Infinity) * def.costMult;
  if (n >= staffCap(role, def)) return { ok: false, cost, reason: 'cap' };
  // the first hire you buy comes from the role's pad; the free starter crew (PRD v2: one runner) does not count
  if (n <= startCrew(role)) return { ok: false, cost, reason: 'pad' };
  if (role === 'chef' && (levels[def.stations[n] ?? ''] ?? 0) <= 0) return { ok: false, cost, reason: 'station' };
  if (cost > cash + 1e-9 * Math.max(1, cash)) return { ok: false, cost, reason: 'cash' };
  return { ok: true, cost, reason: 'ok' };
}

export function staffLevel(levels: StaffLevels, role: StaffRole, stat: StaffStat): number {
  return (levels[role] as Record<string, number>)[stat] ?? 0;
}

export interface UpgradePlan { ok: boolean; cost: number; level: number; maxLevel: number; reason: 'ok' | 'none' | 'max' | 'cash' | 'stat' }

export function planUpgrade(role: StaffRole, stat: StaffStat, def: VenueDef, hires: Readonly<Record<StaffRole, number>>,
  levels: StaffLevels, cash: number): UpgradePlan {
  const u = STAFF[role].upgrades.find((x) => x.id === stat);
  if (!u) return { ok: false, cost: 0, level: 0, maxLevel: 0, reason: 'stat' };
  const level = staffLevel(levels, role, stat);
  const cost = u.baseCost * def.costMult * Math.pow(u.growth, level);
  const base = { cost, level, maxLevel: u.maxLevel };
  if ((hires[role] ?? 0) <= 0) return { ok: false, ...base, reason: 'none' };
  if (level >= u.maxLevel) return { ok: false, ...base, reason: 'max' };
  if (cost > cash + 1e-9 * Math.max(1, cash)) return { ok: false, ...base, reason: 'cash' };
  return { ok: true, ...base, reason: 'ok' };
}

// ------------------------------------------------------------------ placement

/** Nearest walkable tile to `want` (ring search), deterministic. */
function nearestWalkable(grid: Grid, want: Vec2): Vec2 {
  for (let r = 0; r < 12; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (grid.walkable(want.x + dx, want.y + dy)) return { x: want.x + dx, y: want.y + dy };
    }
  }
  return want;
}

/** PRD v2: runners wait at the hatch left of the order window; cashiers by the picnic tables on the left edge. */
export function homeTile(role: 'runner' | 'cashier', index: number, def: VenueDef, grid: Grid): Vec2 {
  const reg = def.layout.register;
  const want = role === 'cashier'
    ? { x: 1, y: 5 + 2 * (index % 3) }
    : { x: reg.x - 1 - (index % 4) * 3, y: reg.y + 1 };
  return nearestWalkable(grid, want);
}

export function spawnRunner(s: StaffState, def: VenueDef, grid: Grid): RunnerState {
  const home = homeTile('runner', s.runners.length, def, grid);
  const r: RunnerState = { id: s.nextId++, x: home.x + 0.5, y: home.y + 0.5, path: [], goal: null, face: -1,
    phase: 'idle', station: null, reserved: [], carry: [], timer: 0, home };
  s.runners.push(r);
  return r;
}

export function spawnCashier(s: StaffState, def: VenueDef, grid: Grid): CashierState {
  const home = homeTile('cashier', s.cashiers.length, def, grid);
  const c: CashierState = { id: s.nextId++, x: home.x + 0.5, y: home.y + 0.5, path: [], goal: null, face: -1,
    phase: 'idle', table: null, timer: 0, home };
  s.cashiers.push(c);
  return c;
}

// ------------------------------------------------------------------ runner

const near = (a: { x: number; y: number }, b: { x: number; y: number }, r: number) => Math.hypot(a.x - b.x, a.y - b.y) <= r + 1e-9;
const manhattan = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const frontOf = (def: VenueDef, station: string): Vec2 | null => {
  const s = def.layout.stationSlots[station];
  return s ? { x: s.pos.x, y: s.pos.y + 1 } : null;
};

/** Customer ids some runner is already fetching or carrying a dish for. */
function claimed(runners: readonly RunnerState[]): Set<number> {
  const out = new Set<number>();
  for (const r of runners) {
    for (const id of r.reserved) out.add(id);
    for (const d of r.carry) if (d.customer !== null) out.add(d.customer);
  }
  return out;
}

/** A runner may fetch for a customer as soon as the order is placed (PRD v2: the dish meets them at their seat). */
const waitingFor = (c: CustomerState, station: string) => wantsDish(c, station);

/** Dishes of `station` held by runners (for demand). */
export function runnerCarried(runners: readonly RunnerState[], station: string): number {
  let n = 0;
  for (const r of runners) for (const d of r.carry) if (d.station === station) n++;
  return n;
}

function goWalk(w: Walker, tile: Vec2, grid: Grid): void {
  if (w.goal && w.goal.x === tile.x && w.goal.y === tile.y && (w.path.length > 0 || (tileOf(w).x === tile.x && tileOf(w).y === tile.y))) return;
  walkTo(w, tile, grid);
}

/** Give carried dishes without a customer to waiting, unclaimed customers of their station. */
function reassign(r: RunnerState, ctx: StaffCtx, all: readonly RunnerState[]): void {
  for (const d of r.carry) {
    if (d.customer !== null) {
      const c = ctx.customers.find((x) => x.id === d.customer);
      if (!c || !waitingFor(c, d.station)) d.customer = null;
    }
  }
  for (const d of r.carry) {
    if (d.customer !== null) continue;
    const taken = claimed(all);
    let best: CustomerState | null = null;
    for (const c of ctx.customers) {
      if (!waitingFor(c, d.station) || taken.has(c.id)) continue;
      if (!best || manhattan(r, c) < manhattan(r, best)) best = c;
    }
    if (best) d.customer = best.id;
  }
}

export function stepRunner(r: RunnerState, ctx: StaffCtx, all: readonly RunnerState[]): void {
  const step = staffSpeed(STAFF.runner.baseSpeed, ctx.levels.runner.speed, ctx.perks?.runnerSpeed ?? 0) / balance.fixedHz;
  const cap = runnerCarry(ctx.levels.runner.carry, ctx.perks?.runnerCarry ?? 0);
  if (r.timer > 0) { r.timer--; return; }
  if (r.carry.length > 0) reassign(r, ctx, all);
  switch (r.phase) {
    case 'idle': {
      if (r.carry.some((d) => d.customer !== null)) { r.phase = 'delivering'; return; }
      if (r.carry.length > 0) {
        // nobody left to eat what we hold: put it back on its station when there is room
        const st = r.carry[0]!.station, run = ctx.stations.find((x) => x.id === st), front = frontOf(ctx.def, st);
        if (run && front && run.ready < outputSlots(ctx.def, st)) { r.phase = 'returning'; r.station = st; goWalk(r, front, ctx.grid); }
        else walkStep(r, step, ctx.grid);
        return;
      }
      const job = findPickup(r, ctx, all, cap);
      if (job) {
        r.phase = 'toStation'; r.station = job.station; r.reserved = job.customers;
        goWalk(r, job.front, ctx.grid);
        return;
      }
      goWalk(r, r.home, ctx.grid);
      walkStep(r, step, ctx.grid);
      return;
    }
    case 'toStation': {
      const st = r.station ?? '', run = ctx.stations.find((x) => x.id === st);
      r.reserved = r.reserved.filter((id) => { const c = ctx.customers.find((x) => x.id === id); return !!c && waitingFor(c, st); });
      if (!run || r.reserved.length === 0) { r.reserved = []; r.phase = 'idle'; r.station = null; return; }
      if (!walkStep(r, step, ctx.grid)) return;
      // at the counter: take one dish per reserved customer, then fill up for other unclaimed waiting customers
      const taken = claimed(all);
      const extra = ctx.customers.filter((c) => waitingFor(c, st) && !taken.has(c.id)).map((c) => c.id);
      let got = 0;
      for (const id of [...r.reserved, ...extra]) {
        if (run.ready <= 0 || r.carry.length >= cap) break;
        run.ready--; r.carry.push({ station: st, customer: id }); got++;
        ctx.emit({ type: 'DishPickedUp', station: st });
      }
      r.reserved = []; r.station = null;
      r.phase = got > 0 ? 'delivering' : 'idle';
      r.timer = got * ticks(balance.staff.handSec);
      return;
    }
    case 'delivering': {
      const targets = r.carry.filter((d) => d.customer !== null);
      if (targets.length === 0) { r.phase = 'idle'; return; }
      // serve anyone in reach, else walk to the nearest target
      for (const d of targets) {
        const c = ctx.customers.find((x) => x.id === d.customer);
        if (c && near(r, c, balance.agent.serveRadius) && ctx.serve(c, d.station)) {
          r.carry.splice(r.carry.indexOf(d), 1);
          r.timer = ticks(balance.staff.handSec);
          if (!r.carry.some((x) => x.customer !== null)) r.phase = 'idle';
          return;
        }
      }
      let best: CustomerState | null = null;
      for (const d of targets) {
        const c = ctx.customers.find((x) => x.id === d.customer);
        if (c && (!best || manhattan(r, c) < manhattan(r, best))) best = c;
      }
      // a customer still on the way is met at their seat / pick-up spot
      if (best) { goWalk(r, best.phase === 'waiting' ? tileOf(best) : best.dest ?? tileOf(best), ctx.grid); walkStep(r, step, ctx.grid); }
      return;
    }
    case 'returning': {
      const st = r.station ?? '', run = ctx.stations.find((x) => x.id === st);
      if (r.carry.some((d) => d.customer !== null)) { r.phase = 'delivering'; r.station = null; return; }
      if (!run || !walkStep(r, step, ctx.grid)) { if (!run) r.phase = 'idle'; return; }
      for (let i = r.carry.length - 1; i >= 0; i--) {
        if (r.carry[i]!.station === st && run.ready < outputSlots(ctx.def, st)) { r.carry.splice(i, 1); run.ready++; }
      }
      r.phase = 'idle'; r.station = null;
      return;
    }
  }
}

/** The best pickup for an idle runner: nearest station with ready dishes for waiting, unclaimed customers. */
function findPickup(r: RunnerState, ctx: StaffCtx, all: readonly RunnerState[], cap: number):
  { station: string; front: Vec2; customers: number[] } | null {
  const taken = claimed(all);
  let best: { station: string; front: Vec2; customers: number[]; d: number } | null = null;
  for (const run of ctx.stations) {
    const front = frontOf(ctx.def, run.id);
    if (!front || run.ready <= 0) continue;
    // dishes other runners are already heading to fetch here
    let fetching = 0;
    for (const o of all) if (o !== r && o.phase === 'toStation' && o.station === run.id) fetching += o.reserved.length;
    const free = run.ready - fetching;
    if (free <= 0) continue;
    const ids = ctx.customers.filter((c) => waitingFor(c, run.id) && !taken.has(c.id))
      .sort((a, b) => manhattan(front, a) - manhattan(front, b) || a.id - b.id).map((c) => c.id)
      .slice(0, Math.min(cap, free));
    if (ids.length === 0) continue;
    const d = manhattan(r, { x: front.x + 0.5, y: front.y + 0.5 });
    if (!best || d < best.d) best = { station: run.id, front, customers: ids, d };
  }
  return best ? { station: best.station, front: best.front, customers: best.customers } : null;
}

// ------------------------------------------------------------------ cashier

/** Tile next to a table a cashier stands on to settle it. */
function tableSide(def: VenueDef, tableId: string, grid: Grid): Vec2 | null {
  const td = def.layout.tables.find((t) => t.id === tableId);
  if (!td) return null;
  for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
    if (grid.walkable(td.pos.x + dx, td.pos.y + dy)) return { x: td.pos.x + dx, y: td.pos.y + dy };
  }
  return null;
}

export function stepCashier(k: CashierState, ctx: StaffCtx, all: readonly CashierState[]): void {
  const step = staffSpeed(STAFF.cashier.baseSpeed, ctx.levels.cashier.speed) / balance.fixedHz;
  const table = k.table ? ctx.tables.find((t) => t.id === k.table) : undefined;
  switch (k.phase) {
    case 'idle': {
      const taken = new Set(all.filter((o) => o !== k && o.table).map((o) => o.table as string));
      let best: { t: TableState; side: Vec2; d: number } | null = null;
      for (const t of ctx.tables) {
        if (t.cash <= 0 || taken.has(t.id)) continue;
        const side = tableSide(ctx.def, t.id, ctx.grid);
        if (!side) continue;
        const d = manhattan(k, side);
        if (!best || d < best.d) best = { t, side, d };
      }
      if (best) { k.table = best.t.id; k.phase = 'toTable'; goWalk(k, best.side, ctx.grid); return; }
      goWalk(k, k.home, ctx.grid);
      walkStep(k, step, ctx.grid);
      return;
    }
    case 'toTable':
      if (!table || table.cash <= 0) { k.table = null; k.phase = 'idle'; return; }
      if (walkStep(k, step, ctx.grid)) {
        k.phase = 'settling';
        const lv = ctx.levels.cashier.settle;
        k.timer = Math.max(1, ticks(balance.staff.settleSec / (1 + balance.staff.settlePerLevel * lv)));
      }
      return;
    case 'settling':
      if (!table || table.cash <= 0) { k.table = null; k.phase = 'idle'; return; }
      if (--k.timer > 0) return;
      const auto = table.auto;
      ctx.bank(table, collectTable(table), auto);
      k.table = null; k.phase = 'idle';
      return;
  }
}

// ------------------------------------------------------------------ staff-only income (ring buffer of sim-seconds)

/** Start of a new sim-second: clear its bucket in the window. */
export function autoIncomeTick(buf: number[], tick: number): void {
  if (tick % balance.fixedHz === 0) buf[Math.floor(tick / balance.fixedHz) % buf.length] = 0;
}
export function autoIncomeAdd(buf: number[], tick: number, amount: number): void {
  const i = Math.floor(tick / balance.fixedHz) % buf.length;
  buf[i] = (buf[i] ?? 0) + amount;
}
/** Average per second over the window. */
export function autoIncomeRate(buf: readonly number[]): number {
  let s = 0;
  for (const x of buf) s += x;
  return buf.length ? s / buf.length : 0;
}

/** Upgrade levels → the per-role record (used by World.execute). */
export function bumpLevel(levels: StaffLevels, role: StaffRole, stat: StaffStat): void {
  const rec = levels[role] as Record<string, number>;
  rec[stat] = (rec[stat] ?? 0) + 1;
}
