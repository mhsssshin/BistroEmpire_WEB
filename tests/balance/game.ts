// Full game (T22, BALANCE §3 B6–B9): one bot plays Venue 1 → 5 the way the app does — the real World, Progress and
// venueFlow (five stars + fee → open the next venue, cash resets, royalty), missions/achievements claimed when done,
// gems spent on 15◆ boosts by the good bots. Venue time = active seconds from entering it to opening the next one
// (Venue 5: to its fifth star). admax (T23) also takes every rewarded offer the moment the real AdFlow enables it
// (boost, investor, daily gems, crate; ads finish at once and take no active time); the wall clock follows sim time.
import { FakeClock } from '../../src/core/Clock';
import { newSave } from '../../src/core/SaveManager';
import { ACHIEVEMENTS } from '../../src/data/missions';
import { Progress } from '../../src/app/progress';
import { openCheck, openNextVenue } from '../../src/app/venueFlow';
import { claimAchievement, claimMission, drawMissions, trackProgress } from '../../src/sim/missions';
import { World } from '../../src/sim/World';
import { Bot, type BotName } from './bots';
import { AdFlow, type Placement } from '../../src/app/AdFlow';

const HZ = 60;

export interface GameRun {
  seed: number;
  /** Active seconds per venue (index 0 = Venue 1); missing = not finished within the cap. */
  venueSec: number[];
  /** Seconds into each venue when each star landed. */
  starSec: number[][];
  /** Gems earned per venue (stars, missions, achievements). */
  gems: number[];
  boosts: number;
  maxCash: number;
  /** Active seconds of every purchase (pads, levels, hires, upgrades) across the whole game. */
  purchases: number[];
  /** Venue (1–5) and stars at each purchase, for locating the longest gaps (B4/B13 diagnostics). */
  purchaseAt: string[];
  /** admax: active seconds of every rewarded ad watched (B12). */
  ads: number[];
  /** Bottleneck Hint samples (every 2 s after onboarding) in Venues 1–3 (B14). */
  hints: Record<'seats' | 'kitchen' | 'food' | 'tables' | 'none', number>;
  finite: boolean;
  ms: number;
}

const AD_PLACES: Placement[] = ['boost', 'investor', 'dailyGems', 'crate'];

export async function playGame(name: BotName, seed: number, capMinutes: number): Promise<GameRun> {
  const t0 = performance.now();
  const T0 = Date.UTC(2027, 0, 1, 9);
  const clock = new FakeClock(T0);
  const save = newSave(clock, 1000 + seed);
  const w = new World(1000 + seed);
  const progress = new Progress(save);
  progress.apply(w);
  let bot = new Bot(name);
  const run: GameRun = { seed, venueSec: [], starSec: [[]], gems: [0], boosts: 0, maxCash: 0, purchases: [], purchaseAt: [], ads: [], finite: true, ms: 0,
    hints: { seats: 0, kitchen: 0, food: 0, tables: 0, none: 0 } };
  const day = `2027-01-${String((seed % 28) + 1).padStart(2, '0')}`;
  const prog = { daily: { missions: drawMissions(day, seed).map((m) => ({ id: m.id, progress: 0, claimed: false })) },
    achievements: {} as Record<string, { progress: number; claimed: boolean }> };
  // gems → boosts (BALANCE §3): the good bots as soon as a grant is allowed; casual only when the boost is off
  const usesGems = process.env.BOOSTS !== '0';
  let venueStart = 0, starsBefore = 0;
  // admax: the real AdFlow; base income = cash banked over the last 30 s (the HUD's $/s), boost divided out by AdFlow
  const rate: [number, number][] = [];
  const flow = name === 'admax' ? new AdFlow({ adsAvailable: true, run: async () => ({ ok: true }) }, clock, save, w, () => {
    const a = rate[0], b = rate[rate.length - 1];
    return a && b && b[0] > a[0] ? ((b[1] - a[1]) * HZ) / (b[0] - a[0]) : 0;
  }, () => w.state.tick / HZ) : null;
  const total = capMinutes * 60 * HZ;
  for (let i = 0; i < total; i++) {
    const g0 = w.state.gems;
    w.tick(bot.step(w));
    const vi = run.venueSec.length;
    if (w.state.gems > g0) run.gems[vi]! += w.state.gems - g0;
    const evs = w.drainEvents();
    const tick = w.state.tick;
    for (const e of evs) {
      if (e.type === 'StarEarned') run.starSec[vi]!.push((tick - venueStart) / HZ);
      if ((e.type === 'PadUnlocked' || e.type === 'StationLeveled' || e.type === 'StaffHired' || e.type === 'StaffUpgraded')
        && run.purchases[run.purchases.length - 1] !== tick / HZ) {
        run.purchases.push(tick / HZ);
        run.purchaseAt.push(`V${w.venueDef!.index}★${w.state.venue?.stars ?? 0}`);
      }
    }
    trackProgress(prog, evs, { dtSec: 1 / HZ, rush: w.state.rush.kind !== null, priceMult: w.venueDef!.priceMult,
      starsTotal: starsBefore + (w.state.venue?.stars ?? 0), venueIndex: w.venueDef!.index, crates: 0 });
    if (tick % 120 === 1 && w.state.tutorial.done && w.venueDef!.index <= 3) run.hints[w.state.hint?.kind ?? 'none']++;
    if (tick % HZ !== 0) continue;
    clock.set(T0 + (tick / HZ) * 1000);
    if (flow) {
      rate.push([tick, w.state.stats.cashCollected]);
      while (rate.length > 31) rate.shift();
      for (const p of AD_PLACES) if (flow.offer(p).enabled && await flow.watch(p)) run.ads.push(tick / HZ);
    }
    let g = 0;
    prog.daily.missions.forEach((_, k) => { g += claimMission(prog, k, w.venueDef!.priceMult); });
    for (const a of ACHIEVEMENTS) g += claimAchievement(prog, a.id);
    w.state.gems += g; run.gems[vi]! += g;
    if (usesGems && (name !== 'casual' || w.state.boostTicks === 0) && w.execute({ kind: 'buyBoost' }).ok) run.boosts++;
    run.maxCash = Math.max(run.maxCash, w.state.cash);
    if (!Number.isFinite(w.state.cash) || Number.isNaN(w.state.cash)) run.finite = false;
    const stars = w.state.venue?.stars ?? 0;
    if (stars >= 5) {
      if (w.venueDef!.index === 5) { run.venueSec.push((tick - venueStart) / HZ); break; }
      bot.hold = true;
      const chk = openCheck(w, save);
      if (chk?.ok && openNextVenue(w, progress, save)) {
        run.venueSec.push((tick - venueStart) / HZ);
        run.starSec.push([]); run.gems.push(0);
        starsBefore += 5;
        venueStart = tick;
        bot = new Bot(name);
      }
    }
  }
  run.ms = performance.now() - t0;
  return run;
}
