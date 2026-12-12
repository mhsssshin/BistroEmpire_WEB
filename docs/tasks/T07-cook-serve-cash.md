# T07 Cooking, carrying, serving and cash stacks

- **Milestone:** M1
- **Depends on:** T06
- **Status:** todo

## Goal
PRD Stage A core: the player helps cook at the grill, carries dishes, serves, and collects cash with the magnet effect.

## Read first
- PRD v1.1 §2.1 Stage A, §5.1
- ARCHITECTURE §4.3 (no-chef assist), §4.6 priorities

## Deliverables
- `sim/systems/Stations.ts` (order queue, progress, output slots), player auto-interact priorities, carry stack (cap from balance)
- Cash stack tiers (visual steps), collect = cash added + magnet arc event; table cleaned by the player when no Cashier is assigned
- Basic SFX hooks (events only; sound in T14)

## Acceptance criteria
- [ ] From a fresh save, walking grill → table → stack serves the first customer and banks cash ≤ 10 s (good path)
- [ ] Interact priorities match ARCHITECTURE §4.6 (unit test with crafted positions)
- [ ] No dish is lost or duplicated (invariant check each tick in tests)

## Tests to add or update
- tests/stations.test.ts
- tests/player-interact.test.ts
- e2e E02 first-serve timing with scripted input

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
