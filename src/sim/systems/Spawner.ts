// Customer arrivals and the door queue (ARCHITECTURE §4.2, BALANCE §1 demand). One arrival per venue interval
// (± seeded jitter); nobody spawns past maxCustomers or when the queue is full. Arrivals go straight to a free
// table if nobody is queued, else to the back of the queue. The front of the queue takes the next free table.
// Queue slots are distinct tiles, so queued customers never overlap. Lunch Rush (T13) divides the interval by its
// spawnMult; a due VIP Critic arrives as soon as there is room and goes to the front of the queue.
import { balance } from '../../data/balance';
import type { Rng } from '../../core/Rng';
import type { VenueDef } from '../../data/types';
import type { Grid } from '../grid';
import { ticks, type CustomerCtx, type CustomerState } from '../agents/Customer';
import { walkTo } from '../agents/walk';
import { findFreeTable, seatTile } from './Tables';
import { RUSHES } from '../../data/events';

export interface SpawnerState {
  /** Ticks until the next arrival may happen (≤ 0: as soon as there is room). */
  nextIn: number;
  nextId: number;
}

export function freshSpawner(): SpawnerState { return { nextIn: ticks(balance.customer.firstSpawnSec), nextId: 1 }; }

/** Patience per wait: the venue's patienceSec × (1 + Maître d' Leon card, T19). */
const patienceTicks = (def: VenueDef, ctx: CustomerCtx): number => ticks(def.spawn.patienceSec * (1 + (ctx.perks?.patience ?? 0)));

/** Seeded interval in ticks: baseIntervalSec × (1 ± jitter). */
export function nextInterval(def: VenueDef, rng: Rng): number {
  const j = balance.customer.intervalJitter;
  return Math.max(1, ticks(def.spawn.baseIntervalSec * (1 + rng.range(-j, j))));
}

function queued(customers: CustomerState[]): CustomerState[] {
  return customers.filter((c) => c.phase === 'queueing').sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
}

function sendToTable(c: CustomerState, def: VenueDef, ctx: CustomerCtx, grid: Grid): boolean {
  const t = findFreeTable(ctx.tables);
  const td = t ? def.layout.tables.find((x) => x.id === t.id) : undefined;
  const seat = td ? seatTile(td, grid) : null;
  if (!t || !seat) return false;
  t.occupant = c.id;
  c.table = t.id; c.slot = null; c.phase = 'walking';
  walkTo(c, seat, grid);
  return true;
}

/** Queue slots 0..n-1 in order; customers walk up when a slot frees. Run after anything that removes a queued
 *  customer (assignment here, a sad leave in the customer step) so the invariant holds at the end of every tick. */
export function compactQueue(customers: CustomerState[], def: VenueDef, grid: Grid): CustomerState[] {
  const q = queued(customers);
  q.forEach((c, i) => {
    if (c.slot !== i) { c.slot = i; const tile = def.layout.queue[i]; if (tile) walkTo(c, tile, grid); }
  });
  return q;
}

/** One tick: arrivals, then queue → table assignment and queue compaction. */
export interface RushInput {
  /** Arrival rate multiplier (Lunch Rush). */
  spawnMult: number;
  /** A VIP Critic should arrive now (cleared by the caller when this returns true). */
  criticDue: boolean;
}

/** One tick. Returns true if a due critic arrived. */
export function stepSpawner(s: SpawnerState, customers: CustomerState[], def: VenueDef, ctx: CustomerCtx, rngSpawn: Rng,
  rngLook: Rng, rush: RushInput = { spawnMult: 1, criticDue: false }): boolean {
  const grid = ctx.grid;
  // 1. front of the queue takes a free table once it stands in its slot
  let q = queued(customers);
  while (q.length > 0) {
    const front = q[0] as CustomerState;
    if (front.path.length > 0 || !findFreeTable(ctx.tables)) break;
    if (!sendToTable(front, def, ctx, grid)) break;
    q = q.slice(1);
  }
  // 2. compact the queue
  q = compactQueue(customers, def, grid);
  // 3. arrivals
  if (s.nextIn > 0) s.nextIn--;
  const critic = rush.criticDue;
  if (s.nextIn > 0 && !critic) return false;
  const inVenue = customers.filter((c) => c.phase !== 'gone').length;
  const canSit = q.length === 0 && findFreeTable(ctx.tables) !== null;
  const canQueue = q.length < def.layout.queue.length;
  if (inVenue >= def.spawn.maxCustomers || (!canSit && !canQueue)) return false; // wait at 0 until there is room
  const door = def.layout.door;
  const c: CustomerState = {
    id: s.nextId++, x: door.x + 0.5, y: door.y + 0.5, path: [], goal: null, face: 1,
    phase: 'queueing', timer: 0, patience: patienceTicks(def, ctx), patienceMax: patienceTicks(def, ctx),
    table: null, slot: null, order: null, look: rngLook.int(balance.customer.looks), sad: false, servedBy: null,
    critic: null,
  };
  if (critic) {
    const max = ticks(RUSHES['vip-critic'].criticWindowSec ?? 60);
    c.critic = { left: max, max, won: false };
    c.patience = c.patienceMax = max;                                    // the window is the critic's only clock
  }
  customers.push(c);
  ctx.stats.spawned++;
  ctx.emit({ type: 'CustomerArrived', id: c.id });
  if (!(canSit && sendToTable(c, def, ctx, grid))) {
    c.slot = critic ? -1 : q.length;                                     // the critic jumps the queue
    if (critic) compactQueue(customers, def, grid);
    else { const tile = def.layout.queue[c.slot]; if (tile) walkTo(c, tile, grid); }
  }
  if (!critic || s.nextIn <= 0) s.nextIn = Math.max(1, Math.round(nextInterval(def, rngSpawn) / Math.max(1, rush.spawnMult)));
  return critic;
}
