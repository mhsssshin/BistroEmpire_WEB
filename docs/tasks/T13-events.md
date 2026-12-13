# T13 Lunch Rush and VIP Critic

- **Milestone:** M2
- **Depends on:** T12
- **Status:** done

## Goal
Every 3 minutes a 30-second rush (more customers or a VIP critic) makes bottlenecks visible and exciting.

## Read first
- PRD v1.1 §2.1 (rush rules)
- DATA_SCHEMAS §7

## Deliverables
- `sim/systems/Events.ts` scheduler in ticks, first rush after 240 s of session
- Rush banner (DOM, non-blocking), critic customer variant with timer ring, star bonus event

## Acceptance criteria
- [x] Rush timing identical across frame rates; no rush before 240 s
- [x] Critic served within window ⇒ tip ×2 + StarBonus event; missed ⇒ leaves without penalty

## Tests to add or update
- tests/events.test.ts

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
