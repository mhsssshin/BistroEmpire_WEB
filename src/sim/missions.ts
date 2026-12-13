// Missions and achievements (PRD v1.1 §3.5, DATA_SCHEMAS §6, T20). Pure and event-driven: the app (and the balance
// bots) feed each frame's drained SimEvents plus a small context (seconds played, rush on, stars, venue, crates
// opened) and the progress records move. Daily draw and reset by local date are in sim/daily.ts.
import { ACHIEVEMENTS, MISSIONS, achievementById, missionById } from '../data/missions';
import type { AchievementGoal, MissionDef } from '../data/types';
import { Rng, hashString } from '../core/Rng';
import type { SimEvent } from './events';

export interface Track { progress: number; claimed: boolean }
export interface MissionTrack extends Track { id: string }
export interface ProgressHost {
  daily: { missions: MissionTrack[] };
  achievements: Record<string, Track>;
}
export interface ProgressCtx {
  /** Seconds of play since the last call (paused breaks do not count). */
  dtSec: number;
  rush: boolean;
  /** Current venue's price multiplier: a mission's earn target scales with it. */
  priceMult: number;
  starsTotal: number;
  venueIndex: number;
  /** Crates opened since the last call. */
  crates: number;
}

/** Amount to reach. Missions scale `earn` with the venue; achievements are absolute. */
export function goalTarget(goal: AchievementGoal, priceMult = 1): number {
  switch (goal.kind) {
    case 'earn': return Math.pow(10, goal.amountLog10) * priceMult;
    case 'reachMilestone': return 1;
    case 'playMinutes': case 'noLeaves': return goal.minutes * 60;
    case 'stars': return goal.total;
    case 'venue': return goal.index;
    default: return goal.count;
  }
}

/** New progress after this frame's events (capped at the target; a done goal stays done). */
export function goalStep(goal: AchievementGoal, progress: number, events: readonly SimEvent[], ctx: ProgressCtx, target: number): number {
  if (progress >= target) return target;
  let p = progress;
  const count = (f: (e: SimEvent) => number) => { for (const e of events) p += f(e); };
  switch (goal.kind) {
    case 'serve': count((e) => (e.type === 'CustomerServed' ? 1 : 0)); break;
    case 'rushServe': if (ctx.rush) count((e) => (e.type === 'CustomerServed' ? 1 : 0)); break;
    case 'earn': count((e) => (e.type === 'CashCollected' || e.type === 'CashBanked' ? e.amount : 0)); break;
    case 'unlockPads': count((e) => (e.type === 'PadUnlocked' ? 1 : 0)); break;
    case 'hire': count((e) => (e.type === 'StaffHired' && (!goal.role || e.role === goal.role) ? 1 : 0)); break;
    case 'levelUps': count((e) => (e.type === 'StationLeveled' ? e.to - e.from : 0)); break;
    case 'reachMilestone': count((e) => (e.type === 'MilestoneReached' && e.level >= goal.level ? 1 : 0)); break;
    case 'serveCritic': count((e) => (e.type === 'StarBonus' && e.reason === 'critic' ? 1 : 0)); break;
    case 'collectStacks': count((e) => (e.type === 'CashCollected' ? 1 : 0)); break;
    case 'openCrate': p += ctx.crates; break;
    case 'playMinutes': p += ctx.dtSec; break;
    case 'noLeaves': p = events.some((e) => e.type === 'CustomerLeft') ? 0 : p + ctx.dtSec; break;
    case 'stars': p = ctx.starsTotal; break;
    case 'venue': p = ctx.venueIndex; break;
  }
  return Math.min(target, p);
}

export function trackProgress(h: ProgressHost, events: readonly SimEvent[], ctx: ProgressCtx): void {
  for (const m of h.daily.missions) {
    const def = missionById(m.id);
    if (def && !m.claimed) m.progress = goalStep(def.goal, m.progress, events, ctx, goalTarget(def.goal, ctx.priceMult));
  }
  for (const a of ACHIEVEMENTS) {
    const t = (h.achievements[a.id] ??= { progress: 0, claimed: false });
    if (!t.claimed) t.progress = goalStep(a.goal, t.progress, events, ctx, goalTarget(a.goal));
  }
}

export const missionDone = (m: MissionTrack, priceMult: number): boolean => {
  const def = missionById(m.id);
  return !!def && m.progress >= goalTarget(def.goal, priceMult);
};
export const achievementDone = (id: string, t: Track | undefined): boolean => {
  const def = achievementById(id);
  return !!def && !!t && t.progress >= goalTarget(def.goal);
};

/** Claim a finished mission / achievement once; returns the gems to pay (0 if not claimable). */
export function claimMission(h: ProgressHost, index: number, priceMult: number): number {
  const m = h.daily.missions[index];
  if (!m || m.claimed || !missionDone(m, priceMult)) return 0;
  m.claimed = true;
  return missionById(m.id)?.rewardGems ?? 0;
}
export function claimAchievement(h: ProgressHost, id: string): number {
  const t = h.achievements[id];
  if (!t || t.claimed || !achievementDone(id, t)) return 0;
  t.claimed = true;
  return achievementById(id)?.rewardGems ?? 0;
}

/** Three missions of different kinds, drawn from the local date (and the save seed, so players differ). */
export function drawMissions(date: string, seed: number, count = 3): MissionDef[] {
  const rng = new Rng(hashString(date, seed >>> 0));
  const pool = [...MISSIONS];
  for (let i = pool.length - 1; i > 0; i--) { const j = rng.int(i + 1); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
  const out: MissionDef[] = [];
  for (const m of pool) if (out.length < count && !out.some((o) => o.goal.kind === m.goal.kind)) out.push(m);
  return out;
}
