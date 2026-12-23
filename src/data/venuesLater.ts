// Venues 2–5 (PRD v1.1 §3.2, T17). Same shape as venue 1 — shop front on rows 0–1, a counter with four station slots
// and the register on row 2, the service lane on row 3, a dining floor, the door on the bottom edge — with their own
// slot/register/door positions, table plan and decor. Economy: venue 1's unlock chain and goals scaled by the venue's
// priceMult = costMult (BALANCE §2 "same relative structure"); real speed-up comes from Golden Stars, cards, Michelin.
import { CREW_PADS, TRUCK, truckLayout } from './truckLayout';
import type { DecorKind, PadDef, StarGoal, TableDef, Vec2, VenueBase, VenueDef } from './types';

/** Venue 1 unlock chain in venue-1 money (padCost multiplies by costMult). Kept in step with VENUE_1.layout.pads. */
const CHAIN = { table: [30, 100, 250, 800, 1500], chef: 150, runner: 400, cashier: 1000, stations: [250, 600, 1500] };

/**
 * Per-venue pacing (T22, BALANCE §3 B6: V2 15–22, V3 22–32, V4 30–45, V5 45–70 active min). Golden Stars make each
 * venue's income faster than venue 1's at the same multipliers, so later venues ask for more: ★4 / ★5 station levels,
 * the ★5 earned target (in this venue's money ÷ priceMult) and the franchise fee to open the venue (paid in the
 * previous venue's money ÷ its priceMult ≈ 1–2 min of its 5-star income).
 */
export const PACE: Record<number, { l4: number; l5: number; earned: number; fee: number }> = {
  2: { l4: 10, l5: 15, earned: 30_000, fee: 20_000 },
  3: { l4: 10, l5: 20, earned: 60_000, fee: 10_000 },
  4: { l4: 15, l5: 25, earned: 150_000, fee: 15_000 },
  5: { l4: 20, l5: 30, earned: 250_000, fee: 25_000 },
};

interface Spec {
  tables: Vec2[];                            // 6 picnic tables; the first is open at the start
  decor: { kind: DecorKind; pos: Vec2; tierFromStar?: number }[];
}

/** PRD v2 §1: every new spot brings more customers, faster, and more take-away orders. */
const CROWD: Record<number, { interval: number; max: number; takeaway: number }> = {
  2: { interval: 3.8, max: 11, takeaway: 0.3 },
  3: { interval: 3.2, max: 13, takeaway: 0.4 },
  4: { interval: 2.7, max: 15, takeaway: 0.5 },
  5: { interval: 2.3, max: 17, takeaway: 0.6 },
};

function goals(mult: number, pace: { l4: number; l5: number; earned: number }): VenueDef['starGoals'] {
  const g: StarGoal[] = [
    { conds: [{ kind: 'stations', n: 2 }] },
    { conds: [{ kind: 'hires', n: 2 }] },
    { conds: [{ kind: 'stations', n: 4 }, { kind: 'hires', n: 1, role: 'runner' }] },
    { conds: [{ kind: 'levels', level: pace.l4 }] },
    { conds: [{ kind: 'levels', level: pace.l5 }, { kind: 'earned', amount: pace.earned * mult }] },
  ];
  return [g[0]!, g[1]!, g[2]!, g[3]!, g[4]!];
}

function build(base: VenueBase, prevMult: number, s: Spec): VenueDef {
  const n = base.index, st = base.stations;
  const tables: TableDef[] = s.tables.map((pos, i) => ({ id: `v${n}-t${i + 1}`, pos, seats: 2, initiallyUnlocked: i === 0 }));
  const pid = (k: string) => `v${n}-pad-${k}`;
  const slot = (i: number): number => TRUCK.slots[i] ?? 4;
  const pads: PadDef[] = [
    { id: pid('table-2'), pos: s.tables[1]!, cost: CHAIN.table[0]!, effect: { kind: 'unlock-table', tableId: tables[1]!.id }, requires: [] },
    { id: pid('table-3'), pos: s.tables[2]!, cost: CHAIN.table[1]!, effect: { kind: 'unlock-table', tableId: tables[2]!.id }, requires: [pid('table-2')] },
    { id: pid('chef-1'), pos: CREW_PADS.chef, cost: CHAIN.chef, effect: { kind: 'hire', role: 'chef' }, requires: [pid('table-2')] },
    { id: pid('table-4'), pos: s.tables[3]!, cost: CHAIN.table[2]!, effect: { kind: 'unlock-table', tableId: tables[3]!.id }, requires: [pid('table-3')] },
    { id: pid('station-2'), pos: { x: slot(1), y: 3 }, cost: CHAIN.stations[0]!, effect: { kind: 'unlock-station', stationId: st[1] }, requires: [pid('chef-1')] },
    { id: pid('runner-1'), pos: CREW_PADS.runner, cost: CHAIN.runner, effect: { kind: 'hire', role: 'runner' }, requires: [pid('station-2')] },
    { id: pid('table-5'), pos: s.tables[4]!, cost: CHAIN.table[3]!, effect: { kind: 'unlock-table', tableId: tables[4]!.id }, requires: [pid('table-4')] },
    { id: pid('cashier-1'), pos: CREW_PADS.cashier, cost: CHAIN.cashier, effect: { kind: 'hire', role: 'cashier' }, requires: [pid('runner-1')] },
    { id: pid('station-3'), pos: { x: slot(2), y: 3 }, cost: CHAIN.stations[1]!, effect: { kind: 'unlock-station', stationId: st[2] }, requires: [pid('station-2')] },
    { id: pid('table-6'), pos: s.tables[5]!, cost: CHAIN.table[4]!, effect: { kind: 'unlock-table', tableId: tables[5]!.id }, requires: [pid('table-5')] },
    { id: pid('station-4'), pos: { x: slot(3), y: 3 }, cost: CHAIN.stations[2]!, effect: { kind: 'unlock-station', stationId: st[3] }, requires: [pid('station-3')] },
  ];
  const crowd = CROWD[n] ?? { interval: 4.5, max: 9, takeaway: 0.2 };
  return {
    ...base,
    seedCash: 3 * CHAIN.table[0]! * base.costMult,   // BALANCE §2: 3 × the first pad × costMult
    franchiseFee: (PACE[n]?.fee ?? 0) * prevMult,
    spawn: { baseIntervalSec: crowd.interval, maxCustomers: crowd.max, patienceSec: 60, takeawayShare: crowd.takeaway },
    starGoals: goals(base.priceMult, PACE[n] ?? { l4: 10, l5: 25, earned: 250_000 }),
    layout: truckLayout(st, tables, pads, s.decor),
  };
}

const SPECS: Record<'corner-diner' | 'night-market' | 'harbor-sushi' | 'skyline-bistro', Spec> = {
  // beach boardwalk: tables staggered like on sand
  'corner-diner': {
    tables: [{ x: 12, y: 6 }, { x: 8, y: 5 }, { x: 4, y: 6 }, { x: 12, y: 9 }, { x: 8, y: 9 }, { x: 3, y: 9 }],
    decor: [{ kind: 'umbrella', pos: { x: 0, y: 6 } }, { kind: 'plant', pos: { x: 0, y: 10 } }, { kind: 'menu-board', pos: { x: 17, y: 2 } },
      { kind: 'lamp', pos: { x: 15, y: 11 } }, { kind: 'lamp', pos: { x: 17, y: 11 } }, { kind: 'bench', pos: { x: 6, y: 11 }, tierFromStar: 3 }],
  },
  // night market: lanterns, tables in a tight grid
  'night-market': {
    tables: [{ x: 11, y: 6 }, { x: 7, y: 6 }, { x: 3, y: 6 }, { x: 13, y: 9 }, { x: 9, y: 9 }, { x: 5, y: 9 }],
    decor: [{ kind: 'lamp', pos: { x: 2, y: 2 } }, { kind: 'crate', pos: { x: 0, y: 8 } }, { kind: 'menu-board', pos: { x: 17, y: 2 } },
      { kind: 'lamp', pos: { x: 15, y: 11 } }, { kind: 'lamp', pos: { x: 17, y: 11 } }, { kind: 'umbrella', pos: { x: 2, y: 11 }, tierFromStar: 3 }],
  },
  // harbor pier: two long rows facing the water
  'harbor-sushi': {
    tables: [{ x: 11, y: 6 }, { x: 7, y: 6 }, { x: 3, y: 6 }, { x: 11, y: 9 }, { x: 7, y: 9 }, { x: 3, y: 9 }],
    decor: [{ kind: 'crate', pos: { x: 2, y: 2 } }, { kind: 'plant', pos: { x: 19, y: 9 } }, { kind: 'menu-board', pos: { x: 17, y: 2 } },
      { kind: 'lamp', pos: { x: 15, y: 11 } }, { kind: 'lamp', pos: { x: 17, y: 11 } }, { kind: 'bench', pos: { x: 2, y: 11 }, tierFromStar: 3 }],
  },
  // skyline plaza: a wide, tidy square
  'skyline-bistro': {
    tables: [{ x: 12, y: 5 }, { x: 8, y: 6 }, { x: 4, y: 5 }, { x: 12, y: 9 }, { x: 8, y: 10 }, { x: 4, y: 9 }],
    decor: [{ kind: 'plant', pos: { x: 2, y: 2 } }, { kind: 'plant', pos: { x: 0, y: 10 } }, { kind: 'menu-board', pos: { x: 17, y: 2 } },
      { kind: 'lamp', pos: { x: 15, y: 11 } }, { kind: 'lamp', pos: { x: 17, y: 11 } }, { kind: 'plant', pos: { x: 19, y: 9 }, tierFromStar: 3 }],
  },
};

export function laterVenues(bases: readonly VenueBase[]): VenueDef[] {
  const out: VenueDef[] = [];
  let prev = 1;
  for (const b of bases) {
    const spec = SPECS[b.id as keyof typeof SPECS];
    if (!spec) continue;
    out.push(build(b, prev, spec));
    prev = b.priceMult;
  }
  return out;
}

