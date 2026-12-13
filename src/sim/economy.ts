// Economy formulas (BALANCE §2). T06 needs only the dish price and the tip; T10 adds the rest (costs, income/s,
// investor, offline, royalty, global multiplier) with golden-number tests.
import { balance } from '../data/balance';

/** Number of price milestones (10/25/50/100) reached at `level`. */
export function milestonesReached(level: number, milestones: readonly number[]): number {
  let m = 0;
  for (const at of milestones) if (level >= at) m++;
  return m;
}

/** `basePrice × priceMult × (1 + 0.25·Lv) × 2^m` (BALANCE §2 "Dish price"). Level 1 is the first unlocked level. */
export function dishPrice(basePrice: number, level: number, priceMult: number, milestones: readonly number[]): number {
  if (level <= 0) return 0;
  const g = balance.growth;
  return basePrice * priceMult * (1 + g.pricePerLevel * level) * Math.pow(g.milestoneMult, milestonesReached(level, milestones));
}

/** Tip for one paid order (BALANCE §2 "Tip"): 25% of the price. Whether it happens is a seeded roll by the caller. */
export function tipAmount(price: number): number { return price * balance.tip.share; }
