# T10 Economy formulas and UPGRADES panel

- **Milestone:** M2
- **Depends on:** T09
- **Status:** todo

## Goal
Implement the pure economy module and the station level-up panel with milestone jumps.

## Read first
- BALANCE §1–§2
- PRD v1.1 §3.3
- DATA_SCHEMAS §3

## Deliverables
- `sim/economy.ts` pure functions (cost, price, income/s breakdown, investor reward, offline, royalty, global mult)
- UPGRADES panel (tab 1 / U): per station level, next cost, ×1/×10/MAX buy, milestone progress bar, tier preview; panel pauses the game
- Milestone tier visuals swap on the station (placeholder deco) + MilestoneReached event

## Acceptance criteria
- [ ] Formulas match BALANCE table values for sample inputs (golden numbers in tests)
- [ ] Buying ×10/MAX never overspends and is atomic
- [ ] Opening the panel sends gameplayStop; closing sends gameplayStart; sim ticks frozen while open

## Tests to add or update
- tests/economy.test.ts
- e2e E21 panel pause semantics + buy

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
