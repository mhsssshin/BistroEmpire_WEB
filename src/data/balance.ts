// Every tunable number (AGENTS §2, DATA_SCHEMAS §8, BALANCE.md). Values marked (tune) move with balance work; when
// one changes, update BALANCE.md in the same commit.
export const balance = {
  fixedHz: 60,
  tilePx: 64,
  growth: { stationCost: 1.15, pricePerLevel: 0.25, milestoneMult: 2 },
  /** Walking agents (PRD v2: crew and customers; there is no player character). */
  agent: {
    radius: 0.3,            // half-size of the body square in tiles, for wall collision checks (tune)
    serveRadius: 1.25,      // a runner hands a dish over within this many tiles of the customer (tune)
  },
  /** Customers (T06, all tune). Spawn numbers per venue live in VenueDef.spawn. */
  customer: {
    speed: 3.0,             // tiles/s
    firstSpawnSec: 0.5,     // first arrival of a venue visit (first serve ≤ 10 s, PRD §2.2)
    intervalJitter: 0.25,   // ± fraction of the venue's base interval (seeded)
    orderSec: 0.6,          // sitting down before the order bubble locks in
    paySec: 0.4,            // standing up after eating, cash already on the table
    looks: 6,               // placeholder outfit variants
  },
  /** CashStack look (T07): stack tier n (1..5) from cash ≥ tiers[n-1] × venue priceMult. */
  cashTiers: [0, 15, 60, 250, 1000],
  /** Tip: chance and share of the dish price (BALANCE §2; card / rush multipliers arrive with T13/T19). */
  tip: { chance: 0.10, share: 0.25 },
  /** Drag / floating joystick (ARCHITECTURE §6): full speed at `radius` logical px from the press point. */
  input: { joystickRadius: 60, deadZone: 0.1 },
  /** Staff formulas (BALANCE §2, tune): cook time -5%/chef cook level, speed +6%/level, carry 1→5, upgrade cost ×1.6. */
  staff: {
    /** A hired Chef cooks this much faster than the owner from level 0 (v1.1: hiring must feel like a jump). */
    chefBaseSpeed: 0.3,
    cookPerLevel: 0.05, speedPerLevel: 0.06, carryMax: 5, upgradeGrowth: 1.6, runnerSpeed: 2.6, cashierSpeed: 3.0,
    /** Cashier: seconds to settle a table (clear + carry the cash to the register pile) ÷ (1 + 0.08·lv) (T11, tune). */
    settleSec: 1.2, settlePerLevel: 0.08,
    /** Runner: ticks to pick up / hand over one dish (T11, tune). */
    handSec: 0.15,
    /** Staff-only income window for offline/royalty (autoIncomePerSec, T11). */
    autoIncomeWindowSec: 60,
  },
  /** PRD v2 §2: a table's CashStack banks itself after this long when no Cashier is hired (tune). */
  table: { autoClearSec: 5 },
  /** PRD v2 §2: every spot starts with this crew for free (the owner cooks inside the truck). */
  startCrew: { runner: 1 },
  /** PRD v2 §3 police raid (all tune). */
  police: {
    firstAfterSec: 150, everyMinSec: 120, everyMaxSec: 240, warnSec: 6, awaySec: 6, bustedSec: 12,
    fineShare: 0.10, fineCapSec: 120,
  },
  goldenStarPer: 0.10,
  /** One Golden Star per venue star: 5 venues × 5 stars (PRD v1.1 §3.2 G3). */
  goldenStarMax: 25,
  royaltyRate: 0.05,
  offline: { rate: 0.10, minSec: 300, capHours: 8 },
  boost: { mult: 2, minutesPerGrant: 5, capMinutes: 15, adAllowedWhenRemainingMinutesAtMost: 10, gemCost: 15 },
  investor: { minutesOfBaseIncome: 5, cooldownSec: 600, gemCost: 20 },
  dailyGems: { amount: 25, perDay: 5 },
  /** Non-ad gem income (T20, BALANCE B9): every venue star; missions, achievements, login days carry their own. */
  gems: { perStar: 2 },
  crate: { adCooldownSec: 7200, freeEverySec: 14400, gemCost: 30 },
  michelin: { stepMult: 0.10, costs: [100, 200, 400, 800, 1600] },
  ads: { noRewardedBeforeSec: 120, noMidgameBeforeSec: 180, noMidgameAfterRewardedSec: 30, guardTimeoutSec: 60 },
  /** Onboarding (PRD v2): one guided step — tap the first table pad. */
  tutorial: { arrowSteps: 1, fixedSteps: 0 },
  perf: { maxParticles: 300 },
} as const;

export type Balance = typeof balance;
