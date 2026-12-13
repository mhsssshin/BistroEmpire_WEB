// T08: build pads (drain, partial progress, effects, requires) and the onboarding tutorial.
import { test, eq, assert, deepEq } from './harness';
import { balance } from '../src/data/balance';
import { VENUE_1 } from '../src/data/venues';
import { fits } from '../src/sim/agents/Player';
import type { SimEvent } from '../src/sim/events';
import { drainAmount, padCost } from '../src/sim/systems/Pads';
import { freshTutorial, onTutorialEvent, skipTutorial } from '../src/sim/systems/Tutorial';
import { World } from '../src/sim/World';
import { firstLoopIntent } from './bots/firstLoop';

const pad = (id: string) => VENUE_1.layout.pads.find((p) => p.id === id)!;
function world(cash: number): World {
  const w = new World(1); w.loadVenue(VENUE_1);
  w.state.cash = cash;
  return w;
}
/** Hold the player on a tile centre for n ticks. */
function standOn(w: World, x: number, y: number, n: number): void {
  const p = w.state.player!;
  for (let i = 0; i < n; i++) { p.x = x + 0.5; p.y = y + 0.5; w.tick(); }
}

test('pads: venue 1 starts with seed cash; drain = price × padDrainPerSec per second, capped by the wallet', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  eq(w.state.cash, VENUE_1.seedCash);
  const p2 = pad('v1-pad-table-2');
  eq(drainAmount(p2, VENUE_1, 0, 100), (30 * balance.player.padDrainPerSec) / 60);
  eq(drainAmount(p2, VENUE_1, 29.9, 100) < 0.1 + 1e-9, true, 'never past the price');
  eq(drainAmount(p2, VENUE_1, 0, 0.05), 0.05, 'never more than the wallet');
  eq(padCost(p2, VENUE_1), 30);
});

test('pads: partial payment is kept when stepping off; completes later; table unlocks and blocks its tile', () => {
  const w = world(12);
  const p2 = pad('v1-pad-table-2');
  standOn(w, p2.pos.x, p2.pos.y, 120);
  eq(w.state.cash, 0, 'wallet emptied into the pad');
  eq(w.state.venue!.padPaid[p2.id], 12, 'partial progress');
  eq(w.state.venue!.padsDone.length, 0);
  standOn(w, 1, 4, 30);                                   // walk away: progress stays
  eq(w.state.venue!.padPaid[p2.id], 12);
  w.state.cash = 50;
  const ev: SimEvent[] = [];
  w.drainEvents();
  for (let i = 0; i < 200 && !w.state.venue!.padsDone.includes(p2.id); i++) { standOn(w, p2.pos.x, p2.pos.y, 1); ev.push(...w.drainEvents()); }
  deepEq(w.state.venue!.padsDone, [p2.id]);
  eq(w.state.cash, 50 - 18, 'only the remaining 18 drained');
  eq(w.state.venue!.padPaid[p2.id], undefined, 'paid record cleared');
  assert(ev.some((e) => e.type === 'PadUnlocked' && e.pad === p2.id), 'PadUnlocked event');
  const t2 = w.state.venue!.tables.find((t) => t.id === 'v1-t2')!;
  eq(t2.unlocked, true);
  eq(w.grid!.walkable(p2.pos.x, p2.pos.y), false, 'table tile blocks');
  const pl = w.state.player!;
  assert(fits(w.grid!, pl.x, pl.y), `player left inside the new table at ${pl.x},${pl.y}`);
  assert(Math.hypot(pl.x - (p2.pos.x + 0.5), pl.y - (p2.pos.y + 0.5)) < 1.0, 'nudged just off the table, not teleported');
  // requires: table-3 and chef pads are available now, table-4 not yet
  const avail = w.availablePads().map((p) => p.id);
  assert(avail.includes('v1-pad-table-3') && avail.includes('v1-pad-chef-1') && !avail.includes('v1-pad-table-4'), avail.join());
});

test('pads: a locked pad (requires unmet) takes no cash; station and hire effects apply', () => {
  const w = world(10000);
  const t3 = pad('v1-pad-table-3');
  standOn(w, t3.pos.x, t3.pos.y, 300);
  eq(w.state.cash, 10000, 'paid into an unavailable pad');
  const v = w.state.venue!;
  v.padsDone.push('v1-pad-table-2', 'v1-pad-chef-1');
  const tacos = pad('v1-pad-tacos');
  standOn(w, tacos.pos.x, tacos.pos.y, 200);
  assert(v.padsDone.includes(tacos.id), 'tacos pad not done');
  eq(v.stationLevels['v1-tacos'], 1, 'tacos unlocked at level 1');
  v.padsDone.push('v1-pad-table-3', 'v1-pad-table-4');
  const runner = pad('v1-pad-runner-1');
  standOn(w, runner.pos.x, runner.pos.y, 200);
  eq(v.hires.runner, 1, 'runner hire recorded for T11');
});

test('pads: a table never appears on a customer; it completes once the tile is clear', () => {
  const w = world(100);
  const p2 = pad('v1-pad-table-2');
  // park a fake customer on the pad tile
  for (let i = 0; i < 40; i++) w.tick();
  const c = w.state.customers[0]!;
  c.path = []; c.phase = 'waiting'; c.x = p2.pos.x + 0.5; c.y = p2.pos.y + 0.5; c.patience = 1e9;
  standOn(w, p2.pos.x, p2.pos.y, 200);
  eq(w.state.venue!.padsDone.includes(p2.id), false, 'table built on a customer');
  eq(w.state.venue!.padPaid[p2.id], 30, 'fully paid, waiting');
  c.x = 1.5; c.y = 4.5;
  w.tick();
  eq(w.state.venue!.padsDone.includes(p2.id), true, 'completes when clear');
});

test('tutorial: grill → table → cash → $30 pad in order; arrows end after step 4', () => {
  const w = new World(1); w.loadVenue(VENUE_1);
  const steps: number[] = [];
  let unlockT = -1;
  for (let t = 0; t < 3000 && unlockT < 0; t++) {
    w.tick(firstLoopIntent(w));
    const s = w.state.tutorial.step;
    if (steps[steps.length - 1] !== s) steps.push(s);
    if (w.state.venue!.padsDone.includes('v1-pad-table-2')) unlockT = t + 1;
  }
  deepEq(steps, [1, 2, 3, 4, 5]);
  eq(w.state.tutorial.done, true); eq(w.state.tutorial.skipped, false);
  assert(unlockT > 0 && unlockT <= 25 * 60, `first pad at ${(unlockT / 60).toFixed(1)} s (target ≤ 25 s)`);
});

test('tutorial: skip on panel open; auto-skip after 3 milestones out of order', () => {
  const t = freshTutorial();
  skipTutorial(t);
  eq(t.done && t.skipped, true);
  const u = freshTutorial();
  const ev = (e: SimEvent) => onTutorialEvent(u, e, VENUE_1);
  ev({ type: 'CustomerServed', id: 1, station: 'x' });
  ev({ type: 'CashCollected', table: 't', amount: 1, x: 0, y: 0 });
  eq(u.done, false); eq(u.step, 1);
  ev({ type: 'PadUnlocked', pad: 'v1-pad-table-2', effect: 'unlock-table' });
  eq(u.done && u.skipped, true, '3 off-guide milestones end the guide');
  const v = freshTutorial();
  onTutorialEvent(v, { type: 'CashCollected', table: 't', amount: 1, x: 0, y: 0 }, VENUE_1);   // 1 ahead
  onTutorialEvent(v, { type: 'DishPickedUp', station: 's' }, VENUE_1);
  eq(v.step, 2, 'step 3 already reached is not skipped past step 2');
  onTutorialEvent(v, { type: 'CustomerServed', id: 1, station: 's' }, VENUE_1);
  eq(v.step, 4, 'catches up over the step reached early');
});
