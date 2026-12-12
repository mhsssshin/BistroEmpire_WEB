---
description: Full CrazyGames QA pass on the production build; update docs/QA_CHECKLIST.md with evidence
---
1. Re-read the CrazyGames pages linked at the top of `docs/QA_CHECKLIST.md` (web fetch). List any requirement that
   changed since the date in the checklist and update the checklist rows first.
2. `npm run typecheck && npm run check:purity && npm test`, `npm run build`, `npm run release` (limits).
3. `npm run test:e2e` in chunks (`ONLY=`/`REPORT=`), then merge into `tests/e2e-report.json`. Run `npm run bench`
   and `npm run balance`.
4. Open every screenshot in `docs/screens/` for the 10 CrazyGames sizes and mobile; note any clipping/overlap.
5. Fill each checklist row: status (✅/👁/⏳/❌) and the evidence (test id, report field, screenshot). ❌ rows become
   new bugs with a task id; do not mark the pass done while any ❌ remains.
6. Commit: `test(qa): QA pass <date> (T28)`.
