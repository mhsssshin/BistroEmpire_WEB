// T10: economy formulas against BALANCE §1–§2 golden numbers; station purchases never overspend and are atomic.
import { test, eq, assert, deepEq } from './harness';
import { VENUE_1 } from '../src/data/venues';
import { stationById } from '../src/data/stations';
import {
  affordableLevels, cookSecEff, dishPrice, globalMult, incomeBreakdown, investorReward, milestonesReached, nextMilestone,
  offlineEarnings, royaltyPerSec, runnerCarry, staffSpeed, staffUpgradeCost, stationBulkCost, stationLevelCost,
} from '../src/sim/economy';
import { milestonesCrossed, planStationBuy } from '../src/sim/systems/Upgrades';
import { Rng } from '../src/core/Rng';
import { World } from '../src/sim/World';
import { upgradesModel } from '../src/ui/upgradesModel';
import type { SimEvent } from '../src/sim/events';

const close = (a: number, b: number, msg = '', rel = 1e-9) => {
  if (!(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)))) throw new Error(`${msg} expected ${b}, got ${a}`);
};
const MS = [10, 25, 50, 100];
/** Wallet values are snapped to 1e-6 by the sim (Pads.roundMoney). */
const closeMoney = (a: number, b: number, msg = '') => {
  if (!(Math.abs(a - b) <= 1e-6 + 1e-12 * Math.abs(b))) throw new Error(`${msg} expected ${b}, got ${a}`);
};

test('economy: station level cost = baseCost × costMult × 1.15^Lv, bulk = sum of singles', () => {
  close(stationLevelCost(32, 1, 0), 32);
  close(stationLevelCost(32, 1, 1), 36.8);
  close(stationLevelCost(32, 1, 10), 129.45784755, 'Lv10', 1e-9);
  close(stationLevelCost(240, 4, 5), 1930.9029, 'venue 2 tacos Lv5 (960 × 1.15^5)', 1e-9);
  close(stationBulkCost(32, 1, 1, 10), 747.17683124, 'Lv1→11', 1e-9);
  let s = 0;
  for (let i = 0; i < 99; i++) s += stationLevelCost(2800, 16, i);
  close(stationBulkCost(2800, 16, 0, 99), s);
  eq(stationBulkCost(32, 1, 5, 0), 0);
});

test('economy: dish price = basePrice × priceMult × (1 + 0.25·Lv) × 2^milestones', () => {
  eq(dishPrice(4, 1, 1, MS), 5);
  eq(dishPrice(4, 9, 1, MS), 13);
  eq(dishPrice(4, 10, 1, MS), 28);
  eq(dishPrice(4, 25, 1, MS), 116);
  eq(dishPrice(4, 50, 1, MS), 4 * 13.5 * 8);
  eq(dishPrice(4, 100, 1, MS), 1664);
  eq(dishPrice(22, 1, 4, MS), 110);
  eq(dishPrice(4, 0, 1, MS), 0);
  eq(milestonesReached(49, MS), 2); eq(nextMilestone(49, MS), 50); eq(nextMilestone(100, MS), null);
});

test('economy: cook time, staff speed, carry, staff upgrade cost', () => {
  close(cookSecEff(3), 3); close(cookSecEff(3, 0), 3 / 1.3); close(cookSecEff(3, 10), 3 / 1.8); close(cookSecEff(3, 10, 0.1), 1.5);   // owner; chef 1.3 + 0.05·lv (v1.1)
  close(staffSpeed(3.2, 0), 3.2); close(staffSpeed(3.2, 10), 5.12); close(staffSpeed(3.2, 10, 0.1), 5.632);
  eq(runnerCarry(0), 1); eq(runnerCarry(4), 5); eq(runnerCarry(9), 5); eq(runnerCarry(4, 1), 6);
  close(staffUpgradeCost(100, 4, 2), 1024); close(staffUpgradeCost(100, 1, 0), 100);
});

test('economy: global multiplier (golden stars, Michelin, cards)', () => {
  eq(globalMult(0, 0), 1);
  close(globalMult(5, 0), 1.5);
  close(globalMult(25, 5), 3.5 * 1.5);
  close(globalMult(5, 2, 0.1), 1.98);
  close(globalMult(5, 2, 0.1, 5), 2.31);
});

test('economy: income/s = min(stages) × price × tips × global × boost; bottleneck ties → earliest stage', () => {
  const b = incomeBreakdown({ demand: 0.5, seating: 0.4, cooking: 0.4, delivery: 1, checkout: 1, avgDishPrice: 10,
    tipChance: 0.1, tipMult: 1, globalMult: 1.5, boostMult: 2 });
  eq(b.bottleneck, 'seating'); close(b.throughput, 0.4); close(b.incomePerSec, 12.3);
  const c = incomeBreakdown({ demand: 1, seating: 1, cooking: 1, delivery: 1, checkout: 0.2, avgDishPrice: 5,
    tipChance: 0, tipMult: 1, globalMult: 1, boostMult: 1 });
  eq(c.bottleneck, 'checkout'); close(c.incomePerSec, 1);
  const d = incomeBreakdown({ demand: 0, seating: 1, cooking: 1, delivery: 1, checkout: 1, avgDishPrice: 5,
    tipChance: 0.1, tipMult: 2, globalMult: 1, boostMult: 1 });
  eq(d.bottleneck, 'demand'); eq(d.incomePerSec, 0);
});

test('economy: investor (boost excluded), royalty 5%, offline (5 min floor, 8 h cap, 10%)', () => {
  close(investorReward(10), 3000); close(investorReward(10, 0.2), 3600); eq(investorReward(-5), 0);
  close(royaltyPerSec([100, 50]), 7.5); eq(royaltyPerSec([]), 0);
  eq(offlineEarnings(299, 10, 1), 0);
  close(offlineEarnings(300, 10, 0), 300);
  close(offlineEarnings(3600, 10, 1), 7200);
  close(offlineEarnings(1e6, 10, 1), 57600, '8 h cap');
  eq(offlineEarnings(NaN, 10, 1), 0); eq(offlineEarnings(-3600, 10, 1), 0);
});

test('upgrades: affordable levels and ×1/×10/MAX plans', () => {
  deepEq(affordableLevels(32, 1, 1, 100, 100), { count: 2, cost: 32 * 1.15 + 32 * 1.15 ** 2 });
  eq(affordableLevels(32, 1, 99, 100, 1e12).count, 1, 'stops at max level');
  const p1 = planStationBuy(VENUE_1, 'v1-skewers', 1, 36.8, 'x1');
  eq(p1.count, 1); close(p1.cost, 36.8);
  const p10 = planStationBuy(VENUE_1, 'v1-skewers', 1, 700, 'x10');
  eq(p10.count, 0, '×10 is all-or-nothing'); eq(p10.wanted, 10); close(p10.cost, 747.17683124, '', 1e-9);
  eq(planStationBuy(VENUE_1, 'v1-skewers', 1, 747.18, 'x10').count, 10);
  eq(planStationBuy(VENUE_1, 'v1-skewers', 95, 1e12, 'x10').count, 5, '×10 near max buys what is left');
  const pm = planStationBuy(VENUE_1, 'v1-skewers', 1, 100, 'max');
  eq(pm.count, 2);
  eq(planStationBuy(VENUE_1, 'v1-skewers', 1, 10, 'max').count, 0);
  eq(planStationBuy(VENUE_1, 'v1-tacos', 0, 1e9, 'x1').count, 0, 'locked stations are unlocked by pads');
  eq(planStationBuy(VENUE_1, 'v2-fries', 1, 1e9, 'x1').count, 0, 'other venue');
  eq(planStationBuy(VENUE_1, 'v1-skewers', 100, 1e9, 'max').count, 0, 'max level');
  deepEq(milestonesCrossed('v1-skewers', 9, 26), [[10, 1], [25, 2]]);
  deepEq(milestonesCrossed('v1-skewers', 10, 24), []);
});

test('upgrades: World.execute never overspends, is atomic, and emits level/milestone events', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  w.drainEvents();
  w.state.cash = 700;
  const before = JSON.stringify(w.state);
  eq(w.execute({ kind: 'buyStation', station: 'v1-skewers', mode: 'x10' }).ok, false);
  eq(JSON.stringify(w.state), before, 'failed ×10 changed nothing');
  w.state.cash = 300;                                       // MAX stays below the Lv 10 milestone
  const r = w.execute({ kind: 'buyStation', station: 'v1-skewers', mode: 'max' });
  assert(r.ok && (r.levels ?? 0) > 0, 'max bought nothing');
  eq(w.state.venue!.stationLevels['v1-skewers'], 1 + (r.levels ?? 0));
  assert(w.state.cash >= 0 && w.state.cash < stationLevelCost(32, 1, 1 + (r.levels ?? 0)), `left ${w.state.cash}`);
  closeMoney(w.state.cash, 300 - (r.cost ?? 0), 'cash');
  const ev = w.drainEvents() as SimEvent[];
  deepEq(ev.map((e) => e.type), ['StationLeveled']);
  // cross Lv 10 and Lv 25 in one MAX
  w.state.cash = 1e6;
  w.execute({ kind: 'buyStation', station: 'v1-skewers', mode: 'max' });
  const types = w.drainEvents().filter((e) => e.type === 'MilestoneReached') as Extract<SimEvent, { type: 'MilestoneReached' }>[];
  deepEq(types.map((e) => [e.level, e.tier]), [[10, 1], [25, 2], [50, 3]]);
  // randomized: any cash, any level, any mode → never negative, never more than asked, same as single steps
  const rng = new Rng(77);
  for (let i = 0; i < 400; i++) {
    const w2 = new World(2); w2.loadVenue(VENUE_1);
    const lv = 1 + Math.floor(rng.next() * 98);
    w2.state.venue!.stationLevels['v1-skewers'] = lv;
    const cash = rng.next() * stationBulkCost(32, 1, lv, 15);
    w2.state.cash = cash;
    const mode = (['x1', 'x10', 'max'] as const)[Math.floor(rng.next() * 3)] ?? 'x1';
    const res = w2.execute({ kind: 'buyStation', station: 'v1-skewers', mode });
    const got = w2.state.venue!.stationLevels['v1-skewers']! - lv;
    assert(w2.state.cash >= 0, `negative cash ${w2.state.cash}`);
    if (res.ok) closeMoney(w2.state.cash, cash - stationBulkCost(32, 1, lv, got), `cash ${mode}`);
    else eq(got, 0);
    if (mode === 'x1') assert(got <= 1, 'x1 > 1');
    if (mode === 'x10') assert(got === 0 || got === Math.min(10, 100 - lv), `x10 bought ${got}`);
    if (mode === 'max') eq(got, affordableLevels(32, 1, lv, 100, cash).count);
  }
});

test('upgrades: a higher level raises the price customers pay at once', () => {
  const st = stationById('v1-skewers')!;
  const w = new World(3); w.loadVenue(VENUE_1);
  w.state.cash = 1e5;
  w.execute({ kind: 'buyStation', station: 'v1-skewers', mode: 'x10' });
  eq(w.state.venue!.stationLevels['v1-skewers'], 11);
  eq(dishPrice(st.basePrice, 11, VENUE_1.priceMult, st.milestones), 10 * 3.75 * 2);
});

test('upgrades panel model: rows per station, prices, milestone progress, locked stations point at their pad', () => {
  const w = new World(4); w.loadVenue(VENUE_1);
  w.state.cash = 100;
  w.state.venue!.stationLevels['v1-skewers'] = 17;
  const rows = upgradesModel(w);
  deepEq(rows.map((r) => r.id), ['v1-skewers', 'v1-tacos', 'v1-lemonade', 'v1-churros']);
  const sk = rows[0]!;
  eq(sk.locked, false); eq(sk.tier, 1); eq(sk.price, 10 * 5.25 * 2); eq(sk.nextPrice, 10 * 5.5 * 2);
  deepEq(sk.milestone, { at: 25, from: 10, frac: 7 / 15 });
  eq(sk.buy.x1.count, 0, '$100 < Lv17 cost'); close(sk.buy.x1.cost, 32 * 1.15 ** 17);
  const tacos = rows[1]!;
  eq(tacos.locked, true); deepEq(tacos.unlockPad, { id: 'v1-pad-tacos', cost: 250 });
  eq(tacos.buy.max.count, 0);
  w.state.venue!.stationLevels['v1-skewers'] = 100;
  const top = upgradesModel(w)[0]!;
  eq(top.milestone, null); eq(top.nextPrice, null); eq(top.tier, 4); eq(top.buy.max.count, 0);
});
