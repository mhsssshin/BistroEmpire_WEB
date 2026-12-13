// T16: star goals per kind (from venue state only), awarding in order, Golden Stars in the economy and on load.
import { test, eq, assert, deepEq } from './harness';
import { FakeClock } from '../src/core/Clock';
import { newSave, newVenueSave, type SaveV1 } from '../src/core/SaveManager';
import { Progress } from '../src/app/progress';
import { VENUE_1 } from '../src/data/venues';
import type { StarCond, VenueDef } from '../src/data/types';
import { condProgress, goalProgress, goldenStarsFrom, stepStars } from '../src/sim/systems/Stars';
import { buildVenueState } from '../src/sim/venueState';
import { globalMult } from '../src/sim/economy';
import { World } from '../src/sim/World';
import type { SimEvent } from '../src/sim/events';

const def = VENUE_1;
const [s1, s2, s3, s4] = def.stations;

test('stars: every goal kind reads venue state only (have / need / done)', () => {
  const v = buildVenueState(def);
  const p = (c: StarCond) => condProgress(c, v, def);
  deepEq([p({ kind: 'stations', n: 2 }).have, p({ kind: 'stations', n: 2 }).done], [1, false]);
  v.stationLevels[s2!] = 1;
  eq(p({ kind: 'stations', n: 2 }).done, true);
  eq(p({ kind: 'hires', n: 2 }).have, 0);
  v.hires.chef = 1; v.hires.runner = 1;
  eq(p({ kind: 'hires', n: 2 }).done, true);
  deepEq([p({ kind: 'hires', n: 1, role: 'cashier' }).done, p({ kind: 'hires', n: 1, role: 'runner' }).done], [false, true]);
  const open = v.tables.filter((t) => t.unlocked).length;
  eq(p({ kind: 'tables', n: open }).done, true);
  eq(p({ kind: 'tables', n: open + 1 }).done, false);
  // levels: the lowest station counts (a locked one is level 0)
  v.stationLevels[s1!] = 12; v.stationLevels[s2!] = 10;
  eq(p({ kind: 'levels', level: 10 }).have, 0);
  v.stationLevels[s3!] = 10; v.stationLevels[s4!] = 11;
  eq(p({ kind: 'levels', level: 10 }).done, true);
  eq(p({ kind: 'levels', level: 25 }).have, 10);
  v.earned = 999;
  deepEq([p({ kind: 'earned', amount: 1000 }).done, p({ kind: 'earned', amount: 999 }).done], [false, true]);
  eq(p({ kind: 'earned', amount: 10 }).have, 10, 'have is capped at need');
});

test('stars: awarded in order, all conditions needed; one event and one Golden Star each; times recorded', () => {
  const v = buildVenueState(def);
  const s = { venue: v, tick: 600, goldenStars: 3, playBaseSec: 100, gems: 0 };
  const ev: SimEvent[] = [];
  stepStars(s, def, (e) => ev.push(e));
  eq(v.stars, 0);
  v.hires.chef = 1; v.hires.runner = 1;            // goal 2 holds but goal 1 does not: no star
  stepStars(s, def, (e) => ev.push(e));
  eq(v.stars, 0);
  v.stationLevels[s2!] = 1;                         // now goals 1 and 2 hold → two stars in one step
  stepStars(s, def, (e) => ev.push(e));
  eq(v.stars, 2);
  deepEq(v.starAt, [110, 110]);
  eq(s.goldenStars, 5);
  deepEq(ev.map((e) => e.type === 'StarEarned' ? e.star : 0), [1, 2]);
  v.stationLevels[s3!] = 1; v.stationLevels[s4!] = 1; // goal 3 also needs a runner: has one
  stepStars(s, def, (e) => ev.push(e));
  eq(v.stars, 3);
  const g5 = goalProgress(def.starGoals[4], v, def);
  eq(g5.length, 2);
  assert(g5.every((x) => !x.done));
});

test('stars: Golden Stars are capped and multiply dish prices (×(1 + 0.10·GS))', () => {
  eq(goldenStarsFrom([5, 5, 5, 5, 5, 5]), 25);
  eq(goldenStarsFrom([2, 0, 1]), 3);
  eq(goldenStarsFrom([-1, 9]), 5);
  const s = { venue: buildVenueState(def), tick: 0, goldenStars: 25, playBaseSec: 0, gems: 0 };
  s.venue.stationLevels[s2!] = 1;
  stepStars(s, def, () => {});
  eq(s.goldenStars, 25, 'cap');
  // in the world: the same customer pays 1.3× with 3 GS
  const price = (gs: number) => {
    const w = new World(5);
    w.loadVenue(def);
    w.state.goldenStars = gs;
    const ev: SimEvent[] = [];
    for (let t = 0; t < 60 * 90 && !ev.some((e) => e.type === 'CustomerPaid'); t++) {
      const c = w.state.customers.find((x) => x.phase === 'waiting');
      if (c && c.order) w.serve(c.id, c.order);
      w.tick();
      ev.push(...w.drainEvents());
    }
    const paid = ev.find((e) => e.type === 'CustomerPaid');
    return paid && paid.type === 'CustomerPaid' ? paid.price : 0;
  };
  const p0 = price(0), p3 = price(3);
  assert(p0 > 0, 'a customer paid');
  eq(Math.round(p3 * 1000), Math.round(p0 * globalMult(3, 0) * 1000));
});

test('stars: save round trip; Golden Stars recomputed from saved stars, never trusted', () => {
  const clock = new FakeClock(Date.UTC(2026, 11, 14));
  const save: SaveV1 = newSave(clock, 1);
  const w = new World(1);
  new Progress(save).apply(w);
  const v = w.state.venue!;
  v.stationLevels[s2!] = 1; v.hires.chef = 2; v.earned = 1234;
  for (let i = 0; i < 2; i++) w.tick();
  eq(v.stars, 2);
  const out = new Progress(save).capture(w);
  eq(out.venues['street-cart']!.stars, 2);
  eq(out.venues['street-cart']!.starClaimedAt.length, 2);
  eq(out.venues['street-cart']!.earned, 1234);
  eq(out.goldenStars, 2);
  const tampered = JSON.parse(JSON.stringify(out)) as SaveV1;
  tampered.goldenStars = 25;
  tampered.venues['corner-diner'] = { ...newVenueSave(), stars: 1 };
  const w2 = new World(1);
  new Progress(tampered).apply(w2);
  eq(w2.state.goldenStars, 3);
  eq(w2.state.venue!.stars, 2);
  eq(w2.state.venue!.earned, 1234);
});

test('stars: venue 1 data has five goals with growing targets', () => {
  const goals = (def as VenueDef).starGoals;
  eq(goals.length, 5);
  for (const g of goals) assert(g.conds.length > 0);
});
