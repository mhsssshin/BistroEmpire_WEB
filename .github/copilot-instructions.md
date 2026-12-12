# Copilot instructions — Bistro Empire (CrazyGames HTML5 tycoon)

Full rules: `AGENTS.md` (authoritative). Spec: `docs/PRD_v1.1.md`. Short version:

- Stack: TypeScript strict + Vite + Canvas 2D (world) + DOM (HUD/modals) + Web Audio + CrazyGames SDK v3. No frameworks,
  no runtime dependencies. `vite base: './'`; the SDK script is the only absolute URL.
- `src/sim/` and `src/data/` are pure: no DOM/window, no `Date.now`, `Math.random`, `performance.now`, `localStorage`.
  Fixed 60 Hz ticks, durations in ticks, seeded PRNG, injected wall `Clock`. Must run in Node.
- All tunables in `src/data/balance.ts`; strings via `t('key')`; save through `SaveManager` (key
  `bistro_empire_save_v1`, versioned with migrations).
- CrazyGames: land in gameplay with 0 clicks; `gameplayStart/Stop` around every break; ads only via SDK; spinner from
  request to `adFinished`/`adError`; mute only on `adStarted`; reward only on `adFinished`; non-ad option same size and
  shown immediately; no ad buttons on the gameplay canvas; midgame only at venue opening / Star Review CONTINUE and
  never in the first 3 minutes; ads-unavailable ⇒ disabled button + inline note, never a popup; respect `muteAudio`;
  Data module for saves; mobile UI from `systemInfo.device.type`; no `Escape` binding; use `event.code`.
- Never: edit `docs/PRD.md`, external links, custom fullscreen, IAP/selling gems, alcohol, weaken tests.
- Every change: tests in the same commit (`npm test`, e2e for UI), Conventional Commit referencing the task id
  (`feat(sim): runner carry capacity (T07)`).
