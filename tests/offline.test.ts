// T18: offline earnings with fake clock values (PRD v1.1 §3.4, BALANCE B10).
import { test, eq, assert } from './harness';
import { FakeClock } from '../src/core/Clock';
import { SaveManager, newSave } from '../src/core/SaveManager';
import { computeOffline } from '../src/sim/offline';
import { balance } from '../src/data/balance';
import { MemStore } from './fakes';
import { Progress } from '../src/app/progress';
import { World } from '../src/sim/World';

const T0 = Date.UTC(2026, 11, 14, 9, 0, 0);
const at = (sec: number, auto = 50, royalty = 2) => computeOffline({ now: T0 + sec * 1000, lastSavedAt: T0, autoIncomePerSec: auto, royaltyPerSec: royalty });

test('offline: under 5 min nothing; 2 h = 7200 × (auto × rate + royalty); 30 h capped at 8 h', () => {
  eq(at(4 * 60).amount, 0);
  eq(at(4 * 60).paidSec, 0);
  eq(at(299).amount, 0);
  eq(at(300).amount, 300 * (50 * balance.offline.rate + 2));
  const two = at(7200);
  eq(two.amount, 7200 * (50 * 0.10 + 2));
  eq(two.paidSec, 7200);
  const long = at(30 * 3600);
  eq(long.amount, 8 * 3600 * (50 * 0.10 + 2));
  eq(long.paidSec, 8 * 3600);
  eq(long.awaySec, 30 * 3600);
  // B10: 8 h × 0.10 = 48 min of the staff income at leave (30–60 min of online income)
  const mins = at(8 * 3600, 100, 0).amount / 100 / 60;
  assert(mins >= 30 && mins <= 60, `B10 ${mins} min`);
});

test('offline: Night Owl hours raise the cap; rate bonus; bad inputs pay nothing', () => {
  const r = computeOffline({ now: T0 + 30 * 3600e3, lastSavedAt: T0, autoIncomePerSec: 10, royaltyPerSec: 0, capBonusHours: 5 });
  eq(r.paidSec, 13 * 3600);
  eq(r.amount, 13 * 3600 * 1);
  const bonus = computeOffline({ now: T0 + 3600e3, lastSavedAt: T0, autoIncomePerSec: 10, royaltyPerSec: 0, rateBonus: 0.05 }).amount;
  assert(Math.abs(bonus - 3600 * 1.5) < 1e-6, `rate bonus ${bonus}`);
  eq(computeOffline({ now: NaN, lastSavedAt: T0, autoIncomePerSec: 10, royaltyPerSec: 1 }).amount, 0);
  eq(at(7200, -5, -1).amount, 0, 'negative incomes never pay');
});

test('offline: clock moved back → 0, and the loaded save is resynced to now', () => {
  const back = computeOffline({ now: T0 - 3600e3, lastSavedAt: T0, autoIncomePerSec: 50, royaltyPerSec: 2 });
  eq(back.amount, 0); eq(back.clockBack, true); eq(back.awaySec, 0);
  // a save written "in the future" loads with lastSavedAt = now: the next return is measured from now
  const store = new MemStore();
  const later = new FakeClock(T0);
  const m = new SaveManager(store, later, () => {});
  const s = newSave(later, 1);
  m.save(s, true);
  const raw = JSON.parse(store.getItem('bistro_empire_save_v1')!);
  raw.lastSavedAt = T0 + 5 * 3600e3;
  store.setItem('bistro_empire_save_v1', JSON.stringify(raw));
  const loaded = new SaveManager(store, new FakeClock(T0 + 1000), () => {}).load().save;
  eq(loaded.lastSavedAt, T0 + 1000);
  eq(computeOffline({ now: T0 + 1000, lastSavedAt: loaded.lastSavedAt, autoIncomePerSec: 50, royaltyPerSec: 2 }).amount, 0);
});

test('offline: a short session keeps the saved staff income (window seeded on load), so the next return still pays', () => {
  const clock = new FakeClock(T0);
  const save = newSave(clock, 2);
  save.autoIncomePerSec = 37;
  const w = new World(2);
  const p = new Progress(save);
  p.apply(w);
  eq(p.capture(w).autoIncomePerSec, 37);
  // each second without staff income replaces one second of the 60-s window
  for (let i = 0; i < 60; i++) w.tick();
  const r = p.capture(w).autoIncomePerSec;
  assert(r >= 37 * 58 / 60 && r < 37, `after 1 s: ${r}`);
});
