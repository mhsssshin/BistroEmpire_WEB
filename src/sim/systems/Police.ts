// Police raid (PRD v2 §3). The truck is unlicensed: now and then a police car rolls in. The player has warnSec to tap
// FLEE! (command `flee`): the truck drives off for awaySec and comes back. If the warning runs out the truck is
// busted: a fine (World applies it) and closed for bustedSec. Pure tick counting with a seeded interval; session-wide
// state (not saved), so a reload never replays a raid.
import { balance } from '../../data/balance';
import type { Rng } from '../../core/Rng';
import type { SimEvent } from '../events';

export type PolicePhase = 'idle' | 'warning' | 'away' | 'busted';

export interface PoliceState {
  phase: PolicePhase;
  /** Ticks left in warning / away / busted. */
  timer: number;
  /** Ticks until the next raid while idle and allowed. */
  nextIn: number;
  fled: number;
  busted: number;
}

const T = (sec: number): number => Math.round(sec * balance.fixedHz);

export function freshPolice(): PoliceState {
  return { phase: 'idle', timer: 0, nextIn: T(balance.police.firstAfterSec), fled: 0, busted: 0 };
}

/** The truck is gone or closed: no arrivals, no cooking, customers walk off. */
export const truckClosed = (p: PoliceState): boolean => p.phase === 'away' || p.phase === 'busted';

/** One tick. `allowed`: tutorial done, a venue loaded, not view-only. Returns 'busted' on the tick the warning ran out. */
export function stepPolice(p: PoliceState, allowed: boolean, rng: Rng, emit: (e: SimEvent) => void): 'busted' | null {
  switch (p.phase) {
    case 'idle':
      if (!allowed) return null;
      if (--p.nextIn > 0) return null;
      p.phase = 'warning';
      p.timer = T(balance.police.warnSec);
      emit({ type: 'PoliceWarning', ticks: p.timer });
      return null;
    case 'warning':
      if (--p.timer > 0) return null;
      p.phase = 'busted';
      p.timer = T(balance.police.bustedSec);
      p.busted++;
      return 'busted';
    case 'away':
    case 'busted':
      if (--p.timer > 0) return null;
      p.phase = 'idle';
      p.nextIn = T(rng.range(balance.police.everyMinSec, balance.police.everyMaxSec));
      emit({ type: 'PoliceGone' });
      return null;
  }
}

/** FLEE! during a warning: the truck drives off. False when there is nothing to flee from. */
export function flee(p: PoliceState, emit: (e: SimEvent) => void): boolean {
  if (p.phase !== 'warning') return false;
  p.phase = 'away';
  p.timer = T(balance.police.awaySec);
  p.fled++;
  emit({ type: 'PoliceFled' });
  return true;
}

/** The fine when busted: fineShare of the wallet, at most fineCapSec of current income (never below 0). */
export function policeFine(cash: number, incomePerSec: number): number {
  const share = cash * balance.police.fineShare;
  const cap = incomePerSec > 0 ? incomePerSec * balance.police.fineCapSec : share;
  return Math.max(0, Math.min(share, cap));
}
