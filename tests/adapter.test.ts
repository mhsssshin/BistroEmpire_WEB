import { test, eq, assert, deepEq } from './harness';
import { CrazyGamesAdapter, INIT_TIMEOUT_MS, AD_GUARD_MS } from '../src/sdk/CrazyGamesAdapter';
import { parseFlags } from '../src/debug/flags';
import type { AdResult } from '../src/sdk/types';
import { FakeTimers, MemStore, fakeHost, fakeSdk, errorAd, finishAd, settle, type AdBehaviour } from './fakes';

async function make(sdkOpts: Parameters<typeof fakeSdk>[1] | null, query = '') {
  const t = new FakeTimers();
  const f = sdkOpts ? fakeSdk(t, sdkOpts) : null;
  const h = fakeHost(t, f?.sdk);
  const a = new CrazyGamesAdapter(h.host);
  const p = a.init(parseFlags(query));
  await t.advance(INIT_TIMEOUT_MS + 5000);
  await p;
  return { a, t, f, h };
}

/** Request an ad and drive virtual time; returns the result and how many times the promise callback ran. */
async function adRun(a: CrazyGamesAdapter, t: FakeTimers, ms = 2000) {
  let n = 0, res: AdResult | null = null, started = 0;
  a.requestAd('rewarded', { onStart: () => { started++; } }).then((r) => { n++; res = r; });
  await t.advance(ms);
  return { n, res: res as AdResult | null, started };
}

test('adapter: env selection — nosdk → stub, missing script → disabled, local/crazygames → real, foreign → disabled', async () => {
  eq((await make({ env: 'local' }, '?nosdk=1')).a.env, 'stub');
  eq((await make(null)).a.env, 'disabled');
  const local = await make({ env: 'local' });
  eq(local.a.env, 'local');
  eq(local.a.calls[0], 'init:local');
  eq((await make({ env: 'crazygames' })).a.env, 'crazygames');
  const foreign = await make({ env: 'disabled' });
  eq(foreign.a.env, 'disabled');
  eq(foreign.a.adsAvailable, false, 'ads on disabled env');
});

test('adapter: init never hangs — silent init resolves after the 9 s guard, rejecting init falls back at once', async () => {
  const t = new FakeTimers();
  const f = fakeSdk(t, { init: 'never' });
  const h = fakeHost(t, f.sdk);
  const a = new CrazyGamesAdapter(h.host);
  let done = false;
  a.init(parseFlags('')).then(() => { done = true; });
  await t.advance(INIT_TIMEOUT_MS - 1);
  eq(done, false, 'resolved before the guard');
  await t.advance(2);
  await t.advance(4000); // adblock check guard
  eq(done, true, 'not resolved after the guard');
  eq(a.env, 'disabled');
  assert(h.warnings.some((w) => w.includes('init timeout')), h.warnings.join('|'));
  eq((await make({ init: 'reject' })).a.env, 'disabled');
});

test('adapter: requestAd resolves exactly once — finished, every error code, unknown code, throw, silent 60 s', async () => {
  const cases: [string, AdBehaviour, AdResult, number][] = [
    ['finished', finishAd, { ok: true }, 2000],
    ['unfilled', errorAd('unfilled'), { ok: false, code: 'unfilled' }, 2000],
    ['adblock', errorAd('adblock'), { ok: false, code: 'adblock' }, 2000],
    ['adCooldown', errorAd('adCooldown'), { ok: false, code: 'adCooldown' }, 2000],
    ['adsDisabled', errorAd('adsDisabled'), { ok: false, code: 'adsDisabled' }, 2000],
    ['other', errorAd('other'), { ok: false, code: 'other' }, 2000],
    ['weird code', errorAd('somethingNew'), { ok: false, code: 'other' }, 2000],
    ['throw', () => { throw new Error('sdk exploded'); }, { ok: false, code: 'other' }, 2000],
    ['silent', () => {}, { ok: false, code: 'timeout' }, AD_GUARD_MS + 10],
    ['finish then error', (cb, t) => { t.set(() => { cb.adFinished(); cb.adError({ code: 'other' }); cb.adFinished(); }, 100); }, { ok: true }, 2000],
    ['error then finish', (cb, t) => { t.set(() => { cb.adError({ code: 'unfilled' }); cb.adFinished(); }, 100); }, { ok: false, code: 'unfilled' }, 2000],
  ];
  for (const [name, ad, want, ms] of cases) {
    const { a, t } = await make({ env: 'local', ad });
    const r = await adRun(a, t, ms);
    eq(r.n, 1, `${name}: resolve count`);
    deepEq(r.res, want, name);
    eq(a.adInProgress, false, `${name}: still busy`);
    eq(t.pending, 0, `${name}: guard timer left running`);
    await t.advance(AD_GUARD_MS + 10); // late timers must not resolve again or change state
    eq(r.n, 1, `${name}: resolved again later`);
  }
});

test('adapter: silent SDK times out only at 60 s, onStart only on adStarted, second request while busy → busy', async () => {
  const { a, t } = await make({ env: 'local', ad: () => {} });
  let res: AdResult | null = null;
  a.requestAd('midgame', { onStart: () => { throw new Error('should not start'); } }).then((r) => { res = r; });
  const busy = await a.requestAd('rewarded', { onStart: () => {} });
  deepEq(busy, { ok: false, code: 'busy' });
  await t.advance(AD_GUARD_MS - 1);
  eq(res, null, 'resolved before 60 s');
  await t.advance(2);
  deepEq(res, { ok: false, code: 'timeout' });
  assert(a.calls.includes('adTimeout'), 'adTimeout not logged');
  const ok = await make({ env: 'local' });
  const r = await adRun(ok.a, ok.t);
  eq(r.started, 1, 'onStart count');
  const order = ok.a.calls.filter((c) => /^(requestAd|adStarted|adFinished)/.test(c));
  deepEq(order, ['requestAd:rewarded', 'adStarted', 'adFinished']);
});

test('adapter: stub honours ?adfail / ?adblock / ?adsdisabled / ?adfast, disabled env always errors', async () => {
  const run = async (q: string, sdk: Parameters<typeof fakeSdk>[1] | null = null) => {
    const { a, t } = await make(sdk, q);
    return { a, r: await adRun(a, t, 3000) };
  };
  deepEq((await run('?nosdk=1&adfast=1')).r.res, { ok: true });
  deepEq((await run('?nosdk=1&adfail=1')).r.res, { ok: false, code: 'unfilled' });
  const blk = await run('?nosdk=1&adblock=1');
  deepEq(blk.r.res, { ok: false, code: 'adblock' });
  eq(blk.a.adblock, true); eq(blk.a.adsAvailable, false);
  const dis = await run('?nosdk=1&adsdisabled=1');
  deepEq(dis.r.res, { ok: false, code: 'adsDisabled' });
  eq(dis.a.adsAvailable, false, 'adsAvailable after adsDisabled');
  deepEq((await run('', null)).r.res, { ok: false, code: 'adsDisabled' }); // script blocked → disabled stub
  const slow = await make(null, '?nosdk=1');
  const r = await adRun(slow.a, slow.t, 1000);
  eq(r.n, 0, 'normal stub ad finished too early');
  await slow.t.advance(1000);
  eq(r.started, 1);
});

test('adapter: data → SDK.data in local/crazygames, localStorage in stub/disabled, dataModuleDisabled falls back with one warning', async () => {
  const sdkStore = new MemStore();
  const t = new FakeTimers();
  const f = fakeSdk(t, { env: 'local', data: sdkStore });
  const h = fakeHost(t, f.sdk);
  const a = new CrazyGamesAdapter(h.host);
  await a.init(parseFlags(''));
  a.data.setItem('k', 'v');
  eq(a.data.getItem('k'), 'v');
  eq(sdkStore.m.get('k'), 'v');
  eq((h.local as MemStore).ops.length, 0, 'localStorage touched in local env');
  eq(a.dataBackend, 'sdk');

  const stub = await make(null, '?nosdk=1');
  stub.a.data.setItem('k', 'w');
  eq((stub.h.local as MemStore).m.get('k'), 'w');
  eq(stub.a.dataBackend, 'local');

  const dis = await make({ env: 'crazygames', data: 'disabled' });
  dis.a.data.setItem('a', '1'); dis.a.data.setItem('b', '2');
  eq(dis.a.data.getItem('a'), '1');
  eq((dis.h.local as MemStore).m.get('b'), '2');
  eq(dis.h.warnings.filter((w) => w.includes('dataModuleDisabled')).length, 1, 'warning count');
  eq(dis.a.dataBackend, 'local');

  const t2 = new FakeTimers();
  const h2 = fakeHost(t2, undefined, null); // no localStorage at all (sandboxed iframe)
  const a2 = new CrazyGamesAdapter(h2.host);
  await a2.init(parseFlags('?nosdk=1'));
  a2.data.setItem('x', '1');
  eq(a2.data.getItem('x'), null);
  eq(h2.warnings.length, 1);
});

test('adapter: lifecycle calls are idempotent and alternate; SDK exceptions never escape; progress clamped and monotonic', async () => {
  const { a, f, h } = await make({ env: 'local', throwOn: ['gameplayStart', 'happytime'] });
  a.loadingStart(); a.loadingStop();
  a.setPlaying(true); a.setPlaying(true); a.setPlaying(false); a.setPlaying(false); a.setPlaying(true);
  a.happytime();
  deepEq(f!.calls.filter((c) => c.startsWith('gameplay')), ['gameplayStart', 'gameplayStop', 'gameplayStart']);
  assert(h.warnings.some((w) => w.includes('gameplayStart')), 'throw not warned');
  a.reportProgress(-5); a.reportProgress(20); a.reportProgress(10); a.reportProgress(250); a.reportProgress(NaN);
  deepEq(f!.calls.filter((c) => c.startsWith('progress')), ['progress:0', 'progress:20', 'progress:100']);
  const order = a.calls.filter((c) => /^(init|loading|gameplay)/.test(c));
  deepEq(order, ['init:local', 'loadingStart', 'loadingStop', 'gameplayStart', 'gameplayStop', 'gameplayStart']);
});

test('adapter: systemInfo, mute setting and change listener', async () => {
  const { a, f } = await make({ env: 'crazygames', settings: { muteAudio: true } });
  eq(a.locale, 'ko-KR'); eq(a.deviceType, 'mobile'); eq(a.applicationType, 'pwa'); eq(a.muteAudio, true);
  const seen: boolean[] = [];
  a.onMuteChange((m) => seen.push(m));
  f!.fireSettings({ muteAudio: false });
  deepEq(seen, [false]);
  const stub = await make(null, '?nosdk=1&muteAudio=true');
  eq(stub.a.muteAudio, true); eq(stub.a.locale, 'en-US'); eq(stub.a.deviceType, 'desktop');
  await settle();
});
