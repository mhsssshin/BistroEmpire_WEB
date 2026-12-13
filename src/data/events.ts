// Rush events (PRD v1.1 §2.1, DATA_SCHEMAS §7): every 3 minutes, the first after 4 minutes of session, 30 seconds of
// Lunch Rush (arrivals ×2, tips ×2) or a VIP Food Critic (one special customer: served within 60 s → tip ×2 and a star
// progress bonus; missed → leaves, no penalty). Not tied to ads. Values (tune) — BALANCE §2.
import type { RushDef, RushKind } from './types';

export const RUSHES: Record<RushKind, RushDef> = {
  'lunch-rush': { kind: 'lunch-rush', everySec: 180, firstAfterSessionSec: 240, durationSec: 30, spawnMult: 2, tipMult: 2 },
  'vip-critic': { kind: 'vip-critic', everySec: 180, firstAfterSessionSec: 240, durationSec: 30, tipMult: 2,
    criticWindowSec: 60, starBonus: 1 },
};
export const RUSH_KINDS: readonly RushKind[] = ['lunch-rush', 'vip-critic'];
