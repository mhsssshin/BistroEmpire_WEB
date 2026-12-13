// What the HUD "Next ★" line and the Star Review card say (PRD v1.1 §3.2, §4.2; T16). Pure functions of the world
// state, unit-tested without a DOM.
import { balance } from '../data/balance';
import { t } from '../data/locales';
import type { StarGoal } from '../data/types';
import { goalProgress, nextStarGoal, type CondProgress } from '../sim/systems/Stars';
import type { World } from '../sim/World';
import { formatCash, formatDuration } from './format';

function condText(p: CondProgress): string {
  const c = p.cond;
  switch (c.kind) {
    case 'stations': return t('star.cond.stations', { n: c.n });
    case 'hires': return c.role ? t(`star.cond.hires.${c.role}`, { n: c.n }) : t('star.cond.hires', { n: c.n });
    case 'tables': return t('star.cond.tables', { n: c.n });
    case 'levels': return t('star.cond.levels', { n: c.level });
    case 'earned': return t('star.cond.earned', { v: formatCash(c.amount) });
  }
}

function amount(p: CondProgress, v: number): string { return p.cond.kind === 'earned' ? formatCash(v) : String(v); }

/** "4 dishes + 1 Runner (3/4)": every condition, then the progress of the first one still open. */
export function goalText(w: World, goal: StarGoal): string {
  const v = w.state.venue, def = w.venueDef;
  if (!v || !def) return '';
  const ps = goalProgress(goal, v, def);
  const open = ps.find((p) => !p.done);
  const text = ps.map(condText).join(' + ');
  return open ? `${text} (${amount(open, open.have)}/${amount(open, open.need)})` : text;
}

/** The HUD line under the next-pad goal. */
export function starGoalLine(w: World): string {
  const v = w.state.venue, def = w.venueDef;
  if (!v || !def) return '';
  const goal = nextStarGoal(v, def);
  return goal ? t('star.next', { n: v.stars + 1, goal: goalText(w, goal) }) : t('star.allDone');
}

export interface StarReviewModel { star: number; timeText: string; incomeText: string; goldenText: string; nextText: string }

/** Star Review card for the star just earned: time since the previous star, income now, Golden Stars, next goal. */
export function starReviewModel(w: World, star: number, perSec: number): StarReviewModel {
  const v = w.state.venue, def = w.venueDef;
  const at = v?.starAt ?? [];
  const sec = (at[star - 1] ?? 0) - (star >= 2 ? at[star - 2] ?? 0 : 0);
  const gs = w.state.goldenStars;
  const goal = v && def ? nextStarGoal(v, def) : null;
  return {
    star,
    timeText: t('star.review.time', { v: formatDuration(sec) }),
    incomeText: t('star.review.income', { v: formatCash(perSec) }),
    goldenText: t('star.review.golden', { n: gs, pct: Math.round(gs * balance.goldenStarPer * 100) }),
    nextText: goal ? t('star.review.next', { goal: goalText(w, goal) }) : t('star.allDone'),
  };
}
