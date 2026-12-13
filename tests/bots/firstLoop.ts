// A scripted "good path" player for the first loop (cook at the grill → serve → collect), used by unit tests and
// mirrored by e2e E02. Pure test helper: steers with MoveIntents only, exactly like a human would.
import { VENUE_1 } from '../../src/data/venues';
import { makeIntent, type MoveIntent } from '../../src/sim/input';
import type { World } from '../../src/sim/World';

const GRILL_SPOT = { x: 4.5, y: 3.3 };

/** Walk toward (tx, ty): along the grid path to its tile (around tables), then straight to the exact spot. */
export function steer(w: World, tx: number, ty: number, stopAt = 0.15): MoveIntent {
  const p = w.state.player!;
  const from = { x: Math.floor(p.x), y: Math.floor(p.y) }, to = { x: Math.floor(tx), y: Math.floor(ty) };
  const path = w.grid && (from.x !== to.x || from.y !== to.y) ? w.grid.findPath(from, to) : null;
  let gx = tx, gy = ty;
  if (path && path.length > 1) { const n = path[1]!; gx = n.x + 0.5; gy = n.y + 0.5; }
  const dx = gx - p.x, dy = gy - p.y, d = Math.hypot(dx, dy);
  if (gx === tx && gy === ty && d <= stopAt) return makeIntent(0, 0);
  return d < 1e-6 ? makeIntent(0, 0) : makeIntent(dx / d, dy / d);
}

/**
 * Intent for this tick: collect any cash, else buy the first affordable pad (stand on it), else serve a waiting
 * customer whose dish we carry, else work the grill.
 */
export function firstLoopIntent(w: World): MoveIntent {
  const v = w.state.venue!, p = w.state.player!;
  const buyable = () => w.availablePads().find((pad) => w.state.cash + (v.padPaid[pad.id] ?? 0) >= pad.cost * VENUE_1.costMult - 1e-6);
  for (const t of v.tables) {
    if (t.cash <= 0) continue;
    const td = VENUE_1.layout.tables.find((x) => x.id === t.id)!;
    return steer(w, td.pos.x + 0.5, td.pos.y - 0.4); // just above the table, inside the interact radius
  }
  const pad = v.tables.some((t) => t.cash > 0) ? undefined : buyable();
  if (pad) return steer(w, pad.pos.x + 0.5, pad.pos.y + 0.5, 0.2);
  for (const c of w.state.customers) {
    if (c.phase === 'waiting' && c.order && p.carry.includes(c.order)) {
      const td = VENUE_1.layout.tables.find((x) => x.id === c.table)!;
      return steer(w, td.pos.x + 0.5, td.pos.y - 0.4); // just above the table, inside the interact radius
    }
  }
  return steer(w, GRILL_SPOT.x, GRILL_SPOT.y);
}
