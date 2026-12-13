// Save manager (T09, ARCHITECTURE §7, DATA_SCHEMAS §9). One key, JSON, schema version `v`, migration chain, sanitize,
// never crash: an unreadable save is kept under the backup key and a fresh save starts. All storage goes through the
// adapter's data store (SDK.data on CrazyGames, localStorage in the stub). Writes are coalesced to ≤ 1 per second.
import { ALL_VENUE_BASES, venueById } from '../data/venues';
import { stationById } from '../data/stations';
import type { PadId, StationId, VenueId } from '../data/types';
import type { Clock } from './Clock';
import { hashString } from './Rng';

export const SAVE_KEY = 'bistro_empire_save_v1';
export const BACKUP_KEY = 'bistro_empire_save_backup';
export const SAVE_VERSION = 1;
/** Coalesce: at most one write per second (the SDK debounces too). */
export const MIN_WRITE_INTERVAL_MS = 1000;
/** Hard cap on the serialized save (SDK.data allows 1 MB; our budget is 30 KB, PRD/DATA_SCHEMAS §9). */
export const SAVE_BUDGET_BYTES = 30 * 1024;

export interface KeyValueStore { getItem(k: string): string | null; setItem(k: string, v: string): void }

export type Locale = 'auto' | 'en' | 'ko';

export interface StaffSave {
  /** One chef per station (T11), keyed by station id; upgrade levels per stat. */
  chef: Record<StationId, { speed: number; cook: number }>;
  runner: { speed: number; carry: number }[];
  cashier: { speed: number; settle: number }[];
}

export interface VenueSave {
  stars: number;
  starClaimedAt: number[];
  padsDone: PadId[];
  /** Cash already paid into unfinished pads (partial progress is kept, T08). */
  padPaid: Record<PadId, number>;
  stationLevels: Record<StationId, number>;
  staff: StaffSave;
  earned: number;
  autoIncomeAtLeave?: number;
}

export interface SaveV1 {
  v: 1;
  createdAt: number;
  lastSavedAt: number;
  seed: number;
  playSec: number;
  settings: { userMute: boolean; locale: Locale };
  tutorial: { done: boolean; step: number };
  wallet: { cash: number; gems: number; lifetimeCash: number; lifetimeGems: number };
  currentVenue: VenueId;
  venues: Partial<Record<VenueId, VenueSave>>;
  goldenStars: number;
  michelinLevel: number;
  cards: Record<string, { level: number; dupes: number }>;
  crates: { freeReadyAt: number; adReadyAt: number; opened: number };
  boost: { remainingTicks: number };
  investor: { readyAt: number };
  daily: { date: string; adGemsUsed: number; missions: { id: string; progress: number; claimed: boolean }[];
           loginDay: number; lastLoginDate: string };
  achievements: Record<string, { progress: number; claimed: boolean }>;
  autoIncomePerSec: number;
  royaltyPerSec: number;
  stats: { served: number; customersLeft: number; adsWatched: number; rushes: number };
  season?: { index: number; mult: number };
}

export type Migration = (o: Record<string, unknown>) => Record<string, unknown>;
/** migrations[n] turns a v=n object into v=n+1. Empty until the first schema change after the public upload. */
export const MIGRATIONS: Record<number, Migration> = {};

export const FIRST_VENUE: VenueId = 'street-cart';
const VENUE_IDS = new Set<string>(ALL_VENUE_BASES.map((v) => v.id));
/** Ids of cards, missions and achievements: their data arrives with T19–T20, so only the shape is checked here. */
const ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_MONEY = 1e300;
const MAX_ENTRIES = 256;

export function newSave(clock: Clock, seed?: number): SaveV1 {
  const now = clock.now();
  return {
    v: 1, createdAt: now, lastSavedAt: now,
    seed: seed ?? hashString(String(now)),
    playSec: 0,
    settings: { userMute: false, locale: 'auto' },
    tutorial: { done: false, step: 1 },
    wallet: { cash: 0, gems: 0, lifetimeCash: 0, lifetimeGems: 0 },
    currentVenue: FIRST_VENUE,
    venues: {},
    goldenStars: 0, michelinLevel: 0,
    cards: {},
    crates: { freeReadyAt: 0, adReadyAt: 0, opened: 0 },
    boost: { remainingTicks: 0 },
    investor: { readyAt: 0 },
    daily: { date: '', adGemsUsed: 0, missions: [], loginDay: 0, lastLoginDate: '' },
    achievements: {},
    autoIncomePerSec: 0, royaltyPerSec: 0,
    stats: { served: 0, customersLeft: 0, adsWatched: 0, rushes: 0 },
  };
}

export function newVenueSave(): VenueSave {
  return { stars: 0, starClaimedAt: [], padsDone: [], padPaid: {}, stationLevels: {}, staff: { chef: {}, runner: [], cashier: [] }, earned: 0 };
}

const isObj = (o: unknown): o is Record<string, unknown> => !!o && typeof o === 'object' && !Array.isArray(o);
const obj = (o: unknown): Record<string, unknown> => (isObj(o) ? o : {});
const arr = (o: unknown): unknown[] => (Array.isArray(o) ? o : []);
/** Finite number clamped to [lo, hi], else the default. */
const num = (v: unknown, d: number, lo = -Infinity, hi = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
/** Non-negative integer clamped to hi. */
const int = (v: unknown, d: number, hi = Number.MAX_SAFE_INTEGER): number => Math.floor(num(v, d, 0, hi));
const bool = (v: unknown): boolean => v === true;
/** Entries of a record whose keys pass `keep`, at most MAX_ENTRIES. */
const entries = (o: unknown, keep: (k: string) => boolean): [string, unknown][] =>
  Object.entries(obj(o)).filter(([k]) => keep(k)).slice(0, MAX_ENTRIES);

export function migrate(o: Record<string, unknown>, migrations: Record<number, Migration> = MIGRATIONS): Record<string, unknown> {
  let v = typeof o.v === 'number' ? o.v : 0;
  let cur = o;
  while (v < SAVE_VERSION) {
    const m = migrations[v];
    if (!m) throw new Error(`no migration from v${v}`);
    cur = m(cur);
    v++;
    cur.v = v;
  }
  if (v > SAVE_VERSION) throw new Error(`save v${v} is newer than this build (v${SAVE_VERSION})`);
  return cur;
}

function sanitizeVenue(id: VenueId, o: unknown): VenueSave {
  const s = obj(o);
  const def = venueById(id);
  const base = ALL_VENUE_BASES.find((v) => v.id === id);
  const stationIds = new Set<string>(base ? base.stations : []);
  const pads = new Map((def ? def.layout.pads : []).map((p) => [p.id, p]));
  const padsDone = [...new Set(arr(s.padsDone).filter((p): p is string => typeof p === 'string' && pads.has(p)))];
  const padPaid: Record<PadId, number> = {};
  for (const [k, v] of entries(s.padPaid, (k) => pads.has(k) && !padsDone.includes(k))) {
    const pad = pads.get(k);
    const cost = pad && def ? pad.cost * def.costMult : 0;
    const paid = num(v, 0, 0, cost);
    if (paid > 0) padPaid[k] = paid;
  }
  const stationLevels: Record<StationId, number> = {};
  for (const [k, v] of entries(s.stationLevels, (k) => stationIds.has(k))) {
    stationLevels[k] = int(v, 0, stationById(k)?.maxLevel ?? 100);
  }
  const staff = obj(s.staff);
  const chef: StaffSave['chef'] = {};
  for (const [k, v] of entries(staff.chef, (k) => stationIds.has(k))) {
    const c = obj(v);
    chef[k] = { speed: int(c.speed, 0, 1000), cook: int(c.cook, 0, 1000) };
  }
  const runner = arr(staff.runner).slice(0, 16).map((r) => { const x = obj(r); return { speed: int(x.speed, 0, 1000), carry: int(x.carry, 0, 1000) }; });
  const cashier = arr(staff.cashier).slice(0, 16).map((r) => { const x = obj(r); return { speed: int(x.speed, 0, 1000), settle: int(x.settle, 0, 1000) }; });
  const out: VenueSave = {
    stars: int(s.stars, 0, 5),
    starClaimedAt: arr(s.starClaimedAt).slice(0, 5).map((x) => num(x, 0, 0)),
    padsDone, padPaid, stationLevels,
    staff: { chef, runner, cashier },
    earned: num(s.earned, 0, 0, MAX_MONEY),
  };
  if (s.autoIncomeAtLeave !== undefined) out.autoIncomeAtLeave = num(s.autoIncomeAtLeave, 0, 0, MAX_MONEY);
  return out;
}

/** Clamp numbers, fill defaults, drop unknown ids and keys. Never throws for any object input. */
export function sanitize(o: Record<string, unknown>, clock: Clock): SaveV1 {
  const now = clock.now();
  const d = newSave(clock, 1);
  const s = obj(o.settings), tu = obj(o.tutorial), w = obj(o.wallet), cr = obj(o.crates), da = obj(o.daily), st = obj(o.stats);
  const createdAt = num(o.createdAt, now, 0, now);
  const venues: SaveV1['venues'] = {};
  for (const [k, v] of entries(o.venues, (k) => VENUE_IDS.has(k))) venues[k as VenueId] = sanitizeVenue(k as VenueId, v);
  const currentVenue = typeof o.currentVenue === 'string' && VENUE_IDS.has(o.currentVenue) ? o.currentVenue as VenueId : FIRST_VENUE;
  const cards: SaveV1['cards'] = {};
  for (const [k, v] of entries(o.cards, (k) => ID_RE.test(k))) { const c = obj(v); cards[k] = { level: int(c.level, 1, 100), dupes: int(c.dupes, 0, 1e6) }; }
  const achievements: SaveV1['achievements'] = {};
  for (const [k, v] of entries(o.achievements, (k) => ID_RE.test(k))) { const a = obj(v); achievements[k] = { progress: num(a.progress, 0, 0, MAX_MONEY), claimed: bool(a.claimed) }; }
  const missions = arr(da.missions).slice(0, 16).map(obj).filter((m) => typeof m.id === 'string' && ID_RE.test(m.id))
    .map((m) => ({ id: m.id as string, progress: num(m.progress, 0, 0, MAX_MONEY), claimed: bool(m.claimed) }));
  const date = (v: unknown) => (typeof v === 'string' && DATE_RE.test(v) ? v : '');
  const out: SaveV1 = {
    v: 1,
    createdAt,
    lastSavedAt: num(o.lastSavedAt, now, createdAt, now), // a future timestamp (clock tamper) becomes now
    seed: num(o.seed, d.seed, 0, 0xffffffff) >>> 0,
    playSec: num(o.playSec, 0, 0, 1e10),
    settings: {
      userMute: bool(s.userMute),
      locale: s.locale === 'en' || s.locale === 'ko' ? s.locale : 'auto',
    },
    tutorial: { done: bool(tu.done), step: int(tu.step, 1, 99) || 1 },
    wallet: {
      cash: num(w.cash, 0, 0, MAX_MONEY), gems: int(w.gems, 0, 1e9),
      lifetimeCash: num(w.lifetimeCash, 0, 0, MAX_MONEY), lifetimeGems: int(w.lifetimeGems, 0, 1e12),
    },
    currentVenue,
    venues,
    goldenStars: int(o.goldenStars, 0, 25),
    michelinLevel: int(o.michelinLevel, 0, 5),
    cards,
    crates: { freeReadyAt: num(cr.freeReadyAt, 0, 0, now + 7 * 864e5), adReadyAt: num(cr.adReadyAt, 0, 0, now + 7 * 864e5), opened: int(cr.opened, 0) },
    boost: { remainingTicks: int(obj(o.boost).remainingTicks, 0, 60 * 60 * 60 * 24) },
    investor: { readyAt: num(obj(o.investor).readyAt, 0, 0, now + 864e5) },
    daily: { date: date(da.date), adGemsUsed: int(da.adGemsUsed, 0, 100), missions, loginDay: int(da.loginDay, 0, 10000), lastLoginDate: date(da.lastLoginDate) },
    achievements,
    autoIncomePerSec: num(o.autoIncomePerSec, 0, 0, MAX_MONEY),
    royaltyPerSec: num(o.royaltyPerSec, 0, 0, MAX_MONEY),
    stats: { served: int(st.served, 0), customersLeft: int(st.customersLeft, 0), adsWatched: int(st.adsWatched, 0), rushes: int(st.rushes, 0) },
  };
  const se = obj(o.season);
  if (isObj(o.season)) out.season = { index: int(se.index, 0, 1000), mult: num(se.mult, 1, 1, 1e6) };
  return out;
}

export interface LoadResult { save: SaveV1; status: 'new' | 'loaded' | 'recovered' }

export class SaveManager {
  private lastWrite = -Infinity;
  private dirty = false;
  private pending: SaveV1 | null = null;
  writes = 0;
  /** Size in bytes (UTF-16 code units) of the last write. */
  lastSize = 0;

  constructor(private store: KeyValueStore, private clock: Clock, private warn: (...a: unknown[]) => void = () => {}) {}

  /** Read, migrate, sanitize. On any failure keep the raw string under BACKUP_KEY and start fresh (never crash). */
  load(seed?: number): LoadResult {
    let raw: string | null = null;
    try { raw = this.store.getItem(SAVE_KEY); } catch (e) { this.warn('save read failed', e); }
    if (raw === null || raw === '') return { save: newSave(this.clock, seed), status: 'new' };
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isObj(parsed)) throw new Error('save is not an object');
      return { save: sanitize(migrate(parsed), this.clock), status: 'loaded' };
    } catch (e) {
      this.warn('save unreadable, starting a new one (raw kept in backup):', e);
      try { this.store.setItem(BACKUP_KEY, raw); } catch { /* best effort */ }
      return { save: newSave(this.clock, seed), status: 'recovered' };
    }
  }

  /** A write would go through now (the 1 s coalescing window has passed). */
  get canWrite(): boolean { return this.clock.now() - this.lastWrite >= MIN_WRITE_INTERVAL_MS; }

  /** Write now unless a write happened < 1 s ago (then remember it; flush() or the next save() writes). */
  save(data: SaveV1, force = false): boolean {
    const now = this.clock.now();
    if (!force && now - this.lastWrite < MIN_WRITE_INTERVAL_MS) { this.dirty = true; this.pending = data; return false; }
    data.lastSavedAt = now;
    let json: string;
    try { json = JSON.stringify(data); } catch (e) { this.warn('save serialize failed', e); return false; }
    if (json.length > SAVE_BUDGET_BYTES) this.warn(`save is ${json.length} bytes (budget ${SAVE_BUDGET_BYTES})`);
    try { this.store.setItem(SAVE_KEY, json); } catch (e) { this.warn('save write failed', e); return false; }
    this.lastWrite = now;
    this.lastSize = json.length;
    this.dirty = false;
    this.pending = null;
    this.writes++;
    return true;
  }

  /** Write a coalesced save if one is waiting (call on pagehide / visibility hidden / every frame). */
  flush(force = false): boolean {
    if (!this.dirty || !this.pending) return false;
    return this.save(this.pending, force);
  }
}
