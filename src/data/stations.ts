// Stations (menus) for all venues (DATA_SCHEMAS §3, PRD §3.2). Venues 2–5 reuse venue 1's numbers slot by slot;
// the venue's priceMult/costMult scale them (BALANCE §2 "same relative structure").
import type { StationDef, VenueId } from './types';

interface SlotNumbers { basePrice: number; baseCost: number; cookSec: number; eatSec: number; orderWeight: number }

/** Venue 1 starting values (BALANCE §2, tune; T15 balance bots: Skewers price 8 and cook 2.5 s, Tacos cost 160
 * and cook 3.5 s). eatSec and orderWeight
 * are (tune). */
const SLOTS: [SlotNumbers, SlotNumbers, SlotNumbers, SlotNumbers] = [
  { basePrice: 8, baseCost: 32, cookSec: 2.5, eatSec: 4, orderWeight: 1 },
  { basePrice: 22, baseCost: 160, cookSec: 3.5, eatSec: 5, orderWeight: 1 },
  { basePrice: 180, baseCost: 2800, cookSec: 4.5, eatSec: 3, orderWeight: 1 },
  { basePrice: 1500, baseCost: 32000, cookSec: 5.0, eatSec: 4, orderWeight: 1 },
];

const MENUS: Record<VenueId, [string, string, string, string]> = {
  'street-cart': ['skewers', 'tacos', 'lemonade', 'churros'],
  'corner-diner': ['smash-burger', 'fries', 'milkshake', 'apple-pie'],
  'night-market': ['ramen', 'dumplings', 'takoyaki', 'matcha-boba'],
  'harbor-sushi': ['salmon-nigiri', 'tempura', 'udon', 'mochi'],
  'skyline-bistro': ['truffle-steak', 'lobster', 'vintage-mocktail', 'souffle'],
};
const VENUE_PREFIX: Record<VenueId, string> = {
  'street-cart': 'v1', 'corner-diner': 'v2', 'night-market': 'v3', 'harbor-sushi': 'v4', 'skyline-bistro': 'v5',
};

function build(): StationDef[] {
  const out: StationDef[] = [];
  for (const venue of Object.keys(MENUS) as VenueId[]) {
    MENUS[venue].forEach((menu, i) => {
      const n = SLOTS[i as 0 | 1 | 2 | 3];
      out.push({
        id: `${VENUE_PREFIX[venue]}-${menu}`, venue, menuKey: `menu.${menu}`, icon: menu, ...n,
        maxLevel: 100, milestones: [10, 25, 50, 100],
        tierVisuals: [`${menu}-t0`, `${menu}-t1`, `${menu}-t2`, `${menu}-t3`, `${menu}-t4`],
      });
    });
  }
  return out;
}

export const STATIONS: readonly StationDef[] = build();
export const stationById = (id: string): StationDef | undefined => STATIONS.find((s) => s.id === id);
export const stationIdFor = (venue: VenueId, slot: 0 | 1 | 2 | 3): string => `${VENUE_PREFIX[venue]}-${MENUS[venue][slot]}`;
