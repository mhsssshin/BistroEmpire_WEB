// T23: AdFlow with a fake ad port — every outcome (finished, error, busy) for the five rewarded placements; reward
// only on a finished ad; gates (tutorial, ads unavailable, boost ≤ 10 min, investor cooldown, daily cap, crate timer).
import { test, eq, assert } from './harness';
import { FakeClock } from '../src/core/Clock';
import { newSave } from '../src/core/SaveManager';
import { World } from '../src/sim/World';
import { VENUE_1 } from '../src/data/venues';
import { balance } from '../src/data/balance';
import { AdFlow, type AdPort } from '../src/app/AdFlow';

const NOW = Date.UTC(2026, 11, 14, 12);
class FakePort implements AdPort {
  adsAvailable = true;
  next: { ok: boolean } = { ok: true };
  calls = 0;
  async run(): Promise<{ ok: boolean }> { this.calls++; return this.next; }
}
function setup(tutorialDone = true) {
  const clock = new FakeClock(NOW), save = newSave(clock, 7), w = new World(7), port = new FakePort();
  w.loadVenue(VENUE_1);
  if (tutorialDone) w.execute({ kind: 'skipTutorial' });
  const flow = new AdFlow(port, clock, save, w, () => 10);   // $10/s base income
  return { clock, save, w, port, flow };
}

test('adflow: no offer before the tutorial is done, except Offline 2× on return', async () => {
  const { flow, port } = setup(false);
  for (const p of ['boost', 'investor', 'dailyGems', 'crate'] as const) eq(flow.offer(p).visible, false, p);
  flow.offline = 100;
  eq(flow.offer('offline').enabled, true);
  eq(await flow.watch('boost'), null); eq(port.calls, 0, 'no ad requested for a hidden offer');
});

test('adflow: reward only when the ad finished; an error pays nothing, the offer is usable again when the view reopens', async () => {
  const { flow, port, w, save } = setup();
  port.next = { ok: false };
  for (const p of ['boost', 'investor', 'dailyGems', 'crate'] as const) eq(await flow.watch(p), null, p);
  eq(w.state.boostTicks, 0); eq(w.state.gems, 0); eq(save.daily.adGemsUsed, 0); eq(save.crates.opened, 0);
  eq(save.investor.readyAt, 0); eq(save.stats.adsWatched, 0); eq(flow.lastRewardedEnd, -Infinity);
  flow.retry();
  port.next = { ok: true };
  const b = await flow.watch('boost');
  eq(b?.boostSec, 300); eq(w.state.boostTicks, 300 * 60); eq(save.stats.adsWatched, 1); eq(flow.lastRewardedEnd, NOW);
  const g = await flow.watch('dailyGems');
  eq(g?.gems, 25); eq(w.state.gems, 25); eq(save.daily.adGemsUsed, 1);
  const c = await flow.watch('crate');
  assert(c?.crate, 'crate opened'); eq(save.crates.opened, 1);
});

test('adflow: boost ad only while ≤ 10 min remain (timer shown), cap 15 min; gem alternative costs 15◆', async () => {
  const { flow, w } = setup();
  await flow.watch('boost'); await flow.watch('boost');
  eq(w.state.boostTicks, 10 * 60 * 60);
  eq(flow.offer('boost').enabled, true, 'exactly 10 min left: allowed');
  await flow.watch('boost');
  const o = flow.offer('boost');
  eq(o.enabled, false); eq(o.note, 'wait'); eq(o.waitMs, 5 * 60 * 1000);
  eq(await flow.watch('boost'), null);
  w.state.boostTicks = 0; w.state.gems = 14;
  eq(flow.alternative('boost'), null, 'not enough gems');
  w.state.gems = 15;
  eq(flow.alternative('boost')?.boostSec, 300); eq(w.state.gems, 0);
});

test('adflow: investor pays 5 min of base income (boost excluded), hides for its cooldown; 20◆ alternative', async () => {
  const { flow, w, save, clock } = setup();
  w.state.boostTicks = 600;                                 // boosted: the base income 10/s is divided back
  const r = await flow.watch('investor');
  eq(r?.cash, 5 * 60 * 10 / balance.boost.mult); eq(w.state.cash > 0, true);
  eq(flow.offer('investor').visible, false, 'hidden during the cooldown');
  clock.set(NOW + balance.investor.cooldownSec * 1000);
  eq(flow.offer('investor').visible, true);
  w.state.boostTicks = 0; w.state.gems = 20;
  const cash = w.state.cash;
  eq(flow.alternative('investor')?.cash, 3000); eq(w.state.gems, 0); eq(w.state.cash, cash + 3000);
  eq(save.investor.readyAt, NOW + 2 * balance.investor.cooldownSec * 1000);
});

test('adflow: daily gems 5 a day (3/5), crate ad every 2 h, ads unavailable → disabled with a note', async () => {
  const { flow, port, save, clock } = setup();
  for (let i = 0; i < 5; i++) eq((await flow.watch('dailyGems'))?.gems, 25);
  const d = flow.offer('dailyGems');
  eq(d.enabled, false); eq(d.note, 'cap'); eq(d.used, 5); eq(d.cap, 5);
  await flow.watch('crate');
  const c = flow.offer('crate');
  eq(c.note, 'wait'); eq(c.waitMs, 7200 * 1000);
  clock.set(NOW + 7200 * 1000);
  eq(flow.offer('crate').enabled, true);
  port.adsAvailable = false;
  const u = flow.offer('crate');
  eq(u.visible, true); eq(u.enabled, false); eq(u.note, 'unavailable');
  const calls = port.calls;
  eq(await flow.watch('crate'), null); eq(port.calls, calls);
  eq(save.daily.adGemsUsed, 5);
});

test('adflow: offline 2× pays double on a finished ad, 1× as the alternative, once', async () => {
  const { flow, port, w } = setup(false);
  flow.offline = 400;
  port.next = { ok: false };
  eq(await flow.watch('offline'), null); eq(w.state.cash > 400, false);
  eq(flow.offer('offline').note, 'unavailable', 'error → inline note');
  flow.retry('offline');
  port.next = { ok: true };
  const cash = w.state.cash;
  eq((await flow.watch('offline'))?.cash, 800); eq(w.state.cash, cash + 800);
  eq(flow.offer('offline').visible, false); eq(flow.alternative('offline'), null, 'claimed once');
  flow.offline = 50;
  eq(flow.alternative('offline')?.cash, 50);
});

test('adflow: an ad error keeps the button off with the note until the view opens again; busy is not an error', async () => {
  const { flow, port, w } = setup();
  port.next = { ok: false, code: 'busy' } as { ok: boolean };
  eq(await flow.watch('dailyGems'), null);
  eq(flow.offer('dailyGems').enabled, true, 'busy: still usable');
  port.next = { ok: false, code: 'unfilled' } as { ok: boolean };
  eq(await flow.watch('dailyGems'), null);
  const o = flow.offer('dailyGems');
  eq(o.enabled, false); eq(o.note, 'unavailable');
  eq(flow.offer('boost').enabled, true, 'other placements unaffected');
  const calls = port.calls;
  port.next = { ok: true };
  eq(await flow.watch('dailyGems'), null); eq(port.calls, calls, 'no second request for the failed offer');
  flow.retry();
  eq((await flow.watch('dailyGems'))?.gems, 25); eq(w.state.gems, 25);
});

test('adflow: crate gem alternative costs 30◆; investor No thanks hides the badge for the cooldown, pays nothing', async () => {
  const { flow, w, save, clock } = setup();
  w.state.gems = 29;
  eq(flow.alternative('crate'), null);
  w.state.gems = 30;
  assert(flow.alternative('crate')?.crate, 'crate opened'); eq(w.state.gems < 30, true); eq(save.crates.opened, 1);
  eq(save.crates.adReadyAt, 0, 'the gem crate does not start the ad timer');
  const cash = w.state.cash;
  flow.declineInvestor();
  eq(flow.offer('investor').visible, false); eq(w.state.cash, cash);
  clock.set(NOW + balance.investor.cooldownSec * 1000);
  eq(flow.offer('investor').visible, true);
});

test('adflow: first session — no offers in its first 120 s even after the tutorial', () => {
  const clock = new FakeClock(NOW), save = newSave(clock, 7), w = new World(7);
  w.loadVenue(VENUE_1); w.execute({ kind: 'skipTutorial' });
  let sec = 30;
  const flow = new AdFlow(new FakePort(), clock, save, w, () => 10, () => sec);
  eq(flow.offer('boost').visible, false);
  sec = 120;
  eq(flow.offer('boost').visible, true);
});

test('adflow: the gem boost works before the tutorial ends (only the ad is gated)', () => {
  const { flow, w } = setup(false);
  w.state.gems = 15;
  eq(flow.alternative('boost')?.boostSec, 300); eq(w.state.gems, 0);
});

test('adflow: midgame pacing — tutorial, first 180 s of a session, 30 s after a rewarded ad, ads unavailable', async () => {
  const { flow, port, clock } = setup(false);
  eq(flow.canMidgame(500), false, 'tutorial not done');
  const s2 = setup();
  eq(s2.flow.canMidgame(179), false, 'first 180 s');
  eq(s2.flow.canMidgame(180), true);
  await s2.flow.watch('boost');
  eq(s2.flow.canMidgame(600), false, 'right after a rewarded ad');
  s2.clock.set(NOW + 29_999); eq(s2.flow.canMidgame(600), false);
  s2.clock.set(NOW + 30_000); eq(s2.flow.canMidgame(600), true);
  const calls = s2.port.calls;
  eq(await s2.flow.midgame(600), true); eq(s2.port.calls, calls + 1); eq(s2.flow.midgames, 1);
  s2.port.next = { ok: false, code: 'adCooldown' } as { ok: boolean };
  eq(await s2.flow.midgame(600), true, 'an error is a normal end');
  eq(s2.flow.lastRewardedEnd, NOW, 'a midgame is not a rewarded ad');
  s2.port.adsAvailable = false;
  eq(await s2.flow.midgame(600), false, 'ads unavailable: no request');
  eq(await flow.midgame(500), false); eq(port.calls, 0); void clock;
});
