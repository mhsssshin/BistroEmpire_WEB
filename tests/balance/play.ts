// One bot session on the real sim: collects the metrics BALANCE §3 needs (first serve / pad / hire, purchases, sad
// leaves, hint shares, B5 affordability samples, wall time).
import type { VenueDef } from '../../src/data/types';
import { World } from '../../src/sim/World';
import { computeOffline } from '../../src/sim/offline';
import { claimAchievement, claimMission, drawMissions, trackProgress } from '../../src/sim/missions';
import { ACHIEVEMENTS } from '../../src/data/missions';
import { Bot, options, type BotName } from './bots';
import { cheapestCost, type RunMetrics } from './metrics';

const HZ = 60;

export function play(bot: BotName, seed: number, minutes: number, def: VenueDef): RunMetrics {
  const w = new World(1000 + seed);
  w.loadVenue(def);
  const b = new Bot(bot);
  const m: RunMetrics = { seed, firstServe: null, firstPad: null, firstHire: null, purchases: [], spawned: 0, sad: 0,
    hints: { seats: 0, kitchen: 0, food: 0, tables: 0, none: 0 }, affordable: [], ms: 0, padsDone: 0, venueDoneSec: null,
    finalCash: 0, incomePerSec: 0, gemsEarned: 0, starGems: 0, achGems: 0, boosts: 0, autoIncomePerSec: 0, offline8h: 0, offline20h: 0, returnBuys: 0 };
  const income: number[] = [];          // cumulative banked cash at each second
  const samples: { t: number; cash: number; need: number }[] = [];
  const t0 = performance.now();
  const total = minutes * 60 * HZ;
  const padCount = def.layout.pads.length;
  // T20: one day's missions + achievements, claimed as soon as done. Spending gems on boosts (BALANCE §3 good bot)
  // switches on with the full-game retune in T22: the venue pacing rows are still tuned without boosts
  const prog = { daily: { missions: drawMissions(`2027-01-${String((seed % 28) + 1).padStart(2, '0')}`, seed).map((x) => ({ id: x.id, progress: 0, claimed: false })) },
    achievements: {} as Record<string, { progress: number; claimed: boolean }> };
  const claimedAch = new Set<string>();
  const usesGems = process.env.BOOSTS === '1' && bot !== 'casual';
  for (let i = 0; i < total; i++) {
    const g0 = w.state.gems;
    w.tick(b.step(w));
    if (w.state.gems > g0) { m.gemsEarned += w.state.gems - g0; m.starGems += w.state.gems - g0; }   // star gems
    const tick = w.state.tick;
    const evs = w.drainEvents();
    trackProgress(prog, evs, { dtSec: 1 / HZ, rush: w.state.rush.kind !== null, priceMult: def.priceMult,
      starsTotal: w.state.venue?.stars ?? 0, venueIndex: def.index, crates: 0 });
    if (tick % HZ === 0) {
      let g = 0;
      prog.daily.missions.forEach((_, k) => { g += claimMission(prog, k, def.priceMult); });
      for (const a of ACHIEVEMENTS) g += claimAchievement(prog, a.id);
      w.state.gems += g; m.gemsEarned += g;
      m.achGems += ACHIEVEMENTS.reduce((a, x) => a + (prog.achievements[x.id]?.claimed && !claimedAch.has(x.id) ? (claimedAch.add(x.id), x.rewardGems) : 0), 0);
      if (usesGems && w.execute({ kind: 'buyBoost' }).ok) m.boosts++;
    }
    for (const e of evs) {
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
  // B10/B11: leave now; come back after 8 h / 20 h and claim 1×; how many purchases does the 8 h claim alone buy?
  m.autoIncomePerSec = w.autoIncomePerSec();
  const away = (h: number) => computeOffline({ now: h * 3600e3, lastSavedAt: 0, autoIncomePerSec: m.autoIncomePerSec, royaltyPerSec: 0 }).amount;
  m.offline8h = away(8); m.offline20h = away(20);
  w.state.cash = m.offline8h;
  const padsBought = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const o = options(w).filter((x) => x.cost <= w.state.cash && !(x.pad && padsBought.has(x.pad.id))).sort((a, b) => a.cost - b.cost)[0];
    if (!o) break;
    if (o.cmd) { if (!w.execute(o.cmd).ok) break; } else if (o.pad) { w.state.cash -= o.cost; padsBought.add(o.pad.id); }
    m.returnBuys++;
  }
  return m;
}
