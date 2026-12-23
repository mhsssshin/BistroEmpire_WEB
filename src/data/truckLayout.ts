// The food truck spot (PRD v2 §2, D-011). Every spot shares one plan so the truck, the window and the queue sit in the
// same place everywhere; spots differ in table plan, decor, art and pace.
//
//   x 0123456789012345678 9
//  y0 ####################   truck roof / street behind it
//  y1 ####################   truck body
//  y2 ###CSCCSCCSCCSCCR###   the open hatch: four station slots (S, the first one at x13) and the order window (R)
//  y3 #...............QPP#   service lane: runners take dishes at the hatch; Q = window (queue front), P = pick-up
//  y4 #...............Q.P#
//  …                         picnic tables on the left and centre, the queue down column 16
//  y11 ################D###  sidewalk entrance
import type { DecorKind, TableDef, Vec2, VenueLayout } from './types';

export const TRUCK = {
  w: 20, h: 12,
  slots: [13, 10, 7, 4] as const,   // the first station sits next to the window (shortest first delivery)
  hatch: { x: 16, y: 2 },   // the order window at the end of the hatch
  door: { x: 16, y: 11 },
  queue: [3, 4, 5, 6, 7, 8].map((y) => ({ x: 16, y })),
  pickup: [{ x: 17, y: 3 }, { x: 18, y: 3 }, { x: 18, y: 4 }, { x: 18, y: 5 }],
} as const;

export function truckMap(): string[] {
  const W = TRUCK.w, H = TRUCK.h;
  const counter: string[] = Array.from({ length: W }, (_, x) => (x >= 3 && x <= 15 ? 'C' : '#'));
  for (const x of TRUCK.slots) counter[x] = 'S';
  counter[TRUCK.hatch.x] = 'R';
  const row = Array.from({ length: W }, (_, x) => (x === 0 || x === W - 1 ? '#' : '.')).join('');
  const bottom = Array.from({ length: W }, (_, x) => (x === TRUCK.door.x ? 'D' : '#')).join('');
  return ['#'.repeat(W), '#'.repeat(W), counter.join(''), ...Array.from({ length: H - 4 }, () => row), bottom];
}

/** Map, window, queue, pick-up spots and station slots; the caller adds tables, pads and decor. */
export function truckLayout(stations: readonly string[], tables: TableDef[], pads: VenueLayout['pads'],
  decor: { kind: DecorKind; pos: Vec2; tierFromStar?: number }[]): VenueLayout {
  return {
    version: 2,
    size: { w: TRUCK.w, h: TRUCK.h },
    map: truckMap(),
    playerSpawn: { x: 6, y: 4 },
    door: { ...TRUCK.door },
    register: { ...TRUCK.hatch },
    stationSlots: Object.fromEntries(stations.map((id, i) => [id, { pos: { x: TRUCK.slots[i] ?? 4, y: 2 }, outputSlots: 3 }])),
    tables,
    queue: TRUCK.queue.map((p) => ({ ...p })),
    pickup: TRUCK.pickup.map((p) => ({ ...p })),
    pads,
    decor,
  };
}

/** Pad tiles for the crew (tap to buy): left lane for the chef, the gap by the queue for runner and cashier. */
export const CREW_PADS = { chef: { x: 2, y: 4 }, runner: { x: 14, y: 4 }, cashier: { x: 14, y: 8 } } as const;
