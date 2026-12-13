// T05: player movement is frame-rate independent and replays bit-for-bit from an input log (TEST_PLAN §2).
import { test, eq, assert } from './harness';
import { Engine } from '../src/core/Engine';
import { Rng } from '../src/core/Rng';
import { balance } from '../src/data/balance';
import { VENUE_1 } from '../src/data/venues';
import { fits } from '../src/sim/agents/Player';
import { InputLog, makeIntent, type MoveIntent } from '../src/sim/input';
import { World } from '../src/sim/World';

const HZ = [30, 60, 144, 165, 240];

function venueWorld(seed = 11): World { const w = new World(seed); w.loadVenue(VENUE_1); return w; }

/**
 * Drive a real Engine with a fake rAF for `sec` seconds of frames at `hz`, holding `intent`.
 * The intent comes from the same per-tick callback as in main.ts.
 */
function holdFor(intent: MoveIntent, hz: number, sec: number): World {
  const w = venueWorld();
  let pending = null as ((t: number) => void) | null;
  const e = new Engine({ raf: (cb) => { pending = cb; }, now: () => 0 }, { tick: () => w.tick(intent), render: () => {} });
  e.start();
  let t = 1000;
  const frames = Math.round(hz * sec);
  for (let i = 0; i <= frames; i++) { const f = pending; pending = null; f?.(t); t += 1000 / hz; }
  return w;
}

test('player: holding W / D / S+D for 2 s gives 120 ticks and the same position at 30/60/144/165/240 Hz', () => {
  for (const [name, intent] of [['W', makeIntent(0, -1)], ['D', makeIntent(1, 0)], ['S+D', makeIntent(Math.SQRT1_2, Math.SQRT1_2)]] as const) {
    const ref = holdFor(intent, 60, 2);
    eq(ref.tickCount, 120, `${name} 60 Hz ticks`);
    for (const hz of HZ) {
      const w = holdFor(intent, hz, 2);
      eq(w.tickCount, 120, `${name} ${hz} Hz ticks`);
      eq(w.state.player?.x, ref.state.player?.x, `${name} ${hz} Hz x`);
      eq(w.state.player?.y, ref.state.player?.y, `${name} ${hz} Hz y`);
    }
  }
});

test('player: D for 120 ticks on an open row moves speed × 2 s tiles; W stops flush under the counter', () => {
  const d = venueWorld();
  const x0 = d.state.player?.x ?? 0;
  for (let i = 0; i < 120; i++) d.tick(makeIntent(1, 0));
  assert(Math.abs((d.state.player?.x ?? 0) - x0 - balance.player.speed * 2) < 1e-9, `moved ${(d.state.player?.x ?? 0) - x0}`);
  const w = venueWorld();
  for (let i = 0; i < 120; i++) w.tick(makeIntent(0, -1));
  // row 2 is the counter (not walkable), so the body stops at y = 3 + radius
  assert(Math.abs((w.state.player?.y ?? 0) - (3 + balance.player.radius)) < 1e-9, `y ${w.state.player?.y}`);
});

test('player: pushing diagonally into a wall slides along it', () => {
  const w = venueWorld();
  for (let i = 0; i < 30; i++) w.tick(makeIntent(0, -1)); // against the counter
  const p = w.state.player;
  const x0 = p?.x ?? 0, y0 = p?.y ?? 0;
  for (let i = 0; i < 30; i++) w.tick(makeIntent(Math.SQRT1_2, -Math.SQRT1_2));
  assert((p?.x ?? 0) - x0 > 1, `slid ${(p?.x ?? 0) - x0} tiles`);
  eq(p?.y, y0, 'stays flush');
});

test('player: tables, walls and the map edge are never entered (random 3000-tick walk)', () => {
  const w = venueWorld(5);
  const r = new Rng(77);
  let intent = makeIntent(0, 0), visited = new Set<string>();
  for (let t = 0; t < 3000; t++) {
    if (t % 25 === 0) { const a = r.next() * Math.PI * 2; intent = makeIntent(Math.cos(a), Math.sin(a)); }
    w.tick(intent);
    const p = w.state.player;
    assert(!!p && !!w.grid && fits(w.grid, p.x, p.y), `tick ${t}: inside a blocked tile at ${p?.x},${p?.y}`);
    if (p) visited.add(`${Math.floor(p.x)},${Math.floor(p.y)}`);
  }
  assert(visited.size > 25, `only ${visited.size} tiles visited`);
});

/** Seeded autopilot log: direction changes every 10–60 ticks, with idle stretches. */
function scriptedLog(seed: number, ticks: number): InputLog {
  const r = new Rng(seed), log = new InputLog();
  for (let t = 0; t < ticks;) {
    const a = r.next() * Math.PI * 2, m = r.chance(0.2) ? 0 : r.range(0.3, 1);
    log.push(t, makeIntent(Math.cos(a) * m, Math.sin(a) * m));
    t += 10 + r.int(50);
  }
  return log;
}

/** Replay a log with the given frame durations through an Engine; return per-tick hashes. */
function replay(log: InputLog, frameDts: number[]): string[] {
  const w = venueWorld(3), hashes: string[] = [];
  let pending = null as ((t: number) => void) | null;
  const e = new Engine({ raf: (cb) => { pending = cb; }, now: () => 0 }, {
    tick: () => { w.tick(log.at(w.tickCount)); hashes.push(w.hash()); }, render: () => {},
  });
  e.start();
  let t = 1000;
  for (const dt of [0, ...frameDts]) { t += dt * 1000; const f = pending; pending = null; f?.(t); }
  return hashes;
}
const fixedFrames = (hz: number, sec: number) => Array.from({ length: Math.round(hz * sec) }, () => 1 / hz);

test('determinism: a 20 s input log replays with identical per-tick hashes at 30/144/165/240 Hz, jitter and a hitch', () => {
  const log = scriptedLog(42, 1200);
  const base = replay(log, fixedFrames(60, 20));
  eq(base.length, 1200, 'baseline ticks');
  const patterns: [string, number[]][] = HZ.filter((h) => h !== 60).map((h) => [`${h} Hz`, fixedFrames(h, 20)]);
  const r = new Rng(9), jitter: number[] = [];
  for (let s = 0; s < 20;) { const dt = 1 / r.range(50, 200); jitter.push(dt); s += dt; }
  patterns.push(['jitter', jitter]);
  // a 0.3 s hitch is capped at 0.25 s (15 ticks) by design; pad with frames until the same tick count is reached
  patterns.push(['hitch', [...fixedFrames(60, 5), 0.3, ...fixedFrames(60, 15.2)]]);
  for (const [name, frames] of patterns) {
    const h = replay(log, frames);
    assert(h.length >= 1199, `${name}: ${h.length} ticks`);
    const n = Math.min(h.length, base.length);
    for (let i = 0; i < n; i++) if (h[i] !== base[i]) { assert(false, `${name}: hash differs at tick ${i}`); break; }
  }
});

test('input log: run-length storage, lookup by tick, quantized intents', () => {
  const log = new InputLog();
  log.push(0, makeIntent(0, 0));
  log.push(5, makeIntent(1, 0));
  log.push(6, makeIntent(1, 0));
  log.push(9, makeIntent(0.3, 0.4));
  eq(log.entries.length, 2, 'only changes stored');
  eq(log.at(4).x, 0); eq(log.at(5).x, 1); eq(log.at(8).x, 1); eq(log.at(100).y, makeIntent(0.3, 0.4).y);
  const i = makeIntent(3, 4);
  assert(Math.hypot(i.x, i.y) <= 1 + 1e-3, 'clamped to the unit disc');
  eq(i.x * 1024 % 1, 0, 'quantized');
  eq(Object.is(makeIntent(-0, -1e-9).x, -0), false, 'no negative zero');
  eq(makeIntent(NaN, 1).y, 0, 'NaN → no move');
});
