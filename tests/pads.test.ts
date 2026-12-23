// T08 → PRD v2 §2: build pads are tapped (the whole price at once; effects, requires, a table waiting for a clear
// tile) and the onboarding tutorial (one step: tap the $30 table).
import { test, eq, assert, deepEq } from './harness';
import { VENUE_1 } from '../src/data/venues';
import type { SimEvent } from '../src/sim/events';
import { padCost } from '../src/sim/systems/Pads';
import { freshTutorial, onTutorialEvent, skipTutorial } from '../src/sim/systems/Tutorial';
import { World } from '../src/sim/World';
import { firstLoopIntent } from './bots/firstLoop';

const pad = (id: string) => VENUE_1.layout.pads.find((p) => p.id === id)!;
function world(cash: number): World {
  const w = new World(1); w.loadVenue(VENUE_1);
  w.state.cash = cash;
  return w;
}
const tap = (w: World, id: string) => w.execute({ kind: 'buyPad', pad: id }).ok;

test('pads: venue 1 starts with seed cash; a tap needs the whole price and pays it at once', () => {
  const w = world(12);
  eq(padCost(pad('v1-pad-table-2'), VENUE_1), 30);
  eq(tap(w, 'v1-pad-table-2'), false, 'not enough cash: nothing happens');
  eq(w.state.cash, 12, 'no partial payment');
  eq(w.state.venue!.padPaid['v1-pad-table-2'], undefined);
  w.state.cash = 50;
  w.drainEvents();
  eq(tap(w, 'v1-pad-table-2'), true);
  const ev = w.drainEvents();
  eq(w.state.cash, 20, 'paid 30');
  deepEq(w.state.venue!.padsDone, ['v1-pad-table-2']);
  eq(w.state.venue!.padPaid['v1-pad-table-2'], undefined, 'paid record cleared');
  assert(ev.some((e) => e.type === 'PadPaid' && e.amount === 30), 'PadPaid event');
  assert(ev.some((e) => e.type === 'PadUnlocked' && e.pad === 'v1-pad-table-2'), 'PadUnlocked event');
  const p2 = pad('v1-pad-table-2');
  eq(w.state.venue!.tables.find((t) => t.id === 'v1-t2')!.unlocked, true);
  eq(w.grid!.walkable(p2.pos.x, p2.pos.y), false, 'table tile blocks');
  eq(tap(w, 'v1-pad-table-2'), false, 'a done pad cannot be bought twice');
  // requires: table-3 and chef pads are available now, table-4 not yet
  const avail = w.availablePads().map((p) => p.id);
  assert(avail.includes('v1-pad-table-3') && avail.includes('v1-pad-chef-1') && !avail.includes('v1-pad-table-4'), avail.join());
});

test('pads: a locked pad (requires unmet) takes no cash; station and hire effects apply', () => {
  const w = world(10000);
  eq(tap(w, 'v1-pad-table-3'), false);
  eq(w.state.cash, 10000, 'paid into an unavailable pad');
  eq(tap(w, 'no-such-pad'), false);
  const v = w.state.venue!;
  v.padsDone.push('v1-pad-table-2', 'v1-pad-chef-1');
  eq(tap(w, 'v1-pad-tacos'), true);
  eq(v.stationLevels['v1-tacos'], 1, 'tacos unlocked at level 1');
  v.padsDone.push('v1-pad-table-3', 'v1-pad-table-4');
  const before = v.hires.runner;
  eq(tap(w, 'v1-pad-runner-1'), true);
  eq(v.hires.runner, before + 1, 'runner hire added to the free starter runner');
  eq(w.state.staff.runners.length, v.hires.runner, 'walking runner spawned');
});

test('pads: a table never appears on a customer; a paid table completes once its tile is clear', () => {
  const w = world(100);
  const p2 = pad('v1-pad-table-2');
  for (let i = 0; i < 40; i++) w.tick();
  const c = w.state.customers[0]!;
  c.path = []; c.phase = 'waiting'; c.x = p2.pos.x + 0.5; c.y = p2.pos.y + 0.5; c.patience = 1e9;
  eq(tap(w, p2.id), true, 'the tap is accepted and paid');
  eq(w.state.cash, 70);
  eq(w.state.venue!.padsDone.includes(p2.id), false, 'table built on a customer');
  eq(w.state.venue!.padPaid[p2.id], 30, 'fully paid, waiting for its tile');
  eq(w.availablePads().some((p) => p.id === p2.id), true, 'still shown until it completes');
  eq(tap(w, p2.id), true, 'tapping again costs nothing more');
  eq(w.state.cash, 70);
  c.x = 14.5; c.y = 9.5;
  w.tick();
  eq(w.state.venue!.padsDone.includes(p2.id), true, 'completes when clear');
});

test('tutorial: one step — tap the $30 table; the arrow ends there, the first pad well within 25 s', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  const steps: number[] = [];
  let unlockT = -1;
  for (let t = 0; t < 3000 && unlockT < 0; t++) {
    w.tick(firstLoopIntent(w));
    const s = w.state.tutorial.step;
    if (steps[steps.length - 1] !== s) steps.push(s);
    if (w.state.venue!.padsDone.includes('v1-pad-table-2')) unlockT = t + 1;
  }
  if (steps[steps.length - 1] !== w.state.tutorial.step) steps.push(w.state.tutorial.step);
  deepEq(steps, [1, 2]);
  eq(w.state.tutorial.done, true); eq(w.state.tutorial.skipped, false);
  assert(unlockT > 0 && unlockT <= 25 * 60, `first pad at ${(unlockT / 60).toFixed(1)} s (target ≤ 25 s)`);
});

test('tutorial: skip on panel open; events that are not tutorial milestones never move it', () => {
  const t = freshTutorial();
  skipTutorial(t);
  eq(t.done && t.skipped, true);
  const u = freshTutorial();
  const ev = (e: SimEvent) => onTutorialEvent(u, e, VENUE_1);
  ev({ type: 'CustomerServed', id: 1, station: 'x' });
  ev({ type: 'CashCollected', table: 't', amount: 1, x: 0, y: 0 });
  ev({ type: 'PadUnlocked', pad: 'v1-pad-chef-1', effect: 'hire' });
  eq(u.done, false); eq(u.step, 1);
  ev({ type: 'PadUnlocked', pad: 'v1-pad-table-2', effect: 'unlock-table' });
  eq(u.done, true); eq(u.skipped, false);
});
