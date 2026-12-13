// Crates and merges (PRD v1.1 §3.3 G11, §4.1 #5, T19). Wall-clock timers live here (AGENTS §2: injected Clock): the
// free crate every 4 h (saved as crates.freeReadyAt, so it survives reloads), a gem crate any time for 30◆, the ad
// crate every 2 h (offer wired in T23). Each crate's card comes from the save seed and the crate count, so reloading
// cannot reroll it. After any change the world's perks are recomputed from the collection.
import { balance } from '../data/balance';
import type { SaveV1 } from '../core/SaveManager';
import type { CardDef } from '../data/types';
import { addCard, cardPassives, crateRng, mergeCard, rollCard, type AddResult } from '../sim/cards';
import type { World } from '../sim/World';

/** gift: a crate from the login calendar (no cost, no timer). */
export type CrateSource = 'free' | 'gems' | 'ad' | 'gift';
export interface CrateOutcome { card: CardDef; result: AddResult; level: number; dupes: number }

export const freeCrateReady = (save: SaveV1, now: number): boolean => save.crates.freeReadyAt <= now;
export const freeCrateLeftMs = (save: SaveV1, now: number): number => Math.max(0, save.crates.freeReadyAt - now);

export function applyPerks(world: World, save: SaveV1): void { world.state.perks = cardPassives(save.cards); }

/** Open one crate if the source allows it now. Returns what came out, or null. */
export function openCrate(save: SaveV1, world: World, now: number, source: CrateSource): CrateOutcome | null {
  const c = balance.crate;
  if (source === 'free') {
    if (!freeCrateReady(save, now)) return null;
    save.crates.freeReadyAt = now + c.freeEverySec * 1000;
  } else if (source === 'gems') {
    if (world.state.gems < c.gemCost) return null;
    world.state.gems -= c.gemCost;
  } else if (source === 'ad') {
    if (save.crates.adReadyAt > now) return null;
    save.crates.adReadyAt = now + c.adCooldownSec * 1000;
  }
  const card = rollCard(crateRng(save.seed, save.crates.opened));
  save.crates.opened++;
  const result = addCard(save.cards, card);
  if (result.kind === 'gems') world.state.gems += result.gems;
  applyPerks(world, save);
  const owned = save.cards[card.id]!;
  return { card, result, level: owned.level, dupes: owned.dupes };
}

export function merge(save: SaveV1, world: World, id: string): boolean {
  const ok = mergeCard(save.cards, id);
  if (ok) applyPerks(world, save);
  return ok;
}
