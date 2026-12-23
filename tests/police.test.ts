// PRD v2 §3: police raids on the unlicensed truck — warning, FLEE!, busted fine (capped by income), closing up.
import { test, eq, assert } from './harness';
import { Rng } from '../src/core/Rng';
import { balance } from '../src/data/balance';
import { VENUE_1 } from '../src/data/venues';
import type { SimEvent } from '../src/sim/events';
import { flee, freshPolice, policeFine, stepPolice, truckClosed } from '../src/sim/systems/Police';
import { World } from '../src/sim/World';
import { cashBalance, dishBalance, staffedWorld } from './bots/staffed';

const T = (s: number) => Math.round(s * 60);
const P = balance.police;

test('police (unit): first raid after firstAfterSec, warning for warnSec, then busted; FLEE! only during a warning', () => {
  const p = freshPolice(), rng = new Rng(1), ev: SimEvent[] = [];
  const emit = (e: SimEvent) => ev.push(e);
  for (let i = 0; i < T(P.firstAfterSec) * 2; i++) stepPolice(p, false, rng, emit);
  eq(p.phase, 'idle', 'no raid while not allowed (tutorial, view-only)');
  eq(flee(p, emit), false, 'nothing to flee from');
  let n = 0;
  while (p.phase === 'idle' && n < 1e6) { stepPolice(p, true, rng, emit); n++; }
  eq(n, T(P.firstAfterSec));
  eq(ev[0]!.type === 'PoliceWarning' && ev[0]!.ticks, T(P.warnSec));
  let busted = 0, w = 0;
  while (p.phase === 'warning') { if (stepPolice(p, true, rng, emit) === 'busted') busted++; w++; }
  eq(w, T(P.warnSec)); eq(busted, 1); eq(p.phase, 'busted'); eq(truckClosed(p), true);
  let b = 0;
  while (p.phase === 'busted') { stepPolice(p, true, rng, emit); b++; }
  eq(b, T(P.bustedSec)); eq(p.phase, 'idle');
  assert(p.nextIn >= T(P.everyMinSec) && p.nextIn <= T(P.everyMaxSec), `next raid in ${p.nextIn}`);
  eq(ev[ev.length - 1]!.type, 'PoliceGone');
});

test('police (unit): FLEE! sends the truck away for awaySec, no fine; the next raid is seeded', () => {
  const run = (seed: number) => {
    const p = freshPolice(), rng = new Rng(seed), ev: SimEvent[] = [];
    p.nextIn = 1;
    stepPolice(p, true, rng, (e) => ev.push(e));
    eq(p.phase, 'warning');
    eq(flee(p, (e) => ev.push(e)), true);
    eq(p.phase, 'away'); eq(p.fled, 1); eq(truckClosed(p), true);
    eq(flee(p, (e) => ev.push(e)), false, 'a second tap does nothing');
    let a = 0;
    while (p.phase === 'away') { eq(stepPolice(p, true, rng, () => {}), null); a++; }
    eq(a, T(P.awaySec)); eq(p.busted, 0);
    return p.nextIn;
  };
  eq(run(4), run(4), 'same seed, same next raid');
});

test('police (unit): the fine is fineShare of the wallet, capped at fineCapSec of income, never negative', () => {
  eq(policeFine(1000, 0), 1000 * P.fineShare, 'no income yet: the share');
  eq(policeFine(1000, 100), Math.min(1000 * P.fineShare, 100 * P.fineCapSec));
  eq(policeFine(1e9, 1), P.fineCapSec, 'a rich wallet with low income: the cap');
  eq(policeFine(0, 50), 0);
  eq(policeFine(-5, 50), 0);
});

test('police (world): no raid during the tutorial or before firstAfterSec; a raid stops arrivals and cooking', () => {
  const w = new World(3); w.loadVenue(VENUE_1);
  for (let i = 0; i < T(P.firstAfterSec) + 60; i++) w.tick();
  eq(w.state.police.phase, 'idle', 'tutorial still running: no raid');
  const s = staffedWorld(3, { chefs: 2, runners: 2, cashiers: 0 });
  s.state.police.nextIn = 1;
  s.tick();
  eq(s.state.police.phase, 'warning');
  for (let i = 0; i < T(P.warnSec); i++) s.tick();
  eq(s.state.police.phase, 'busted');
  const spawned = s.state.stats.spawned, cooked = s.state.dishes.cooked;
  for (let i = 0; i < T(P.bustedSec) - 2; i++) { s.tick(); eq(dishBalance(s), 0); }
  eq(s.state.stats.spawned, spawned, 'nobody arrives while closed');
  eq(s.state.dishes.cooked, cooked, 'nobody cooks while closed');
  for (let i = 0; i < 4; i++) s.tick();
  eq(s.state.police.phase, 'idle', 'open again');
  for (let i = 0; i < T(20); i++) s.tick();
  assert(s.state.stats.spawned > spawned, 'arrivals resume');
});

test('police (world): busted — fined at once, customers walk off, table cash is banked, nothing lost', () => {
  const w = staffedWorld(5, { chefs: 4, runners: 2, cashiers: 0 });
  for (let i = 0; i < T(60); i++) w.tick();
  w.state.cash = 5000;
  const t1 = w.state.venue!.tables[0]!;
  t1.cash += 40; t1.clean = false; w.state.stats.cashDropped += 40;
  w.state.police.nextIn = 1;
  const ev: SimEvent[] = [];
  for (let i = 0; i < 1 + T(P.warnSec) + 1; i++) { w.tick(); ev.push(...w.drainEvents()); }
  const b = ev.find((e) => e.type === 'PoliceBusted');
  assert(!!b && b.type === 'PoliceBusted' && b.fine > 0, `no fine: ${JSON.stringify(b)}`);
  eq(w.state.venue!.tables.every((t) => t.cash === 0), true, 'table cash banked on closing');
  eq(w.state.customers.every((c) => c.phase === 'leaving' || c.phase === 'gone'), true, 'everyone walks off');
  eq(w.state.venue!.tables.every((t) => t.occupant === null), true);
  eq(Math.abs(cashBalance(w)) < 1e-6, true, 'cash conserved (the fine leaves the wallet only)');
  eq(dishBalance(w), 0);
});

test('police (world): FLEE! — no fine, the truck is back after awaySec; flee outside a warning is refused', () => {
  const w = staffedWorld(6, { chefs: 2, runners: 2, cashiers: 1 });
  eq(w.execute({ kind: 'flee' }).ok, false);
  w.state.cash = 5000;
  w.state.police.nextIn = 1;
  w.tick();
  eq(w.execute({ kind: 'flee' }).ok, true);
  const ev: SimEvent[] = [];
  for (let i = 0; i < T(P.awaySec) + 2; i++) { w.tick(); ev.push(...w.drainEvents()); }
  eq(ev.some((e) => e.type === 'PoliceBusted'), false);
  assert(w.state.cash >= 5000, `fled but lost cash: ${w.state.cash}`);
  eq(w.state.police.phase, 'idle'); eq(w.state.police.fled, 1);
});

test('police (world): a view-only past venue never gets raided', () => {
  const w = new World(8); w.viewOnly = true; w.loadVenue(VENUE_1);
  w.state.tutorial.done = true; w.state.police.nextIn = 1;
  for (let i = 0; i < 600; i++) w.tick();
  eq(w.state.police.phase, 'idle');
});
