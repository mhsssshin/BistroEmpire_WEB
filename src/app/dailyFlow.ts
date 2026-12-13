// Daily missions, achievements and the login calendar on the app side (T20): the wall clock (injected Clock) rolls
// the day; each frame's drained events move the progress; claims pay gems into the World and save at once. The
// login reward is granted when the day rolls (gems, a crate opened on the spot, boost minutes up to the cap).
import type { SaveV1 } from '../core/SaveManager';
import type { LoginDay } from '../data/types';
import { rollDaily } from '../sim/daily';
import { achievementDone, claimAchievement, claimMission, missionDone, trackProgress } from '../sim/missions';
import type { SimEvent } from '../sim/events';
import { boostCapTicks } from '../sim/systems/Boost';
import type { World } from '../sim/World';
import { balance } from '../data/balance';
import { openCrate, type CrateOutcome } from './cardFlow';

export interface LoginGrant { day: LoginDay; crate: CrateOutcome | null }

/** Roll the day if the local date moved forward; returns the login reward granted, if any. */
export function startDay(save: SaveV1, world: World, today: string, now: number): LoginGrant | null {
  const r = rollDaily(save.daily, today, save.seed);
  if (!r.login) return null;
  const rw = r.login.reward;
  if (rw.gems) world.state.gems += rw.gems;
  if (rw.boostMinutes) world.state.boostTicks = Math.min(boostCapTicks(), world.state.boostTicks + rw.boostMinutes * 60 * balance.fixedHz);
  const crate = rw.crate ? openCrate(save, world, now, 'gift') : null;
  return { day: r.login, crate };
}

export const starsTotal = (save: SaveV1, world: World): number => {
  let n = 0;
  for (const [id, v] of Object.entries(save.venues)) n += id === world.state.venue?.id ? world.state.venue.stars : v?.stars ?? 0;
  if (world.state.venue && !save.venues[world.state.venue.id as keyof typeof save.venues]) n += world.state.venue.stars;
  return n;
};

export function feedProgress(save: SaveV1, world: World, events: readonly SimEvent[], dtSec: number, crates = 0): void {
  if (world.viewOnly) return;
  trackProgress(save, events, { dtSec, rush: world.state.rush.kind !== null, priceMult: world.venueDef?.priceMult ?? 1,
    starsTotal: starsTotal(save, world), venueIndex: world.venueDef?.index ?? 1, crates });
}

export function claimDaily(save: SaveV1, world: World, index: number): boolean {
  const g = claimMission(save, index, world.venueDef?.priceMult ?? 1);
  world.state.gems += g;
  return g > 0;
}
export function claimAch(save: SaveV1, world: World, id: string): boolean {
  const g = claimAchievement(save, id);
  world.state.gems += g;
  return g > 0;
}

/** Finished and unclaimed missions + achievements (the HUD badge). */
export function claimable(save: SaveV1, world: World): number {
  const pm = world.venueDef?.priceMult ?? 1;
  return save.daily.missions.filter((m) => !m.claimed && missionDone(m, pm)).length
    + Object.entries(save.achievements).filter(([id, t]) => !t.claimed && achievementDone(id, t)).length;
}
