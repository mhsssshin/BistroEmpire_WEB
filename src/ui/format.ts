// Number formatting for cash/gems (PRD §3.1): 999, 1.23K, 45.6M, … Qi, then 1.23e21.
const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const neg = n < 0;
  let v = Math.abs(n);
  if (v < 1000) return (neg ? '-' : '') + (Number.isInteger(v) ? String(v) : v < 10 ? v.toFixed(1).replace(/\.0$/, '') : String(Math.floor(v)));
  let u = 0;
  while (v >= 1000 && u < UNITS.length - 1) { v /= 1000; u++; }
  if (v >= 1000) return (neg ? '-' : '') + Math.abs(n).toExponential(2).replace('e+', 'e');
  // 3 significant digits, truncated (never round up into the next unit: 999.99K stays 999K)
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  const p = 10 ** digits;
  const s = (Math.floor(v * p) / p).toFixed(digits).replace(/\.?0+$/, '');
  return (neg ? '-' : '') + s + UNITS[u];
}

export const formatCash = (n: number): string => '$' + formatNumber(n);
