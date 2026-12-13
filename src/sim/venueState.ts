// Saved/hashed per-venue state (subset of DATA_SCHEMAS VenueSave; app/progress.ts maps it to the save) and how a venue
// visit builds it: fresh, or resumed from a saved state (T09). Split out of World.ts (T16) to keep modules small.
import type { StaffRole, VenueDef, VenueId } from '../data/types';
import { freshStaffLevels, staffCap, type StaffLevels } from './systems/Staff';
import { freshTable, type TableState } from './systems/Tables';

export interface VenueState {
  id: VenueId;
  layoutVersion: number;
  tables: TableState[];
  padsDone: string[];
  /** Cash already paid into unfinished pads (partial progress is kept). */
  padPaid: Record<string, number>;
  /** Staff hired through pads (T11 spawns them). */
  hires: Record<StaffRole, number>;
  /** 0 = locked; the first station starts at level 1. */
  stationLevels: Record<string, number>;
  /** Staff upgrade levels per role (T11). */
  staffLv: StaffLevels;
  /** Cash banked in this venue, all visits (star goals, T16). */
  earned: number;
  /** Stars earned (0..5) and when, in total play seconds (Star Review "time taken", T16). */
  stars: number;
  starAt: number[];
}

/**
 * Fresh: initial tables, the first station at level 1, nothing done. Resumed: the saved state over the fresh one;
 * tables follow the layout (saved flags and cash carry over, occupants never do); hires are capped by the venue.
 */
export function buildVenueState(def: VenueDef, saved?: VenueState): VenueState {
  const fresh: VenueState = {
    id: def.id,
    layoutVersion: def.layout.version,
    tables: def.layout.tables.map(freshTable),
    padsDone: [],
    padPaid: {},
    hires: { chef: 0, runner: 0, cashier: 0 },
    stationLevels: Object.fromEntries(def.stations.map((id, i) => [id, i === 0 ? 1 : 0])),
    staffLv: freshStaffLevels(),
    earned: 0,
    stars: 0,
    starAt: [],
  };
  if (!saved) return fresh;
  const v: VenueState = {
    ...fresh, ...saved, padPaid: { ...(saved.padPaid ?? {}) }, hires: { ...fresh.hires, ...(saved.hires ?? {}) },
    staffLv: saved.staffLv ? JSON.parse(JSON.stringify(saved.staffLv)) as StaffLevels : fresh.staffLv,
    layoutVersion: def.layout.version, starAt: [...(saved.starAt ?? [])],
  };
  for (const r of ['chef', 'runner', 'cashier'] as const) v.hires[r] = Math.min(v.hires[r], staffCap(r, def));
  v.tables = def.layout.tables.map((td) => {
    const s = saved.tables.find((x) => x.id === td.id);
    const t = freshTable(td);
    if (s) { t.unlocked = s.unlocked; t.clean = s.clean ?? true; t.cash = s.cash ?? 0; }
    return t;
  });
  return v;
}
