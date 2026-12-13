// CARDS tab view model (T19): the 12 cards (owned level, duplicates toward the next merge, effect text), the free
// crate timer and the gem crate.
import { balance } from '../data/balance';
import { CARDS, CRATE } from '../data/cards';
import { t } from '../data/locales';
import type { CardDef, Rarity } from '../data/types';
import type { SaveV1 } from '../core/SaveManager';
import { cardValue, mergeNeed } from '../sim/cards';

export interface CardRow { def: CardDef; level: number; dupes: number; need: number | null; canMerge: boolean; effect: string; max: string }
export interface CardsModel {
  rows: CardRow[];
  free: { ready: boolean; left: string };
  gem: { cost: number; ok: boolean };
  odds: string;
}

/** "+12% runner speed" — the value at a level (owned level, or Lv1 for a card not found yet). */
export function effectText(def: CardDef, level: number): string {
  const v = cardValue(def, level);
  const k = def.effect.kind;
  const pct = Math.round(v * 1000) / 10;
  const n = k === 'runnerCarry' || k === 'offlineCapHours' || k === 'goldenStarEffect' ? v : pct;
  return t(def.descKey, { v: String(n) });
}

export function leftText(ms: number): string {
  const m = Math.ceil(ms / 60000), h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
}

export const rarityOrder: Record<Rarity, number> = { common: 0, rare: 1, epic: 2 };

export function cardsModel(save: SaveV1, gems: number, now: number): CardsModel {
  const rows = CARDS.map((def) => {
    const c = save.cards[def.id];
    const need = c ? mergeNeed(save.cards, def.id) : null;
    return { def, level: c?.level ?? 0, dupes: c?.dupes ?? 0, need, canMerge: !!c && need !== null && c.dupes >= need,
      // Big Trays gives nothing before Lv3: show the first step it reaches instead of "+0"
      effect: effectText(def, Math.max(def.effect.kind === 'runnerCarry' ? 3 : 1, c?.level ?? 1)), max: effectText(def, CRATE.maxLevel) };
  });
  const w = CRATE.rarityWeights;
  const left = Math.max(0, save.crates.freeReadyAt - now);
  return {
    rows,
    free: { ready: left <= 0, left: leftText(left) },
    gem: { cost: balance.crate.gemCost, ok: gems >= balance.crate.gemCost },
    odds: t('cards.odds', { c: w.common, r: w.rare, e: w.epic }),
  };
}
