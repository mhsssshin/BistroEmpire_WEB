// T07: player auto-interaction priorities (ARCHITECTURE §4.6) and the first loop.
import { test, eq, assert } from './harness';
import { balance } from '../src/data/balance';
import { VENUE_1 } from '../src/data/venues';
import type { CustomerState } from '../src/sim/agents/Customer';
import { chooseInteraction, type InteractView } from '../src/sim/agents/Interact';
import { spawnPlayer } from '../src/sim/agents/Player';
import { freshStations } from '../src/sim/systems/Stations';
import { freshTable } from '../src/sim/systems/Tables';
import { World } from '../src/sim/World';
import { firstLoopIntent } from './bots/firstLoop';

const SKEWERS = VENUE_1.stations[0];

function view(): InteractView & { tables: ReturnType<typeof freshTable>[]; customers: CustomerState[] } {
  return {
    def: VENUE_1, tables: VENUE_1.layout.tables.map((t) => ({ ...freshTable(t), unlocked: true })),
    stations: freshStations(VENUE_1), stationLevels: { [SKEWERS]: 1 }, customers: [], pads: [], cash: 0,
  };
}
const waiting = (id: number, x: number, y: number, table: string, order = SKEWERS) =>
  ({ id, x, y, phase: 'waiting', order, table }) as CustomerState;
const at = (x: number, y: number, carry: string[] = []) => ({ ...spawnPlayer({ x: 0, y: 0 }), x, y, carry });

test('interact: cash on a table beats serving; serving happens once the cash is gone', () => {
  const v = view();
  v.customers.push(waiting(1, 3.5, 6.5, 'v1-t1'));
  v.tables[0]!.cash = 7;
  const p = at(4.5, 5.4, [SKEWERS]);
  eq(chooseInteraction(p, v)?.kind, 'collect');
  v.tables[0]!.cash = 0;
  const s = chooseInteraction(p, v);
  eq(s?.kind, 'serve');
  eq(s?.kind === 'serve' && s.customer, 1);
});

test('interact: pickup beats serve beats cook at the counter; full hands skip pickup; full output skips cook', () => {
  const v = view();
  v.stations[0]!.ready = 1;
  v.customers.push(waiting(2, 4.5, 4.1, 'v1-t1'));
  eq(chooseInteraction(at(4.5, 3.3, [SKEWERS]), v)?.kind, 'pickup');
  eq(chooseInteraction(at(4.5, 3.3, [SKEWERS, SKEWERS, SKEWERS]), v)?.kind, 'serve', 'hands full → serve');
  v.customers.length = 0;
  eq(chooseInteraction(at(4.5, 3.3, [SKEWERS, SKEWERS, SKEWERS]), v)?.kind, 'cook', 'hands full, nobody waiting → cook');
  v.stations[0]!.ready = 3;
  eq(chooseInteraction(at(4.5, 3.3, [SKEWERS, SKEWERS, SKEWERS]), v), null, 'output full, hands full → nothing');
});

test('interact: full hands of unordered dishes swap one out for a dish a customer waits for (no lock-out)', () => {
  const TACOS = VENUE_1.stations[1]!;
  const v = { ...view(), stationLevels: { [SKEWERS]: 1, [TACOS]: 1 } };
  v.stations[0]!.ready = 1;
  const full = [TACOS, TACOS, TACOS];
  eq(chooseInteraction(at(4.5, 3.3, full), v)?.kind, 'cook', 'nobody waiting for skewers → no swap');
  v.customers.push(waiting(6, 3.5, 6.5, 'v1-t1'));
  const s = chooseInteraction(at(4.5, 3.3, full), v);
  eq(s?.kind, 'swap', 'skewers ordered, hands full of tacos nobody wants → swap');
  eq(s?.kind === 'swap' && s.drop, TACOS);
  v.customers.push(waiting(7, 5.5, 6.5, 'v1-t2', TACOS), waiting(8, 6.5, 6.5, 'v1-t3', TACOS), waiting(9, 7.5, 6.5, 'v1-t4', TACOS));
  assert(chooseInteraction(at(4.5, 3.3, full), v)?.kind !== 'swap', 'every carried taco is ordered → keep them');
});

test('interact (world): a swapped-out dish goes back to its station, or is wasted when that output is full', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  const TACOS = VENUE_1.stations[1]!;
  const v = w.state.venue!;
  v.stationLevels[TACOS] = 1;
  const sk = w.state.stations.find((r) => r.id === SKEWERS)!, ta = w.state.stations.find((r) => r.id === TACOS)!;
  const p = w.state.player!;
  const slot = VENUE_1.layout.stationSlots[SKEWERS]!.pos;
  p.x = slot.x + 0.5; p.y = slot.y + 1.3; p.carry = [TACOS, TACOS, TACOS];
  sk.ready = 1; ta.ready = 0;
  w.state.dishes.cooked = 4;
  w.state.customers.push({ ...waiting(99, slot.x + 0.5, slot.y + 4, 'v1-t1'), table: null } as CustomerState);
  w.tick();
  eq(p.carry.filter((x) => x === SKEWERS).length, 1, 'picked up the ordered skewers');
  eq(p.carry.length, 3);
  eq(ta.ready + w.state.dishes.wasted, 1, 'the taco went back or was wasted, never lost');
});

test('interact: serve only a customer whose order is carried; ties go to the nearest; radius is respected', () => {
  const v = view();
  v.customers.push(waiting(3, 3.5, 6.5, 'v1-t1', VENUE_1.stations[1]));
  eq(chooseInteraction(at(4.5, 5.4, [SKEWERS]), v), null, 'wrong dish');
  v.customers.length = 0;
  v.customers.push(waiting(4, 5.0, 5.0, 'v1-t1'), waiting(5, 5.9, 5.0, 'v1-t2'));
  const near = chooseInteraction(at(5.5, 5.0, [SKEWERS]), v);
  eq(near?.kind === 'serve' && near.customer, 5, 'nearest of two waiting customers');
  v.tables[0]!.cash = 5;
  const R = balance.player.interactRadius;
  eq(chooseInteraction(at(4.5, 6.5 - R - 0.05), v), null, 'just outside the radius');
  eq(chooseInteraction(at(4.5, 6.5 - R + 0.05), v)?.kind, 'collect', 'just inside');
});

test('first loop (good path): first serve and first cash banked within 10 s from a fresh save', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  let served = -1, banked = -1;
  for (let t = 0; t < 900 && banked < 0; t++) {
    w.tick(firstLoopIntent(w));
    if (served < 0 && w.state.dishes.served > 0) served = t + 1;
    if (banked < 0 && w.state.stats.cashCollected > 0) banked = t + 1;
  }
  assert(served > 0 && served <= 600, `first serve at ${served} ticks`);
  assert(banked > 0 && banked <= 600, `cash banked at ${banked} ticks (${(banked / 60).toFixed(1)} s)`);
  eq(w.state.cash, VENUE_1.seedCash + w.state.stats.cashCollected);
});

test('invariants: 5 sim-minutes of the bot — no dish or cash lost or duplicated, every tick, several seeds', () => {
  for (const seed of [1, 2, 3]) {
    const w = new World(seed); w.loadVenue(VENUE_1);
    for (let t = 0; t < 5 * 60 * 60; t++) {
      w.tick(firstLoopIntent(w));
      const s = w.state, ready = s.stations.reduce((a, r) => a + r.ready, 0);
      eq(s.dishes.cooked, ready + s.player!.carry.length + s.dishes.served + s.dishes.wasted, `seed ${seed} tick ${t}: dishes`);
      eq(s.dishes.served, s.stats.served, `seed ${seed} tick ${t}: served counters`);
      const onTables = s.venue!.tables.reduce((a, tb) => a + tb.cash, 0);
      assert(Math.abs(s.stats.cashDropped - s.stats.cashCollected - onTables) < 1e-9, `seed ${seed} tick ${t}: cash`);
      assert(s.player!.carry.length <= balance.player.carryCap, 'carry cap');
    }
    assert(w.state.stats.paid > 20, `seed ${seed}: only ${w.state.stats.paid} paid in 5 min`);
  }
});
