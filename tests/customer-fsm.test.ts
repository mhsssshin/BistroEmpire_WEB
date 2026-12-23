// T06 → PRD v2 §2: customer state machine at the food truck — the order-window queue, dine-in picnic tables and
// take-away pick-up spots (ARCHITECTURE §4.2).
import { test, eq, assert, deepEq } from './harness';
import { balance } from '../src/data/balance';
import { stationById } from '../src/data/stations';
import { VENUE_1 } from '../src/data/venues';
import type { VenueDef } from '../src/data/types';
import { ticks, type CustomerState } from '../src/sim/agents/Customer';
import { fits } from '../src/sim/agents/Player';
import { dishPrice } from '../src/sim/economy';
import type { SimEvent } from '../src/sim/events';
import { World } from '../src/sim/World';

const PATIENCE = ticks(VENUE_1.spawn.patienceSec);
const spot = (o: Partial<VenueDef['spawn']>): VenueDef => ({ ...VENUE_1, spawn: { ...VENUE_1.spawn, ...o } });

/** Venue 1 with nobody delivering (the starter runner removed): the customer machine on its own. */
function bareWorld(seed = 1, def: VenueDef = VENUE_1): World {
  const w = new World(seed); w.loadVenue(def);
  w.state.venue!.hires.runner = 0; w.state.staff.runners = [];
  return w;
}
const tables = (w: World) => w.state.venue!.tables;
const table = (w: World, id: string) => tables(w).find((t) => t.id === id)!;
const queuedC = (w: World) => w.state.customers.filter((c) => c.phase === 'queueing');
const at = (c: CustomerState) => [Math.floor(c.x), Math.floor(c.y)];

/** Every invariant that must hold after any tick. */
function checkInvariants(w: World, t: number, def: VenueDef = VENUE_1): void {
  const cs = w.state.customers;
  assert(cs.length <= def.spawn.maxCustomers, `tick ${t}: ${cs.length} customers`);
  const q = queuedC(w);
  assert(q.length <= def.layout.queue.length, `tick ${t}: queue ${q.length}`);
  deepEq(q.map((c) => c.slot).sort(), q.map((_, i) => i), `tick ${t}: queue slots not 0..n-1`);
  // standing queued customers are on their own slot tile: no overlap
  const standing = q.filter((c) => c.path.length === 0).map((c) => at(c).join());
  eq(new Set(standing).size, standing.length, `tick ${t}: queued customers overlap`);
  for (const c of q.filter((x) => x.path.length === 0)) {
    const slot = def.layout.queue[c.slot ?? -1]!;
    deepEq(at(c), [slot.x, slot.y], `tick ${t}: customer ${c.id} off its slot`);
  }
  assert(cs.filter((c) => c.phase === 'ordering').length <= 1, `tick ${t}: two customers at the order window`);
  // one customer per table; occupants exist and point back
  for (const tb of tables(w)) {
    const here = cs.filter((c) => c.table === tb.id);
    assert(here.length <= 1, `tick ${t}: ${here.length} customers at ${tb.id}`);
    if (tb.occupant !== null) assert(here.length === 1 && here[0]!.id === tb.occupant, `tick ${t}: dangling occupant ${tb.id}`);
    if (here.length) assert(tb.occupant === here[0]!.id, `tick ${t}: ${tb.id} occupant mismatch`);
  }
  // one take-away customer per pick-up spot; dine-in and take-away never mix
  const held = cs.filter((c) => c.pickup !== null).map((c) => c.pickup);
  eq(new Set(held).size, held.length, `tick ${t}: two customers share a pick-up spot`);
  for (const c of cs) {
    assert(!(c.table && c.pickup !== null), `tick ${t}: customer ${c.id} has a table and a pick-up spot`);
    assert(fits(w.grid!, c.x, c.y, 0.05), `tick ${t}: customer ${c.id} inside a blocked tile`);
  }
}

test('customers: nobody delivering — the window queue forms, orders flow, unserved guests leave; 10 sim-minutes, no deadlock', () => {
  const w = bareWorld(3);
  let maxQueue = 0, sawStanding = false, sawTakeaway = false;
  for (let t = 0; t < 10 * 60 * 60; t++) {
    w.tick();
    checkInvariants(w, t);
    const q = queuedC(w);
    maxQueue = Math.max(maxQueue, q.length);
    if (q.length >= 2 && q.every((c) => c.path.length === 0)) sawStanding = true;
    if (w.state.customers.some((c) => c.takeaway && c.phase === 'waiting')) sawTakeaway = true;
  }
  const s = w.state.stats;
  assert(maxQueue >= 2, `queue never formed (max ${maxQueue})`);
  assert(sawStanding, 'queued customers never stood still in their slots');
  assert(sawTakeaway, 'nobody ever waited at a pick-up spot');
  eq(s.paid, 0, 'nobody delivers, so nobody pays');
  assert(s.spawned > 30, `only ${s.spawned} arrivals in 10 minutes`);
  assert(s.leftSad >= s.spawned - VENUE_1.spawn.maxCustomers, `left ${s.leftSad} of ${s.spawned}`);
  assert(s.seated >= 8, `only ${s.seated} placements: tables / pick-up spots never recycled after a sad leave`);
});

test('customers: the first arrival queues at the window, orders there, then walks to table 1 (dine-in)', () => {
  const w = bareWorld(1, spot({ takeawayShare: 0 }));
  const ev: SimEvent[] = [];
  let t = 0, orderedAt: number[] | null = null;
  for (; t < 900 && !w.state.customers.some((c) => c.phase === 'waiting'); t++) {
    w.tick(); ev.push(...w.drainEvents());
    const c = w.state.customers[0];
    if (c && c.phase === 'ordering' && !orderedAt) orderedAt = at(c);
  }
  const c = w.state.customers[0]!;
  deepEq(orderedAt, [VENUE_1.layout.queue[0]!.x, VENUE_1.layout.queue[0]!.y], 'ordered at the window (queue front)');
  eq(c.phase, 'waiting');
  eq(c.table, 'v1-t1');
  eq(c.takeaway, false);
  eq(c.order, 'v1-skewers', 'only skewers are unlocked');
  deepEq(at(c), [11, 6], 'left seat of table 1 at (12,6), the table nearest the window');
  deepEq(ev.filter((e) => 'id' in e && e.id === c.id).map((e) => e.type), ['CustomerArrived', 'CustomerOrdered', 'CustomerSeated']);
  assert(t < 7 * 60, `ordered + seated after ${t} ticks (first serve ≤ 10 s needs this early)`);
});

test('customers: take-away — orders at the window, waits at a pick-up spot, pays at hand-over (cash to the wallet), leaves', () => {
  const w = bareWorld(5, spot({ takeawayShare: 1 }));
  let c: CustomerState | undefined;
  for (let t = 0; t < 1200 && !(c = w.state.customers.find((x) => x.phase === 'waiting')); t++) w.tick();
  assert(!!c, 'no waiting customer');
  eq(c!.takeaway, true); eq(c!.table, null);
  const p = VENUE_1.layout.pickup[c!.pickup!]!;
  deepEq(at(c!), [p.x, p.y], 'stands on its pick-up spot');
  const cash = w.state.cash;
  eq(w.serve(c!.id, 'v1-skewers'), true);
  const price = dishPrice(8, 1, 1, [10, 25, 50, 100]);
  const got = w.state.cash - cash;
  assert(Math.abs(got - price) < 1e-9 || Math.abs(got - price * (1 + balance.tip.share)) < 1e-9, `banked ${got}`);
  eq(c!.phase, 'leaving'); eq(c!.pickup, null);
  assert(tables(w).every((tb) => tb.cash === 0), 'take-away left cash on a table');
});

test('customers: a full window line with no free table and no free pick-up spot waits instead of ordering', () => {
  const w = bareWorld(8, spot({ takeawayShare: 1, baseIntervalSec: 1, maxCustomers: 12 }));
  let sawBlocked = false;
  for (let t = 0; t < 60 * 60; t++) {
    w.tick();
    checkInvariants(w, t, spot({ takeawayShare: 1, baseIntervalSec: 1, maxCustomers: 12 }));
    const holding = w.state.customers.filter((c) => c.pickup !== null).length;
    const front = queuedC(w).find((c) => c.slot === 0 && c.path.length === 0);
    if (holding === VENUE_1.layout.pickup.length && front) { sawBlocked = true; eq(front.order, null, 'ordered with nowhere to go'); }
  }
  assert(sawBlocked, 'the pick-up spots never filled up');
});

test('customers: paying puts a CashStack on the table and marks it Dirty; nobody sits until it is cleared', () => {
  const w = bareWorld(2, spot({ takeawayShare: 0 }));
  let c: CustomerState | undefined;
  for (let t = 0; t < 1200 && !(c = w.state.customers.find((x) => x.phase === 'waiting')); t++) w.tick();
  assert(!!c, 'no waiting customer');
  eq(w.serve(c!.id, 'v1-tacos'), false, 'wrong dish accepted');
  eq(w.serve(c!.id, 'v1-skewers'), true);
  eq(c!.phase, 'eating');
  const eat = ticks(stationById('v1-skewers')!.eatSec);
  for (let i = 0; i < eat; i++) w.tick();
  const tb = table(w, 'v1-t1');
  const price = dishPrice(8, 1, 1, [10, 25, 50, 100]);
  eq(price, 10, 'skewers Lv1 = 8 × 1.25 (T15 tuning)');
  assert(tb.cash === price || tb.cash === price * (1 + balance.tip.share), `cash ${tb.cash}`);
  eq(tb.clean, false, 'dirty');
  eq(tb.occupant, null);
  eq(w.state.stats.paid, 1);
  // until the stack is banked (no cashier: by itself after table.autoClearSec) nobody is placed at table 1
  const clearTicks = ticks(balance.table.autoClearSec);
  for (let i = 0; i < clearTicks - 2; i++) { w.tick(); eq(table(w, 'v1-t1').occupant, null, 'placed at a dirty table'); }
  for (let i = 0; i < 4; i++) w.tick();
  eq(table(w, 'v1-t1').cash, 0, 'auto-clear after table.autoClearSec');
  eq(table(w, 'v1-t1').clean, true);
});

test('customers: patience — a waiting customer leaves sad after patienceSec; the table stays clean and is reused', () => {
  const w = bareWorld(4, spot({ takeawayShare: 0 }));
  let c: CustomerState | undefined;
  for (let t = 0; t < 1200 && !(c = w.state.customers.find((x) => x.phase === 'waiting')); t++) w.tick();
  w.drainEvents();
  let n = 0;
  while (c!.phase === 'waiting' && n < PATIENCE + 5) { w.tick(); n++; }
  eq(n, PATIENCE, 'patience ticks');
  eq(c!.sad, true); eq(c!.phase, 'leaving'); eq(c!.table, null);
  const left = w.drainEvents().filter((e) => e.type === 'CustomerLeft' && e.id === c!.id);
  eq(left.length >= 1 && left[0]!.type === 'CustomerLeft' && left[0]!.reason, 'waiting');
  const tb = table(w, 'v1-t1');
  eq(tb.clean, true); eq(tb.cash, 0);
  for (let i = 0; i < 600; i++) w.tick();
  assert(w.state.customers.some((x) => x.table === 'v1-t1'), 'table not reused after a sad leave');
});

test('customers: tables unlocked under walking paths — customers re-plan, never enter a table tile, and use every table', () => {
  const def = spot({ takeawayShare: 0, baseIntervalSec: 1, maxCustomers: 14 });
  const w = bareWorld(6, def);
  for (let t = 0; t < 4000; t++) {
    if (t === 900) {
      // unlock tables 2–6 the way a pad does: flag + block the tile
      for (const id of ['v1-t2', 'v1-t3', 'v1-t4', 'v1-t5', 'v1-t6']) {
        table(w, id).unlocked = true;
        const d = VENUE_1.layout.tables.find((x) => x.id === id)!;
        w.grid!.setBlocked(d.pos.x, d.pos.y, true);
      }
    }
    w.tick();
    checkInvariants(w, t, def);
    for (const c of w.state.customers) if (c.phase === 'waiting' && c.order) w.serve(c.id, c.order);
  }
  const used = new Set(w.drainEvents().filter((e) => e.type === 'CustomerSeated').map((e) => (e as { table: string }).table));
  eq(used.size, 6, `tables used: ${[...used].join()}`);
});
