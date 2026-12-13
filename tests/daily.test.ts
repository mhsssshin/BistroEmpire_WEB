// T20: daily reset by local date through the Clock; the login calendar advances once per new date and repeats after
// day 7; turning the clock back (and forward again) re-grants nothing; boot flow grants the reward into the World.
import { test, eq, assert, deepEq } from './harness';
import { FakeClock } from '../src/core/Clock';
import { newSave } from '../src/core/SaveManager';
import { rollDaily, type DailyState } from '../src/sim/daily';
import { World } from '../src/sim/World';
import { VENUE_1 } from '../src/data/venues';
import { startDay } from '../src/app/dailyFlow';

const fresh = (): DailyState => ({ date: '', adGemsUsed: 0, missions: [], loginDay: 0, lastLoginDate: '' });

test('daily: first day rolls 3 missions and login day 1; same day again changes nothing', () => {
  const d = fresh();
  const r = rollDaily(d, '2026-12-14', 5);
  eq(r.newDay, true); eq(r.login?.day, 1); eq(d.missions.length, 3); eq(d.loginDay, 1);
  d.missions[0]!.progress = 7; d.adGemsUsed = 3;
  const again = rollDaily(d, '2026-12-14', 5);
  eq(again.newDay, false); eq(again.login, null); eq(d.missions[0]!.progress, 7); eq(d.adGemsUsed, 3);
});

test('daily: next local date resets missions and ad gems; calendar repeats after day 7', () => {
  const d = fresh();
  const days: number[] = [];
  for (let i = 1; i <= 9; i++) { const r = rollDaily(d, `2027-01-${String(i).padStart(2, '0')}`, 5); days.push(r.login?.day ?? 0); }
  deepEq(days, [1, 2, 3, 4, 5, 6, 7, 1, 2]);
  d.adGemsUsed = 5; d.missions[0]!.progress = 9;
  rollDaily(d, '2027-01-10', 5);
  eq(d.adGemsUsed, 0); eq(d.missions.every((m) => m.progress === 0), true);
});

test('daily: clock turned back (and forward to a seen date) re-grants nothing', () => {
  const d = fresh();
  rollDaily(d, '2027-03-10', 5);
  d.missions[1]!.claimed = true;
  const back = rollDaily(d, '2027-03-08', 5);
  eq(back.newDay, false); eq(back.login, null); eq(d.date, '2027-03-10'); eq(d.missions[1]!.claimed, true);
  const same = rollDaily(d, '2027-03-10', 5);
  eq(same.login, null); eq(d.loginDay, 1);
  eq(rollDaily(d, '2027-03-11', 5).login?.day, 2);
});

test('daily: local midnight through the Clock; login rewards land in the World (gems, crate, boost)', () => {
  const clock = new FakeClock(new Date(2027, 0, 1, 23, 59, 0).getTime());
  const save = newSave(clock, 11);
  const w = new World(11); w.loadVenue(VENUE_1);
  const g1 = startDay(save, w, clock.today(), clock.now());
  eq(g1?.day.day, 1); eq(w.state.gems, 10);
  clock.advance(30 * 1000);
  eq(startDay(save, w, clock.today(), clock.now()), null, 'still the same local day');
  clock.advance(60 * 1000);                                       // past local midnight
  const g2 = startDay(save, w, clock.today(), clock.now());
  eq(g2?.day.day, 2); assert(g2?.crate !== null, 'day 2 opens a crate'); eq(save.crates.opened, 1);
  eq(save.crates.freeReadyAt, 0, 'a gift crate leaves the free crate timer alone');
  for (let i = 0; i < 2; i++) { clock.advance(864e5); startDay(save, w, clock.today(), clock.now()); }
  eq(save.daily.loginDay, 4); eq(w.state.boostTicks, 5 * 60 * 60, 'day 4: 5 min of boost');
});
