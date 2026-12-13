// MISSIONS panel view model (T20): today's three missions, the 7-day calendar and the achievements (claimable
// first, then by progress).
import { ACHIEVEMENTS, LOGIN_DAYS, missionById } from '../data/missions';
import { t } from '../data/locales';
import type { AchievementGoal } from '../data/types';
import type { SaveV1 } from '../core/SaveManager';
import { goalTarget } from '../sim/missions';
import { formatCash } from './format';

export interface GoalRow { key: string; text: string; prog: string; frac: number; gems: number; done: boolean; claimed: boolean }
export interface CalDay { day: number; text: string; state: 'past' | 'today' | 'next' }
export interface MissionsModel { missions: GoalRow[]; calendar: CalDay[]; achievements: GoalRow[] }

export function goalText(goal: AchievementGoal, target: number): string {
  const n = goal.kind === 'playMinutes' || goal.kind === 'noLeaves' ? target / 60 : target;
  return t(`mission.${goal.kind}`, { n, v: formatCash(target) });
}
function progText(goal: AchievementGoal, p: number, target: number): string {
  if (goal.kind === 'earn') return `${formatCash(p)} / ${formatCash(target)}`;
  if (goal.kind === 'playMinutes' || goal.kind === 'noLeaves') return `${Math.floor(p / 60)} / ${target / 60} min`;
  return `${Math.floor(p)} / ${target}`;
}
function row(key: string, goal: AchievementGoal, target: number, p: number, gems: number, claimed: boolean): GoalRow {
  return { key, text: goalText(goal, target), prog: progText(goal, Math.min(p, target), target), frac: Math.min(1, p / target),
    gems, done: p >= target, claimed };
}

export function loginRewardText(day: number): string {
  const r = LOGIN_DAYS[day - 1]?.reward ?? {};
  const parts: string[] = [];
  if (r.gems) parts.push(`◆${r.gems}`);
  if (r.crate) parts.push(t('login.crate'));
  if (r.boostMinutes) parts.push(t('login.boost', { n: r.boostMinutes }));
  return parts.join(' + ');
}

export function missionsModel(save: SaveV1, priceMult: number): MissionsModel {
  const missions = save.daily.missions.flatMap((m, i) => {
    const def = missionById(m.id);
    return def ? [row(String(i), def.goal, goalTarget(def.goal, priceMult), m.progress, def.rewardGems, m.claimed)] : [];
  });
  const today = save.daily.loginDay;
  const calendar = LOGIN_DAYS.map((d) => ({ day: d.day, text: loginRewardText(d.day),
    state: (d.day < today ? 'past' : d.day === today ? 'today' : 'next') as CalDay['state'] }));
  const achievements = ACHIEVEMENTS.map((a) => {
    const tr = save.achievements[a.id];
    return row(a.id, a.goal, goalTarget(a.goal), tr?.progress ?? 0, a.rewardGems, tr?.claimed ?? false);
  }).sort((x, y) => Number(y.done && !y.claimed) - Number(x.done && !x.claimed) || Number(x.claimed) - Number(y.claimed) || y.frac - x.frac);
  return { missions, calendar, achievements };
}
