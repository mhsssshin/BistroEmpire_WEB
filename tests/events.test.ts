// T13 rush scheduler: tick-based timing (first after 240 s, then every 180 s), waits for onboarding, seeded kind.
import { Rng } from '../src/core/Rng';
import type { SimEvent } from '../src/sim/events';
import { freshRush, stepRush } from '../src/sim/systems/Events';
import { eq, assert, test } from './harness';

function runRush(totalSec: number, allowedFrom = 0): SimEvent[] {
  const r = freshRush(), rng = new Rng(9), out: SimEvent[] = [];
  for (let t = 0; t < totalSec * 60; t++) stepRush(r, t, t >= allowedFrom * 60, rng, (e) => out.push(e));
  return out;
}

test('rush: none before 240 s, then every 180 s for 30 s', () => {
  const starts: number[] = [], ends: number[] = [];
  const r = freshRush(), rng = new Rng(9);
  for (let t = 0; t < 900 * 60; t++) stepRush(r, t, true, rng, (e) => {
    if (e.type === 'RushStarted') starts.push(t); if (e.type === 'RushEnded') ends.push(t);
  });
  eq(starts.join(), [240, 420, 600, 780].map((s) => s * 60).join());
  eq(ends.join(), [270, 450, 630, 810].map((s) => s * 60).join());
});

test('rush: waits for onboarding, never before 240 s', () => {
  const ev = runRush(600, 300);
  const first = ev.find((e) => e.type === 'RushStarted');
  assert(first, 'no rush');
  const r = freshRush(), rng = new Rng(9);
  let at = -1;
  for (let t = 0; t < 600 * 60 && at < 0; t++) stepRush(r, t, t >= 300 * 60, rng, (e) => { if (e.type === 'RushStarted') at = t; });
  eq(at, 300 * 60);
});
