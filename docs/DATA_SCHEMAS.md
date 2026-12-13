# Data schemas — Bistro Empire

TypeScript interface definitions for content data (`src/data/*.ts`) and the save file. These are the contract; the
files in `src/data/` export typed constants that satisfy them. Numbers shown in examples are starting values; the
authoritative tunables are in `src/data/balance.ts` and documented in `docs/BALANCE.md`.

Conventions: ids are lowercase kebab strings and **never change once shipped** (saves reference them). Durations in
content data are in **seconds** (converted to ticks at load). Money is `number` (IEEE double).

## 1. Shared types

```ts
export type VenueId = 'street-cart' | 'corner-diner' | 'night-market' | 'harbor-sushi' | 'skyline-bistro';
export type StationId = string;          // e.g. 'v1-skewers'
export type PadId = string;              // e.g. 'v1-pad-table-2'
export type StaffRole = 'chef' | 'runner' | 'cashier';
export type Rarity = 'common' | 'rare' | 'epic';
export type LocaleKey = string;          // key into locales, e.g. 'menu.skewers'
export type Vec2 = { x: number; y: number };   // tile coordinates (1 tile = 64 logical px)
```

## 2. Venues

Implementation note (T04): `src/data/types.ts` splits `VenueBase` (identity: id, index, nameKey, palette, multipliers,
stations — all five venues) from `VenueDef` (complete venues with layout, seed cash, franchise fee). `starGoals`
(T16) and `bgm` (T14) are added by their cards; `spawn` and `layout.queue` landed with T06 (queue = distinct tiles
inside the door, front first; one customer per table, `seats` is the stool count drawn). The ASCII `map` is required: `#` wall, `.` floor,
`D` door, `R` register, `C` counter, `S` station slot; only `.` and `D` are walkable. A locked table's tile is floor
(its unlock pad sits on it); an unlocked table blocks its tile. `decor[].kind`: plant, lamp, menu-board, crate,
umbrella, bench; decor sits on wall/counter tiles. Tutorial: steps 1–3 are fixed (grill, table, cash; PRD §2.2) and pad
`tutorialStep`s continue the sequence up to `balance.tutorial.arrowSteps`.

```ts
export interface VenueDef {
  id: VenueId;
  index: 1 | 2 | 3 | 4 | 5;
  nameKey: LocaleKey;                    // 'venue.street-cart'
  palette: { floor: string; wall: string; accent: string; accent2: string; text: string };
  priceMult: number;                     // 1, 4, 16, 65, 250 (PRD §3.2)
  costMult: number;                      // == priceMult by default (BALANCE §3)
  seedCash: number;                      // cash on arrival
  franchiseFee: number;                  // cash to open the NEXT venue (0 for venue 5)
  stations: [StationId, StationId, StationId, StationId];
  layout: VenueLayout;
  starGoals: [StarGoal, StarGoal, StarGoal, StarGoal, StarGoal];   // T16, see below
  spawn: { baseIntervalSec: number; maxCustomers: number; patienceSec: number };
  bgm: { key: 'C'|'D'|'Eb'|'F'|'G'; bpm: number; mood: 'sunny'|'diner'|'neon'|'harbor'|'grand' };
}

export interface VenueLayout {
  version: number;                       // bump when the grid changes (invalidates path cache, not saves)
  size: { w: number; h: number };        // tiles
  walls: Vec2[];                         // or a compact string map, see below
  map?: string[];                        // optional ASCII map: '#' wall, '.' floor, 'D' door, 'R' register
  playerSpawn: Vec2;
  door: Vec2;
  register: Vec2;
  stationSlots: Record<StationId, { pos: Vec2; outputSlots: number }>;
  tables: TableDef[];
  queue: Vec2[];                         // T06: door queue tiles, front first
  pads: PadDef[];                        // in unlock order; a pad appears when `requires` are met
  decor: { kind: string; pos: Vec2; tierFromStar?: number }[];
}

export interface TableDef { id: string; pos: Vec2; seats: 1 | 2 | 4; initiallyUnlocked: boolean }

export type PadEffect =
  | { kind: 'unlock-table'; tableId: string }
  | { kind: 'unlock-station'; stationId: StationId }
  | { kind: 'hire'; role: StaffRole }
  | { kind: 'decor'; decorIndex: number };

export interface PadDef {
  id: PadId;
  pos: Vec2;
  cost: number;                          // before venue costMult
  effect: PadEffect;
  requires: PadId[];                     // pads that must be done first (tutorial order)
  tutorialStep?: number;                 // 1..n for the onboarding arrow
}
```

Example (venue 1 head, onboarding order from the PRD):
```ts
pads: [
  { id: 'v1-pad-table-2', pos: {x: 7, y: 5}, cost: 30, effect: { kind: 'unlock-table', tableId: 'v1-t2' }, requires: [], tutorialStep: 4 },
  { id: 'v1-pad-tacos', pos: {x: 3, y: 2}, cost: 1000, effect: { kind: 'unlock-station', stationId: 'v1-tacos' }, requires: ['v1-pad-table-2'] },
  { id: 'v1-pad-chef-1', pos: {x: 2, y: 4}, cost: 400, effect: { kind: 'hire', role: 'chef' }, requires: ['v1-pad-table-2'] },
  // …
]
```

StarGoal (T16, `src/data/types.ts`): all conditions must hold; every kind reads the venue state only (no hidden
counters), so a save resumes them exactly.
```ts
export type StarCond =
  | { kind: 'stations'; n: number }                   // stations unlocked (level ≥ 1)
  | { kind: 'hires'; n: number; role?: StaffRole }    // staff hired, all roles or one
  | { kind: 'tables'; n: number }                     // tables open
  | { kind: 'levels'; level: number }                 // every station of the venue at ≥ level (locked = 0)
  | { kind: 'earned'; amount: number };               // cash banked in this venue (VenueSave.earned)
export interface StarGoal { conds: readonly StarCond[] }
```
Venue 1 (PRD v1.1 §3.2 G1): ★1 2 dishes · ★2 2 staff · ★3 4 dishes + 1 Runner · ★4 all dishes Lv 10 · ★5 all dishes
Lv 25 + $250K banked here (the cash target is tuned with the venue length in T22).

Venues 2–5 (T17, `src/data/venuesLater.ts`): built from a per-venue spec (station slot x, register x, door x, six
tables, queue direction, decor) on venue 1's frame (shop front rows 0–1, counter row 2, lane row 3, door on the
bottom edge, so the static art fits). The unlock chain and goals are venue 1's in venue-1 money (pads × costMult,
★5 cash × priceMult). Hire pads sit at (1,4), (18,4), (18,8). Onboarding pads (`tutorialStep`) exist in venue 1
only. Dish icons for all 20 menus: `ui/menuArt.ts`.

## 3. Stations and menu

```ts
export interface StationDef {
  id: StationId;
  venue: VenueId;
  menuKey: LocaleKey;                    // 'menu.skewers'
  icon: string;                          // atlas frame or vector-drawer id
  basePrice: number;                     // before venue priceMult
  baseCost: number;                      // level-up base cost before costMult
  cookSec: number;                       // base cook time
  eatSec: number;                        // customer eating time for this dish
  orderWeight: number;                   // relative chance a customer orders this when unlocked
  maxLevel: 100;
  milestones: [10, 25, 50, 100];         // each doubles price and advances the visual tier
  tierVisuals: [string, string, string, string, string];  // tier 0..4 decoration ids
}
```

## 4. Staff

```ts
export interface StaffRoleDef {
  role: StaffRole;
  maxPerVenue: number;                   // chef 4 (1 per station), runner 6, cashier 3 (OPEN Q2 default)
  hireCost: number[];                    // cost of the n-th hire (before costMult)
  baseSpeed: number;                     // tiles/sec
  upgrades: StaffUpgradeDef[];
}
export interface StaffUpgradeDef {
  id: 'speed' | 'carry' | 'cook' | 'settle';
  maxLevel: number;                      // speed 10, carry 4 (1→5), cook 10, settle 10
  baseCost: number;
  growth: number;                        // cost = baseCost * growth^level
  perLevel: number;                      // +% speed, +1 carry, -% cook time, -% settle time
}
```

## 5. Cards (Manager & Equipment) — 12 cards (PRD v1.1 §3.3)

```ts
export type CardEffect =
  | { kind: 'tipChance'; perLevel: number }           // + probability of a tip
  | { kind: 'instantCook'; perLevel: number }         // chance cook completes instantly
  | { kind: 'runnerSpeed'; perLevel: number }
  | { kind: 'runnerCarry'; perLevel: number }         // +carry at lv 3 and 5 (integer)
  | { kind: 'cookSpeed'; perLevel: number }
  | { kind: 'patience'; perLevel: number }
  | { kind: 'spawnRate'; perLevel: number }
  | { kind: 'offlineRate'; perLevel: number }         // additive to balance.offlineRate
  | { kind: 'offlineCapHours'; perLevel: number }
  | { kind: 'investorReward'; perLevel: number }
  | { kind: 'allProfit'; perLevel: number }
  | { kind: 'goldenStarEffect'; perLevel: number };   // + to the per-GS multiplier

export interface CardDef {
  id: string; nameKey: LocaleKey; descKey: LocaleKey; rarity: Rarity; portrait: string;
  effect: CardEffect;                    // value at level L = perLevel * L
}
export interface CrateDef {
  rarityWeights: Record<Rarity, number>; // 70 / 25 / 5, shown in the UI
  mergeCost: [1, 2, 3, 4];               // duplicates needed for Lv1→2, 2→3, 3→4, 4→5
  maxLevel: 5;
  overflowGems: Record<Rarity, number>;  // duplicate of a Lv5 card converts to gems: 5 / 15 / 40
}
```

| id | Name | Rarity | Effect per level (Lv1 → Lv5) |
|---|---|---|---|
| `quick-feet` | Quick Feet | common | runner speed +4% (→ +20%) |
| `sharp-knives` | Sharp Knives | common | cook time −4% (→ −20%) |
| `friendly-smile` | Friendly Smile | common | tip chance +3% (→ +15%) — PRD example |
| `big-trays` | Big Trays | common | runner carry +1 at Lv3 and Lv5 |
| `head-chef-rosa` | Head Chef Rosa | rare | instant-cook chance +2% (→ +10%) — PRD example |
| `maitre-leon` | Maître d' Leon | rare | patience +8% (→ +40%) |
| `street-promoter` | Street Promoter | rare | customer arrival rate +4% (→ +20%) |
| `accountant-mia` | Accountant Mia | rare | offline rate +1 pt (→ +5 pts) |
| `lucky-coin` | Lucky Coin | rare | investor reward +6% (→ +30%) |
| `celebrity-chef-aiko` | Celebrity Chef Aiko | epic | all profit +5% (→ +25%) |
| `night-owl` | Night Owl | epic | offline cap +1 h (→ +5 h, i.e. 13 h) |
| `franchise-mogul` | Franchise Mogul | epic | Golden Star effect +1 pt (→ +5 pts: 0.10 → 0.15 per GS) |

## 6. Missions and achievements

```ts
export type MissionGoal =
  | { kind: 'serve'; count: number; stationTag?: string }
  | { kind: 'earn'; amountLog10: number }             // earn 10^x cash today (scales with venue)
  | { kind: 'unlockPads'; count: number }
  | { kind: 'hire'; count: number; role?: StaffRole }
  | { kind: 'levelUps'; count: number }
  | { kind: 'reachMilestone'; level: 10 | 25 | 50 }
  | { kind: 'serveCritic'; count: number }
  | { kind: 'rushServe'; count: number }               // serve during a rush
  | { kind: 'collectStacks'; count: number }
  | { kind: 'openCrate'; count: number }
  | { kind: 'playMinutes'; minutes: number }
  | { kind: 'noLeaves'; minutes: number };             // no customer leaves for N minutes

export interface MissionDef { id: string; textKey: LocaleKey; goal: MissionGoal; rewardGems: number; minVenue?: number }
export interface AchievementDef { id: string; textKey: LocaleKey; goal: MissionGoal | { kind: 'stars'; total: number } | { kind: 'venue'; index: number }; rewardGems: number }
export interface LoginDay { day: 1|2|3|4|5|6|7; reward: { gems?: number; crate?: number; boostMinutes?: number } }
```
Pool: 20 daily missions (3 drawn per day with a date-seeded rng, never two of the same `kind`), 25 achievements,
7-day login calendar (repeats after day 7). Lists: `src/data/missions.ts` (T20). Text comes from the locale by goal
kind (`mission.<kind>`), so the tables hold only goals and rewards (no `textKey`); `serve` has no station tag in v1.
Login rewards are granted when the local date rolls (gems, a crate opened on the spot, boost minutes up to the cap):
the save keeps `loginDay` / `lastLoginDate` only, so no claim flag is needed.

## 7. Events

```ts
export interface RushDef { kind: 'lunch-rush' | 'vip-critic'; everySec: 180; firstAfterSessionSec: 240; durationSec: 30;
  spawnMult?: number; tipMult?: number; criticWindowSec?: number; starBonus?: number }
```

## 8. Balance object (shape)

```ts
export interface Balance {
  fixedHz: 60;
  growth: { stationCost: 1.15; pricePerLevel: 0.25; milestoneMult: 2 };
  player: { speed: number; carryCap: number; interactRadius: number; padDrainPerSec: number /* fraction of pad */ };
  goldenStarPer: number;                 // 0.10
  royaltyRate: number;                   // 0.05 of autoIncome of past venues
  offline: { rate: number; minSec: 300; capHours: 8 };
  boost: { mult: 2; minutesPerGrant: 5; capMinutes: 15; adAllowedWhenRemainingMinutesAtMost: 10; gemCost: 15 };
  investor: { minutesOfBaseIncome: 5; cooldownSec: 300; gemCost: 20 };
  dailyGems: { amount: 25; perDay: 5 };
  crate: { adCooldownSec: 7200; freeEverySec: 14400; gemCost: 30 };
  michelin: { stepMult: 0.10; costs: [100, 200, 400, 800, 1600] };
  ads: { noRewardedBeforeSec: 120 /* first session, until tutorial done; offline 2x exempt */; noMidgameBeforeSec: 180; noMidgameAfterRewardedSec: 30; guardTimeoutSec: 60 };
  tutorial: { arrowSteps: 4 };
  perf: { maxParticles: 300 };
}
```

## 9. Save file — `bistro_empire_save_v1`

```ts
export interface SaveV1 {
  v: 1;
  createdAt: number;                     // epoch ms
  lastSavedAt: number;                   // epoch ms (offline calc)
  seed: number;
  playSec: number;                       // lifetime play time (ticks/60)
  settings: { userMute: boolean; locale: 'auto' | 'en' | 'ko' };
  tutorial: { done: boolean; step: number };
  wallet: { cash: number; gems: number; lifetimeCash: number; lifetimeGems: number };
  currentVenue: VenueId;
  venues: Partial<Record<VenueId, VenueSave>>;
  goldenStars: number;                   // 0..25 (derived; written on save, never read: recomputed from venues[].stars, T16)
  michelinLevel: number;                 // 0..5
  cards: Record<string, { level: number; dupes: number }>;
  crates: { freeReadyAt: number; adReadyAt: number; opened: number };
  boost: { remainingTicks: number };
  investor: { readyAt: number };
  daily: { date: string; adGemsUsed: number; missions: { id: string; progress: number; claimed: boolean }[];
           loginDay: number; lastLoginDate: string };
  achievements: Record<string, { progress: number; claimed: boolean }>;
  autoIncomePerSec: number;              // at last save, current venue, staff-only (offline calc)
  royaltyPerSec: number;                 // sum over past venues (offline + online)
  stats: { served: number; customersLeft: number; adsWatched: number; rushes: number };
  season?: { index: number; mult: number };   // reserved (OPEN Q6), absent in v1
}

export interface VenueSave {
  stars: number;                         // 0..5
  starClaimedAt: number[];               // playSec when each star was earned (Star Review time taken; T16)
  padsDone: PadId[];
  padPaid: Record<PadId, number>;        // (T08) cash already paid into unfinished pads, ≤ pad price
  stationLevels: Record<StationId, number>;   // 0 = locked; the venue's first station is always ≥ 1 on load
  staff: { chef: Record<StationId, { speed: number; cook: number }>;
           runner: { speed: number; carry: number }[];
           cashier: { speed: number; settle: number }[] };
  earned: number;                        // venue lifetime cash
  autoIncomeAtLeave?: number;            // snapshot for royalty
}
```
Staff upgrades are per role (T11: all runners share the runner levels); every saved entry of a role carries the role's
levels and loading takes the highest. Staff data: `src/data/staff.ts` (`StaffRoleDef`, §4).
Staff: a hire pad adds one entry (`runner`/`cashier` arrays; chefs fill the venue's stations in menu order, one per
station) with every upgrade level 0; T11 adds the levels. Table unlocks are not stored: they follow `padsDone`.
Size target ≤ 30 KB (a late-game save with 5 full venues, 60 cards and 60 achievements is checked in save.test). Migration chain lives in `src/core/SaveManager.ts` (`migrations: Record<number, (o) => o>`).
Sanitize rules: clamp levels to ranges, drop unknown ids, non-finite numbers → defaults, `lastSavedAt` in the future →
now. Details (T09): unknown venues/pads/stations are dropped against the data tables; cards, missions and achievements
(data from T19–T20) keep ids matching `^[a-z0-9][a-z0-9-]{0,47}$`, ≤ 256 entries; `createdAt` ≤ now; crate timers ≤ now
+ 7 days, investor ≤ now + 1 day; pad payments above the price are clamped, on done pads dropped; duplicates in
`padsDone` removed; unknown keys dropped. Fixtures: `v1_ok`, `v1_m0` (settings-only M0 save), `v1_dirty`, `v1_nan`,
`v1_future`, `v1_unknown_ids`, `corrupt` (raw strings that must be backed up). Unit-tested with fixtures in `tests/fixtures/saves/`.
