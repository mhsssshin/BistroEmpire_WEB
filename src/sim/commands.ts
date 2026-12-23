// Player commands from panels (ARCHITECTURE §9). They change the world between ticks (panels pause the sim, so a
// command cannot wait for the next tick) and are deterministic functions of (state, command): a replay applies the
// same commands at the same ticks.
import type { StaffRole, StaffStat } from '../data/types';
import type { BuyMode } from './systems/Upgrades';

export type Command =
  | { kind: 'buyStation'; station: string; mode: BuyMode }
  /** Hire the next staff member of a role (STAFF panel, T11; the first of each role is its pad). */
  | { kind: 'hireStaff'; role: StaffRole }
  | { kind: 'upgradeStaff'; role: StaffRole; stat: StaffStat }
  /** Tap a build pad in the world (PRD v2 §2): buys it at once when the wallet covers the price. */
  | { kind: 'buyPad'; pad: string }
  /** FLEE! during a police warning (PRD v2 §3). */
  | { kind: 'flee' }
  /** Opening any panel ends the onboarding arrows (PRD §2.2). */
  | { kind: 'skipTutorial' }
  /** Gem purchases (T20): 2× boost for 15◆, next Michelin level. */
  | { kind: 'buyBoost' }
  | { kind: 'buyMichelin' }
  /** A reward (T23): rewarded ad (gemCost 0) or its gem alternative — +5 min boost, gems, or cash. */
  | { kind: 'grant'; what: 'boost' | 'gems' | 'cash'; amount: number; gemCost?: number };

export interface CommandResult { ok: boolean; levels?: number; cost?: number }
