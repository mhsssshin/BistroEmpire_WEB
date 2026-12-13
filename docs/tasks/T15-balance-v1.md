# T15 Balance bot harness v1

- **Milestone:** M2
- **Depends on:** T14
- **Status:** done

## Goal
Headless bots play the real simulation so tuning is measured, not guessed.

## Read first
- BALANCE §3–§5

## Deliverables
- `tests/balance/bots.ts` (casual, good; admax/noad stubs), `tests/balance/run.ts` CLI with BOTS/VENUES/SEEDS env, `tests/balance-report.json`
- Tuning of Venue 1 numbers in `data/balance.ts` + table update in BALANCE.md

## Acceptance criteria
- [x] B1–B5, B13–B15 pass for Venue 1 with 40 seeds
- [x] A 20-minute V1 session simulates in < 10 s on a laptop

## Tests to add or update
- npm run balance (V1 rows) — report committed

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
