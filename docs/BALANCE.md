# Balance — Bistro Empire

Economy model, formulas, starting values, targets, and how the balance simulation proves them.
Starting values marked `(tune)` are expected to move; when they do, update the table here in the same commit as
`src/data/balance.ts`. Targets do **not** move without the user's agreement.

## 1. Economy model

Income is produced by a 4-stage pipeline per venue. At any moment the venue's throughput is the minimum of the stages:

```
demand        = arrivalsPerSec(venue, rush, cards)                       customers/s
seating       = cleanTables / avgDiningSec                               customers/s that can sit
cooking       = Σ_station  chefPresent ? 1 / cookSec_eff : playerAssist   dishes/s
delivery      = (runners * carry_eff * speed_eff) / avgTripTiles  (+ player)
checkout      = (cashiers * speed_eff) / (avgTripTiles + settleSec_eff)  (+ player)
throughput    = min(demand, seating, cooking, delivery, checkout)
income/s      = throughput × avgDishPrice × (1 + tipChance × tipMult) × globalMult × boostMult
```
`Bottleneck` = the stage with the smallest value (ties → earliest in the list). It drives the hint (PRD v1.1 §2.1).
In the live game (T12, `sim/systems/Bottleneck.ts`) the World finds that stage from the backlog it causes, every
120 ticks, because the backlog piles up right in front of the slowest stage and it is what the player sees:
seating = customers queueing with no clean free table and no dirty one, cooking = orders not covered by a pan, a ready
dish or a carried dish, delivery = ready dishes whose customers wait, checkout = tables holding a CashStack. A stage
counts only with ≥ 2 stuck (`HINT_MIN`); the biggest backlog wins, ties → earlier stage; none during onboarding.
The economy formula (`sim/economy.ts`) stays the reference for the balance bots (B14).

### Global multiplier
```
globalMult = (1 + goldenStarPer_eff × goldenStars) × (1 + 0.10 × michelinLevel) × (1 + allProfitCard)
goldenStarPer_eff = 0.10 + franchiseMogul card points / 100
```
T16: one Golden Star per venue star (cap `goldenStarMax` 25), applied to every dish price the customer pays
(World ctx `priceMult × globalMult(GS, 0)`; Michelin and cards join with their cards). The UPGRADES panel shows the
same prices. With Golden Stars the good bot saved ~100 s for the `$6,000` Lemonade pad near 28 min (B4 max p95
96 s), so the pad is `$4,500` (B4 p95 86 s).

## 2. Formulas

| Quantity | Formula | Start values |
|---|---|---|
| Station level cost | `baseCost × costMult × 1.15^Lv` | growth 1.15 (PRD) |
| Dish price | `basePrice × priceMult × (1 + 0.25·Lv) × 2^m`, m = milestones reached among 10/25/50/100 | PRD |
| Cook time | owner: `cookSec × (1 − sharpKnives)`; chef: `cookSec / (1 + 0.3 + 0.05·chefCookLv) × (1 − sharpKnives)` | chefBaseSpeed 0.3, +5%/lv (tune) |
| Staff speed | `baseSpeed × (1 + 0.06·speedLv) × (1 + quickFeet)` | tiles/s: player 4.0, runner 2.6 (T15), cashier 3.0 (tune) |
| Runner carry | `1 + carryLv` (max 5) `+ bigTrays` | PRD 1→5 |
| Staff upgrade cost | `baseCost × costMult × 1.6^lv` | growth 1.6 (tune) |
| Hire cost n-th | table per role × costMult | (tune) |
| Tip | chance `0.10 + friendlySmile`, tip = 25% of price; rush/critic × 2 | (tune) |
| Golden Stars | +1 per star (max 25), each +10% global | `0.10` (tune) |
| Royalty | `0.05 × autoIncomeAtLeave` per past venue, online and offline | 5% (tune) |
| Offline | `clamp(away, 0, cap) × (autoIncomePerSec × offlineRate + royaltyPerSec)`, 0 if away < 300 s | rate 0.10, cap 8 h (+ Night Owl hours) (tune); T18 `sim/offline.ts` |
| Investor (rewarded) | `5 × 60 × baseIncomePerSec × (1 + luckyCoin)`, **boost excluded** | 5 min, cooldown 600 s (tune; T22: 300 s gave admax 7.4 rewarded ads / 15 min, above B12) |
| Boost (rewarded/15◆) | ×2 profit and move speed, +5 min, cap 15 min, ad only if remaining ≤ 10 min | PRD + R4 |
| Daily gems (rewarded) | +25◆, 5/day | PRD |
| Crate | free every 4 h, ad every 2 h, 30◆ any time; 70/25/5 | PRD v1.1 |
| Michelin | +10% global per level, 100/200/400/800/1600◆ | (tune) |
| Gems (no ads, T20; T22) | star +2◆; missions 10–15◆ (3/day); achievements 5–40◆ (25, lifetime); login 10/crate/20/2×5 min/30/crate/50+2×5 min | B9 |
| Franchise fee | ≈ 6–10 min of the venue's 5-star income (tune per venue) | T22: `PACE[n].fee × priceMult of the venue left` (`venuesLater.ts`): V2 20K, V3 40K, V4 240K, V5 1.625M |
| Venue seed cash | 3 × first pad cost of the new venue × costMult | T22: V2 $1,440, V3 $7,200, V4 $36K, V5 $198K |

### Venue 1 starting values (tune)
A quick greedy model of the PRD formulas showed that with `baseCost ≈ 2 × basePrice` the bot buys something every ~9 s,
far faster than the 20–40 s target; with base costs about 4× higher the cadence lands at 20–37 s. Start here:

| Station | Unlock pad | basePrice | baseCost | cookSec |
|---|---|---|---|---|
| Skewers | free (start) | 10 | 32 | 2.5 |
| Tacos | 250 | 30 | 160 | 3.5 |
| Lemonade | 600 (after Tacos) | 120 | 250 | 3.5 |
| Churros | 1,500 | 400 | 700 | 4.0 |

T22 (full game): the T15 table made Venue 1 alone ≈ 57 min to ★3, far from B6's 10–14; stations 3–4 now cost little
to unlock and level, so the venue is paced by its star goals (★4 all stations Lv6, ★5 Lv15 + $150K earned) instead.

Tables: 1 at start, table 2 pad `$30` (PRD onboarding), then 4 more pads (tune).
Venue 1 pad order and costs as implemented in T04 (`src/data/venues.ts`, all tune except `$30`):
table 2 `$30` → table 3 `$100` / Chef `$150` → table 4 `$250` / Tacos `$250` → Runner `$400` → Lemonade `$600` →
table 5 `$800` → Cashier `$1,000` → table 6 `$1,500` / Churros `$1,500` (T22; T15 values 150 / 150 / 400 / 600 / 800 /
1,500 / 2,500 / 4,500 / 8,000 / 60,000). Venues 2–5 use the same chain × costMult (`CHAIN` in `venuesLater.ts`).
Player (tune): speed 4.0 tiles/s, carry 3, interact radius 1.25 tiles, pad drain 60% of the price per second,
body half-size 0.3 tiles for wall collision. Drag / joystick (T05): full speed at 60 logical px from the press point,
dead zone 10% (speed ramps from 0 just outside it).
Customers (T06, tune): venue 1 one arrival every 4.5 s (T22; T06 6 s) ± 25% (seeded), at most 8 in the venue, first arrival at 0.5 s,
walk 3.0 tiles/s, 0.6 s to order, 0.4 s to stand up after paying; patience 60 s (PRD G9) in the queue and again
while waiting for food. Tip: 10% chance, 25% of the price (BALANCE §2).
Venue 1 seed cash (T08, tune): `$20` on a fresh visit. With one table at `$5` a plate (one customer every ≈ 8 s) the
good path reached the `$30` table pad at 53–61 s; with `$20` to start it lands at 19.9 s (bot, 8 seeds) / 20.2 s (e2e
E02b), inside B2 (≤ 25 s). The `3 × first pad` seed rule below is for venues 2–5. Later pads and the first hire (B3) are
tuned with the balance bots in T15.
Station purchases (T10): ×1 and ×10 buy exactly 1 / 10 levels (fewer only within 10 of the max level) or nothing;
MAX buys as many as the wallet affords. Costs are summed level by level (`stationBulkCost`), so a bulk buy costs the
same as single buys. Staff formulas live in `balance.staff` (cook −5%/lv, speed +6%/lv, carry max 5, upgrade ×1.6,
runner 2.6 (T15) and cashier 3.0 tiles/s; tune). The expected tip in income/s is `tipChance × 25% × tipMult` of the price
(the `(1 + tipChance × tipMult)` in §1 is shorthand for this).
Staff (T11, tune; before costMult): hires chef 150 / 1,500 / 15,000 / 150,000 (the first is the Chef pad), runner
800 / 8,000 / 25,000 / 80,000 / 250,000 / 800,000, cashier 2,500 / 40,000 / 250,000 (first hires = pad prices, T15). Upgrades: chef cook (10 lv,
300 × 1.6^lv, −5% cook time/lv), runner speed (10 lv, 250 × 1.6^lv, +6%/lv) and carry (4 lv, 900 × 2.5^lv, +1 dish/lv),
cashier speed (10 lv, 400 × 1.6^lv) and clear (10 lv, 400 × 1.6^lv, settle 1.2 s ÷ (1 + 0.08·lv)). Hand-over 0.15 s per
dish. Chefs stock the counter ahead (cook until the station's output slots are full, like a player cooking ahead) and cook 30% faster than the owner from level 0 (`staff.chefBaseSpeed`), so a hire is felt at once. Staff-only income (`autoIncomePerSec`): cash banked by cashiers from runner-served
tables over the last 60 sim-seconds. T15's bots tune all of these.
Rush (T13, tune, `src/data/events.ts`): every 180 s, first at 240 s of session, 30 s. Lunch Rush: arrivals ×2, tips ×2.
VIP Critic: 60 s window from arrival, sure tip (25% × 2), star bonus 1 (counted by T16).
Cash stack tiers (T07, tune): 1–5 bundles at ≥ 0 / 15 / 60 / 250 / 1,000 × priceMult on the table.
First loop (T07): the good-path bot and e2e E02 serve at ≈ 4.7 s and bank the first cash at ≈ 9.2 s (target ≤ 10 s).
Station eat times (tune): 4 / 5 / 3 / 4 s; order weights 1 each. First Chef pad `$150`, first Runner
`$800`, first Cashier `$2,500` (T15) so the first hire lands at 1:30–2:30 (good bot p10–p90 117–141 s).

Venues 2–5 reuse the same relative structure × `priceMult` 4/16/65/250 for prices and × `costMult` 16/80/400/2,200
for costs (T22: with equal multipliers Golden Stars, boosts and Michelin made V2–V5 ≈ 5 min each). Star goals per venue
come from `PACE` (★4 all stations Lv l4, ★5 Lv l5 + earned × priceMult): V2 10/15/30K, V3 10/20/60K, V4 15/25/150K,
V5 20/30/250K.

### Important interaction: ad multipliers compound
On an exponential cost curve a constant income multiplier compresses progress much more than linearly. In the greedy
model, 2× income over 20 minutes unlocked twice as many stations, and 3× unlocked all four. The PRD's original
settings (always-on 2× boost + investor every 4 min worth 8 min of *boosted* income) give an ad-heavy player roughly
4–6× income, which would burn through the five venues several times faster than a non-ad player. That is why v1.1
excludes boost from the investor reward, lengthens its cooldown, and the sim has a compression target (§3).

## 3. Targets (what the sim must prove)

Bots (in `tests/balance/bots.ts`, driving the real `sim/` headless):
- **casual**: reacts every 2.5 s, buys the cheapest available thing, walks to the nearest cash stack, ignores hints.
- **good** (reasonable player): reacts every 1.0 s, follows the bottleneck hint, buys best income-per-cost, collects
  cash in a route, uses gems on boosts when ≥ 15◆, opens free crates.
- **admax**: *good* + accepts every rewarded offer the moment it is enabled (boost, investor, daily gems, crate,
  offline 2×). Never uses midgame (not a choice).
- **noad**: *good* with ads unavailable (Basic Launch / adblock path).

All runs: 1× speed, 40 seeds per row unless stated, active sessions of 20 min separated by simulated offline gaps
(0 h, 1 h, 8 h, 20 h) where noted.

| ID | Target | Bot | Pass condition |
|---|---|---|---|
| B1 | First serve | good, casual | ≤ 10 s / ≤ 20 s (95th pct) |
| B2 | First pad unlock (table 2) | good | ≤ 25 s |
| B3 | First hire | good | 90–150 s |
| B4 | Purchase cadence, first 30 min | good | median gap 15–40 s; no gap > 120 s (p95); casual no gap > 150 s (2026-12-15, user: was 20–40 s / 90 s) |
| B5 | "Always something affordable" | good | in ≥ 90% of 10-s samples, something becomes affordable within 40 s |
| B6 | Venue durations (active minutes) | good | V1 10–14, V2 15–22, V3 22–32, V4 30–45, V5 45–70 |
| B7 | Venue durations | casual | each ≤ 2.25× the good bot's (2026-12-15, user: was 2.0×) |
| B8 | Ad compression | admax vs good | each venue time ≥ 0.45× good (ads help ≤ ~2.2×) |
| B9 | Gem parity | noad | earns ≥ 60◆ per active hour in V1–V3 (boost every ~15 min possible) |
| B10 | Offline value | good | 8 h away ⇒ claim(1×) = 30–60 min of the online income at leave time; 20 h away = same as 8 h (cap) |
| B11 | Return hook | good | after an 8 h gap, the 1× claim buys ≥ 3 meaningful purchases |
| B12 | Rewarded engagement potential | admax | 3–6 rewarded ads per 15-min session after minute 2 (frequency check, not revenue) |
| B13 | No dead ends | all | no 3-min window without any purchase made (casual: 5 min; 2026-12-15, user: was 4 min) |
| B14 | Bottleneck variety | good | in V1–V3 cooking and checkout are the bottleneck ≥ 10% of the time, delivery ≥ 5% (2026-12-15, user: was 10% each) |
| B15 | Customers leaving | good | < 5% of customers leave sad; casual < 15% |
| B16 | Number range | admax, 5 h | max cash < 1e30, no NaN/Infinity |

## 4. How the balance sim works

```
npm run balance                 # all rows, writes tests/balance-report.json and prints the table
BOTS=good,admax VENUES=1,2 SEEDS=10 npm run balance   # subset (sandbox 2-min limit friendly)
```
- Built with esbuild from `tests/balance/run.ts` → runs `World` at max speed (no rendering), ~200× real time target.
- Each bot gets the same command API as the UI (buy/hire/boost…) and a `MoveIntent` steering function (path to target).
- Wall-clock features (cooldowns, offline, daily) use a `FakeClock` advanced together with sim time (+ the gaps).
- Output per row: percentiles for each target metric, pass/fail per ID, top bottleneck shares, purchase-gap histogram,
  venue time distribution, gem in/out, ads accepted.
- The report is committed. `docs/QA_CHECKLIST.md` links the latest run (date, commit).

T15 harness (`tests/balance/`): `bots.ts` (casual / good; admax and noad play as good until ads, gems and boosts exist),
`estimate.ts` (the good bot's income model for "best income per cost"), `play.ts` (one session, metrics), `run.ts`
(rows, report). Env `BOTS`, `VENUES`, `SEEDS` (40), `FROM`, `MINUTES` (30), `REPORT`. How rows are judged:
B1/B2 p95 of the first serve / first table pad; B3 p10 ≥ 90 s and p90 ≤ 150 s; B4 median of per-seed median gaps
(first 30 min, from the start of the session) and p95 of per-seed max gaps; B5 p10 of per-seed shares of 10-s samples
where cash now + income banked in the next 40 s covers the cheapest next thing; B13 max gap over all seeds; B14 shares
of the Bottleneck Hint over all shown hints (kitchen = cooking, food = delivery, tables = checkout); B15 sad leaves /
arrivals. Rows that need later cards print as pending with the card. T15 result (40 seeds, V1): B1–B5, B13–B15 pass
for every bot; **B6 fails** (the good bot has 8 of 11 Venue 1 pads at 30 min, Churros and the last table still far):
Venue 1 length is tuned in T22 with stars (T16) and the venue flow (T17). The T15 hint fixes (full tables whose
guests still wait count for kitchen/food; a queue in front of mostly dirty tables counts for tables) came from this run.

T18 offline rows: offline pays staff-only income (PRD §3.4: runner-served, cashier-banked stacks; the player's own
serving and boosts excluded), so B10 is measured against `autoIncomePerSec` at leave — the number the save keeps — on
seeds that have it, and B11 counts purchases bought greedily (cheapest first) with the 8 h claim alone. 40 seeds, good
bot, leave at 30 min: B10 48 min of staff income (8 h × 0.10, by construction), B11 p10 7 purchases — but only 17/40
seeds have a cashier by then and the claim is ≈ 5 min of the total online income of a hands-on player. The return hook
is therefore weak for a first-session Venue 1 player; tune with the venue length in T22 (earlier cashier, or B10
against total income would need offlineRate ≈ 1.0, far from the PRD's 0.10). The staff-income window is seeded from
the save on load, so a short session does not zero the next claim.

T20 gem rows: the bots claim missions and achievements as soon as they are done (one day's draw per seed). B9
(noad, 40 seeds, 30-min V1 session): p10 190, p50 210◆/h — stars 20, achievements 100, missions 90◆/h. The first
session is inflated by achievements and by finishing all three missions; a returning player's steady state is about
one day's missions (≈ 45–60◆) + 25◆ of stars per venue + login days, which still covers a 15◆ boost every ~15 min of a
one-hour day. Gem spending on boosts by the good bots (§3) is behind `BOOSTS=1` until the full-game retune in T22:
with it on, the good bot buys ~7 boosts per 30 min and the venue pacing rows tuned without boosts (B4 gap median
15 s, B14 food 6%, B11) fail. Boost income is excluded from the staff-income window, so offline and royalty ignore it.

T22 full-game rows (`tests/balance/game.ts`): each bot plays V1 → V5 through the real venue flow (five stars + fee →
open, cash reset, Golden Stars, royalty), claims missions/achievements and spends gems on boosts (the good bots at once,
casual when none is running). B4/B13 count shopping visits (buys within 10 s are one visit: the bot buys ×1 where a
person presses ×10/MAX once) and measure from the end of a visit to the next. B14 samples the hint every 2 s in V1–V3.
Result (40 seeds, `tests/balance-report.json`): B1–B3, B5, B6 V1–V5 (10.3 / 18.5 / 22.5 / 36.7 / 56.4 min), B7 V1, V2,
V4, V5, B9 (p10 193◆/h), B10, B11, B13 good, B15, B16 pass. **Open (4 rows):** B4 good gap median 17 s (target 20–40;
max p95 106 s), B13 casual max gap 277 s (saving for V4's expensive star steps), B14 delivery 5.9% (the good bot and
runners carry at once; seats 48%), B7 V3 casual 2.1×. Raising station cost growth (1.15 → 1.18) fixed B4's median
but broke B6 V3–V5 and the casual gaps; lowering V3 costs broke B6 V3. These need a structural change (more,
cheaper V3/V4 pads; a slower delivery stage) or a target change agreed with the user, and are revisited with B8/B12
after T23's rewarded placements.

T22 part 2 (after T23): **admax** plays the full game through the real `app/AdFlow` (every rewarded offer the moment it
is enabled — boost, investor, daily gems, crate; ads finish at once and take no active time; the fake wall clock
follows sim time) and **noad** is the good bot (it never watches ads, so ads unavailable changes nothing). B12 is the
whole-game rate of rewarded ads per 15 active minutes after minute 2 (a first 15-min session alone is ≈ 12: the boost
fills to 15 min, 5 daily gem ads and the first crate ad are all available at once). With the investor cooldown at
300 s admax watched 7.4 / 15 min (boost every 5 min + investor every 5 min), so the cooldown is now **600 s** (tune).
The Bottleneck Hint shows "Need more tables" only while a table pad is left to buy (with every table open it pointed
at nothing the player can do). Result (40 seeds, 2026-12-14): **B8** admax 0.84 / 0.85 / 0.81 / 0.64 / 0.59× good
(pass, ≥ 0.45×), **B12** p50 5.7 ads / 15 min (pass, 3–6), B16 admax max cash 4.2e8; every other row as in part 1.
**Still open (4 rows, unchanged):** B4 good gap median 17 s, B13 casual max gap 277 s (V3/V4 ★3 → ★4 level steps),
B14 delivery 5.9% (seats 48%: the good bot follows the HUD star goals, which never ask for tables, and stays at 2–3
tables; the player carries most dishes), B7 V3 casual 2.1×. Tried in part 2 without success: runner speed 2.6 → 2.0
(food share unchanged), station baseCost ×1.35 (B4 median 19 s but V3–V5 1.5–2× too long), tables in the ★2/★4
goals (seats 44%, B7 V3 2.4×). These need a target change agreed with the user or a structural redesign of the
mid-venue economy; they do not block M4. **2026-12-15: the user relaxed the four targets** (§3 table: B4 median
15–40 s and max ≤ 120 s, B7 ≤ 2.25×, B13 casual 5 min, B14 delivery ≥ 5%); the 40-seed report passes all rows.

Tuning loop for an agent: change only `src/data/balance.ts` / content tables → `npm run balance` → if a target fails,
adjust the parameter that the failing metric depends on most (table in §5), never the target.

## 5. Tuning levers

| Failing target | Primary lever | Secondary |
|---|---|---|
| B3 first hire too late | first Chef pad cost | Skewers basePrice |
| B4 cadence too fast | station baseCost ↑ | pad costs ↑ |
| B4 cadence too slow / B13 | pad spacing (insert cheap decor/table pads) | basePrice ↑ |
| B6 venue too long | star goal 5 thresholds ↓ | franchise fee ↓ |
| B8 ads too strong | investor minutes ↓, boost cap ↓ | offline 2× unchanged |
| B9 gems too few | mission rewards ↑ | star gem rewards ↑ |
| B10 offline | offlineRate | cap stays 8 h |
| B14 one stage always limits | that stage's base speed / hire cost | cook times |
| B15 customers leaving | patienceSec ↑ | spawn interval ↑ |
