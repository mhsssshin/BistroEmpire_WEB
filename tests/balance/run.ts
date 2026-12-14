// npm run balance (BALANCE §4): bots play the real sim headless; every target row of BALANCE §3 that the built game can
// measure gets percentiles and pass/fail. Two kinds of runs:
//   session (V1, MINUTES): B1–B3, B5, B10, B11, B15, perf — the onboarding venue and the offline return;
//   game (V1 → V5, T22): B4, B6, B7, B9, B13, B14, B16 — venue times, cadence, gems over the whole game.
// Env: BOTS=casual,good  SEEDS=40 (sessions)  GAME_SEEDS=<SEEDS>  GAME=0 (skip the game rows)  MINUTES=30  FROM=<seed>
// REPORT=<path>. admax (T23): good + every rewarded offer through the real AdFlow — game rows only (B8, B12, B16).
// noad: good never watches ads (ads unavailable changes nothing for it), so B9's noad row reuses the good runs.
import { writeFileSync } from 'fs';
import { VENUE_1 } from '../../src/data/venues';
import type { BotName } from './bots';
import type { RunMetrics } from './metrics';
import { play } from './play';
import { playGame, type GameRun } from './game';

const env = (k: string, d: string) => process.env[k] ?? d;
const BOTS = env('BOTS', 'casual,good,admax').split(',') as BotName[];
const SEEDS = Number(env('SEEDS', '40'));
const GAME_SEEDS = Number(env('GAME_SEEDS', String(SEEDS)));
const FROM = Number(env('FROM', '0'));
const MINUTES = Number(env('MINUTES', '30'));
const REPORT = env('REPORT', 'tests/balance-report.json');
const GAME = env('GAME', '1') !== '0';
/** BALANCE §3 B6 (active minutes per venue, good bot). */
const B6: [number, number][] = [[10, 14], [15, 22], [22, 32], [30, 45], [45, 70]];

const pct = (xs: number[], p: number) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))]!;
};
const median = (xs: number[]) => pct(xs, 50);
const r1 = (x: number) => Math.round(x * 10) / 10;
/** A purchase = one shopping visit: buys within 10 s of the previous one are the same visit (the bot buys ×1 per think
 *  where a person presses ×10 / MAX once). Gaps run from the end of a visit to the start of the next. */
function visitGaps(ts: number[], until: number): number[] {
  const g: number[] = [];
  let end = 0;
  for (const t of ts) { if (t > until) break; if (end === 0 || t - end > 10) g.push(t - end); end = t; }
  g.push(Math.max(0, until - end));
  return g;
}

/** The longest gap between shopping visits in a game: seconds, and where the next purchase happened. */
function longestGap(g: GameRun): string {
  let best = 0, at = '';
  for (let i = 1; i < g.purchases.length; i++) {
    const d = g.purchases[i]! - g.purchases[i - 1]!;
    if (d > best) { best = d; at = `${g.purchaseAt[i]} @${r1(g.purchases[i]! / 60)} min`; }
  }
  return `${r1(best)} s → ${at}`;
}

interface Row { id: string; bot: string; venue: number; target: string; value: string; pass: boolean | 'pending' }
const rows: Row[] = [];
const row = (id: string, bot: string, venue: number, target: string, value: string, pass: boolean | 'pending') =>
  rows.push({ id, bot, venue, target, value, pass });
const started = Date.now();

// ---------------------------------------------------------------- sessions (Venue 1)
const sessions: Record<string, RunMetrics[]> = {};
for (const bot of BOTS) {
  if (bot === 'admax') continue;                          // the V1 session rows are the good bot's (no ads in them)
  const ms: RunMetrics[] = [];
  for (let s = FROM; s < FROM + SEEDS; s++) ms.push(play(bot, s, MINUTES, VENUE_1));
  sessions[bot] = ms;
  const isGood = bot !== 'casual';
  const fs = ms.map((m) => m.firstServe ?? Infinity);
  row('B1', bot, 1, isGood ? 'first serve p95 ≤ 10 s' : 'first serve p95 ≤ 20 s', `p50 ${r1(median(fs))} s, p95 ${r1(pct(fs, 95))} s`, pct(fs, 95) <= (isGood ? 10 : 20));
  if (isGood) {
    const fp = ms.map((m) => m.firstPad ?? Infinity);
    row('B2', bot, 1, 'first pad p95 ≤ 25 s', `p50 ${r1(median(fp))} s, p95 ${r1(pct(fp, 95))} s`, pct(fp, 95) <= 25);
    const fh = ms.map((m) => m.firstHire ?? Infinity);
    row('B3', bot, 1, 'first hire 90–150 s (p10–p90)', `p10 ${r1(pct(fh, 10))} s, p50 ${r1(median(fh))} s, p90 ${r1(pct(fh, 90))} s`, pct(fh, 10) >= 90 && pct(fh, 90) <= 150);
    const share = ms.map((m) => m.affordable.filter(Boolean).length / Math.max(1, m.affordable.length));
    row('B5', bot, 1, 'affordable within 40 s in ≥ 90% of samples (p10 seed)', `p10 ${r1(pct(share, 10) * 100)}%, p50 ${r1(median(share) * 100)}%`, pct(share, 10) >= 0.9);
    // offline pays staff-only income (PRD §3.4): measured at leave against that income, on seeds that have it
    const auto = ms.filter((m) => m.autoIncomePerSec > 0);
    const ratio = auto.map((m) => m.offline8h / m.autoIncomePerSec / 60);
    const vsAll = auto.map((m) => m.offline8h / Math.max(1e-9, m.incomePerSec) / 60);
    row('B10', bot, 1, '8 h claim = 30–60 min of staff income; 20 h = 8 h', `p50 ${r1(median(ratio))} min of staff income (${r1(median(vsAll))} min of all `
      + `income) on ${auto.length}/${ms.length} seeds with staff income`,
      auto.length > 0 && pct(ratio, 10) >= 30 && pct(ratio, 90) <= 60 && ms.every((m) => m.offline20h === m.offline8h));
    const buys = auto.map((m) => m.returnBuys);
    row('B11', bot, 1, '8 h claim buys ≥ 3 purchases (p10, seeds with staff income)', `p10 ${pct(buys, 10)}, p50 ${median(buys)}`, auto.length > 0 && pct(buys, 10) >= 3);
  }
  const sad = ms.reduce((a, m) => a + m.sad, 0), sp = ms.reduce((a, m) => a + m.spawned, 0);
  row('B15', bot, 1, isGood ? 'sad leaves < 5%' : 'sad leaves < 15%', `${r1((100 * sad) / Math.max(1, sp))}% of ${sp}`, sad / Math.max(1, sp) < (isGood ? 0.05 : 0.15));
  const per20 = (median(ms.map((m) => m.ms)) / MINUTES) * 20;
  row('perf', bot, 1, '20-min V1 session < 10 s', `${r1(per20 / 1000)} s per 20 min`, per20 < 10000);
}

// ---------------------------------------------------------------- full game (Venue 1 → 5)
const games: Record<string, GameRun[]> = {};
if (GAME) {
  for (const bot of BOTS) {
    const gs: GameRun[] = [];
    for (let s = FROM; s < FROM + GAME_SEEDS; s++) gs.push(await playGame(bot, s, bot === 'casual' ? 420 : 300));
    games[bot] = gs;
    if (bot === 'admax') {
      // B12: rewarded ads per 15 active minutes after minute 2 (whole game, per seed); B16 with every ad taken
      const per15 = gs.map((g) => { const end = g.venueSec.reduce((a, b) => a + b, 0); return (g.ads.filter((t) => t >= 120).length / Math.max(1, end - 120)) * 900; });
      const first = gs.map((g) => g.ads.filter((t) => t >= 120 && t < 1020).length);
      row('B12', bot, 0, '3–6 rewarded ads per 15 min after minute 2 (p50)', `p10 ${r1(pct(per15, 10))}, p50 ${r1(median(per15))}, p90 ${r1(pct(per15, 90))} per 15 min; minutes 2–17: p50 ${median(first)}`, median(per15) >= 3 && median(per15) <= 6);
      row('B16', bot, 0, 'whole game: cash finite and < 1e30', `max ${Math.max(...gs.map((g) => g.maxCash)).toExponential(2)}`, gs.every((g) => g.finite && g.maxCash < 1e30));
      continue;
    }
    const isGood = bot !== 'casual';
    // B4 / B13: shopping visits over the first 30 min of the game; the whole game for dead ends
    const g30 = gs.map((g) => visitGaps(g.purchases, 30 * 60));
    const medGap = median(g30.map((g) => median(g))), maxGap = g30.map((g) => Math.max(...g));
    if (isGood) row('B4', bot, 0, 'first 30 min: visit gap median 15–40 s, max ≤ 120 s (p95)', `median ${r1(medGap)} s, max p95 ${r1(pct(maxGap, 95))} s`, medGap >= 15 && medGap <= 40 && pct(maxGap, 95) <= 120);
    else row('B4', bot, 0, 'first 30 min: max visit gap ≤ 150 s (p95)', `median ${r1(medGap)} s, max p95 ${r1(pct(maxGap, 95))} s`, pct(maxGap, 95) <= 150);
    const all = gs.map((g) => Math.max(...visitGaps(g.purchases, g.venueSec.reduce((a, b) => a + b, 0))));
    const win = isGood ? 180 : 300;
    row('B13', bot, 0, `no ${win / 60}-min window without a purchase (whole game, all seeds)`, `max gap ${r1(Math.max(...all))} s`, Math.max(...all) <= win);
    if (isGood) {
      for (let v = 0; v < 5; v++) {
        const t = gs.map((g) => (g.venueSec[v] ?? Infinity) / 60);
        const [lo, hi] = B6[v]!;
        row('B6', bot, v + 1, `V${v + 1} ${lo}–${hi} active min (p50)`, `p10 ${r1(pct(t, 10))}, p50 ${r1(median(t))}, p90 ${r1(pct(t, 90))} min`, median(t) >= lo && median(t) <= hi);
      }
      const h = { seats: 0, kitchen: 0, food: 0, tables: 0 };
      for (const g of gs) for (const k of Object.keys(h) as (keyof typeof h)[]) h[k] += g.hints[k];
      const tot = Object.values(h).reduce((a, b) => a + b, 0) || 1;
      const sh = (k: keyof typeof h) => h[k] / tot;
      row('B14', bot, 0, 'V1–V3: kitchen, tables ≥ 10%, food ≥ 5% of shown hints', `kitchen ${r1(sh('kitchen') * 100)}%, food ${r1(sh('food') * 100)}%, tables ${r1(sh('tables') * 100)}%, seats ${r1(sh('seats') * 100)}%`,
        sh('kitchen') >= 0.1 && sh('food') >= 0.05 && sh('tables') >= 0.1);
      // B9 is a noad row: without ads noad plays exactly like good until T23, so its runs are these
      const gph = gs.map((g) => { const sec = (g.venueSec[0] ?? 0) + (g.venueSec[1] ?? 0) + (g.venueSec[2] ?? 0); return sec > 0 ? ((g.gems[0]! + (g.gems[1] ?? 0) + (g.gems[2] ?? 0)) / sec) * 3600 : 0; });
      row('B9', 'noad', 0, 'V1–V3: ≥ 60◆ per active hour without ads (p10)', `p10 ${r1(pct(gph, 10))}, p50 ${r1(median(gph))}◆/h; boosts p50 ${median(gs.map((g) => g.boosts))} (noad = good: no ads)`, pct(gph, 10) >= 60);
      row('B16', bot, 0, 'whole game: cash finite and < 1e30', `max ${Math.max(...gs.map((g) => g.maxCash)).toExponential(2)}`, gs.every((g) => g.finite && g.maxCash < 1e30));
    }
  }
  if (games.good && games.casual) {
    for (let v = 0; v < 5; v++) {
      const g = median(games.good.map((x) => x.venueSec[v] ?? Infinity)), c = median(games.casual.map((x) => x.venueSec[v] ?? Infinity));
      row('B7', 'casual', v + 1, `V${v + 1} casual ≤ 2.25× good (p50)`, `${r1(c / 60)} vs ${r1(g / 60)} min = ${(c / g).toFixed(2)}×`, c / g <= 2.25);
    }
  }
}
if (games.good && games.admax) {
  for (let v = 0; v < 5; v++) {
    const g = median(games.good.map((x) => x.venueSec[v] ?? Infinity)), a = median(games.admax.map((x) => x.venueSec[v] ?? Infinity));
    row('B8', 'admax', v + 1, `V${v + 1} admax ≥ 0.45× good (p50)`, `${r1(a / 60)} vs ${r1(g / 60)} min = ${(a / g).toFixed(2)}×`, a / g >= 0.45);
  }
}

const failed = rows.filter((r) => r.pass === false);
const out = { date: new Date().toISOString(), seeds: SEEDS, gameSeeds: GAME ? GAME_SEEDS : 0, from: FROM, minutes: MINUTES, bots: BOTS,
  wallMs: Date.now() - started, rows,
  sessions: Object.fromEntries(Object.entries(sessions).map(([k, ms]) => [k, ms.map((m) => ({ seed: m.seed, firstServe: m.firstServe,
    firstPad: m.firstPad, firstHire: m.firstHire, purchases: m.purchases.length, sad: m.sad, spawned: m.spawned, incomePerSec: r1(m.incomePerSec),
    ms: Math.round(m.ms) }))])),
  games: Object.fromEntries(Object.entries(games).map(([k, gs]) => [k, gs.map((g) => ({ seed: g.seed, venueMin: g.venueSec.map((x) => r1(x / 60)),
    starMin: g.starSec.map((v) => v.map((x) => r1(x / 60))), gems: g.gems, boosts: g.boosts, ads: g.ads.length, maxGap: longestGap(g), ms: Math.round(g.ms) }))])) };
writeFileSync(REPORT, JSON.stringify(out, null, 1) + '\n');
for (const r of rows) console.log(`${r.pass === 'pending' ? '....' : r.pass ? 'PASS' : 'FAIL'} ${r.id.padEnd(5)} ${r.bot.padEnd(6)} ${(r.venue ? 'V' + r.venue : '  ').padEnd(3)} ${r.target.padEnd(58)} ${r.value}`);
console.log(`\n${failed.length ? 'FAILED' : 'ALL PASSED'}: ${rows.filter((r) => r.pass === true).length} pass, ${failed.length} fail, ${rows.filter((r) => r.pass === 'pending').length} pending (${((Date.now() - started) / 1000).toFixed(1)} s) -> ${REPORT}`);
process.exit(failed.length ? 1 : 0);
