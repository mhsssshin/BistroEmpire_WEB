# Test plan — Bistro Empire

Four layers, all runnable headless in a sandbox (each command chunkable to < 2 minutes):

| Layer | Command | Runs against | Report |
|---|---|---|---|
| 1. Sim/unit | `npm test` | `src/sim`, `src/data`, pure app logic, bundled with esbuild into Node | console + exit code |
| 2. Determinism | `npm test` (`determinism.*`) | `World` with recorded input logs | console |
| 3. Balance | `npm run balance` | bots on the real sim | `tests/balance-report.json` |
| 4. E2E | `npm run build && npm run test:e2e` | `dist/` in Playwright Chromium via `tests/serve.mjs` | `tests/e2e-report.json`, `docs/screens/*.png` |
| Bench | `npm run bench` | Venue 5 worst case | console + `tests/bench-report.json` |

Chunking: `ONLY='^E0[1-5]' REPORT=/tmp/e2e-a.json npm run test:e2e`; merge reports with `node tests/e2e/merge.mjs`.
Balance: `BOTS=good SEEDS=10 npm run balance` (V1 sessions + full V1→V5 games, T22; `GAME=0` skips the game rows,
`GAME_SEEDS` sets their count).

## 1. Sim / unit tests (minimum set)
| File | Covers |
|---|---|
| purity.test.ts | forbidden imports/globals in sim/data (bad fixture fails) |
| stepper.test.ts, rng.test.ts | tick counts across frame patterns; PRNG sequence and fork |
| engine.test.ts | blur/hidden suspend, pause reasons, manual mode, FakeClock, EventBus |
| adrunner.test.ts | AdBlocking: spinner/pause/gameplayStop on request, always released on adError/finish, busy |
| release.test.ts | zip writer round trip, release hygiene checks (root index.html, SDK first, relative paths, limits) |
| grid.test.ts | walkability, A*, path cache invalidation, venue 1 connectivity, World.loadVenue |
| input.test.ts | InputManager: event.code (AZERTY), prevented keys, Escape unbound, drag vector + dead zone, joystick enablement |
| customer-fsm.test.ts | (T06) queue at the door with no staff (no deadlock, no overlap, slots 0..n-1), first customer path/order, pay → CashStack + Dirty, no seating until collected, patience leave keeps the table clean, re-plan when a table is placed |
| spawner.test.ts | (T06) order choice chi-square over 10k seeded picks (weights 1:2:3:4 and venue 1), only unlocked stations, interval jitter, first arrival, caps, flow determinism |
| stations.test.ts | (T07) cookSec × 60 assisted ticks per dish, no progress unassisted, output cap, locked stations, derived demand, cooking ahead at the grill |
| player-interact.test.ts | (T07) §4.6 priorities with crafted positions (cash > pickup > serve > cook, carry cap, nearest, radius), good-path first loop ≤ 10 s, 5-min dish/cash conservation every tick |
| pads.test.ts | (T08) seed cash, drain rate and caps, partial progress kept, table unlock blocks the tile and nudges the player, requires gating, station/hire effects, never a table on a customer; tutorial order, ≤ 25 s, skip rules |
| hud-guide.test.ts | (T08) next-goal line and arrow target through the tutorial, $/s meter window, pause controller (engine/input/SDK, ignored during ads), mute truth table |
| player-determinism.test.ts | 2 s of W/D/diagonal = 120 ticks and identical position at 30–240 Hz; wall sliding; never inside a blocked tile; 20 s input-log replay with per-tick hashes at 30/144/165/240 Hz, jitter, hitch |
| data-validate.test.ts | ids unique, references resolve, pads `requires` acyclic, tutorialStep sequence, 4 stations/venue, 5 star goals/venue, 12 cards, 20 missions, odds sum 100 |
| customer-fsm, staff-fsm, stations, player-interact, pads | state machines and invariants (no lost/duplicated dish or cash; no agent stuck > 10 s) |
| automation-soak.test.ts | 30 sim-minutes full staff: income > 0 every minute, invariants hold |
| staff-fsm.test.ts | (T11) chef cooks only for demand at cookSec/(1+0.05·lv), no player assist on chef stations; runner carry ≤ cap, dish → a customer of that station, dishes of customers who left re-assigned or put back (never lost); cashier banks, staff-only income counts runner-served tables; caps 4/6/3, first hire = pad, chef n needs station n; upgrade costs/max/effects; save of hires + role levels; STAFF panel model |
| economy.test.ts | golden values for every formula in BALANCE §2 (level cost, bulk cost, dish price + milestones, cook time, staff speed/carry/upgrade, global mult, income/s + bottleneck, investor, royalty, offline); ×1/×10/MAX plans; `World.execute` atomic and never overspends (400 randomized buys); milestone events; UPGRADES panel model |
| bottleneck.test.ts, events.test.ts, stars.test.ts | crafted scenarios (events: rush at 240 s then every 180 s, waits for onboarding, same tick at 30/60/144/240 Hz; critic served → tip 25%×2 + StarBonus, missed → leaves after 60 s, no penalty; Lunch Rush ≥ 1.6× arrivals; stars: each goal kind, in-order award, GS cap and ×(1 + 0.10·GS) on the paid price, save round trip with GS recomputed) |
| venue-transition.test.ts | (T17) five venues (multipliers, fees, 20 menus, own layouts); OPEN needs 5★ + fee, cash → seed cash, gems/GS kept, royalty = 5% of staff income at leave and paid per tick, reload stays in V2; visiting V1 is view-only (no purchase, no income, save unchanged), RETURN; progress 20% per venue + 4%/★ monotonic |
| offline.test.ts | (T18) < 5 min → 0; 2 h = 7200 × (auto × 0.10 + royalty); 30 h capped at 8 h; Night Owl cap hours, rate bonus; clock back → 0 and a future lastSavedAt loads as now; staff-income window seeded on load |
| cards.test.ts | (T19) 12 cards 4/5/3; odds over 100k seeded rolls ±0.5% of 70/25/5, every card drops; new → duplicates → merge 1/2/3/4 to Lv5, Lv5 duplicate → 5/15/40 gems; values (Big Trays +1 at Lv3/Lv5); economy perks (profit, Golden Star points, investor, offline rate + cap); agent perks (runner speed: distance walked, carry > 1, cook time, instant cook, tip chance, patience, arrivals); free crate 4 h on the fake clock survives a reload, gem crate 30◆, same seed + count ⇒ same card |
| missions.test.ts, daily.test.ts | (T20) pool 20 / 25 / 7; 3 a day, same date + seed ⇒ same draw, never two of a kind; progress per goal kind from events (serve, rush serve, earn scaled by venue, pads, hire by role, level-ups, milestone, critic, stacks, crates, play time, no-leaves streak reset, stars, venue); claims pay once; star gems; gem boost (15◆, +5 min, cap 15, ≤ 10-min rule, 2× profit, ticks down) and Michelin (costs, max 5) as commands · daily: first day, same day no-op, next date resets missions + ad gems, calendar 1→7→1, clock back / forward to a seen date re-grants nothing, local midnight via FakeClock, login rewards land (gems, gift crate without touching the free timer, boost minutes) |
| save.test.ts | round trip, migrations, sanitize fixtures (NaN/Infinity, future timestamps, unknown ids, corrupt raws → backup), world reload restores cash/gems/pads/paid/levels/staff/settings/tutorial, lifetime counters across sessions, autosave policy (15 s sim time, request coalesced ≤ 1/s, forced on leave), unlock → write, same save ⇒ same hash, late-game save ≤ 30 KB |
| adapter.test.ts | env selection, init timeout, ad outcome matrix (finished, unfilled, adblock, adCooldown, adsDisabled, other, throw, silent 60 s), data fallback |
| adflow.test.ts | offer enablement rules (tutorial, cooldowns, caps, boost ≤ 10 min, unavailable), reward only on finish, midgame pacing (session < 180 s, tutorial, 30 s after rewarded) |
| audio-mute.test.ts | effectiveMute truth table incl. SDK change listener; HUD toggle locked under `?muteAudio=true`; ad mute only adStarted→end; 10-min rush-level SFX soak on a fake AudioContext: voices ≤ 24, node count back to the 3 buses (T14) |
| juice.test.ts | (T14) shared particle pool ≤ 300 under event floods; overshoot spring |
| i18n.test.ts | (T21) key parity EN/KO (English-only `.one` plural forms) and identical placeholders; locale pick: setting > SDK locale (`ko-*` → ko, `en`, `fr-FR`, empty, `kok-IN` → en); interpolation, plural, English fallback logged once, unknown code → English; lint: no text literals in `ui/`, `app/`, `main.ts` (textContent/title literals, HTML text, aria-label, fillText) |
| format.test.ts | number formatting boundaries |
| venueTheme.test.ts | (T26) every venue has its own environment theme: floor, lane, wall, awning, edging, street edge and table colours all differ |
| determinism.test.ts | (T25) recorded Venue 1 3-min good-bot session (moves + logged purchase commands) and Venue 5 2-min session (all pads, full upgraded staff, Lunch Rush) replay through the real Engine with identical per-tick hashes at 30/60/144/165/240 Hz, 50–200 Hz jitter and a 0.3 s hitch |

## 2. Determinism
- Record a 3-minute input log (scripted autopilot, purchases included) on Venue 1 and a 2-minute one on Venue 5 with full
  staff and a rush.
- Replay with frame patterns: fixed 30, 60, 144, 165, 240 Hz; random 50–200 Hz jitter (seeded); one 0.3 s hitch.
- Pass: per-tick `hash(state)` identical to the 60 Hz baseline for every pattern; boost timer, rush timer, cook
  progress, spawn times identical.
- Also: save/load determinism. A visit restarts with an empty venue by design (customers and pans are not saved), so
  the check is: the same save loaded twice + the same inputs ⇒ the same hash (save.test, T09).

## 3. Balance
Defined in `docs/BALANCE.md` §3 (B1–B16). The report includes the commit SHA and date; QA_CHECKLIST links it.

## 4. E2E (Playwright, against `dist/`)
Defaults: `?test=1&manual=1&nosdk=1&adfast=1` unless the test says otherwise; console errors fail the test.

| ID | Test |
|---|---|
| E00 | Smoke: canvas present, no console errors |
| E00b | (v1.1, D-007) Resize 821×462 → 1920×1080 → 800×450 → 1000×700 → 1400×500: the canvas fills the viewport (no letterbox), backing = CSS × min(DPR, 2) at DPR 1/2/3 |
| E00c | SDK script blocked (route abort) → boots with stub within 10 s |
| E08a | (M0) `?adfail=1`, `?adblock=1`, `?adsdisabled=1`, script blocked: `__be.requestAd` shows the spinner, pauses the sim and blocks the canvas; after `adError` the spinner is gone, ticks advance, clicks reach the canvas, `gameplayStop/Start` pair sent |
| E04 | (T04) Venue 1 at 821×462 and 1920×1080: loads, only the `$30` pad visible, static layer rebuilt on resize, DPR 2 resize and DPR change; screenshots `t04_v1_*.png` |
| E04c | (T06) Venue 1 customers: seated customer with order bubble, scripted serve → cash on a dirty table, queue of 6 at the door; screenshots `t06_customers_*.png` |
| E01 | Boot → interactive (venue visible, input accepted) ≤ 5 s; `loadingStart, loadingStop, gameplayStart` in order; 0 clicks |
| E02 | Scripted first loop with real key presses (same plan as `tests/bots/firstLoop.ts`): first serve ≤ 10 s, cash banked ≤ 10 s, dish count consistent; screenshots `t07_cooking_1280x720.png`, `t07_cash_*.png` |
| E02b | Onboarding arrows with real keys: steps advance grill → table → cash → pad; pad `$30` unlock ≤ 25 s; arrows gone after; HUD at 821×462, 800×450, 1920×1080 (currencies ≥ 22 px, text ≥ 18 px, inside the viewport, buttons ≥ 44 px); screenshots `t08_arrow_pad_1280x720.png`, `t08_hud_*.png` |
| E03 | Arrows/Space/Tab don't scroll the page (page made scrollable on purpose); WASD and physical ZQSD move (synthetic `code`/`key` pairs); Escape bound to nothing; mouse drag moves, no joystick; camera follows; screenshots `t05_move_*.png` |
| E05 | (T23) Each of the 5 rewarded offers (investor modal 3 buttons, BOOST 2, SHOP daily gems 2, CARDS crate 2, offline 2): ad button and alternative(s) equal bounding boxes (±1 px), font, colours, ≥ 44 px, video icon + "Ad" + reward, visible at first paint; no offer while playing. Screens `t23_investor_{821x462,1920x1080}`, `t23_boost_shop_{821x462,1920x1080}`, `t23_cards_crate_821x462`, `t23_offline_821x462` |
| E06 | (T23) Cooldowns/caps: no offers before the tutorial; daily gems 5/5 then disabled with note; crate ad 2 h timer; boost ad disabled while > 10 min remaining (timer); investor badge hidden during the 300 s cooldown. Screen `t23_caps_boost_821x462` |
| E07 | (T24) No ad request on: opening tabs, settings, buying, hiring, moving. Midgame only on Venue Opening / Star Review CONTINUE; none in first 180 s; none within 30 s after rewarded |
| E08 | (T23) `?adfail=1`: boost and investor rewarded → inline "Ad unavailable — try again later", spinner gone, no reward, No thanks / close resume the game. Screen `t23_aderror_821x462` |
| E09 | (T24) `?adblock=1`: rewarded buttons disabled with note (no popup), alternatives work, venue 1 → 2 path completes |
| E10 | (T24) `?adsdisabled=1` (Basic Launch): midgame errors → continue immediately; no dead buttons; full flow completes |
| E11 | (T21) Locale via the browser/SDK locale: `en-US`, `fr-FR` → English, `ko-KR` → Korean (`<html lang>`, tabs, HUD goal); Korean at 821×462: no button overflow or wrapped label in the HUD, the 5 tabs, the tab bar inside the viewport, each panel and MISSIONS; pause-menu toggle → English live (no reload), saved, kept on reload under `ko-KR`. Screens `t21_ko_hud_821x462`, `t21_ko_upgrades_821x462`, `t21_ko_staff_821x462`, `t21_ko_cards_821x462`, `t21_ko_missions_821x462` |
| E12 | Mute: HUD + M; `?muteAudio=true` cannot be overridden; persisted; audio muted only between adStarted and adFinished |
| E13 | Mobile 800×450 with `device.type=mobile` (`?device=mobile`): joystick works via CDP touch (T05, `t05_joystick_800x450.png`); desktop gets it only after a real touch; tabs ≥ 44 px, nothing off-screen (T08/T27) |
| E14 | (T25) 10 CrazyGames sizes (907×510, 1216×684, 1077×606, 821×462, 1366×768, 1920×1080, 1536×864, 1280×720, 800×450, 1080×607) at DPR 1: HUD, tabs, open panels and every modal inside the viewport, no overlaps (bounding-box check), screenshots saved |
| E15 | (T25, v1.1) Inside a CrazyGames-style iframe (907×510) resized after load (1216×684, 800×600): no errors, the canvas keeps filling the frame. Screen `t25_iframe_800x600` |
| E16 | (T08) Pause menu via `P` and ‖: ticks frozen, Escape does nothing, Resume/✕ resume; lifecycle `gameplayStop, gameplayStart` ×2; `M` and the HUD button mute, saved; `?muteAudio=true` cannot be overridden; screenshot `t08_pause_1280x720.png` |
| E17 | (T09) Save/reload: pad unlock → `data.setItem`; reload restores cash, pads, partial pad payment, tables, tutorial, mute; corrupt stored save → raw kept under the backup key, fresh start, no errors |
| E17b | (T09) Real SDK v3 in local mode (network): `data.setItem` in the call log after a pad unlock, stored save contains the pad |
| E18 | Window blur / visibility hidden freezes sim (tick counter) without SDK calls; focus resumes |
| E19 | (T28) Hygiene of `dist/` and the page: no absolute URL except the SDK, no `<a>`/iframe/form, no Fullscreen API, no other ad/analytics code, no banner requests, no fetch/XHR/beacon/WebSocket/cookie/geolocation/camera, no navigation away; ≤ 50 files, ≤ 5 MB; body `user-select`/`touch-action` none, zoom off, canvas context menu blocked |
| E33 | (T28, QA A3/A9) Smoke in installed Chrome and Edge (`channel`) and Playwright WebKit: boot, audio context after the first click (WebKit build without Web Audio: silent, no errors), move, BOOST + rewarded ad paid, save/reload, no errors. Screens `t28_<browser>_1280x720`; a browser not installed is reported, not failed |
| E34 | (v1.1, D-007) 390×844 EN/KO, 844×390, 1280×720: HUD blocks (currencies, objective card, buttons) inside the viewport and never overlapping; tutorial step 1/4→4/4 shown inside the objective card, gone after `tutorial.done`; dock hidden during the tutorial, shown after it with 5 unclipped tabs ≥ 44 px. Screens `t34_*` |
| E35 | (IMPROVEMENTS P1 follow-up) 390×844 portrait (KO/EN) and 844×390 landscape (KO/EN): the 5 tab panels, missions, pause menu, investor modal, Star Review, Venue Opening and Offline modal are opened by click; every button and text element has scrollWidth ≤ clientWidth, every open card is inside the viewport (right ≤ viewportWidth) and no visible sibling boxes overlap; screens `t35_*` |
| E36 | First-paint loader: with the deferred SDK script held 900 ms (slow network), the inline `#loader` is already on screen at 5 % and climbing — full-viewport, opaque, on top of the game, bar filled, Korean copy "매장 준비 중..." for ko-KR and English "Preparing your bistro..." for en-US; sampled every 50 ms the percentage and bar only go up, climb at least 4 times while the SDK is still pending (never held on one value for > 300 ms, still < 85 % before the script resolves) and reach 100 %; the app stages are `55,85,100`, `#loader` is removed from the DOM after `gameplayStart`, leaving the stage centre clickable; a third run with the SDK held 6.5 s checks the bar creeps past 82 % (peaks 83–95 % before the script resolves, never held > 800 ms, stages still `55,85,100`); screens `t36_loader_{390x844_ko,1280x720_en}` |
| E20 | Real SDK v3 in local mode: call log `init:local, loadingStart, data.getItem, loadingStop, gameplayStart, …, requestAd:rewarded, adStarted, adFinished, gameplayStart`, `data.setItem` after unlock, zero page errors |
| E21 | (T10) Panels pause: `U` / tab opens UPGRADES → gameplayStop, ticks frozen, arrows end, Escape inert; ×1 / ×10 / MAX buy the exact levels and cost; unaffordable buttons disabled; fonts ≥ 18 px (cash 22 px), buttons ≥ 44 px, panel inside 821×462 and 800×450; ✕ / backdrop close → gameplayStart; no pause over a panel; level saved. Screens `t10_upgrades_{821x462,800x450,1920x1080}.png`, `t10_tier_1280x720.png` |
| E21b | (T11) Hire pads bring a chef, runner, cashier; `2` opens STAFF (gameplayStop, ticks frozen); hire chef #2 / runner #2 and two runner upgrades at the exact prices; chef #3 blocked while Lemonade is locked; tab switch keeps the pause (no extra SDK calls); panel inside 821×462 / 800×450; with the player idle the staff serve and bank. Screens `t11_staff_*.png`, `t11_staff_at_work_1280x720.png` |
| E21c | (T12) `__be.stage()` crowded Venue 1 setups (no chef / 1 runner / no cashier / 1 table, arrivals every 2 s) show Kitchen busy / Waiting for food / Tables to clear / Need more tables over the stuck station, table or pad; orange dot on STAFF for the first three, none for seats. Screens `t12_hint_<kind>_821x462.png`, `t12_hint_seats_1920x1080.png` |
| E21d | (T13) `__be.rush()`: Lunch Rush banner (≥ 18 px, pointer-events none, clear of the goal line) with countdown, gone after 30 s; VIP Critic banner + critic jumps the queue and a staffed venue serves it in time. Screens `t13_lunch_rush_821x462.png`, `t13_critic_821x462.png`, `t13_critic_1920x1080.png` |
| E22 | (T16) Star Review flow: `__be.stage` builds 4 dishes → ★1 toast (no break), HUD "Next ★2" line; `__be.venuePatch` 2 staff → ★2 review (gameplayStop, engine paused, P blocked, card fits, ≥ 18 px) → CONTINUE → gameplayStart; ★3 earned under a panel waits for it to close; reload keeps stars/times, Golden Stars recomputed. (Midgame on CONTINUE: T24.) Screens `t16_star_toast_821x462.png`, `t16_star_review_821x462.png`, `t16_star_review_1920x1080.png`, `t16_hud_stars_1920x1080.png` |
| E23 | (T17) `__be.stage` + `venuePatch` → 5★ (Star Review), OPEN disabled until the fee; VENUES tab (`5`) → OPEN venue 2: Venue Opening break, `happytime`, cash = $360, gems/GS kept, royalty > 0, context sent; CONTINUE resumes; VISIT venue 1 view-only (visit bar, cash and save unchanged), RETURN; reload stays in venue 2; venues 3–5 staged for screens. Screens `t17_venues_panel_821x462`, `t17_opening_821x462`, `t17_opening_1920x1080`, `t17_venue2_*`, `t17_visit_821x462`, `t17_{night-market,harbor-sushi,skyline-bistro}_821x462` |
| E24 | (T18) Offline modal via `?clock=` (same page, new clock per navigation): 4 min → no modal (and the staff income survives the short session); 2 h → amount = 7200 × (auto × 0.10 + royalty), text "2h 00m", CLAIM 1× / Ad 2× same box, font, colours, both enabled; a break (gameplayStop, engine paused); Ad 2× (stub) pays 2× and is saved at once; 30 h with `adfail=1` → capped to 8 h, Ad → inline "Ad unavailable — try again later", CLAIM 1× pays. Screens `t18_offline_821x462`, `t18_offline_1920x1080`, `t18_offline_aderror_1920x1080` |
| E25 | (T19) CARDS tab (`3`): 12 tiles, odds "Common 70% · Rare 25% · Epic 5%", a break; free crate → reveal (NEW CARD!, skippable), timer = clock + 4 h saved at once, button "Free in 4h 00m"; `__be.cardsPatch` → MERGE Lv1→2 (runners +8%), gem crate −30◆ (Lv5 duplicate pays gems); reload at +3 h "Free in 1h 00m", +4 h ready. Screens `t19_crate_reveal_821x462`, `t19_cards_821x462`, `t19_cards_1920x1080` |
| E26 | (T23) Every rewarded reward pays and shows a confirmation (toast for cash / boost / gems, crate reveal), counted in `stats.adsWatched` and saved at once |
| E27 | (T24) Lifecycle pairing over a scripted 5-minute session (tabs, pause, 2 rewarded, blur/focus, reviews + midgame, venue opening): never two gameplayStart or two gameplayStop in a row |
| E31 | (T27) Phone landscape 800×450 `device=mobile` + touch: every button / `[data-act]` / tab in the HUD, tab bar, 5 panels, pause and investor modal ≥ 44×44 CSS px; panel text ≥ 13 px, card names/effects ≥ 16 px and not clipped; CDP long-press on a card shows its tooltip after 450 ms (not before), inside the viewport, hidden on release; tab bar in the bottom 22% and ≥ 70% of the width. Screens `t27_mobile_*_800x450`, `t27_longpress_tip_800x450` |
| E32 | (T27) First minute on a phone (800×450, `device=mobile`) driven through the touch joystick (CDP): first cash ≤ 20 s, table pad ≤ 25 s; a frame every 10 s `t27_first_00s…60s_800x450` for the manual review (QA_CHECKLIST T27 notes) |
| E30 | (T26) Art pass: the 5 venues staged with full staff at 1920×1080 and 821×462 (DPR 1) and 821×462 at DPR 2: mean colour of the wall/awning band differs between every pair of venues; backing store 2× at DPR 2; characters and dishes drawn from the sprite atlas at the backing scale (≥ 10 sprites, ≤ 8 pages — v1.1 characters are 1.15× larger, D-007); no errors. Screens `t26_<venue>_1920x1080`, `t26_<venue>_821x462`, `t26_street-cart_dpr2_821x462`, `t26_skyline-bistro_dpr2_821x462`, atlas sheet `t26_atlas_page0` |
| E29 | (T20) Daily missions + login calendar by local date: day 1 → 3 missions + ◆10 (v1.1: the toast waits until the first-session tutorial ends, here skipped by a panel); `__be.missionPatch` finishes one → HUD badge 1 → panel (a break) → CLAIM pays and saves, badge clears; calendar 7 days, 25 achievements; BOOST tab (`4`): 3 × 15◆ → 15 min cap, then disabled with the 10-min note, HUD pill; Michelin ◆100 → Lv1; next date: new missions + login day 2 crate; clock back: nothing re-granted. Screens `t20_missions_821x462`, `t20_missions_1920x1080`, `t20_boost_821x462`, `t20_boost_1920x1080` |
| E28 | (T25) Soak 10 min at venue 3 with full staff and rushes (manual clock, fast): no errors, particles ≤ 300, JS heap growth < 20 MB, frame time p95 logged |

## 5. Performance
- `npm run bench` (`tests/bench/bench.ts`, T25): Venue 5, all stations Lv 100, full upgraded staff, rush active, arrivals
  every 1 s up to the venue's max customers; 3,600 ticks after a 600-tick warm-up.
  Pass: sim p95 ≤ 2 ms/tick on the dev laptop; machine recorded in `tests/bench-report.json`.
- Render budget checked in E28 (Chromium, 1280×720, DPR 1): p95 frame ≤ 8 ms of script+render time (`__be.frames()`:
  `performance.now()` around each render callback in test mode; heap via CDP after a forced GC).
- Chromebook 4 GB and Safari/iOS are ⏳ manual checks (QA_CHECKLIST).

## 6. Visual review
Every task that changes screens re-captures at least 821×462 and 1920×1080; T25 and T28 capture all 10 sizes plus mobile.
The agent opens each image and looks for clipping, overlap, unreadable text, wrong colors before marking done.
