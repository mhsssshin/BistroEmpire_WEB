import { test, eq, assert } from './harness';
import { Engine, bindLifecycle } from '../src/core/Engine';
import { FakeClock, localDate, parseClockFlag } from '../src/core/Clock';
import { EventBus } from '../src/core/EventBus';

/** Engine with a fake rAF; frames are driven by hand with explicit timestamps. */
function harness(manual = false) {
  let pending: ((t: number) => void) | null = null;
  let ticks = 0, renders = 0, lastAlpha = -1;
  const engine = new Engine({ raf: (cb) => { pending = cb; }, now: () => 0 }, {
    tick: () => { ticks++; }, render: (a) => { renders++; lastAlpha = a; },
  }, manual);
  let t = 1000;
  const frames = (n: number, dtMs: number) => { for (let i = 0; i < n; i++) { t += dtMs; const f = pending; pending = null; f?.(t); } };
  engine.start();
  frames(1, 0); // first frame only establishes the timestamp
  return { engine, frames, get ticks() { return ticks; }, get renders() { return renders; }, get alpha() { return lastAlpha; } };
}

class FakeDoc extends EventTarget { visibilityState = 'visible'; }

test('engine: 60 frames of 1/60 s run 60 ticks; rendering every frame', () => {
  const h = harness();
  h.frames(60, 1000 / 60);
  assert(Math.abs(h.ticks - 60) <= 1, `ticks ${h.ticks}`);
  eq(h.renders, 61);
});

test('engine: window blur and visibility hidden freeze the tick counter; focus/visible resume without a jump', () => {
  const h = harness();
  const win = new EventTarget(), doc = new FakeDoc();
  bindLifecycle(h.engine, win, doc);
  h.frames(30, 1000 / 60);
  const before = h.ticks;
  win.dispatchEvent(new Event('blur'));
  h.frames(120, 1000 / 60);
  eq(h.ticks, before, 'ticks advanced while blurred');
  assert(h.renders > 120, 'still rendering');
  win.dispatchEvent(new Event('focus'));
  h.frames(1, 5000); // long gap since suspension must not be replayed
  h.frames(30, 1000 / 60);
  assert(h.ticks - before <= 31, `jump after resume: ${h.ticks - before}`);
  const mid = h.ticks;
  doc.visibilityState = 'hidden'; doc.dispatchEvent(new Event('visibilitychange'));
  h.frames(60, 1000 / 60);
  eq(h.ticks, mid, 'ticks advanced while hidden');
  doc.visibilityState = 'visible'; doc.dispatchEvent(new Event('visibilitychange'));
  h.frames(60, 1000 / 60);
  assert(h.ticks > mid + 50, 'did not resume');
});

test('engine: named pause reasons stack (ad + panel) and manual mode only advances through step()', () => {
  const h = harness();
  h.engine.setPaused('ad', true); h.engine.setPaused('panel', true);
  h.frames(60, 1000 / 60);
  eq(h.ticks, 0);
  h.engine.setPaused('ad', false);
  h.frames(60, 1000 / 60);
  eq(h.ticks, 0, 'still paused by panel');
  h.engine.setPaused('panel', false);
  h.frames(60, 1000 / 60);
  assert(h.ticks >= 59, `resumed ${h.ticks}`);
  const m = harness(true);
  m.frames(120, 1000 / 60);
  eq(m.ticks, 0, 'manual frames ticked');
  m.engine.step(25);
  eq(m.ticks, 25);
  eq(m.engine.ticks, 25);
});

test('clock: FakeClock moves only when told; today() is the local date; ?clock= parsing', () => {
  const start = new Date(2026, 11, 13, 23, 59, 0).getTime();
  const c = new FakeClock(start);
  eq(c.now(), start); eq(c.today(), '2026-12-13');
  c.advance(2 * 60 * 1000);
  eq(c.today(), '2026-12-14');
  eq(localDate(new Date(2027, 0, 5).getTime()), '2027-01-05');
  eq(parseClockFlag('1765584000000'), 1765584000000);
  eq(parseClockFlag('2026-12-13T10:00:00Z'), Date.parse('2026-12-13T10:00:00Z'));
  eq(parseClockFlag('garbage'), null); eq(parseClockFlag(null), null);
});

test('event bus: typed emit, unsubscribe, a throwing listener does not stop others', () => {
  const bus = new EventBus<{ Served: { price: number }; Ping: undefined }>();
  const got: number[] = [];
  const off = bus.on('Served', (p) => got.push(p.price));
  bus.on('Served', () => { throw new Error('boom'); });
  bus.on('Served', (p) => got.push(p.price * 10));
  const err = console.error; console.error = () => {};
  bus.emit('Served', { price: 3 });
  off();
  bus.emit('Served', { price: 4 });
  console.error = err;
  eq(got.join(','), '3,30,40');
});
