// Tile grid, walkable mask and A* (ARCHITECTURE §1, §10). 8-way movement without corner cutting; deterministic
// tie-breaking so the same query always returns the same path. Paths are cached per (grid version, from, to);
// any walkability change bumps the version and drops the cache (pad unlocks place tables, T08).
import type { Vec2, VenueLayout } from '../data/types';

const WALKABLE_CHARS = new Set(['.', 'D']);
const DIRS: readonly [number, number, number][] = [
  [1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14],
];
const MAX_CACHE = 4096;

export class Grid {
  readonly w: number;
  readonly h: number;
  private blocked: Uint8Array;
  /** Bumped on every walkability change; starts at layoutVersion × 1000. */
  version: number;
  private cache = new Map<string, readonly Vec2[] | null>();
  private cacheVersion: number;
  /** A* runs that missed the cache (tests / perf logging). */
  searches = 0;

  constructor(w: number, h: number, layoutVersion = 0) {
    this.w = w; this.h = h;
    this.blocked = new Uint8Array(w * h);
    this.version = layoutVersion * 1000;
    this.cacheVersion = this.version;
  }

  static fromLayout(layout: VenueLayout): Grid {
    const g = new Grid(layout.size.w, layout.size.h, layout.version);
    for (let y = 0; y < g.h; y++) {
      const row = layout.map[y] ?? '';
      for (let x = 0; x < g.w; x++) g.blocked[y * g.w + x] = WALKABLE_CHARS.has(row[x] ?? '#') ? 0 : 1;
    }
    return g;
  }

  inBounds(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  walkable(x: number, y: number): boolean { return this.inBounds(x, y) && this.blocked[y * this.w + x] === 0; }

  setBlocked(x: number, y: number, on: boolean): void {
    if (!this.inBounds(x, y)) return;
    const i = y * this.w + x, v = on ? 1 : 0;
    if (this.blocked[i] === v) return;
    this.blocked[i] = v;
    this.version++;
  }

  /** Walkable 4-neighbours of a tile, in a fixed order (E, W, S, N). */
  walkableNeighbours(p: Vec2): Vec2[] {
    const out: Vec2[] = [];
    for (const [dx, dy] of DIRS.slice(0, 4) as [number, number, number][]) if (this.walkable(p.x + dx, p.y + dy)) out.push({ x: p.x + dx, y: p.y + dy });
    return out;
  }

  /** Shortest tile path from → to (both ends included), or null. `to` must be walkable. Cached. */
  findPath(from: Vec2, to: Vec2): readonly Vec2[] | null {
    if (this.cacheVersion !== this.version) { this.cache.clear(); this.cacheVersion = this.version; }
    const key = `${from.x},${from.y}>${to.x},${to.y}`;
    const hit = this.cache.get(key);
    if (hit !== undefined) return hit;
    const path = this.search(from, to);
    if (this.cache.size >= MAX_CACHE) this.cache.clear();
    this.cache.set(key, path);
    return path;
  }

  /** Path to the closest walkable 4-neighbour of a blocked target (a table, a station). Ties → neighbour order. */
  findPathToAdjacent(from: Vec2, target: Vec2): readonly Vec2[] | null {
    let best: readonly Vec2[] | null = null;
    for (const n of this.walkableNeighbours(target)) {
      const p = this.findPath(from, n);
      if (p && (!best || p.length < best.length)) best = p;
    }
    return best;
  }

  get cacheSize(): number { return this.cache.size; }

  private search(from: Vec2, to: Vec2): Vec2[] | null {
    if (!this.walkable(from.x, from.y) || !this.walkable(to.x, to.y)) return null;
    this.searches++;
    const n = this.w * this.h, start = from.y * this.w + from.x, goal = to.y * this.w + to.x;
    if (start === goal) return [{ x: from.x, y: from.y }];
    const g = new Float64Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const heap = new MinHeap();
    const hOf = (i: number) => {
      const dx = Math.abs((i % this.w) - to.x), dy = Math.abs(Math.floor(i / this.w) - to.y);
      return 10 * (dx + dy) - 6 * Math.min(dx, dy); // octile
    };
    g[start] = 0;
    heap.push(hOf(start), hOf(start), start);
    while (heap.size) {
      const cur = heap.pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % this.w, cy = (cur - cx) / this.w;
      for (const [dx, dy, cost] of DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (!this.walkable(nx, ny)) continue;
        if (dx !== 0 && dy !== 0 && (!this.walkable(cx + dx, cy) || !this.walkable(cx, cy + dy))) continue; // no corner cutting
        const ni = ny * this.w + nx;
        const ng = (g[cur] as number) + cost;
        if (ng < (g[ni] as number)) {
          g[ni] = ng; came[ni] = cur;
          const h = hOf(ni);
          heap.push(ng + h, h, ni);
        }
      }
    }
    if (came[goal] === -1) return null;
    const path: Vec2[] = [];
    for (let i = goal; i !== -1; i = came[i] as number) { path.push({ x: i % this.w, y: Math.floor(i / this.w) }); if (i === start) break; }
    return path.reverse();
  }
}

/** Binary min-heap on (f, h, insertion order) for deterministic A*. */
class MinHeap {
  private f: number[] = []; private h: number[] = []; private s: number[] = []; private v: number[] = [];
  private seq = 0;
  get size(): number { return this.v.length; }
  push(f: number, h: number, v: number): void {
    this.f.push(f); this.h.push(h); this.s.push(this.seq++); this.v.push(v);
    let i = this.v.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (!this.less(i, p)) break; this.swap(i, p); i = p; }
  }
  pop(): number {
    const top = this.v[0] as number, last = this.v.length - 1;
    this.swap(0, last);
    this.f.pop(); this.h.pop(); this.s.pop(); this.v.pop();
    let i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1;
      let m = i;
      if (l < this.v.length && this.less(l, m)) m = l;
      if (r < this.v.length && this.less(r, m)) m = r;
      if (m === i) break;
      this.swap(i, m); i = m;
    }
    return top;
  }
  private less(a: number, b: number): boolean {
    const fa = this.f[a] as number, fb = this.f[b] as number;
    if (fa !== fb) return fa < fb;
    const ha = this.h[a] as number, hb = this.h[b] as number;
    if (ha !== hb) return ha < hb;
    return (this.s[a] as number) < (this.s[b] as number);
  }
  private swap(a: number, b: number): void {
    for (const arr of [this.f, this.h, this.s, this.v]) { const t = arr[a] as number; arr[a] = arr[b] as number; arr[b] = t; }
  }
}
