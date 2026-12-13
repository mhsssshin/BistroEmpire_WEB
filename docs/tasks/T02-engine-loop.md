# T02 Engine loop, fixed stepper, clock, RNG, stage

- **Milestone:** M0
- **Depends on:** T01
- **Status:** done (e381bcb)

## Goal
Build the frame-rate independent loop and the 16:9 stage everything else draws into.

## Read first
- PRD v1.1 §7
- ARCHITECTURE §3, §5, §9
- AGENTS §2 (ticks, Clock, Rng), §4 (resize lessons)

## Deliverables
- `core/FixedStepper.ts` (60 Hz, max 0.25 s accumulation, manual mode), `core/Engine.ts` (rAF, alpha, pause/resume, visibility/blur suspend)
- `core/Clock.ts` (SystemClock, FakeClock), `core/Rng.ts` (mulberry32, fork), `core/EventBus.ts`
- Letterboxed 1280×720 stage; backing store = CSS size × min(DPR,2); handles window resize, visualViewport, orientationchange, ResizeObserver, DPR change, per-frame size check; opaque clear each frame
- `sim/hash.ts` stable hash helper; `sim/World.ts` stub with a tick counter and an rng-driven dummy entity for tests

## Acceptance criteria
- [x] Stepper produces the same number of ticks for the same total time split as 30/60/144/165/240 Hz frames and random 50–200 Hz jitter
- [x] Sim is suspended (tick counter frozen) on blur/hidden and resumes on focus
- [x] Canvas fills the container at 16:9 with bars; no blurry scaling at DPR 1 and 2

## Tests to add or update
- tests/stepper.test.ts
- tests/rng.test.ts (sequence fixed for seed 1, fork independence)
- e2e E00b: resize 821×462 → 1920×1080 keeps 16:9, no errors

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
