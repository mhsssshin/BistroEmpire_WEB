// Number formatting for cash/gems (PRD §3.1, T08 card): 999, 1.23K, 1.00Qa, … Qi, then 1.00e21. Above 1,000 always
// three significant digits (trailing zeros kept, so the HUD width stays steady); NaN/Infinity never reach the screen.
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
  const s = (Math.floor(v * p) / p).toFixed(digits);
  return (neg ? '-' : '') + s + UNITS[u];
}

export const formatCash = (n: number): string => '$' + formatNumber(n);

/** Play time for the Star Review: 0:42, 12:05, 1:02:09. */
export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return (h > 0 ? `${h}:` : '') + `${mm}:${String(r).padStart(2, '0')}`;
}
