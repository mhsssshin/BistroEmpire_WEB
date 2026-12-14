# T23 AdFlow and the five rewarded placements

- **Milestone:** M4
- **Depends on:** T22
- **Status:** done

## Goal
Implement the rewarded placements exactly as PRD v1.1 §4.1 with QA-safe UI.

## Read first
- PRD v1.1 §4.1, §4.3
- ARCHITECTURE §4.7
- CrazyGames /requirements/ads (re-read before coding)

## Deliverables
- `app/AdFlow.ts`, `ui/AdButtons.ts` RewardOffer (ad + alternatives rendered with the same component and size class)
- Placements: Boost drawer, Investor badge+modal, Offline 2×, Daily gems (3/5), Crate ad (timer)
- Spinner/blocker, mute on adStarted, reward toast on adFinished, inline note on error

## Acceptance criteria
- [x] Every offer: ad button and alternative have identical bounding boxes (± 1 px) and are visible immediately
- [x] Reward only on adFinished; adError/timeout gives nothing and resumes
- [x] No offers before the first-session tutorial is done (~120 s; Offline 2× on return is exempt); boost ad disabled while remaining > 10 min; investor badge hidden during cooldown
- [x] No ad button anywhere on the canvas

## Tests to add or update
- tests/adflow.test.ts (fake adapter, all outcomes)
- e2e E05 equal sizes for all 5 placements, E06 cooldowns/caps, E08 adError, E26 reward toasts

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
