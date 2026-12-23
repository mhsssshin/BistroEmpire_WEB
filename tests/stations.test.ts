// T07: station cooking, output slots and derived demand (ARCHITECTURE §4.3).
import { test, eq } from './harness';
import { stationById } from '../src/data/stations';
import { VENUE_1 } from '../src/data/venues';
import { ticks, type CustomerState } from '../src/sim/agents/Customer';
import { cookTicks, demand, freshStations, outputSlots, stepStation } from '../src/sim/systems/Stations';
import { World } from '../src/sim/World';

const SKEWERS = VENUE_1.stations[0], TACOS = VENUE_1.stations[1];

test('stations: cookSec × 60 assisted ticks make exactly one dish; unassisted ticks make no progress', () => {
  const [run] = freshStations(VENUE_1);
  const stats = { cooked: 0, served: 0, wasted: 0 };
  const n = cookTicks(SKEWERS);
  eq(n, ticks(stationById(SKEWERS)!.cookSec));
  for (let i = 0; i < n - 1; i++) eq(stepStation(run!, VENUE_1, 1, true, stats), false);
  for (let i = 0; i < 500; i++) stepStation(run!, VENUE_1, 1, false, stats);
  eq(run!.ready, 0, 'cooked without assist');
  eq(run!.cooked, n - 1, 'progress kept while away');
  eq(stepStation(run!, VENUE_1, 1, true, stats), true, 'last tick finishes');
  eq(run!.ready, 1); eq(run!.cooked, 0); eq(stats.cooked, 1);
});

test('stations: output slots cap the ready dishes; a locked station never cooks', () => {
  const runs = freshStations(VENUE_1);
  const stats = { cooked: 0, served: 0, wasted: 0 };
  for (let i = 0; i < 10000; i++) { stepStation(runs[0]!, VENUE_1, 1, true, stats); stepStation(runs[1]!, VENUE_1, 0, true, stats); }
  eq(runs[0]!.ready, outputSlots(VENUE_1, SKEWERS));
  eq(runs[1]!.ready, 0, 'locked tacos cooked');
  eq(stats.cooked, outputSlots(VENUE_1, SKEWERS));
});

test('stations: demand = waiting orders − ready − carried − in the pan', () => {
  const run = { id: SKEWERS, cooked: 0, ready: 0, need: 0 };
  const cust = (phase: CustomerState['phase'], order: string) => ({ phase, order }) as CustomerState;
  const cs = [cust('waiting', SKEWERS), cust('waiting', SKEWERS), cust('ordering', SKEWERS), cust('eating', SKEWERS),
    cust('waiting', TACOS), cust('leaving', SKEWERS)];
  eq(demand(SKEWERS, cs, run, 0), 3);
  run.ready = 1; eq(demand(SKEWERS, cs, run, 1), 1);
  run.cooked = 5; eq(demand(SKEWERS, cs, run, 1), 0);
});

test('stations (world): the owner cooks ahead until the output slots are full, then idles; locked tacos never cook', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  w.state.spawner.nextIn = 1e9;         // nobody orders: only cooking ahead
  for (let i = 0; i < 60 * 60; i++) w.tick();
  eq(w.state.stations[0]!.ready, outputSlots(VENUE_1, SKEWERS));
  eq(w.state.dishes.cooked, outputSlots(VENUE_1, SKEWERS), 'never past the slots');
  eq(w.state.stations.find((r) => r.id === 'v1-tacos')!.cooked, 0, 'locked station cooked');
  eq(w.state.ownerAt, null, 'nothing left to cook');
});
