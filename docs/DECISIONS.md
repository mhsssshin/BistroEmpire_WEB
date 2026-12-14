# Decision log

Newest first. Every entry: date, decision, why, who decided, link. OPEN items stay in PRD_ANALYSIS §8 until decided.

| Date | ID | Decision | Why | By |
|---|---|---|---|---|
| 2026-12-12 | D-001 | Pre-development repo created; PRD v1.1 adopts all ✅ items from PRD_ANALYSIS and the 🟡 proposals as defaults | Remove contradictions and CrazyGames QA risks before coding | Hark (prep), pending user review |
| 2026-12-12 | D-002 | No runtime dependencies; dev deps limited to typescript, vite, esbuild, playwright | Small build (≤ 5 MB target), same toolchain as earlier games | Hark (prep) |
| 2026-12-12 | D-003 | `Escape` not bound; pause on `P`, tabs on `1–5`/`U` | CrazyGames restricted keys; `S` conflicted with movement | Hark (prep) |
| 2026-12-15 | D-005 | Q4 art: the character/food atlas is baked at runtime from code-drawn source art (no PNG atlas, no atlas build script); environment per venue in code | Pixel-exact at any backing scale (DPR 1/2, all 10 sizes) and 0 bytes of download; one source of truth for the art; consistent flat style across venues. A PNG atlas would need 2 resolutions and still blur between them | Agent (T26), within the Q4 default |
| 2026-12-12 | D-004 | Investor reward excludes boost; 5 min of base income, 5 min cooldown (tune) | Ad multipliers compound on exponential costs (BALANCE §2) | Hark (prep), tune in T22 |

## Pending user decisions (from PRD_ANALYSIS §8)
Q1 venue model · Q2 staff caps · Q3 investor entry point · Q4 art approach · Q5 languages · Q6 endgame · Q7 daily gem
diminishing returns · Q8 menu banner.
