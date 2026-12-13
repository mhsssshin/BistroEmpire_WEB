// T14 juice: one shared pool capped at balance.perf.maxParticles (AGENTS §4), even under rush-level event floods;
// the overshoot spring pops past 1 and settles at 1.
import { balance } from '../src/data/balance';
import type { SimEvent } from '../src/sim/events';
import { Juice, overshoot } from '../src/ui/Juice';
import { assert, eq, test } from './harness';

test('particle cap holds under a flood of cash, tips, stars and steam', () => {
  const j = new Juice();
  const ev: SimEvent[] = [];
  for (let i = 0; i < 400; i++) {
    ev.push({ type: 'CashCollected', table: 't', amount: 10, x: 3, y: 4 });
    ev.push({ type: 'CustomerPaid', id: i, table: 't', price: 10, tip: 2 });
  }
  for (let f = 0; f < 600; f++) {
    j.onEvents(ev.slice((f * 7) % 700, (f * 7) % 700 + 20), () => ({ x: 100, y: 100 }));
    j.burst('star', 50, 50, 12);
    for (let s = 0; s < 4; s++) j.steam(200, 64, 1);
    j.label(10, 10, '+$1', '#fff', true);
    j.step(1 / 60);
    assert(j.live <= balance.perf.maxParticles, `live ${j.live}`);
  }
  eq(j.peak, balance.perf.maxParticles);
  for (let f = 0; f < 200; f++) j.step(1 / 60);
  eq(j.live, 0);
});

test('overshoot spring: starts at 0, overshoots, ends at 1', () => {
  assert(Math.abs(overshoot(0)) < 1e-12, `start ${overshoot(0)}`);
  assert(overshoot(0.7) > 1, 'no overshoot');
  eq(overshoot(1), 1);
});
