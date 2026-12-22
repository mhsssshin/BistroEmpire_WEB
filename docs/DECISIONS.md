# Decision log

Newest first. Every entry: date, decision, why, who decided, link. OPEN items stay in PRD_ANALYSIS §8 until decided.

| Date | ID | Decision | Why | By |
|---|---|---|---|---|
| 2026-12-23 | D-008 | Painted raster environment art, supersedes the environment half of D-005: `scripts/art/` (Python, numpy + Pillow, dev-only, deterministic) paints floors, lanes, walls, windows, awnings, counters, edging, fences and decor at 2.5 px per world px into one WebP atlas per venue (`src/assets/env/`, frame table `src/ui/envFrames.ts`), imported `?inline` (data-URI chunk per venue, no file paths, single-file build keeps working) and drawn as patterns into the cached static layer; the code-drawn art stays as the fallback until a venue's atlas has loaded. Characters and food stay on the runtime atlas for now | The owner judged the flat code-drawn look too plain ("Haulerang 정도의 아트"); stone, wood grain, fabric and foliage need painted texture and light that Canvas paths cannot carry cheaply. The static layer means 0 per-frame cost (E28 p95 6.7 ms); ~20–80 KB per venue | Agent, user request |
| 2026-12-22 | D-007 | v1.1 UI overhaul after QA rejection: full-viewport adaptive stage (no 16:9 letterbox; shorter side = 640 logical px, phones zoom so a tile ≥ 46–50 CSS px), new HUD band (currencies · objective card that also hosts the tutorial step · buttons), toast lane, bottom dock hidden during the first-session tutorial, bottom-sheet panels | The letterbox left a 219 px strip on portrait phones and characters were dot-sized; the tutorial card, login toast and goal line stacked over the counter on the first screen; 5 tabs were shown before the player could use any | Agent, user request "UI 다 집어 엎고 QA 통과" |
| 2026-12-22 | D-006 | Display font Jua (SIL OFL 1.1, `art/source/`) subset to the locale glyphs and inlined as a data URL in `src/ui/font.css` (`npm run font`) | A chunky rounded display face is most of the casual-tycoon look; inlining keeps 0 extra files, no external URL and the single-file build working (~78 KB woff2) | Agent (v1.1) |
| 2026-12-12 | D-001 | Pre-development repo created; PRD v1.1 adopts all ✅ items from PRD_ANALYSIS and the 🟡 proposals as defaults | Remove contradictions and CrazyGames QA risks before coding | Hark (prep), pending user review |
| 2026-12-12 | D-002 | No runtime dependencies; dev deps limited to typescript, vite, esbuild, playwright | Small build (≤ 5 MB target), same toolchain as earlier games | Hark (prep) |
| 2026-12-12 | D-003 | `Escape` not bound; pause on `P`, tabs on `1–5`/`U` | CrazyGames restricted keys; `S` conflicted with movement | Hark (prep) |
| 2026-12-15 | D-005 | Q4 art: the character/food atlas is baked at runtime from code-drawn source art (no PNG atlas, no atlas build script); environment per venue in code | Pixel-exact at any backing scale (DPR 1/2, all 10 sizes) and 0 bytes of download; one source of truth for the art; consistent flat style across venues. A PNG atlas would need 2 resolutions and still blur between them | Agent (T26), within the Q4 default |
| 2026-12-12 | D-004 | Investor reward excludes boost; 5 min of base income, 5 min cooldown (tune) | Ad multipliers compound on exponential costs (BALANCE §2) | Hark (prep), tune in T22 |

## Pending user decisions (from PRD_ANALYSIS §8)
Q1 venue model · Q2 staff caps · Q3 investor entry point · Q4 art approach · Q5 languages · Q6 endgame · Q7 daily gem
diminishing returns · Q8 menu banner.
