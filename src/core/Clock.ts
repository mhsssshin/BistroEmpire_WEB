// Wall clock, injected (AGENTS §2). Used only by app-level code (offline earnings, daily reset, crate timers); the
// sim never reads it and only ever receives plain numbers derived from it.
export interface Clock {
  /** Epoch milliseconds. */
  now(): number;
  /** Local calendar date 'YYYY-MM-DD' (daily reset at local midnight). */
  today(): string;
}

export function localDate(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => (n < 10 ? '0' : '') + n;
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export class SystemClock implements Clock {
  now(): number { return Date.now(); }
  today(): string { return localDate(this.now()); }
}

/** Test clock: starts at a fixed epoch ms and only moves when told to (?clock=, unit tests, e2e). */
export class FakeClock implements Clock {
  constructor(private ms: number) {}
  now(): number { return this.ms; }
  today(): string { return localDate(this.ms); }
  set(ms: number): void { this.ms = ms; }
  advance(ms: number): void { this.ms += ms; }
}

/** Parses a ?clock= value: epoch ms or an ISO date/time. Returns null when unusable. */
export function parseClockFlag(v: string | null | undefined): number | null {
  if (!v) return null;
  if (/^\d{9,}$/.test(v)) return Number(v);
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}
