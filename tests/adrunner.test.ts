import { test, eq, assert, deepEq } from './harness';
import { AdRunner } from '../src/app/AdRunner';
import { Engine } from '../src/core/Engine';
import { CrazyGamesAdapter } from '../src/sdk/CrazyGamesAdapter';
import { parseFlags } from '../src/debug/flags';
import { FakeTimers, fakeHost } from './fakes';

async function setup(query: string) {
  const t = new FakeTimers();
  const sdk = new CrazyGamesAdapter(fakeHost(t, undefined).host);
  await sdk.init(parseFlags(query));
  let pending: ((ts: number) => void) | null = null;
  let ticks = 0;
  const engine = new Engine({ raf: (cb) => { pending = cb; }, now: () => 0 }, { tick: () => { ticks++; }, render: () => {} });
  let ts = 1;
  const frames = (n: number) => { for (let i = 0; i < n; i++) { ts += 1000 / 60; const f = pending; pending = null; f?.(ts); } };
  engine.start(); frames(1);
  const ui = { shown: 0, hidden: 0, visible: false, show() { this.shown++; this.visible = true; }, hide() { this.hidden++; this.visible = false; } };
  const runner = new AdRunner(sdk, engine, ui);
  sdk.setPlaying(true);
  return { t, sdk, engine, ui, runner, frames, get ticks() { return ticks; } };
}

for (const [q, want] of [['?nosdk=1&adfail=1', 'unfilled'], ['?nosdk=1&adblock=1', 'adblock'], ['?nosdk=1&adsdisabled=1', 'adsDisabled'], ['', 'adsDisabled']] as const) {
  test(`ad runner: ${q || 'script blocked'} → adError ${want}: spinner released, loop resumes, gameplayStart re-sent`, async () => {
    const s = await setup(q);
    let res: unknown = null;
    s.runner.run('rewarded').then((r) => { res = r; });
    eq(s.ui.visible, true, 'spinner not shown on request');
    eq(s.engine.paused, true, 'sim not paused');
    eq(s.runner.blocking, true);
    const before = s.ticks;
    s.frames(10);
    eq(s.ticks, before, 'ticked during the ad');
    await s.t.advance(1000);
    deepEq(res, { ok: false, code: want });
    eq(s.ui.visible, false, 'spinner stuck');
    eq(s.engine.paused, false, 'sim still paused');
    eq(s.runner.blocking, false, 'inputs still blocked');
    s.frames(60);
    assert(s.ticks >= before + 59, `loop did not resume (${s.ticks - before})`);
    const life = s.sdk.calls.filter((c) => c.startsWith('gameplay'));
    deepEq(life, ['gameplayStart', 'gameplayStop', 'gameplayStart']);
  });
}

test('ad runner: finished ad resolves ok; a second run while blocking is refused as busy', async () => {
  const s = await setup('?nosdk=1&adfast=1');
  let res: unknown = null;
  s.runner.run('midgame').then((r) => { res = r; });
  deepEq(await s.runner.run('rewarded'), { ok: false, code: 'busy' });
  await s.t.advance(1000);
  deepEq(res, { ok: true });
  eq(s.ui.shown, 1); eq(s.ui.hidden, 1);
});
