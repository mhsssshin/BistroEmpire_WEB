// Content data types (DATA_SCHEMAS §1–§3). Fields owned by later cards are added by those cards:
// starGoals (T16), spawn (T06), bgm (T14).
export type VenueId = 'street-cart' | 'corner-diner' | 'night-market' | 'harbor-sushi' | 'skyline-bistro';
export type StationId = string;
export type PadId = string;
export type StaffRole = 'chef' | 'runner' | 'cashier';
export type LocaleKey = string;
/** Tile coordinates (1 tile = 64 logical px). */
export interface Vec2 { x: number; y: number }

export interface VenuePalette { floor: string; wall: string; accent: string; accent2: string; text: string }

/** Identity shared by every venue, complete or not yet built. */
export interface VenueBase {
  id: VenueId;
  index: 1 | 2 | 3 | 4 | 5;
  nameKey: LocaleKey;
  palette: VenuePalette;
  priceMult: number;
  costMult: number;
  stations: [StationId, StationId, StationId, StationId];
}

/**
 * One condition of a star goal (T16). Every kind reads the venue state only (no hidden counters): stations unlocked,
 * staff hired (all roles or one), tables open, every station at ≥ level, cash banked in the venue.
 */
export type StarCond =
  | { kind: 'stations'; n: number }
  | { kind: 'hires'; n: number; role?: StaffRole }
  | { kind: 'tables'; n: number }
  | { kind: 'levels'; level: number }
  | { kind: 'earned'; amount: number };
/** A star is earned when all its conditions hold (PRD v1.1 §3.2 G1). */
export interface StarGoal { conds: readonly StarCond[] }

export interface VenueDef extends VenueBase {
  /** Five goals in order; star n needs goal n (and the stars before it). */
  starGoals: readonly [StarGoal, StarGoal, StarGoal, StarGoal, StarGoal];
  seedCash: number;
  franchiseFee: number;
  layout: VenueLayout;
  /** Customer flow (T06): one arrival every baseIntervalSec (±balance.customer.intervalJitter), at most maxCustomers
   *  in the venue, patienceSec in the queue and again while waiting for food (PRD §2.1 G9: generous, 60 s). */
  /** takeawayShare (PRD v2 §2): share of arrivals who order to go even when a table is free. */
  spawn: { baseIntervalSec: number; maxCustomers: number; patienceSec: number; takeawayShare: number };
}

/**
 * Tile map legend: '#' wall, '.' floor, 'D' door (walkable, on the edge), 'R' register, 'C' counter,
 * 'S' station slot. Everything except '.' and 'D' blocks movement. Tables and pads live in `tables` / `pads`.
 */
export interface VenueLayout {
  version: number;
  size: { w: number; h: number };
  map: string[];
  playerSpawn: Vec2;
  door: Vec2;
  register: Vec2;
  stationSlots: Record<StationId, { pos: Vec2; outputSlots: number }>;
  tables: TableDef[];
  /** Queue tiles inside the door, front first (T06). Customers wait here when no clean table is free. */
  queue: Vec2[];
  /** Pick-up spots next to the order window where take-away customers wait (PRD v2 §2). */
  pickup: Vec2[];
  pads: PadDef[];
  decor: { kind: DecorKind; pos: Vec2; tierFromStar?: number }[];
}

export type DecorKind = 'plant' | 'lamp' | 'menu-board' | 'crate' | 'umbrella' | 'bench';

/** One customer per table (BALANCE §1 seating); `seats` is the stool count drawn (party sizes are not in v1.1). */
export interface TableDef { id: string; pos: Vec2; seats: 1 | 2 | 4; initiallyUnlocked: boolean }

export type PadEffect =
  | { kind: 'unlock-table'; tableId: string }
  | { kind: 'unlock-station'; stationId: StationId }
  | { kind: 'hire'; role: StaffRole }
  | { kind: 'decor'; decorIndex: number };

export interface PadDef {
  id: PadId;
  pos: Vec2;
  cost: number;
  effect: PadEffect;
  requires: PadId[];
  tutorialStep?: number;
}

export interface StationDef {
  id: StationId;
  venue: VenueId;
  menuKey: LocaleKey;
  icon: string;
  basePrice: number;
  baseCost: number;
  cookSec: number;
  eatSec: number;
  orderWeight: number;
  maxLevel: 100;
  milestones: [10, 25, 50, 100];
  tierVisuals: [string, string, string, string, string];
}

/** Staff roles (DATA_SCHEMAS §4, PRD v1.1 §3.3, OPEN Q2 caps). */
export type StaffStat = 'speed' | 'carry' | 'cook' | 'settle';
export interface StaffUpgradeDef {
  id: StaffStat;
  maxLevel: number;
  baseCost: number;
  /** cost = baseCost × costMult × growth^level */
  growth: number;
  /** +fraction speed, +1 carry, cook time ÷ (1 + perLevel·lv), settle time ÷ (1 + perLevel·lv) */
  perLevel: number;
}
export interface StaffRoleDef {
  role: StaffRole;
  /** chef 4 (one per station), runner 6, cashier 3 */
  maxPerVenue: number;
  /** Cost of the n-th hire (index 0 = first) before costMult; the first hire of each role comes from its pad. */
  hireCost: number[];
  /** tiles/s (0 for the chef, who stays at the station) */
  baseSpeed: number;
  upgrades: StaffUpgradeDef[];
}

/** Rush events (DATA_SCHEMAS §7, PRD v1.1 §2.1): one every `everySec`, the first `firstAfterSessionSec` into the session. */
export type RushKind = 'lunch-rush' | 'vip-critic';
export interface RushDef {
  kind: RushKind;
  everySec: number;
  firstAfterSessionSec: number;
  durationSec: number;
  /** Lunch Rush: arrivals × spawnMult while it lasts. */
  spawnMult?: number;
  /** Tip multiplier (Lunch Rush: customers paying during the rush; Critic: the critic, who always tips). */
  tipMult?: number;
  /** Critic: seconds from arrival to be served. */
  criticWindowSec?: number;
  /** Critic served in time: star progress bonus (StarBonus event, T16 counts it). */
  starBonus?: number;
}

// ---- Cards and crates (DATA_SCHEMAS §5, PRD v1.1 §3.3 G11; T19)
export type Rarity = 'common' | 'rare' | 'epic';
export type CardEffectKind = 'tipChance' | 'instantCook' | 'runnerSpeed' | 'runnerCarry' | 'cookSpeed' | 'patience'
  | 'spawnRate' | 'offlineRate' | 'offlineCapHours' | 'investorReward' | 'allProfit' | 'goldenStarEffect';
/** Value at level L = perLevel × L, except runnerCarry (+1 at Lv3 and Lv5). */
export interface CardEffect { kind: CardEffectKind; perLevel: number }
export interface CardDef { id: string; nameKey: LocaleKey; descKey: LocaleKey; rarity: Rarity; portrait: string; effect: CardEffect }
export interface CrateDef {
  rarityWeights: Record<Rarity, number>;
  /** Duplicates needed for Lv1→2, 2→3, 3→4, 4→5. */
  mergeCost: readonly [number, number, number, number];
  maxLevel: number;
  /** A duplicate of a Lv5 card turns into gems. */
  overflowGems: Record<Rarity, number>;
}

// ---- Missions, achievements, login calendar (DATA_SCHEMAS §6, PRD v1.1 §3.5; T20)
export type MissionGoal =
  | { kind: 'serve'; count: number }
  /** Earn 10^x cash (a mission scales it by the current venue's price multiplier). */
  | { kind: 'earn'; amountLog10: number }
  | { kind: 'unlockPads'; count: number }
  | { kind: 'hire'; count: number; role?: StaffRole }
  | { kind: 'levelUps'; count: number }
  | { kind: 'reachMilestone'; level: 10 | 25 | 50 }
  | { kind: 'serveCritic'; count: number }
  | { kind: 'rushServe'; count: number }
  | { kind: 'collectStacks'; count: number }
  | { kind: 'openCrate'; count: number }
  | { kind: 'playMinutes'; minutes: number }
  /** No customer leaves for N minutes in a row. */
  | { kind: 'noLeaves'; minutes: number };
export type AchievementGoal = MissionGoal | { kind: 'stars'; total: number } | { kind: 'venue'; index: number };
export interface MissionDef { id: string; goal: MissionGoal; rewardGems: number }
export interface AchievementDef { id: string; goal: AchievementGoal; rewardGems: number }
export interface LoginDay { day: number; reward: { gems?: number; crate?: number; boostMinutes?: number } }
