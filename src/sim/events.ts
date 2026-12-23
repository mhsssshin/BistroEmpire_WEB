// Events the sim emits for UI, audio and stats (ARCHITECTURE §4). The World appends; the app drains once per frame.
export type SimEvent =
  | { type: 'CustomerArrived'; id: number }
  | { type: 'CustomerSeated'; id: number; table: string }
  | { type: 'CustomerOrdered'; id: number; station: string }
  | { type: 'CustomerServed'; id: number; station: string }
  | { type: 'CustomerPaid'; id: number; table: string; price: number; tip: number }
  | { type: 'DishCooked'; station: string }
  | { type: 'DishPickedUp'; station: string }
  | { type: 'DishReturned'; station: string }
  /** Player banked a table's CashStack; (x, y) = table centre in tiles, for the magnet arc. */
  | { type: 'CashCollected'; table: string; amount: number; x: number; y: number }
  /** Cash paid into a pad this tick (drain sound/particles in T14). */
  | { type: 'PadPaid'; pad: string; amount: number }
  | { type: 'PadUnlocked'; pad: string; effect: 'unlock-table' | 'unlock-station' | 'hire' | 'decor' }
  /** Station levels bought from the UPGRADES panel (T10). */
  | { type: 'StationLeveled'; station: string; from: number; to: number; cost: number }
  /** A price milestone (10/25/50/100) was reached: price ×2 and the station's look advances to `tier` (T10). */
  | { type: 'MilestoneReached'; station: string; level: number; tier: number }
  /** A Cashier settled a table: its cash went to the register pile and was banked (T11). */
  | { type: 'CashBanked'; table: string; amount: number; x: number; y: number }
  /** Staff hired (pad or STAFF panel) or upgraded (T11). */
  | { type: 'StaffHired'; role: 'chef' | 'runner' | 'cashier'; count: number }
  | { type: 'StaffUpgraded'; role: 'chef' | 'runner' | 'cashier'; stat: string; level: number }
  /** The Bottleneck Hint changed (T12): null = nothing stuck. Re-evaluated every 120 ticks. */
  | { type: 'Bottleneck'; kind: 'seats' | 'kitchen' | 'food' | 'tables' | null; target: string | null }
  /** Rush events (T13): Lunch Rush or VIP Critic for durationTicks. */
  | { type: 'RushStarted'; kind: 'lunch-rush' | 'vip-critic'; durationTicks: number }
  | { type: 'RushEnded'; kind: 'lunch-rush' | 'vip-critic' }
  /** VIP Critic served within the window: star progress bonus (T16 counts it). */
  | { type: 'StarBonus'; amount: number; reason: 'critic' }
  /** A venue star (T16); goldenStars is the new total. */
  | { type: 'StarEarned'; venue: string; star: number; goldenStars: number }
  /** Ran out of patience, or a critic whose window ran out (no penalty besides the lost sale, PRD G9). */
  | { type: 'CustomerLeft'; id: number; reason: 'queue' | 'waiting' | 'critic' | 'police' }
  /** PRD v2 §3 police raid. */
  | { type: 'PoliceWarning'; ticks: number }
  | { type: 'PoliceFled' }
  | { type: 'PoliceBusted'; fine: number }
  | { type: 'PoliceGone' };

/** Undrained events are dropped beyond this (headless runs without a consumer must not grow memory). */
export const MAX_PENDING_EVENTS = 512;
