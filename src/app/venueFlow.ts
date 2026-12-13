// Venue transition (PRD v1.1 §3.2 OPEN Q1 default, ARCHITECTURE §4.8, T17). DOM-free so it is unit-tested.
// - Open: five stars and cash ≥ the next venue's fee. Cash resets to the new venue's seed cash; gems, cards, Golden
//   Stars and Michelin carry over. The venue left keeps paying 5% of its staff income at leave as royalty.
// - Visit: a past venue is shown view-only (World.viewOnly: only the owner walks) and the save is not touched; RETURN
//   reloads the current venue from the save.
// - Progress for the SDK: 20% per venue completed + 4% per star of the current venue, monotonic (the adapter keeps it so).
import { newVenueSave, type SaveV1 } from '../core/SaveManager';
import { VENUES, venueById } from '../data/venues';
import type { VenueDef, VenueId } from '../data/types';
import { royaltyPerSec } from '../sim/economy';
import type { World } from '../sim/World';
import { venueStateFromSave, type Progress } from './progress';

export type VenueStatus = 'current' | 'past' | 'next' | 'locked';
export interface VenueRow {
  def: VenueDef;
  status: VenueStatus;
  stars: number;
  /** The world is showing this venue (current, or a past venue being visited). */
  shown: boolean;
  open?: OpenCheck;
}
export interface OpenCheck { ok: boolean; fee: number; needStars: boolean; needCash: boolean }

const home = (save: SaveV1): VenueDef => venueById(save.currentVenue) ?? VENUES[0]!;

export function nextVenueOf(def: VenueDef): VenueDef | undefined { return VENUES.find((v) => v.index === def.index + 1); }

/** Can the next venue be opened now (from the current venue, not while visiting)? */
export function openCheck(world: World, save: SaveV1): OpenCheck | null {
  const cur = home(save), next = nextVenueOf(cur);
  if (!next) return null;
  const stars = world.viewOnly ? save.venues[cur.id]?.stars ?? 0 : world.state.venue?.stars ?? 0;
  const needStars = stars < 5, needCash = world.state.cash < next.franchiseFee;
  return { ok: !needStars && !needCash && !world.viewOnly, fee: next.franchiseFee, needStars, needCash };
}

export function venueRows(world: World, save: SaveV1): VenueRow[] {
  const cur = home(save);
  return VENUES.map((def) => {
    const status: VenueStatus = def.index === cur.index ? 'current' : def.index < cur.index ? 'past'
      : def.index === cur.index + 1 ? 'next' : 'locked';
    const stars = def.id === cur.id && !world.viewOnly ? world.state.venue?.stars ?? 0 : save.venues[def.id]?.stars ?? 0;
    const row: VenueRow = { def, status, stars, shown: world.venueDef?.id === def.id };
    if (status === 'next') row.open = openCheck(world, save) ?? undefined;
    return row;
  });
}

/** Leave the current venue for the next one. Returns the new venue, or null when not allowed. */
export function openNextVenue(world: World, progress: Progress, save: SaveV1): VenueDef | null {
  const chk = openCheck(world, save), cur = world.venueDef;
  const next = cur ? nextVenueOf(cur) : undefined;
  if (!chk?.ok || !cur || !next) return null;
  progress.capture(world);
  const left = save.venues[cur.id] ?? newVenueSave();
  left.autoIncomeAtLeave = world.autoIncomePerSec();
  save.venues[cur.id] = left;
  const royalty = royaltyPerSec(Object.values(save.venues).map((v) => v?.autoIncomeAtLeave ?? 0));
  save.royaltyPerSec = royalty;
  world.state.royaltyPerSec = royalty;
  world.state.cash = 0;                              // loadVenue adds the new venue's seed cash
  world.state.autoIncome.fill(0);
  world.state.hint = null;
  save.currentVenue = next.id;
  world.loadVenue(next);
  progress.capture(world);
  return next;
}

/** Show a past venue view-only. The current venue's progress is saved first and nothing is written while visiting. */
export function visitVenue(world: World, progress: Progress, save: SaveV1, id: VenueId): boolean {
  const def = venueById(id), cur = home(save), vs = save.venues[id];
  if (!def || !vs || def.index >= cur.index) return false;
  if (!world.viewOnly) progress.capture(world);
  world.viewOnly = true;
  world.state.hint = null;
  world.loadVenue(def, venueStateFromSave(def, vs));
  return true;
}

/** Back from a visit to the current venue, as saved. */
export function returnHome(world: World, save: SaveV1): void {
  if (!world.viewOnly) return;
  const def = home(save), vs = save.venues[def.id];
  world.viewOnly = false;
  world.loadVenue(def, vs ? venueStateFromSave(def, vs) : undefined);
}

/** reportGameCompletedPercentage: 20% per venue completed + 4% per star of the current venue. */
export function completedPercent(world: World, save: SaveV1): number {
  const cur = home(save);
  const stars = world.viewOnly ? save.venues[cur.id]?.stars ?? 0 : world.state.venue?.stars ?? 0;
  return Math.min(100, (cur.index - 1) * 20 + stars * 4);
}

/** setGameContext (PRD v1.1 §5): venue, stars, cash order of magnitude. */
export function gameContext(world: World, save: SaveV1): Record<string, string | number> {
  const cur = home(save);
  const stars = world.viewOnly ? save.venues[cur.id]?.stars ?? 0 : world.state.venue?.stars ?? 0;
  return { venue: cur.id, stars, cashLog10: Math.floor(Math.log10(Math.max(1, world.state.cash))) };
}
