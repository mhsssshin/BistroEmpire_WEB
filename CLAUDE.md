# CLAUDE.md

The canonical rules for this repo are in **[AGENTS.md](AGENTS.md)**. Read it fully before any change; it is
authoritative for Claude Code as well. This file only adds Claude-specific workflow notes.

@AGENTS.md

## Workflow for Claude Code
1. Start every session by reading `AGENTS.md`, then `docs/MILESTONES.md` to find the next unchecked task card,
   then that card in `docs/tasks/`.
2. Plan in a short checklist (files to touch, tests to add) before editing. Keep the plan in your reply, not a file.
3. Implement, then run `npm run typecheck && npm run check:purity && npm test`. For UI work also
   `npm run build && ONLY='<area>' npm run test:e2e`. Open any screenshot you produced and look at it.
4. Update docs touched by the change and tick the task in `docs/MILESTONES.md`.
5. Commit with a Conventional Commit message that references the task id (see AGENTS.md §9).

## Slash commands in this repo
Prompts live in `.claude/commands/`:
- `/implement-task T05` — implement one task card end to end.
- `/balance-check` — run the balance bots and compare against `docs/BALANCE.md`.
- `/qa-pass` — run the full CrazyGames QA pass and update `docs/QA_CHECKLIST.md`.
- `/release` — build, zip, verify limits, refresh store assets and the listing.
- `/store-assets` — regenerate covers and preview videos.

## Don'ts specific to agents
- Do not start the dev server and leave it running in the foreground; use the e2e static server script.
- Do not "fix" a failing determinism or balance test by changing its tolerance without updating `docs/BALANCE.md`
  or `docs/TEST_PLAN.md` and saying why in the commit body.
- Do not write source code before the task card that owns it (keeps the milestone order intact).
