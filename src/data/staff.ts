// Staff roles (DATA_SCHEMAS §4, PRD v1.1 §3.3, BALANCE §2). Caps are the OPEN Q2 default (chef 4 — one per station,
// runner 6, cashier 3). The first hire of each role is a pad in the venue (Venue 1: $400 / $2,500 / $6,000); later
// hires are bought in the STAFF panel. All costs are before the venue costMult. (tune)
import { balance } from './balance';
import type { StaffRole, StaffRoleDef } from './types';

const g = balance.staff.upgradeGrowth;

export const STAFF: Record<StaffRole, StaffRoleDef> = {
  chef: {
    role: 'chef', maxPerVenue: 4, baseSpeed: 0,
    hireCost: [400, 1500, 15000, 150000],                        // chef n works station n (menu order) (tune)
    upgrades: [{ id: 'cook', maxLevel: 10, baseCost: 300, growth: g, perLevel: balance.staff.cookPerLevel }],
  },
  runner: {
    role: 'runner', maxPerVenue: 6, baseSpeed: balance.staff.runnerSpeed,
    hireCost: [2500, 8000, 25000, 80000, 250000, 800000],          // (tune)
    upgrades: [
      { id: 'speed', maxLevel: 10, baseCost: 250, growth: g, perLevel: balance.staff.speedPerLevel },
      { id: 'carry', maxLevel: balance.staff.carryMax - 1, baseCost: 900, growth: 2.5, perLevel: 1 },
    ],
  },
  cashier: {
    role: 'cashier', maxPerVenue: 3, baseSpeed: balance.staff.cashierSpeed,
    hireCost: [6000, 40000, 250000],                               // (tune)
    upgrades: [
      { id: 'speed', maxLevel: 10, baseCost: 400, growth: g, perLevel: balance.staff.speedPerLevel },
      { id: 'settle', maxLevel: 10, baseCost: 400, growth: g, perLevel: balance.staff.settlePerLevel },
    ],
  },
};

export const STAFF_ROLES: readonly StaffRole[] = ['chef', 'runner', 'cashier'];
