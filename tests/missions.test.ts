// T20: mission pool and draw (3 a day, date-seeded, no duplicate kinds), event-driven progress for every goal kind,
// claims pay once, achievements, star gems, gem boost and Michelin.
import { test, eq, assert, deepEq } from './harness';
import { ACHIEVEMENTS, LOGIN_DAYS, MISSIONS } from '../src/data/missions';
import { VENUE_1 } from '../src/data/venues';
import { balance } from '../src/data/balance';
import type { AchievementGoal } from '../src/data/types';
import type { SimEvent } from '../src/sim/events';
import { claimAchievement, claimMission, drawMissions, goalStep, goalTarget, trackProgress, type ProgressCtx } from '../src/sim/missions';
import { World } from '../src/sim/World';
import { stepStars } from '../src/sim/systems/Stars';
import { buildVenueState } from '../src/sim/venueState';

const ctx = (p: Partial<ProgressCtx> = {}): ProgressCtx => ({ dtSec: 0, rush: false, priceMult: 1, starsTotal: 0, venueIndex: 1, crates: 0, ...p });

test('missions: pool of 20, 25 achievements, 7 login days; ids unique', () => {
  eq(MISSIONS.length, 20); eq(ACHIEVEMENTS.length, 25); eq(LOGIN_DAYS.length, 7);
  eq(new Set(MISSIONS.map((m) => m.id)).size, 20); eq(new Set(ACHIEVEMENTS.map((m) => m.id)).size, 25);
  assert(MISSIONS.every((m) => m.rewardGems > 0) && ACHIEVEMENTS.every((m) => m.rewardGems > 0));
});

test('missions: 3 a day, same date + seed ⇒ same draw, never two of a kind, days differ', () => {
  const seen = new Set<string>();
  for (let d = 1; d <= 60; d++) {
    const date = `2027-01-${String(((d - 1) % 28) + 1).padStart(2, '0')}`;
    const a = drawMissions(date, 7), b = drawMissions(date, 7);
    eq(a.length, 3);
    deepEq(a.map((m) => m.id), b.map((m) => m.id));
    eq(new Set(a.map((m) => m.goal.kind)).size, 3, `${date} kinds`);
    seen.add(a.map((m) => m.id).join());
  }
  assert(seen.size >= 20, `variety ${seen.size}`);
  assert(drawMissions('2027-01-01', 7).map((m) => m.id).join() !== drawMissions('2027-01-01', 8).map((m) => m.id).join()
    || drawMissions('2027-01-02', 7).map((m) => m.id).join() !== drawMissions('2027-01-02', 8).map((m) => m.id).join(), 'seed matters');
});

test('missions: progress is event-driven for every goal kind', () => {
  const ev = (...e: SimEvent[]) => e;
  const served: SimEvent = { type: 'CustomerServed', id: 1, station: 'skewers' };
  const cases: [AchievementGoal, SimEvent[], Partial<ProgressCtx>, number][] = [
    [{ kind: 'serve', count: 30 }, ev(served, served), {}, 2],
    [{ kind: 'rushServe', count: 10 }, ev(served), { rush: true }, 1],
    [{ kind: 'rushServe', count: 10 }, ev(served), { rush: false }, 0],
    [{ kind: 'earn', amountLog10: 3 }, ev({ type: 'CashCollected', table: 't', amount: 40, x: 0, y: 0 }, { type: 'CashBanked', table: 't', amount: 2, x: 0, y: 0 }), {}, 42],
    [{ kind: 'unlockPads', count: 2 }, ev({ type: 'PadUnlocked', pad: 'p', effect: 'decor' }), {}, 1],
    [{ kind: 'hire', count: 3, role: 'runner' }, ev({ type: 'StaffHired', role: 'chef', count: 1 }, { type: 'StaffHired', role: 'runner', count: 1 }), {}, 1],
    [{ kind: 'levelUps', count: 10 }, ev({ type: 'StationLeveled', station: 's', from: 2, to: 7, cost: 1 }), {}, 5],
    [{ kind: 'reachMilestone', level: 25 }, ev({ type: 'MilestoneReached', station: 's', level: 25, tier: 2 }), {}, 1],
    [{ kind: 'reachMilestone', level: 25 }, ev({ type: 'MilestoneReached', station: 's', level: 10, tier: 1 }), {}, 0],
    [{ kind: 'serveCritic', count: 1 }, ev({ type: 'StarBonus', amount: 1, reason: 'critic' }), {}, 1],
    [{ kind: 'collectStacks', count: 20 }, ev({ type: 'CashCollected', table: 't', amount: 1, x: 0, y: 0 }), {}, 1],
    [{ kind: 'openCrate', count: 1 }, [], { crates: 1 }, 1],
    [{ kind: 'playMinutes', minutes: 15 }, [], { dtSec: 2.5 }, 2.5],
    [{ kind: 'stars', total: 5 }, [], { starsTotal: 4 }, 4],
    [{ kind: 'venue', index: 2 }, [], { venueIndex: 2 }, 2],
  ];
  for (const [goal, events, c, want] of cases) eq(goalStep(goal, 0, events, ctx(c), goalTarget(goal)), want, JSON.stringify(goal));
  // no leaves: the streak resets on a sad leave; a finished goal stays finished
  const nl: AchievementGoal = { kind: 'noLeaves', minutes: 5 };
  eq(goalStep(nl, 100, [], ctx({ dtSec: 1 }), 300), 101);
  eq(goalStep(nl, 100, [{ type: 'CustomerLeft', id: 1, reason: 'queue' }], ctx({ dtSec: 1 }), 300), 0);
  eq(goalStep(nl, 300, [{ type: 'CustomerLeft', id: 1, reason: 'queue' }], ctx(), 300), 300);
  // a mission's earn target scales with the venue
  eq(goalTarget({ kind: 'earn', amountLog10: 3 }, 4), 4000);
});

test('missions: claims pay once, only when done; achievements track lifetime', () => {
  const h = { daily: { missions: [{ id: 'hire-1', progress: 0, claimed: false }, { id: 'serve-30', progress: 0, claimed: false }] },
    achievements: {} as Record<string, { progress: number; claimed: boolean }> };
  eq(claimMission(h, 0, 1), 0, 'not done');
  trackProgress(h, [{ type: 'StaffHired', role: 'chef', count: 1 }], ctx());
  eq(claimMission(h, 0, 1), 10);
  eq(claimMission(h, 0, 1), 0, 'claimed once');
  eq(h.daily.missions[1]!.progress, 0);
  trackProgress(h, [], ctx({ starsTotal: 5 }));
  eq(claimAchievement(h, 'stars-5'), 10);
  eq(claimAchievement(h, 'stars-5'), 0);
  eq(claimAchievement(h, 'stars-15'), 0);
});

test('gems: every star pays balance.gems.perStar; gem boost and Michelin are commands', () => {
  const v = buildVenueState(VENUE_1);
  const s = { venue: v, tick: 0, goldenStars: 0, playBaseSec: 0, gems: 0 };
  v.stationLevels[VENUE_1.stations[1]!] = 1;   // ★1: two dishes
  stepStars(s, VENUE_1, () => {});
  eq(v.stars, 1); eq(s.gems, balance.gems.perStar);
  const w = new World(3); w.loadVenue(VENUE_1);
  w.state.gems = 14;
  eq(w.execute({ kind: 'buyBoost' }).ok, false, '15◆ needed');
  w.state.gems = 100;
  eq(w.execute({ kind: 'buyBoost' }).ok, true);
  eq(w.state.boostTicks, 5 * 3600); eq(w.state.gems, 85);
  eq(w.execute({ kind: 'buyBoost' }).ok, true);                 // 5 min ≤ 10 min left: allowed → 10 min
  eq(w.execute({ kind: 'buyBoost' }).ok, true);                 // 10 min ≤ 10: allowed → 15 min (cap)
  eq(w.execute({ kind: 'buyBoost' }).ok, false, 'more than 10 min left');
  eq(w.state.boostTicks, 15 * 3600); eq(w.state.gems, 55);
  const base = w.profitMult();
  for (let i = 0; i < 60; i++) w.tick();
  eq(w.state.boostTicks, 15 * 3600 - 60);
  w.state.boostTicks = 0;
  eq(Math.round(base / w.profitMult() * 1000), 2000, 'boost doubles profit');
  w.state.gems = 1000;
  eq(w.execute({ kind: 'buyMichelin' }).ok, true); eq(w.state.gems, 900); eq(w.state.michelinLevel, 1);
  eq(Math.round(w.profitMult() * 1e6), Math.round(1.1 * 1e6));
  for (let i = 0; i < 4; i++) w.execute({ kind: 'buyMichelin' });
  eq(w.state.michelinLevel, 3, '1000◆ buys 100 + 200 + 400; 800 does not fit in the 300 left'); eq(w.state.gems, 300);
  w.state.gems = 5000;
  eq(w.execute({ kind: 'buyMichelin' }).ok, true); eq(w.execute({ kind: 'buyMichelin' }).ok, true);
  eq(w.execute({ kind: 'buyMichelin' }).ok, false, 'max 5'); eq(w.state.gems, 5000 - 800 - 1600);
});
