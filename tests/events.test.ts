// T13 rush scheduler: tick-based timing (first after 240 s, then every 180 s), waits for onboarding, seeded kind.
import { Rng } from '../src/core/Rng';
import type { SimEvent } from '../src/sim/events';
import { freshRush, stepRush } from '../src/sim/systems/Events';
import { eq, assert, test } from './harness';
import { NO_INTENT } from '../src/sim/input';
import { FixedStepper } from '../src/core/FixedStepper';
import { staffedWorld } from './bots/staffed';

function runRush(totalSec: number, allowedFrom = 0): SimEvent[] {
  const r = freshRush(), rng = new Rng(9), out: SimEvent[] = [];
  for (let t = 0; t < totalSec * 60; t++) stepRush(r, t, t >= allowedFrom * 60, rng, (e) => out.push(e));
  return out;
}

test('rush: none before 240 s, then every 180 s for 30 s', () => {
  const starts: number[] = [], ends: number[] = [];
  const r = freshRush(), rng = new Rng(9);
  for (let t = 0; t < 900 * 60; t++) stepRush(r, t, true, rng, (e) => {
    if (e.type === 'RushStarted') starts.push(t); if (e.type === 'RushEnded') ends.push(t);
  });
  eq(starts.join(), [240, 420, 600, 780].map((s) => s * 60).join());
  eq(ends.join(), [270, 450, 630, 810].map((s) => s * 60).join());
});

test('rush: waits for onboarding, never before 240 s', () => {
  const ev = runRush(600, 300);
  const first = ev.find((e) => e.type === 'RushStarted');
  assert(first, 'no rush');
  const r = freshRush(), rng = new Rng(9);
  let at = -1;
  for (let t = 0; t < 600 * 60 && at < 0; t++) stepRush(r, t, t >= 300 * 60, rng, (e) => { if (e.type === 'RushStarted') at = t; });
  eq(at, 300 * 60);
});

// ---------------------------------------------------------------- in the World (staffed Venue 1, player idle)

function critic(setup: Parameters<typeof staffedWorld>[1], sec: number) {
  const w = staffedWorld(21, setup);
  for (let i = 0; i < 60 * 30; i++) w.tick(NO_INTENT);                 // venue warmed up
  w.state.rush.kind = 'vip-critic'; w.state.rush.endsAt = w.state.tick + 1800; w.state.rush.criticDue = true;
  const ev: SimEvent[] = [];
  let tip = -1, price = 0, id = -1;
  for (let i = 0; i < sec * 60; i++) {
    w.tick(NO_INTENT);
    for (const e of w.drainEvents()) {
      ev.push(e);
      if (e.type === 'CustomerArrived' && id < 0 && w.state.customers.find((c) => c.id === e.id)?.critic) id = e.id;
      if (e.type === 'CustomerPaid' && e.id === id) { tip = e.tip; price = e.price; }
    }
  }
  return { w, ev, id, tip, price };
}

test('critic served within the window: tip = 25% × 2 of the price + StarBonus', () => {
  const r = critic({ chefs: 4, runners: 4, cashiers: 1 }, 60);
  assert(r.id > 0, 'critic never arrived');
  eq(r.ev.filter((e) => e.type === 'StarBonus').length, 1);
  assert(r.tip > 0 && Math.abs(r.tip - r.price * 0.25 * 2) < 1e-9, `tip ${r.tip} price ${r.price}`);
  assert(!r.ev.some((e) => e.type === 'CustomerLeft' && e.id === r.id), 'served critic left sad');
});

test('critic missed: leaves after 60 s (reason critic), no StarBonus, no other penalty', () => {
  const r = critic({ chefs: 0, runners: 0, cashiers: 0 }, 75);
  assert(r.id > 0, 'critic never arrived');
  const left = r.ev.find((e) => e.type === 'CustomerLeft' && e.id === r.id);
  assert(left && left.type === 'CustomerLeft' && left.reason === 'critic', JSON.stringify(left));
  eq(r.ev.filter((e) => e.type === 'StarBonus').length, 0);
  assert(r.w.state.cash >= 0, 'cash went negative');
});

test('lunch rush doubles arrivals while it lasts', () => {
  const count = (rush: boolean) => {
    const w = staffedWorld(5, { chefs: 4, runners: 6, cashiers: 3 });
    if (rush) { w.state.rush.kind = 'lunch-rush'; w.state.rush.endsAt = 1e9; w.state.rush.nextAt = 1e9; }
    else w.state.rush.nextAt = 1e9;
    for (let i = 0; i < 60 * 90; i++) w.tick(NO_INTENT);
    return w.state.stats.spawned;
  };
  const base = count(false), rush = count(true);
  assert(rush >= base * 1.6, `spawned ${base} → ${rush}`);
});

test('rush start tick identical at 30/60/144/240 Hz frames', () => {
  const at = (hz: number) => {
    const w = staffedWorld(3, { chefs: 1, runners: 0, cashiers: 0 }), st = new FixedStepper();
    let start = -1;
    while (start < 0 && w.state.tick < 300 * 60) {
      const n = st.accumulate(1 / hz);
      for (let i = 0; i < n; i++) { w.tick(NO_INTENT); for (const e of w.drainEvents()) if (e.type === 'RushStarted') start = w.state.tick; }
    }
    return start;
  };
  const ref = at(60);
  eq(ref, 240 * 60 + 1);
  for (const hz of [30, 144, 240]) eq(at(hz), ref, `${hz} Hz`);
});
