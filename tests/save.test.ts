import { test, eq, assert, deepEq } from './harness';
import { FakeClock } from '../src/core/Clock';
import { BACKUP_KEY, SAVE_KEY, SaveManager, migrate, newSave, sanitize, type Migration } from '../src/core/SaveManager';
import { MemStore } from './fakes';
import okFixture from './fixtures/saves/v1_ok.json';
import dirtyFixture from './fixtures/saves/v1_dirty.json';

const NOW = 1765600000000;

test('save: no save → new save with the given seed, nothing written on load (read before write)', () => {
  const store = new MemStore();
  const r = new SaveManager(store, new FakeClock(NOW)).load(42);
  eq(r.status, 'new'); eq(r.save.seed, 42); eq(r.save.createdAt, NOW); eq(r.save.v, 1);
  deepEq(store.ops, [`get:${SAVE_KEY}`]);
});

test('save: round trip keeps every field; lastSavedAt updated on write', () => {
  const store = new MemStore();
  const clock = new FakeClock(NOW);
  const m = new SaveManager(store, clock);
  store.m.set(SAVE_KEY, JSON.stringify(okFixture));
  const r = m.load();
  eq(r.status, 'loaded');
  deepEq(r.save, okFixture);
  clock.advance(5000);
  assert(m.save(r.save), 'write refused');
  const again = new SaveManager(store, clock).load();
  eq(again.save.lastSavedAt, NOW + 5000);
  eq(again.save.playSec, 321.5);
  assert(JSON.stringify(again.save).length < 30 * 1024, 'save > 30 KB');
});

test('save: sanitize clamps garbage — future lastSavedAt → now, bad types → defaults, unknown keys dropped', () => {
  const s = sanitize(dirtyFixture as Record<string, unknown>, new FakeClock(NOW));
  eq(s.createdAt, NOW); eq(s.lastSavedAt, NOW); eq(s.playSec, 0);
  eq(s.settings.userMute, false); eq(s.settings.locale, 'auto');
  assert(Number.isInteger(s.seed) && s.seed >= 0, `seed ${s.seed}`);
  assert(!('junk' in s), 'junk kept');
});

test('save: corrupt JSON, non-object and newer-version saves are backed up and replaced, never thrown', () => {
  for (const raw of ['{not json', '[1,2]', '"str"', JSON.stringify({ v: 99, seed: 1 })]) {
    const store = new MemStore();
    store.m.set(SAVE_KEY, raw);
    const warns: unknown[] = [];
    const r = new SaveManager(store, new FakeClock(NOW), (...a) => warns.push(a)).load(7);
    eq(r.status, 'recovered', raw);
    eq(store.m.get(BACKUP_KEY), raw, 'backup');
    eq(r.save.seed, 7);
    eq(warns.length, 1);
  }
});

test('save: migration chain runs v0→v1 in order and fails cleanly on a gap', () => {
  const chain: Record<number, Migration> = { 0: (o) => ({ ...o, settings: { userMute: !!o.muted, locale: 'auto' } }) };
  const out = migrate({ seed: 5, muted: true }, chain);
  eq(out.v, 1);
  deepEq(out.settings, { userMute: true, locale: 'auto' });
  let threw = false;
  try { migrate({ seed: 5 }, {}); } catch { threw = true; }
  assert(threw, 'missing migration did not throw');
});

test('save: writes coalesce to one per second; flush writes the pending one', () => {
  const store = new MemStore();
  const clock = new FakeClock(NOW);
  const m = new SaveManager(store, clock);
  const s = newSave(clock, 1);
  eq(m.save(s), true);
  s.playSec = 10;
  eq(m.save(s), false, 'second write within 1 s');
  clock.advance(400);
  eq(m.flush(), false, 'flush still inside the window');
  clock.advance(700);
  eq(m.flush(), true);
  eq(m.writes, 2);
  eq(JSON.parse(store.m.get(SAVE_KEY) as string).playSec, 10);
  s.playSec = 11;
  eq(m.save(s, true), true, 'forced write (pagehide)');
});

test('save: a throwing store never crashes load or save', () => {
  const bad = { getItem(): string | null { throw new Error('denied'); }, setItem(): void { throw new Error('quota'); } };
  const m = new SaveManager(bad, new FakeClock(NOW));
  eq(m.load(3).status, 'new');
  eq(m.save(newSave(new FakeClock(NOW), 3)), false);
});
