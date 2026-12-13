// Offline earnings on return (PRD v1.1 §3.4, BALANCE §2 "Offline", T18). Pure: the wall-clock values come from the
// injected Clock in the app. away = now − lastSavedAt; under 5 min nothing; capped at 8 h (+ Night Owl card hours);
// a clock that went backwards pays 0 (the save's lastSavedAt is resynced to now by SaveManager.sanitize / the app).
import { balance } from '../data/balance';
import { offlineEarnings } from './economy';

export interface OfflineInput {
  now: number;
  lastSavedAt: number;
  /** Staff-only income per second at the last save (no player serving, no boost). */
  autoIncomePerSec: number;
  royaltyPerSec: number;
  rateBonus?: number;
  capBonusHours?: number;
}

export interface OfflineResult {
  /** Wall seconds since the last save (0 when the clock went back). */
  awaySec: number;
  /** Seconds that are paid (0 under the minimum, else min(away, cap)). */
  paidSec: number;
  amount: number;
  clockBack: boolean;
}

export function computeOffline(i: OfflineInput): OfflineResult {
  const raw = (i.now - i.lastSavedAt) / 1000;
  if (!Number.isFinite(raw) || raw < 0) return { awaySec: 0, paidSec: 0, amount: 0, clockBack: raw < 0 };
  const o = balance.offline, cap = (o.capHours + (i.capBonusHours ?? 0)) * 3600;
  const amount = offlineEarnings(raw, i.autoIncomePerSec, i.royaltyPerSec, i.rateBonus ?? 0, i.capBonusHours ?? 0);
  return { awaySec: raw, paidSec: raw < o.minSec ? 0 : Math.min(raw, cap), amount, clockBack: false };
}
