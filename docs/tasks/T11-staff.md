# T11 Staff AI and STAFF panel

- **Milestone:** M2
- **Depends on:** T10
- **Status:** done

## Goal
Chef, Runner and Cashier automate the three bottleneck stages; hire via pads/panel and upgrade them.

## Read first
- ARCHITECTURE §4.3–4.5
- PRD v1.1 §2.1 Stage B, §3.3 (caps, OPEN Q2 default)
- DATA_SCHEMAS §4

## Deliverables
- `sim/agents/Chef.ts`, `Runner.ts`, `Cashier.ts`; register pile auto-bank when a cashier exists
- STAFF panel (tab 2): hire next, per-role upgrades (speed, carry, cook, settle), caps shown
- autoIncomePerSec measurement (staff-only income, rolling 60 s) for offline/royalty

## Acceptance criteria
- [x] With 4 chefs, 2 runners, 1 cashier and the player idle, Venue 1 earns continuously for 30 sim-minutes without deadlock
- [x] Runner never carries more than carry cap; dishes go to the customer who ordered them
- [x] Caps enforced (chef 4, runner 6, cashier 3)

## Tests to add or update
- tests/staff-fsm.test.ts
- tests/automation-soak.test.ts (30 sim-min, invariants)

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
