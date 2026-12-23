// PRD v2 first loop (replaces the T05/T07 player tests: there is no character to walk). From a fresh save the truck
// cooks and serves by itself; the scripted manager only taps pads and FLEE!. Mirrored by e2e E02.
import { test, eq, assert } from './harness';
import { VENUE_1 } from '../src/data/venues';
import { World } from '../src/sim/World';
import { firstLoopIntent } from './bots/firstLoop';
import { dishBalance } from './bots/staffed';

test('first loop: first serve and first cash banked within 10 s from a fresh save, with no input at all', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  let served = -1, banked = -1;
  for (let t = 0; t < 900 && banked < 0; t++) {
    w.tick();
    if (served < 0 && w.state.dishes.served > 0) served = t + 1;
    if (banked < 0 && w.state.stats.cashCollected > 0) banked = t + 1;
  }
  assert(served > 0 && served <= 600, `first serve at ${served} ticks`);
  assert(banked > 0 && banked <= 600, `cash banked at ${banked} ticks (${(banked / 60).toFixed(1)} s)`);
  eq(w.state.cash, VENUE_1.seedCash + w.state.stats.cashCollected);
});

test('first loop: the owner cooks the station with the most demand; the starter runner delivers', () => {
  const w = new World(2); w.loadVenue(VENUE_1);
  eq(w.state.staff.runners.length, 1, 'free starter runner');
  for (let t = 0; t < 600; t++) w.tick();
  eq(w.state.ownerAt, 'v1-skewers', 'the only unlocked station');
  assert(w.state.stats.served >= 1, 'nobody was served');
});

test('invariants: 5 sim-minutes of the pad-tapping manager — no dish or cash lost or duplicated, every tick, several seeds', () => {
  for (const seed of [1, 2, 3]) {
    const w = new World(seed); w.loadVenue(VENUE_1);
    for (let t = 0; t < 5 * 60 * 60; t++) {
      w.tick(firstLoopIntent(w));
      const s = w.state;
      eq(dishBalance(w), 0, `seed ${seed} tick ${t}: dishes`);
      eq(s.dishes.served, s.stats.served, `seed ${seed} tick ${t}: served counters`);
      const onTables = s.venue!.tables.reduce((a, tb) => a + tb.cash, 0);
      assert(Math.abs(s.stats.cashDropped - s.stats.cashCollected - onTables) < 1e-6, `seed ${seed} tick ${t}: cash`);
      assert(s.cash >= 0, `seed ${seed} tick ${t}: negative wallet`);
    }
    assert(w.state.stats.paid > 20, `seed ${seed}: only ${w.state.stats.paid} paid in 5 min`);
    assert(w.state.venue!.padsDone.length >= 3, `seed ${seed}: only ${w.state.venue!.padsDone.length} pads tapped`);
  }
});
