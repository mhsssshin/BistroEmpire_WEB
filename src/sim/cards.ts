// Cards (PRD v1.1 §3.3 G11, DATA_SCHEMAS §5, T19): seeded crate roll, adding a card (new / duplicate / overflow
// gems), merging duplicates into levels, and the aggregated passives (`Perks`) the simulation reads. Pure: the card
// collection is the save's `cards` record; the app applies wall-clock timers and gem costs.
import { CARDS, CRATE, cardById } from '../data/cards';
import type { CardDef, CardEffectKind, Rarity } from '../data/types';
import { Rng } from '../core/Rng';

export type CardCollection = Record<string, { level: number; dupes: number }>;

/** Aggregated card passives. Fractions unless noted: runnerCarry is whole trays, offlineCapHours hours, goldenStarPoints
 *  points added to the 10-point Golden Star effect. */
export interface Perks {
  tipChance: number; instantCook: number; runnerSpeed: number; runnerCarry: number; cookSpeed: number; patience: number;
  spawnRate: number; offlineRate: number; offlineCapHours: number; investorReward: number; allProfit: number; goldenStarPoints: number;
}
export const NO_PERKS: Perks = Object.freeze({
  tipChance: 0, instantCook: 0, runnerSpeed: 0, runnerCarry: 0, cookSpeed: 0, patience: 0, spawnRate: 0, offlineRate: 0,
  offlineCapHours: 0, investorReward: 0, allProfit: 0, goldenStarPoints: 0,
});
const FIELD: Record<CardEffectKind, keyof Perks> = {
  tipChance: 'tipChance', instantCook: 'instantCook', runnerSpeed: 'runnerSpeed', runnerCarry: 'runnerCarry', cookSpeed: 'cookSpeed',
  patience: 'patience', spawnRate: 'spawnRate', offlineRate: 'offlineRate', offlineCapHours: 'offlineCapHours',
  investorReward: 'investorReward', allProfit: 'allProfit', goldenStarEffect: 'goldenStarPoints',
};

/** Effect value of one card at a level (Big Trays: +1 at Lv3 and Lv5). */
export function cardValue(def: CardDef, level: number): number {
  const lv = Math.max(0, Math.min(CRATE.maxLevel, Math.floor(level)));
  if (def.effect.kind === 'runnerCarry') return (lv >= 3 ? 1 : 0) + (lv >= 5 ? 1 : 0);
  return Math.round(def.effect.perLevel * lv * 1e6) / 1e6;
}

export function cardPassives(cards: CardCollection): Perks {
  const p: Perks = { ...NO_PERKS };
  for (const [id, c] of Object.entries(cards)) {
    const def = cardById(id);
    if (def && c.level > 0) p[FIELD[def.effect.kind]] += cardValue(def, c.level);
  }
  return p;
}

/** Rarity by the shown weights, then a card of that rarity uniformly. */
export function rollCard(rng: Rng): CardDef {
  const w = CRATE.rarityWeights, total = w.common + w.rare + w.epic;
  const x = rng.next() * total;
  const rarity: Rarity = x < w.common ? 'common' : x < w.common + w.rare ? 'rare' : 'epic';
  const pool = CARDS.filter((c) => c.rarity === rarity);
  return pool[rng.int(pool.length)] ?? CARDS[0]!;
}

/** The rng for the n-th crate of a save: same save seed + crate count ⇒ same card (no reroll by reloading). */
export function crateRng(saveSeed: number, opened: number): Rng { return new Rng((saveSeed >>> 0) ^ Math.imul(opened + 1, 0x9e3779b1)).fork('crate'); }

export type AddResult = { kind: 'new' } | { kind: 'dupe'; dupes: number } | { kind: 'gems'; gems: number };

/** Put a rolled card in the collection. A duplicate of a Lv5 card turns into gems (returned; the caller pays them). */
export function addCard(cards: CardCollection, def: CardDef): AddResult {
  const c = cards[def.id];
  if (!c) { cards[def.id] = { level: 1, dupes: 0 }; return { kind: 'new' }; }
  if (c.level >= CRATE.maxLevel) return { kind: 'gems', gems: CRATE.overflowGems[def.rarity] };
  c.dupes++;
  return { kind: 'dupe', dupes: c.dupes };
}

/** Duplicates needed for the next level, or null at max level / not owned. */
export function mergeNeed(cards: CardCollection, id: string): number | null {
  const c = cards[id];
  if (!c || c.level >= CRATE.maxLevel) return null;
  return CRATE.mergeCost[c.level - 1] ?? null;
}

/** Spend duplicates for one level. */
export function mergeCard(cards: CardCollection, id: string): boolean {
  const need = mergeNeed(cards, id), c = cards[id];
  if (need === null || !c || c.dupes < need) return false;
  c.dupes -= need;
  c.level++;
  return true;
}
