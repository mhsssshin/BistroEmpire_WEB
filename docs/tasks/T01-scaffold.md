# T01 Project scaffold and guard rails

- **Milestone:** M0
- **Depends on:** —
- **Status:** done (404ccb3)

## Goal
Create the empty project so every later task has the same tooling: build, typecheck, purity check, test runners, release zip. No gameplay.

## Read first
- AGENTS.md §1–§4, §6, §9
- docs/ARCHITECTURE.md §1
- Reference: how EchoHeist_WEB / ChromaFrontier_WEB wired vite, tests and scripts (do not copy code)

## Deliverables
- `package.json` (type module, Node ≥ 20) with scripts: `dev`, `typecheck`, `check:purity`, `build` (= typecheck + purity + vite build), `test`, `test:e2e`, `balance`, `bench`, `release`, `covers`, `preview:record`
- `tsconfig.json` (strict, noUncheckedIndexedAccess, noImplicitOverride), `vite.config.ts` (base `./`, assetsInlineLimit 0, target es2019, no sourcemap)
- `index.html` shell: SDK v3 `<script>` first in `<head>`, `#stage` canvas, `#hud`, `#panels`, `#modals`, `#blocker`; CSS: `user-select:none`, `touch-action:none`, no scroll, letterbox background
- `scripts/check_purity.mjs`: fails if `src/sim/**` or `src/data/**` import outside allowed modules or mention `window|document|Date.now|Math.random|performance.now|localStorage`
- `tests/serve.mjs` static server for `dist/` (and a CrazyGames-style iframe page `tests/iframe.html`)
- `tests/run.mjs` node test runner (esbuild-bundles `tests/**/*.test.ts`, supports `ONLY=`), `tests/e2e/run.mjs` Playwright runner skeleton with `ONLY=` and `REPORT=`
- Empty folder skeleton from ARCHITECTURE §1 with one-line `README` comments where useful; `src/main.ts` that draws a solid background only

## Acceptance criteria
- [x] `npm install && npm run build` succeeds; `dist/index.html` uses only relative paths except the SDK script
- [x] `npm run check:purity` fails on a deliberately bad fixture (tested) and passes on the tree
- [x] `npm test` runs and reports 0 failures (one smoke test); `npm run test:e2e` runs one test that loads `dist/` with `?nosdk=1` and sees the canvas
- [x] No runtime dependencies in `package.json`

## Tests to add or update
- tests/purity.test.ts (good + bad fixture)
- e2e E00 smoke (canvas present, no console errors)

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.

## Notes
Use Playwright Chromium; document `npx playwright install chromium` in README dev section.
