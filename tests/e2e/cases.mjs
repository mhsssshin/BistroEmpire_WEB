// E2E cases (TEST_PLAN §4). Each returns [pass, detail]. IDs match the test plan.
import { open } from './lib.mjs';

const be = (p, expr) => p.evaluate(expr);
const state = (p) => p.evaluate(() => window.__be.state());
const calls = (p) => p.evaluate(() => window.__be.sdk.calls.slice());
const lifecycle = (cs) => cs.filter((c) => /^(init|loading|gameplay)/.test(c));
/** Wait until the boot sequence reached gameplayStart; returns ms since navigation start or null. */
async function waitPlaying(p, ms = 10000) {
  try { await p.waitForFunction(() => window.__be && window.__be.state().phase === 'playing', null, { timeout: ms, polling: 50 }); }
  catch { return null; }
  return (await state(p)).readyAt;
}
/** True if a click at the stage centre lands on the canvas (not the blocker). */
const centreHitsCanvas = (p) => p.evaluate(() => {
  const r = document.getElementById('stage').getBoundingClientRect();
  return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.id === 'stage';
});
async function ticksAdvance(p, ms = 400) { const a = (await state(p)).tick; await p.waitForTimeout(ms); return (await state(p)).tick - a; }

const canvasState = (p) => p.evaluate(() => {
  const c = document.getElementById('stage');
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { w: r.width, h: r.height, x: r.left, y: r.top, bw: c.width, bh: c.height };
});

export const cases = {
  async E00(env) { // smoke: canvas present, no console errors
    const p = await open(env, { query: '' });
    await p.waitForSelector('#stage');
    await p.waitForTimeout(300);
    const c = await canvasState(p);
    await p.screenshot({ path: 'docs/screens/m0_blank_venue_1280x720.png' });
    await p.ctx.close();
    return [!!c && c.w > 0 && c.h > 0 && p.errs.length === 0, `canvas ${c && `${c.w}x${c.h}`} errors=${p.errs.join(' | ') || 0}`];
  },

  async E00b(env) { // resize keeps a centered 16:9 letterbox; backing store = CSS × min(DPR, 2)
    const bad = [];
    const checkAt = async (p, vw, vh, dpr) => {
      await p.setViewportSize({ width: vw, height: vh });
      await p.waitForTimeout(150);
      const c = await canvasState(p);
      const fitsW = Math.abs(c.w - vw) <= 1, fitsH = Math.abs(c.h - vh) <= 1;
      if (Math.abs(c.w / c.h - 16 / 9) > 0.01) bad.push(`${vw}x${vh}: ratio ${c.w}x${c.h}`);
      if (!(fitsW || fitsH) || c.w > vw + 0.5 || c.h > vh + 0.5) bad.push(`${vw}x${vh}: not fitted ${c.w}x${c.h}`);
      if (Math.abs(c.x - (vw - c.w) / 2) > 1 || Math.abs(c.y - (vh - c.h) / 2) > 1) bad.push(`${vw}x${vh}: not centered`);
      const want = Math.min(dpr, 2);
      if (Math.abs(c.bw - Math.round(c.w * want)) > 1 || Math.abs(c.bh - Math.round(c.h * want)) > 1) bad.push(`${vw}x${vh}@${dpr}: backing ${c.bw}x${c.bh}`);
      return c;
    };
    const p = await open(env, { query: '', viewport: { width: 821, height: 462 } });
    await p.waitForSelector('#stage');
    for (const [w, h] of [[821, 462], [1920, 1080], [800, 450], [1000, 700], [1400, 500]]) await checkAt(p, w, h, 1);
    await p.setViewportSize({ width: 821, height: 462 }); await p.waitForTimeout(150);
    await p.screenshot({ path: 'docs/screens/m0_stage_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(150);
    await p.screenshot({ path: 'docs/screens/m0_stage_1920x1080.png' });
    await p.ctx.close();
    for (const dpr of [2, 3]) {
      const q = await open(env, { query: '', viewport: { width: 907, height: 510 }, dpr });
      await q.waitForSelector('#stage');
      await checkAt(q, 907, 510, dpr);
      await checkAt(q, 1216, 684, dpr);
      bad.push(...q.errs);
      await q.ctx.close();
    }
    bad.push(...p.errs);
    return [bad.length === 0, bad.join('; ') || 'ok: 821x462, 1920x1080, 800x450, 1000x700, 1400x500 @1; 907x510, 1216x684 @2/@3'];
  },

  async E00c(env) { // SDK script blocked → boots with the stub (env disabled) well within the 9 s guard
    const p = await open(env, { defaults: false, query: 'test=1' }); // lib aborts sdk.crazygames.com by default
    const ready = await waitPlaying(p, 10000);
    const s = ready === null ? null : await be(p, () => window.__be.sdk);
    await p.ctx.close();
    const ok = ready !== null && ready < 10000 && s.env === 'disabled' && !s.adsAvailable && p.errs.length === 0;
    return [ok, `ready ${ready} ms env=${s && s.env} adsAvailable=${s && s.adsAvailable} errors=${p.errs.join(' | ') || 0}`];
  },

  async E01(env) { // boot → interactive ≤ 2 s (M0 exit), lifecycle order, 0 clicks, loop running, input reaches the canvas
    const p = await open(env, { defaults: false, query: 'test=1&nosdk=1' });
    const ready = await waitPlaying(p, 5000);
    const cs = await calls(p);
    const life = lifecycle(cs);
    const want = ['init:stub', 'loadingStart', 'loadingStop', 'gameplayStart'];
    const adv = await ticksAdvance(p);
    const hit = await centreHitsCanvas(p);
    const pixel = await p.evaluate(() => {
      const c = document.getElementById('stage');
      const d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data;
      return [d[0], d[1], d[2]];
    });
    await p.mouse.click(640, 400);
    await p.keyboard.press('ArrowDown');
    const scrolled = await p.evaluate(() => window.scrollY + document.scrollingElement.scrollTop);
    await p.screenshot({ path: 'docs/screens/m0_e01_boot_1280x720.png' });
    await p.ctx.close();
    const ok = ready !== null && ready <= 2000 && JSON.stringify(life) === JSON.stringify(want) && adv > 10 && hit &&
      pixel[0] > 60 && scrolled === 0 && p.errs.length === 0;
    return [ok, `gameplayStart at ${ready} ms; lifecycle ${life.join(',')}; ticks +${adv}/0.4 s; centre→canvas ${hit}; pixel ${pixel}; errors=${p.errs.join(' | ') || 0}`];
  },

  async E08a(env) { // M0: an ad that ends in adError releases the spinner and the loop/input keep going (stub flags)
    const out = [];
    let ok = true;
    for (const [q, code] of [['nosdk=1&adfail=1', 'unfilled'], ['nosdk=1&adblock=1', 'adblock'], ['nosdk=1&adsdisabled=1', 'adsDisabled'], ['', 'adsDisabled']]) {
      const p = await open(env, { defaults: false, query: 'test=1' + (q ? '&' + q : '') });
      await waitPlaying(p);
      await p.evaluate(() => { window.__adres = null; window.__be.requestAd('rewarded').then((r) => { window.__adres = r; }); });
      const during = await p.evaluate(() => ({ blocker: !document.getElementById('blocker').classList.contains('hidden'), ...window.__be.state() }));
      const duringHit = await centreHitsCanvas(p);
      await p.waitForFunction(() => window.__adres !== null, null, { timeout: 5000 });
      const res = await p.evaluate(() => window.__adres);
      const after = await p.evaluate(() => ({ blocker: !document.getElementById('blocker').classList.contains('hidden'), ...window.__be.state() }));
      const adv = await ticksAdvance(p);
      const hit = await centreHitsCanvas(p);
      const life = lifecycle(await calls(p)).filter((c) => c.startsWith('gameplay'));
      if (q === 'nosdk=1&adfail=1') await p.screenshot({ path: 'docs/screens/m0_e08a_after_aderror.png' });
      await p.ctx.close();
      const pass = during.blocker && during.paused && during.blocking && !duringHit && res && res.ok === false && res.code === code &&
        !after.blocker && !after.paused && !after.blocking && adv > 10 && hit &&
        life.join() === 'gameplayStart,gameplayStop,gameplayStart' && p.errs.length === 0;
      ok = ok && pass;
      out.push(`${q || 'sdk-blocked'}→${res && res.code}${pass ? '' : ` FAIL(during ${JSON.stringify(during)} after ${JSON.stringify(after)} adv ${adv} hit ${hit} life ${life} errs ${p.errs})`}`);
    }
    return [ok, out.join('; ')];
  },

  async E18(env) { // blur / hidden freeze the tick counter without SDK lifecycle calls; focus / visible resume
    const p = await open(env, { defaults: false, query: 'test=1&nosdk=1' });
    await waitPlaying(p);
    const before = lifecycle(await calls(p)).join();
    const running = await ticksAdvance(p, 300);
    await p.evaluate(() => window.dispatchEvent(new Event('blur')));
    const blurred = await ticksAdvance(p, 400);
    await p.evaluate(() => window.dispatchEvent(new Event('focus')));
    const focused = await ticksAdvance(p, 300);
    await p.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const hidden = await ticksAdvance(p, 400);
    await p.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const visible = await ticksAdvance(p, 300);
    const afterLife = lifecycle(await calls(p)).join();
    await p.ctx.close();
    const ok = running > 5 && blurred === 0 && focused > 5 && hidden === 0 && visible > 5 && before === afterLife && p.errs.length === 0;
    return [ok, `ticks running +${running}, blurred +${blurred}, focused +${focused}, hidden +${hidden}, visible +${visible}; lifecycle unchanged ${before === afterLife}`];
  },

  async E20(env) { // real CrazyGames SDK v3 in local mode (needs network): call log and a rewarded ad round trip
    const p = await open(env, { defaults: false, sdk: 'real', query: 'test=1' });
    const ready = await waitPlaying(p, 15000);
    if (ready === null) { await p.ctx.close(); return [false, 'did not reach gameplayStart (no network?) errors=' + p.errs.join(' | ')]; }
    const boot = (await calls(p)).slice();
    const s = await be(p, () => window.__be.sdk);
    await p.evaluate(() => { window.__adres = null; window.__be.requestAd('rewarded').then((r) => { window.__adres = r; }); });
    await p.waitForFunction(() => window.__adres !== null, null, { timeout: 65000 });
    const res = await p.evaluate(() => window.__adres);
    await p.evaluate(() => window.__be.save(true));
    const all = await calls(p);
    await p.ctx.close();
    const wantBoot = ['init:local', 'loadingStart', 'data.getItem', 'loadingStop', 'gameplayStart'];
    const tail = all.slice(boot.length).filter((c) => !c.startsWith('data.'));
    const okBoot = JSON.stringify(boot.slice(0, 5)) === JSON.stringify(wantBoot);
    const okAd = res && (res.ok ? tail.join() === 'gameplayStop,requestAd:rewarded,adStarted,adFinished,gameplayStart'
      : tail[0] === 'gameplayStop' && tail[tail.length - 1] === 'gameplayStart');
    const ok = okBoot && okAd && s.env === 'local' && s.dataBackend === 'sdk' && all.includes('data.setItem') && p.errs.length === 0;
    return [ok, `boot ${boot.join(',')} | ad ${JSON.stringify(res)} ${tail.join(',')} | env ${s.env} data ${s.dataBackend} | errors=${p.errs.join(' | ') || 0}`];
  },

  async E04(env) { // T04: Venue 1 renders at 821×462 and 1920×1080; static layer rebuilt on resize and DPR change
    const bad = [];
    const p = await open(env, { viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    await p.waitForTimeout(200);
    const v0 = await be(p, () => window.__be.venue());
    if (!v0 || v0.id !== 'street-cart') bad.push('venue not loaded');
    if (v0 && v0.pads.join() !== 'v1-pad-table-2') bad.push('pads ' + (v0 && v0.pads));
    await p.screenshot({ path: 'docs/screens/t04_v1_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 });
    await p.waitForTimeout(200);
    const v1 = await be(p, () => window.__be.venue());
    if (!(v1.staticBuilds > v0.staticBuilds)) bad.push(`no rebuild on resize (${v0.staticBuilds}→${v1.staticBuilds})`);
    await p.screenshot({ path: 'docs/screens/t04_v1_1920x1080.png' });
    const path = await be(p, () => window.__be.path(9, 11, 4, 3));
    if (!path || path.length < 5) bad.push('door→skewers lane path missing');
    bad.push(...p.errs);
    await p.ctx.close();
    const q = await open(env, { viewport: { width: 907, height: 510 }, dpr: 2 });
    await waitPlaying(q);
    await q.waitForTimeout(200);
    const d0 = await be(q, () => window.__be.venue());
    await q.setViewportSize({ width: 1216, height: 684 });
    await q.waitForTimeout(200);
    const d1 = await be(q, () => window.__be.venue());
    if (!(d1.staticBuilds > d0.staticBuilds)) bad.push('no rebuild at DPR 2 resize');
    // DPR change: emulate a monitor switch via CDP
    const cdp = await q.ctx.newCDPSession(q);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1216, height: 684, deviceScaleFactor: 1, mobile: false });
    await q.waitForTimeout(300);
    const d2 = await be(q, () => window.__be.venue());
    const back = await q.evaluate(() => { const c = document.getElementById('stage'); return [c.width, c.getBoundingClientRect().width]; });
    if (!(d2.staticBuilds > d1.staticBuilds)) bad.push('no rebuild on DPR change');
    if (Math.abs(back[0] - back[1]) > 1) bad.push(`backing ${back} after DPR→1`);
    bad.push(...q.errs);
    await q.ctx.close();
    return [bad.length === 0, bad.join('; ') || `builds 821→1920: ${v0.staticBuilds}→${v1.staticBuilds}; DPR2 resize ${d0.staticBuilds}→${d1.staticBuilds}, DPR→1 ${d2.staticBuilds}; door→lane ${path.length} tiles`];
  },
};
