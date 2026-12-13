// Daily reset and the 7-day login calendar (PRD v1.1 §3.5, T20). Driven by the injected Clock's local date string
// (YYYY-MM-DD compares in date order): a later date rolls new missions, resets the daily ad-gem count and advances the
// login day once. An earlier date (clock turned back) changes nothing, and turning it forward again to a date
// already seen re-grants nothing.
import { LOGIN_DAYS } from '../data/missions';
import type { LoginDay } from '../data/types';
import { drawMissions, type MissionTrack } from './missions';

export interface DailyState { date: string; adGemsUsed: number; missions: MissionTrack[]; loginDay: number; lastLoginDate: string }

export interface DailyRoll { newDay: boolean; login: LoginDay | null }

export function rollDaily(d: DailyState, today: string, seed: number): DailyRoll {
  const out: DailyRoll = { newDay: false, login: null };
  if (today > d.date) {
    d.date = today;
    d.adGemsUsed = 0;
    d.missions = drawMissions(today, seed).map((m) => ({ id: m.id, progress: 0, claimed: false }));
    out.newDay = true;
  }
  if (today > d.lastLoginDate) {
    d.loginDay = (Math.max(0, d.loginDay) % LOGIN_DAYS.length) + 1;
    d.lastLoginDate = today;
    out.login = LOGIN_DAYS[d.loginDay - 1] ?? null;
  }
  return out;
}
