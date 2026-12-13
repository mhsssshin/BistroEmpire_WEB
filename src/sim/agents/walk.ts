// Tile-path following for agents (customers now, staff in T11). Agents walk tile centre to tile centre at a fixed
// speed per tick; the path is part of the hashed state so replays match. If the grid changed under a path (a table
// was placed), the agent re-plans to the same goal.
import type { Vec2 } from '../../data/types';
import type { Grid } from '../grid';

export interface Walker {
  x: number;
  y: number;
  /** Remaining tiles to visit, next first. */
  path: Vec2[];
  /** Final tile of the current walk (re-planning target). */
  goal: Vec2 | null;
  face: 1 | -1;
}

export const tileOf = (w: { x: number; y: number }): Vec2 => ({ x: Math.floor(w.x), y: Math.floor(w.y) });

/** Plan a path to `goal` (tiles). Returns false when unreachable (the walker then stays put). */
export function walkTo(w: Walker, goal: Vec2, grid: Grid): boolean {
  w.goal = { x: goal.x, y: goal.y };
  const from = tileOf(w);
  if (from.x === goal.x && from.y === goal.y) { w.path = [{ x: goal.x, y: goal.y }]; return true; }
  const p = grid.findPath(from, goal);
  if (!p) { w.path = []; return false; }
  w.path = p.slice(1).map((t) => ({ x: t.x, y: t.y }));
  return true;
}

/** Advance one tick of `step` tiles. Returns true when the walker is standing on its goal (path done). */
export function walkStep(w: Walker, step: number, grid: Grid): boolean {
  let left = step;
  while (left > 0 && w.path.length > 0) {
    const n = w.path[0] as Vec2;
    if (!grid.walkable(n.x, n.y) && w.goal) {
      // the world changed under the path: re-plan once from here
      if (!walkTo(w, w.goal, grid)) return false;
      continue;
    }
    const tx = n.x + 0.5, ty = n.y + 0.5;
    const dx = tx - w.x, dy = ty - w.y, d = Math.hypot(dx, dy);
    if (dx > 1e-9) w.face = 1; else if (dx < -1e-9) w.face = -1;
    if (d <= left) { w.x = tx; w.y = ty; left -= d; w.path.shift(); }
    else { w.x += (dx / d) * left; w.y += (dy / d) * left; left = 0; }
  }
  return w.path.length === 0;
}
