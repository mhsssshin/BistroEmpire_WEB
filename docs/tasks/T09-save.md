# T09 Save manager

- **Milestone:** M2
- **Depends on:** T08
- **Status:** done

## Goal
Persist progress through the Data module with a versioned, migratable, crash-proof save.

## Read first
- ARCHITECTURE §7
- DATA_SCHEMAS §9
- CrazyGames /sdk/data (1 MB limit, debounce, dataModuleDisabled)

## Deliverables
- `core/SaveManager.ts`: load → migrate → sanitize → backup on failure; save policy (15 s, events, visibilitychange/pagehide, ≤ 1 write/s)
- `tests/fixtures/saves/` (valid v1, corrupt JSON, NaN fields, future lastSavedAt, unknown ids)

## Acceptance criteria
- [x] Reload restores cash, gems, pads, levels, staff, settings, tutorial state
- [x] Corrupt saves never crash; raw string kept under the backup key; a fresh save starts
- [x] Serialized size of a late-game save ≤ 30 KB
- [x] With the real SDK in local mode, `data.setItem` appears in the call log after an unlock

## Tests to add or update
- tests/save.test.ts (round-trip, migration chain, sanitize cases, size)
- e2e E17 save/reload

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
