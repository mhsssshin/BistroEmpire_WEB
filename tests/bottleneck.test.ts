// T12 Bottleneck Hint: crafted Venue 1 setups (player idle in a corner, staff do the work) must name the stage that
// is actually short, and the hint can change at most once per 2 s. Arrivals every 2 s (a crowded venue) so every
// stage is under load and the short one shows.
import { VENUE_1 } from '../src/data/venues';
import { evaluateBottleneck, HINT_EVERY_TICKS, type HintKind } from '../src/sim/systems/Bottleneck';
import { NO_INTENT } from '../src/sim/input';
import { World } from '../src/sim/World';
import { staffedWorld, type StaffSetup } from './bots/staffed';
import { assert as ok, eq, test } from './harness';

/** Run `sec` sim-seconds and report which hint was showing for how many evaluations, plus every change time. */
function run(seed: number, s: StaffSetup, sec: number): { share: Partial<Record<HintKind | 'none', number>>; top: string; changes: number[] } {
  const w = staffedWorld(seed, s);
  const share: Partial<Record<HintKind | 'none', number>> = {};
  const changes: number[] = [];
  for (let i = 0; i < sec * 60; i++) {
    w.tick(NO_INTENT);
    for (const e of w.drainEvents()) if (e.type === 'Bottleneck') changes.push(w.state.tick);
    if (w.state.tick > 60 * 60 && w.state.tick % HINT_EVERY_TICKS === 1) {
      const k = w.state.hint?.kind ?? 'none';
      share[k] = (share[k] ?? 0) + 1;
    }
  }
  const top = Object.entries(share).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0] ?? 'none';
  return { share, top, changes };
}

const CASES: [string, StaffSetup, HintKind][] = [
  ['no chef → Kitchen busy', { chefs: 0, runners: 6, cashiers: 3 }, 'kitchen'],
  ['1 runner, many tables → Waiting for food', { chefs: 4, runners: 1, cashiers: 3 }, 'food'],
  ['no cashier, many dirty tables → Tables to clear', { chefs: 4, runners: 6, cashiers: 0 }, 'tables'],
  ['all tables full → Need more tables', { chefs: 4, runners: 6, cashiers: 3, tables: 1, levels: { speed: 10, carry: 4, cook: 10, settle: 10 } }, 'seats'],
];

for (const [name, setup, want] of CASES) {
  test(`crafted: ${name}`, () => {
    for (const seed of [1, 2, 3]) {
      const r = run(seed, { ...setup, intervalSec: 2 }, 240);
      eq(r.top, want, `seed ${seed} shares ${JSON.stringify(r.share)}`);
    }
  });
}

test('hint never changes more than once per 2 s (and only on the 120-tick beat)', () => {
  for (const [, setup] of CASES) {
    const r = run(7, { ...setup, intervalSec: 2 }, 300);
    for (let i = 1; i < r.changes.length; i++) ok(r.changes[i]! - r.changes[i - 1]! >= HINT_EVERY_TICKS, `changes ${r.changes.slice(0, 12)}`);
    for (const t of r.changes) eq((t - 1) % HINT_EVERY_TICKS, 0, `change at tick ${t}`);
  }
});

test('no hint while the onboarding arrows run, none when nothing is stuck', () => {
  const w = new World(3); w.loadVenue(VENUE_1);
  for (let i = 0; i < 60 * 60; i++) w.tick(NO_INTENT);
  eq(w.state.hint, null);
  ok(!w.drainEvents().some((e) => e.type === 'Bottleneck'), 'Bottleneck event during the tutorial');
  const idle = staffedWorld(4, { chefs: 4, runners: 6, cashiers: 3 });
  const v = idle.state.venue!;
  eq(evaluateBottleneck({ def: VENUE_1, customers: [], tables: v.tables, stations: idle.state.stations,
    stationLevels: v.stationLevels, carried: () => 0, availablePads: [] }), null);
});

test('seats: "Need more tables" only while a table pad is left to buy (T22)', () => {
  const r = run(1, { chefs: 4, runners: 6, cashiers: 3, tables: 6, intervalSec: 1, levels: { speed: 10, carry: 4, cook: 10, settle: 10 } }, 240);
  eq(r.share.seats ?? 0, 0, `all six tables open: ${JSON.stringify(r.share)}`);
});
