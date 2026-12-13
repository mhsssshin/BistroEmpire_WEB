import { test, assert, eq } from './harness';
import { checkTree, checkSource } from '../scripts/purity_lib.mjs';

const BAD = 'tests/fixtures/purity/bad/src';
const GOOD = 'tests/fixtures/purity/good/src';

test('purity: the real src/sim and src/data trees are clean', () => {
  const p = checkTree();
  eq(p.length, 0, p.join('; '));
});

test('purity: good fixture passes (comments may mention forbidden names, Rng type import allowed)', () => {
  const p = checkTree([`${GOOD}/sim`, `${GOOD}/data`]);
  eq(p.length, 0, p.join('; '));
});

test('purity: bad fixture fails on every forbidden import and global', () => {
  const p = checkTree([`${BAD}/sim`, `${BAD}/data`]).join('\n');
  for (const want of ['ui/Renderer', 'Math.random', 'Date.now', 'window', "package 'some-package'", 'localStorage', 'performance.now']) {
    assert(p.includes(want), `missing violation for ${want}:\n${p}`);
  }
});

test('purity: string literals and dynamic imports are checked too', () => {
  const p = checkSource('src/sim/x.ts', "const m = import('../app/AppStateMachine');\nconst t = setTimeout(() => 0, 1);");
  assert(p.some((s) => s.includes('outside sim/data')), p.join(';'));
  assert(p.some((s) => s.includes('timer')), p.join(';'));
});
