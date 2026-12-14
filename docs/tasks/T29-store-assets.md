# T29 Store assets and listing

- **Milestone:** M6
- **Depends on:** T28
- **Status:** done

## Goal
Produce covers, preview videos and the listing text per STORE_ASSETS_PLAN.

## Read first
- docs/STORE_ASSETS_PLAN.md
- CrazyGames /requirements/game-covers

## Deliverables
- store_assets/: 3 covers, 2 preview videos, listing.md; scripts/make_covers.mjs, record_preview.mjs, encode_preview.sh

## Acceptance criteria
- [x] Sizes, durations, codecs exactly as the plan; covers carry only the title; video starts on the cover frame; no cursor, no black bars, no sound (`node scripts/check_store_assets.mjs`, listing.md)

## Tests to add or update
- ffprobe output recorded in listing.md; images opened and reviewed

## Done when
AGENTS.md §7 Definition of done is satisfied and `docs/MILESTONES.md` is ticked with the commit SHA.
