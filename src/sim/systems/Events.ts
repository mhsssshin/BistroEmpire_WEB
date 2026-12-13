// Rush scheduler (ARCHITECTURE §4, PRD v1.1 §2.1, T13). Pure tick counting: the first rush starts
// firstAfterSessionSec into the session (World ticks since boot), the next ones everySec after the previous start,
// so the timing is the same at any frame rate. A rush waits while the onboarding arrows run (never before 240 s,
// possibly later). The kind is a seeded coin flip. Lunch Rush multiplies arrivals and tips; VIP Critic sends one
// critic customer to the front of the queue (Spawner) with its own countdown (Customer).
import { RUSHES, RUSH_KINDS } from '../../data/events';
import type { RushDef, RushKind } from '../../data/types';
import type { Rng } from '../../core/Rng';
import type { SimEvent } from '../events';
import { ticks } from '../agents/Customer';

export interface RushState {
  /** Tick the next rush may start. */
  nextAt: number;
  kind: RushKind | null;
  /** Tick the running rush ends. */
  endsAt: number;
  /** A critic is due to arrive (set at a VIP Critic start, cleared when the critic spawns). */
  criticDue: boolean;
  /** Rushes started this session. */
  count: number;
}

const FIRST = RUSHES['lunch-rush'];

export function freshRush(): RushState {
  return { nextAt: ticks(FIRST.firstAfterSessionSec), kind: null, endsAt: 0, criticDue: false, count: 0 };
}

export function rushDef(r: RushState): RushDef | null { return r.kind ? RUSHES[r.kind] : null; }

/** Arrival rate multiplier right now. */
export function spawnMult(r: RushState): number { return rushDef(r)?.spawnMult ?? 1; }

/** Tip multiplier for a normal customer paying right now (the critic's own ×2 is applied in pay). */
export function rushTipMult(r: RushState): number { return r.kind === 'lunch-rush' ? RUSHES['lunch-rush'].tipMult ?? 1 : 1; }

/** One tick at `tick` (before the World increments it). `allowed`: onboarding done and a venue is loaded. */
export function stepRush(r: RushState, tick: number, allowed: boolean, rng: Rng, emit: (e: SimEvent) => void): void {
  if (r.kind && tick >= r.endsAt) {
    emit({ type: 'RushEnded', kind: r.kind });
    r.kind = null; r.criticDue = false;
  }
  if (r.kind || tick < r.nextAt || !allowed) return;
  const kind = RUSH_KINDS[rng.int(RUSH_KINDS.length)] as RushKind;
  const def = RUSHES[kind];
  r.kind = kind;
  r.endsAt = tick + ticks(def.durationSec);
  r.nextAt = tick + ticks(def.everySec);
  r.criticDue = kind === 'vip-critic';
  r.count++;
  emit({ type: 'RushStarted', kind, durationTicks: ticks(def.durationSec) });
}
