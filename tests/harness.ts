// Tiny test harness for `npm test` (no extra dependencies, AGENTS §1). Test files call test(); tests/run.mjs runs them.
export type TestFn = () => void | Promise<void>;
interface Registry { tests: { name: string; fn: TestFn }[] }
const g = globalThis as unknown as { __beTests?: Registry };
const reg: Registry = g.__beTests ?? (g.__beTests = { tests: [] });

export function test(name: string, fn: TestFn): void { reg.tests.push({ name, fn }); }

export class AssertionError extends Error {}
export function assert(cond: unknown, msg = 'assertion failed'): asserts cond {
  if (!cond) throw new AssertionError(msg);
}
export function eq<T>(actual: T, expected: T, msg = ''): void {
  if (!Object.is(actual, expected)) throw new AssertionError(`${msg} expected ${String(expected)}, got ${String(actual)}`.trim());
}
export function deepEq(actual: unknown, expected: unknown, msg = ''): void {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new AssertionError(`${msg} expected ${e}, got ${a}`.trim());
}
export async function throwsAsync(fn: () => Promise<unknown>, msg = 'expected a rejection'): Promise<void> {
  let threw = false;
  try { await fn(); } catch { threw = true; }
  if (!threw) throw new AssertionError(msg);
}
