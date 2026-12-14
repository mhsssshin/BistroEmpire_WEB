// Daily missions (20, three a day), achievements (25) and the 7-day login calendar (DATA_SCHEMAS §6, PRD v1.1 §3.5,
// T20). Gem rewards are the non-ad gem income of BALANCE B9 together with the star gems (balance.gems.perStar).
// Text comes from the locale by kind (`mission.<kind>`), so the tables hold only goals and rewards.
import type { AchievementDef, LoginDay, MissionDef } from './types';

export const MISSIONS: readonly MissionDef[] = [
  { id: 'serve-30', goal: { kind: 'serve', count: 30 }, rewardGems: 10 },
  { id: 'serve-60', goal: { kind: 'serve', count: 60 }, rewardGems: 15 },
  { id: 'serve-100', goal: { kind: 'serve', count: 100 }, rewardGems: 15 },
  { id: 'earn-3', goal: { kind: 'earn', amountLog10: 3 }, rewardGems: 10 },
  { id: 'earn-4', goal: { kind: 'earn', amountLog10: 4 }, rewardGems: 15 },
  { id: 'pads-2', goal: { kind: 'unlockPads', count: 2 }, rewardGems: 10 },
  { id: 'pads-4', goal: { kind: 'unlockPads', count: 4 }, rewardGems: 15 },
  { id: 'hire-1', goal: { kind: 'hire', count: 1 }, rewardGems: 10 },
  { id: 'hire-3', goal: { kind: 'hire', count: 3 }, rewardGems: 15 },
  { id: 'levels-10', goal: { kind: 'levelUps', count: 10 }, rewardGems: 10 },
  { id: 'levels-25', goal: { kind: 'levelUps', count: 25 }, rewardGems: 10 },
  { id: 'milestone-10', goal: { kind: 'reachMilestone', level: 10 }, rewardGems: 10 },
  { id: 'milestone-25', goal: { kind: 'reachMilestone', level: 25 }, rewardGems: 15 },
  { id: 'critic-1', goal: { kind: 'serveCritic', count: 1 }, rewardGems: 10 },
  { id: 'rush-10', goal: { kind: 'rushServe', count: 10 }, rewardGems: 10 },
  { id: 'stacks-20', goal: { kind: 'collectStacks', count: 20 }, rewardGems: 10 },
  { id: 'stacks-50', goal: { kind: 'collectStacks', count: 50 }, rewardGems: 10 },
  { id: 'crate-1', goal: { kind: 'openCrate', count: 1 }, rewardGems: 10 },
  { id: 'play-15', goal: { kind: 'playMinutes', minutes: 15 }, rewardGems: 10 },
  { id: 'noleaves-5', goal: { kind: 'noLeaves', minutes: 5 }, rewardGems: 10 },
];

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'serve-250', goal: { kind: 'serve', count: 250 }, rewardGems: 5 },
  { id: 'serve-1000', goal: { kind: 'serve', count: 1000 }, rewardGems: 10 },
  { id: 'serve-10000', goal: { kind: 'serve', count: 10000 }, rewardGems: 25 },
  { id: 'earn-5', goal: { kind: 'earn', amountLog10: 5 }, rewardGems: 5 },
  { id: 'earn-6', goal: { kind: 'earn', amountLog10: 6 }, rewardGems: 10 },
  { id: 'earn-9', goal: { kind: 'earn', amountLog10: 9 }, rewardGems: 15 },
  { id: 'earn-12', goal: { kind: 'earn', amountLog10: 12 }, rewardGems: 25 },
  { id: 'pads-10', goal: { kind: 'unlockPads', count: 10 }, rewardGems: 5 },
  { id: 'pads-20', goal: { kind: 'unlockPads', count: 20 }, rewardGems: 10 },
  { id: 'pads-50', goal: { kind: 'unlockPads', count: 50 }, rewardGems: 20 },
  { id: 'hire-5', goal: { kind: 'hire', count: 5 }, rewardGems: 5 },
  { id: 'hire-10', goal: { kind: 'hire', count: 10 }, rewardGems: 10 },
  { id: 'hire-25', goal: { kind: 'hire', count: 25 }, rewardGems: 20 },
  { id: 'levels-100', goal: { kind: 'levelUps', count: 100 }, rewardGems: 5 },
  { id: 'levels-500', goal: { kind: 'levelUps', count: 500 }, rewardGems: 15 },
  { id: 'milestone-50', goal: { kind: 'reachMilestone', level: 50 }, rewardGems: 10 },
  { id: 'critic-1', goal: { kind: 'serveCritic', count: 1 }, rewardGems: 5 },
  { id: 'critic-10', goal: { kind: 'serveCritic', count: 10 }, rewardGems: 10 },
  { id: 'stars-5', goal: { kind: 'stars', total: 5 }, rewardGems: 10 },
  { id: 'stars-15', goal: { kind: 'stars', total: 15 }, rewardGems: 20 },
  { id: 'stars-25', goal: { kind: 'stars', total: 25 }, rewardGems: 40 },
  { id: 'venue-2', goal: { kind: 'venue', index: 2 }, rewardGems: 10 },
  { id: 'venue-3', goal: { kind: 'venue', index: 3 }, rewardGems: 20 },
  { id: 'venue-5', goal: { kind: 'venue', index: 5 }, rewardGems: 40 },
  { id: 'crate-10', goal: { kind: 'openCrate', count: 10 }, rewardGems: 10 },
];

/** Day 1..7, then it repeats (PRD v1.1 §3.5: gems, a free crate, boost time). */
export const LOGIN_DAYS: readonly LoginDay[] = [
  { day: 1, reward: { gems: 10 } },
  { day: 2, reward: { crate: 1 } },
  { day: 3, reward: { gems: 20 } },
  { day: 4, reward: { boostMinutes: 5 } },
  { day: 5, reward: { gems: 30 } },
  { day: 6, reward: { crate: 1 } },
  { day: 7, reward: { gems: 50, boostMinutes: 5 } },
];

export const missionById = (id: string): MissionDef | undefined => MISSIONS.find((m) => m.id === id);
export const achievementById = (id: string): AchievementDef | undefined => ACHIEVEMENTS.find((a) => a.id === id);
