// Every tunable number (AGENTS §2, DATA_SCHEMAS §8, BALANCE.md). Values marked (tune) move with balance work; when
// one changes, update BALANCE.md in the same commit.
export const balance = {
  fixedHz: 60,
  tilePx: 64,
  growth: { stationCost: 1.15, pricePerLevel: 0.25, milestoneMult: 2 },
  player: {
    speed: 4.0,             // tiles/s (tune)
    radius: 0.3,            // half-size of the body square in tiles, for wall collision (tune)
    carryCap: 3,            // dishes (tune)
    interactRadius: 1.25,   // tiles (tune)
    padDrainPerSec: 0.6,    // fraction of the pad price drained per second while standing on it (tune)
  },
  /** Drag / floating joystick (ARCHITECTURE §6): full speed at `radius` logical px from the press point. */
  input: { joystickRadius: 60, deadZone: 0.1 },
  goldenStarPer: 0.10,
  royaltyRate: 0.05,
  offline: { rate: 0.10, minSec: 300, capHours: 8 },
  boost: { mult: 2, minutesPerGrant: 5, capMinutes: 15, adAllowedWhenRemainingMinutesAtMost: 10, gemCost: 15 },
  investor: { minutesOfBaseIncome: 5, cooldownSec: 300, gemCost: 20 },
  dailyGems: { amount: 25, perDay: 5 },
  crate: { adCooldownSec: 7200, freeEverySec: 14400, gemCost: 30 },
  michelin: { stepMult: 0.10, costs: [100, 200, 400, 800, 1600] },
  ads: { noRewardedBeforeSec: 120, noMidgameBeforeSec: 180, noMidgameAfterRewardedSec: 30, guardTimeoutSec: 60 },
  /** Onboarding arrows: grill → table → cash → first pad (PRD §2.2). Steps 1–3 are fixed, the rest are pads. */
  tutorial: { arrowSteps: 4, fixedSteps: 3 },
  perf: { maxParticles: 300 },
} as const;

export type Balance = typeof balance;
