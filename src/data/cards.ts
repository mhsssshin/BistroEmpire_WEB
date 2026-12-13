// Manager & Equipment cards and the Supply Crate (DATA_SCHEMAS §5, PRD v1.1 §3.3 G11, T19). Twelve permanent passives
// for every venue; crate odds 70 / 25 / 5 are shown in the UI; duplicates merge Lv1→5 (1 / 2 / 3 / 4); a duplicate
// of a Lv5 card becomes gems.
import type { CardDef, CrateDef } from './types';

export const CARDS: readonly CardDef[] = [
  { id: 'quick-feet', nameKey: 'card.quick-feet', descKey: 'card.quick-feet.desc', rarity: 'common', portrait: 'shoe', effect: { kind: 'runnerSpeed', perLevel: 0.04 } },
  { id: 'sharp-knives', nameKey: 'card.sharp-knives', descKey: 'card.sharp-knives.desc', rarity: 'common', portrait: 'knife', effect: { kind: 'cookSpeed', perLevel: 0.04 } },
  { id: 'friendly-smile', nameKey: 'card.friendly-smile', descKey: 'card.friendly-smile.desc', rarity: 'common', portrait: 'smile', effect: { kind: 'tipChance', perLevel: 0.03 } },
  { id: 'big-trays', nameKey: 'card.big-trays', descKey: 'card.big-trays.desc', rarity: 'common', portrait: 'tray', effect: { kind: 'runnerCarry', perLevel: 1 } },
  { id: 'head-chef-rosa', nameKey: 'card.head-chef-rosa', descKey: 'card.head-chef-rosa.desc', rarity: 'rare', portrait: 'chef', effect: { kind: 'instantCook', perLevel: 0.02 } },
  { id: 'maitre-leon', nameKey: 'card.maitre-leon', descKey: 'card.maitre-leon.desc', rarity: 'rare', portrait: 'bowtie', effect: { kind: 'patience', perLevel: 0.08 } },
  { id: 'street-promoter', nameKey: 'card.street-promoter', descKey: 'card.street-promoter.desc', rarity: 'rare', portrait: 'megaphone', effect: { kind: 'spawnRate', perLevel: 0.04 } },
  { id: 'accountant-mia', nameKey: 'card.accountant-mia', descKey: 'card.accountant-mia.desc', rarity: 'rare', portrait: 'ledger', effect: { kind: 'offlineRate', perLevel: 0.01 } },
  { id: 'lucky-coin', nameKey: 'card.lucky-coin', descKey: 'card.lucky-coin.desc', rarity: 'rare', portrait: 'coin', effect: { kind: 'investorReward', perLevel: 0.06 } },
  { id: 'celebrity-chef-aiko', nameKey: 'card.celebrity-chef-aiko', descKey: 'card.celebrity-chef-aiko.desc', rarity: 'epic', portrait: 'star-chef', effect: { kind: 'allProfit', perLevel: 0.05 } },
  { id: 'night-owl', nameKey: 'card.night-owl', descKey: 'card.night-owl.desc', rarity: 'epic', portrait: 'owl', effect: { kind: 'offlineCapHours', perLevel: 1 } },
  { id: 'franchise-mogul', nameKey: 'card.franchise-mogul', descKey: 'card.franchise-mogul.desc', rarity: 'epic', portrait: 'tophat', effect: { kind: 'goldenStarEffect', perLevel: 1 } },
];

export const CRATE: CrateDef = {
  rarityWeights: { common: 70, rare: 25, epic: 5 },
  mergeCost: [1, 2, 3, 4],
  maxLevel: 5,
  overflowGems: { common: 5, rare: 15, epic: 40 },
};

export const cardById = (id: string): CardDef | undefined => CARDS.find((c) => c.id === id);
