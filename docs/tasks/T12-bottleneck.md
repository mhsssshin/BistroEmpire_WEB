# T12 Bottleneck hint and customer patience

- **Milestone:** M2
- **Depends on:** T11
- **Status:** todo

## Goal
Show the player where the restaurant is stuck, and let unhappy customers leave gently.

## Read first
- PRD v1.1 §2.1 (Bottleneck Hint, patience)
- BALANCE §1 (stage formulas), B14, B15

## Deliverables
- `sim/systems/Bottleneck.ts` every 120 ticks → event with kind + target
- World label above the target + dot on the tab that fixes it
- Patience gauge on waiting customers; LeavingSad with emote, no penalty beyond the lost sale

## Acceptance criteria
- [ ] Crafted scenarios produce the expected hint (no chef → Kitchen busy; 1 runner many tables → Waiting for food; no cashier many dirty tables → Tables to clear; all tables full → Need more tables)
- [ ] Hint never flickers more than once per 2 s

## Tests to add or update
- tests/bottleneck.test.ts
- screenshot of each hint kind at 821×462

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
