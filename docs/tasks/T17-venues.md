# T17 Venues 2–5, transition, royalty, VENUES tab

- **Milestone:** M3
- **Depends on:** T16
- **Status:** done

## Goal
Open the franchise: four more venues with their own menus, palettes and layouts, plus royalty from past venues.

## Read first
- PRD v1.1 §3.2 (OPEN Q1 default), ARCHITECTURE §4.8
- DATA_SCHEMAS §2

## Deliverables
- Venue 2–5 layouts and data, VENUES tab (progress, fee, preview of locked venue), Venue Opening modal with `happytime()`, royalty snapshot + income
- `reportGameCompletedPercentage` and `setGameContext` via adapter

## Acceptance criteria
- [x] Opening a venue resets cash to seedCash, keeps gems/cards/GS/Michelin, starts royalty from the previous venue
- [x] Revisiting a past venue is view-only and does not change progress
- [x] Progress percent: 20% per venue completed + stars×4% inside the current venue, monotonic

## Tests to add or update
- tests/venue-transition.test.ts
- e2e E23 open venue 2 via test hooks

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
