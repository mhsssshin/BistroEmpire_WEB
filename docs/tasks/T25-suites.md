# T25 Determinism, responsive and performance suites

- **Milestone:** M4
- **Depends on:** T24
- **Status:** todo

## Goal
Prove frame-rate independence, readability at all CrazyGames sizes, and the performance budgets.

## Read first
- TEST_PLAN §3–§5
- AGENTS §4

## Deliverables
- Determinism suite (30/60/144/165/240 Hz + jitter, V1 and V5, staff + rush)
- Responsive suite at the 10 CrazyGames sizes + iframe + mobile landscape; overlap/clip detection of HUD, tabs, modals
- `npm run bench` + 10-min soak with FPS/memory log

## Acceptance criteria
- [ ] All suites green; screenshots in docs/screens/ reviewed
- [ ] Budgets in AGENTS §4 met and recorded in QA_CHECKLIST

## Tests to add or update
- tests/determinism.test.ts
- e2e E14 sizes, E28 soak

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
