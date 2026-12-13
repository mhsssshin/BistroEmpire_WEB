// Seeded PRNG (AGENTS §2): mulberry32. The only randomness the game uses; serializable for saves and replays.
// fork(label) derives an independent stream from this generator's seed and a label, so adding draws to one system
// never shifts another system's sequence.

/** FNV-1a 32-bit hash of a string. */
export function hashString(s: string, h = 0x811c9dc5): number {
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export class Rng {
  private s: number;
  readonly seed: number;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.s = this.seed;
  }

  /** Uniform float in [0, 1). */
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [0, n). */
  int(n: number): number { return Math.floor(this.next() * n); }

  /** Float in [lo, hi). */
  range(lo: number, hi: number): number { return lo + (hi - lo) * this.next(); }

  /** True with probability p. */
  chance(p: number): boolean { return this.next() < p; }

  /** Picks one element (undefined only for an empty array). */
  pick<T>(arr: readonly T[]): T | undefined { return arr[this.int(arr.length)]; }

  /** Independent child stream; depends only on (seed, label), never on how many draws happened. */
  fork(label: string): Rng { return new Rng(hashString(label, this.seed ^ 0x9e3779b9)); }

  /** Internal state for saves / determinism snapshots. */
  get state(): number { return this.s; }
  set state(v: number) { this.s = v >>> 0; }
}
