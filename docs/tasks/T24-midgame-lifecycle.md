# T24 Midgame pacing, lifecycle events, ads-unavailable paths

- **Milestone:** M4
- **Depends on:** T23
- **Status:** todo

## Goal
Midgame only at venue opening / Star Review, perfect gameplayStart/Stop pairing, and a game that never breaks without ads.

## Read first
- PRD v1.1 §4.2, §8
- AGENTS §5

## Deliverables
- Midgame calls with pacing rules (session < 180 s, tutorial, 30 s after rewarded)
- Lifecycle audit: every App state transition emits the right gameplayStart/Stop; blur/hidden emits none
- Ads unavailable (adsDisabled, adblock, disabled env, isOfflineMode): disabled buttons + inline note, no popups
- Safe-area CSS vars on HUD for app applicationType

## Acceptance criteria
- [ ] Call log never shows two consecutive gameplayStart or gameplayStop
- [ ] With `?adsdisabled=1` and `?adblock=1` the full venue-1→2 path completes with zero ad rewards and no frozen state
- [ ] No midgame in the first 180 s even at Star Review

## Tests to add or update
- e2e E07 placement rules, E09 adblock, E10 Basic Launch, E18 focus loss, E27 lifecycle pairing

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
