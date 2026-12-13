// Events the sim emits for UI, audio and stats (ARCHITECTURE §4). The World appends; the app drains once per frame.
export type SimEvent =
  | { type: 'CustomerArrived'; id: number }
  | { type: 'CustomerSeated'; id: number; table: string }
  | { type: 'CustomerOrdered'; id: number; station: string }
  | { type: 'CustomerServed'; id: number; station: string }
  | { type: 'CustomerPaid'; id: number; table: string; price: number; tip: number }
  /** Ran out of patience (no penalty besides the lost sale, PRD G9). */
  | { type: 'CustomerLeft'; id: number; reason: 'queue' | 'waiting' };

/** Undrained events are dropped beyond this (headless runs without a consumer must not grow memory). */
export const MAX_PENDING_EVENTS = 512;
