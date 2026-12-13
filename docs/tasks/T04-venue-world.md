# T04 Venue data model, Venue 1 layout, grid and renderer

- **Milestone:** M1
- **Depends on:** T03
- **Status:** done (daba979)

## Goal
Load Venue 1 (Sunny Street Cart) from data, build its walkable grid and draw it in 2.5D top-down.

## Read first
- DATA_SCHEMAS §1–§3
- PRD v1.1 §3.2 (palette), §6
- ARCHITECTURE §5 (layers, static cache)

## Deliverables
- `data/venues.ts` with Venue 1 complete (layout map, door, register, 4 station slots, 6 tables, pad list in tutorial order) and stubs for 2–5 (ids, palettes, menus)
- `data/stations.ts` (Venue 1 four stations with BALANCE §2 start values), `data/balance.ts` initial object
- `sim/grid.ts` (walkable mask, A* with path cache keyed by layout version), `sim/World.loadVenue()`
- `ui/Renderer.ts` static cache layer + dynamic layer, y-sorting, vector-drawn placeholders for stations/tables/door/register, `ui/Camera.ts`

## Acceptance criteria
- [x] Venue 1 renders without overlaps at 821×462 and 1920×1080; static layer rebuilt on resize/DPR change
- [x] A* finds door→every table and every station; blocked cells respected; path cache invalidates on layout version change
- [x] Data validation test: every pad `requires` exists, every station has a slot, ids unique, tutorialStep sequence 1..n

## Tests to add or update
- tests/grid.test.ts
- tests/data-validate.test.ts (runs over all venues)
- screenshot docs/screens/t04_v1_1920x1080.png reviewed

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
