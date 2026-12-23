# Bistro Empire — Street to Skyline

> **Status: v1.1.0 — QA resubmission build.** After the first QA review was declined, the whole UI was rebuilt
> (full-viewport adaptive stage, new HUD/objective card/dock, bottom-sheet panels, Jua display font) and the world art was
> pushed further (lighting, street surroundings, blueprint ghosts, coin flights, confetti, larger characters) — see
> [v1.1 overhaul](#v11-ui--art-overhaul--v11-ui아트-전면-개편) and D-007 in [docs/DECISIONS.md](docs/DECISIONS.md).
>
> **상태: v1.1.0 — QA 재제출용 빌드.** 1차 QA 반려 후 UI 전면 교체와 아트 강화를 마쳤습니다. 남은 일은 포털 업로드입니다.

An active-to-idle restaurant tycoon for **CrazyGames** (HTML5, desktop + mobile, landscape and portrait): start at a tiny street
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
Optional: `npx playwright install webkit` (E33 Safari-engine smoke) and ffmpeg/ffprobe with libx264 on PATH (videos).

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server on http://localhost:5173 (add `?nosdk=1` to skip the CrazyGames SDK) |
| `npm run typecheck` | `tsc --noEmit` (strict, noUncheckedIndexedAccess, noImplicitOverride) |
| `npm run check:purity` | fails if `src/sim` / `src/data` touch the DOM, the wall clock, `Math.random` or import outside allowed modules |
| `npm run build` | typecheck + purity + `vite build` → `dist/` (relative paths) |
| `npm test` | Node unit/sim tests (`tests/**/*.test.ts`, bundled with esbuild); `ONLY=<regex>` filters |
| `npm run test:e2e` | Playwright Chromium against `dist/` (`ONLY=<regex>`, `REPORT=<path>` for chunked runs) |
| `npm run release` | build + `scripts/zip_release.mjs` → `release/bistro-empire-web-v<version>.zip` (index.html at the zip root = the CrazyGames HTML5 upload; fails on absolute URLs, > 1,500 files, > 20 MB) |
| `node scripts/make_single_html.mjs` | inlines `dist/`'s CSS and JS → `release/single_ready/index.html` (one file, ~240 KB) for portals that refuse `.zip` uploads; fails if a relative reference or > 5 MB survives (run `npm run build` first) |
| `npm run balance` | balance bots (casual / good / admax, 40 seeds, ≈ 15 min) against `docs/BALANCE.md` → `tests/balance-report.json` |
| `npm run bench` | sim tick benchmark, Venue 5 worst case (budget p95 ≤ 2 ms) → `tests/bench-report.json` |
| `npm run covers` | the 3 store covers from the game art → `store_assets/` (needs `dist/`) |
| `npm run preview:record` + `bash scripts/encode_preview.sh landscape\|portrait …` | preview video frames and encoding (see `store_assets/listing.md`) |
| `npm run check:assets` | cover sizes and ffprobe checks of the videos |

**Build v1.0.0:** `release/bistro-empire-web-v1.1.0.zip` — 3 files (index.html, one JS, one CSS), ≈ 293.7 KB unpacked,
≈ 92.6 KB zipped; no images, fonts or audio files (art drawn in code, sound synthesized). Single-file alternative:
`release/single_ready/index.html` (293.6 KB). 196 unit tests, 46 e2e cases, 35/35 balance rows (40 seeds).

## v1.1 UI + art overhaul / v1.1 UI·아트 전면 개편
- **Screen**: the canvas fills the viewport at every aspect ratio (no 16:9 letterbox). The shorter side shows 10 tiles on
  desktop; phones zoom so a tile is ≥ 46–50 CSS px. Portrait phones see the whole venue plus a street scene above/below.
- **HUD**: one top band — currencies (left), an objective card (stars + next goal; during the first-session tutorial it
  shows the 1/4…4/4 step instead), buttons (right). Toasts stack in one lane under it. The login gift toast waits until
  the tutorial ends, so the first screen has exactly one instruction.
- **Dock**: five icon buttons (SVG icons, red "!" when something is affordable, orange ring for the bottleneck fix);
  hidden during the tutorial, slides in after it. Full-width thumb row on phones.
- **Panels / modals**: colour-coded header per panel, white rows with green buy buttons, bottom sheets on portrait; ad and
  non-ad offer buttons still share one class (same size/font/colour).
- **Art**: Jua display font (OFL, inlined), lighting (baked vignette + flickering warm glows), rugs, blueprint ghosts of
  tables not yet bought, dust motes, building facade with lit windows and a street with passing cars, coins that fly
  into the HUD cash counter, confetti on every unlock, characters 15 % larger, a camera that keeps the counter in view.
- Budgets: frame p95 6.6 ms in the 10-minute Venue 3 soak (≤ 8 ms), build ≈ 410 KB unpacked (font included).

## Upload to CrazyGames / CrazyGames 업로드
1. `npm run release` → upload `release/bistro-empire-web-v1.1.0.zip` in the
   [developer portal](https://developer.crazygames.com/) as an **HTML5** game (index.html is at the zip root).
   If the uploader refuses the `.zip`, `node scripts/make_single_html.mjs` (after `npm run build`) writes
   `release/single_ready/index.html` — the same build with the CSS and JS inlined (412.5 KB, the CrazyGames SDK is the
   only external file) — and that single file is what you upload. Both were checked against the e2e suite
   (46/46 on v1.1.0, including the WebKit smoke E33 and the real-SDK local runs E20/E17b).
2. Settings: **orientation landscape**, **mobile yes**, **Progress save: "Yes, using the Data module from the CrazyGames
   SDK"**, SDK v3, in-game purchases none, multiplayer none, languages English (+ Korean).
3. Listing: copy title, short description, description, controls, tags and category from
   [`store_assets/listing.md`](store_assets/listing.md).
4. Covers: `store_assets/cover_landscape_1920x1080.png`, `cover_portrait_800x1200.png`, `cover_square_800x800.png`.
   Videos: `store_assets/preview_landscape_1920x1080.mp4`, `preview_portrait_1080x1620.mp4`.
5. **Preview / QA tool** in the portal, before submitting: SDK events appear (`loadingStart`/`loadingStop`, `gameplayStart` on
   landing, `gameplayStop` on tabs/pause), a **demo rewarded ad** pays (e.g. BOOST ▶ Ad) and a **midgame** shows only at a
   Star Review or Venue Opening CONTINUE after 3 min of play, `SDK.data` saves appear after buying a pad and survive a reload, the in-game
   mute follows the site mute; check on a phone (iOS Safari: sound after the first tap) and at a small window size.
6. Submit for Basic Launch, then watch play time, D1 retention, conversion and cover CTR (QA_CHECKLIST E5).

포털 절차 요약: zip을 HTML5로 업로드 → 가로 방향·모바일 지원·진행 저장은 "SDK Data 모듈" 선택 → listing.md 내용과 커버 3장·
영상 2개 등록 → Preview/QA 도구에서 SDK 이벤트·데모 광고·저장/새로고침·음소거를 확인 → Basic Launch 제출.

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
| [docs/TEST_PLAN.md](docs/TEST_PLAN.md) | Unit, determinism, balance, e2e (E00–E36), performance |
| [docs/QA_CHECKLIST.md](docs/QA_CHECKLIST.md) | CrazyGames requirements (verified 2026-12-12) + PRD checks, with status |
| [docs/STORE_ASSETS_PLAN.md](docs/STORE_ASSETS_PLAN.md) | Covers, preview videos, listing text |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Decision log |

## Credits / art
Characters, dishes, tables and stations are rendered from CC0 1.0 3D asset packs (D-010): **KayKit Adventurers** and
**KayKit Restaurant Bits** by Kay Lousberg (www.kaylousberg.com), **Tiny Treats Charming Kitchen** and **Tiny Treats
Baked Goods** by Isa Lousberg (tinytreats.itch.io), and the **Food Kit** by Kenney (www.kenney.nl). Sources and their
licence files are in `art-src/kaykit/`, `art-src/tinytreats/` and `art-src/kenney/`; they are rendered by
`scripts/art/build_sprites.py` in Blender (D-009). Floors, walls and props are painted by `scripts/art/` (D-008); UI and
fallback art are drawn in code (`src/ui/*Art.ts`). Sound is synthesized at runtime (Web Audio). Font: **Jua** (© 2018 The Jua Project Authors, SIL Open Font License 1.1,
`art/source/Jua-OFL.txt`), subset to the game's glyphs and inlined in `src/ui/font.css` (`npm run font`).

## Lessons carried over from earlier CrazyGames games
Echo Heist and Chroma Frontier (same author) shipped with: a pure deterministic sim tested at 30–240 Hz, headless
balance bots, Playwright e2e against `dist/` with QA resolutions and SDK call logs, a stub SDK with `?adfail/?adblock`
flags plus a real-SDK local-mode test, equal-size non-ad alternatives checked by bounding box, Data-module saves with
migrations, `zip_release` limit checks, and a deterministic preview-video recorder. This repo plans all of them from day
one (see AGENTS.md and TEST_PLAN.md).
