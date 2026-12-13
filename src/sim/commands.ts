// Player commands from panels (ARCHITECTURE §9). They change the world between ticks (panels pause the sim, so a
// command cannot wait for the next tick) and are deterministic functions of (state, command): a replay applies the
// same commands at the same ticks.
import type { BuyMode } from './systems/Upgrades';

export type Command =
  | { kind: 'buyStation'; station: string; mode: BuyMode }
  /** Opening any panel ends the onboarding arrows (PRD §2.2). */
  | { kind: 'skipTutorial' };

export interface CommandResult { ok: boolean; levels?: number; cost?: number }
