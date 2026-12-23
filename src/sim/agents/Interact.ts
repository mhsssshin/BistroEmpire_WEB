// Player auto-interactions (ARCHITECTURE §4.6, PRD §2.1 Stage A): every tick the player does the single most
// important thing within balance.player.interactRadius tiles (ties → nearest, then data order):
//   1. CashStack on a table → collect it (cash banked at once, magnet event) and clean the table (no Cashier yet: T11)
//   2. Pad under the player's feet → drain cash into it (Pads.ts)
//   3. Station output → pick up one dish (carry stack up to balance.player.carryCap). With full hands, a dish a
//      customer is waiting for swaps out the oldest carried dish nobody ordered (it goes back to its own station, or
//      is thrown away if that output is full), so a stack of unwanted dishes can never lock the player out
//   4. Waiting customer whose order is in the carry stack → serve
//   5. Station (no Chef: T11) with a free output slot → cook-assist
// One action per tick keeps it deterministic and readable (a stack of 3 dishes is picked up in 3 ticks).
import { balance } from '../../data/balance';
import type { PadDef, VenueDef } from '../../data/types';
import { padUnder } from '../systems/Pads';
import type { TableState } from '../systems/Tables';
import { outputSlots, type StationRun } from '../systems/Stations';
import type { CustomerState } from './Customer';
import type { PlayerState } from './Player';

export type Interaction =
  | { kind: 'collect'; table: string }
  | { kind: 'pad'; pad: string }
  | { kind: 'pickup'; station: string }
  | { kind: 'swap'; station: string; drop: string }
  | { kind: 'serve'; customer: number; station: string }
  | { kind: 'cook'; station: string };

export const PRIORITY: Record<Interaction['kind'], number> = { collect: 1, pad: 2, pickup: 3, swap: 3, serve: 4, cook: 5 };

export interface InteractView {
  def: VenueDef;
  tables: readonly TableState[];
  stations: readonly StationRun[];
  stationLevels: Readonly<Record<string, number>>;
  customers: readonly CustomerState[];
  /** Pads shown in the world and the wallet (a pad is only worked while there is cash to pay in). */
  pads: readonly PadDef[];
  cash: number;
  /** Stations a Chef works: the player does not cook-assist them (T11). */
  chefs?: readonly string[];
}

const centre = (p: { x: number; y: number }) => ({ x: p.x + 0.5, y: p.y + 0.5 });
const dist = (ax: number, ay: number, b: { x: number; y: number }) => Math.hypot(ax - b.x, ay - b.y);

/** The interaction the player performs this tick, or null. Pure: World applies it. */
export function chooseInteraction(p: PlayerState, v: InteractView): Interaction | null {
  const R = balance.player.interactRadius;
  let best: Interaction | null = null, bestP = Infinity, bestD = Infinity;
  const offer = (i: Interaction, d: number) => {
    const pr = PRIORITY[i.kind];
    if (d > R + 1e-9) return;
    if (pr < bestP || (pr === bestP && d < bestD - 1e-9)) { best = i; bestP = pr; bestD = d; }
  };
  const tableDef = (id: string) => v.def.layout.tables.find((t) => t.id === id);
  for (const t of v.tables) {
    const td = tableDef(t.id);
    if (td && t.cash > 0) offer({ kind: 'collect', table: t.id }, dist(p.x, p.y, centre(td.pos)));
  }
  const pad = v.cash > 0 ? padUnder(p, v.pads) : null;
  if (pad) offer({ kind: 'pad', pad: pad.id }, 0);
  // Open orders per station (ordering or waiting) minus what the player already carries for them.
  const want = (id: string) => v.customers.filter((c) => c.order === id && (c.phase === 'ordering' || c.phase === 'waiting'))
    .length - p.carry.filter((x) => x === id).length;
  for (const run of v.stations) {
    const slot = v.def.layout.stationSlots[run.id];
    if (!slot || (v.stationLevels[run.id] ?? 0) <= 0) continue;
    const d = dist(p.x, p.y, centre(slot.pos));
    if (run.ready > 0 && p.carry.length < balance.player.carryCap) offer({ kind: 'pickup', station: run.id }, d);
    else if (run.ready > 0 && want(run.id) > 0) {
      const drop = p.carry.find((x) => x !== run.id && want(x) < 0);
      if (drop) offer({ kind: 'swap', station: run.id, drop }, d);
    }
    if (run.ready < outputSlots(v.def, run.id) && !v.chefs?.includes(run.id)) offer({ kind: 'cook', station: run.id }, d);
  }
  if (p.carry.length > 0) {
    for (const c of v.customers) {
      if (c.phase !== 'waiting' || !c.order || !p.carry.includes(c.order)) continue;
      const td = c.table ? tableDef(c.table) : undefined;
      const d = Math.min(dist(p.x, p.y, c), td ? dist(p.x, p.y, centre(td.pos)) : Infinity);
      offer({ kind: 'serve', customer: c.id, station: c.order }, d);
    }
  }
  return best;
}
