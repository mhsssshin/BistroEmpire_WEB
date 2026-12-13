// Stars and Golden Stars (PRD v1.1 §3.2 G1/G3, T16). Each venue has five data-defined goals; star n is earned when goal
// n holds, in order. Goals read the venue state only (stations, hires, tables, levels, `earned`), so a save resumes them
// exactly. Each star adds a Golden Star (capped): `× (1 + 0.10 × GS)` on all dish prices (economy.globalMult); the
// count is recomputed from the saved stars on load (goldenStarsFrom).
import { balance } from '../../data/balance';
import type { StarCond, StarGoal, VenueDef } from '../../data/types';
import type { SimEvent } from '../events';
import type { VenueState } from '../venueState';

export interface CondProgress { cond: StarCond; have: number; need: number; done: boolean }

/** How far one condition is (have / need), from the venue state. */
export function condProgress(cond: StarCond, v: VenueState, def: VenueDef): CondProgress {
  let have = 0, need = 0;
  switch (cond.kind) {
    case 'stations': have = def.stations.filter((s) => (v.stationLevels[s] ?? 0) > 0).length; need = cond.n; break;
    case 'hires': have = cond.role ? v.hires[cond.role] : v.hires.chef + v.hires.runner + v.hires.cashier; need = cond.n; break;
    case 'tables': have = v.tables.filter((t) => t.unlocked).length; need = cond.n; break;
    case 'levels': have = Math.min(...def.stations.map((s) => v.stationLevels[s] ?? 0)); need = cond.level; break;
    case 'earned': have = v.earned; need = cond.amount; break;
  }
  return { cond, have: Math.min(have, need), need, done: have >= need };
}

export function goalProgress(goal: StarGoal, v: VenueState, def: VenueDef): CondProgress[] {
  return goal.conds.map((c) => condProgress(c, v, def));
}

/** The goal for the next star, or null at five stars. */
export function nextStarGoal(v: VenueState, def: VenueDef): StarGoal | null {
  return v.stars < def.starGoals.length ? def.starGoals[v.stars] ?? null : null;
}

export function goldenStarsFrom(starsPerVenue: readonly number[]): number {
  return Math.min(balance.goldenStarMax, starsPerVenue.reduce((a, b) => a + Math.max(0, Math.min(5, b)), 0));
}

interface StarWorld { venue: VenueState | null; tick: number; goldenStars: number; playBaseSec: number; gems: number }

/** Award every star whose goal now holds (in order); one StarEarned each. Called once per tick. */
export function stepStars(s: StarWorld, def: VenueDef, emit: (e: SimEvent) => void): void {
  const v = s.venue;
  if (!v) return;
  for (let goal = nextStarGoal(v, def); goal; goal = nextStarGoal(v, def)) {
    if (!goalProgress(goal, v, def).every((p) => p.done)) return;
    v.stars++;
    v.starAt.push(Math.round((s.playBaseSec + s.tick / balance.fixedHz) * 10) / 10);
    s.goldenStars = Math.min(balance.goldenStarMax, s.goldenStars + 1);
    s.gems += balance.gems.perStar;                                    // PRD v1.1 §3.1: stars pay gems
    emit({ type: 'StarEarned', venue: v.id, star: v.stars, goldenStars: s.goldenStars });
  }
}
