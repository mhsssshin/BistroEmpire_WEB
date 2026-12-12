# T08 Build pads, onboarding arrows and core HUD

- **Milestone:** M1
- **Depends on:** T07
- **Status:** todo

## Goal
Unlock tables, stations and hires by standing on pads; teach the first loop with floor arrows; show cash, gems, $/s.

## Read first
- PRD v1.1 §2.2, §6 HUD
- DATA_SCHEMAS PadDef
- BALANCE B1–B3

## Deliverables
- `sim/systems/Pads.ts` (drain while standing at padDrainPerSec, partial progress kept, effect on completion, `requires` gating)
- Onboarding: arrow steps grill → table → cash → table-2 pad ($30); auto-skip rules; no text popups
- `ui/Hud.ts` DOM: Cash, Gems, $/s, star bar placeholder, mute and pause buttons; `ui/format.ts` (K/M/B/T/Qa/Qi/e) with tests
- Pause menu (P / ‖) with resume, mute, language placeholder; gameplayStop/Start around it

## Acceptance criteria
- [ ] First pad unlock ≤ 25 s in the scripted e2e; arrows disappear after step 4 or when skipped
- [ ] Formatter: 999 → `999`, 1,234 → `1.23K`, 1e15 → `1.00Qa`, 1e21 → `1.00e21`; no NaN shown ever
- [ ] HUD readable at 821×462 and 800×450 (text ≥ 18 px equivalent, currencies ≥ 22 px)

## Tests to add or update
- tests/pads.test.ts
- tests/format.test.ts
- e2e E01 boot→interactive timing, E02b onboarding, screenshots at 821×462/1920×1080/800×450

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
