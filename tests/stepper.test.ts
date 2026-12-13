import { test, eq, assert } from './harness';
import { FixedStepper, MAX_STEPS_PER_FRAME, secToTicks } from '../src/core/FixedStepper';
import { Rng } from '../src/core/Rng';
import { VENUE_1 } from '../src/data/venues';
import { World } from '../src/sim/World';

/** Venue 1 world: customers, spawner and orders all draw from the seeded streams. */
const venueWorld = (seed: number): World => { const w = new World(seed); w.loadVenue(VENUE_1); return w; };

/** Feed frames into a stepper and a world; return [ticks, hash]. */
function run(frames: number[]): [number, string] {
  const s = new FixedStepper();
  const w = venueWorld(7);
  for (const dt of frames) { const n = s.accumulate(dt); for (let i = 0; i < n; i++) w.tick(); }
  return [s.ticks, w.hash()];
}
const fixed = (hz: number, sec: number) => Array.from({ length: Math.round(hz * sec) }, () => 1 / hz);

test('stepper: 10 s split as 30/60/144/165/240 Hz frames gives exactly 600 ticks and the same world hash', () => {
  const [base, baseHash] = run(fixed(60, 10));
  eq(base, 600, '60 Hz');
  for (const hz of [30, 144, 165, 240]) {
    const [t, h] = run(fixed(hz, 10));
    eq(t, 600, `${hz} Hz ticks`);
    eq(h, baseHash, `${hz} Hz hash`);
  }
});

test('stepper: random 50–200 Hz jitter (seeded) gives floor(total*60) ticks and the reference hash', () => {
  for (const seed of [1, 2, 3, 99]) {
    const r = new Rng(seed);
    const frames: number[] = [];
    let total = 0;
    while (total < 20) { const dt = 1 / r.range(50, 200); frames.push(dt); total += dt; }
    const [t, h] = run(frames);
    const expected = Math.floor(total * 60 + 1e-6);
    assert(Math.abs(t - expected) <= 1, `seed ${seed}: ${t} vs ${expected}`);
    const ref = venueWorld(7); for (let i = 0; i < t; i++) ref.tick();
    eq(h, ref.hash(), `seed ${seed} hash`);
  }
});

test('stepper: same total time in different chunkings gives identical ticks (1 s as 1, 7, 13, 1000 chunks)', () => {
  for (const chunks of [4, 7, 13, 1000]) eq(run(Array.from({ length: chunks }, () => 1 / chunks))[0], 60, `${chunks} chunks`);
});

test('stepper: a 0.3 s hitch is capped at 15 steps; no backlog carried to the next frame', () => {
  const s = new FixedStepper();
  eq(s.accumulate(0.3), MAX_STEPS_PER_FRAME, 'hitch');
  eq(s.clipped, 1, 'clipped');
  eq(s.accumulate(1 / 60), 1, 'next frame');
  eq(s.accumulate(5), 15, 'tab return');
});

test('stepper: zero, negative and NaN dt produce no steps; alpha stays in [0,1)', () => {
  const s = new FixedStepper();
  eq(s.accumulate(0), 0); eq(s.accumulate(-1), 0); eq(s.accumulate(NaN), 0);
  s.accumulate(1 / 120);
  assert(s.alpha > 0.49 && s.alpha < 0.51, `alpha ${s.alpha}`);
  s.accumulate(1 / 120);
  assert(s.alpha >= 0 && s.alpha < 1e-6, `alpha ${s.alpha}`);
});

test('secToTicks rounds to whole ticks', () => {
  eq(secToTicks(1), 60); eq(secToTicks(0.5), 30); eq(secToTicks(1 / 60), 1); eq(secToTicks(2.509), 151);
});

test('world: same seed ⇒ same hash; different seed ⇒ different hash', () => {
  const a = venueWorld(5), b = venueWorld(5), c = venueWorld(6);
  for (let i = 0; i < 900; i++) { a.tick(); b.tick(); c.tick(); }
  eq(a.hash(), b.hash());
  assert(a.hash() !== c.hash(), 'seeds 5 and 6 collide');
});
