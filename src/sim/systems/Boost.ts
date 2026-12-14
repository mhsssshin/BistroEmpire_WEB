// Gem purchases that change the simulation (PRD v1.1 §3.1, §4.1 #1, T20): the 2× Profit & Speed Boost (+5 min per
// grant, cap 15 min, a new grant only while ≤ 10 min remain; 15◆ here, the rewarded ad path joins in T23) and the
// Michelin upgrades (+10% global profit per level, 5 levels, 100/200/400/800/1600◆). Gems are World state, so both
// are commands: deterministic and replayable.
import { balance } from '../../data/balance';

export interface BoostWorld { gems: number; boostTicks: number; michelinLevel: number }

const HZ = balance.fixedHz;
export const boostCapTicks = (): number => balance.boost.capMinutes * 60 * HZ;
export const boostGrantTicks = (): number => balance.boost.minutesPerGrant * 60 * HZ;

/** A grant is allowed while the remaining boost is at most 10 min (the ad and the gem path share the rule). */
export function canGrantBoost(s: BoostWorld): boolean {
  return s.boostTicks <= balance.boost.adAllowedWhenRemainingMinutesAtMost * 60 * HZ;
}
export function grantBoost(s: BoostWorld): void { s.boostTicks = Math.min(boostCapTicks(), s.boostTicks + boostGrantTicks()); }

export function buyBoost(s: BoostWorld): boolean {
  if (!canGrantBoost(s) || s.gems < balance.boost.gemCost) return false;
  s.gems -= balance.boost.gemCost;
  grantBoost(s);
  return true;
}

/** Gems for the next Michelin level, or null at max. */
export function michelinCost(level: number): number | null { return balance.michelin.costs[level] ?? null; }

export function buyMichelin(s: BoostWorld): boolean {
  const cost = michelinCost(s.michelinLevel);
  if (cost === null || s.gems < cost) return false;
  s.gems -= cost;
  s.michelinLevel++;
  return true;
}

/** A reward (T23): the rewarded ad pays it free, the gem alternative pays `gemCost`. Nothing changes if not allowed. */
export function applyGrant(s: BoostWorld & { cash: number },
  g: { what: 'boost' | 'gems' | 'cash'; amount: number; gemCost?: number }): boolean {
  const cost = g.gemCost ?? 0;
  if (cost > s.gems || !(g.amount >= 0) || !Number.isFinite(g.amount)) return false;
  if (g.what === 'boost' && !canGrantBoost(s)) return false;
  s.gems -= cost;
  if (g.what === 'boost') grantBoost(s); else if (g.what === 'gems') s.gems += g.amount; else s.cash += g.amount;
  return true;
}

/** Profit and move speed multiplier while boosted. */
export const boostMult = (s: BoostWorld): number => (s.boostTicks > 0 ? balance.boost.mult : 1);
export function stepBoost(s: BoostWorld): void { if (s.boostTicks > 0) s.boostTicks--; }
