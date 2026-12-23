// Build pads (PRD v2 §2, DATA_SCHEMAS PadDef): tapping an available pad pays its whole price at once (World.buyPad).
// A paid pad completes as soon as its tile is clear of customers, then applies its effect: unlock a table (the tile
// becomes blocked), unlock a station (level 1), hire staff, or show a decor piece. `padPaid` (saved with the venue)
// holds a paid pad still waiting for its tile, and partial payments from saves made before PRD v2.
import type { PadDef, StaffRole, VenueDef } from '../../data/types';

/** Venue-level pad bookkeeping (part of VenueState). */
export interface PadBook {
  padsDone: string[];
  /** Cash already paid into unfinished pads (a paid table waiting for its tile; pre-v2 partial payments). */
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

/** Snap money to 1e-6 below 1e9 so sums of fractional prices leave no 5e-16 dust in the wallet. */
export function roundMoney(x: number): number { return Math.abs(x) < 1e9 ? Math.round(x * 1e6) / 1e6 : x; }
