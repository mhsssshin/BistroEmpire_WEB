// Bistro Empire — boot sequence (ARCHITECTURE §3). Lands on Venue 1; later cards add offline earnings, locale,
// assets and the app state machine between "Engine.start" and "gameplayStart".
import './ui/font.css';
import { loadEnv } from './ui/envArt';
import { loadSprites3d } from './ui/sprites3d';
import './style.css';
import { AdRunner } from './app/AdRunner';
import { AdFlow, type Placement, type Reward } from './app/AdFlow';
import { InvestorModal } from './ui/InvestorModal';
import { formatCash } from './ui/format';
import { MuteSetting, PauseController } from './app/PauseController';
import { Autosave, Progress, SAVE_EVENTS } from './app/progress';
import { FakeClock, SystemClock } from './core/Clock';
import { Engine, bindLifecycle } from './core/Engine';
import { InputManager } from './core/InputManager';
import { SaveManager } from './core/SaveManager';
import { Stage } from './core/Stage';
import { parseFlags } from './debug/flags';
import { installHooks, type AppRefs } from './debug/hooks';
import { CrazyGamesAdapter, browserHost } from './sdk/CrazyGamesAdapter';
import { InputLog } from './sim/input';
import { World } from './sim/World';
import { Blocker } from './ui/Blocker';
import { getLocale, pickLocale, setLocale, setMissingHandler, t } from './data/locales';
import { relabel, tText } from './ui/i18nDom';
import { RateMeter, nextGoal, tutorialTip } from './ui/guide';
import { StarReview, StarToast } from './ui/StarReview';
import { VenuesPanel } from './ui/VenuesPanel';
import { VenueOpening } from './ui/VenueOpening';
import { OfflineModal } from './ui/OfflineModal';
import { awayText, upgradesReady } from './ui/offlineModel';
import { computeOffline } from './sim/offline';
import { cardPassives } from './sim/cards';
import { MissionsPanel } from './ui/MissionsPanel';
import { BoostPanel } from './ui/BoostPanel';
import { Tooltip } from './ui/Tooltip';
import { HudExtras } from './ui/HudExtras';
import { loginRewardText, missionsModel } from './ui/missionsModel';
import { claimAch, claimDaily, claimable, feedProgress, startDay } from './app/dailyFlow';
import { canGrantBoost, michelinCost } from './sim/systems/Boost';
import { balance } from './data/balance';
import { CardsPanel } from './ui/CardsPanel';
import { cardsModel } from './ui/cardsModel';
import { freeCrateReady, merge, openCrate, type CrateSource } from './app/cardFlow';
import { completedPercent, gameContext, openNextVenue, returnHome, venueRows, visitVenue } from './app/venueFlow';
import { starGoalLine, starReviewModel } from './ui/starsModel';
import type { SimEvent } from './sim/events';
import { Hud } from './ui/Hud';
import { GuideTip } from './ui/GuideTip';
import { Joystick } from './ui/Joystick';
import { PauseMenu } from './ui/PauseMenu';
import { UpgradesPanel } from './ui/UpgradesPanel';
import { StaffPanel } from './ui/StaffPanel';
import { staffModel } from './ui/staffModel';
import { TabBar, type TabId } from './ui/TabBar';
import { RushBanner } from './ui/RushBanner';
import { AudioManager } from './core/AudioManager';
import { bindAudio, createAudioContext, playEvents } from './app/audioWiring';
import { hintTab } from './sim/systems/Bottleneck';
import { upgradesModel } from './ui/upgradesModel';
import { Renderer } from './ui/Renderer';
import { BootLoader } from './ui/Loader';

const CLEAR = '#120d0a';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}

async function boot(): Promise<void> {
  const t0 = performance.now();
  const loader = new BootLoader();                       // 5% already climbing from index.html (inline timer, 0 ms)
  const flags = parseFlags(location.search);
  const stage = new Stage($('root'), $('frame'), $<HTMLCanvasElement>('stage'));
  stage.begin(CLEAR);
  const sdk = new CrazyGamesAdapter(browserHost());
  const app: AppRefs = { flags, sdk, phase: 'init', bootMs: null, readyAt: null };
  if (flags.test) installHooks(app);

  await sdk.init(flags);                                   // real SDK on crazygames/local, stub otherwise; 9 s guard
  sdk.loadingStart();
  app.phase = 'loading';
  const clock = flags.clock !== null ? new FakeClock(flags.clock) : new SystemClock();
  const saves = new SaveManager(sdk.data, clock, (...a) => console.warn(...a));
  const { save } = saves.load(flags.seed ?? undefined);   // migrate + sanitize; fresh save if none/corrupt
  // language (T21): the saved setting, else the SDK's systemInfo.locale; English fallback. Dev/test log missing keys once.
  if (import.meta.env.DEV || flags.test) setMissingHandler((k, l) => console.warn(`[i18n] missing ${l} key: ${k}`));
  setLocale(pickLocale(save.settings.locale, sdk.locale));
  loader.set(55);                                          // save + locale loaded
  document.documentElement.lang = getLocale();
  // offline earnings since the last save (T18): pure, from the injected clock; read before any new write
  const cardPerks = cardPassives(save.cards);              // Accountant Mia / Night Owl (T19)
  const offline = computeOffline({ now: clock.now(), lastSavedAt: save.lastSavedAt,
    autoIncomePerSec: save.autoIncomePerSec, royaltyPerSec: save.royaltyPerSec,
    rateBonus: cardPerks.offlineRate, capBonusHours: cardPerks.offlineCapHours });
  const world = new World(flags.seed ?? save.seed);
  const progress = new Progress(save);
  progress.apply(world);                                   // wallet, tutorial, current venue (pads, levels, staff)
  const autosave = new Autosave(saves, () => progress.capture(world));
  const renderer = new Renderer(stage);
  const dev = sdk.deviceType;                              // mobile UI from the SDK, never touch detection (AGENTS §5.9)
  const input = new InputManager(window, $<HTMLCanvasElement>('stage'), dev === 'mobile' || dev === 'tablet',
    () => 1 / stage.cssPerLogical);
  const joystick = new Joystick($('hud'));
  let hudLayout = -1, hudFrames = 0;                                       // camera insets re-measured when the stage is laid out again
  // Input log for replay/determinism checks; only kept in test mode so a long session never grows memory.
  const inputLog = flags.test ? new InputLog() : null;
  let renderTime = 0, activeTicks = 0;
  let firstFrameDrawn = false;                             // hides the first-paint loader once the stage has drawn
  /** Test mode only (E28): script + render ms of each frame (HUD, panels, audio, canvas). */
  const frameLog: number[] | null = flags.test ? [] : null;
  // First session only (no tutorial done in the loaded save): no rewarded offers in its first 120 s (AGENTS §5.4).
  const firstSession = !save.tutorial.done;
  const engine = new Engine(
    { raf: (cb) => requestAnimationFrame(cb), now: () => performance.now() },
    {
      beforeFrame: () => { stage.check(); },
      tick: () => {
        activeTicks++;
        const intent = input.intent();                     // sampled per tick: same intent for every tick of a frame
        inputLog?.push(world.tickCount, intent);
        world.tick(intent);
      },
      render: (alpha, dt) => {
        const r0 = frameLog ? performance.now() : 0;
        renderTime += dt;
        rate.sample(world.tickCount, world.state.stats.cashCollected);
        hud.update({ cash: world.state.cash, gems: world.state.gems, perSec: rate.perSec, stars: world.state.venue?.stars ?? 0,
          starGoal: world.state.tutorial.done && !world.viewOnly ? starGoalLine(world) : '',
          goal: world.viewOnly ? '' : nextGoal(world),
          muted: mute.muted, muteLocked: mute.locked });
        const events = world.drainEvents();
        // missions / achievements (T20): sim seconds since the last frame, so breaks and visits do not count
        feedProgress(save, world, events, (world.tickCount - fedTick) / 60, cratesOpened);
        if (Math.floor(world.tickCount / 600) !== Math.floor(fedTick / 600)) rollDay();   // local midnight while playing
        fedTick = world.tickCount; cratesOpened = 0;
        if (events.some((e) => SAVE_EVENTS.has(e.type))) autosave.request();   // progress saved at once
        autosave.pump(world.tickCount);                    // + every 15 s of play; ≤ 1 write/s
        renderer.consume(events, world);                   // juice
        playEvents(audio, events, sfxState);               // SFX
        onStars(events);
        if (world.venueDef) audio.setMood(world.venueDef.id);
        audio.setRush(world.state.rush.kind !== null);
        audio.update();                                    // BGM scheduler
        refreshPanels();
        rushBanner.update(world);
        if (pendingLogin && (world.state.tutorial.done || world.state.tutorial.skipped) && !starToast.busy) { starToast.show(pendingLogin, 4000); pendingLogin = ''; }
        renderer.render(world, alpha, renderTime, CLEAR, dt);
        joystick.update(input.joystick, stage.cssPerLogical, stage.offsetX, stage.offsetY);
        guideTip.update(world.viewOnly ? null : tutorialTip(world));
        tabs.setVisible(world.state.tutorial.done || world.state.tutorial.skipped || world.viewOnly);
        if (hudLayout !== stage.layoutVersion || ++hudFrames % 15 === 0) { hudLayout = stage.layoutVersion; measureHud(); }
        if (frameLog) { frameLog.push(performance.now() - r0); if (frameLog.length > 4000) frameLog.splice(0, 2000); }
        if (!firstFrameDrawn) { firstFrameDrawn = true; loader.done(); }   // 100%: the venue is on the canvas now
      },
    },
    flags.manual,
  );
  // Audio (T14): synth SFX + BGM; effective mute = SDK mute || user mute || ad playing (adStarted → end).
  const audio = new AudioManager(createAudioContext);
  audio.setUserMute(save.settings.userMute);
  const ads = new AdRunner(sdk, engine, new Blocker($('blocker')), audio);
  // Rewarded placements (T23, PRD v1.1 §4.1): offers, gates and rewards; the runner owns spinner/pause/mute.
  const flow = new AdFlow({ get adsAvailable() { return sdk.adsAvailable; }, run: (k) => ads.run(k) }, clock, save, world,
    () => Math.max(rate.perSec, world.autoIncomePerSec()), () => (firstSession ? activeTicks / 60 : null));
  /** Reward toast + save at once; a failed ad leaves the inline note on the offer (refreshPanels). */
  function rewarded(r: Reward | null): void {
    if (r) {
      const text = r.cash !== undefined ? t('reward.cash', { v: formatCash(r.cash) }) : r.gems !== undefined ? t('reward.gems', { n: r.gems })
        : r.boostSec !== undefined ? t('reward.boost') : '';
      if (text) rewardToast.show(text, 2500);
      if (r.crate) { cratesOpened++; cardsPanel.showReveal(r.crate); }
      autosave.flushNow();
    }
    refreshPanels();
  }
  function watch(p: Placement, after: (r: Reward | null) => void = rewarded): void {
    void flow.watch(p).then(after);
    refreshPanels();
  }
  // HUD, mute and pause (T08). The setting is saved and obeys the SDK mute.
  const mute = new MuteSetting(sdk, () => save.settings.userMute,
    (v) => { save.settings.userMute = v; audio.setUserMute(v); autosave.request(); });
  const sfxState = { drain: 0 };
  const rate = new RateMeter();
  let pause: PauseController | null = null;
  const pauseMenu = new PauseMenu($('modals'), {
    onResume: () => pause?.close(),
    onMute: () => { mute.toggle(); pauseMenu.setMute(mute.muted, mute.locked); },
    onLang: () => {                                        // EN ⇄ KO, saved; no reload (static text re-translated)
      const next = getLocale() === 'ko' ? 'en' : 'ko';
      save.settings.locale = next;
      setLocale(next);
      relabel();
      hud.invalidate();
      guideTip.invalidate();
      measureHud();
      pauseMenu.setLang(next);
      document.documentElement.lang = next;
      pauseMenu.setMute(mute.muted, mute.locked);
      autosave.flushNow();
    },
  });
  // Panels (T10 UPGRADES, T11 STAFF): tabs / 1 2 U. One break for all panels: switching tabs keeps the game paused;
  // opening any panel ends the onboarding arrows.
  let panel: PauseController | null = null;
  let current: TabId = 'upgrades';
  const run = (cmd: Parameters<typeof world.execute>[0]) => { if (world.execute(cmd).ok) autosave.request(); refreshPanels(); };
  const upgrades = new UpgradesPanel($('panels'), {
    onBuy: (station, mode) => run({ kind: 'buyStation', station, mode }), onClose: () => panel?.close(),
  });
  const staffPanel = new StaffPanel($('panels'), {
    onHire: (role) => run({ kind: 'hireStaff', role }),
    onUpgrade: (role, stat) => run({ kind: 'upgradeStaff', role, stat }),
    onClose: () => panel?.close(),
  });
  // VENUES (T17): open the next venue (Venue Opening break + happytime), visit past venues view-only, return.
  const venuesPanel = new VenuesPanel($('panels'), {
    onOpen: () => {
      panel?.close();
      const next = openNextVenue(world, progress, save);
      if (!next) return;
      autosave.request();
      opening.set(next, world.state.gems, world.state.goldenStars, world.state.royaltyPerSec);
      openingCtl.open();
      sdk.happytime();                                     // only when a new venue opens (AGENTS §5.13)
      reportProgress();
    },
    onVisit: (id) => { panel?.close(); visitVenue(world, progress, save, id); },
    onReturn: () => { panel?.close(); returnHome(world, save); },
    onClose: () => panel?.close(),
  });
  // CARDS (T19): free crate on the wall clock, gem crate, merges; perks follow the collection; saved at once.
  const cardsPanel = new CardsPanel($('panels'), {
    onFree: () => crate('free'), onGem: () => rewarded(flow.alternative('crate')), onAd: () => watch('crate'),
    onMerge: (id) => { if (merge(save, world, id)) autosave.flushNow(); refreshPanels(); },
    onClose: () => panel?.close(),
  });
  function crate(source: CrateSource): void {
    const o = openCrate(save, world, clock.now(), source);
    if (!o) return;
    cratesOpened++;
    autosave.flushNow();
    cardsPanel.showReveal(o);
    refreshPanels();
  }
  // MISSIONS (T20, HUD badge) and BOOST (tab 4): gem claims, the gem boost and Michelin are saved at once.
  let cratesOpened = 0, fedTick = 0;
  const missionsPanel = new MissionsPanel($('panels'), {
    onClaim: (i) => { if (claimDaily(save, world, i)) autosave.flushNow(); refreshPanels(); },
    onClaimAch: (id) => { if (claimAch(save, world, id)) autosave.flushNow(); refreshPanels(); },
    onClose: () => panel?.close(),
  });
  const boostPanel = new BoostPanel($('panels'), {
    onBoost: () => rewarded(flow.alternative('boost')),
    onBoostAd: () => watch('boost'),
    onGemsAd: () => watch('dailyGems'),
    onMissions: () => openTab('missions'),
    onMichelin: () => { if (world.execute({ kind: 'buyMichelin' }).ok) { autosave.flushNow(); reportProgress(); } refreshPanels(); },
    onClose: () => panel?.close(),
  });
  const boostView = () => ({ remainingSec: world.state.boostTicks / 60, canGrant: canGrantBoost(world.state), gemCost: balance.boost.gemCost,
    michelin: world.state.michelinLevel, michelinMax: balance.michelin.costs.length, michelinCost: michelinCost(world.state.michelinLevel),
    gems: world.state.gems, adBoost: flow.offer('boost'), adGems: flow.offer('dailyGems'), gemsAmount: balance.dailyGems.amount });
  /**
   * CONTINUE of the Venue Opening / Star Review (T24): the only midgame moments (AGENTS §5.5). The ad runs while the
   * break is still open (no gameplayStart before it), then the break closes; an error or a skipped ad closes at once.
   */
  function continueBreak(ctl: PauseController): void {
    if (!ctl.isOpen || ads.blocking) return;
    void flow.midgame(activeTicks / 60).then(() => ctl.close());
  }
  function rollDay(): void {
    const g = startDay(save, world, clock.today(), clock.now());
    if (!g) return;
    autosave.request();
    const got = loginRewardText(g.day.day) + (g.crate ? ` (${t(g.crate.card.nameKey)})` : '');
    const text = t('login.toast', { n: g.day.day, v: got });
    // first session: one instruction at a time — the login gift waits until the tutorial is over
    pendingLogin = text;   // shown by the frame loop once the tutorial is over and no other toast is up
  }
  let pendingLogin = '';
  /** v1.1: banners and toasts stack in one lane under the HUD band, so two of them never overlap each other. */
  const toastLane = el('div', 'toast-lane', $('hud'));
  const opening = new VenueOpening($('modals'), () => continueBreak(openingCtl));
  const openingCtl = new PauseController(engine, sdk, input, opening, () => ads.blocking, 'opening', () => false);
  const visitBar = el('div', 'visit-bar hidden', toastLane);
  visitBar.id = 'visit-bar';
  const visitText = el('span', '', visitBar);
  const visitBtn = el('button', 'btn btn-primary', visitBar);
  tText(visitBtn, 'venues.return');
  visitBtn.addEventListener('click', () => returnHome(world, save));
  visitBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  function reportProgress(): void {
    sdk.reportProgress(completedPercent(world, save));
    sdk.setContext(gameContext(world, save));
  }
  const panels = [upgrades, staffPanel, cardsPanel, boostPanel, venuesPanel, missionsPanel];
  const host = {
    get open() { return panels.some((x) => x.open); },
    show() { ({ upgrades, staff: staffPanel, cards: cardsPanel, boost: boostPanel, venues: venuesPanel, missions: missionsPanel })[current].show(); },
    hide() { for (const x of panels) x.hide(); },
    setMute() {},
  };
  function refreshPanels(): void {
    if (upgrades.open) upgrades.update(upgradesModel(world), world.state.cash);
    if (staffPanel.open) staffPanel.update(staffModel(world), world.state.cash);
    if (venuesPanel.open) venuesPanel.update(venueRows(world, save), world.state.cash);
    if (missionsPanel.open) missionsPanel.update(missionsModel(save, world.venueDef?.priceMult ?? 1), world.state.gems);
    if (boostPanel.open) boostPanel.update(boostView());
    hudExtras.update(claimable(save, world), world.state.boostTicks / 60, flow.offer('investor').visible && !investorModal.open);
    if (cardsPanel.open) cardsPanel.update(cardsModel(save, world.state.gems, clock.now()), world.state.gems, flow.offer('crate'));
    if (investorModal.open) investorModal.set(investorView());
    const visiting = world.viewOnly ? t('visit.bar', { name: t(world.venueDef?.nameKey ?? '') }) : '';
    if (visitText.textContent !== visiting) { visitText.textContent = visiting; visitBar.classList.toggle('hidden', !visiting); }
    if (!world.state.tutorial.done) return;
    tabs.setHint(world.state.hint ? hintTab(world.state.hint.kind) : null);
    tabs.setDot('upgrades', upgradesModel(world).some((r) => r.buy.x1.count > 0));
    tabs.setDot('staff', staffModel(world).some((r) => r.hire.ok || r.upgrades.some((u) => u.plan.ok)));
    tabs.setDot('cards', freeCrateReady(save, clock.now()));
  }
  function openTab(id: TabId): void {
    if (host.open && current === id) { panel?.close(); return; }
    flow.retry();                                          // a view opening again may try a failed ad once more
    if (host.open) { host.hide(); current = id; host.show(); refreshPanels(); return; }
    current = id;
    panel?.open();
  }
  pause = new PauseController(engine, sdk, input, pauseMenu, () => ads.blocking, 'pause', () => host.open || review.open || opening.open || offlineModal.open || investorModal.open);
  panel = new PauseController(engine, sdk, input, host, () => ads.blocking, 'panel', () => pauseMenu.open || review.open || opening.open || offlineModal.open || investorModal.open,
    () => { world.execute({ kind: 'skipTutorial' }); refreshPanels(); });
  const tabs = new TabBar($('hud'), openTab);
  // Stars (T16): star 1 is a toast; stars 2–5 open the Star Review (a break) as soon as no other break is open.
  const starToast = new StarToast(toastLane);
  let pendingStar = 0;
  const review = new StarReview($('modals'), () => continueBreak(reviewCtl));
  const reviewCtl = new PauseController(engine, sdk, input, review, () => ads.blocking, 'review',
    () => host.open || pauseMenu.open || opening.open || offlineModal.open || investorModal.open);
  function onStars(events: readonly SimEvent[]): void {
    for (const e of events) {
      if (e.type !== 'StarEarned') continue;
      if (e.star >= 2) pendingStar = e.star; else starToast.show(t('star.toast', { n: e.star }));
      reportProgress();
    }
    if (pendingStar && !review.open && !host.open && !pauseMenu.open && !opening.open && !offlineModal.open && !investorModal.open && !ads.blocking) {
      review.set(starReviewModel(world, pendingStar, rate.perSec));
      reviewCtl.open();
      pendingStar = 0;
    }
  }
  // Offline return (T18): a break with CLAIM 1× / Ad · CLAIM 2× (reward only on adFinished); the claim is saved at once.
  const offlineModal = new OfflineModal($('modals'), {
    onClaim: () => claimOffline(flow.alternative('offline')),
    onClaim2x: () => {
      offlineModal.setBusy(true);
      void flow.watch('offline').then((r) => { if (r) claimOffline(r); else offlineModal.adUnavailable(); });
    },
  });
  const offlineCtl = new PauseController(engine, sdk, input, offlineModal, () => ads.blocking, 'offline', () => false);
  function claimOffline(r: Reward | null): void {
    if (!offlineModal.open || !r) return;
    offlineCtl.close();
    rewarded(r);
  }
  // Cash Investor (T23, OPEN Q3 default): HUD badge when ready → a paused modal with Ad / ◆20 / No thanks.
  const investorModal = new InvestorModal($('modals'), {
    onAd: () => watch('investor', (r) => { if (r) investorCtl.close(); rewarded(r); }),
    onGems: () => { const r = flow.alternative('investor'); if (r) investorCtl.close(); rewarded(r); },
    onNo: () => { flow.declineInvestor(); investorCtl.close(); autosave.request(); refreshPanels(); },
  });
  const investorView = () => ({ amount: flow.investorAmount(), gemCost: balance.investor.gemCost, gems: world.state.gems,
    ad: flow.offer('investor') });
  const investorCtl = new PauseController(engine, sdk, input, investorModal, () => ads.blocking, 'investor',
    () => host.open || pauseMenu.open || review.open || opening.open || offlineModal.open);
  function openInvestor(): void {
    if (!flow.offer('investor').visible) return;
    flow.retry('investor');
    investorModal.set(investorView());
    investorCtl.open();
  }
  const hud = new Hud($('hud'), { onPause: () => pause?.open(), onMute: () => mute.toggle() });
  const guideTip = new GuideTip(hud.obj);
  const cashIcon = hud.root.querySelector('.hud-cash .hud-icon') as HTMLElement;
  renderer.cashTarget = () => {
    const r = cashIcon.getBoundingClientRect();
    if (!r.width) return null;                                // HUD hidden behind a panel/modal
    return { x: (r.left + r.width / 2) / stage.cssPerLogical, y: (r.top + r.height / 2) / stage.cssPerLogical };
  };
  /**
   * v1.1: the HUD band (top) and the dock (bottom) float over the full-viewport canvas. Their heights become the
   * camera insets (logical px) so the counter row scrolls clear of the HUD, and --hud-bottom places toasts under it.
   */
  const uiLayer = $('ui');
  function measureHud(): void {
    const top = hud.root.getBoundingClientRect(), dock = tabs.el.getBoundingClientRect();
    const k = stage.cssPerLogical;
    const hudBottom = Math.max(top.top, ...[...hud.root.children].map((c) => c.getBoundingClientRect().bottom));
    uiLayer.style.setProperty('--hud-bottom', `${Math.round(hudBottom)}px`);
    renderer.camera.setInsets((hudBottom + 4) / k, (stage.cssH - dock.top + 4) / k);
  }
  const tooltip = new Tooltip($('hud').parentElement ?? document.body);   // inherits --ui-scale
  const hudExtras = new HudExtras($('hud'), () => openTab('missions'), openInvestor);
  const rewardToast = new StarToast(toastLane, 'reward-toast');
  const rushBanner = new RushBanner(toastLane);
  // P = pause, M = mute (event.code, PRD §2.3). No Escape binding.
  addEventListener('keydown', (e) => {
    if (e.repeat || ads.blocking) return;
    if (e.code === 'KeyP') { pause?.toggle(); pauseMenu.setMute(mute.muted, mute.locked); }
    else if (e.code === 'KeyU' || e.code === 'Digit1') openTab('upgrades');
    else if (e.code === 'Digit2') openTab('staff');
    else if (e.code === 'Digit3') openTab('cards');
    else if (e.code === 'Digit4') openTab('boost');
    else if (e.code === 'Digit5') openTab('venues');
    else if (e.code === 'KeyM') { mute.toggle(); pauseMenu.setMute(mute.muted, mute.locked); }
  });
  pauseMenu.setMute(mute.muted, mute.locked);
  bindAudio(audio, sdk, window, document, () => pauseMenu.setMute(mute.muted, mute.locked));
  Object.assign(app, { audio, clock, saves, save, world, engine, ads, renderer, input, inputLog, pause, mute, autosave, panel, review: reviewCtl, opening: openingCtl, progress,
    offline: offlineCtl, offlineAmount: offline.amount, flow, investor: investorCtl, frameLog, tooltip });
  // Held keys and drags are dropped when the page is suspended so nothing walks on by itself after refocus.
  bindLifecycle(engine, window, document, (suspended) => { if (suspended) input.reset(); });
  // Persist on the way out. Never write before the first read (AGENTS §5.8): load() ran above.
  const persist = () => { autosave.flushNow(); };
  addEventListener('pagehide', persist);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persist(); });

  // the display font is inlined (data URL): wait for it (bounded) so the first canvas labels use it, not a fallback
  try { await Promise.race([document.fonts.load('20px "BEJua"'), new Promise((r) => setTimeout(r, 400))]); } catch { /* fallback font */ }
  // the current venue's painted art (D-008, an inlined chunk): bounded wait so the first frame is not the vector fallback
  const venueId = world.venueDef?.id;
  if (venueId) await Promise.race([Promise.all([loadEnv(venueId), loadSprites3d()]), new Promise((r) => setTimeout(r, 1500))]);
  loader.set(85);                                          // world, renderer and every UI layer are wired up
  engine.start();                                          // rendering starts; sim runs
  sdk.loadingStop();
  sdk.setPlaying(true);                                    // venue is interactive: 0 clicks to gameplay
  reportProgress();
  rollDay();                                               // daily missions + login reward (T20)
  if (offline.amount > 0) {                                // -> gameplayStop while open (ARCHITECTURE §3)
    flow.offline = offline.amount;
    offlineModal.set({ awayText: awayText(offline.awaySec), capped: offline.awaySec > offline.paidSec,
      capHours: Math.round(offline.paidSec / 3600), amount: offline.amount,
      ready: upgradesReady(world, world.state.cash + offline.amount), adOk: sdk.adsAvailable });
    offlineCtl.open();
  }
  app.phase = 'playing';
  app.readyAt = Math.round(performance.now());
  app.bootMs = Math.round(app.readyAt - t0);
}

boot().catch((e) => console.error('boot failed', e));
