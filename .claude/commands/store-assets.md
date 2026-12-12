---
description: Regenerate covers and preview videos per docs/STORE_ASSETS_PLAN.md and verify specs
---
1. Read `docs/STORE_ASSETS_PLAN.md` and re-check https://docs.crazygames.com/requirements/game-covers/ for changes.
2. `npm run build`, then `npm run covers` → 3 covers. Open each at full size and at ~300 px wide; title only, no
   borders/"Play"/logos.
3. Record segments with `node scripts/record_preview.mjs <segment> <dir>` (virtual 30 fps clock; split with FROM/TO if
   a command limit applies), then `scripts/encode_preview.sh landscape …` and `… portrait …`.
4. `ffprobe` both videos: 15–20 s, 1920×1080 and 1080×1620, H.264 yuv420p, no audio, ≤ 50 MB; first frame equals the
   cover; no cursor, no black bars. Paste ffprobe output into `store_assets/listing.md`.
5. Commit `chore(assets): covers and preview videos (T29)`. Do not commit raw frame folders.
