// npm run balance (BALANCE §4): bots play the real sim headless; every target row of BALANCE §3 that the built game can
// measure gets percentiles and pass/fail. Env: BOTS=casual,good,admax,noad  VENUES=1  SEEDS=40  MINUTES=30
// FROM=<seed index> (sandbox-friendly subsets). Writes tests/balance-report.json (or REPORT=<path>).
// Rows that need later cards (V2+ venues T17, offline T18, gems T20, ads T23) are reported as "pending" with the card.
import { writeFileSync } from 'fs';
import { VENUE_1 } from '../../src/data/venues';
import type { BotName } from './bots';
import type { RunMetrics } from './metrics';
import { play } from './play';

const env = (k: string, d: string) => process.env[k] ?? d;
const BOTS = env('BOTS', 'casual,good,admax,noad').split(',') as BotName[];
const VENUES = env('VENUES', '1').split(',').map(Number);
const SEEDS = Number(env('SEEDS', '40'));
const FROM = Number(env('FROM', '0'));
const MINUTES = Number(env('MINUTES', '30'));
const REPORT = env('REPORT', 'tests/balance-report.json');

const pct = (xs: number[], p: number) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))]!;
};
const median = (xs: number[]) => pct(xs, 50);
const gaps = (ts: number[], until: number) => {
  const g: number[] = [];
  let last = 0;
  for (const t of ts) { if (t > until) break; g.push(t - last); last = t; }
  g.push(until - last);
  return g;
};
const r1 = (x: number) => Math.round(x * 10) / 10;

interface Row { id: string; bot: BotName; venue: number; target: string; value: string; pass: boolean | 'pending' }
const rows: Row[] = [];
const runs: Record<string, RunMetrics[]> = {};
const started = Date.now();
for (const venue of VENUES) {
  if (venue !== 1) { console.log(`venue ${venue}: pending T17 (only Venue 1 is built)`); continue; }
  for (const bot of BOTS) {
    const ms: RunMetrics[] = [];
    for (let s = FROM; s < FROM + SEEDS; s++) ms.push(play(bot, s, MINUTES, VENUE_1));
    runs[`${bot}-v${venue}`] = ms;
    const row = (id: string, target: string, value: string, pass: boolean | 'pending') => rows.push({ id, bot, venue, target, value, pass });
    const fs = ms.map((m) => m.firstServe ?? Infinity);
    const isGood = bot !== 'casual';
    row('B1', isGood ? 'first serve p95 ≤ 10 s' : 'first serve p95 ≤ 20 s', `p50 ${r1(median(fs))} s, p95 ${r1(pct(fs, 95))} s`, pct(fs, 95) <= (isGood ? 10 : 20));
    if (isGood) {
      const fp = ms.map((m) => m.firstPad ?? Infinity);
      row('B2', 'first pad p95 ≤ 25 s', `p50 ${r1(median(fp))} s, p95 ${r1(pct(fp, 95))} s`, pct(fp, 95) <= 25);
      const fh = ms.map((m) => m.firstHire ?? Infinity);
      row('B3', 'first hire 90–150 s (p10–p90)', `p10 ${r1(pct(fh, 10))} s, p50 ${r1(median(fh))} s, p90 ${r1(pct(fh, 90))} s`, pct(fh, 10) >= 90 && pct(fh, 90) <= 150);
    }
    const g30 = ms.map((m) => gaps(m.purchases, Math.min(30, MINUTES) * 60));
    const medGap = median(g30.map((g) => median(g))), maxGap = g30.map((g) => Math.max(...g));
    if (isGood) row('B4', 'gap median 20–40 s, max ≤ 90 s (p95)', `median ${r1(medGap)} s, max p95 ${r1(pct(maxGap, 95))} s`, medGap >= 20 && medGap <= 40 && pct(maxGap, 95) <= 90);
    else row('B4', 'max gap ≤ 150 s (p95)', `median ${r1(medGap)} s, max p95 ${r1(pct(maxGap, 95))} s`, pct(maxGap, 95) <= 150);
    if (isGood) {
      const share = ms.map((m) => m.affordable.filter(Boolean).length / Math.max(1, m.affordable.length));
      row('B5', 'affordable within 40 s in ≥ 90% of samples (p10 seed)', `p10 ${r1(pct(share, 10) * 100)}%, p50 ${r1(median(share) * 100)}%`, pct(share, 10) >= 0.9);
      const vd = ms.map((m) => (m.venueDoneSec ?? Infinity) / 60);
      row('B6', 'V1 all pads 10–14 active min (p50)', `p10 ${r1(pct(vd, 10))}, p50 ${r1(median(vd))}, p90 ${r1(pct(vd, 90))} min`, median(vd) >= 10 && median(vd) <= 14);
    }
    const win = isGood ? 180 : 240;
    row('B13', `no ${win / 60}-min window without a purchase (all seeds)`, `max gap ${r1(Math.max(...maxGap))} s`, Math.max(...maxGap) <= win);
    if (isGood) {
      const h = { seats: 0, kitchen: 0, food: 0, tables: 0 };
      for (const m of ms) for (const k of Object.keys(h) as (keyof typeof h)[]) h[k] += m.hints[k];
      const tot = Object.values(h).reduce((a, b) => a + b, 0) || 1;
      const sh = (k: keyof typeof h) => h[k] / tot;
      row('B14', 'kitchen, food, tables each ≥ 10% of shown hints', `kitchen ${r1(sh('kitchen') * 100)}%, food ${r1(sh('food') * 100)}%, tables ${r1(sh('tables') * 100)}%, seats ${r1(sh('seats') * 100)}%`,
        sh('kitchen') >= 0.1 && sh('food') >= 0.1 && sh('tables') >= 0.1);
    }
    const sad = ms.reduce((a, m) => a + m.sad, 0), sp = ms.reduce((a, m) => a + m.spawned, 0);
    row('B15', isGood ? 'sad leaves < 5%' : 'sad leaves < 15%', `${r1((100 * sad) / Math.max(1, sp))}% of ${sp}`, sad / Math.max(1, sp) < (isGood ? 0.05 : 0.15));
    const fin = ms.every((m) => Number.isFinite(m.finalCash) && m.finalCash < 1e30);
    row('B16', 'cash finite and < 1e30', `max ${Math.max(...ms.map((m) => m.finalCash)).toExponential(2)}`, fin);
    const per20 = (median(ms.map((m) => m.ms)) / MINUTES) * 20;
    row('perf', '20-min V1 session < 10 s', `${r1(per20 / 1000)} s per 20 min`, per20 < 10000);
    if (bot === 'noad') {
      const gph = ms.map((m) => (m.gemsEarned / MINUTES) * 60);
      const ph = (f: (m: RunMetrics) => number) => r1(median(ms.map((m) => (f(m) / MINUTES) * 60)));
      row('B9', '≥ 60◆ per active hour without ads (p10)', `p10 ${r1(pct(gph, 10))}, p50 ${r1(median(gph))}◆/h (stars ${ph((m) => m.starGems)}, achievements ${ph((m) => m.achGems)}, missions ${ph((m) => m.gemsEarned - m.starGems - m.achGems)})`,
        pct(gph, 10) >= 60);
    }
    if (isGood) {
      // offline pays staff-only income (PRD §3.4): measured at leave against that income, on seeds that have it
      // (a cashier banks runner-served stacks); the share of seeds without automation is printed, by design they get 0
      const auto = ms.filter((m) => m.autoIncomePerSec > 0);
      const ratio = auto.map((m) => m.offline8h / m.autoIncomePerSec / 60);
      const vsAll = auto.map((m) => m.offline8h / Math.max(1e-9, m.incomePerSec) / 60);
      row('B10', '8 h claim = 30–60 min of staff income; 20 h = 8 h', `p50 ${r1(median(ratio))} min of staff income (${r1(median(vsAll))} min of all `
        + `income) on ${auto.length}/${ms.length} seeds with staff income`,
        auto.length > 0 && pct(ratio, 10) >= 30 && pct(ratio, 90) <= 60 && ms.every((m) => m.offline20h === m.offline8h));
      const buys = auto.map((m) => m.returnBuys);
      row('B11', '8 h claim buys ≥ 3 purchases (p10, seeds with staff income)', `p10 ${pct(buys, 10)}, p50 ${median(buys)}`,
        auto.length > 0 && pct(buys, 10) >= 3);
    }
    if (bot === 'admax' || bot === 'noad') row('ads', 'ads, gems, boosts', 'pending T19–T23: plays as good', 'pending');
  }
}
for (const id of ['B7', 'B8', 'B12']) {
  const card = { B7: 'T22', B8: 'T23', B12: 'T23' }[id]!;
  rows.push({ id, bot: 'good', venue: 0, target: 'see BALANCE §3', value: `pending ${card}`, pass: 'pending' });
}

const failed = rows.filter((r) => r.pass === false);
const out = { date: new Date().toISOString(), seeds: SEEDS, from: FROM, minutes: MINUTES, bots: BOTS, venues: VENUES,
  wallMs: Date.now() - started, rows,
  runs: Object.fromEntries(Object.entries(runs).map(([k, ms]) => [k, ms.map((m) => ({ seed: m.seed, firstServe: m.firstServe,
    firstPad: m.firstPad, firstHire: m.firstHire, purchases: m.purchases.length, venueDoneSec: m.venueDoneSec, sad: m.sad,
    spawned: m.spawned, incomePerSec: r1(m.incomePerSec), ms: Math.round(m.ms) }))])) };
writeFileSync(REPORT, JSON.stringify(out, null, 1) + '\n');
for (const r of rows) console.log(`${r.pass === 'pending' ? '....' : r.pass ? 'PASS' : 'FAIL'} ${r.id.padEnd(5)} ${r.bot.padEnd(6)} ${r.target.padEnd(52)} ${r.value}`);
console.log(`\n${failed.length ? 'FAILED' : 'ALL PASSED'}: ${rows.filter((r) => r.pass === true).length} pass, ${failed.length} fail, ${rows.filter((r) => r.pass === 'pending').length} pending (${((Date.now() - started) / 1000).toFixed(1)} s) -> ${REPORT}`);
process.exit(failed.length ? 1 : 0);
