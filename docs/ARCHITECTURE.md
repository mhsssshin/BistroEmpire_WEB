# Architecture — Bistro Empire

Interfaces and pseudocode only. No implementation lives in this document; it is the contract the code must meet.
Spec: `docs/PRD_v1.1.md`. Data types: `docs/DATA_SCHEMAS.md`. Numbers: `docs/BALANCE.md`.

## 1. Module layout

```
index.html                 SDK v3 <script defer> first in <head>; inline #loader (first-paint boot bar, 0 ms), #stage (canvas),
                           #hud, #panels, #modals, #blocker (ad spinner)
src/
  main.ts                  boot sequence (§3)
  core/
    Engine.ts              rAF loop, FixedStepper (60 Hz), interpolation alpha, pause reasons, blur/hidden suspend (bindLifecycle)
    Stage.ts               full-viewport adaptive stage (v1.1: shorter side 640 logical px, phones zoom to ≥ 46–50 CSS px tiles), backing = CSS × min(DPR,2), every resize source, opaque clear
    FixedStepper.ts        accumulate(dtSec) -> steps; manual mode for tests (?manual=1)
    Clock.ts               interface Clock { now(): number; today(): string }  (SystemClock, FakeClock)
    Rng.ts                 mulberry32 + fork(label)
    InputManager.ts        keyboard (event.code), mouse drag, floating joystick; emits MoveIntent per tick
    AudioManager.ts        Web Audio synth SFX + BGM; effectiveMute = sdkMute || userMute || adPlaying
                           (T14: context created/resumed on gestures, suspended when hidden; muted → master gain 0
                           and nothing scheduled; ≤ 24 voices, each disconnects on end; BGM moods in data/audio.ts)
    SaveManager.ts         load/migrate/sanitize/save; autosave policy (§7)
    EventBus.ts            typed pub/sub between sim -> ui/app (one-way: sim emits, never subscribes to ui)
  sdk/
    CrazyGamesAdapter.ts   the only code touching window.CrazyGames (§8)
    SdkStub.ts             stub with QA flags (?adfail, ?adblock, ?adsdisabled, ?adfast, ?muteAudio)
    types.ts               the SDK v3 surface we use (RawSdk), AdKind/AdResult/AdErrorCode, SdkEnv
  sim/                     PURE (no DOM, no wall clock, no Math.random)
    World.ts               owns state, rng, tick(); composes systems below
    state.ts               SimState type (serializable subset -> save)
    grid.ts                tile grid, walkable mask, A* (cached paths per venue layout), spatial queries
    agents/Player.ts       square-body collision check for walkers (PRD v2: no player character)
    agents/Chef.ts         station-bound cook state machine
    agents/Runner.ts       delivery state machine
    agents/Cashier.ts      table settle state machine
    agents/Customer.ts     customer state machine + patience
    systems/Spawner.ts     customer arrivals (rate from balance, rush multiplier)
    systems/Stations.ts    order queues, cook progress, output counter slots
    systems/Tables.ts      seats, dirty/clean, cash stacks
    systems/Pads.ts        build pads: tapped and paid at once (World.buyPad), unlock effects
    systems/Police.ts      police raids: warning, FLEE!, busted fine, closed time (PRD v2 §3)
    systems/Events.ts      Lunch Rush / VIP Critic scheduler (ticks)
    systems/Bottleneck.ts  every 120 ticks compute the limiting stage -> hint (World.state.hint + Bottleneck event)
    systems/Stars.ts       evaluate StarGoals, award stars, Golden Stars (T16; venueState.ts builds VenueState)
    systems/Boost.ts       remaining boost ticks, multiplier
    economy.ts             pure formulas (cost, price, income/s, investor reward, offline, royalty, number format input)
    missions.ts            daily mission progress (event-driven)
    cards.ts               crate roll (rng), merge, passive aggregation
    offline.ts             offline earnings computation (pure, takes clock values)
    hash.ts                stable state hash for determinism tests
  data/
    types.ts               content types (DATA_SCHEMAS §1–§3; fields owned by later cards are added by them)
    balance.ts             every tunable (single object, typed)
    venues.ts stations.ts staff.ts cards.ts missions.ts achievements.ts loginCalendar.ts
    locales/en.ts ko.ts    string tables; locales/index.ts t(key, vars) with English fallback
  app/
    AppStateMachine.ts     top-level states (§4.1)
    AdRunner.ts            AdBlocking state (M0): spinner + pause + gameplayStop around requestAd, always released
    AdFlow.ts              rewarded/midgame orchestration (§4.7), pacing rules
    Progression.ts         venue transition, Star Review, reportGameCompletedPercentage, setGameContext
    Daily.ts               daily reset, login calendar, daily ad cap, free crate timer (wall clock)
  ui/
    BlankVenue.ts          M0 placeholder floor (replaced by Renderer in T04)
    Blocker.ts             #blocker spinner toggle
    Loader.ts              #loader first-paint boot bar: inline timer climbs 5 → 82 % (slower tail, creep to 95 %), app stages 55 → 85 → 100 (hold, fade)
    Renderer.ts            layers: static (cached) floor/walls/furniture; dynamic agents/food/cash; FX; world labels
    Camera.ts              follow player with dead zone; clamp to venue bounds (smaller worlds are centred)
    venueArt.ts            vector placeholder art: static venue (floor, wall, awning, counter, decor), stations, tables, pads
    Hud.ts                 DOM HUD (cash, gems, $/s, star bar + next goal, mission badge, investor badge, mute, pause)
    Panels.ts              bottom tabs: UPGRADES, STAFF, CARDS, BOOST(+SHOP), VENUES
    Modals.ts              Offline, Investor, Star Review, Venue Opening, Pause/Settings, Crate result, Login calendar
    AdButtons.ts           RewardOffer component: ad button + alternative(s), equal size by construction
    Juice.ts               particles (cap 300), tweens (overshoot spring), cash magnet arcs (T14: steam, hearts on tips,
                           stars on unlocks/milestones/star bonus, pop-up labels; one shared pool)
    format.ts              number formatting K/M/B/T/Qa/Qi/e
  debug/
    hooks.ts               window.__be when ?test=1 (state(), step(n), setClock(ms), give(cash,gems), autopilot(on))
    flags.ts               URL flag parsing (read once at boot)
scripts/                   zip_release, bench, balance, make_covers, record_preview, encode_preview.sh, check_store_assets
tests/                     sim tests, determinism, balance bots, e2e, static server, reports
```

Dependency direction (enforced by `npm run check:purity`):
`data ← sim ← app → ui`, `app → sdk`, `app → core`, `ui → core`. `sim` and `data` import nothing outside themselves
except `core/Rng` and `core/Clock` *types* (the Clock value is passed in, never imported as a singleton).

## 2. Data flow

```
 Input (keys/drag/joystick) ──> InputManager ──MoveIntent──┐
                                                             v
 Clock (wall) ──> App/Daily ──commands──> World.tick(intent) x N fixed steps ──events──> EventBus
                                   ^                 │                                         │
 Panels/Modals (buy, hire, ...) ───┘                 └──> SimState (read-only to UI) ──> Renderer/Hud (interpolated)
                                                                                               │
 AdFlow <──offers/rewards── App ──> CrazyGamesAdapter (ads, data, game events)                 └──> AudioManager (SFX)
 SaveManager <── App (autosave policy) ──> CrazyGamesAdapter.data
```
- UI never mutates SimState directly. It sends **commands** (`BuyStationLevel`, `UnlockPad` is implicit via standing,
  `Hire`, `UpgradeStaff`, `ActivateBoost`, `ClaimInvestor`, `OpenCrate`, `MergeCard`, `OpenVenue`, `BuyMichelin`,
  `ClaimMission`) that the World applies at the start of the next tick. Commands are logged for determinism replay.
- Sim emits events (`Served{stationId,price,tip}`, `CashCollected{amount}`, `PadUnlocked{id}`, `StarEarned{venue,star}`,
  `MilestoneReached{stationId,level}`, `CustomerLeft{reason}`, `RushStarted{kind}`, `Bottleneck{kind,targetId}` …) used
  by UI juice, audio and missions.

## 3. Boot sequence (pseudocode)

```ts
async function boot() {
  const flags = parseFlags(location.search);
  await sdk.init(flags);                       // real SDK on crazygames/local, stub otherwise; 9 s guard
  sdk.loadingStart();
  const clock = flags.clock ? new FakeClock(flags.clock) : new SystemClock();
  const save = SaveManager.load(sdk, clock);   // migrate + sanitize; new save if none/corrupt
  const locale = pickLocale(sdk.locale, save.settings.locale);
  const world = World.fromSave(save, { seed: flags.seed ?? save.seed });
  const offline = computeOffline(save, clock.now(), balance);   // pure
  await assets.ready();                        // fonts, atlas; tiny
  engine.start(world);                         // rendering starts; sim runs
  sdk.loadingStop();
  app.enter('Playing');                        // -> sdk.gameplayStart()
  if (offline.amount > 0) app.openModal('Offline', offline);   // -> gameplayStop while open (T18: ui/OfflineModal.ts;
  // CLAIM 1× / ▶ Ad · CLAIM 2× equal; 2× only on adFinished; the claim is flushed to the save at once)
  sdk.reportGameCompletedPercentage(progressPercent(save));
}
```

## 4. State machines

### 4.1 App (top level)
```
Boot ──ready──> Playing
Playing ──open tab──> Panel          (sim paused, gameplayStop)
Panel ──close──> Playing             (gameplayStart)
Playing|Panel ──modal──> Modal       (Offline, Investor, StarReview, VenueOpening, Pause, Crate, Calendar)
Modal ──close──> previous            (gameplayStart only if previous == Playing)
Any ──requestAd──> AdBlocking        (spinner, inputs blocked, sim paused, gameplayStop)
AdBlocking ──adFinished|adError|timeout──> previous (+reward on adFinished only)
Playing ──OpenVenue command──> VenueTransition ──CONTINUE──> [midgame?] ──> Playing (new venue)
Playing ──window blur / hidden──> Suspended (sim paused, no SDK call) ──focus/visible──> Playing
```
Panels (T10): `ui/UpgradesPanel.ts` behind the same `app/PauseController` as the pause menu (reason `panel`); one break
at a time (the pause menu does not open over a panel and vice versa); opening a panel sends the `skipTutorial`
command. The bottom tab bar holds the tabs whose cards are done (UPGRADES; STAFF T11, VENUES T17, CARDS T19,
BOOST T23).
Star Review (T16): `StarEarned{venue, star, goldenStars}` once per star (stars in order, all conditions). Star 1 is a
toast (`#star-toast`, no break). Stars 2–5 queue a review that opens as its own break (`PauseController` 'review':
engine paused, input off, gameplayStop) once no panel, pause menu or ad is open; CONTINUE closes it (gameplayStart;
T24 adds the midgame ad there). While it is open P and panel keys do nothing. Saved at once (`SAVE_EVENTS`).

Invariant tested in e2e: `gameplayStart`/`gameplayStop` alternate (adapter makes them idempotent) and the sim tick
counter never advances in any state other than Playing.
Implementation so far (T08): the Pause modal is `app/PauseController.ts` + `ui/PauseMenu.ts` (`P`, HUD ‖; closes with
Resume, ✕, `P` or a click outside — never Escape); ignored while an ad blocks. The in-game mute is
`save.settings.userMute`; the effective mute is SDK `muteAudio` OR the user mute (`MuteSetting`, `M` / HUD button).
Pads (`sim/systems/Pads.ts`, PRD v2): a tap (`buyPad`) pays the whole remaining price at once; a paid table pad
waiting for its tile is kept in `VenueState.padPaid` and completes once no customer stands there; hires are counted in
`VenueState.hires`. Onboarding (`sim/systems/Tutorial.ts`): one step, PadUnlocked of the pad with `tutorialStep` 1
(the $30 table); `World.skipTutorial()` (panels, T10+)
or 3 milestones out of order end it. The arrow and the HUD goal line are pure functions in `ui/guide.ts`.

### 4.2 Customer
PRD v2 (food truck, D-011):
```
Arriving(path from the sidewalk door) -> Queueing(order-window line, slots up column 16; patience ticking)
-> Ordering(at the window, slot 0: picks a dish by weighted unlocked menu; dine-in reserves a free table,
            take-away a free pick-up spot; with neither free the customer waits at the window holding the line)
-> Walking(to the seat / pick-up spot; the order is open) -> Waiting(patience ticking; food en route)
dine-in:  -> Eating(eatTicks) -> Paying(drops CashStack + tip on table; table Dirty) -> Leaving -> Despawn
take-away: served -> pays price + tip into the wallet at hand-over -> Leaving -> Despawn
Waiting|Queueing --patience <= 0--> LeavingSad (emote; no cash; order cancelled; event CustomerLeft{reason})
VIP Critic: same machine, patience = criticWindow, on served within window -> tip x2 + star bonus event
```
Rush (T13, `sim/systems/Events.ts`, data `src/data/events.ts`): World ticks since boot; first rush at 240 s (later if
the onboarding arrows still run), then every 180 s from the previous start, 30 s long; kind = seeded coin flip
(`rush` rng fork). Lunch Rush: arrival interval ÷ 2, tips ×2 for customers paying during it. VIP Critic: the next
arrival (as soon as there is room) is the critic, who takes queue slot 0 and counts down 60 s from arrival in every
phase until served; served in time → `StarBonus` and a sure tip ×2; at 0 → leaves (`CustomerLeft{reason:'critic'}`).
UI: `ui/RushBanner.ts` (DOM, pointer-events none), critic beret + gold star ring (`drawCriticMark`).
Implementation (T06): `sim/agents/Customer.ts`, `sim/systems/Spawner.ts`, `sim/systems/Tables.ts`. One customer per
table. Patience is full again when the order is placed (queue and food wait each get `spawn.patienceSec`). A table is
free when unlocked, clean, unoccupied and without cash; paying drops the CashStack and makes it Dirty until collected.
The front of the queue orders once it stands at the window and nobody else is ordering; take-away is rolled on arrival
(`spawn.takeawayShare`, higher at later spots). Tables are listed nearest-the-window first, so the first table is the
one next to the truck. The queue is compacted at the end of every tick. A dirty table with no Cashier banks itself
after `balance.table.autoClearSec`. Seeded streams: `spawn`, `order`, `tip`, `look` (forks of the world seed). Events go to
`World.drainEvents()` (capped at 512 undrained).

### 4.3 Chef (bound to one station)
```
Idle --order in station queue & output slot free--> Cooking(progress += cookSpeed per tick)
Cooking --progress>=1--> Plating(6 ticks) -> place dish on station output slot -> Idle
(instant-cook card: on start, rng < p ⇒ progress = 1)
```
Without a Chef, the station cooks only while the Player stands in its interact radius (active phase).
Implementation (T07, `sim/systems/Stations.ts`): progress is an integer tick count (`cookSec × 60` ticks per dish);
demand ("order queue") is derived each tick = waiting/ordering customers of the station − ready − carried − in the
pan. Player assist may cook ahead of demand until the output slots are full (first plate ready when the first
customer sits, PRD §2.2); Chefs (T11) cook only while demand > 0. Dishes are fungible per station. Plating ticks are
not modelled yet.

### 4.4 Runner
```
Idle --dish ready & customer waiting--> ToStation -> PickUp(up to carryCap dishes for distinct waiting customers)
-> Delivering(route through targets, nearest-first) -> Idle
```

Implementation (T11, `sim/systems/Staff.ts`): a runner reserves up to its carry cap of waiting, unclaimed customers
of the nearest station with ready dishes; on arrival it takes one dish per reserved customer that is still waiting and
fills up with other unclaimed ones. Serving needs the customer within the interact radius. A dish whose customer left
(or was served by the player) is re-assigned to another waiting customer of that station, else carried back to the
station. Runners and cashiers pass through each other and the player. Homes: runners along the right wall below the
register, cashiers in front of it. Chef n works station n (menu order) once unlocked; chefs are drawn behind the
counter and are not walkers. Staff are not saved; the venue keeps hire counts and per-role upgrade levels and respawns
them on every visit.

### 4.5 Cashier
```
Idle --table Dirty--> ToTable -> Settling(settleTicks; moves CashStack to the register pile) -> table Clean -> Idle
```
The **register pile** near the counter accumulates staff-collected cash; it is auto-banked (added to Cash) every tick
when a Cashier is hired — design choice so the player is not forced to walk to the register late game. (Player-collected
table cash is banked immediately with the magnet effect.)

### 4.6 Owner and pads (PRD v2: no player character)
The owner cooks inside the truck: each tick it keeps the station it is cooking at until the dish in the pan is done,
then moves to the unlocked, non-chef station with the most open orders (demand) and a free output slot; with no demand
it stocks ahead until the output slots are full (`World.cook`, `state.ownerAt`). The player only issues commands:
`buyPad` (tap a pad: pays the whole price at once; a table waits until no customer stands on its tile), panel
purchases, and `flee` during a police warning. The first runner is free (`balance.startCrew`); a done runner pad is a
hire on top of it.
Police (`sim/systems/Police.ts`, PRD v2 §3): idle → warning (`warnSec`, FLEE! shown) → away (fled, `awaySec`) or busted
(fine = min(`fineShare` × wallet, `fineCapSec` × income), closed `bustedSec`) → idle with a seeded next raid. Raids
need the tutorial done and never hit a view-only venue. While closed: no arrivals, no cooking, no staff steps;
on closing every customer walks off and table cash is banked.
Invariants tested every tick: cooked = ready + carried by runners + served + wasted; cash dropped = collected + on tables.

### 4.7 AdFlow (rewarded)
```
Offer shown (modal/drawer) with RewardOffer{adButton, alternatives[]}
  adButton.enabled = sdk.adsAvailable && cooldownReady && capLeft && (tutorialDone || offer == Offline2x)
  click ad -> state AdBlocking -> sdk.requestAd('rewarded', {adStarted: mute+pause, adFinished: grant+toast, adError: note})
  click alternative -> spend gems / claim 1x / close, no ad
Midgame (VenueOpening / StarReview CONTINUE):
  if (sessionSec < 180 || !tutorialDone || now - lastRewardedEnd < 30 s) skip
  else requestAd('midgame', …) ; any adError -> continue
```
T23 implementation: `app/AdFlow.ts` (DOM-free, fake-port tests in `tests/adflow.test.ts`) owns the five placements —
`offer(p)` → `{visible, enabled, note: unavailable|wait|cap, waitMs, used, cap}`, `watch(p)` (one `AdRunner.run`
per reward; pays only on `ok`), `alternative(p)` (◆15 boost, ◆20 investor, ◆30 crate, CLAIM 1×), `declineInvestor()`.
Gates: no offer (except Offline 2×) until the tutorial is done and, in a first session, 120 s of play; boost ad only
while ≤ 10 min remain (timer note); investor hidden during its 600 s cooldown (T22) (badge `#hud-investor`, no countdown);
daily gems 5/day (`n/5`); crate ad every 2 h (timer note). An ad error (not `busy`) turns that placement's ad button
off with the inline note until a view showing it opens again (`retry`). Rewards are granted through the sim command
`grant` (boost / gems / cash, optional gem cost) so World state changes only through commands; offline 2× adds the
claim directly. `ui/AdButtons.ts rewardOffer()` renders every offer: one grid of equal columns, one class, so the ad
button and its alternatives are the same box, font and colour by construction. A reward toast (`#reward-toast`) and
an immediate save follow every payout.
T24: `AdFlow.canMidgame(sessionSec)` (tutorial done, ≥ 180 s of active play this session, ≥ 30 s wall clock after the
last rewarded ad, not visiting, ads available) and `midgame()`; main.ts asks it only from the Venue Opening / Star
Review CONTINUE, while the break is still open, and closes the break when the ad ends or errors (so the call log stays
`gameplayStop, requestAd:midgame, gameplayStart`). `CrazyGamesAdapter.setPlaying` only forwards changes, so
gameplayStart / gameplayStop always alternate (E27).

### 4.8 Venue transition
```
Stars == 5 && cash >= franchiseFee -> VENUES tab shows OPEN button
OPEN -> confirm -> save (royalty snapshot for current venue) -> VenueOpening modal (preview, happytime())
CONTINUE -> [midgame per 4.7] -> World.loadVenue(next, seedCash) -> save -> reportGameCompletedPercentage -> Playing
```
T17 implementation (`app/venueFlow.ts`, DOM-free): OPEN (VENUES tab, `5`) captures the save, snapshots
`autoIncomeAtLeave` of the venue left, sets `royaltyPerSec = 5% × Σ autoIncomeAtLeave` (paid by the World every tick
and from the save on load), sets cash to 0 and loads the next venue fresh (which adds its seed cash), then opens the
Venue Opening break (`ui/VenueOpening.ts`) and sends `happytime()`. The venue is loaded behind the modal so the card
can show it. Gems, cards, Golden Stars and Michelin are World/save-wide and carry over. VISIT shows a past venue with
`World.viewOnly` (only the owner walks: no customers, purchases, stars, rush or royalty; `execute` refuses);
`Progress.capture` writes nothing of the venues while visiting; RETURN (visit bar or the VENUES tab) reloads the
current venue from the save. `reportGameCompletedPercentage` = 20% × venues done + 4% × stars (boot, every star,
open; the adapter keeps it monotonic); `setGameContext({venue, stars, cashLog10})` at the same moments.

Cards (T19): `sim/cards.ts` is pure (seeded roll by the shown 70/25/5 weights then a uniform card of that rarity;
add = new / duplicate / overflow gems for a Lv5 duplicate; merge 1/2/3/4 duplicates; `cardPassives` sums the 12
effects into `World.state.perks`). The World reads perks where the formulas are: price `profitMult()` (Golden Stars
+ Franchise Mogul points, × Celebrity Chef), tip chance, patience (spawned customers), arrival rate, runner speed
and carry, cook time and instant cook (its own `cook` rng stream, drawn only when the card is owned, so a game
without cards keeps every stream). Offline uses Accountant Mia / Night Owl at boot. The wall clock lives in
`app/cardFlow.ts`: free crate every 4 h (`crates.freeReadyAt`, survives reloads), gem crate 30◆, ad crate timer
(offer in T23); the n-th crate's card comes from `save.seed` and `crates.opened`, so a reload cannot reroll it;
crates and merges save at once. CARDS tab (`ui/CardsPanel.ts`, key `3`) shows the reveal over the panel (tap or
CONTINUE skips it); the tab's dot marks a ready free crate.

Missions and gems (T20): `sim/missions.ts` (pure, event-driven: `trackProgress(save, drainedEvents, ctx)` with sim
seconds, rush, stars, venue, crates opened; claims pay once) and `sim/daily.ts` (`rollDaily` by the Clock's local date
string: a later date draws 3 missions of different kinds from date + save seed, resets the daily ad-gem count and
advances the login day; an earlier one does nothing). `app/dailyFlow.ts` rolls the day at boot and every 600 ticks,
grants the login reward (gems, a gift crate, boost minutes), feeds each frame's events (sim seconds, so breaks and
visits do not count) and claims. Gem purchases are World commands (`buyBoost` 15◆ → +5 min up to 15, only while
≤ 10 min remain; `buyMichelin`) in `sim/systems/Boost.ts`; boost ×2 joins `profitMult()` and the player's speed and
is excluded from the staff-income window. UI: HUD MISSIONS button with a badge of claimable rewards (`ui/HudExtras.ts`,
also the ⚡2× timer pill), `ui/MissionsPanel.ts` (missions, calendar, achievements) and the BOOST tab (`4`,
`ui/BoostPanel.ts`: gem boost + Michelin; the rewarded button joins in T23). Stars pay `balance.gems.perStar`.

Localization (T21): `data/locales/en.ts` + `ko.ts` (same keys; English-only `<key>.one` plural forms, used when
`vars.n === 1`). Boot picks `pickLocale(save.settings.locale, sdk.locale)`: the saved setting, else `ko-*` → Korean,
anything else → English; missing keys fall back to English and dev/test builds log each once. The pause menu's
language button switches EN ⇄ KO live and saves it: static DOM text carries `data-i18n` / `data-i18n-aria` and
`ui/i18nDom.relabel()` re-translates it, panels rebuild on their next show, the HUD cache is invalidated and the
canvas static layer (OPEN SHOP sign) keys on the locale. Korean uses the system font (no custom font, so no subset
script) with `word-break: keep-all`; tabs are `nowrap`. `tests/i18n.test.ts` lints `ui/`, `app/` and `main.ts` for
player-visible literals.

## 5. Rendering
- v1.1 (D-007): the canvas fills the container at every aspect ratio (no letterbox). Logical px = world px; the shorter
  side spans `VIEW_SHORT` (640; portrait 576) logical px, capped so a tile is ≥ 50 (portrait 46) CSS px on phones. The
  HUD band and the dock float over the canvas; main.ts measures them into the camera insets, and the camera favours the
  counter row (Camera.idealY). Canvas backing store = CSS size × min(DPR, 2).
- 2.5D top-down: tiles 64 px logical, objects drawn with a vertical offset for height; sort dynamic objects by `y`.
- Layers: (1) static cache: floor, walls, counters, decor (offscreen canvas per venue, rebuilt on resize/DPR/context
  loss); (2) dynamic: tables, stations (with upgrade tier deco), cash stacks, agents, dishes; (3) FX: particles, magnet
  arcs, popups; (4) world labels: order bubbles, bottleneck hint, pad price. HUD and panels are DOM above the canvas.
- Interpolation: render position = lerp(prev, curr, alpha).
- Camera (T27): follows the player with a dead zone (x centred ±20%, y 44–68% of the view) and may scroll 112 logical px
  above the venue and 72 below it (backdrop bands), so the counter row clears the HUD's left block and the bottom rows
  clear the tab bar at the smallest sizes.
- Tooltips (T27, `ui/Tooltip.ts`): `data-tip-key` / `data-tip` elements explain themselves on hover (300 ms) or touch
  long-press (450 ms, shown while held); HUD cash, gems, $/s, stars and every card tile have one.
- Art (OPEN Q4 default, T26; D-008): characters, food icons, tables and stations come from a sprite atlas lit by a
  paint pass in a Web Worker (`ui/spritePaint*.ts`); the environment is painted offline (`scripts/art/`, WebP per venue,
  `ui/envArt.ts`) with the code-drawn art as fallback; UI is DOM/CSS.
  The atlas (`ui/atlas.ts`) is baked **at runtime** from the vector source art (`agentArt`, `menuArt`, `drawOwner`) at
  the backing-store scale into 1024² pages (shelf packing, walk/bob cycles quantized to 8 frames), so sprites map 1:1
  to device pixels at DPR 1 and 2 and add no download; a scale or stage-layout change drops the pages (D-005). Each
  venue has its own environment theme (`ui/venueEnv.ts`: floor, service lane, wall and windows, awning, counter, side
  edging, street edge, sign, table colours) in its PRD §3.2 palette. The title wordmark is `ui/wordmark.ts` (pause
  menu; covers in T29).

## 6. Input
- Keyboard: `KeyW/ArrowUp`, `KeyA/ArrowLeft`, `KeyS/ArrowDown`, `KeyD/ArrowRight` (event.code ⇒ AZERTY-safe),
  `Digit1..5` tabs, `KeyU` upgrades, `KeyP` pause, `KeyM` mute. No `Escape`.
- Mouse: press-and-drag anywhere on the canvas = move toward the pointer (relative vector from press point).
- Touch (shown when `device.type` is mobile/tablet, or on first real touch event): floating joystick spawns at touch
  point, radius 60 logical px, dead zone 10%.
- Output per tick: `MoveIntent {x, y}` normalized, magnitude ≤ 1, quantized to 1/1024 (`sim/input.ts`). Sampled once per
  tick in `main.ts`; recorded run-length in an `InputLog` (kept only with `?test=1`) for determinism tests.
- Keys win over a drag. Blur / hidden page drops held keys and drags. Arrows, Space and Tab are always
  `preventDefault`ed; pointerdown is not (an iframe must still take keyboard focus).
- (PRD v2: movement input is removed with the UI pass; the sim ignores MoveIntent.)

## 7. Save

- Key: `bistro_empire_save_v1`. Value: `JSON.stringify(SaveV1)` (schema in `DATA_SCHEMAS.md` §9).
- Load: `raw = adapter.getItem(key)` → parse → `migrate(obj)` (chain `v0→v1→…`) → `sanitize(obj)` (clamp numbers,
  drop unknown ids, fill defaults) → if anything fails, keep the raw string under `bistro_empire_save_backup` and start
  a new save (never crash).
- Save policy: every 15 s of Playing; immediately on pad unlock, hire, venue open, star earned, crate open, merge,
  claim, settings change; on `visibilitychange(hidden)` and `pagehide`. Coalesce: at most one write per second (the SDK
  also debounces).
- `lastSavedAt` and `autoIncomePerSec` are written on every save (used by offline calc).
- Never store derived values that can be recomputed (income/s for display, star progress) except the two above.
- Implementation (T09): `core/SaveManager.ts` (load/migrate/sanitize/backup, ≤ 1 write/s, 30 KB budget warning),
  `app/progress.ts` (`Progress.apply/capture` maps the save onto a fresh World and back; `Autosave` runs the policy:
  sim-time 15 s period so pauses and ads do not count, `request()` on `SAVE_EVENTS`/settings, `flushNow()` on
  pagehide/hidden). Lifetime counters are the saved base plus this session's World stats. A visit always restarts
  with an empty venue: customers, pans and uncollected table cash are not saved; tables come back from their pads.

## 8. SDK adapter contract

```ts
type SdkEnv = 'crazygames' | 'local' | 'disabled' | 'stub';
type AdKind = 'midgame' | 'rewarded';
type AdResult = { ok: true } | { ok: false; code: 'unfilled'|'adblock'|'adCooldown'|'adsDisabled'|'timeout'|'busy'|'other' };

interface CrazyGamesAdapter {
  init(flags: Flags): Promise<void>;          // never throws; 9 s timeout; picks real SDK only for crazygames/local
  readonly env: SdkEnv;
  readonly adsAvailable: boolean;             // env not disabled, not adblock, not offline-mode-midgame, last error not adsDisabled
  readonly adblock: boolean;
  readonly locale: string;                    // systemInfo.locale || navigator.language || 'en'
  readonly deviceType: 'desktop'|'tablet'|'mobile';
  readonly applicationType: 'web'|'google_play_store'|'apple_store'|'pwa';
  readonly isOfflineMode: boolean;
  readonly muteAudio: boolean;
  onMuteChange(fn: (muted: boolean) => void): void;

  loadingStart(): void; loadingStop(): void;
  setPlaying(on: boolean): void;              // idempotent gameplayStart/Stop
  happytime(): void;
  reportProgress(percent: number): void;      // reportGameCompletedPercentage, clamped 0..100, monotonic per session
  setContext(ctx: Record<string, string|number>): void;

  requestAd(kind: AdKind, hooks: { onStart(): void }): Promise<AdResult>;  // resolves exactly once; 60 s guard

  data: { getItem(k: string): string|null; setItem(k: string, v: string): void; removeItem(k: string): void };
  readonly calls: string[];                   // call log for tests (window.__be.sdk.calls)
}
```
Implementation: `src/sdk/CrazyGamesAdapter.ts`. Browser globals come in through an `AdapterHost` (SDK getter, storage,
timers) so the adapter runs in Node tests with fake SDKs and fake timers (`tests/adapter.test.ts`). SDK docs re-checked
2026-12-13: `disabled` env resolves `init()` after ~7 s (inside our 9 s guard); `adError` codes `unfilled`, `adblock`,
`adCooldown`, `adsDisabled`, `other` (unknown codes map to `other`); `SDK.data` is synchronous and throws
`dataModuleDisabled` when the portal toggle is off; `reportGameCompletedPercentage`, `setGameContext`, `isOfflineMode`
live on `SDK.game`.
Rules: every method wraps the SDK in try/catch; `data` uses `SDK.data` in `crazygames`/`local`, localStorage otherwise
(and as fallback when `SDK.data` throws `dataModuleDisabled`, logging a warning once). The stub honours the QA flags.

## 9. Determinism
- `World.tick(intent)` advances the sim; panel commands go through `World.execute(cmd)` between ticks (T10: panels
  pause the sim, so a command cannot wait for the next tick; `sim/commands.ts`). These are the only mutators. A replay
  applies the same commands at the same tick counts. Given `(seed, save, inputLog)`,
  `hash(state)` after N ticks is identical regardless of how frames were chunked.
- The Engine converts frame time to ticks; nothing in sim reads frame time.
- Floating point: allowed; all ops happen in the same order every tick. Determinism is guaranteed within a runtime,
  not across browsers (we never sync state across machines).

## 10. Performance plan
- Path cache per (venue layout version, from-cell, to-cell); invalidate on pad unlock.
- Spatial hash for interact radius queries.
- Object pools for particles, cash arcs, customers.
- Customer cap per venue (`balance.maxCustomers[venue]`), dish cap per counter slot.
- Bench script runs Venue 5 full staff + rush for 60 s of sim and reports ms/tick p50/p95.
