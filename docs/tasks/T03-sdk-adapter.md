# T03 CrazyGames adapter, stub, flags, test hooks, release zip

- **Milestone:** M0
- **Depends on:** T02
- **Status:** done (5091944)

## Goal
Wrap the CrazyGames SDK v3 behind one adapter with a stub for local/QA, add debug hooks and the release zip checker.

## Read first
- ARCHITECTURE §8 (contract)
- AGENTS §5, §6 (flags)
- docs.crazygames.com/sdk/intro, /sdk/video-ads, /sdk/game, /sdk/data, /sdk/user (verify before coding)
- Reference: EchoHeist_WEB src/sdk/CrazyGamesAdapter.ts behavior (stub flags, 9 s init race, 60 s ad guard, call log) — reimplement, do not copy

## Deliverables
- `sdk/CrazyGamesAdapter.ts`, `sdk/SdkStub.ts`, `debug/flags.ts`, `debug/hooks.ts` (`window.__be` only with `?test=1`)
- Boot sequence in `main.ts` per ARCHITECTURE §3 with loadingStart/Stop and gameplayStart (on the blank venue)
- `scripts/zip_release.mjs`: zip `dist/` with index.html at root → `release/bistro-empire-web-v<version>.zip`; fail on absolute asset paths, > 1,500 files, > 20 MB; print sizes

## Acceptance criteria
- [x] Real SDK script served locally (`environment=local`) initializes and the call log shows `init:local, loadingStart, loadingStop, gameplayStart`
- [x] On a foreign host or with the script blocked, the game still boots (stub, env `disabled`) within the 9 s guard
- [x] `requestAd` resolves exactly once for finished, every error code, a thrown exception, and a 60 s silent SDK
- [x] `data` uses SDK.data in crazygames/local and localStorage otherwise; `dataModuleDisabled` falls back with one warning
- [x] `npm run release` produces the zip and passes limits

## Tests to add or update
- tests/adapter.test.ts (fake SDK objects for each env and ad outcome)
- e2e E20 real SDK local mode call log; E00c script blocked → boots

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.

## Notes
Do not mute in the adapter; AudioManager subscribes to onStart/finish via AdFlow later (T23).
