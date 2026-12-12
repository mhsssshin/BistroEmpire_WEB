# T14 Juice and audio

- **Milestone:** M2
- **Depends on:** T13
- **Status:** todo

## Goal
Make money and growth feel great: particles, springs, magnet arcs, synth SFX, BGM, mute that respects the SDK.

## Read first
- PRD v1.1 §5
- AGENTS §4 (particle cap), §5.7 (muteAudio)
- CrazyGames technical (iOS AudioContext resume on touchend)

## Deliverables
- `ui/Juice.ts` pools (≤ 300 particles), overshoot spring, cash arc, steam, hearts/stars
- `core/AudioManager.ts`: synth SFX (coin with rising pitch, sizzle, chime, pop, hire), generative BGM per venue mood; effectiveMute = sdkMute || userMute || adPlaying; resume on touchend/click
- Mute button + M key; persisted

## Acceptance criteria
- [ ] `?muteAudio=true` mutes and the HUD toggle cannot unmute; settings listener flips live
- [ ] No audio node leaks over a 10-min soak (node count stable)
- [ ] Particle cap holds during a rush

## Tests to add or update
- tests/audio-mute.test.ts (logic with fake SDK)
- e2e E12 mute semantics

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
