// One bot session on the real sim: collects the metrics BALANCE §3 needs (first serve / pad / hire, purchases, sad
// leaves, hint shares, B5 affordability samples, wall time).
import type { VenueDef } from '../../src/data/types';
import { World } from '../../src/sim/World';
import { Bot, type BotName } from './bots';
import { cheapestCost, type RunMetrics } from './metrics';

const HZ = 60;

export function play(bot: BotName, seed: number, minutes: number, def: VenueDef): RunMetrics {
  const w = new World(1000 + seed);
  w.loadVenue(def);
  const b = new Bot(bot);
  const m: RunMetrics = { seed, firstServe: null, firstPad: null, firstHire: null, purchases: [], spawned: 0, sad: 0,
    hints: { seats: 0, kitchen: 0, food: 0, tables: 0, none: 0 }, affordable: [], ms: 0, padsDone: 0, venueDoneSec: null,
    finalCash: 0, incomePerSec: 0 };
  const income: number[] = [];          // cumulative banked cash at each second
  const samples: { t: number; cash: number; need: number }[] = [];
  const t0 = performance.now();
  const total = minutes * 60 * HZ;
  const padCount = def.layout.pads.length;
  for (let i = 0; i < total; i++) {
    w.tick(b.step(w));
    const tick = w.state.tick;
    for (const e of w.drainEvents()) {
      if (e.type === 'CustomerServed' && m.firstServe === null) m.firstServe = tick / HZ;
      if (e.type === 'PadUnlocked') {
        if (m.firstPad === null) m.firstPad = tick / HZ;
        m.padsDone++;
        if (m.padsDone === padCount && m.venueDoneSec === null) m.venueDoneSec = tick / HZ;
      }
      if (e.type === 'StaffHired' && m.firstHire === null) m.firstHire = tick / HZ;
      if (e.type === 'PadUnlocked' || e.type === 'StationLeveled' || e.type === 'StaffHired' || e.type === 'StaffUpgraded') {
        if (m.purchases[m.purchases.length - 1] !== tick / HZ) m.purchases.push(tick / HZ);
      }
      if (e.type === 'CustomerLeft') m.sad++;
    }
    if (tick % 120 === 1) {
      const k = w.state.tutorial.done ? (w.state.hint?.kind ?? 'none') : null;
      if (k) m.hints[k]++;
    }
    if (tick % HZ === 0) income.push(w.state.stats.cashCollected);
    if (tick % (10 * HZ) === 0) samples.push({ t: tick / HZ, cash: w.state.cash, need: cheapestCost(w) });
  }
  m.ms = performance.now() - t0;
  m.spawned = w.state.stats.spawned;
  m.finalCash = w.state.cash;
  m.incomePerSec = (income[income.length - 1]! - (income[income.length - 61] ?? 0)) / 60;
  // B5: from each 10-s sample, can the cheapest thing be afforded within 40 s (cash now + income earned meanwhile)?
  for (const s of samples) {
    const now = income[Math.min(income.length - 1, s.t)] ?? 0;
    const later = income[Math.min(income.length - 1, s.t + 40)] ?? now;
    m.affordable.push(s.need <= s.cash + (later - now) + 1e-6);
  }
  return m;
}
