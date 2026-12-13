import { test, eq, assert, deepEq } from './harness';
import { Rng, hashString } from '../src/core/Rng';
import { hashState } from '../src/sim/hash';

test('rng: mulberry32 seed 1 matches the reference sequence', () => {
  const r = new Rng(1);
  // Reference values of the canonical mulberry32 (seed 1).
  eq(r.next(), 0.6270739405881613, 'first');
  const seq = Array.from({ length: 4 }, () => r.next());
  deepEq(seq, GOLDEN_SEED1_NEXT4, 'next four');
});
// pinned from the implementation after checking the first value against the published reference
const GOLDEN_SEED1_NEXT4 = [0.002735721180215478, 0.5274470399599522, 0.9810509674716741, 0.9683778982143849];

test('rng: values stay in [0,1), int() in range, distribution roughly uniform', () => {
  const r = new Rng(123);
  const buckets = new Array(10).fill(0);
  for (let i = 0; i < 100000; i++) { const v = r.next(); assert(v >= 0 && v < 1, `out of range ${v}`); buckets[Math.floor(v * 10)]++; }
  for (const b of buckets) assert(Math.abs(b - 10000) < 500, `bucket ${b}`);
  for (let i = 0; i < 1000; i++) { const n = r.int(7); assert(Number.isInteger(n) && n >= 0 && n < 7, `int ${n}`); }
});

test('rng: fork is independent of parent draws and label-specific', () => {
  const a = new Rng(42), b = new Rng(42);
  for (let i = 0; i < 100; i++) b.next();          // parent b advanced, a not
  const fa = a.fork('spawner'), fb = b.fork('spawner');
  for (let i = 0; i < 20; i++) eq(fa.next(), fb.next(), `draw ${i}`);
  const x = new Rng(42).fork('spawner').next(), y = new Rng(42).fork('cards').next(), z = new Rng(43).fork('spawner').next();
  assert(x !== y && x !== z, 'fork streams collide');
  // drawing from a child never moves the parent
  const p = new Rng(9), q = new Rng(9);
  const c = p.fork('c'); for (let i = 0; i < 50; i++) c.next();
  eq(p.next(), q.next(), 'parent moved by child');
});

test('rng: state round-trips (save/load continues the same sequence)', () => {
  const r = new Rng(77);
  for (let i = 0; i < 10; i++) r.next();
  const saved = r.state;
  const expect = [r.next(), r.next(), r.next()];
  const s = new Rng(0); s.state = saved;
  deepEq([s.next(), s.next(), s.next()], expect);
});

test('hash: stable under key order, distinguishes values, folds -0', () => {
  eq(hashState({ a: 1, b: [1, 2, { c: 'x' }] }), hashState({ b: [1, 2, { c: 'x' }], a: 1 }));
  assert(hashState({ a: 1 }) !== hashState({ a: 2 }), 'value change');
  assert(hashState(['1']) !== hashState([1]), 'string vs number');
  eq(hashState({ v: -0 }), hashState({ v: 0 }));
  eq(hashString('abc'), hashString('abc'));
});
