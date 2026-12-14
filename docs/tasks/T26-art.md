# T26 Art pass and venue identity

- **Milestone:** M5
- **Depends on:** T25
- **Status:** done — atlas baked at runtime from code art (D-005); venue themes; wordmark

## Goal
Replace placeholders with a consistent, high-quality look per venue (OPEN Q4 default: atlas for characters/food, code for environment).

## Read first
- PRD v1.1 §3.2 palettes, §5
- STORE_ASSETS_PLAN (cover needs a hero character)

## Deliverables
- Sprite atlas (owner, 3 staff roles, 6 customer variants, 20 dish icons, cash tiers, pads) + build script; vector environment per palette; 5 station tiers
- Title wordmark used in game and covers

## Acceptance criteria
- [x] Consistent style across venues; no blurry sprites at DPR 1/2; build ≤ 5 MB (E30, `t26_*`; zip 70 KB)
- [x] All art original or license-documented in README credits

## Tests to add or update
- screenshots of all venues at 1920×1080 and 821×462 reviewed

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
