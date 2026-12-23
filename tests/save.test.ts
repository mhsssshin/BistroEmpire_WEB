import { test, eq, assert, deepEq } from './harness';
import { FakeClock } from '../src/core/Clock';
import {
  BACKUP_KEY, SAVE_BUDGET_BYTES, SAVE_KEY, SaveManager, migrate, newSave, newVenueSave, sanitize, type Migration, type SaveV1,
} from '../src/core/SaveManager';
import { Autosave, Progress } from '../src/app/progress';
import { ALL_VENUE_BASES, VENUE_1 } from '../src/data/venues';
import type { VenueId } from '../src/data/types';
import { World } from '../src/sim/World';
import { MemStore } from './fakes';
import { firstLoopIntent } from './bots/firstLoop';
import okFixture from './fixtures/saves/v1_ok.json';
import m0Fixture from './fixtures/saves/v1_m0.json';
import dirtyFixture from './fixtures/saves/v1_dirty.json';
import nanFixture from './fixtures/saves/v1_nan.json';
import futureFixture from './fixtures/saves/v1_future.json';
import unknownFixture from './fixtures/saves/v1_unknown_ids.json';
import corruptFixture from './fixtures/saves/corrupt.json';

const NOW = 1765600000000;

test('save: no save → new save with the given seed, nothing written on load (read before write)', () => {
  const store = new MemStore();
  const r = new SaveManager(store, new FakeClock(NOW)).load(42);
  eq(r.status, 'new'); eq(r.save.seed, 42); eq(r.save.createdAt, NOW); eq(r.save.v, 1);
  deepEq(store.ops, [`get:${SAVE_KEY}`]);
});

test('save: round trip keeps every field; lastSavedAt updated on write', () => {
  const store = new MemStore();
  const clock = new FakeClock(NOW);
  const m = new SaveManager(store, clock);
  store.m.set(SAVE_KEY, JSON.stringify(okFixture));
  const r = m.load();
  eq(r.status, 'loaded');
  deepEq(r.save, okFixture);
  clock.advance(5000);
  assert(m.save(r.save), 'write refused');
  const again = new SaveManager(store, clock).load();
  eq(again.save.lastSavedAt, NOW + 5000);
  eq(again.save.playSec, 321.5);
  deepEq({ ...again.save, lastSavedAt: 0 }, { ...okFixture, lastSavedAt: 0 });
});

test('save: an M0 save (settings only) loads and gains every default field', () => {
  const s = sanitize(m0Fixture as Record<string, unknown>, new FakeClock(NOW));
  eq(s.seed, 12345); eq(s.settings.locale, 'ko'); eq(s.settings.userMute, true);
  deepEq(s.wallet, { cash: 0, gems: 0, lifetimeCash: 0, lifetimeGems: 0 });
  deepEq(s.tutorial, { done: false, step: 1 });
  eq(s.currentVenue, 'street-cart');
  deepEq(s.venues, {});
});

test('save: sanitize clamps garbage — future lastSavedAt → now, bad types → defaults, unknown keys dropped', () => {
  const s = sanitize(dirtyFixture as Record<string, unknown>, new FakeClock(NOW));
  eq(s.createdAt, NOW); eq(s.lastSavedAt, NOW); eq(s.playSec, 0);
  eq(s.settings.userMute, false); eq(s.settings.locale, 'auto');
  assert(Number.isInteger(s.seed) && s.seed >= 0, `seed ${s.seed}`);
  assert(!('junk' in s), 'junk kept');
});

test('save: NaN/Infinity/wrong-type fields become finite defaults or clamped values', () => {
  const s = sanitize(nanFixture as Record<string, unknown>, new FakeClock(NOW));
  const bad: string[] = [];
  const walk = (o: unknown, path: string): void => {
    if (typeof o === 'number' && !Number.isFinite(o)) bad.push(path);
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`);
  };
  walk(s, 'save');
  deepEq(bad, [], 'non-finite numbers');
  eq(s.seed, 1, 'non-finite seed → default'); eq(s.playSec, 0);
  eq(s.settings.userMute, false); eq(s.settings.locale, 'auto');
  deepEq(s.tutorial, { done: false, step: 1 });
  eq(s.wallet.cash, 0, 'Infinity is not a number we trust: default'); eq(s.wallet.gems, 0); eq(s.wallet.lifetimeCash, 0);
  const v = s.venues['street-cart'];
  assert(v !== undefined, 'venue dropped');
  eq(v.stars, 0); deepEq(v.starClaimedAt, [0, 0]); deepEq(v.padsDone, []);
  deepEq(v.padPaid, {}, 'non-finite and negative payments dropped');
  deepEq(v.stationLevels, { 'v1-skewers': 0, 'v1-tacos': 0, 'v1-lemonade': 2 });
  deepEq(v.staff, { chef: {}, runner: [{ speed: 0, carry: 0 }], cashier: [] });
  eq(v.earned, 0);
  eq(s.goldenStars, 0); eq(s.michelinLevel, 0);
  deepEq(s.cards, { 'lucky-ladle': { level: 1, dupes: 0 } });
  eq(s.crates.opened, 0); eq(s.boost.remainingTicks, 0); eq(s.investor.readyAt, 0);
  deepEq(s.daily, { date: '', adGemsUsed: 0, missions: [], loginDay: 0, lastLoginDate: '' });
  deepEq(s.achievements, {}); eq(s.autoIncomePerSec, 0); eq(s.royaltyPerSec, 0);
});

test('save: a pad payment above the price is clamped to the price', () => {
  const s = sanitize({ v: 1, venues: { 'street-cart': { padPaid: { 'v1-pad-table-3': 9999 } } } }, new FakeClock(NOW));
  deepEq(s.venues['street-cart']!.padPaid, { 'v1-pad-table-3': 100 });
});

test('save: timestamps from the future are pulled back to now (clock tamper)', () => {
  const s = sanitize(futureFixture as Record<string, unknown>, new FakeClock(NOW));
  eq(s.createdAt, NOW); eq(s.lastSavedAt, NOW);
  assert(s.crates.freeReadyAt <= NOW + 7 * 864e5 && s.crates.adReadyAt <= NOW + 7 * 864e5, 'crate timers capped');
  assert(s.investor.readyAt <= NOW + 864e5, 'investor timer capped');
  eq(s.wallet.cash, 5);
});

test('save: unknown venues, pads, stations and malformed ids are dropped; duplicates removed', () => {
  const s = sanitize(unknownFixture as Record<string, unknown>, new FakeClock(NOW));
  eq(s.currentVenue, 'street-cart');
  deepEq(Object.keys(s.venues), ['street-cart']);
  const v = s.venues['street-cart'];
  assert(v !== undefined, 'venue dropped');
  deepEq(v.padsDone, ['v1-pad-table-2']);
  deepEq(v.padPaid, {}, 'paid on a done pad and unknown pads dropped');
  deepEq(v.stationLevels, { 'v1-skewers': 3 });
  deepEq(v.staff.chef, { 'v1-skewers': { speed: 1, cook: 2 } });
  deepEq(Object.keys(s.cards), ['ok-card']);
  deepEq(s.achievements, {});
  deepEq(s.daily.missions, [{ id: 'serve-30', progress: 1, claimed: false }]);
  eq(s.settings.locale, 'auto');
  deepEq(s.season, { index: 1, mult: 1.5 });
  assert(!('junk' in s), 'junk kept');
});

test('save: corrupt JSON, non-object and newer-version saves are backed up and replaced, never thrown', () => {
  for (const raw of ['{not json', ...corruptFixture.raws]) {
    const store = new MemStore();
    store.m.set(SAVE_KEY, raw);
    const warns: unknown[] = [];
    const r = new SaveManager(store, new FakeClock(NOW), (...a) => warns.push(a)).load(7);
    eq(r.status, 'recovered', raw);
    eq(store.m.get(BACKUP_KEY), raw, 'backup');
    eq(r.save.seed, 7);
    eq(warns.length, 1);
  }
});

test('save: migration chain runs v0→v1 in order and fails cleanly on a gap', () => {
  const chain: Record<number, Migration> = { 0: (o) => ({ ...o, settings: { userMute: !!o.muted, locale: 'auto' } }) };
  const out = migrate({ seed: 5, muted: true }, chain);
  eq(out.v, 1);
  deepEq(out.settings, { userMute: true, locale: 'auto' });
  let threw = false;
  try { migrate({ seed: 5 }, {}); } catch { threw = true; }
  assert(threw, 'missing migration did not throw');
});

test('save: writes coalesce to one per second; flush writes the pending one', () => {
  const store = new MemStore();
  const clock = new FakeClock(NOW);
  const m = new SaveManager(store, clock);
  const s = newSave(clock, 1);
  eq(m.save(s), true);
  s.playSec = 10;
  eq(m.save(s), false, 'second write within 1 s');
  clock.advance(400);
  eq(m.flush(), false, 'flush still inside the window');
  clock.advance(700);
  eq(m.flush(), true);
  eq(m.writes, 2);
  eq(JSON.parse(store.m.get(SAVE_KEY) as string).playSec, 10);
  s.playSec = 11;
  eq(m.save(s, true), true, 'forced write (pagehide)');
});

test('save: a throwing store never crashes load or save', () => {
  const bad = { getItem(): string | null { throw new Error('denied'); }, setItem(): void { throw new Error('quota'); } };
  const m = new SaveManager(bad, new FakeClock(NOW));
  eq(m.load(3).status, 'new');
  eq(m.save(newSave(new FakeClock(NOW), 3)), false);
});

// ---- T09: world mapping, autosave policy, size ----

test('save: loading the same save twice and playing the same inputs gives the same state hash', () => {
  const s = sanitize(okFixture as Record<string, unknown>, new FakeClock(NOW));
  const run = () => {
    const w = new World(s.seed);
    new Progress(JSON.parse(JSON.stringify(s)) as SaveV1).apply(w);
    for (let t = 0; t < 1200; t++) w.tick(firstLoopIntent(w));
    return w.hash();
  };
  eq(run(), run());
});

/** Play the first-loop bot until `done` or `max` ticks. */
function play(w: World, max: number, done: () => boolean = () => false): void {
  for (let t = 0; t < max && !done(); t++) w.tick(firstLoopIntent(w));
}

test('save: reload restores cash, gems, pads, levels, staff, settings and tutorial state', () => {
  const clock = new FakeClock(NOW);
  const store = new MemStore();
  const m = new SaveManager(store, clock);
  const s0 = m.load(5).save;
  s0.settings.userMute = true; s0.settings.locale = 'ko';
  const w = new World(5);
  const pr = new Progress(s0);
  pr.apply(w);
  eq(w.state.cash, VENUE_1.seedCash, 'first visit seed cash');
  play(w, 3000, () => w.state.venue!.padsDone.includes('v1-pad-table-2'));
  assert(w.state.venue!.padsDone.includes('v1-pad-table-2'), 'bot did not unlock the first pad');
  play(w, 300);
  // progress not reachable by the bot yet: levels, a hire, a partly paid pad, gems
  const v = w.state.venue!;
  v.stationLevels['v1-skewers'] = 9; v.stationLevels['v1-tacos'] = 1; v.padsDone.push('v1-pad-tacos');
  v.hires.runner = 1; v.hires.chef = 1; v.padPaid['v1-pad-table-3'] = 42.5;
  w.state.gems = 7;
  clock.advance(60_000);
  assert(m.save(pr.capture(w), true), 'write failed');
  const want = { cash: w.state.cash, tutorial: { ...w.state.tutorial } };

  const s1 = new SaveManager(store, clock).load().save;
  const w2 = new World(s1.seed);
  const pr2 = new Progress(s1);
  pr2.apply(w2);
  eq(w2.state.cash, want.cash, 'cash (no second seed cash)');
  eq(w2.state.gems, 7);
  const v2 = w2.state.venue!;
  deepEq(v2.padsDone, ['v1-pad-table-2', 'v1-pad-tacos']);
  deepEq(v2.padPaid, { 'v1-pad-table-3': 42.5 });
  eq(v2.stationLevels['v1-skewers'], 9); eq(v2.stationLevels['v1-tacos'], 1); eq(v2.stationLevels['v1-lemonade'], 0);
  deepEq(v2.hires, { chef: 1, runner: 1, cashier: 0 });
  eq(v2.tables.find((t) => t.id === 'v1-t2')?.unlocked, true, 'table 2 from its pad');
  eq(w2.grid!.walkable(8, 6), false, 'table 2 blocks its tile');
  eq(w2.state.tutorial.done, want.tutorial.done); eq(w2.state.tutorial.step, want.tutorial.step);
  deepEq(s1.settings, { userMute: true, locale: 'ko' });
  eq(s1.stats.served, w.state.stats.served);
  eq(s1.playSec, w.state.tick / 60);
  eq(s1.wallet.lifetimeCash, w.state.stats.cashCollected);
  deepEq(s1.venues['street-cart']!.staff, { chef: { 'v1-skewers': { speed: 0, cook: 0 } }, runner: [{ speed: 0, carry: 0 }], cashier: [] });
  // lifetime counters keep adding up across sessions
  const before = { life: s1.wallet.lifetimeCash, served: s1.stats.served };
  play(w2, 600);
  const s2 = pr2.capture(w2);                               // capture writes into the same save object
  eq(s2.wallet.lifetimeCash, before.life + w2.state.stats.cashCollected);
  eq(s2.stats.served, before.served + w2.state.stats.served);
});

test('save: a mid-tutorial save resumes at the same step; reached steps count once', () => {
  const s = newSave(new FakeClock(NOW), 3);
  s.tutorial = { done: false, step: 3 };
  s.wallet.cash = 4;
  s.venues['street-cart'] = newVenueSave();
  const w = new World(3);
  new Progress(s).apply(w);
  eq(w.state.tutorial.step, 3); deepEq(w.state.tutorial.reached, [1, 2]);
  eq(w.state.cash, 4, 'no seed cash on a return visit');
  eq(w.state.venue!.stationLevels['v1-skewers'], 1, 'first station never locked');
});

test('save: autosave every 15 s of play, at once on request (coalesced to ≤ 1 write/s), forced on leave', () => {
  const clock = new FakeClock(NOW);
  const store = new MemStore();
  const m = new SaveManager(store, clock);
  const s = m.load(1).save;
  let captures = 0;
  const a = new Autosave(m, () => { captures++; return s; });
  for (let t = 0; t < 899; t++) a.pump(t);
  eq(m.writes, 0, 'no write before 15 s of play');
  a.pump(900);
  eq(m.writes, 1);
  a.request();
  a.pump(901);
  eq(m.writes, 1, 'inside the 1 s window');
  clock.advance(1000);
  a.pump(902);
  eq(m.writes, 2, 'request written once the window opens');
  a.pump(903);
  eq(m.writes, 2, 'one request, one write');
  a.flushNow();
  eq(m.writes, 3, 'pagehide writes regardless of the window');
  eq(captures, 3);
  eq(store.ops.filter((o) => o.startsWith('set:')).length, 3);
});

test('save: an unlock writes the save through the real boot wiring order (read before write)', () => {
  const clock = new FakeClock(NOW);
  const store = new MemStore();
  const m = new SaveManager(store, clock);
  const save = m.load(2).save;
  const w = new World(2);
  const pr = new Progress(save);
  pr.apply(w);
  const a = new Autosave(m, () => pr.capture(w));
  let unlockedAt = -1;
  // play until the unlock, then one more second: a request landing inside the 1 s write window (here: right after the
  // 15 s periodic save) is written by a later pump, as the Autosave contract says
  for (let t = 0; t < 3000 && (unlockedAt < 0 || t <= unlockedAt + 61); t++) {
    w.tick(firstLoopIntent(w));
    clock.advance(1000 / 60);                              // wall time runs with play
    if (w.drainEvents().some((e) => e.type === 'PadUnlocked') && unlockedAt < 0) { a.request(); unlockedAt = t; }
    a.pump(w.tickCount);
  }
  assert(unlockedAt > 0, 'no unlock');
  eq(store.ops[0], `get:${SAVE_KEY}`);
  const saved = JSON.parse(store.m.get(SAVE_KEY) as string) as SaveV1;
  deepEq(saved.venues['street-cart']!.padsDone, ['v1-pad-table-2']);
});

test('save: a late-game save (5 venues, all pads, full staff, cards, missions) is ≤ 30 KB', () => {
  const clock = new FakeClock(NOW);
  const s = newSave(clock, 99);
  const pads = VENUE_1.layout.pads.map((p) => p.id);
  for (const base of ALL_VENUE_BASES) {
    const v = newVenueSave();
    v.stars = 5; v.starClaimedAt = [100, 900, 3000, 9000, 20000].map((x) => x + 0.123456789);
    v.padsDone = pads.map((p) => p.replace('v1', `v${base.index}`)).concat(Array.from({ length: 20 }, (_, i) => `v${base.index}-pad-decor-${i}`));
    v.padPaid = { [`v${base.index}-pad-x`]: 123456789.123 };
    for (const st of base.stations) { v.stationLevels[st] = 100; v.staff.chef[st] = { speed: 20, cook: 20 }; }
    v.staff.runner = Array.from({ length: 4 }, () => ({ speed: 20, carry: 5 }));
    v.staff.cashier = Array.from({ length: 2 }, () => ({ speed: 20, settle: 20 }));
    v.earned = 1.234567890123e18; v.autoIncomeAtLeave = 9.87654321e12;
    s.venues[base.id as VenueId] = v;
  }
  for (let i = 0; i < 60; i++) s.cards[`card-name-number-${i}`] = { level: 15, dupes: 123 };
  for (let i = 0; i < 60; i++) s.achievements[`achievement-long-name-${i}`] = { progress: 123456789.5, claimed: true };
  s.daily.missions = Array.from({ length: 6 }, (_, i) => ({ id: `daily-mission-${i}`, progress: 1234.5, claimed: false }));
  s.wallet = { cash: 1.23456789e21, gems: 123456, lifetimeCash: 9.87654321e22, lifetimeGems: 1234567 };
  s.playSec = 987654.321;
  const json = JSON.stringify(s);
  assert(json.length <= SAVE_BUDGET_BYTES, `late-game save ${json.length} bytes`);
  // and it survives its own sanitize (raw ids of venues 2–5 are not in the data yet, so only shape is compared there)
  const back = sanitize(JSON.parse(json) as Record<string, unknown>, clock);
  eq(back.venues['street-cart']!.padsDone.length, pads.length);
  eq(Object.keys(back.cards).length, 60);
});
