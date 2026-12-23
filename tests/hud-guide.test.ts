// T08 (+ PRD v2 tap tutorial): HUD next-goal line, onboarding arrow target, $/s meter, pause/mute controllers (no DOM).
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

test('guide: the goal line names the tutorial pad (then the cheapest pad) and the arrow points at it until it is tapped', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  const p2 = VENUE_1.layout.pads.find((p) => p.id === 'v1-pad-table-2')!;
  eq(nextGoal(w), 'Next: New table · $30');
  deepEq(arrowTarget(w), { x: p2.pos.x + 0.5, y: p2.pos.y + 0.5 }, 'arrow on the $30 table pad');
  for (let t = 0; t < 1800 && !w.state.tutorial.done; t++) {
    w.tick(firstLoopIntent(w));
    if (!w.state.tutorial.done) eq(arrowTarget(w)!.x, p2.pos.x + 0.5);
  }
  eq(w.state.tutorial.done, true, 'the tutorial ends with the first tap');
  eq(arrowTarget(w), null, 'arrow gone after the tutorial');
  assert(/^Next: .+ · \$\d+/.test(nextGoal(w)), `cheapest available pad after the tutorial: ${nextGoal(w)}`);
  assert(!/NaN|undefined|\{/.test(nextGoal(w)), `bad goal text ${nextGoal(w)}`);
});

test('guide: the onboarding tooltip says to tap the pad (crew works by itself) and never shows once the tutorial is done', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  const first = tutorialTip(w)!;
  eq(first.step, 1); eq(first.total, 1);
  eq(first.text, 'Tap the glowing pad to add a picnic table');
  eq(first.hint, 'Your crew cooks and serves by itself — you spend the cash');
  for (let t = 0; t < 1800 && !w.state.tutorial.done; t++) w.tick(firstLoopIntent(w));
  eq(tutorialTip(w), null, 'gone once tutorial.done');
  // Korean wording (EN/KO parity is checked in i18n.test.ts)
  setLocale('ko');
  const w2 = new World(1); w2.loadVenue(VENUE_1);
  eq(tutorialTip(w2)!.text, '반짝이는 패드를 탭해서 피크닉 테이블을 놓으세요');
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
