// Venues (DATA_SCHEMAS §2, PRD §3.2). Venue 1 is hand-made here; venues 2–5 are built in venuesLater.ts (T17).
import { stationIdFor } from './stations';
import { laterVenues } from './venuesLater';
import type { VenueBase, VenueDef, VenueId } from './types';

const stationsOf = (id: VenueId): VenueBase['stations'] =>
  [stationIdFor(id, 0), stationIdFor(id, 1), stationIdFor(id, 2), stationIdFor(id, 3)];

/**
 * Venue 1 — Sunny Street Cart: a food cart along the top (four station slots + register) facing a small plaza of
 * tables; customers walk in from the street at the bottom. Warm wood + mustard yellow.
 *
 *   x 0123456789012345678 9
 *  y0 ####################   back wall / awning
 *  y1 ####################
 *  y2 ###CSCCSCCSCCSC#R###   counter with 4 station slots (S) and the register (R)
 *  y3 #..................#   service lane (player cooks / picks up here)
 *  …                         plaza: 6 tables in two rows
 *  y11 #########D##########  street entrance (door)
 */
const MAP_V1 = [
  '####################',
  '####################',
  '###CSCCSCCSCCSC#R###',
  '#..................#',
  '#..................#',
  '#..................#',
  '#..................#',
  '#..................#',
  '#..................#',
  '#..................#',
  '#..................#',
  '#########D##########',
];

export const VENUE_1: VenueDef = {
  id: 'street-cart',
  index: 1,
  nameKey: 'venue.street-cart',
  palette: { floor: '#c98f5a', wall: '#6b4428', accent: '#f2b632', accent2: '#d9572b', text: '#2b1a0e' },
  priceMult: 1,
  costMult: 1,
  stations: stationsOf('street-cart'),
  seedCash: 20, // first-session start money so the $30 table pad lands ≤ 25 s (BALANCE B2; tune)
  spawn: { baseIntervalSec: 6, maxCustomers: 8, patienceSec: 60 }, // interval/max (tune); patience PRD G9
  // PRD v1.1 §3.2 G1 example for venue 1; the ★5 cash target is tuned with the venue length in T22
  starGoals: [
    { conds: [{ kind: 'stations', n: 2 }] },
    { conds: [{ kind: 'hires', n: 2 }] },
    { conds: [{ kind: 'stations', n: 4 }, { kind: 'hires', n: 1, role: 'runner' }] },
    { conds: [{ kind: 'levels', level: 10 }] },
    { conds: [{ kind: 'levels', level: 25 }, { kind: 'earned', amount: 250_000 }] },
  ],
  franchiseFee: 0, // the first venue is free; venue n's fee is paid from venue n−1 (venuesLater.ts)
  layout: {
    version: 1,
    size: { w: 20, h: 12 },
    map: MAP_V1,
    playerSpawn: { x: 6, y: 4 },
    door: { x: 9, y: 11 },
    register: { x: 16, y: 2 },
    stationSlots: {
      'v1-skewers': { pos: { x: 4, y: 2 }, outputSlots: 3 },
      'v1-tacos': { pos: { x: 7, y: 2 }, outputSlots: 3 },
      'v1-lemonade': { pos: { x: 10, y: 2 }, outputSlots: 3 },
      'v1-churros': { pos: { x: 13, y: 2 }, outputSlots: 3 },
    },
    tables: [
      { id: 'v1-t1', pos: { x: 4, y: 6 }, seats: 2, initiallyUnlocked: true },
      { id: 'v1-t2', pos: { x: 8, y: 6 }, seats: 2, initiallyUnlocked: false },
      { id: 'v1-t3', pos: { x: 12, y: 6 }, seats: 2, initiallyUnlocked: false },
      { id: 'v1-t4', pos: { x: 16, y: 6 }, seats: 2, initiallyUnlocked: false },
      { id: 'v1-t5', pos: { x: 6, y: 9 }, seats: 2, initiallyUnlocked: false },
      { id: 'v1-t6', pos: { x: 13, y: 9 }, seats: 2, initiallyUnlocked: false },
    ],
    // queue along the bottom row, front at the door
    queue: [{ x: 9, y: 10 }, { x: 10, y: 10 }, { x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }, { x: 14, y: 10 }],
    // Unlock order (PRD §2.2 onboarding, BALANCE §2 V1 costs; table/hire costs are tune values).
    pads: [
      { id: 'v1-pad-table-2', pos: { x: 8, y: 6 }, cost: 30, effect: { kind: 'unlock-table', tableId: 'v1-t2' }, requires: [], tutorialStep: 4 },
      { id: 'v1-pad-table-3', pos: { x: 12, y: 6 }, cost: 150, effect: { kind: 'unlock-table', tableId: 'v1-t3' }, requires: ['v1-pad-table-2'] },
      { id: 'v1-pad-chef-1', pos: { x: 2, y: 4 }, cost: 150, effect: { kind: 'hire', role: 'chef' }, requires: ['v1-pad-table-2'] },
      { id: 'v1-pad-table-4', pos: { x: 16, y: 6 }, cost: 400, effect: { kind: 'unlock-table', tableId: 'v1-t4' }, requires: ['v1-pad-table-3'] },
      { id: 'v1-pad-tacos', pos: { x: 7, y: 3 }, cost: 600, effect: { kind: 'unlock-station', stationId: 'v1-tacos' }, requires: ['v1-pad-chef-1'] },
      { id: 'v1-pad-runner-1', pos: { x: 17, y: 4 }, cost: 800, effect: { kind: 'hire', role: 'runner' }, requires: ['v1-pad-tacos'] },
      { id: 'v1-pad-table-5', pos: { x: 6, y: 9 }, cost: 1500, effect: { kind: 'unlock-table', tableId: 'v1-t5' }, requires: ['v1-pad-table-4'] },
      { id: 'v1-pad-cashier-1', pos: { x: 17, y: 8 }, cost: 2500, effect: { kind: 'hire', role: 'cashier' }, requires: ['v1-pad-runner-1'] },
      { id: 'v1-pad-lemonade', pos: { x: 10, y: 3 }, cost: 4500, effect: { kind: 'unlock-station', stationId: 'v1-lemonade' }, requires: ['v1-pad-cashier-1'] },
      { id: 'v1-pad-table-6', pos: { x: 13, y: 9 }, cost: 8000, effect: { kind: 'unlock-table', tableId: 'v1-t6' }, requires: ['v1-pad-table-5'] },
      { id: 'v1-pad-churros', pos: { x: 13, y: 3 }, cost: 60000, effect: { kind: 'unlock-station', stationId: 'v1-churros' }, requires: ['v1-pad-lemonade'] },
    ],
    decor: [
      { kind: 'crate', pos: { x: 2, y: 2 } },
      { kind: 'menu-board', pos: { x: 15, y: 2 } },
      { kind: 'plant', pos: { x: 18, y: 2 } },
      { kind: 'lamp', pos: { x: 8, y: 11 } },
      { kind: 'lamp', pos: { x: 10, y: 11 } },
      { kind: 'umbrella', pos: { x: 1, y: 11 }, tierFromStar: 3 },
    ],
  },
};

/** Venues 2–5: identity (palette, menu, multipliers); venuesLater.ts adds layouts, seed cash, fees and goals. */
export const VENUE_STUBS: readonly VenueBase[] = [
  { id: 'corner-diner', index: 2, nameKey: 'venue.corner-diner', priceMult: 4, costMult: 4, stations: stationsOf('corner-diner'),
    palette: { floor: '#f3e6cf', wall: '#7d1f2a', accent: '#d7263d', accent2: '#2e86ab', text: '#2a1416' } },
  { id: 'night-market', index: 3, nameKey: 'venue.night-market', priceMult: 16, costMult: 16, stations: stationsOf('night-market'),
    palette: { floor: '#2b2d5c', wall: '#16173a', accent: '#ffb347', accent2: '#ff5d8f', text: '#fdf0d5' } },
  { id: 'harbor-sushi', index: 4, nameKey: 'venue.harbor-sushi', priceMult: 65, costMult: 65, stations: stationsOf('harbor-sushi'),
    palette: { floor: '#5f7f86', wall: '#2f4a52', accent: '#ff7f6b', accent2: '#9ad1d4', text: '#f4f1ea' } },
  { id: 'skyline-bistro', index: 5, nameKey: 'venue.skyline-bistro', priceMult: 250, costMult: 250, stations: stationsOf('skyline-bistro'),
    palette: { floor: '#ece8e1', wall: '#3b3a3f', accent: '#d4af37', accent2: '#8c6d3f', text: '#1d1c20' } },
];

export const VENUES: readonly VenueDef[] = [VENUE_1, ...laterVenues(VENUE_STUBS)];
export const ALL_VENUE_BASES: readonly VenueBase[] = [VENUE_1, ...VENUE_STUBS];
export const venueById = (id: VenueId): VenueDef | undefined => VENUES.find((v) => v.id === id);
