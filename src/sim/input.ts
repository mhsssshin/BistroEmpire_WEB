// Player input as the sim sees it (ARCHITECTURE §6, §9). One MoveIntent per tick, normalized to magnitude ≤ 1 and
// quantized to 1/1024 so a recorded log replays bit-for-bit. The InputLog stores only the ticks where the intent
// changed (run-length), which keeps a long session small.

export interface MoveIntent { x: number; y: number }

export const NO_INTENT: Readonly<MoveIntent> = Object.freeze({ x: 0, y: 0 });
const Q = 1024;

/** Clamp to the unit disc and quantize; -0 becomes 0 so hashes stay stable. */
export function makeIntent(x: number, y: number): MoveIntent {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: 0, y: 0 };
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  const qx = Math.round(x * Q) / Q, qy = Math.round(y * Q) / Q;
  return { x: qx === 0 ? 0 : qx, y: qy === 0 ? 0 : qy };
}

export function sameIntent(a: MoveIntent, b: MoveIntent): boolean { return a.x === b.x && a.y === b.y; }

/** [tick, x, y]: from this tick on the intent is (x, y). */
export type IntentEntry = [number, number, number];

export class InputLog {
  readonly entries: IntentEntry[] = [];

  /** Record the intent used at `tick` (ticks must be pushed in increasing order). */
  push(tick: number, i: MoveIntent): void {
    const last = this.entries[this.entries.length - 1];
    if (last && last[1] === i.x && last[2] === i.y) return;
    if (!last && i.x === 0 && i.y === 0) return;
    this.entries.push([tick, i.x, i.y]);
  }

  /** Intent in effect at `tick`. Binary search: replays call this every tick. */
  at(tick: number): MoveIntent {
    const e = this.entries;
    let lo = 0, hi = e.length - 1, found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if ((e[mid] as IntentEntry)[0] <= tick) { found = mid; lo = mid + 1; } else hi = mid - 1;
    }
    const f = found >= 0 ? e[found] : undefined;
    return f ? { x: f[1], y: f[2] } : { x: 0, y: 0 };
  }

  static from(entries: IntentEntry[]): InputLog {
    const log = new InputLog();
    for (const [t, x, y] of entries) log.entries.push([t, x, y]);
    return log;
  }
}
