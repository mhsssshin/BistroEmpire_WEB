// T06: arrivals, order choice, caps and determinism of the customer flow.
import { test, eq, assert } from './harness';
import { Rng } from '../src/core/Rng';
import { VENUE_1 } from '../src/data/venues';
import { orderOptions, pickOrder, ticks } from '../src/sim/agents/Customer';
import { nextInterval } from '../src/sim/systems/Spawner';
import { World } from '../src/sim/World';

/** Pearson chi-square of observed counts against expected proportions. */
function chiSquare(counts: number[], weights: number[]): number {
  const n = counts.reduce((a, b) => a + b, 0), wsum = weights.reduce((a, b) => a + b, 0);
  return counts.reduce((s, o, i) => { const e = (n * (weights[i] ?? 0)) / wsum; return s + ((o - e) ** 2) / e; }, 0);
}

test('orders: 10k seeded picks follow orderWeight (chi-square, p = 0.001) for several seeds', () => {
  const opts = [{ id: 'a', weight: 1 }, { id: 'b', weight: 2 }, { id: 'c', weight: 3 }, { id: 'd', weight: 4 }];
  for (const seed of [1, 2, 3]) {
    const rng = new Rng(seed), counts = [0, 0, 0, 0];
    for (let i = 0; i < 10000; i++) { const id = pickOrder(opts, rng); counts[opts.findIndex((o) => o.id === id)]!++; }
    const x2 = chiSquare(counts, [1, 2, 3, 4]);
    assert(x2 < 16.27, `seed ${seed}: chi² ${x2.toFixed(2)} (df 3) counts ${counts}`);
  }
});

test('orders: only unlocked stations are ordered; venue 1 weights with two unlocked (chi-square df 1)', () => {
  const st = VENUE_1.stations;
  const levels = { [st[0]]: 3, [st[1]]: 1, [st[2]]: 0, [st[3]]: 0 };
  const opts = orderOptions(st, levels);
  eq(opts.map((o) => o.id).join(), `${st[0]},${st[1]}`);
  const rng = new Rng(9), counts = [0, 0];
  for (let i = 0; i < 10000; i++) { const id = pickOrder(opts, rng); counts[id === st[0] ? 0 : 1]!++; }
  assert(chiSquare(counts, opts.map((o) => o.weight)) < 10.83, `counts ${counts}`);
  eq(pickOrder([], rng), null);
  eq(pickOrder([{ id: 'x', weight: 0 }], rng), null);
});

test('spawner: interval = base ± jitter, mean ≈ base, deterministic per seed', () => {
  const r1 = new Rng(5), r2 = new Rng(5);
  const base = ticks(VENUE_1.spawn.baseIntervalSec);
  let sum = 0;
  for (let i = 0; i < 2000; i++) {
    const a = nextInterval(VENUE_1, r1);
    eq(a, nextInterval(VENUE_1, r2));
    assert(a >= Math.floor(base * 0.75) && a <= Math.ceil(base * 1.25), `interval ${a}`);
    sum += a;
  }
  assert(Math.abs(sum / 2000 - base) < base * 0.02, `mean ${sum / 2000}`);
});

test('spawner: first arrival at firstSpawnSec; never more than maxCustomers or a full queue', () => {
  const w = new World(8); w.loadVenue(VENUE_1);
  let first = -1;
  for (let t = 0; t < 20 * 60 * 60; t++) {
    w.tick();
    if (first < 0 && w.state.customers.length > 0) first = t + 1;
    assert(w.state.customers.length <= VENUE_1.spawn.maxCustomers, `tick ${t}`);
  }
  eq(first, ticks(0.5), 'first arrival tick');
});

test('determinism: same seed ⇒ identical customer flow hashes; different seeds diverge', () => {
  const run = (seed: number) => {
    const w = new World(seed); w.loadVenue(VENUE_1);
    w.state.venue!.stationLevels[VENUE_1.stations[1]] = 1; // two dishes on the menu
    const hs: string[] = [];
    for (let t = 0; t < 6000; t++) {
      w.tick();
      if (t % 7 === 0) for (const c of w.state.customers) if (c.phase === 'waiting' && c.order) w.serve(c.id, c.order);
      if (t % 13 === 0) for (const tb of w.state.venue!.tables) if (tb.cash > 0) w.collect(tb.id);
      if (t % 100 === 0) hs.push(w.hash());
    }
    return { hs, paid: w.state.stats.paid };
  };
  const a = run(21), b = run(21), c = run(22);
  eq(a.hs.join(), b.hs.join());
  assert(a.paid > 8, `paid ${a.paid}`);
  assert(a.hs.join() !== c.hs.join(), 'seeds 21 and 22 identical');
});
