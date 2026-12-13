// T08: HUD next-goal line, onboarding arrow target, $/s meter, pause/mute controllers (no DOM).
import { test, eq, assert } from './harness';
import { MuteSetting, PauseController, effectiveMute } from '../src/app/PauseController';
import type { Engine } from '../src/core/Engine';
import type { InputManager } from '../src/core/InputManager';
import { VENUE_1 } from '../src/data/venues';
import type { CrazyGamesAdapter } from '../src/sdk/CrazyGamesAdapter';
import { World } from '../src/sim/World';
import { RateMeter, arrowTarget, nextGoal } from '../src/ui/guide';
import { firstLoopIntent } from './bots/firstLoop';

test('guide: goal line and arrow follow the tutorial; after it, the cheapest available pad', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  eq(nextGoal(w), 'Cook at the grill');
  const a1 = arrowTarget(w)!;
  eq(a1.x, 4.5, 'arrow at the grill lane');
  const seen = new Set<string>();
  for (let t = 0; t < 1800 && !w.state.tutorial.done; t++) {
    w.tick(firstLoopIntent(w));
    seen.add(nextGoal(w));
    if (w.state.tutorial.step === 4) {
      const a = arrowTarget(w)!;
      eq(a.x, 8.5); eq(a.y, 6.5);
    }
  }
  for (const g of ['Cook at the grill', 'Serve the waiting customer', 'Collect the cash']) assert(seen.has(g), `missing goal "${g}"`);
  assert([...seen].some((g) => /^Next: New table · \$\d+/.test(g)), 'pad goal with remaining price');
  eq(arrowTarget(w), null, 'arrow gone after step 4');
  eq(nextGoal(w), 'Next: New table · $150', 'cheapest available pad after the tutorial');
  for (const g of seen) assert(!/NaN|undefined|\{/.test(g), `bad goal text ${g}`);
});

test('rate meter: cash per second over a sliding 30 s window; resets on a new world', () => {
  const r = new RateMeter(30, 60);
  eq(r.perSec, 0);
  for (let t = 0; t <= 60 * 60; t += 60) r.sample(t, t / 60 * 2);   // $2/s for a minute
  assert(Math.abs(r.perSec - 2) < 1e-9, `rate ${r.perSec}`);
  for (let t = 3660; t <= 3660 + 60 * 40; t += 60) r.sample(t, 120); // no income for 40 s
  eq(r.perSec, 0, 'window slid past the income');
  r.sample(10, 0);
  eq(r.perSec, 0, 'reset');
});

test('pause controller: pauses the engine, stops input and sends gameplayStop/Start; ignored during an ad', () => {
  const log: string[] = [];
  let paused = false;
  const engine = { setPaused: (_r: string, on: boolean) => { paused = on; } } as unknown as Engine;
  const sdk = { setPlaying: (on: boolean) => log.push(on ? 'start' : 'stop'), muteAudio: false } as unknown as CrazyGamesAdapter;
  const input = { active: true, reset: () => log.push('reset') } as unknown as InputManager;
  let open = false;
  const view = { get open() { return open; }, show: () => { open = true; }, hide: () => { open = false; }, setMute: () => {} };
  let ad = false;
  const pc = new PauseController(engine, sdk, input, view, () => ad);
  pc.toggle();
  eq(paused, true); eq(input.active, false); eq(log.join(), 'reset,stop');
  pc.open();
  eq(log.join(), 'reset,stop', 'second open is a no-op');
  pc.toggle();
  eq(paused, false); eq(input.active, true); eq(log.join(), 'reset,stop,start');
  ad = true;
  pc.open();
  eq(open, false, 'opened during an ad');
});

test('mute: effective mute = SDK OR player; the SDK mute cannot be overridden', () => {
  eq(effectiveMute(false, false), false); eq(effectiveMute(true, false), true);
  eq(effectiveMute(false, true), true); eq(effectiveMute(true, true), true);
  let user = false;
  const sdk = { muteAudio: false };
  const m = new MuteSetting(sdk as unknown as CrazyGamesAdapter, () => user, (v) => { user = v; });
  m.toggle(); eq(m.muted, true); eq(user, true);
  m.toggle(); eq(m.muted, false);
  sdk.muteAudio = true;
  eq(m.locked, true); eq(m.muted, true);
  m.toggle(); eq(user, false, 'toggle ignored while the SDK mutes');
});
