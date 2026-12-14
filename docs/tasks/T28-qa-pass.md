# T28 QA pass

- **Milestone:** M6
- **Depends on:** T27
- **Status:** done

## Goal
Run every check in QA_CHECKLIST against the production build and record evidence.

## Read first
- docs/QA_CHECKLIST.md
- docs/TEST_PLAN.md

## Deliverables
- Updated QA_CHECKLIST status/evidence columns, e2e and balance reports, screens

## Acceptance criteria
- [x] Every item ✅ or ⏳ (only items that need the CrazyGames portal or a real iOS device in its QA tool; E1/E2 are produced in T29)

## Tests to add or update
- full npm test, test:e2e (chunked), balance

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
