// Economy formulas (BALANCE §1–§2, PRD v1.1 §3.3–§3.4). Pure functions of their arguments plus `balance`; every one has
// golden numbers in tests/economy.test.ts. Card and event modifiers arrive as plain numbers (0 when absent) so the
// systems that own them (T13 events, T19 cards, T20 Michelin) plug in without changing these signatures.
import { balance } from '../data/balance';

/** Number of price milestones (10/25/50/100) reached at `level`. */
export function milestonesReached(level: number, milestones: readonly number[]): number {
  let m = 0;
  for (const at of milestones) if (level >= at) m++;
  return m;
}

/** The next milestone level above `level`, or null when all are reached. */
export function nextMilestone(level: number, milestones: readonly number[]): number | null {
  for (const at of milestones) if (level < at) return at;
  return null;
}

/** `basePrice × priceMult × (1 + 0.25·Lv) × 2^m` (BALANCE §2 "Dish price"). Level 1 is the first unlocked level. */
export function dishPrice(basePrice: number, level: number, priceMult: number, milestones: readonly number[]): number {
  if (level <= 0) return 0;
  const g = balance.growth;
  return basePrice * priceMult * (1 + g.pricePerLevel * level) * Math.pow(g.milestoneMult, milestonesReached(level, milestones));
}

/** Tip for one paid order (BALANCE §2 "Tip"): 25% of the price. Whether it happens is a seeded roll by the caller. */
export function tipAmount(price: number): number { return price * balance.tip.share; }

/** Cost of going from `level` to `level + 1`: `baseCost × costMult × 1.15^Lv` (BALANCE §2 "Station level cost"). */
export function stationLevelCost(baseCost: number, costMult: number, level: number): number {
  return baseCost * costMult * Math.pow(balance.growth.stationCost, level);
}

/** Total cost of `count` level-ups starting at `level` (summed term by term, so it equals buying one at a time). */
export function stationBulkCost(baseCost: number, costMult: number, level: number, count: number): number {
  let total = 0;
  for (let i = 0; i < count; i++) total += stationLevelCost(baseCost, costMult, level + i);
  return total;
}

/**
 * How many level-ups `cash` buys from `level`, up to `maxLevel` and `limit`, and what they cost. Used by ×1/×10/MAX:
 * the purchase is all-or-nothing for the count asked, and never more than the wallet (tested).
 */
export function affordableLevels(
  baseCost: number, costMult: number, level: number, maxLevel: number, cash: number, limit = Infinity,
): { count: number; cost: number } {
  let count = 0, cost = 0;
  while (level + count < maxLevel && count < limit) {
    const next = stationLevelCost(baseCost, costMult, level + count);
    if (cost + next > cash + 1e-9 * Math.max(1, cash)) break;
    cost += next;
    count++;
  }
  return { count, cost };
}

/**
 * Cook time in seconds (BALANCE §2): owner `cookSec × (1 − sharpKnives)`; a Chef
 * `cookSec / (1 + 0.3 + 0.05·cookLv) × (1 − sharpKnives)`. `chefCookLv` null = the owner cooks.
 */
export function cookSecEff(cookSec: number, chefCookLv: number | null = null, sharpKnives = 0): number {
  const k = chefCookLv === null ? 1 : 1 + balance.staff.chefBaseSpeed + balance.staff.cookPerLevel * chefCookLv;
  return (cookSec / k) * (1 - sharpKnives);
}

/** Staff move speed (tiles/s): `baseSpeed × (1 + 0.06·speedLv) × (1 + quickFeet)` (BALANCE §2). */
export function staffSpeed(baseSpeed: number, speedLv = 0, quickFeet = 0): number {
  return baseSpeed * (1 + balance.staff.speedPerLevel * speedLv) * (1 + quickFeet);
}

/** Runner carry: `1 + carryLv` capped at 5, plus the Big Trays card (BALANCE §2). */
export function runnerCarry(carryLv = 0, bigTrays = 0): number {
  return Math.min(balance.staff.carryMax, 1 + carryLv) + bigTrays;
}

/** Staff upgrade cost: `baseCost × costMult × 1.6^lv` (BALANCE §2). */
export function staffUpgradeCost(baseCost: number, costMult: number, level: number): number {
  return baseCost * costMult * Math.pow(balance.staff.upgradeGrowth, level);
}

/**
 * Global multiplier (BALANCE §1): `(1 + per × goldenStars) × (1 + 0.10 × michelinLevel) × (1 + allProfitCard)`,
 * `per = 0.10 + franchiseMogulPoints / 100`.
 */
export function globalMult(goldenStars: number, michelinLevel: number, allProfitCard = 0, franchiseMogulPoints = 0): number {
  const per = balance.goldenStarPer + franchiseMogulPoints / 100;
  return (1 + per * goldenStars) * (1 + balance.michelin.stepMult * michelinLevel) * (1 + allProfitCard);
}

export type Stage = 'demand' | 'seating' | 'cooking' | 'delivery' | 'checkout';
export const STAGES: readonly Stage[] = ['demand', 'seating', 'cooking', 'delivery', 'checkout'];

export interface IncomeInputs {
  /** customers/s arriving */
  demand: number;
  /** customers/s the clean tables can seat */
  seating: number;
  /** dishes/s the stations can cook */
  cooking: number;
  /** dishes/s runners (+ player) can deliver */
  delivery: number;
  /** customers/s cashiers (+ player) can settle */
  checkout: number;
  avgDishPrice: number;
  tipChance: number;
  /** Tip multiplier from rush/critic (1 normally). */
  tipMult: number;
  globalMult: number;
  boostMult: number;
}

export interface IncomeBreakdown {
  throughput: number;
  bottleneck: Stage;
  incomePerSec: number;
  stages: Record<Stage, number>;
}

/**
 * income/s = min(stages) × avgDishPrice × (1 + tipChance × tipShare × tipMult) × globalMult × boostMult (BALANCE §1).
 * The tip adds `share` of the price with probability `chance`, so its expected value is `chance × share × tipMult`.
 * Bottleneck = the smallest stage, ties → the earliest in STAGES.
 */
export function incomeBreakdown(i: IncomeInputs): IncomeBreakdown {
  const stages: Record<Stage, number> = { demand: i.demand, seating: i.seating, cooking: i.cooking, delivery: i.delivery, checkout: i.checkout };
  let bottleneck: Stage = 'demand';
  for (const s of STAGES) if (stages[s] < stages[bottleneck]) bottleneck = s;
  const throughput = Math.max(0, stages[bottleneck]);
  const tip = 1 + i.tipChance * balance.tip.share * i.tipMult;
  return { throughput, bottleneck, stages, incomePerSec: throughput * i.avgDishPrice * tip * i.globalMult * i.boostMult };
}

/** Investor reward (BALANCE §2): `5 × 60 × baseIncomePerSec × (1 + luckyCoin)`; boost is never included. */
export function investorReward(baseIncomePerSec: number, luckyCoin = 0): number {
  return balance.investor.minutesOfBaseIncome * 60 * Math.max(0, baseIncomePerSec) * (1 + luckyCoin);
}

/** Royalty per second from past venues: 5% of each venue's auto income when it was left (BALANCE §2). */
export function royaltyPerSec(autoIncomeAtLeave: readonly number[]): number {
  let s = 0;
  for (const x of autoIncomeAtLeave) s += Math.max(0, x);
  return s * balance.royaltyRate;
}

/**
 * Offline earnings (PRD §3.4, BALANCE §2): away clamped to [0, 8 h]; nothing under 5 min or when the clock went back;
 * `away × (autoIncomePerSec × 0.10 + royaltyPerSec)`.
 */
export function offlineEarnings(
  awaySec: number, autoIncomePerSec: number, royalty: number, offlineRateBonus = 0, capBonusHours = 0,
): number {
  const o = balance.offline;
  if (!Number.isFinite(awaySec) || awaySec < o.minSec) return 0;
  const away = Math.min(awaySec, (o.capHours + capBonusHours) * 3600);
  return away * (Math.max(0, autoIncomePerSec) * (o.rate + offlineRateBonus) + Math.max(0, royalty));
}
