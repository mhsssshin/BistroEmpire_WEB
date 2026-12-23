// Customer state machine (ARCHITECTURE §4.2, PRD v2 §2):
//   queueing (at the truck's order window) → ordering (front of the queue, at the window) → walking (to the seat by a
//   reserved picnic table, or to a pick-up spot when take-away) → waiting → dine-in: eating → paying → leaving → gone;
//   take-away: pays at hand-over → leaving → gone.
//   queueing | waiting --patience runs out--> leaving (sad: no cash, order cancelled, CustomerLeft event)
// Patience is full again when the order is placed: the queue and the wait for food each get the venue's patienceSec.
// Food arrives through serveCustomer() (Runners).
// VIP Critic (T13): `critic` counts down from criticWindowSec from arrival in every phase before being served; served in
// time → StarBonus and a sure tip × tipMult; at 0 the critic leaves like a sad customer (no other penalty).
import { balance } from '../../data/balance';
import { stationById } from '../../data/stations';
import type { Rng } from '../../core/Rng';
import { dishPrice, tipAmount } from '../economy';
import { RUSHES } from '../../data/events';
import type { SimEvent } from '../events';
import type { Perks } from '../cards';
import type { Grid } from '../grid';
import { dropCash, type TableState } from '../systems/Tables';
import { walkStep, walkTo, type Walker } from './walk';
import type { Vec2 } from '../../data/types';

export type CustomerPhase = 'queueing' | 'walking' | 'ordering' | 'waiting' | 'eating' | 'paying' | 'leaving' | 'gone';

export interface CustomerState extends Walker {
  id: number;
  phase: CustomerPhase;
  /** Ticks left in timed phases (ordering, eating, paying). */
  timer: number;
  /** Ticks of patience left while queueing / waiting. */
  patience: number;
  patienceMax: number;
  /** Reserved / occupied table id. */
  table: string | null;
  /** Queue slot index (0 = front) while queueing. */
  slot: number | null;
  /** Ordered station id once ordering started. */
  order: string | null;
  /** Placeholder outfit variant. */
  look: number;
  /** Leaving without paying. */
  sad: boolean;
  /** Who brought the food (staff-only income counts runner-served customers, T11). */
  servedBy: 'player' | 'runner' | null;
  /** VIP Critic (T13): ticks left to be served (counts down until served), else null. */
  critic: { left: number; max: number; won: boolean } | null;
  /** PRD v2 §2: orders to go (waits at a pick-up spot and pays at hand-over). */
  takeaway: boolean;
  /** Pick-up spot index while a take-away customer walks to / waits at it. */
  pickup: number | null;
  /** Where the customer goes after ordering at the window: the seat by their table or their pick-up spot. */
  dest: Vec2 | null;
}

/** What a customer step needs from the world (kept narrow so tests can build it by hand). */
export interface CustomerCtx {
  grid: Grid;
  door: Vec2;
  tables: TableState[];
  stationLevels: Record<string, number>;
  /** Station ids of the venue in menu order. */
  stations: readonly string[];
  priceMult: number;
  rngOrder: Rng;
  rngTip: Rng;
  /** Tip multiplier for customers paying now (Lunch Rush ×2, T13). */
  tipMult: number;
  /** Card passives (T19): tip chance, patience. */
  perks?: Perks;
  emit(e: SimEvent): void;
  stats: CustomerStats;
  /** Bank take-away cash straight to the wallet at hand-over (PRD v2 §2). */
  bank?: (amount: number, x: number, y: number) => void;
}

export interface CustomerStats {
  spawned: number; seated: number; served: number; paid: number; leftSad: number; cashDropped: number;
  /** Cash banked from tables (player now; Cashier register pile in T11). */
  cashCollected: number;
}

/** True while a customer's order is open: placed at the window, on the way to the seat / pick-up spot, or waiting. */
export function wantsDish(c: CustomerState, station?: string): boolean {
  return c.order !== null && (station === undefined || c.order === station)
    && (c.phase === 'ordering' || c.phase === 'walking' || c.phase === 'waiting');
}

export const ticks = (sec: number): number => Math.round(sec * balance.fixedHz);
const stepTiles = (): number => balance.customer.speed / balance.fixedHz;

/** Weighted pick among unlocked stations (orderWeight, DATA_SCHEMAS §3). Null only if nothing is unlocked. */
export function pickOrder(options: readonly { id: string; weight: number }[], rng: Rng): string | null {
  let total = 0;
  for (const o of options) total += Math.max(0, o.weight);
  if (total <= 0) return null;
  let r = rng.next() * total;
  for (const o of options) {
    r -= Math.max(0, o.weight);
    if (r < 0) return o.id;
  }
  return options[options.length - 1]?.id ?? null;
}

export function orderOptions(stations: readonly string[], levels: Record<string, number>): { id: string; weight: number }[] {
  const out: { id: string; weight: number }[] = [];
  for (const id of stations) {
    const st = stationById(id);
    if (st && (levels[id] ?? 0) > 0) out.push({ id, weight: st.orderWeight });
  }
  return out;
}

function leaveSad(c: CustomerState, ctx: CustomerCtx, reason: 'queue' | 'waiting' | 'critic'): void {
  if (c.table) {
    const t = ctx.tables.find((x) => x.id === c.table);
    if (t && t.occupant === c.id) t.occupant = null; // never ate: the table stays clean
  }
  c.table = null; c.slot = null; c.order = null; c.sad = true; c.pickup = null;
  c.phase = 'leaving';
  walkTo(c, ctx.door, ctx.grid);
  ctx.stats.leftSad++;
  ctx.emit({ type: 'CustomerLeft', id: c.id, reason });
}

/** Hand the ordered dish to a waiting customer. Returns false if they are not waiting for exactly this station. */
export function serveCustomer(c: CustomerState, station: string, ctx: CustomerCtx, by: 'player' | 'runner' = 'player'): boolean {
  if (c.phase !== 'waiting' || c.order !== station) return false;
  c.servedBy = by;
  if (c.critic && c.critic.left > 0) {
    c.critic.won = true;
    ctx.emit({ type: 'StarBonus', amount: RUSHES['vip-critic'].starBonus ?? 1, reason: 'critic' });
  }
  const st = stationById(station);
  ctx.stats.served++;
  ctx.emit({ type: 'CustomerServed', id: c.id, station });
  if (c.takeaway) { payTakeaway(c, ctx); return true; }
  c.phase = 'eating';
  c.timer = ticks(st ? st.eatSec : 4);
  return true;
}

export function stepCustomer(c: CustomerState, ctx: CustomerCtx): void {
  if (c.critic && !c.critic.won && !c.sad && c.phase !== 'leaving' && c.phase !== 'gone' && c.phase !== 'eating'
    && c.phase !== 'paying' && --c.critic.left <= 0) { leaveSad(c, ctx, 'critic'); return; }
  switch (c.phase) {
    case 'queueing':
      walkStep(c, stepTiles(), ctx.grid);
      if (--c.patience <= 0) leaveSad(c, ctx, 'queue');
      return;
    case 'ordering':
      // at the order window (PRD v2 §2): the order is locked in, then the customer heads to a table or a pick-up spot
      if (--c.timer <= 0) {
        c.phase = 'walking';
        if (c.order) ctx.emit({ type: 'CustomerOrdered', id: c.id, station: c.order });
        walkTo(c, c.dest ?? ctx.door, ctx.grid);
      }
      return;
    case 'walking':
      if (walkStep(c, stepTiles(), ctx.grid)) {
        c.phase = 'waiting';
        c.patience = c.patienceMax;
        ctx.stats.seated++;
        if (c.table) ctx.emit({ type: 'CustomerSeated', id: c.id, table: c.table });
      }
      return;
    case 'waiting':
      if (--c.patience <= 0) leaveSad(c, ctx, 'waiting');
      return;
    case 'eating':
      if (--c.timer <= 0) pay(c, ctx);
      return;
    case 'paying':
      if (--c.timer <= 0) { c.phase = 'leaving'; walkTo(c, ctx.door, ctx.grid); }
      return;
    case 'leaving':
      if (walkStep(c, stepTiles(), ctx.grid)) c.phase = 'gone';
      return;
    case 'gone':
      return;
  }
}

/** The dish price and tip a customer pays (tip chance and Rush/critic multipliers; one tip draw per customer). */
function bill(c: CustomerState, ctx: CustomerCtx): { price: number; tip: number } {
  const st = c.order ? stationById(c.order) : undefined;
  const price = st ? dishPrice(st.basePrice, ctx.stationLevels[st.id] ?? 1, ctx.priceMult, st.milestones) : 0;
  const tipped = ctx.rngTip.chance(balance.tip.chance + (ctx.perks?.tipChance ?? 0));                // drawn for everyone: same rng stream
  const tip = c.critic?.won ? tipAmount(price) * (RUSHES['vip-critic'].tipMult ?? 1)
    : tipped ? tipAmount(price) * ctx.tipMult : 0;
  return { price, tip };
}

/** Take-away: pays at hand-over (cash straight to the wallet) and walks off with the bag. */
function payTakeaway(c: CustomerState, ctx: CustomerCtx): void {
  const { price, tip } = bill(c, ctx);
  ctx.stats.paid++;
  ctx.stats.cashDropped += price + tip;
  ctx.bank?.(price + tip, c.x, c.y);
  ctx.emit({ type: 'CustomerPaid', id: c.id, table: '', price, tip });
  c.pickup = null;
  c.phase = 'leaving';
  walkTo(c, ctx.door, ctx.grid);
}

function pay(c: CustomerState, ctx: CustomerCtx): void {
  const t = ctx.tables.find((x) => x.id === c.table);
  const { price, tip } = bill(c, ctx);
  if (t) dropCash(t, price + tip, c.servedBy === 'runner');
  ctx.stats.paid++;
  ctx.stats.cashDropped += price + tip;
  ctx.emit({ type: 'CustomerPaid', id: c.id, table: c.table ?? '', price, tip });
  c.table = null;
  c.phase = 'paying';
  c.timer = ticks(balance.customer.paySec);
}
