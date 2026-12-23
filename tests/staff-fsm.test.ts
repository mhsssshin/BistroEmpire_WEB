// T11 (+ PRD v2: the owner cooks inside the truck, one free starter runner): Chef, Runner and Cashier state machines,
// hiring caps, upgrades, save of staff.
import { test, eq, assert, deepEq } from './harness';
import { balance } from '../src/data/balance';
import { VENUE_1 } from '../src/data/venues';
import { STAFF } from '../src/data/staff';
import { NO_INTENT } from '../src/sim/input';
import { runnerCarry } from '../src/sim/economy';
import { cookTicks, outputSlots } from '../src/sim/systems/Stations';
import { planHire, planUpgrade, staffCap } from '../src/sim/systems/Staff';
import type { SimEvent } from '../src/sim/events';
import { World } from '../src/sim/World';
import { Progress, staffLevelsFromSave, venueStateFromSave } from '../src/app/progress';
import { FakeClock } from '../src/core/Clock';
import { newSave, newVenueSave } from '../src/core/SaveManager';
import { cashBalance, dishBalance, staffedWorld } from './bots/staffed';
import { staffModel } from '../src/ui/staffModel';

const SK = 'v1-skewers';

test('chef: stocks the counter ahead of orders (up to the output slots), at cookSec / (1.3 + 0.05·cookLv); the owner cooks elsewhere', () => {
  // 2.5 s skewers (T15): the owner 150 ticks; a chef 30% faster from level 0 (v1.1, BALANCE §2)
  eq(cookTicks(SK), 150); eq(cookTicks(SK, 0), 115); eq(cookTicks(SK, 4), 100); eq(cookTicks(SK, 10), 83);
  const w = staffedWorld(1, { chefs: 1, runners: 0, cashiers: 0, tables: 1, stations: 2 });
  w.state.spawner.nextIn = 1e9;                            // no customers yet: the chef preps anyway
  for (let t = 0; t < 115 * 2 + 1; t++) w.tick(NO_INTENT);
  const grill = () => w.state.stations.find((r) => r.id === SK)!;
  assert(grill().ready >= 2, `prepped ${grill().ready} skewers before any order`);
  eq(w.state.ownerAt, 'v1-tacos', 'the owner never cooks at a chef station');
  for (let t = 0; t < 60 * 30; t++) w.tick(NO_INTENT);
  eq(grill().ready, outputSlots(VENUE_1, SK), 'stops when the output slots are full');
  const tacos = w.state.stations.find((r) => r.id === 'v1-tacos')!;
  eq(tacos.ready, outputSlots(VENUE_1, 'v1-tacos'), 'the owner stocks the other station');
  eq(w.state.dishes.cooked, 2 * outputSlots(VENUE_1, SK), 'nobody cooks past the slots');
});

test('chef: with customers the chef never cooks more than the orders + its output slots', () => {
  const w = staffedWorld(2, { chefs: 1, runners: 1, cashiers: 1, tables: 2, stations: 1 });
  let ordered = 0;
  for (let t = 0; t < 60 * 120; t++) {
    w.tick(NO_INTENT);
    for (const e of w.drainEvents()) if (e.type === 'CustomerOrdered') ordered++;
    eq(dishBalance(w), 0, `dish balance at ${t}`);
  }
  assert(w.state.dishes.served > 5, `served ${w.state.dishes.served}`);
  const slots = outputSlots(VENUE_1, SK);
  assert(w.state.dishes.cooked <= ordered + slots, `cooked ${w.state.dishes.cooked} > ordered ${ordered} + ${slots}`);
});

test('runner: never carries more than the carry cap; every dish goes to a customer who ordered that station', () => {
  for (const carry of [0, 2, 4]) {
    const w = staffedWorld(3 + carry, { chefs: 4, runners: 2, cashiers: 1, levels: { carry } });
    const cap = runnerCarry(carry);
    let maxCarry = 0, served = 0;
    for (let t = 0; t < 60 * 240; t++) {
      const before = new Map(w.state.customers.map((c) => [c.id, c.order]));
      w.tick(NO_INTENT);
      for (const r of w.state.staff.runners) {
        maxCarry = Math.max(maxCarry, r.carry.length);
        assert(r.carry.length <= cap, `runner carries ${r.carry.length} > ${cap}`);
        for (const d of r.carry) {
          const c = d.customer === null ? undefined : w.state.customers.find((x) => x.id === d.customer);
          // a customer who just left (order cleared) is dropped by the runner's next step; any open order must match
          if (c && c.order !== null) eq(c.order, d.station, 'dish assigned to a customer of another station');
        }
      }
      for (const e of w.drainEvents() as SimEvent[]) {
        if (e.type !== 'CustomerServed') continue;
        served++;
        eq(before.get(e.id), e.station, 'served the wrong dish');
      }
    }
    assert(served > 20, `carry ${carry}: served ${served}`);
    assert(maxCarry >= 1, `carry ${carry}: runners never carried`);
  }
});

test('runner: with several dishes ready for several waiting customers, one trip takes up to the carry cap', () => {
  const w = staffedWorld(12, { chefs: 0, runners: 1, cashiers: 0, tables: 6, stations: 1, levels: { carry: 2 } });
  const r = w.state.staff.runners[0]!;
  let t = 0;
  while (w.state.customers.filter((c) => c.phase === 'waiting').length < 4 && t < 60 * 120) { r.timer = 1e9; w.tick(NO_INTENT); t++; }
  r.timer = 0;
  const run = w.state.stations[0]!;
  eq(run.ready, outputSlots(VENUE_1, SK), 'the owner filled the counter meanwhile');
  let most = 0;
  for (let i = 0; i < 60 * 20; i++) { w.tick(NO_INTENT); most = Math.max(most, r.carry.length); eq(dishBalance(w), 0); }
  eq(most, 3, 'carry cap 3 with 3 dishes and 4 waiting customers');
  assert(w.state.dishes.served >= 3, `served ${w.state.dishes.served}`);
});

test('runner: a dish whose customer left is given to another customer or put back — never lost', () => {
  const w = staffedWorld(9, { chefs: 2, runners: 3, cashiers: 1, tables: 6, stations: 2 });
  let reassigned = 0;
  for (let t = 0; t < 60 * 300; t++) {
    // every 3 s one waiting customer runs out of patience (forces dishes in flight to lose their customer)
    if (t % 180 === 0) {
      const c = w.state.customers.find((x) => x.phase === 'waiting' && w.state.staff.runners.some((r) => r.carry.some((d) => d.customer === x.id)));
      if (c) { c.patience = 1; reassigned++; }
    }
    w.tick(NO_INTENT);
    eq(dishBalance(w), 0, `dish lost at ${t}`);
  }
  assert(reassigned > 3, `scenario never triggered (${reassigned})`);
});

test('cashier: settles tables, banks the register pile at once; without a cashier a table banks itself after autoClearSec', () => {
  const w = staffedWorld(4, { chefs: 1, runners: 1, cashiers: 1, tables: 3, stations: 1 });
  let banked = 0;
  for (let t = 0; t < 60 * 180; t++) {
    w.tick(NO_INTENT);
    for (const e of w.drainEvents()) if (e.type === 'CashBanked') banked += e.amount;
    eq(Math.abs(cashBalance(w)) < 1e-6, true, `cash balance ${cashBalance(w)}`);
  }
  assert(banked > 0, 'nothing banked');
  assert(Math.abs(w.state.stats.cashCollected - banked) < 1e-6, 'cash arrived some other way than CashBanked');
  assert(w.autoIncomePerSec() > 0, 'no automatic income');
  // no cashier: a dirty table banks itself after balance.table.autoClearSec (PRD v2)
  const w2 = staffedWorld(4, { chefs: 0, runners: 0, cashiers: 0, tables: 1, stations: 1 });
  w2.state.spawner.nextIn = 1e9;
  const t1 = w2.state.venue!.tables[0]!;
  t1.cash = 50; t1.clean = false;
  w2.state.stats.cashDropped = 50;
  const cash0 = w2.state.cash, wait = Math.round(balance.table.autoClearSec * 60);
  for (let t = 0; t < wait - 2; t++) w2.tick(NO_INTENT);
  eq(t1.cash, 50, 'not before autoClearSec');
  for (let t = 0; t < 4; t++) w2.tick(NO_INTENT);
  eq(t1.cash, 0); eq(t1.clean, true); eq(w2.state.cash, cash0 + 50);
  eq(Math.abs(cashBalance(w2)) < 1e-6, true);
});

test('hiring: caps (chef 4, runner 6, cashier 3), first hire from the pad, chef n needs station n', () => {
  eq(staffCap('chef', VENUE_1), 4); eq(staffCap('runner', VENUE_1), 6); eq(staffCap('cashier', VENUE_1), 3);
  const w = new World(5); w.loadVenue(VENUE_1);
  const v = w.state.venue!;
  w.state.cash = 1e12;
  eq(v.hires.runner, 1, 'the free starter runner');
  eq(w.state.staff.runners.length, 1);
  eq(planHire('runner', VENUE_1, v.hires, v.stationLevels, w.state.cash).reason, 'pad');
  eq(planHire('chef', VENUE_1, v.hires, v.stationLevels, w.state.cash).reason, 'pad');
  eq(w.execute({ kind: 'hireStaff', role: 'runner' }).ok, false, 'first bought runner from the panel');
  v.hires = { chef: 1, runner: 2, cashier: 1 };
  eq(planHire('chef', VENUE_1, v.hires, v.stationLevels, w.state.cash).reason, 'station', 'tacos locked');
  v.stationLevels['v1-tacos'] = 1; v.stationLevels['v1-lemonade'] = 1; v.stationLevels['v1-churros'] = 1;
  const counts = { chef: 0, runner: 0, cashier: 0 };
  for (let i = 0; i < 10; i++) for (const role of ['chef', 'runner', 'cashier'] as const) if (w.execute({ kind: 'hireStaff', role }).ok) counts[role]++;
  deepEq(v.hires, { chef: 4, runner: 6, cashier: 3 });
  deepEq(counts, { chef: 3, runner: 4, cashier: 2 });
  eq(w.state.staff.runners.length, 1 + counts.runner); eq(w.state.staff.cashiers.length, counts.cashier);
  // hire costs follow the table × costMult and are paid exactly
  const w2 = new World(6); w2.loadVenue(VENUE_1);
  w2.state.venue!.hires.runner = 2;
  w2.state.cash = STAFF.runner.hireCost[2]!;
  eq(w2.execute({ kind: 'hireStaff', role: 'runner' }).ok, true);
  eq(w2.state.cash, 0);
  eq(w2.execute({ kind: 'hireStaff', role: 'runner' }).ok, false, 'no cash');
});

test('hire pads: chef/runner/cashier pads add staff (capped) and spawn walking staff; the runner pad adds to the starter', () => {
  const w = new World(7); w.loadVenue(VENUE_1);
  deepEq(w.state.venue!.hires, { chef: 0, runner: 1, cashier: 0 }, 'a fresh truck: the free starter runner only');
  // a save whose runner pad is done (pre-v2 or v2) loads with that hire on top of the starter
  const vs = newVenueSave();
  vs.padsDone = ['v1-pad-table-2', 'v1-pad-table-3', 'v1-pad-table-4', 'v1-pad-chef-1', 'v1-pad-runner-1'];
  vs.staff.runner = [{ speed: 0, carry: 0 }];
  const wl = new World(7); wl.loadVenue(VENUE_1, venueStateFromSave(VENUE_1, vs));
  eq(wl.state.venue!.hires.runner, 2); eq(wl.state.staff.runners.length, 2);
  const w2 = staffedWorld(7, { chefs: 4, runners: 6, cashiers: 3 });
  eq(w2.state.staff.runners.length, 6); eq(w2.state.staff.cashiers.length, 3);
  const w3 = staffedWorld(7, { chefs: 4, runners: 9, cashiers: 5 });
  deepEq(w3.state.venue!.hires, { chef: 4, runner: 6, cashier: 3 }, 'a save over the caps is clamped');
});

test('staff upgrades: per role, cost × growth^lv, max levels, effects applied', () => {
  const w = staffedWorld(8, { chefs: 1, runners: 1, cashiers: 1 });
  const v = w.state.venue!;
  w.state.cash = 1e15;
  const p0 = planUpgrade('runner', 'speed', VENUE_1, v.hires, v.staffLv, w.state.cash);
  eq(p0.cost, 250); eq(p0.maxLevel, 10);
  for (let i = 0; i < 12; i++) w.execute({ kind: 'upgradeStaff', role: 'runner', stat: 'speed' });
  eq(v.staffLv.runner.speed, 10, 'capped at 10');
  for (let i = 0; i < 9; i++) w.execute({ kind: 'upgradeStaff', role: 'runner', stat: 'carry' });
  eq(v.staffLv.runner.carry, 4); eq(runnerCarry(v.staffLv.runner.carry), 5);
  eq(w.execute({ kind: 'upgradeStaff', role: 'chef', stat: 'speed' }).ok, false, 'chefs have no speed upgrade');
  const cost3 = planUpgrade('cashier', 'settle', VENUE_1, v.hires, v.staffLv, 1e15).cost;
  w.execute({ kind: 'upgradeStaff', role: 'cashier', stat: 'settle' });
  eq(planUpgrade('cashier', 'settle', VENUE_1, v.hires, v.staffLv, 1e15).cost, cost3 * 1.6);
  const none = new World(1); none.loadVenue(VENUE_1); none.state.cash = 1e9;
  eq(none.execute({ kind: 'upgradeStaff', role: 'cashier', stat: 'speed' }).ok, false, 'no cashier hired');
  eq(none.execute({ kind: 'upgradeStaff', role: 'runner', stat: 'speed' }).ok, true, 'the starter runner can be upgraded');
  // a faster runner covers the same route in fewer ticks
  const time = (speed: number) => {
    const ww = staffedWorld(10, { chefs: 1, runners: 1, cashiers: 0, levels: { speed } });
    const r = ww.state.staff.runners[0]!;
    r.x = 1.5; r.y = 3.5; r.phase = 'idle';
    let t = 0;
    while (!(Math.floor(r.x) === r.home.x && Math.floor(r.y) === r.home.y) && t < 2000) { ww.tick(NO_INTENT); t++; }
    return t;
  };
  assert(time(10) < time(0) * 0.7, `speed 10 ${time(10)} vs 0 ${time(0)}`);
});

test('staff save: hires and role levels survive a save/load', () => {
  const clock = new FakeClock(1765600000000);
  const s = newSave(clock, 3);
  const w = staffedWorld(3, { chefs: 2, runners: 3, cashiers: 1, levels: { cook: 4, speed: 2, carry: 1, settle: 3 } });
  const pr = new Progress(s);
  pr.capture(w);
  const vs = s.venues['street-cart']!;
  eq(Object.keys(vs.staff.chef).length, 2); eq(vs.staff.runner.length, 3); eq(vs.staff.cashier.length, 1);
  deepEq(staffLevelsFromSave(vs.staff), { chef: { cook: 4 }, runner: { speed: 2, carry: 1 }, cashier: { speed: 2, settle: 3 } });
  const w2 = new World(3);
  new Progress(s).apply(w2);
  deepEq(w2.state.venue!.hires, { chef: 2, runner: 3, cashier: 1 });
  eq(w2.state.staff.runners.length, 3);
  eq(s.autoIncomePerSec, w.autoIncomePerSec());
});

test('staff panel model: first hire points at its pad, chefs wait for their station, caps and costs shown', () => {
  const w = new World(11); w.loadVenue(VENUE_1);
  w.state.cash = 5000;
  let rows = staffModel(w);
  deepEq(rows.map((r) => [r.role, r.count, r.cap, r.hire.reason]), [['chef', 0, 4, 'pad'], ['runner', 1, 6, 'pad'], ['cashier', 0, 3, 'pad']]);
  deepEq(rows[1]!.pad, { id: 'v1-pad-runner-1', cost: 400 });
  w.state.venue!.hires = { chef: 1, runner: 2, cashier: 0 };
  w.state.cash = 30000;
  rows = staffModel(w);
  eq(rows[0]!.hire.reason, 'station'); eq(rows[0]!.needStation, 'menu.tacos');
  eq(rows[1]!.hire.reason, 'ok'); eq(rows[1]!.hire.cost, STAFF.runner.hireCost[2]! * VENUE_1.costMult);
  deepEq(rows[1]!.upgrades.map((u) => [u.stat, u.plan.level, u.plan.maxLevel, u.plan.ok]), [['speed', 0, 10, true], ['carry', 0, 4, true]]);
  eq(rows[2]!.upgrades[0]!.plan.reason, 'none');
});
