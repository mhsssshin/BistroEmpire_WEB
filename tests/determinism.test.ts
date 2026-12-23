// T25 determinism suite (TEST_PLAN §2; PRD v2: input is commands only): a recorded 3-minute Venue 1 session (the good
// bot's pad taps, purchases and FLEE! taps) and a 2-minute Venue 5 session (full staff, every station, a Lunch Rush,
// a police raid) replay through the real Engine with
// identical per-tick hashes at 30/60/144/165/240 Hz, seeded 50–200 Hz jitter and a 0.3 s hitch. Commands are logged
// with the tick they ran before, like the UI's World.execute between ticks.
import { test, eq, assert } from './harness';
import { Engine } from '../src/core/Engine';
import { Rng } from '../src/core/Rng';
import { newVenueSave } from '../src/core/SaveManager';
import { venueStateFromSave } from '../src/app/progress';
import { venueById } from '../src/data/venues';
import type { VenueDef, VenueId } from '../src/data/types';

const venue = (id: VenueId): VenueDef => { const d = venueById(id); if (!d) throw new Error(id); return d; };
import { NO_INTENT, type MoveIntent } from '../src/sim/input';
import type { Command } from '../src/sim/commands';
import { World } from '../src/sim/World';
import { Bot } from './balance/bots';

interface Recording { setup: () => World; intents: MoveIntent[]; cmds: Map<number, Command[]> }

/** Record `ticks` of a session at 60 Hz: the driver returns the intent and may run commands before each tick. */
function record(setup: () => World, ticks: number, drive: (w: World) => MoveIntent): Recording {
  const w = setup(), intents: MoveIntent[] = [], cmds = new Map<number, Command[]>();
  const exec = w.execute.bind(w);
  w.execute = (c: Command) => { const at = w.tickCount; cmds.set(at, [...(cmds.get(at) ?? []), c]); return exec(c); };
  for (let i = 0; i < ticks; i++) { const it = drive(w); intents.push(it); w.tick(it); w.drainEvents(); }
  return { setup, intents, cmds };
}

/** Replay through an Engine with the given frame durations (s); per-tick hashes. */
function replay(r: Recording, frameDts: number[]): string[] {
  const w = r.setup(), hashes: string[] = [];
  let pending = null as ((t: number) => void) | null;
  const e = new Engine({ raf: (cb) => { pending = cb; }, now: () => 0 }, {
    tick: () => {
      const n = w.tickCount;
      if (n >= r.intents.length) return;
      for (const c of r.cmds.get(n) ?? []) w.execute(c);
      w.tick(r.intents[n] ?? NO_INTENT);
      w.drainEvents();
      hashes.push(w.hash());
    },
    render: () => {},
  });
  e.start();
  let t = 1000;
  for (const dt of [0, ...frameDts]) { t += dt * 1000; const f = pending; pending = null; f?.(t); }
  return hashes;
}

const fixed = (hz: number, sec: number) => Array.from({ length: Math.ceil(hz * sec) + 2 }, () => 1 / hz);
function patterns(sec: number): [string, number[]][] {
  const out: [string, number[]][] = [30, 60, 144, 165, 240].map((h) => [`${h} Hz`, fixed(h, sec)]);
  const r = new Rng(9), jitter: number[] = [];
  for (let s = 0; s < sec + 0.1;) { const dt = 1 / r.range(50, 200); jitter.push(dt); s += dt; }
  out.push(['jitter 50–200 Hz', jitter]);
  out.push(['0.3 s hitch', [...fixed(60, 5), 0.3, ...fixed(60, sec - 5)]]);
  return out;
}

function check(name: string, r: Recording, sec: number): void {
  const base = replay(r, fixed(60, sec));
  eq(base.length, r.intents.length, `${name}: baseline ticks`);
  for (const [p, frames] of patterns(sec)) {
    const h = replay(r, frames);
    eq(h.length, base.length, `${name} ${p}: ticks`);
    for (let i = 0; i < base.length; i++) if (h[i] !== base[i]) { assert(false, `${name} ${p}: hash differs at tick ${i}`); break; }
  }
}

test('determinism: Venue 1, 3 min of the good bot (pad taps + purchases) replays identically at 30–240 Hz, jitter, hitch', () => {
  const setup = () => { const w = new World(31); w.loadVenue(venue('street-cart')); return w; };
  const bot = new Bot('good');
  const r = record(setup, 3 * 60 * 60, (w) => bot.step(w));
  const bought = [...r.cmds.values()].flat().length;
  assert(bought >= 5, `the session should buy things (${bought} commands)`);
  check('V1', r, 180);
});

test('determinism: Venue 5 with full staff, a Lunch Rush and a police raid, 2 min of scripted taps, replays identically', () => {
  const def = venue('skyline-bistro');
  const setup = () => {
    const vs = newVenueSave();
    vs.padsDone = def.layout.pads.map((p) => p.id);
    def.stations.forEach((id) => { vs.stationLevels[id] = 25; vs.staff.chef[id] = { speed: 0, cook: 5 }; });
    vs.staff.runner = Array.from({ length: 6 }, () => ({ speed: 5, carry: 3 }));
    vs.staff.cashier = Array.from({ length: 3 }, () => ({ speed: 5, settle: 5 }));
    const w = new World(57);
    w.loadVenue(def, venueStateFromSave(def, vs));
    w.state.tutorial.done = true;
    const rush = w.state.rush;
    rush.kind = 'lunch-rush'; rush.endsAt = 30 * 60; rush.nextAt = 180 * 60;
    w.state.police.nextIn = 40 * 60;          // a raid lands inside the recording
    w.state.cash = 1e12;                      // every scripted purchase goes through
    return w;
  };
  const rng = new Rng(5);
  const r = record(setup, 2 * 60 * 60, (w) => {
    if (w.tickCount % 90 === 0) {
      w.execute({ kind: 'buyStation', station: def.stations[Math.floor(rng.next() * def.stations.length)]!, mode: 'x1' });
    }
    if (w.state.police.phase === 'warning' && rng.chance(0.02)) w.execute({ kind: 'flee' });
    return NO_INTENT;
  });
  const w = setup();
  let raided = false;
  for (let i = 0; i < r.intents.length; i++) {
    for (const c of r.cmds.get(i) ?? []) w.execute(c);
    w.tick(r.intents[i]!);
    if (w.drainEvents().some((e) => e.type === 'PoliceWarning')) raided = true;
  }
  assert(w.state.stats.served > 20, `busy venue: served ${w.state.stats.served}`);
  assert(raided, 'the police raid never happened');
  check('V5', r, 120);
});
