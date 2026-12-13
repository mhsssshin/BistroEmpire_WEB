// Bistro Empire — boot sequence (ARCHITECTURE §3). Lands on Venue 1; later cards add offline earnings, locale,
// assets and the app state machine between "Engine.start" and "gameplayStart".
import './style.css';
import { AdRunner } from './app/AdRunner';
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
import { RateMeter, nextGoal } from './ui/guide';
import { Hud } from './ui/Hud';
import { Joystick } from './ui/Joystick';
import { PauseMenu } from './ui/PauseMenu';
import { TabBar, UpgradesPanel } from './ui/UpgradesPanel';
import { upgradesModel } from './ui/upgradesModel';
import { Renderer } from './ui/Renderer';

const CLEAR = '#120d0a';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function boot(): Promise<void> {
  const t0 = performance.now();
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
  const world = new World(flags.seed ?? save.seed);
  const progress = new Progress(save);
  progress.apply(world);                                   // wallet, tutorial, current venue (pads, levels, staff)
  const autosave = new Autosave(saves, () => progress.capture(world));
  const renderer = new Renderer(stage);
  const dev = sdk.deviceType;                              // mobile UI from the SDK, never touch detection (AGENTS §5.9)
  const input = new InputManager(window, $<HTMLCanvasElement>('stage'), dev === 'mobile' || dev === 'tablet');
  const joystick = new Joystick($('hud'));
  // Input log for replay/determinism checks; only kept in test mode so a long session never grows memory.
  const inputLog = flags.test ? new InputLog() : null;
  let renderTime = 0;
  const engine = new Engine(
    { raf: (cb) => requestAnimationFrame(cb), now: () => performance.now() },
    {
      beforeFrame: () => { stage.check(); },
      tick: () => {
        const intent = input.intent();                     // sampled per tick: same intent for every tick of a frame
        inputLog?.push(world.tickCount, intent);
        world.tick(intent);
      },
      render: (alpha, dt) => {
        renderTime += dt;
        rate.sample(world.tickCount, world.state.stats.cashCollected);
        hud.update({ cash: world.state.cash, gems: world.state.gems, perSec: rate.perSec, stars: 0, goal: nextGoal(world),
          muted: mute.muted, muteLocked: mute.locked });
        const events = world.drainEvents();
        if (events.some((e) => SAVE_EVENTS.has(e.type))) autosave.request();   // progress saved at once
        autosave.pump(world.tickCount);                    // + every 15 s of play; ≤ 1 write/s
        renderer.consume(events, world);                   // FX now; audio (T14) joins later
        if (upgrades.open) upgrades.update(upgradesModel(world), world.state.cash);
        tabs.setAffordable(world.state.tutorial.done ? upgradesModel(world).filter((r) => r.buy.x1.count > 0).length : 0);
        renderer.render(world, alpha, renderTime, CLEAR, dt);
        joystick.update(input.joystick, stage.cssW);
      },
    },
    flags.manual,
  );
  const ads = new AdRunner(sdk, engine, new Blocker($('blocker')));
  // HUD, mute and pause (T08). Audio itself arrives with T14; the setting is already saved and obeys the SDK mute.
  const mute = new MuteSetting(sdk, () => save.settings.userMute, (v) => { save.settings.userMute = v; autosave.request(); });
  const rate = new RateMeter();
  let pause: PauseController | null = null;
  const pauseMenu = new PauseMenu($('modals'), {
    onResume: () => pause?.close(),
    onMute: () => { mute.toggle(); pauseMenu.setMute(mute.muted, mute.locked); },
  });
  // UPGRADES panel (T10): tab / U. Opening it pauses the game like the pause menu and ends the onboarding arrows.
  let panel: PauseController | null = null;
  const upgrades = new UpgradesPanel($('panels'), {
    onBuy: (station, mode) => { if (world.execute({ kind: 'buyStation', station, mode }).ok) autosave.request(); },
    onClose: () => panel?.close(),
  });
  pause = new PauseController(engine, sdk, input, pauseMenu, () => ads.blocking, 'pause', () => upgrades.open);
  panel = new PauseController(engine, sdk, input, upgrades, () => ads.blocking, 'panel', () => pauseMenu.open,
    () => { world.execute({ kind: 'skipTutorial' }); upgrades.update(upgradesModel(world), world.state.cash); });
  const tabs = new TabBar($('hud'), () => panel?.open());
  const hud = new Hud($('hud'), { onPause: () => pause?.open(), onMute: () => mute.toggle() });
  // P = pause, M = mute (event.code, PRD §2.3). No Escape binding.
  addEventListener('keydown', (e) => {
    if (e.repeat || ads.blocking) return;
    if (e.code === 'KeyP') { pause?.toggle(); pauseMenu.setMute(mute.muted, mute.locked); }
    else if (e.code === 'KeyU' || e.code === 'Digit1') panel?.toggle();
    else if (e.code === 'KeyM') { mute.toggle(); pauseMenu.setMute(mute.muted, mute.locked); }
  });
  pauseMenu.setMute(mute.muted, mute.locked);
  Object.assign(app, { clock, saves, save, world, engine, ads, renderer, input, inputLog, pause, mute, autosave, panel });
  // Held keys and drags are dropped when the page is suspended so nothing walks on by itself after refocus.
  bindLifecycle(engine, window, document, (suspended) => { if (suspended) input.reset(); });
  // Persist on the way out. Never write before the first read (AGENTS §5.8): load() ran above.
  const persist = () => { autosave.flushNow(); };
  addEventListener('pagehide', persist);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persist(); });

  engine.start();                                          // rendering starts; sim runs
  sdk.loadingStop();
  sdk.setPlaying(true);                                    // venue is interactive: 0 clicks to gameplay
  app.phase = 'playing';
  app.readyAt = Math.round(performance.now());
  app.bootMs = Math.round(app.readyAt - t0);
}

boot().catch((e) => console.error('boot failed', e));
