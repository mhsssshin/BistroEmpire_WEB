# T18 Offline earnings

- **Milestone:** M3
- **Depends on:** T17
- **Status:** todo

## Goal
Reward coming back: compute offline income safely and offer CLAIM 1× / Ad 2× (ad wired in T23).

## Read first
- PRD v1.1 §3.4
- BALANCE (offline formula, B10, B11)

## Deliverables
- `sim/offline.ts` pure; Offline modal with equal-size buttons and "N upgrades ready"
- Clock guard: backwards clock → 0 and resync; cap 8 h (+card)

## Acceptance criteria
- [ ] away 4 min → no modal; 2 h → amount = 7200 × (auto×rate + royalty); 30 h → capped
- [ ] Modal pauses the game; claim is saved immediately

## Tests to add or update
- tests/offline.test.ts (FakeClock cases)
- e2e E24 offline modal with `?clock=`

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
