// T19: crate odds, add / merge / overflow, passives applied in economy and agents (one test per effect kind),
// free crate timer on the wall clock that survives a reload.
import { test, eq, assert, deepEq } from './harness';
import { FakeClock } from '../src/core/Clock';
import { Rng } from '../src/core/Rng';
import { SaveManager, newSave } from '../src/core/SaveManager';
import { CARDS, CRATE, cardById } from '../src/data/cards';
import { VENUE_1 } from '../src/data/venues';
import { balance } from '../src/data/balance';
import { addCard, cardPassives, cardValue, mergeCard, NO_PERKS, rollCard, type CardCollection, type Perks } from '../src/sim/cards';
import { computeOffline } from '../src/sim/offline';
import { cookTicks, stepStation, freshStations } from '../src/sim/systems/Stations';
import { investorReward, globalMult, staffSpeed, runnerCarry } from '../src/sim/economy';
import { World } from '../src/sim/World';
import { freeCrateLeftMs, freeCrateReady, merge, openCrate } from '../src/app/cardFlow';
import { Progress } from '../src/app/progress';
import { MemStore } from './fakes';
import { staffedWorld } from './bots/staffed';

const T0 = Date.UTC(2026, 11, 14, 12);
const perks = (p: Partial<Perks>): Perks => ({ ...NO_PERKS, ...p });

test('cards: 12 cards (4 common / 5 rare / 3 epic), odds over 100k seeded rolls within ±0.5% of 70/25/5', () => {
  eq(CARDS.length, 12);
  deepEq(['common', 'rare', 'epic'].map((r) => CARDS.filter((c) => c.rarity === r).length), [4, 5, 3]);
  const rng = new Rng(12345), n = 100_000, k = { common: 0, rare: 0, epic: 0 };
  const per = new Map<string, number>();
  for (let i = 0; i < n; i++) { const c = rollCard(rng); k[c.rarity]++; per.set(c.id, (per.get(c.id) ?? 0) + 1); }
  for (const [r, want] of [['common', 70], ['rare', 25], ['epic', 5]] as const) {
    assert(Math.abs((100 * k[r]) / n - want) <= 0.5, `${r} ${(100 * k[r]) / n}%`);
  }
  eq(per.size, 12, 'every card can drop');
});

test('cards: new → duplicates → merge 1/2/3/4 to Lv5; a Lv5 duplicate becomes 5 / 15 / 40 gems', () => {
  const cards: CardCollection = {};
  const smile = cardById('friendly-smile')!;
  deepEq(addCard(cards, smile), { kind: 'new' });
  deepEq(cards['friendly-smile'], { level: 1, dupes: 0 });
  eq(mergeCard(cards, 'friendly-smile'), false, 'no duplicate yet');
  for (let lv = 1; lv < 5; lv++) {
    for (let i = 0; i < CRATE.mergeCost[lv - 1]!; i++) addCard(cards, smile);
    eq(mergeCard(cards, 'friendly-smile'), true);
    eq(cards['friendly-smile']!.level, lv + 1);
  }
  eq(cards['friendly-smile']!.dupes, 0);
  deepEq(addCard(cards, smile), { kind: 'gems', gems: 5 });
  deepEq(addCard({ 'lucky-coin': { level: 5, dupes: 0 } }, cardById('lucky-coin')!), { kind: 'gems', gems: 15 });
  deepEq(addCard({ 'night-owl': { level: 5, dupes: 0 } }, cardById('night-owl')!), { kind: 'gems', gems: 40 });
  eq(mergeCard(cards, 'friendly-smile'), false, 'max level');
  // values: Lv1 → Lv5 as in DATA_SCHEMAS §5; Big Trays +1 at Lv3 and Lv5
  eq(cardValue(smile, 5), 0.15);
  deepEq([1, 2, 3, 4, 5].map((l) => cardValue(cardById('big-trays')!, l)), [0, 0, 1, 1, 2]);
  const p = cardPassives({ 'friendly-smile': { level: 2, dupes: 0 }, 'night-owl': { level: 5, dupes: 0 }, 'franchise-mogul': { level: 3, dupes: 1 } });
  deepEq([p.tipChance, p.offlineCapHours, p.goldenStarPoints], [0.06, 5, 3]);
});

test('cards: passives in the economy — profit, Golden Star points, investor, offline rate and cap', () => {
  eq(Math.round(globalMult(2, 0, 0.25, 5) * 1e6), Math.round(1.3 * 1.25 * 1e6));
  eq(Math.round(investorReward(10, 0.3) * 1e6), Math.round(5 * 60 * 10 * 1.3 * 1e6));
  const w = new World(1); w.loadVenue(VENUE_1);
  w.state.goldenStars = 2;
  const base = w.profitMult();
  w.state.perks = perks({ allProfit: 0.25, goldenStarPoints: 5 });
  eq(Math.round(w.profitMult() / base * 1e6), Math.round((1.3 / 1.2) * 1.25 * 1e6));
  const o = computeOffline({ now: T0 + 20 * 3600e3, lastSavedAt: T0, autoIncomePerSec: 10, royaltyPerSec: 0, rateBonus: 0.05, capBonusHours: 5 });
  eq(o.paidSec, 13 * 3600);
  assert(Math.abs(o.amount - 13 * 3600 * 10 * 0.15) < 1e-6);
});

test('cards: passives in the agents — runner speed and carry, cook time, instant cook, tip chance, patience, arrivals', () => {
  eq(staffSpeed(2.6, 0, 0.2), 2.6 * 1.2);
  eq(runnerCarry(4, 2), 7);
  const sk = VENUE_1.stations[0];
  eq(cookTicks(sk, null, 0.2), Math.round(cookTicks(sk) * 0.8));
  // instant cook: with 100% every dish is done the tick it starts; 0 keeps the normal time
  const runs = freshStations(VENUE_1), stats = { cooked: 0, served: 0, wasted: 0 };
  eq(stepStation(runs[0]!, VENUE_1, 1, true, stats, null, { cookSpeed: 0, instantCook: 1, rng: new Rng(3) }), true);
  // in the world: tip chance, patience and arrival rate
  const run = (p: Perks, sec: number) => {
    const w = new World(9); w.loadVenue(VENUE_1); w.state.perks = p;
    for (const tb of w.state.venue!.tables) tb.unlocked = true;
    let tips = 0, paid = 0, patience = 0;
    for (let t = 0; t < sec * 60; t++) {
      for (const c of w.state.customers) if (c.phase === 'waiting' && c.order) w.serve(c.id, c.order);
      for (const tb of w.state.venue!.tables) if (tb.cash > 0) w.collect(tb.id);   // a perfect cashier: seats never block
      w.tick();
      for (const e of w.drainEvents()) if (e.type === 'CustomerPaid') { paid++; if (e.tip > 0) tips++; }
      patience = Math.max(patience, ...w.state.customers.map((c) => c.patienceMax));
    }
    return { tips, paid, spawned: w.state.stats.spawned, patience };
  };
  const a = run(NO_PERKS, 240), b = run(perks({ tipChance: 0.6, patience: 0.4 }), 240), c = run(perks({ spawnRate: 0.5 }), 240);
  assert(b.tips / Math.max(1, b.paid) > a.tips / Math.max(1, a.paid) + 0.3, `tips ${a.tips}/${a.paid} → ${b.tips}/${b.paid}`);
  eq(b.patience, Math.round(VENUE_1.spawn.patienceSec * 1.4 * 60));
  assert(c.spawned > a.spawned, `arrivals ${a.spawned} → ${c.spawned}`);
  // runner speed / carry reach the runners through the staff context: more distance walked, more dishes per trip
  const walk = (p: Perks) => {
    const w = staffedWorld(4, { chefs: 4, runners: 1, cashiers: 1, tables: 6, intervalSec: 1 }); w.state.perks = p;
    let dist = 0, maxCarry = 0;
    for (let t = 0; t < 60 * 120; t++) {
      const before = w.state.staff.runners.map((r) => [r.x, r.y]);
      w.tick();
      w.state.staff.runners.forEach((r, i) => { const b = before[i]!; dist += Math.hypot(r.x - b[0]!, r.y - b[1]!); maxCarry = Math.max(maxCarry, r.carry.length); });
    }
    return { dist, maxCarry };
  };
  const slow = walk(NO_PERKS), fast = walk(perks({ runnerSpeed: 0.5, runnerCarry: 2 }));
  assert(fast.dist > slow.dist * 1.2, `runner distance ${slow.dist.toFixed(0)} → ${fast.dist.toFixed(0)}`);
  assert(slow.maxCarry <= 1 && fast.maxCarry > 1, `carry ${slow.maxCarry} → ${fast.maxCarry}`);
});

test('cards: free crate every 4 h on the wall clock, survives a reload; gem crate costs 30◆; crate rolls cannot be rerolled', () => {
  const clock = new FakeClock(T0);
  const store = new MemStore();
  const sm = new SaveManager(store, clock, () => {});
  const save = sm.load(7).save;
  const w = new World(7); const pr = new Progress(save); pr.apply(w);
  eq(freeCrateReady(save, clock.now()), true, 'the first free crate is ready');
  const a = openCrate(save, w, clock.now(), 'free')!;
  assert(a !== null);
  eq(openCrate(save, w, clock.now(), 'free'), null, 'timer running');
  eq(freeCrateLeftMs(save, clock.now()), balance.crate.freeEverySec * 1000);
  sm.save(pr.capture(w), true);
  clock.advance(3 * 3600e3);
  const again = new SaveManager(store, clock, () => {}).load().save;
  eq(freeCrateReady(again, clock.now()), false);
  eq(freeCrateLeftMs(again, clock.now()), 3600e3);
  clock.advance(3600e3);
  eq(freeCrateReady(again, clock.now()), true);
  // gems
  w.state.gems = 29;
  eq(openCrate(save, w, clock.now(), 'gems'), null);
  w.state.gems = 30;
  assert(openCrate(save, w, clock.now(), 'gems') !== null); eq(w.state.gems, 0);
  // same seed + same crate count ⇒ same card
  const s1 = newSave(clock, 99), s2 = newSave(clock, 99);
  const w1 = new World(1), w2 = new World(1);
  eq(openCrate(s1, w1, T0, 'free')!.card.id, openCrate(s2, w2, T0, 'free')!.card.id);
  // perks follow the collection and the merge
  s1.cards = { 'quick-feet': { level: 1, dupes: 1 } };
  eq(merge(s1, w1, 'quick-feet'), true);
  eq(w1.state.perks.runnerSpeed, 0.08);
});
