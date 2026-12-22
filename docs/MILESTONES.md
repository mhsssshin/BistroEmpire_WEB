# Milestones — Bistro Empire

Each milestone ends with a playable build, green tests and updated docs. Work the task cards in order; a card may
start only when the cards in its "Depends on" are done. Tick a card with its commit SHA: `- [x] T05 … (abc1234)`.

Status: M0–M6 done — v1.0.0 upload-ready (tag v1.0.0). Next: the user's CrazyGames portal upload (README). Last plan update: 2026-12-15.

| Milestone | Goal | Exit criteria |
|---|---|---|
| **M0 Foundation** | Tooling, engine loop, SDK adapter, test harnesses | Blank venue boots in < 2 s with `gameplayStart`; `npm test`, `test:e2e` (E01), `release` run green |
| **M1 Active Kitchen Core** | PRD Stage A: walk, cook-assist, serve, collect cash, build pads, onboarding | First serve ≤ 10 s, first pad ≤ 25 s in e2e; determinism test green on V1 |
| **M2 Automation & Economy** | Save, upgrades, Chef/Runner/Cashier, bottleneck hint, rushes, juice & audio, balance bot v1 | B1–B5, B13–B15 pass on V1; save survives reload |
| **M3 Progression & Retention** | Stars, Golden Stars, 5 venues, royalty, offline, cards, missions, login calendar, Michelin, i18n | B6–B11, B14–B16 pass; offline modal e2e; EN/KO |
| **M4 SDK & Monetization** | 5 rewarded placements, midgame pacing, ads-unavailable paths, lifecycle, determinism/perf/responsive suites | All ad e2e tests; 10 QA sizes; Hz suite; perf budgets |
| **M5 Polish & Art** | Art pass, venue identity, mobile UX, accessibility of text | Screens reviewed at 10 sizes; size ≤ 5 MB |
| **M6 Release** | QA pass, store assets, release zip, handoff | QA_CHECKLIST all ✅ or ⏳(portal-only); zip + covers + videos + listing committed |

## M0 Foundation
- [x] [T01 Project scaffold and guard rails](tasks/T01-scaffold.md) (404ccb3)
- [x] [T02 Engine loop, fixed stepper, clock, RNG, stage](tasks/T02-engine-loop.md) (e381bcb)
- [x] [T03 CrazyGames adapter, stub, flags, test hooks, release zip](tasks/T03-sdk-adapter.md) (5091944)

## M1 Active Kitchen Core
- [x] [T04 Venue data model, Venue 1 layout, grid and renderer](tasks/T04-venue-world.md) (daba979)
- [x] [T05 Player movement, input and camera](tasks/T05-player-input.md) (942e726)
- [x] [T06 Customers, tables and spawner](tasks/T06-customers.md) (1fb5020)
- [x] [T07 Cooking, carrying, serving and cash stacks](tasks/T07-cook-serve-cash.md) (19bb025)
- [x] [T08 Build pads, onboarding arrows and core HUD](tasks/T08-pads-onboarding-hud.md) (4078356)

## M2 Automation & Economy
- [x] [T09 Save manager](tasks/T09-save.md) (b892e42)
- [x] [T10 Economy formulas and UPGRADES panel](tasks/T10-economy-upgrades.md) (b5fefcf)
- [x] [T11 Staff AI and STAFF panel](tasks/T11-staff.md) (77aacb6)
- [x] [T12 Bottleneck hint and customer patience](tasks/T12-bottleneck.md) (83f260a)
- [x] [T13 Lunch Rush and VIP Critic](tasks/T13-events.md) (a2ff5b8)
- [x] [T14 Juice and audio](tasks/T14-juice-audio.md) (4d399de)
- [x] [T15 Balance bot harness v1](tasks/T15-balance-v1.md) (db72db5)

## M3 Progression & Retention
- [x] [T16 Stars, Golden Stars, Star Review, next goal](tasks/T16-stars.md) (bac35ea)
- [x] [T17 Venues 2–5, transition, royalty, VENUES tab](tasks/T17-venues.md) (e5ce9a8)
- [x] [T18 Offline earnings](tasks/T18-offline.md) (a758181)
- [x] [T19 Cards and crates](tasks/T19-cards.md) (97dca2b)
- [x] [T20 Missions, achievements, login calendar, gems, Michelin](tasks/T20-missions-gems.md) (0cbc070)
- [x] [T21 Localization EN/KO](tasks/T21-i18n.md) (a292d80)
- [x] [T22 Balance pass: full game](tasks/T22-balance-full.md) (1993f63)

## M4 SDK & Monetization
- [x] [T23 AdFlow and the five rewarded placements](tasks/T23-rewarded.md) (4f6f0e6)
- [x] [T24 Midgame pacing, lifecycle events, ads-unavailable paths](tasks/T24-midgame-lifecycle.md) (01f76e7)
- [x] [T25 Determinism, responsive and performance suites](tasks/T25-suites.md) (761f80f)

## M5 Polish & Art
- [x] [T26 Art pass and venue identity](tasks/T26-art.md) (abaac2b)
- [x] [T27 UX polish and mobile](tasks/T27-ux-mobile.md) (cfa4109)

## M6 Release
- [x] [T28 QA pass](tasks/T28-qa-pass.md) (44f794f)
- [x] [T29 Store assets and listing](tasks/T29-store-assets.md) (27a458c)
- [x] [T30 Release build and handoff](tasks/T30-release.md) (a0e423b)

## M7 QA resubmission (v1.1, D-007)
- [x] V1.1 UI + art overhaul after the first QA review was declined: adaptive full-viewport stage, HUD band + objective
  card (tutorial step inside it), dock hidden during the tutorial, bottom-sheet panels, Jua font, lighting / street /
  blueprint ghosts / coin flights / confetti, characters ×1.15. Tests E00b, E15, E29, E30, E34 updated to the new spec.

## Post-launch (not scheduled)
- Season prestige "Grand Re-Opening" (OPEN Q6), menu banner experiment (OPEN Q8), cover A/B tests after Full Launch.
