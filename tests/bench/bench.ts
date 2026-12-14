// npm run bench (TEST_PLAN §5, AGENTS §4): the sim's worst case — Venue 5, every station Lv 100, full staff (4 chefs,
// 6 runners, 3 cashiers, upgraded), a Lunch Rush the whole time, arrivals as fast as the venue allows — 3,600 ticks
// after a 600-tick warm-up. Pass: p95 ≤ 2 ms per tick. Writes tests/bench-report.json (with the machine).
import { writeFileSync } from 'fs';
import { cpus, platform, totalmem } from 'os';
import { newVenueSave } from '../../src/core/SaveManager';
import { venueStateFromSave } from '../../src/app/progress';
import { venueById } from '../../src/data/venues';
import { makeIntent } from '../../src/sim/input';
import { World } from '../../src/sim/World';

const base = venueById('skyline-bistro');
if (!base) throw new Error('venue 5 missing');
const def = { ...base, spawn: { ...base.spawn, baseIntervalSec: 1 } };
const vs = newVenueSave();
vs.padsDone = def.layout.pads.map((p) => p.id);
def.stations.forEach((id) => { vs.stationLevels[id] = 100; vs.staff.chef[id] = { speed: 0, cook: 10 }; });
vs.staff.runner = Array.from({ length: 6 }, () => ({ speed: 10, carry: 4 }));
vs.staff.cashier = Array.from({ length: 3 }, () => ({ speed: 10, settle: 10 }));
const w = new World(99);
w.loadVenue(def, venueStateFromSave(def, vs));
w.state.tutorial.done = true;
const rush = () => { const r = w.state.rush; r.kind = 'lunch-rush'; r.endsAt = w.state.tick + 600; r.nextAt = w.state.tick + 10_000; };
const times: number[] = [];
let maxCustomers = 0;
for (let i = 0; i < 4200; i++) {
  if (w.state.rush.kind === null) rush();
  const it = makeIntent(Math.cos(i / 90), Math.sin(i / 70));
  const t0 = performance.now();
  w.tick(it);
  w.drainEvents();
  const dt = performance.now() - t0;
  if (i >= 600) times.push(dt);
  maxCustomers = Math.max(maxCustomers, w.state.customers.length);
}
times.sort((a, b) => a - b);
const q = (p: number) => times[Math.min(times.length - 1, Math.ceil(p * times.length) - 1)]!;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const report = {
  date: new Date().toISOString(), ticks: times.length, p50Ms: r3(q(0.5)), p95Ms: r3(q(0.95)), p99Ms: r3(q(0.99)), maxMs: r3(times[times.length - 1]!),
  meanMs: r3(times.reduce((a, b) => a + b, 0) / times.length), maxCustomers, served: w.state.stats.served,
  machine: { cpu: cpus()[0]?.model ?? '?', cores: cpus().length, platform: platform(), memGB: Math.round(totalmem() / 2 ** 30), node: (process as unknown as { version: string }).version },
  budgetMs: 2, pass: q(0.95) <= 2,
};
writeFileSync('tests/bench-report.json', JSON.stringify(report, null, 1) + '\n');
console.log(`${report.pass ? 'PASS' : 'FAIL'} sim tick V5 worst case: p50 ${report.p50Ms} ms, p95 ${report.p95Ms} ms, p99 ${report.p99Ms} ms, max ${report.maxMs} ms `
  + `(${report.ticks} ticks, ≤ ${maxCustomers} customers, ${report.served} served) on ${report.machine.cpu}`);
process.exit(report.pass ? 0 : 1);
