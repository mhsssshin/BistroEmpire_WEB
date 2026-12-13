# T19 Cards and crates

- **Milestone:** M3
- **Depends on:** T18
- **Status:** done

## Goal
Collectible manager/equipment cards with merges and permanent passives; free crate timer.

## Read first
- DATA_SCHEMAS §5 (12 cards, odds, merge costs)
- PRD v1.1 §3.3, §4.1 #5

## Deliverables
- `sim/cards.ts` (seeded roll, merge, overflow gems, aggregated passives), CARDS tab (collection, odds shown, merge, free crate timer, gem crate)
- Crate opening modal (short, skippable)

## Acceptance criteria
- [x] Odds over 100k seeded rolls within ±0.5% of 70/25/5
- [x] Passives apply in economy/agents (tests per effect kind)
- [x] Free crate timer uses wall clock and survives reload

## Tests to add or update
- tests/cards.test.ts
- e2e E25 open free crate + merge

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
