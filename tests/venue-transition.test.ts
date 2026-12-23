// T17: opening the next venue, royalty, view-only visits, SDK progress percent.
import { test, eq, assert, deepEq } from './harness';
import { FakeClock } from '../src/core/Clock';
import { newSave, type SaveV1 } from '../src/core/SaveManager';
import { Progress } from '../src/app/progress';
import { completedPercent, gameContext, openCheck, openNextVenue, returnHome, venueRows, visitVenue } from '../src/app/venueFlow';
import { VENUES } from '../src/data/venues';
import { balance } from '../src/data/balance';
import { World } from '../src/sim/World';

function fiveStarV1(): { w: World; save: SaveV1; progress: Progress } {
  const save = newSave(new FakeClock(Date.UTC(2026, 11, 14)), 3);
  const w = new World(3);
  const progress = new Progress(save);
  progress.apply(w);
  const v = w.state.venue!, def = w.venueDef!;
  for (const id of def.stations) v.stationLevels[id] = 25;
  v.hires.chef = 2; v.hires.runner = 1; v.earned = 300_000;
  w.tick();
  eq(v.stars, 5, 'setup: five stars');
  return { w, save, progress };
}

test('venues: five venues, fees grow, multipliers 1/4/16/65/250, menus differ', () => {
  eq(VENUES.length, 5);
  deepEq(VENUES.map((v) => v.priceMult), [1, 4, 16, 65, 250]);
  deepEq(VENUES.map((v) => v.franchiseFee), [0, 20_000, 40_000, 240_000, 1_625_000]);
  eq(new Set(VENUES.flatMap((v) => v.stations)).size, 20);
  // PRD v2: one truck plan everywhere (same window, queue and hatch); each spot has its own picnic-table plan
  eq(new Set(VENUES.map((v) => v.layout.map.join('|'))).size, 1, 'one shared truck plan');
  eq(new Set(VENUES.map((v) => JSON.stringify(v.layout.tables.map((t) => t.pos)))).size, 5, 'each spot has its own table plan');
  for (let i = 1; i < VENUES.length; i++) {
    const a = VENUES[i - 1]!.spawn, b = VENUES[i]!.spawn;
    assert(b.baseIntervalSec < a.baseIntervalSec && b.maxCustomers > a.maxCustomers && b.takeawayShare > a.takeawayShare,
      `spot ${i + 1}: more customers, faster, more take-away`);
  }
});

test('venues: open needs five stars and the fee; resets cash to seed cash, keeps gems / GS; royalty starts', () => {
  const { w, save, progress } = fiveStarV1();
  w.state.cash = VENUES[1]!.franchiseFee - 1;
  eq(openCheck(w, save)!.ok, false);
  eq(openCheck(w, save)!.needCash, true);
  w.state.cash = 150_000; w.state.gems = 42;
  // some staff income to snapshot: 20 $/s over the window
  w.state.autoIncome.fill(20);
  const gs = w.state.goldenStars;
  const next = openNextVenue(w, progress, save)!;
  eq(next.id, 'corner-diner');
  eq(w.venueDef!.id, 'corner-diner');
  eq(w.state.cash, next.seedCash, 'cash reset to seed cash');
  eq(next.seedCash, 3 * 30 * next.costMult, 'BALANCE §2 seed cash: 3 × first pad × costMult (T22: costMult 16)');
  eq(w.state.gems, 42); eq(w.state.goldenStars, gs);
  eq(save.currentVenue, 'corner-diner');
  eq(save.venues['street-cart']!.stars, 5);
  eq(save.venues['street-cart']!.autoIncomeAtLeave, 20);
  eq(save.royaltyPerSec, 20 * balance.royaltyRate);
  eq(w.state.venue!.stars, 0);
  // royalty is paid every tick (1 $/s here)
  const c0 = w.state.cash;
  for (let i = 0; i < 60; i++) w.tick();
  assert(w.state.cash - c0 >= 1 - 1e-9, `royalty paid ${w.state.cash - c0}`);
  // reload: still in venue 2, royalty from the save, GS recomputed from the stars
  const w2 = new World(3);
  new Progress(JSON.parse(JSON.stringify(save)) as SaveV1).apply(w2);
  eq(w2.venueDef!.id, 'corner-diner'); eq(w2.state.royaltyPerSec, 1); eq(w2.state.goldenStars, 5);
  eq(openNextVenue(w2, new Progress(save), save), null, 'venue 3 needs five stars in venue 2');
});

test('venues: visiting a past venue is view-only and changes no progress; RETURN restores the current venue', () => {
  const { w, save, progress } = fiveStarV1();
  w.state.cash = 200_000;
  openNextVenue(w, progress, save);
  w.state.cash = 777;
  const before = JSON.stringify(progress.capture(w));
  const hashV2 = JSON.stringify(save.venues['corner-diner']);
  assert(visitVenue(w, progress, save, 'street-cart'));
  eq(w.viewOnly, true); eq(w.venueDef!.id, 'street-cart');
  eq(w.execute({ kind: 'buyStation', station: w.venueDef!.stations[0], mode: 'x1' }).ok, false, 'no purchases');
  for (let i = 0; i < 60 * 30; i++) w.tick({ x: 1, y: 0, active: true } as never);
  eq(w.state.customers.length, 0); eq(w.state.cash, 777, 'no income, no royalty while visiting');
  const during = progress.capture(w);
  eq(during.currentVenue, 'corner-diner');
  eq(JSON.stringify(during.venues['corner-diner']), hashV2);
  eq(during.venues['street-cart']!.stars, 5);
  eq(completedPercent(w, save), 20);
  eq(visitVenue(w, progress, save, 'night-market'), false, 'future venues cannot be visited');
  returnHome(w, save);
  eq(w.viewOnly, false); eq(w.venueDef!.id, 'corner-diner');
  const after = JSON.parse(JSON.stringify(progress.capture(w))) as SaveV1;
  const b = JSON.parse(before) as SaveV1;
  after.playSec = b.playSec; after.wallet.cash = b.wallet.cash; after.stats = b.stats;
  eq(JSON.stringify(after.venues), JSON.stringify(b.venues));
  const rows = venueRows(w, save);
  deepEq(rows.map((r) => r.status), ['past', 'current', 'next', 'locked', 'locked']);
});

test('venues: progress percent = 20% per venue done + 4% per star, monotonic along a run', () => {
  const { w, save, progress } = fiveStarV1();
  eq(completedPercent(w, save), 20);
  w.state.cash = 200_000;
  let last = completedPercent(w, save);
  openNextVenue(w, progress, save);
  const v = w.state.venue!, def = w.venueDef!;
  const seq = [completedPercent(w, save)];
  v.stationLevels[def.stations[1]] = 1; w.tick(); seq.push(completedPercent(w, save));
  v.hires.chef = 2; w.tick(); seq.push(completedPercent(w, save));
  deepEq(seq, [20, 24, 28]);
  for (const p of seq) { assert(p >= last, 'monotonic'); last = p; }
  eq(gameContext(w, save).venue, 'corner-diner');
});
