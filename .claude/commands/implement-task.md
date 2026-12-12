---
description: Implement one task card from docs/tasks end to end (code, tests, docs, commit)
argument-hint: <task id, e.g. T05>
---
Implement task **$ARGUMENTS** of Bistro Empire.

1. Read `AGENTS.md` fully, then `docs/MILESTONES.md`, then the card `docs/tasks/$ARGUMENTS-*.md`.
   Check that every card in its "Depends on" is ticked; if not, stop and say which is missing.
2. Read the docs the card lists under "Read first". If the card touches ads, SDK, saves or controls, re-open the
   linked docs.crazygames.com page and confirm the rule still says the same; note any change in your reply.
3. Write a short plan: files to create/change, tests to add, risks. Then implement.
4. Keep `src/sim` and `src/data` pure (AGENTS §2). Put tunables in `src/data/balance.ts`, strings in locales.
5. Add/extend the tests named in the card. Run: `npm run typecheck && npm run check:purity && npm test`.
   For UI-affecting cards: `npm run build && ONLY='<ids from the card>' npm run test:e2e`. Run long suites in chunks.
6. Capture affected screens at 821×462 and 1920×1080 (or the sizes in the card), open them and look for clipping,
   overlap, unreadable text.
7. Update docs whose content changed (ARCHITECTURE, DATA_SCHEMAS, BALANCE, QA_CHECKLIST status). Tick the card in
   `docs/MILESTONES.md` and set the card's Status to done.
8. Commit with a Conventional Commit referencing the card (`feat(sim): … ($ARGUMENTS)`), body = what changed + tests run
   + results. Do not push unless asked.

Report: acceptance criteria with evidence (test names, screenshot paths), anything left open.
