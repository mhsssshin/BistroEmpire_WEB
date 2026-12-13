// Save skeleton (T03; completed in T09 per ARCHITECTURE §7 and DATA_SCHEMAS §9). One key, JSON, schema version `v`,
// migration chain, sanitize, never crash: an unreadable save is kept under the backup key and a fresh save starts.
// All storage goes through the adapter's data store (SDK.data on CrazyGames, localStorage in the stub).
import type { Clock } from './Clock';
import { hashString } from './Rng';

export const SAVE_KEY = 'bistro_empire_save_v1';
export const BACKUP_KEY = 'bistro_empire_save_backup';
export const SAVE_VERSION = 1;
/** Coalesce: at most one write per second (the SDK debounces too). */
export const MIN_WRITE_INTERVAL_MS = 1000;

export interface KeyValueStore { getItem(k: string): string | null; setItem(k: string, v: string): void }

/**
 * M0 subset of SaveV1 (DATA_SCHEMAS §9). T09 adds the remaining fields; until the first public upload the schema
 * stays at v1 and new fields are filled by sanitize() defaults.
 */
export interface SaveV1 {
  v: 1;
  createdAt: number;
  lastSavedAt: number;
  seed: number;
  playSec: number;
  settings: { userMute: boolean; locale: 'auto' | 'en' | 'ko' };
}

export type Migration = (o: Record<string, unknown>) => Record<string, unknown>;
/** migrations[n] turns a v=n object into v=n+1. */
export const MIGRATIONS: Record<number, Migration> = {};

export function newSave(clock: Clock, seed?: number): SaveV1 {
  const now = clock.now();
  return {
    v: 1, createdAt: now, lastSavedAt: now,
    seed: seed ?? hashString(String(now)),
    playSec: 0,
    settings: { userMute: false, locale: 'auto' },
  };
}

const isObj = (o: unknown): o is Record<string, unknown> => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v: unknown, d: number, lo = -Infinity, hi = Infinity) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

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

/** Clamp numbers, fill defaults, drop unknown values. Never throws for any object input. */
export function sanitize(o: Record<string, unknown>, clock: Clock): SaveV1 {
  const now = clock.now();
  const d = newSave(clock, 1);
  const s = isObj(o.settings) ? o.settings : {};
  const createdAt = num(o.createdAt, now, 0, now);
  return {
    v: 1,
    createdAt,
    lastSavedAt: num(o.lastSavedAt, now, createdAt, now), // a future timestamp (clock tamper) becomes now
    seed: num(o.seed, d.seed, 0, 0xffffffff) >>> 0,
    playSec: num(o.playSec, 0, 0),
    settings: {
      userMute: typeof s.userMute === 'boolean' ? s.userMute : false,
      locale: s.locale === 'en' || s.locale === 'ko' ? s.locale : 'auto',
    },
  };
}

export interface LoadResult { save: SaveV1; status: 'new' | 'loaded' | 'recovered' }

export class SaveManager {
  private lastWrite = -Infinity;
  private dirty = false;
  writes = 0;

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

  /** Write now unless a write happened < 1 s ago (then remember it; flush() or the next save() writes). */
  save(data: SaveV1, force = false): boolean {
    const now = this.clock.now();
    if (!force && now - this.lastWrite < MIN_WRITE_INTERVAL_MS) { this.dirty = true; this.pending = data; return false; }
    data.lastSavedAt = now;
    try { this.store.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { this.warn('save write failed', e); return false; }
    this.lastWrite = now;
    this.dirty = false;
    this.pending = null;
    this.writes++;
    return true;
  }

  private pending: SaveV1 | null = null;

  /** Write a coalesced save if one is waiting (call on pagehide / visibility hidden / every tick of the autosave). */
  flush(force = false): boolean {
    if (!this.dirty || !this.pending) return false;
    return this.save(this.pending, force);
  }
}
