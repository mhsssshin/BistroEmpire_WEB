# QA checklist — CrazyGames + PRD

Status legend: ⬜ not yet · ✅ verified automatically · 👁 verified by review · ⏳ needs the CrazyGames portal / real
device. Each row names the test that proves it (see `docs/TEST_PLAN.md`). Requirements re-checked against
docs.crazygames.com on **2026-12-12**; re-check the linked pages before the final QA pass (T28) because they change
(e.g. CTR became a Basic Launch metric on 2026-11-23).

Sources: [Technical](https://docs.crazygames.com/requirements/technical/) ·
[Gameplay](https://docs.crazygames.com/requirements/gameplay/) ·
[Advertisement](https://docs.crazygames.com/requirements/ads/) ·
[Account integration / Progress save](https://docs.crazygames.com/requirements/account-integration/) ·
[Game covers](https://docs.crazygames.com/requirements/game-covers/) ·
[Quality guidelines](https://docs.crazygames.com/requirements/quality/) ·
[SDK Game](https://docs.crazygames.com/sdk/game/) · [SDK Video ads](https://docs.crazygames.com/sdk/video-ads/) ·
[SDK Data](https://docs.crazygames.com/sdk/data/) · [SDK User](https://docs.crazygames.com/sdk/user/) ·
[CrazyGames App](https://docs.crazygames.com/resources/crazygames-app/) ·
[Basic Launch Guide](https://docs.crazygames.com/resources/basic-launch-metrics/)

## v1.1 resubmission (2026-12-22)
The first QA review was declined without a recorded reason. v1.1 targets the usual rejection causes listed in the
CrazyGames quality guidelines — an unclear goal, slow or noisy onboarding, an unpolished look — and the four Basic
Launch KPIs (playtime, D1 retention, conversion, cover CTR):

| Risk | v1.1 change | Proof |
|---|---|---|
| Unclear goal on the first screen | one objective card at top centre: stars + next goal; during the tutorial the 1/4…4/4 step lives in it | E02b, E34 |
| Noisy first minute | dock hidden and login toast held back until the tutorial ends; one instruction at a time | E29, E34 |
| "Looks unfinished" | Jua display font, SVG icons, coloured panel headers, lighting, street surroundings, blueprint ghosts of locked tables, coin flights to the HUD, confetti, characters ×1.15 | screens `t34_*`, `t26_*` |
| Black bars / tiny world on phones | canvas fills any aspect ratio; tiles ≥ 46–50 CSS px | E00b, E15, E14 |
| Performance | lighting baked/sprite-based, street from cached tiles: frame p95 6.6 ms | E28 |

## A. Technical
| # | Requirement | Test | Status |
|---|---|---|---|
| A1 | Total ≤ 250 MB, ≤ 1,500 files; initial download (to first gameplayStart) ≤ 20 MB for the mobile homepage (our target ≤ 5 MB) | zip_release, E19 | ✅ zip_release v1.0.0: 3 files, ≈ 279 KB unpacked, ≈ 86 KB zip (rebuilt after the art pass, 2026-12-15); whole game is the initial download (T28, T30) · E19 (dist ≤ 50 files, ≤ 5 MB) |
| A2 | Only relative paths in the bundle; `index.html` at zip root | zip_release, E19 | ✅ zip_release (release_checks) · E19 later |
| A3 | Works in Chrome and Edge; Safari OK (else disabled there) | E-suite (Chromium); Safari manual | ✅ E33: installed Chrome 158 and Edge 159 + Playwright WebKit 26 (Safari engine): boot, move, panel, rewarded ad, save/reload, no errors · 👁 `t28_*_1280x720` (T28) / ⏳ real iOS Safari in the CrazyGames QA tool |
| A4 | Smooth on a 4 GB Chromebook | bench, E28; device check | ✅ bench + E28 on the dev laptop (T25) / ⏳ device |
| A5 | Mouse, keyboard and touch supported | E03, E13 | ✅ E03 (keys, mouse drag), E13 (CDP touch joystick) |
| A6 | Landscape playable on desktop; orientation configured in the portal (landscape) | E14; portal | ✅ E14, E15 (T25) / ⏳ portal |
| A7 | Mobile controls chosen from `systemInfo.device.type`, not touch detection | E13 + code review | ✅ E13 (`device=mobile` on; desktop off until a real touch) · 👁 `core/InputManager.ts` |
| A8 | `user-select: none` on body; no context menu, pinch or double-tap zoom | E19 | ✅ E19: body `user-select: none`, `touch-action: none`, viewport `user-scalable=no, maximum-scale=1`, canvas context menu blocked (T28) |
| A9 | iOS AudioContext resumed on `touchend`/click | code review; device | 👁 `app/audioWiring.ts` unlock on pointerdown/touchend/click/keydown (T14) · ✅ E33: Chrome/Edge context `running` after the first click; Playwright's Windows WebKit has no Web Audio → game stays silent, no errors (T28) / ⏳ iOS device in the CrazyGames QA tool |
| A10 | Safe area in the CrazyGames app via `--safe-area-inset-*` | code review; app device | ✅ code review (HUD rows, star line, tab bar, toasts pad by `var(--safe-area-inset-*, 0px)`, T24) / ⏳ app device |
| A11 | SDK: `gameplayStart` when playable; `gameplayStop/Start` around breaks; loadingStart/Stop | E01, E21, E27, E20 | ✅ E01, E20, E16, E08a, E21, E27 (scripted session: tabs, pause, 2 rewarded, blur/focus, reviews + midgame, venue opening — strict alternation; `setPlaying` is idempotent) (T24) |
| A12 | Progress save with the Data module; portal toggle "Progress save: Yes, using the Data module" | E17, E20; portal | ✅ E17, E17b (real SDK local: data.setItem after unlock), E20 / ⏳ portal |
| A13 | No extra personal data collected (no privacy notice needed) | review | ✅ E19: no fetch/XHR/beacon/WebSocket/cookie/geolocation/camera APIs in the build; the only stored data is the save via `SDK.data` (T28) |

## B. Gameplay & quality
| # | Requirement | Test | Status |
|---|---|---|---|
| B1 | Readable at DPR 1 at all 10 sizes (907×510, 1216×684, 1077×606, 821×462, 1366×768, 1920×1080, 1536×864, 1280×720, 800×450, 1080×607) | E14 + 👁 screens | ✅ E14: HUD/tabs inside and apart, text ≥ 18 px, 5 panels + pause + investor inside at all 10 sizes · 👁 `t25_size_*.png` (T25) |
| B2 | Consistent at 144/165 Hz (and 30/60/240) | determinism suite | ✅ determinism.test (V1 3-min good bot with purchases; V5 full staff + rush; 30/60/144/165/240 Hz, jitter, hitch), player-determinism.test (T25) |
| B3 | English; locale from `systemInfo.locale`, English fallback; good translation | E11, 👁 | ✅ i18n.test (4) · E11 · 👁 `t21_ko_hud_821x462.png`, `t21_ko_upgrades_821x462.png`, `t21_ko_staff_821x462.png` |
| B4 | Intuitive controls; no `Escape`, no `Ctrl/Cmd+W`; layout-independent keys (AZERTY) | E03 | ✅ E03 (event.code, ZQSD, Escape inert, no scroll) |
| B5 | Loads quickly, no errors or crashes | E01, E28 | ✅ E01 (gameplayStart < 100 ms local), E28 soak no errors (T25) |
| B6 | Original name, assets and content; no copyrighted brands | 👁 | ✅ all art drawn in code (README credits, T26); venue/card names generic · 👁 `t26_*` |
| B7 | No custom fullscreen button | E19 | ✅ E19: no Fullscreen API in the build, no fullscreen button (T28) |
| B8 | No cross-promotion, no external or app-store links | E19 | ✅ E19: no `<a>`/iframe/form, no absolute URL but the SDK, no `window.open`/navigation (T28) |
| B9 | PEGI 12 (no alcohol, violence; random crates are free-currency only, odds shown) | 👁, E25 | ✅ 👁 locales: no alcohol (V5 drink is a mocktail), no violence; crates cost free Gems only (gems are never sold), odds shown in CARDS (E25) (T28) |
| B10 | Lands in gameplay immediately (0 clicks) | E01 | ✅ E01 (blank venue, gameplayStart ≈ 50 ms) |
| B11 | Onboarding in gameplay, visual, skippable; buttons not sized to push ads; no delayed buttons | E02b, E05 | ✅ E02b (visual floor arrows, no text popups, ends after step 4; skip rules in pads.test), E32 (first minute on a phone), E05 (ad buttons equal and immediate, alternatives never delayed) (T28) |
| B13 | Phone landscape (T27, 800×450 `device=mobile`): tap targets ≥ 44 px, legible panels, tooltips, one-hand tabs, first minute reviewed | E31, E32, E13, E14 + 👁 | ✅ E31: every control in HUD, tab bar, 5 panels, pause, investor ≥ 44×44; panel text ≥ 13 px, card names/effects ≥ 16 px and unclipped (3–4-column card grid, names wrap); long-press tooltip (450 ms, hides on release) · E32 joystick first minute: cash 9 s, pad 12 s · 👁 review notes below |
| B12 | Respects `muteAudio` and its listener; in-game mute can't override | E12 | ✅ E12 + audio-mute.test (T14) |

## C. Advertisement
| # | Requirement | Test | Status |
|---|---|---|---|
| C1 | Only SDK ads | E19 + review | ✅ E19 (no other ad/analytics code in the build) + E20 (real SDK: `requestAd:rewarded` round trip through the adapter) (T28) |
| C2 | Basic Launch: no freeze, no rewarded buttons without effect | E10 | ✅ E10 (T24) |
| C3 | Video ads never interrupt gameplay; no midgame on navigation (tabs, settings, shop) | E07 | ✅ E07 (T24) |
| C4 | Game paused and UI blocked from request to `adFinished`/`adError` | E05, E08, E20 | ✅ E08a, E20, adrunner.test; offers E05/E08 (T23) |
| C5 | Unfilled/`adCooldown` errors continue the game | E08, E10 | ✅ E08a, adapter.test; rewarded errors E08 (T23) · midgame/Basic Launch T24 |
| C6 | Mute only when the ad actually starts (`adStarted`), unmute after | E12 | ✅ E12 (stub ad) + audio-mute.test (T14) |
| C7 | Rewarded not offered too often: timers or hidden buttons; daily cap 5 for gems | E06 | ✅ E06 + adflow.test (T23) |
| C8 | No chained ads for one reward; no midgame right after rewarded (30 s) | E07, adflow.test | ✅ E07, adflow.test (T23/T24) |
| C9 | Rewarded buttons never on an active gameplay screen | E07 + 👁 | ✅ E05 (no offer while playing), 👁 t23 screens (T23) |
| C10 | Consistent location; not misleading; skip/alternative same size, font, color; shown immediately | E05 | ✅ E05 (5 placements, ±1 px, T23) |
| C11 | Video icon (and "Ad") on every rewarded button | E05 | ✅ E05 (T23) |
| C12 | Non-ad alternative for every reward (gems / claim 1× / no thanks) | E05 | ✅ E05 (T23) |
| C13 | Reward clearly shown on `adFinished`; nothing on `adError` | E26, E08 | ✅ E26, E08, adflow.test (T23) |
| C14 | Adblock: playable without penalty; blocked features show an inline notice, not a popup; no clickable dead buttons | E09 | ✅ E09 (T24) |
| C15 | No ads before reasonable gameplay: no rewarded offers before the first-session tutorial ends (~120 s; the Offline 2× offer for returning players is exempt), no midgame in the first 180 s of any session | E07 | ✅ E06, E07, adflow.test (T23/T24) |
| C16 | No in-game banners in v1 (OPEN Q8) | review | ✅ E19: no `requestBanner`/`requestResponsiveBanner` in the build (OPEN Q8 default: no banners in v1) (T28) |

## D. PRD-specific
| # | Check | Test | Status |
|---|---|---|---|
| D1 | First serve ≤ 10 s, first pad ≤ 25 s, first hire 1:30–2:30 | E02, E02b, B1–B3 | ✅ E02 (serve + bank ≤ 10 s), E02b (pad ≤ 25 s), E32 (phone: cash 9 s, pad 12 s); balance B1 p95 5.5 s, B2 p95 13.6 s, B3 p10–p90 93–100 s (T28) |
| D2 | Bottleneck hint shows the right stage | bottleneck.test, 👁 | ✅ bottleneck.test (4 crafted setups × 3 seeds, ≤ 1 change / 2 s) · 👁 E21c `t12_hint_*.png` |
| D3 | Rush every 3 min, first after 4 min | events.test | ✅ events.test (240/420/600/780 s, same tick at 30/60/144/240 Hz) · 👁 E21d `t13_*.png` |
| D4 | Stars, Golden Stars, Star Review, next-goal line | stars.test, E22 | ✅ stars.test (5) · E22 · 👁 `t16_star_review_821x462.png`, `t16_star_toast_821x462.png` |
| D5 | 5 venues open in order; royalty; cash reset rules | venue-transition.test, E23 | ✅ venue-transition.test (4) · E23 · 👁 `t17_opening_821x462.png`, `t17_venue2_1920x1080.png` |
| D6 | Offline earnings: ≥ 5 min, ≤ 8 h, clock-safe, 1×/2× equal | offline.test, E24 | ✅ offline.test (4) · E24 · 👁 `t18_offline_821x462.png`, `t18_offline_aderror_1920x1080.png` |
| D7 | 12 cards, odds 70/25/5 shown, merges | cards.test, E25 | ✅ cards.test (5) · E25 · 👁 `t19_cards_1920x1080.png`, `t19_crate_reveal_821x462.png` |
| D8 | Missions (3/day), achievements, 7-day calendar, local-midnight reset | missions/daily tests | ✅ missions.test (5) · daily.test (4) · E29 · 👁 `t20_missions_1920x1080.png`, `t20_boost_821x462.png` |
| D9 | Balance targets B1–B16 | balance-report.json | ✅ `npm run balance` 40 seeds × casual/good/admax: 35/35 rows pass (B4/B7/B13/B14 targets relaxed by the user 2026-12-15) · `tests/balance-report.json` (T28) |
| D10 | Save ≤ 30 KB, migrations, corrupt-save safe | save.test | ✅ save.test (late-game fixture, corrupt raws), E17 |
| D11 | Performance budgets (sim ≤ 2 ms p95, render ≤ 8 ms p95, ≤ 300 particles, heap stable) | bench, E28 | ✅ bench V5 worst case p95 0.24 ms/tick (`tests/bench-report.json`); E28 V3 soak frame p95 3.4 ms, fx peak 72/300, heap +0.6 MB (T25, dev laptop: Microsoft SQ3, Chromium) |
| D12 | `happytime` only at venue opening; `reportGameCompletedPercentage` monotonic; `setGameContext` set | E23, E20 | ✅ E23 (happytime only on OPEN, progress 20%, context), E20 (real SDK local mode: `progress:0`, `context` in the boot log), adapter.test + venue-transition.test (progress clamped, monotonic) (T28) |

### T27 manual review notes (800×450, `device=mobile`, frames `t27_first_*s_800x450.png`, `t27_mobile_*`)
- 0 s: lands on the cart, grill arrow + floor ring visible, "Cook at the grill" goal; the day-1 gem toast (4 s) sits in the
  lane and does not cover the grill, the table or the first pad.
- 10–20 s: first serve, cash pick-up label, the arrow moves to the $30 pad; tab bar badges appear without covering the play area.
- 30–60 s: third HUD line (`Next ★1 …`) appears. **Found and fixed:** it covered the first station at 800×450 (and the
  first station of Venues 2–5 at 1920×1080); the camera now scrolls 112 logical px above the venue and 72 below it, with a
  lower-middle vertical dead zone, so the counter row clears the HUD while the player works it and the queue row clears the tab bar.
- Panels: all fit in 800×450 and scroll; card names no longer truncate (3–4 columns, wrapped names, 16 px+); long-press
  (touch) / hover (mouse) on a card, cash, gems, $/s or the star bar shows an explanation. No haptics (none in the web build).
- Joystick at the left thumb (spawns where the finger lands, above the tab bar); tabs are a bottom thumb row across the width.

## E. Store & submission (portal, user's step)
| # | Item | Status |
|---|---|---|
| E1 | 3 covers 1920×1080, 800×1200, 800×800; title only; no borders/“Play”/logos | ✅ T29 + 2026-12-15: `store_assets/cover_*` exact sizes (check_store_assets), title only (the tagline ribbon removed from the covers), covers read at 250 px thumbnail size (`t29_cover_thumbs.png`) / ⏳ upload in the portal |
| E2 | 2 preview videos 15–20 s, 1080p 16:9 + 2:3, ≤ 50 MB, no sound, cover as first frame, no cursor/black bars/promo text | ✅ T29 + 2026-12-15: 18.10 s, H.264 High yuv420p 30 fps, 3.38 / 2.65 MB, no audio, faststart, cover (title only) as first frame, no cursor/black bars/promo text (ffprobe in `store_assets/listing.md`) / ⏳ upload in the portal |
| E3 | Upload zip as HTML5; orientation landscape; mobile yes; Progress save = Data module | ⏳ (2026-12-16: a single `release/single_ready/index.html`, 293.6 KB, is ready for an uploader that refuses `.zip`) |
| E4 | Preview/QA tool: SDK events, demo ads, `SDK.data` saves visible | ⏳ |
| E5 | Basic Launch watch: play time, D1, conversion, CTR (7 days and ≥ 500 plays, max 21 days) | ⏳ |
