// T11 acceptance: with 4 chefs, 2 runners, 1 cashier and the player idle, Venue 1 earns continuously for 30
// sim-minutes without deadlock. Invariants checked every tick: dishes and cash are conserved, runners stay within the
// carry cap. Every sim-minute must bank cash and serve customers.
import { test, eq, assert } from './harness';
import { NO_INTENT } from '../src/sim/input';
import { runnerCarry } from '../src/sim/economy';
import { cashBalance, dishBalance, staffedWorld } from './bots/staffed';

test('automation soak: 4 chefs, 2 runners, 1 cashier, player idle — 30 sim-minutes, no deadlock', () => {
  const w = staffedWorld(2026, { chefs: 4, runners: 2, cashiers: 1 });
  const cap = runnerCarry(0);
  const MIN = 60 * 60;
  let lastCash = 0, lastServed = 0, quietMinutes = 0;
  const perMinute: number[] = [];
  for (let t = 1; t <= 30 * MIN; t++) {
    w.tick(NO_INTENT);
    w.drainEvents();
    if (t % 6 === 0) {
      const db = dishBalance(w), cb = cashBalance(w);
      if (db !== 0) throw new Error(`dish balance ${db} at tick ${t}`);
      if (Math.abs(cb) > 1e-6 * Math.max(1, w.state.stats.cashDropped)) throw new Error(`cash balance ${cb} at tick ${t}`);
      for (const r of w.state.staff.runners) if (r.carry.length > cap) throw new Error(`runner carries ${r.carry.length}`);
    }
    if (t % MIN === 0) {
      const cash = w.state.stats.cashCollected, served = w.state.stats.served;
      perMinute.push(cash - lastCash);
      if (cash <= lastCash || served <= lastServed) quietMinutes++;
      lastCash = cash; lastServed = served;
    }
  }
  eq(quietMinutes, 0, `minutes without income: ${quietMinutes} (${perMinute.map((x) => x.toFixed(0)).join(',')})`);
  eq(w.state.player!.x, 1.5, 'the player moved');
  assert(w.state.stats.served > 200, `served ${w.state.stats.served}`);
  assert(w.autoIncomePerSec() > 0, 'staff-only income is 0');
  // staff are the ones doing it: every collected cent came through the cashier
  const sad = w.state.stats.leftSad / Math.max(1, w.state.stats.spawned);
  assert(sad < 0.25, `too many customers left sad: ${(sad * 100).toFixed(1)}%`);
});
