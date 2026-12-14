# Bistro Empire — Street to Skyline

> **Status: M0 Foundation in progress** (see [docs/MILESTONES.md](docs/MILESTONES.md)).
>
> **상태: M0(기반) 진행 중.** 진행 상황은 [docs/MILESTONES.md](docs/MILESTONES.md)를 보세요.

An active-to-idle restaurant tycoon for **CrazyGames** (HTML5, desktop + mobile, landscape 16:9): start at a tiny street
cart, cook, serve and grab the cash, hire chefs, runners and cashiers, fix bottlenecks, and grow five venues up to a
skyline bistro. TypeScript + Vite + Canvas 2D + Web Audio + CrazyGames SDK v3, no game framework.

길거리 푸드 카트에서 직접 요리·서빙하며 시작해 직원을 고용하고 병목을 해결하며 5개 지점의 레스토랑 제국을 키우는
CrazyGames용 액티브-투-아이들 타이쿤입니다.

## Start with a coding agent / 에이전트로 시작하기
1. Open the repo in your agent (Claude Code, Codex, Copilot, Cursor …). The rules are in [`AGENTS.md`](AGENTS.md);
   Claude Code also reads [`CLAUDE.md`](CLAUDE.md), Copilot reads [`.github/copilot-instructions.md`](.github/copilot-instructions.md).
2. Decide the OPEN items first (list in [`docs/PRD_ANALYSIS.md`](docs/PRD_ANALYSIS.md) §8) or accept the defaults.
   먼저 분석 문서 §8의 결정 사항(Q1–Q8)을 정하거나 기본값을 그대로 쓰세요.
3. Ask the agent: *"Implement the next unchecked task in docs/MILESTONES.md following AGENTS.md."*
   In Claude Code: `/implement-task T01`. Other prompts: `/balance-check`, `/qa-pass`, `/store-assets`, `/release`
   (see [`.claude/commands/`](.claude/commands/); any agent can read them as plain prompts).
4. One task card at a time. Each card lists acceptance criteria and tests; a milestone closes only with green tests.

## Develop / 개발
Prerequisites: Node ≥ 20, then `npm install` and `npx playwright install chromium` (or set `CHROME=<path to Chrome>`).

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server on http://localhost:5173 (add `?nosdk=1` to skip the CrazyGames SDK) |
| `npm run typecheck` | `tsc --noEmit` (strict, noUncheckedIndexedAccess, noImplicitOverride) |
| `npm run check:purity` | fails if `src/sim` / `src/data` touch the DOM, the wall clock, `Math.random` or import outside allowed modules |
| `npm run build` | typecheck + purity + `vite build` → `dist/` (relative paths) |
| `npm test` | Node unit/sim tests (`tests/**/*.test.ts`, bundled with esbuild); `ONLY=<regex>` filters |
| `npm run test:e2e` | Playwright Chromium against `dist/` (`ONLY=<regex>`, `REPORT=<path>` for chunked runs) |
| `npm run release` | build + `scripts/zip_release.mjs` → `release/bistro-empire-web-v<version>.zip` (index.html at the zip root = the CrazyGames HTML5 upload; fails on absolute URLs, > 1,500 files, > 20 MB) |
| `npm run balance` / `bench` / `covers` / `preview:record` | placeholders until their task cards (T15, T25, T29) |

## Doc map / 문서 지도
| Doc | What it is |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Original PRD (KO), verbatim. Never edited |
| [docs/PRD_ANALYSIS.md](docs/PRD_ANALYSIS.md) | 분석(KO): 강점, 모순, 공백, 리스크, 밸런스 숫자, 지표 개선안, 결정 필요 항목 |
| [docs/PRD_v1.1.md](docs/PRD_v1.1.md) | Improved PRD (KO) with changes marked — **the spec agents implement** |
| [AGENTS.md](AGENTS.md) | Canonical agent rules: stack, architecture, standards, budgets, CrazyGames rules, DoD, forbidden, commits |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Modules, data flow, state machines, save, SDK adapter contract |
| [docs/DATA_SCHEMAS.md](docs/DATA_SCHEMAS.md) | TypeScript interfaces for content data and the save file, card list |
| [docs/BALANCE.md](docs/BALANCE.md) | Economy model, formulas, start values, targets B1–B16, balance bots |
| [docs/MILESTONES.md](docs/MILESTONES.md) | M0–M6 plan and the 30 task cards in [docs/tasks/](docs/tasks/) |
| [docs/TEST_PLAN.md](docs/TEST_PLAN.md) | Unit, determinism, balance, e2e (E00–E32), performance |
| [docs/QA_CHECKLIST.md](docs/QA_CHECKLIST.md) | CrazyGames requirements (verified 2026-12-12) + PRD checks, with status |
| [docs/STORE_ASSETS_PLAN.md](docs/STORE_ASSETS_PLAN.md) | Covers, preview videos, listing text |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Decision log |

## Credits / art
All art is original and drawn in code by this project (TypeScript Canvas 2D: `src/ui/venueArt.ts`, `venueEnv.ts`,
`agentArt.ts`, `menuArt.ts`, `wordmark.ts`; sprites baked at runtime by `atlas.ts`). Sound is synthesized at runtime
(Web Audio). No third-party images, fonts or audio are bundled; text uses the system UI font.

## Lessons carried over from earlier CrazyGames games
Echo Heist and Chroma Frontier (same author) shipped with: a pure deterministic sim tested at 30–240 Hz, headless
balance bots, Playwright e2e against `dist/` with QA resolutions and SDK call logs, a stub SDK with `?adfail/?adblock`
flags plus a real-SDK local-mode test, equal-size non-ad alternatives checked by bounding box, Data-module saves with
migrations, `zip_release` limit checks, and a deterministic preview-video recorder. This repo plans all of them from day
one (see AGENTS.md and TEST_PLAN.md).
