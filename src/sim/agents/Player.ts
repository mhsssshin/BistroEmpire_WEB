// The owner the player walks around (PRD §2.3, ARCHITECTURE §4.6). Movement here; auto-interactions in Interact.ts.
// Positions are in tiles (tile (x, y) spans [x, x+1) × [y, y+1)); the body is a square of half-size `radius`.
// Movement resolves x then y separately, so pushing diagonally into a wall slides along it.
import { balance } from '../../data/balance';
import type { Vec2 } from '../../data/types';
import type { Grid } from '../grid';
import type { MoveIntent } from '../input';

export interface PlayerState {
  x: number;
  y: number;
  /** Last horizontal facing: 1 right, -1 left (render only, but kept in state so replays draw the same). */
  face: 1 | -1;
  /** Ticks spent moving in the current stride (walk animation); 0 when standing. */
  walk: number;
  /** Carried dishes (station ids), oldest first; at most balance.player.carryCap. */
  carry: string[];
}

const EPS = 1e-4;

export function spawnPlayer(tile: Vec2): PlayerState {
  return { x: tile.x + 0.5, y: tile.y + 0.5, face: 1, walk: 0, carry: [] };
}

/** True when the body square centred on (x, y) touches only walkable tiles. */
export function fits(grid: Grid, x: number, y: number, r: number = balance.player.radius): boolean {
  const x0 = Math.floor(x - r), x1 = Math.floor(x + r - EPS);
  const y0 = Math.floor(y - r), y1 = Math.floor(y + r - EPS);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (!grid.walkable(tx, ty)) return false;
  return true;
}

/** One fixed step. `dt` in seconds (1/60). Speed in tiles per second from balance. */
export function stepPlayer(p: PlayerState, intent: MoveIntent, grid: Grid, dt: number): void {
  const speed = balance.player.speed * dt, r = balance.player.radius;
  const dx = intent.x * speed, dy = intent.y * speed;
  if (dx === 0 && dy === 0) { p.walk = 0; return; }
  const x0 = p.x, y0 = p.y;
  if (dx !== 0) p.x = moveAxis(grid, p.x, p.y, dx, r, true);
  if (dy !== 0) p.y = moveAxis(grid, p.x, p.y, dy, r, false);
  if (dx > 0.0001) p.face = 1; else if (dx < -0.0001) p.face = -1;
  p.walk = p.x !== x0 || p.y !== y0 ? p.walk + 1 : 0;
}

/** Move along one axis; stop flush against the first blocked tile (a step is < 1 tile, so at most one is crossed). */
function moveAxis(grid: Grid, x: number, y: number, d: number, r: number, horizontal: boolean): number {
  const nx = horizontal ? x + d : x, ny = horizontal ? y : y + d;
  if (fits(grid, nx, ny, r)) return horizontal ? nx : ny;
  const cur = horizontal ? x : y;
  if (d > 0) {
    const edge = Math.floor((horizontal ? nx : ny) + r - EPS); // first blocked row/column ahead
    return Math.max(cur, edge - r);
  }
  const edge = Math.floor((horizontal ? nx : ny) - r);
  return Math.min(cur, edge + 1 + r);
}
