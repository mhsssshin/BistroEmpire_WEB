---
description: Run the balance bots and compare with docs/BALANCE.md targets; tune only data, never targets
argument-hint: [optional: BOTS=… VENUES=… SEEDS=…]
---
1. `npm run balance` (use `$ARGUMENTS` env filters; run in chunks if a command
   limit applies and merge the reports).
2. Produce a table: target ID (B1–B16), measured value (p50/p95 as defined), threshold, PASS/FAIL.
3. For each FAIL, look up the lever in `docs/BALANCE.md` §5 and propose the smallest change to `src/data/balance.ts`
   or content tables. Apply it, re-run only the affected rows, repeat until PASS or until a change would break another
   target; then stop and explain the trade-off.
4. Never change a target or a test tolerance. If a target looks wrong, write the argument for the user instead.
5. Update the start-value tables in `docs/BALANCE.md`, commit `tests/balance-report.json` and the data change:
   `chore(balance): <what> (T15|T22)`.
