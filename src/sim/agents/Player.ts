// Body collision for walking agents (PRD v2: there is no player character any more; this file keeps the shared
// square-body check). Positions are in tiles (tile (x, y) spans [x, x+1) × [y, y+1)).
import { balance } from '../../data/balance';
import type { Grid } from '../grid';

const EPS = 1e-4;

/** True when the body square centred on (x, y) touches only walkable tiles. */
export function fits(grid: Grid, x: number, y: number, r: number = balance.agent.radius): boolean {
  const x0 = Math.floor(x - r), x1 = Math.floor(x + r - EPS);
  const y0 = Math.floor(y - r), y1 = Math.floor(y + r - EPS);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (!grid.walkable(tx, ty)) return false;
  return true;
}
