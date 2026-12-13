import { test, eq } from './harness';
import { formatCash, formatNumber } from '../src/ui/format';

test('format: K/M/B/T/Qa/Qi boundaries, truncation, exponent beyond Qi', () => {
  const cases: [number, string][] = [
    [0, '0'], [7, '7'], [2.5, '2.5'], [999, '999'], [1000, '1K'], [1234, '1.23K'], [12345, '12.3K'], [999999, '999K'],
    [1e6, '1M'], [45.67e6, '45.6M'], [1e9, '1B'], [1e12, '1T'], [1e15, '1Qa'], [1e18, '1Qi'], [999.9e18, '999Qi'],
    [1.234e21, '1.23e21'], [-1500, '-1.5K'], [NaN, '0'], [Infinity, '0'],
  ];
  for (const [n, s] of cases) eq(formatNumber(n), s, String(n));
  eq(formatCash(30), '$30');
});
