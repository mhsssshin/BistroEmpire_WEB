# AGENTS.md — rules for every coding agent working on Bistro Empire

This file is the single source of truth for how code is written in this repo. `CLAUDE.md` and
`.github/copilot-instructions.md` point here. If a task card, a prompt or a comment disagrees with this file,
this file wins; if this file disagrees with a CrazyGames requirement, the requirement wins and this file must be fixed.

## 0. What you are building
**Bistro Empire — Street to Skyline**: an active-to-idle restaurant tycoon for **CrazyGames** (desktop + mobile web,
landscape and portrait; full-viewport adaptive stage since v1.1, D-007). The player walks a chef-owner around a street cart, serves food and picks up cash, unlocks build pads,
hires Chef / Runner / Cashier staff, removes bottlenecks, and opens 5 venues up to a skyline bistro.

Read in this order before touching code:
1. `docs/PRD_v1.1.md` — the product spec you implement (the original `docs/PRD.md` is history; never edit it).
2. `docs/ARCHITECTURE.md` — module layout, state machines, save schema, SDK adapter contract.
3. `docs/DATA_SCHEMAS.md` — content data types. `docs/BALANCE.md` — formulas and targets.
4. The task card you were given in `docs/tasks/` and its milestone in `docs/MILESTONES.md`.
5. `docs/TEST_PLAN.md` and `docs/QA_CHECKLIST.md` for what "tested" means.

Values marked **OPEN** in PRD v1.1 use the default written there. Do not invent a different answer; if a task depends
on an OPEN item in a way the default does not cover, stop and ask.

## 1. Stack (fixed)
- TypeScript (strict) + Vite + HTML5 Canvas 2D for the world, DOM/CSS for HUD and modals. **No game framework,
  no physics engine, no UI framework, no runtime dependencies.** Dev dependencies allowed: `typescript`, `vite`,
  `esbuild`, `playwright`. Anything else needs a line in `docs/DECISIONS.md` explaining why.
- Node ≥ 20. ES modules everywhere (`"type": "module"`).
- Audio: Web Audio API, synthesized at runtime (no audio files unless a task card says so).
- CrazyGames HTML5 SDK v3 via `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js">` at the top of `<head>`.
  This is the **only** absolute URL allowed in the build.
- `vite.config.ts`: `base: './'`, `build.assetsInlineLimit: 0`, `target: 'es2019'`, no sourcemaps in release.

## 2. Architecture rules (summary of docs/ARCHITECTURE.md)
```
src/
  main.ts              boot: SDK.init -> loadingStart -> Save.load -> Offline calc -> Engine.start -> loadingStop -> gameplayStart
  core/                Engine (FixedStepper, full-viewport adaptive stage — D-007), InputManager, AudioManager, SaveManager, Clock, Rng, events
  sdk/                 CrazyGamesAdapter (+ stub). The ONLY place that touches window.CrazyGames
  sim/                 PURE simulation: World, agents (Player, Chef, Runner, Cashier, Customer), Economy, Events (rush/critic),
                       Stars, Missions, Cards, Offline. No DOM, no window, no Date.now, no Math.random.
  data/                venues.ts, stations.ts, staff.ts, cards.ts, missions.ts, balance.ts (all tunables), locales/*.ts
  ui/                  Renderer (canvas layers), Hud (DOM), Panels, Modals, AdFlow controller, Juice (particles/tweens)
  app/                 AppStateMachine (Boot/Playing/Panel/Modal/AdBlocking/VenueTransition), wiring of sim <-> ui <-> sdk
  debug/               test hooks (window.__be) and URL flags; tree-shaken out unless ?test=1 at runtime check
```
- `sim/` must run unchanged in Node (bundled with esbuild) for tests, balance bots and preview recording.
  The lint check `npm run check:purity` (to be written in task T01) fails the build if `sim/` or `data/` imports
  from `ui/`, `app/`, `sdk/`, `core/InputManager`, or references `window`, `document`, `Date.now`, `Math.random`,
  `performance.now`, `localStorage`.
- The simulation advances only in fixed ticks: `FIXED_DT = 1/60`. Max accumulated frame time 0.25 s (15 steps).
  Rendering interpolates between the last two sim states. All durations in sim are integer ticks
  (`secToTicks(s) = Math.round(s * 60)`).
- Randomness: one seeded PRNG (`mulberry32`) owned by the World; sub-streams by `rng.fork(label)`. Same seed + same
  input log ⇒ identical state hash at any frame rate.
- Wall-clock things (offline time, ad cooldowns, free crate timer, daily reset, daily ad cap) use an injected `Clock`
  (`now(): number` epoch ms, `today(): 'YYYY-MM-DD'` local). Tests inject a fake clock.
- One save key `bistro_empire_save_v1`, JSON, with `v` schema version and a migration chain. All save access goes
  through `SaveManager` → `CrazyGamesAdapter.data`.
- All tunable numbers live in `src/data/balance.ts` (and content tables in `src/data/*`). No magic numbers in logic.
- All player-visible strings go through `t('key')` from `src/data/locales/`. English is complete; other locales may
  fall back key-by-key to English.

## 3. Coding standards
- `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`. No `any` (use `unknown` + narrowing).
  `// @ts-expect-error` only with a reason.
- Small modules (< 400 lines). Pure functions for formulas (`sim/economy.ts`) with unit tests.
- Classes only for long-lived stateful systems (Engine, World, managers). Plain data objects for state that is saved.
- Name things after the PRD vocabulary: Venue, Station, Pad, Table, CashStack, Chef, Runner, Cashier, Customer, Rush,
  Critic, StarGoal, GoldenStar, Card, Crate, Boost, Investor, Offline, Royalty, Michelin.
- No `setTimeout`/`setInterval` for gameplay; gameplay timing is ticks. Timers are allowed only in `sdk/` (ad
  timeouts) and `ui/` (DOM animation cleanup).
- Errors: never let an exception in SDK/ads/save stop the game. Wrap SDK calls; log with `console.warn`.
- Formatting: 2 spaces, single quotes, semicolons, max line 120 (see `.editorconfig`). Keep diffs focused.
- Comments explain *why* (and cite the PRD/CrazyGames rule when a line exists because of one).

## 4. Budgets
| Budget | Limit | How it is checked |
|---|---|---|
| Initial download (to first `gameplayStart`) | ≤ 5 MB target, 20 MB hard (mobile homepage) | `scripts/zip_release.mjs` |
| Files in build | ≤ 50 target, 1,500 hard | `zip_release.mjs` |
| Time to interactive | ≤ 5 s on a mid laptop, local server | e2e E01 timing |
| Sim tick | ≤ 2 ms at the busiest venue (Venue 5, full staff, rush) | `npm run bench` |
| Render frame | ≤ 8 ms at 1280×720 DPR 1 (mid laptop) | `npm run bench` + e2e soak FPS log |
| Particles | ≤ 300 live | assert in Juice |
| Save size | ≤ 30 KB JSON (SDK limit 1 MB) | unit test |
| Memory | no growth > 20 MB over a 10-min soak | e2e soak |
- Static layers (floor, walls, counters) are cached to offscreen canvases; rebuild them on resize, DPR change and
  context loss. Clear every frame to an opaque color before drawing (lesson from Chroma Frontier v1.1.1).
- Handle every resize source: `resize`, `visualViewport`, `orientationchange`, `ResizeObserver`, DPR change, and a
  per-frame size check. Cap DPR at 2.

## 5. CrazyGames rules (non-negotiable)
Verified against docs.crazygames.com on 2026-12-12. Links in `docs/QA_CHECKLIST.md`.
1. **Lands in gameplay immediately** (0 clicks); `gameplayStart` once the venue is interactive.
2. `gameplayStop` on every break (panel/modal/pause/ad/venue transition/Star Review), `gameplayStart` on resume.
   Do not send them for focus loss (CrazyGames handles that).
3. **Ads only through the SDK**. `requestAd('midgame'|'rewarded')`. From request until `adFinished`/`adError`:
   input-blocking spinner, sim paused. Mute audio **only on `adStarted`**. Reward **only on `adFinished`**.
   Always pass `adError`. Guard timeout 60 s.
4. Rewarded offers: never on the active gameplay canvas; video icon + "Ad" + concrete reward text; the non-ad option
   (Gems / CLAIM 1× / No thanks) is the **same size, font, color contrast**, shown immediately, never delayed;
   one ad per reward; respect cooldowns/caps and show a timer or hide the button. No rewarded offers until the
   first-session tutorial is done (the Offline 2× offer on return is exempt).
5. Midgame only at Venue opening CONTINUE and Star Review CONTINUE; never in the first 3 minutes of a session, before
   the tutorial is done, or within 30 s after a rewarded ad. SDK handles the rest (`adCooldown` is a normal error).
6. Ads unavailable (Basic Launch `adsDisabled`, adblock, `disabled` env, offline app mode): ad buttons disabled with an
   inline note `Ad unavailable — try again later`. **No popups** for this. Game never freezes, never penalizes.
7. Respect `SDK.game.settings.muteAudio` and its change listener; the in-game mute can never un-mute it.
8. Save progress with the **Data module** (`SDK.data`) when the SDK env is `crazygames` or `local`; localStorage only
   in the stub/disabled env. Read before write. Handle `dataModuleDisabled` gracefully.
9. Mobile controls decided by `SDK.user.systemInfo.device.type`, not touch detection. Locale from
   `systemInfo.locale`, English fallback. HUD padding uses `--safe-area-inset-*` in the CrazyGames app.
10. Keys: no `Escape` binding, no `Ctrl/Cmd+W`. Use `event.code` (layout-independent physical keys).
    `preventDefault` on arrows/Space/Tab while playing.
11. No custom fullscreen button, no external links, no cross-promotion, no app-store links, no login, no IAP.
12. Readable at DPR 1 at all 10 CrazyGames sizes (list in QA_CHECKLIST). Consistent at 30/60/144/165/240 Hz.
13. `happytime()` only when a new venue opens. PEGI 12: no alcohol, no violence.
14. Relative paths only in the build; `index.html` at the zip root.

## 6. Testing requirements
Every task card lists its tests. In general:
- **Unit/sim tests** (`npm test`, Node, no browser): formulas, state machines, save migration, offline math,
  ad-flow controller with a fake adapter, mission/card logic.
- **Determinism** (`npm test`): same seed + input log ⇒ identical per-tick state hash at 30/60/144/165/240 Hz and with
  50–200 Hz jitter.
- **Balance** (`npm run balance`): bots play the real sim headless; results must meet `docs/BALANCE.md` targets;
  report in `tests/balance-report.json`.
- **E2E** (`npm run test:e2e`, Playwright Chromium against `dist/`): onboarding, input, ads (stub flags), equal-size
  buttons, 10 QA resolutions, save/reload, offline modal, SDK call log, locale, mute, focus loss, real SDK local
  mode. Report in `tests/e2e-report.json`, screenshots in `docs/screens/`.
- New behavior ⇒ new or updated test in the same commit. Never delete or weaken a test to make it pass; fix the code
  or, if the spec changed, update the spec doc first and say so in the commit.
- Sandboxes often cap a command at ~2 minutes: the e2e runner must support `ONLY=<regex>` and `REPORT=<path>` so it can
  run in chunks, and long sims must accept `FROM`/`TO` or a seed subset.

Test-only URL flags (never set by the game itself): `?nosdk=1` stub SDK, `?adfail=1` every ad errors `unfilled`,
`?adblock=1` hasAdblock true, `?adsdisabled=1` env behaves like Basic Launch, `?adfast=1` 0.4 s fake ads,
`?muteAudio=true` SDK mute, `?test=1` expose `window.__be`, `?manual=1` frames advanced by the test,
`?seed=N`, `?clock=<epoch ms>` fake wall clock, `?sdklog=1` console log of SDK calls, `?device=mobile|tablet` stub
`systemInfo.device.type`.

## 7. Definition of done (per task)
A task is done only when all of these are true:
1. Acceptance criteria in the task card are met and demonstrated (test name or screenshot path in the PR/commit body).
2. `npm run typecheck`, `npm run check:purity`, `npm test` pass; `npm run test:e2e` passes for affected areas
   (full run before a milestone is closed); `npm run build` succeeds and `zip_release` limits pass.
3. No console errors in the e2e runs. No new `TODO` without a task card reference (`TODO(T14)`).
4. Docs updated if behavior, data shape, save schema or a tunable changed (`ARCHITECTURE.md`, `DATA_SCHEMAS.md`,
   `BALANCE.md`, `QA_CHECKLIST.md` status column). Save schema change ⇒ bump `v` + migration + test.
5. Screens affected by the change re-captured at 821×462 and 1920×1080 at least, and reviewed by opening the image.
6. `docs/MILESTONES.md` task checkbox ticked with the commit SHA.

## 8. Forbidden
- Editing `docs/PRD.md`.
- Ad SDKs or ad code other than the CrazyGames SDK; analytics, trackers, fonts or assets from external URLs at runtime.
- `Math.random()`, `Date.now()`, `performance.now()` inside `src/sim/` or `src/data/`.
- Gameplay that requires a rewarded ad to progress; giving a reward on `adError`; chaining two ads for one reward;
  ad buttons on the gameplay canvas; delayed or smaller "No thanks"; muting on request instead of `adStarted`.
- Real-money purchases, selling gems, external links, custom fullscreen, `Escape` bindings, touch-detection-based
  mobile UI, `localStorage` writes when the SDK env is `crazygames`/`local` (except through the adapter fallback).
- Copyrighted names/art (no real restaurant brands, no trademarked characters). Alcohol in menus or art.
- Committing `node_modules/`, `dist/`, `release/`, large raw recordings (`*.png` frame dumps, raw videos > 50 MB).
- Weakening/deleting tests to get green; disabling TypeScript strictness; `eslint-disable`-style blanket ignores.

## 9. Commits and branches
- Conventional Commits: `feat(sim): runner carry capacity`, `fix(ads): reward only on adFinished`,
  `test(e2e): 10 QA sizes`, `docs(balance): venue 3 targets`, `chore(build): zip limits`, `perf(render): cache floor`.
  Scopes: `sim, data, ui, app, sdk, core, audio, save, ads, i18n, build, test, docs, assets, balance`.
- Reference the task card: `feat(sim): customer state machine (T05)`.
- One task card ⇒ one or a few focused commits. Work on `main` only if the user says so; otherwise a branch
  `t05-customer-ai` and a draft PR.
- Commit body lists: what changed, tests run (+ result), screenshots/reports updated.
- Version: `package.json` semver; `0.x` until the CrazyGames upload, `1.0.0` for the first upload.

## 10. When unsure
Prefer the behavior that is safer for CrazyGames QA and for the player (pause, don't punish, don't lose progress).
Write the open question at the top of your task output instead of guessing silently.
