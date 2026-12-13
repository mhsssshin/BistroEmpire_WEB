// T06: customer state machine, tables and the door queue (ARCHITECTURE §4.2).
import { test, eq, assert, deepEq } from './harness';
import { balance } from '../src/data/balance';
import { stationById } from '../src/data/stations';
import { VENUE_1 } from '../src/data/venues';
import { ticks, type CustomerState } from '../src/sim/agents/Customer';
import { fits } from '../src/sim/agents/Player';
import { dishPrice } from '../src/sim/economy';
import type { SimEvent } from '../src/sim/events';
import { World } from '../src/sim/World';

const PATIENCE = ticks(VENUE_1.spawn.patienceSec);

function venueWorld(seed = 1): World { const w = new World(seed); w.loadVenue(VENUE_1); return w; }
const tables = (w: World) => w.state.venue!.tables;
const table = (w: World, id: string) => tables(w).find((t) => t.id === id)!;
const seated = (w: World) => w.state.customers.filter((c) => c.table !== null);
const queuedC = (w: World) => w.state.customers.filter((c) => c.phase === 'queueing');

/** Every invariant that must hold after any tick. */
function checkInvariants(w: World, t: number): void {
  const cs = w.state.customers, def = VENUE_1;
  assert(cs.length <= def.spawn.maxCustomers, `tick ${t}: ${cs.length} customers`);
  const q = queuedC(w);
  assert(q.length <= def.layout.queue.length, `tick ${t}: queue ${q.length}`);
  deepEq(q.map((c) => c.slot).sort(), q.map((_, i) => i), `tick ${t}: queue slots not 0..n-1`);
  // standing queued customers are on their own slot tile: no overlap
  const standing = q.filter((c) => c.path.length === 0).map((c) => `${Math.floor(c.x)},${Math.floor(c.y)}`);
  eq(new Set(standing).size, standing.length, `tick ${t}: queued customers overlap`);
  for (const c of q.filter((x) => x.path.length === 0)) {
    const slot = def.layout.queue[c.slot ?? -1]!;
    assert(Math.floor(c.x) === slot.x && Math.floor(c.y) === slot.y, `tick ${t}: customer ${c.id} off its slot`);
  }
  // one customer per table; occupants exist and point back
  for (const tb of tables(w)) {
    const at = cs.filter((c) => c.table === tb.id);
    assert(at.length <= 1, `tick ${t}: ${at.length} customers at ${tb.id}`);
    if (tb.occupant !== null) assert(at.length === 1 && at[0]!.id === tb.occupant, `tick ${t}: dangling occupant ${tb.id}`);
    if (at.length) assert(tb.occupant === at[0]!.id, `tick ${t}: ${tb.id} occupant mismatch`);
  }
  for (const c of cs) assert(fits(w.grid!, c.x, c.y, 0.05), `tick ${t}: customer ${c.id} inside a blocked tile`);
}

test('customers: no staff, no player — one table, others queue at the door; no deadlock over 10 sim-minutes', () => {
  const w = venueWorld(3);
  let maxQueue = 0, sawFullQueueStanding = false;
  for (let t = 0; t < 10 * 60 * 60; t++) {
    w.tick();
    checkInvariants(w, t);
    const q = queuedC(w);
    maxQueue = Math.max(maxQueue, q.length);
    if (q.length >= 2 && q.every((c) => c.path.length === 0)) sawFullQueueStanding = true;
  }
  const s = w.state.stats;
  assert(maxQueue >= 2, `queue never formed (max ${maxQueue})`);
  assert(sawFullQueueStanding, 'queued customers never stood still in their slots');
  // nobody is served, so everyone eventually leaves sad and new customers keep coming
  eq(s.paid, 0);
  assert(s.spawned > 30, `only ${s.spawned} arrivals in 10 minutes`);
  assert(s.leftSad >= s.spawned - VENUE_1.spawn.maxCustomers, `left ${s.leftSad} of ${s.spawned}`);
  assert(s.seated >= 8, `only ${s.seated} seatings: table never recycled after a sad leave`);
});

test('customers: first arrival walks straight to table 1, orders a dish from an unlocked station', () => {
  const w = venueWorld(1);
  const ev: SimEvent[] = [];
  let t = 0;
  for (; t < 600 && !w.state.customers.some((c) => c.phase === 'waiting'); t++) { w.tick(); ev.push(...w.drainEvents()); }
  const c = w.state.customers[0]!;
  eq(c.phase, 'waiting');
  eq(c.table, 'v1-t1');
  eq(c.order, 'v1-skewers', 'only skewers are unlocked');
  // left stool of table 1 at (4,6)
  deepEq([Math.floor(c.x), Math.floor(c.y)], [3, 6]);
  deepEq(ev.map((e) => e.type), ['CustomerArrived', 'CustomerSeated', 'CustomerOrdered']);
  assert(t < 6 * 60, `seated+ordered after ${t} ticks (first serve ≤ 10 s needs this early)`);
});

test('customers: paying puts a CashStack on the table and marks it Dirty; nobody sits until it is collected', () => {
  const w = venueWorld(2);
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
  // keep the venue busy until someone is queued and standing at the front
  let front: CustomerState | undefined;
  for (let t = 0; t < 3000; t++) {
    w.tick();
    front = queuedC(w).find((x) => x.slot === 0 && x.path.length === 0);
    if (front) break;
  }
  assert(!!front, 'nobody queued while the only table was dirty');
  for (let i = 0; i < 600; i++) { w.tick(); eq(table(w, 'v1-t1').occupant, null, 'sat at a dirty table'); if (front!.phase !== 'queueing') break; }
  eq(front!.phase, 'queueing', 'front left the queue for a dirty table');
  const got = w.collect('v1-t1');
  assert(got > 0 && table(w, 'v1-t1').clean && table(w, 'v1-t1').cash === 0, 'collect did not clean');
  w.tick();
  eq(front!.phase, 'walking', 'front did not take the clean table');
  eq(table(w, 'v1-t1').occupant, front!.id);
});

test('customers: patience — a waiting customer leaves sad after patienceSec; table stays clean and is reused', () => {
  const w = venueWorld(4);
  let c: CustomerState | undefined;
  for (let t = 0; t < 1200 && !(c = w.state.customers.find((x) => x.phase === 'waiting')); t++) w.tick();
  w.drainEvents();
  let n = 0;
  while (c!.phase === 'waiting' && n < PATIENCE + 5) { w.tick(); n++; }
  eq(n, PATIENCE, 'patience ticks');
  eq(c!.sad, true); eq(c!.phase, 'leaving'); eq(c!.table, null);
  const left = w.drainEvents().filter((e) => e.type === 'CustomerLeft');
  eq(left.length >= 1 && left[0]!.type === 'CustomerLeft' && left[0]!.reason, 'waiting');
  const tb = table(w, 'v1-t1');
  eq(tb.clean, true); eq(tb.cash, 0);
  for (let i = 0; i < 120; i++) w.tick();
  assert(seated(w).some((x) => x.table === 'v1-t1'), 'table not reused after a sad leave');
});

test('customers: a table unlocked under a walking path — customers re-plan and never enter its tile', () => {
  const w = venueWorld(6);
  for (let t = 0; t < 4000; t++) {
    if (t === 900) {
      // unlock tables 2–6 the way a pad will (T08): flag + block the tile
      for (const id of ['v1-t2', 'v1-t3', 'v1-t4', 'v1-t5', 'v1-t6']) {
        table(w, id).unlocked = true;
        const d = VENUE_1.layout.tables.find((x) => x.id === id)!;
        w.grid!.setBlocked(d.pos.x, d.pos.y, true);
      }
    }
    w.tick();
    checkInvariants(w, t);
    // serve everyone instantly; collect only before the unlock, so afterwards every new customer needs a new table
    for (const c of w.state.customers) if (c.phase === 'waiting' && c.order) w.serve(c.id, c.order);
    if (t < 900) for (const tb of tables(w)) if (tb.cash > 0) w.collect(tb.id);
  }
  const used = new Set(w.drainEvents().filter((e) => e.type === 'CustomerSeated').map((e) => (e as { table: string }).table));
  eq(used.size, 6, `tables used: ${[...used].join()}`);
  assert(tables(w).every((tb) => !tb.clean && tb.cash > 0), 'all six tables end dirty with cash');
  assert(queuedC(w).length > 0, 'nobody queued once every table was dirty');
});
