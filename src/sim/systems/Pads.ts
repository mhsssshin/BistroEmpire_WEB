// Build pads (PRD §2.1 Stage A, DATA_SCHEMAS PadDef): standing on an available pad drains cash into it at
// balance.player.padDrainPerSec × price per second (never more than the wallet holds). Partial payment is kept per pad
// (saved with the venue). A fully paid pad completes as soon as its tile is clear of customers, then applies its effect:
// unlock a table (the tile becomes blocked and the player is nudged off it), unlock a station (level 1), hire staff
// (counted here, spawned by T11), or show a decor piece.
import { balance } from '../../data/balance';
import type { PadDef, StaffRole, VenueDef } from '../../data/types';
import type { Grid } from '../grid';
import { fits, type PlayerState } from '../agents/Player';

/** Venue-level pad bookkeeping (part of VenueState). */
export interface PadBook {
  padsDone: string[];
  /** Cash already paid into unfinished pads. */
  padPaid: Record<string, number>;
  /** Hires bought through pads (T11 turns them into staff). */
  hires: Record<StaffRole, number>;
}

export const padCost = (pad: PadDef, def: VenueDef): number => pad.cost * def.costMult;

/** Pads shown in the world: not done, every requirement done. */
export function availablePads(def: VenueDef, book: PadBook): PadDef[] {
  const done = new Set(book.padsDone);
  return def.layout.pads.filter((p) => !done.has(p.id) && p.requires.every((r) => done.has(r)));
}

/** The available pad whose tile contains the player's centre ("standing on it"), or null. */
export function padUnder(p: PlayerState, pads: readonly PadDef[]): PadDef | null {
  const tx = Math.floor(p.x), ty = Math.floor(p.y);
  return pads.find((pad) => pad.pos.x === tx && pad.pos.y === ty) ?? null;
}

/** Snap money to 1e-6 below 1e9 so repeated per-tick drains leave no 5e-16 dust in the wallet or a pad. */
export function roundMoney(x: number): number { return Math.abs(x) < 1e9 ? Math.round(x * 1e6) / 1e6 : x; }

/** Cash moved from the wallet into the pad this tick. */
export function drainAmount(pad: PadDef, def: VenueDef, paid: number, cash: number): number {
  const cost = padCost(pad, def);
  const rate = (cost * balance.player.padDrainPerSec) / balance.fixedHz;
  return Math.max(0, Math.min(rate, cash, cost - paid));
}

/**
 * Move the player just outside a tile that has become blocked (a table appeared under them): the nearest side that
 * fits, keeping the other coordinate. Returns false if no side fits (left in place; never happens in valid layouts).
 */
export function nudgeOff(p: PlayerState, tile: { x: number; y: number }, grid: Grid): boolean {
  if (fits(grid, p.x, p.y)) return true;
  const r = balance.player.radius + 1e-3;
  const cands: [number, number][] = [
    [tile.x - r, p.y], [tile.x + 1 + r, p.y], [p.x, tile.y - r], [p.x, tile.y + 1 + r],
  ];
  cands.sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y));
  for (const [x, y] of cands) if (fits(grid, x, y)) { p.x = x; p.y = y; return true; }
  return false;
}
