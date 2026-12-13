# T06 Customers, tables and spawner

- **Milestone:** M1
- **Depends on:** T05
- **Status:** done

## Goal
Customers arrive, find a clean table, order from unlocked stations, wait, eat, leave cash and go.

## Read first
- ARCHITECTURE §4.2
- DATA_SCHEMAS §2 (spawn), §3 (orderWeight, eatSec)

## Deliverables
- `sim/agents/Customer.ts`, `sim/systems/Spawner.ts`, `sim/systems/Tables.ts` (clean/dirty, seats, cash stack per table)
- Order bubble world label with menu icon; customer sprites (placeholder vector)

## Acceptance criteria
- [x] With no staff and no player action, customers queue at the door when no clean table exists (no deadlock, no overlap)
- [x] Order choice follows orderWeight among unlocked stations (chi-square check over 10k seeded orders)
- [x] Paying puts a CashStack on the table and marks it Dirty; the next customer cannot sit until it is clean

## Tests to add or update
- tests/customer-fsm.test.ts
- tests/spawner.test.ts

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
