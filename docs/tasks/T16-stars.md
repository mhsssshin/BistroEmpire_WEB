# T16 Stars, Golden Stars, Star Review, next goal

- **Milestone:** M3
- **Depends on:** T15
- **Status:** done

## Goal
Give each venue five clear goals, celebrate them, and turn them into permanent growth.

## Read first
- PRD v1.1 §3.2 (stars, GS), §4.2 (Star Review is a midgame point — ad call added in T24)
- DATA_SCHEMAS StarGoal

## Deliverables
- `sim/systems/Stars.ts` (goal evaluation, award, GS), HUD star bar + "Next ★" line
- Star Review modal (time taken, income, next goal, CONTINUE), shown for stars 2–5; star 1 is a toast

## Acceptance criteria
- [x] Goals evaluate from state only (no hidden counters) and are tested per kind
- [x] GS multiplier applied in economy; recomputed from stars on load

## Tests to add or update
- tests/stars.test.ts
- e2e E22 star review flow

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
