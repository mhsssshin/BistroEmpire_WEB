// T08: HUD next-goal line, onboarding arrow target, $/s meter, pause/mute controllers (no DOM).
import { test, eq, assert, deepEq } from './harness';
import { MuteSetting, PauseController, effectiveMute } from '../src/app/PauseController';
import type { Engine } from '../src/core/Engine';
import type { InputManager } from '../src/core/InputManager';
import { VENUE_1 } from '../src/data/venues';
import { setLocale } from '../src/data/locales';
import type { CrazyGamesAdapter } from '../src/sdk/CrazyGamesAdapter';
import { World } from '../src/sim/World';
import { RateMeter, arrowTarget, nextGoal, tutorialTip } from '../src/ui/guide';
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
  eq(nextGoal(w), 'Next: New table · $100', 'cheapest available pad after the tutorial');
  for (const g of seen) assert(!/NaN|undefined|\{/.test(g), `bad goal text ${g}`);
});

test('guide: the onboarding tooltip follows tutorial steps 1–4 and never shows once the tutorial is done', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  const first = tutorialTip(w)!;
  eq(first.step, 1); eq(first.total, 4);
  eq(first.text, 'Stand at the counter and cook your first dish');
  eq(first.hint, 'Drag anywhere or use the arrow keys to walk', 'the move hint only on step 1');
  const seen: Record<number, string> = {};
  for (let t = 0; t < 1800 && !w.state.tutorial.done; t++) {
    w.tick(firstLoopIntent(w));
    const tip = tutorialTip(w);
    if (!tip) continue;
    seen[tip.step] = tip.text;
    eq(tip.hint, tip.step === 1 ? 'Drag anywhere or use the arrow keys to walk' : '', `hint on step ${tip.step}`);
    if (tip.step === 4) { eq(tip.text, 'Step on the green pad to unlock a new table or staff'); }
  }
  deepEq(Object.keys(seen).sort(), ['1', '2', '3', '4'], 'every step shows its own line');
  eq(seen[2], 'Bring the finished dish to the customer table');
  eq(seen[3], 'Step on the coins on the table to collect them');
  eq(tutorialTip(w), null, 'gone once tutorial.done');
  // Korean wording (EN/KO parity is checked in i18n.test.ts)
  setLocale('ko');
  const w2 = new World(1); w2.loadVenue(VENUE_1);
  eq(tutorialTip(w2)!.text, '조리대 앞에 서서 첫 요리를 만드세요');
  setLocale('en');
});

test('guide: a skipped or finished tutorial and a view-only venue show no tooltip', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  w.execute({ kind: 'skipTutorial' });
  eq(w.state.tutorial.done, true);
  eq(tutorialTip(w), null);
  const w3 = new World(2); w3.loadVenue(VENUE_1);
  w3.viewOnly = true;
  eq(tutorialTip(w3), null, 'no tip while visiting a past venue');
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
