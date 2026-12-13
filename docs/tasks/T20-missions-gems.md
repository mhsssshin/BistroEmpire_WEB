# T20 Missions, achievements, login calendar, gems, Michelin

- **Milestone:** M3
- **Depends on:** T19
- **Status:** done

## Goal
Daily reasons to return and a real non-ad gem economy.

## Read first
- PRD v1.1 §3.1, §3.5
- DATA_SCHEMAS §6
- BALANCE B9

## Deliverables
- Mission pool (20), achievements (25), 7-day calendar, daily reset by local date, mission badge + list, claim flow
- Michelin upgrades in the BOOST/SHOP drawer; gem boost purchase (non-ad path)

## Acceptance criteria
- [x] 3 missions per day, date-seeded, no duplicate kinds; progress event-driven
- [x] Daily reset at local midnight via Clock; changing the clock backwards does not re-grant
- [x] noad bot gem income meets B9

## Tests to add or update
- tests/missions.test.ts
- tests/daily.test.ts

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
