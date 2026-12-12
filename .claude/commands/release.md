---
description: Build the upload zip, verify limits, refresh store assets and listing, and write the portal handoff
---
1. Ensure `docs/QA_CHECKLIST.md` has no ❌ and the latest e2e/balance reports are from the current commit.
2. Bump `package.json` version (first upload: 1.0.0). `npm run release` → `release/bistro-empire-web-v<version>.zip`;
   paste the size/file-count output into the README "Build" section.
3. If gameplay visuals changed since the last assets, run `/store-assets`.
4. Update `store_assets/listing.md` numbers (venues, cards, missions, controls) to match the build.
5. README "Upload to CrazyGames" steps: HTML5 zip (index.html at root) · orientation landscape · mobile yes ·
   Progress save "Yes, using the Data module" · listing text · 3 covers · 2 videos · Preview/QA tool checks (SDK events,
   demo ads, data saves) · submit → Basic Launch (ads off, 7 days + 500 plays) → Full Launch.
6. Commit `chore(release): v<version>` and tag `v<version>`. Do not upload anything to CrazyGames yourself.
