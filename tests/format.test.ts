import { test, eq } from './harness';
import { formatCash, formatNumber } from '../src/ui/format';

// T08 card: 999 → 999, 1,234 → 1.23K, 1e15 → 1.00Qa, 1e21 → 1.00e21 (three significant digits, zeros kept).
test('format: K/M/B/T/Qa/Qi boundaries, truncation, exponent beyond Qi', () => {
  const cases: [number, string][] = [
    [0, '0'], [7, '7'], [2.5, '2.5'], [999, '999'], [1000, '1.00K'], [1234, '1.23K'], [12345, '12.3K'], [999999, '999K'],
    [1e6, '1.00M'], [45.67e6, '45.6M'], [1e9, '1.00B'], [1e12, '1.00T'], [1e15, '1.00Qa'], [1e18, '1.00Qi'],
    [999.9e18, '999Qi'], [1e21, '1.00e21'], [1.234e21, '1.23e21'], [-1500, '-1.50K'], [NaN, '0'], [Infinity, '0'],
    [-Infinity, '0'], [1e308 * 10, '0'],
  ];
  for (const [n, s] of cases) eq(formatNumber(n), s, String(n));
  eq(formatCash(30), '$30');
  // no NaN, undefined or Infinity text for any magnitude
  for (let e = -3; e <= 40; e += 0.37) {
    const s = formatNumber(10 ** e);
    if (/NaN|Infinity|undefined/.test(s)) throw new Error(`10^${e} → ${s}`);
  }
});
