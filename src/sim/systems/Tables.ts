// Tables (ARCHITECTURE §1 systems/Tables, PRD §2.1): one customer per table. A table is free when it is unlocked,
// clean, unoccupied and has no cash on it. Paying leaves a CashStack and makes the table Dirty; collecting the cash
// cleans it (the player in T07, a Cashier in T11) so the next customer can sit.
import type { TableDef, Vec2 } from '../../data/types';
import type { Grid } from '../grid';

export interface TableState {
  id: string;
  unlocked: boolean;
  /** False after a customer paid, until the cash is collected. */
  clean: boolean;
  /** Cash stack lying on the table (dish price + tip), 0 when none. */
  cash: number;
  /** Customer id seated or walking here, or null. */
  occupant: number | null;
  /** The cash on the table came from a runner-served customer (staff-only income, T11). */
  auto: boolean;
}

export function freshTable(def: TableDef): TableState {
  return { id: def.id, unlocked: def.initiallyUnlocked, clean: true, cash: 0, occupant: null, auto: false };
}

export function isFree(t: TableState): boolean {
  return t.unlocked && t.clean && t.cash === 0 && t.occupant === null;
}

/** First free table in data order (deterministic). */
export function findFreeTable(tables: TableState[]): TableState | null {
  for (const t of tables) if (isFree(t)) return t;
  return null;
}

/** Where a customer sits: the first walkable side of the table (left stool first, then right, below, above). */
export function seatTile(def: TableDef, grid: Grid): Vec2 | null {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]] as const) {
    const x = def.pos.x + dx, y = def.pos.y + dy;
    if (grid.walkable(x, y)) return { x, y };
  }
  return null;
}

/** Put a paid customer's cash on the table and mark it dirty. */
export function dropCash(t: TableState, amount: number, auto = false): void {
  t.cash += amount;
  t.auto = auto;
  t.clean = false;
  t.occupant = null;
}

/** Take the cash stack and clean the table (T07 player / T11 cashier). Returns the cash collected. */
export function collectTable(t: TableState): number {
  const cash = t.cash;
  t.cash = 0;
  t.clean = true;
  t.auto = false;
  return cash;
}
