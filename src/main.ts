// Bistro Empire — boot sequence (ARCHITECTURE §3). Lands on Venue 1; later cards add offline earnings, locale,
// assets and the app state machine between "Engine.start" and "gameplayStart".
import './style.css';
import { AdRunner } from './app/AdRunner';
import { FakeClock, SystemClock } from './core/Clock';
import { Engine, bindLifecycle } from './core/Engine';
import { SaveManager } from './core/SaveManager';
import { Stage } from './core/Stage';
import { parseFlags } from './debug/flags';
import { installHooks, type AppRefs } from './debug/hooks';
import { CrazyGamesAdapter, browserHost } from './sdk/CrazyGamesAdapter';
import { World } from './sim/World';
import { Blocker } from './ui/Blocker';
import { VENUE_1 } from './data/venues';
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
  world.loadVenue(VENUE_1);                                // T17: current venue from the save
  const renderer = new Renderer(stage);
  let renderTime = 0;
  const engine = new Engine(
    { raf: (cb) => requestAnimationFrame(cb), now: () => performance.now() },
    {
      beforeFrame: () => { stage.check(); },
      tick: () => world.tick(),
      render: (_alpha, dt) => { renderTime += dt; renderer.render(world, renderTime, CLEAR); },
    },
    flags.manual,
  );
  const ads = new AdRunner(sdk, engine, new Blocker($('blocker')));
  Object.assign(app, { clock, saves, save, world, engine, ads, renderer });
  bindLifecycle(engine, window, document);
  // Persist on the way out (full autosave policy: T09). Never write before the first read (AGENTS §5.8).
  const persist = () => { saves.save(save, true); };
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
