# T05 Player movement, input and camera

- **Milestone:** M1
- **Depends on:** T04
- **Status:** todo

## Goal
Let the player walk the owner around with keyboard, mouse drag or a floating joystick, identically at any frame rate.

## Read first
- PRD v1.1 §2.3
- ARCHITECTURE §4.6, §6
- CrazyGames: technical (system info for mobile), quality (restricted keys)

## Deliverables
- `core/InputManager.ts` (event.code keys, drag vector, joystick, `preventDefault` on arrows/Space/Tab, no Escape), MoveIntent per tick, input log for replay
- `sim/agents/Player.ts` movement with wall sliding, speed from balance; camera follow with dead zone
- Joystick shown when `adapter.deviceType` is mobile/tablet or on first real touch event

## Acceptance criteria
- [ ] Holding W for 120 ticks moves the same distance at 30/60/144/165/240 Hz
- [ ] AZERTY: pressing physical Z/Q/S/D keys moves (event.code)
- [ ] Arrow keys and Space do not scroll the page; Escape does nothing in game
- [ ] On `device.type=desktop` no joystick until a touch event arrives

## Tests to add or update
- tests/player-determinism.test.ts
- e2e E03 keys + no scroll, E13 touch joystick at 800×450 (CDP touch)

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
