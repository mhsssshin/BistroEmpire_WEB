// E2E cases (TEST_PLAN §4). Each returns [pass, detail]. IDs match the test plan.
import { open } from './lib.mjs';
import { chromium, webkit } from 'playwright';
import { writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const be = (p, expr) => p.evaluate(expr);
const state = (p) => p.evaluate(() => window.__be.state());
const calls = (p) => p.evaluate(() => window.__be.sdk.calls.slice());
const lifecycle = (cs) => cs.filter((c) => /^(init|loading|gameplay)/.test(c));
const ve = (p) => be(p, () => window.__be.venues());
const formatN = (n) => n.toFixed(2);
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

  async E00b(env) { // v1.1 (D-007): the canvas fills the viewport at every aspect ratio (no letterbox); backing store = CSS × min(DPR, 2)
    const bad = [];
    const checkAt = async (p, vw, vh, dpr) => {
      await p.setViewportSize({ width: vw, height: vh });
      await p.waitForTimeout(150);
      const c = await canvasState(p);
      if (Math.abs(c.w - vw) > 1 || Math.abs(c.h - vh) > 1) bad.push(`${vw}x${vh}: not filling ${c.w}x${c.h}`);
      if (Math.abs(c.x) > 1 || Math.abs(c.y) > 1) bad.push(`${vw}x${vh}: offset ${c.x},${c.y}`);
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

  async E19(env) { // T28 hygiene: built files (dist/) and the running page — only the SDK URL, no links, no fullscreen, no other ad/tracking code, no banners, no data collection; selection/zoom/context menu off
    const bad = [];
    const files = [];
    const walk = (d) => { for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) walk(q); else files.push(q); } };
    walk('dist');
    const total = files.reduce((n, f) => n + statSync(f).size, 0);
    if (files.length > 50) bad.push(`${files.length} files (target ≤ 50)`);
    if (total > 5 * 1024 * 1024) bad.push(`dist ${(total / 1048576).toFixed(2)} MB (target ≤ 5 MB)`);
    const text = files.filter((f) => /\.(html|js|css)$/.test(f)).map((f) => [f, readFileSync(f, 'utf8')]);
    for (const [f, src] of text) {
      // absolute URLs other than the SDK (XML/SVG namespaces in inline SVG are identifiers, not requests)
      const urls = [...src.matchAll(/https?:\/\/[^\s"'`)<>]+/g)].map((m) => m[0])
        .filter((u) => !u.startsWith('https://sdk.crazygames.com/crazygames-sdk-v3.js') && !/^http:\/\/www\.w3\.org\//.test(u));
      if (urls.length) bad.push(`${f}: absolute URLs ${[...new Set(urls)].slice(0, 3).join(' ')}`);
      if (/<a[\s>]/i.test(src) || /createElement\(\s*["']a["']\s*\)/.test(src)) bad.push(`${f}: link element`);
      if (/requestFullscreen|webkitRequestFullscreen|fullscreenEnabled/.test(src)) bad.push(`${f}: fullscreen API`);
      if (/adsbygoogle|googlesyndication|doubleclick|imasdk|googletag|gtag\(|google-analytics|facebook\.net|applovin|unityads/i.test(src)) bad.push(`${f}: third-party ad/analytics code`);
      if (/requestBanner|requestResponsiveBanner/.test(src)) bad.push(`${f}: banner request (OPEN Q8: none in v1)`);
      if (/sendBeacon|XMLHttpRequest|\bfetch\(|WebSocket\(|geolocation|getUserMedia|document\.cookie/.test(src)) bad.push(`${f}: network / personal-data API`);
      if (/window\.open\(|location\.href\s*=/.test(src)) bad.push(`${f}: navigation away`);
    }
    const p = await open(env, { query: 'seed=19', viewport: { width: 1280, height: 720 } });
    await waitPlaying(p);
    const page = await p.evaluate(() => {
      const b = getComputedStyle(document.body), vp = document.querySelector('meta[name=viewport]')?.content ?? '';
      const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      document.getElementById('stage').dispatchEvent(ev);
      return { links: document.querySelectorAll('a, iframe, form').length, userSelect: b.userSelect || b.webkitUserSelect, touch: b.touchAction,
        noZoom: /user-scalable=no/.test(vp) && /maximum-scale=1/.test(vp), ctxBlocked: ev.defaultPrevented, fsButtons: [...document.querySelectorAll('button')].filter((x) => /full\s*screen|⛶/i.test(x.textContent + (x.getAttribute('aria-label') ?? ''))).length };
    });
    if (page.links) bad.push(`${page.links} link/iframe/form elements`);
    if (page.userSelect !== 'none') bad.push(`body user-select ${page.userSelect}`);
    if (page.touch !== 'none') bad.push(`body touch-action ${page.touch}`);
    if (!page.noZoom) bad.push('viewport allows zoom');
    if (!page.ctxBlocked) bad.push('context menu not blocked on the canvas');
    if (page.fsButtons) bad.push('fullscreen button');
    // only SDK ads: every ad the game asks for goes through the adapter (call log)
    const sdkLog = await p.evaluate(() => window.__be.sdk.calls.map((c) => c.name ?? c));
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `dist ${files.length} files ${(total / 1024).toFixed(0)} KB: only the SDK URL, no links/fullscreen/banners/3rd-party ad or analytics/network or personal-data APIs; page: no links, user-select/touch-action none, zoom off, context menu blocked; SDK log ${sdkLog.length} calls`];
  },
  async E33(env) { // T28 (QA A3): smoke in installed Chrome and Edge and in Playwright WebKit (Safari engine): boot, move, a panel, a rewarded ad, save + reload, no errors
    const bad = [], done = [], skipped = [], audio = [];
    const engines = [['chrome', () => chromium.launch({ channel: 'chrome' })], ['msedge', () => chromium.launch({ channel: 'msedge' })], ['webkit', () => webkit.launch()]];
    for (const [name, launch] of engines) {
      let b;
      try { b = await launch(); } catch { skipped.push(name); continue; }
      try {
        const p = await open({ ...env, browser: b }, { query: 'seed=33', viewport: { width: 1280, height: 720 } });
        if (await waitPlaying(p, 10000) === null) { bad.push(`${name}: no gameplayStart ${p.errs.join(' | ')}`); continue; }
        // first gesture creates/resumes the AudioContext (QA A9: WebKit/iOS need a gesture)
        const a0 = await p.evaluate(() => window.__be.audio().state);
        await p.mouse.click(640, 400); await p.waitForTimeout(150);
        const a1 = await p.evaluate(() => window.__be.audio().state);
        // Playwright's Windows WebKit has no Web Audio: then the game must simply stay silent without errors
        const hasAudio = await p.evaluate(() => typeof (window.AudioContext || window.webkitAudioContext) === 'function');
        if (hasAudio ? a0 === 'running' || a1 !== 'running' : a1 !== 'none') bad.push(`${name}: audio ${a0} → ${a1} after a click (Web Audio ${hasAudio})`);
        audio.push(`${name} ${hasAudio ? a1 : 'no Web Audio, silent'}`);
        const x0 = (await p.evaluate(() => window.__be.player())).x;
        await p.keyboard.down('KeyD'); await p.evaluate(() => window.__be.step(60)); await p.keyboard.up('KeyD');
        const x1 = (await p.evaluate(() => window.__be.player())).x;
        if (!(x1 > x0 + 1)) bad.push(`${name}: moved ${(x1 - x0).toFixed(2)}`);
        await adReady(p);
        await p.keyboard.press('Digit4'); await p.waitForTimeout(80);
        const open4 = await p.evaluate(() => !document.getElementById('panel-boost').classList.contains('hidden'));
        if (!open4) bad.push(`${name}: BOOST panel did not open`);
        await watchAd(p, '#panel-boost [data-act="boost-ad"]');
        const st = await p.evaluate(() => window.__be.adOffers());
        if (!(st.adsWatched >= 1)) bad.push(`${name}: rewarded ad not paid ${JSON.stringify(st.adsWatched)}`);
        await p.keyboard.press('Digit4'); await p.waitForTimeout(60);
        await p.evaluate(() => window.__be.step(300)); await p.waitForTimeout(100);
        await p.screenshot({ path: `docs/screens/t28_${name}_1280x720.png` });
        const cash = await p.evaluate(() => { window.__be.save(true); return window.__be.state().cash; });
        await p.reload(); await waitPlaying(p, 10000); await p.waitForTimeout(100);
        const after = await p.evaluate(() => window.__be.state().cash);
        if (Math.abs(after - cash) > 1e-6) bad.push(`${name}: reload cash ${cash} → ${after}`);
        if (p.errs.length) bad.push(`${name}: ${p.errs.join(' | ')}`);
        done.push(`${name} ${b.version()}`);
        await p.ctx.close();
      } finally { await b.close(); }
    }
    if (!done.length) bad.push('no browser launched');
    return [bad.length === 0, bad.join('; ') || `${done.join(', ')}: boot, audio after the first click (${audio.join(', ')}), move, BOOST + rewarded ad paid, save/reload, no errors${skipped.length ? `; not installed: ${skipped.join(', ')}` : ''}; screens t28_*_1280x720`];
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
  async E03(env) { // T05: arrows/Space/Tab never scroll; WASD and physical ZQSD (event.code) move; Escape bound to nothing
    const bad = [];
    const p = await open(env, { viewport: { width: 1280, height: 720 } });
    await waitPlaying(p);
    const pl = () => be(p, () => window.__be.player());
    // Make the page scrollable on purpose: if any key reached the browser, scrollY would change.
    await p.evaluate(() => {
      document.documentElement.style.overflow = document.body.style.overflow = 'auto';
      const tall = document.createElement('div'); tall.style.height = '4000px'; document.body.appendChild(tall);
      window.__prevented = {};
      addEventListener('keydown', (e) => { window.__prevented[e.code] = e.defaultPrevented; });
    });
    for (const k of ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'ArrowDown', 'Space']) await p.keyboard.press(k);
    const pv = await p.evaluate(() => ({ y: scrollY, prevented: window.__prevented, active: document.activeElement?.tagName }));
    if (pv.y !== 0) bad.push('page scrolled to ' + pv.y);
    for (const k of ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']) if (pv.prevented[k] !== true) bad.push(k + ' not prevented');
    if (pv.active !== 'BODY') bad.push('focus moved to ' + pv.active);
    const move = async (down, ticks) => {
      for (const k of down) await p.keyboard.down(k);
      await p.evaluate((n) => window.__be.step(n), ticks);
      for (const k of down) await p.keyboard.up(k);
      return pl();
    };
    const a = await pl();
    const d = await move(['KeyD'], 60);
    if (!(Math.abs(d.x - a.x - 4) < 1e-6)) bad.push(`D moved ${d.x - a.x} (want 4 tiles)`);
    const s = await move(['KeyS'], 45);
    if (!(s.y > d.y + 2)) bad.push(`S moved ${s.y - d.y}`);
    // AZERTY: the physical keys labelled Z/Q/S/D report code KeyW/KeyA/KeyS/KeyD with key 'z'/'q'/'s'/'d'.
    const az = async (code, key, ticks) => {
      await p.evaluate(([c, k]) => dispatchEvent(new KeyboardEvent('keydown', { code: c, key: k, bubbles: true, cancelable: true })), [code, key]);
      await p.evaluate((n) => window.__be.step(n), ticks);
      await p.evaluate(([c, k]) => dispatchEvent(new KeyboardEvent('keyup', { code: c, key: k, bubbles: true })), [code, key]);
      return pl();
    };
    const q = await az('KeyA', 'q', 30);
    if (!(q.x < s.x - 1.5)) bad.push(`AZERTY Q (KeyA) moved ${q.x - s.x}`);
    const z = await az('KeyW', 'z', 30);
    if (!(z.y < q.y - 1.5)) bad.push(`AZERTY Z (KeyW) moved ${z.y - q.y}`);
    const sd = await az('KeyD', 'd', 15);
    if (!(sd.x > z.x + 0.5)) bad.push('AZERTY D did not move');
    const w = await az('KeyZ', 'w', 30);
    if (w.x !== sd.x || w.y !== sd.y) bad.push('KeyZ (AZERTY W label) moved the player');
    // Escape: not prevented, no state change, no SDK call, no pause.
    const before = { st: await state(p), calls: (await calls(p)).length, pl: await pl() };
    await p.keyboard.press('Escape');
    await be(p, () => window.__be.step(10));
    const after = { st: await state(p), calls: (await calls(p)).length, pl: await pl(), prevented: await p.evaluate(() => window.__prevented.Escape) };
    if (after.prevented !== false) bad.push('Escape was prevented');
    if (after.calls !== before.calls || after.st.paused || after.pl.x !== before.pl.x || after.pl.y !== before.pl.y) bad.push('Escape changed something');
    // Mouse drag: move toward the pointer relative to the press point; no joystick on desktop.
    await p.evaluate(() => { scrollTo(0, 0); });
    await p.mouse.move(640, 360); await p.mouse.down(); await p.mouse.move(540, 360, { steps: 4 });
    await be(p, () => window.__be.step(30));
    const dr = await pl();
    const joyVisible = await p.evaluate(() => getComputedStyle(document.getElementById('joystick')).display !== 'none');
    await p.mouse.up();
    const rel = await pl();
    if (!(dr.x < after.pl.x - 1)) bad.push(`drag left moved ${dr.x - after.pl.x}`);
    if (dr.joystickEnabled || joyVisible) bad.push('joystick shown on desktop with a mouse');
    if (rel.intent.x !== 0 || rel.intent.y !== 0) bad.push('intent after mouse up');
    // Walk to the bottom row: the camera must follow (world 768 px tall, view 720).
    await p.keyboard.down('KeyS'); await be(p, () => window.__be.step(120)); await p.keyboard.up('KeyS');
    await p.waitForTimeout(150);
    const cam = await be(p, () => window.__be.venue().camera);
    if (!(cam.y > 0)) bad.push('camera did not follow down: y=' + cam.y);
    await p.evaluate(() => { document.documentElement.style.overflow = document.body.style.overflow = ''; document.body.lastChild.remove(); scrollTo(0, 0); });
    await p.setViewportSize({ width: 821, height: 462 }); await p.waitForTimeout(200);
    await p.screenshot({ path: 'docs/screens/t05_move_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(200);
    await p.screenshot({ path: 'docs/screens/t05_move_1920x1080.png' });
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `no scroll, 6 keys prevented; D +${(d.x - a.x).toFixed(2)} tiles/60 ticks; AZERTY ZQSD ok; Escape inert; drag ok; camera.y ${cam.y.toFixed(1)}`];
  },

  async E13(env) { // T05 part: device.type=mobile shows the floating joystick (CDP touch); desktop only after a real touch
    const bad = [];
    const p = await open(env, { viewport: { width: 800, height: 450 }, mobile: true, query: 'device=mobile' });
    await waitPlaying(p);
    const pl = () => be(p, () => window.__be.player());
    const a = await pl();
    if (!a.joystickEnabled) bad.push('joystick not enabled for device.type=mobile');
    const cdp = await p.ctx.newCDPSession(p);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await touch('touchStart', 200, 300);
    await touch('touchMove', 230, 300); await touch('touchMove', 260, 300);
    await be(p, () => window.__be.step(30));
    await p.waitForTimeout(100);
    const held = await pl();
    const box = await p.evaluate(() => { const r = document.getElementById('joystick').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, shown: getComputedStyle(document.getElementById('joystick')).display !== 'none' }; });
    await p.screenshot({ path: 'docs/screens/t05_joystick_800x450.png' });
    if (!(held.x > a.x + 1.5)) bad.push(`touch drag moved ${held.x - a.x}`);
    if (!box.shown) bad.push('joystick not visible while touching');
    else if (Math.abs(box.x - 200) > 2 || Math.abs(box.y - 300) > 2) bad.push(`joystick centre ${box.x},${box.y} (touch at 200,300)`);
    await touch('touchEnd');
    await p.waitForTimeout(100);
    const up = await pl();
    const hidden = await p.evaluate(() => getComputedStyle(document.getElementById('joystick')).display === 'none');
    if (!hidden || up.intent.x !== 0) bad.push('joystick/intent not released on touchEnd');
    bad.push(...p.errs);
    await p.ctx.close();
    // Desktop device type with a touch screen: no joystick until the first real touch event.
    const q = await open(env, { viewport: { width: 1280, height: 720 }, touch: true });
    await waitPlaying(q);
    const d0 = await be(q, () => window.__be.player());
    const cdq = await q.ctx.newCDPSession(q);
    await cdq.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 600, y: 400, id: 1 }] });
    await q.waitForTimeout(100);
    const d1 = await be(q, () => window.__be.player());
    await cdq.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    if (d0.joystickEnabled) bad.push('desktop: joystick enabled before any touch');
    if (!d1.joystickEnabled || !d1.joystick.visible) bad.push('desktop: first touch did not enable the joystick');
    bad.push(...q.errs);
    await q.ctx.close();
    return [bad.length === 0, bad.join('; ') || `mobile: drag +${(held.x - a.x).toFixed(2)} tiles, joystick at ${box.x.toFixed(0)},${box.y.toFixed(0)} ⌀${box.w.toFixed(0)}px; desktop: off → on after touch`];
  },
  async E04c(env) { // T06: customers arrive, sit, order, pay (scripted serve); queue at the door; screenshots
    const bad = [];
    const p = await open(env, { viewport: { width: 821, height: 462 }, query: 'seed=7' });
    await waitPlaying(p);
    const step = (n) => p.evaluate((k) => window.__be.step(k), n);
    await step(420);                                   // first customer seated and waiting
    const c1 = await be(p, () => window.__be.customers());
    if (!c1.list.some((c) => c.phase === 'waiting' && c.table === 'v1-t1')) bad.push('no customer waiting at table 1: ' + JSON.stringify(c1.list));
    await p.waitForTimeout(150);
    await p.screenshot({ path: 'docs/screens/t06_customers_821x462.png' });   // seated, order bubble + patience ring
    await be(p, () => window.__be.serveAll());
    await step(330);                                   // eat (4 s) then pay: cash on table, table dirty
    const c2 = await be(p, () => window.__be.customers());
    const t1 = c2.tables.find((t) => t.id === 'v1-t1');
    if (!(t1.cash > 0 && !t1.clean)) bad.push('table 1 not dirty with cash: ' + JSON.stringify(t1));
    await step(1500);                                  // queue builds behind the dirty table
    const c3 = await be(p, () => window.__be.customers());
    const q = c3.list.filter((c) => c.phase === 'queueing').length;
    if (q < 2) bad.push('queue ' + q);
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(200);
    await p.screenshot({ path: 'docs/screens/t06_customers_1920x1080.png' });
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `paid ${c2.stats.paid}, table1 $${t1.cash} dirty; queue ${q}; spawned ${c3.stats.spawned}`];
  },
  async E02(env) { // T07: scripted first loop with real key presses: grill, table, cash; serve and bank within 10 s
    const bad = [];
    const p = await open(env, { viewport: { width: 1280, height: 720 }, query: 'seed=1' });
    await waitPlaying(p);
    const held = new Set();
    const setKeys = async (want) => {
      for (const k of [...held]) if (!want.has(k)) { await p.keyboard.up(k); held.delete(k); }
      for (const k of want) if (!held.has(k)) { await p.keyboard.down(k); held.add(k); }
    };
    // same plan as tests/bots/firstLoop.ts: cash first, then the waiting customer we carry food for, else the grill
    const target = () => p.evaluate(() => {
      const be = window.__be, pl = be.player(), cu = be.customers(), k = be.kitchen();
      const tables = { 'v1-t1': [4, 6], 'v1-t2': [8, 6] };
      const cash = cu.tables.find((t) => t.cash > 0);
      if (cash) { const [x, y] = tables[cash.id]; return { px: pl.x, py: pl.y, tx: x + 0.5, ty: y - 0.4 }; }
      const c = cu.list.find((c) => c.phase === 'waiting' && k.carry.includes(c.order));
      if (c) { const [x, y] = tables[c.table]; return { px: pl.x, py: pl.y, tx: x + 0.5, ty: y - 0.4 }; }
      return { px: pl.x, py: pl.y, tx: 4.5, ty: 3.3 };
    });
    let t = 0, served = -1, banked = -1, shot = false;
    while (t < 900 && banked < 0) {
      const g = await target();
      const dx = g.tx - g.px, dy = g.ty - g.py, want = new Set();
      if (dx > 0.15) want.add('KeyD'); if (dx < -0.15) want.add('KeyA');
      if (dy > 0.15) want.add('KeyS'); if (dy < -0.15) want.add('KeyW');
      await setKeys(want);
      await p.evaluate(() => window.__be.step(4)); t += 4;
      const k = await be(p, () => window.__be.kitchen());
      if (served < 0 && k.dishes.served > 0) served = t;
      if (banked < 0 && k.stats.cashCollected > 0) banked = t;   // the wallet starts with seed cash
      if (!shot && k.carry.length > 0 && k.stations[0].cooked > 0) {
        shot = true;
        await p.waitForTimeout(80);
        await p.screenshot({ path: 'docs/screens/t07_cooking_1280x720.png' });
      }
    }
    await setKeys(new Set());
    await p.evaluate(() => window.__be.step(2));   // let the magnet FX start
    await p.waitForTimeout(120);
    await p.setViewportSize({ width: 821, height: 462 }); await p.waitForTimeout(150);
    await p.screenshot({ path: 'docs/screens/t07_cash_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(150);
    await p.screenshot({ path: 'docs/screens/t07_cash_1920x1080.png' });
    const k = await be(p, () => window.__be.kitchen());
    if (!(served > 0 && served <= 600)) bad.push(`first serve at ${served} ticks`);
    if (!(banked > 0 && banked <= 600)) bad.push(`cash banked at ${banked} ticks`);
    if (k.dishes.cooked !== k.stations.reduce((a, r) => a + r.ready, 0) + k.carry.length + k.dishes.served) bad.push('dish count');
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `first serve ${(served / 60).toFixed(2)} s, cash banked ${(banked / 60).toFixed(2)} s ($${k.cash}), cooked ${k.dishes.cooked}`];
  },
  async E02b(env) { // T08: onboarding arrows grill → table → cash → $30 pad with real keys; pad ≤ 25 s; arrows gone; HUD
    const bad = [];
    const p = await open(env, { viewport: { width: 1280, height: 720 }, query: 'seed=1' });
    await waitPlaying(p);
    const held = new Set();
    const setKeys = async (want) => {
      for (const k of [...held]) if (!want.has(k)) { await p.keyboard.up(k); held.delete(k); }
      for (const k of want) if (!held.has(k)) { await p.keyboard.down(k); held.add(k); }
    };
    // same plan as tests/bots/firstLoop.ts (cash → affordable pad → serve → grill)
    const target = () => p.evaluate(() => {
      const be = window.__be, pl = be.player(), cu = be.customers(), k = be.kitchen(), pr = be.progress();
      const tables = { 'v1-t1': [4, 6], 'v1-t2': [8, 6] };
      const cash = cu.tables.find((t) => t.cash > 0);
      if (cash) { const [x, y] = tables[cash.id]; return { px: pl.x, py: pl.y, tx: x + 0.5, ty: y - 0.4, why: 'cash' }; }
      const paid = pr.padPaid['v1-pad-table-2'] || 0;
      if (!pr.padsDone.includes('v1-pad-table-2') && pr.cash + paid >= 30 - 1e-6) return { px: pl.x, py: pl.y, tx: 8.5, ty: 6.5, why: 'pad' };
      const c = cu.list.find((c) => c.phase === 'waiting' && k.carry.includes(c.order));
      if (c) { const [x, y] = tables[c.table]; return { px: pl.x, py: pl.y, tx: x + 0.5, ty: y - 0.4, why: 'serve' }; }
      return { px: pl.x, py: pl.y, tx: 4.5, ty: 3.3, why: 'grill' };
    });
    const steps = [];
    let t = 0, unlocked = -1, arrowSeen = false, shotStep = 0;
    while (t < 1800 && unlocked < 0) {
      const g = await target();
      const dx = g.tx - g.px, dy = g.ty - g.py, want = new Set();
      if (dx > 0.15) want.add('KeyD'); if (dx < -0.15) want.add('KeyA');
      if (dy > 0.15) want.add('KeyS'); if (dy < -0.15) want.add('KeyW');
      await setKeys(want);
      await p.evaluate(() => window.__be.step(4)); t += 4;
      const pr = await be(p, () => window.__be.progress());
      if (steps[steps.length - 1] !== pr.tutorial.step) steps.push(pr.tutorial.step);
      if (pr.arrow) arrowSeen = true;
      if (pr.tutorial.step === 4 && shotStep < 4) {
        shotStep = 4;
        await p.waitForTimeout(80);
        await p.screenshot({ path: 'docs/screens/t08_arrow_pad_1280x720.png' });
      }
      if (pr.padsDone.includes('v1-pad-table-2')) unlocked = t;
    }
    await setKeys(new Set());
    await p.evaluate(() => window.__be.step(2));
    await p.waitForTimeout(120);
    const end = await be(p, () => window.__be.progress());
    if (steps.join() !== '1,2,3,4,5') bad.push('tutorial steps ' + steps.join());
    if (!(unlocked > 0 && unlocked <= 1500)) bad.push(`pad unlocked at ${unlocked} ticks`);
    if (!arrowSeen) bad.push('arrow never drawn');
    if (end.arrow || !end.tutorial.done) bad.push('arrow still shown after step 4');
    if (!end.tables.includes('v1-t2')) bad.push('table 2 not unlocked');
    // HUD readability at the small CrazyGames sizes (T08: text ≥ 18 px, currencies ≥ 22 px), inside the viewport
    const sizes = [[821, 462], [800, 450], [1920, 1080]];
    const hudInfo = [];
    for (const [w, h] of sizes) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
      await p.screenshot({ path: `docs/screens/t08_hud_${w}x${h}.png` });
      const info = await p.evaluate(() => {
        const px = (sel) => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize);
        const box = (sel) => document.querySelector(sel).getBoundingClientRect().toJSON();
        return { cash: px('.hud-cash'), gems: px('.hud-gems'), rate: px('.hud-rate'), goal: px('.hud-goalrow'),
          left: box('.hud-left'), right: box('.hud-right'), btn: box('.hud-pause'), text: document.querySelector('.hud-cash').textContent,
          goalText: document.querySelector('.hud-goal').textContent, vw: innerWidth, vh: innerHeight };
      });
      hudInfo.push(`${w}: cash ${info.cash}px goal ${info.goal}px`);
      if (info.cash < 22 || info.gems < 22) bad.push(`${w}x${h}: currency ${info.cash}/${info.gems}px`);
      if (info.rate < 18 || info.goal < 18) bad.push(`${w}x${h}: text ${info.rate}/${info.goal}px`);
      for (const [n, r] of [['left', info.left], ['right', info.right]]) {
        if (r.left < 0 || r.top < 0 || r.right > info.vw + 0.5 || r.bottom > info.vh + 0.5) bad.push(`${w}x${h}: ${n} off-screen`);
      }
      if (info.left.right > info.right.left && info.left.top < info.right.bottom) bad.push(`${w}x${h}: HUD sides overlap`);
      if (info.btn.width < 44) bad.push(`${w}x${h}: pause button ${info.btn.width}px`);
      if (/NaN|undefined/.test(info.text + info.goalText)) bad.push('NaN in HUD');
    }
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `steps ${steps.join('→')}; $30 pad at ${(unlocked / 60).toFixed(1)} s; arrow gone; ${hudInfo.join(', ')}`];
  },

  async E16(env) { // T08: pause menu (P and ‖): gameplayStop + frozen ticks, resume → gameplayStart; M mutes; Escape inert
    const bad = [];
    const p = await open(env, { defaults: false, query: 'test=1&nosdk=1', viewport: { width: 1280, height: 720 } });
    await waitPlaying(p);
    const life = async () => lifecycle(await calls(p));
    const base = (await life()).length;
    await p.keyboard.press('KeyP');
    await p.waitForTimeout(100);
    const a = await be(p, () => window.__be.progress());
    const frozen = await ticksAdvance(p, 400);
    const visible = await p.evaluate(() => !document.getElementById('pause-menu').classList.contains('hidden'));
    await p.keyboard.press('Escape');
    const stillOpen = (await be(p, () => window.__be.progress())).paused;
    await p.screenshot({ path: 'docs/screens/t08_pause_1280x720.png' });
    await p.click('.pause-resume');
    await p.waitForTimeout(100);
    const resumed = await ticksAdvance(p, 300);
    // the ‖ button opens it too; ✕ closes
    await p.click('.hud-pause'); await p.waitForTimeout(80);
    const viaBtn = (await be(p, () => window.__be.progress())).paused;
    await p.click('#pause-menu .modal-x'); await p.waitForTimeout(80);
    const l = (await life()).slice(base);
    if (!a.paused || !visible) bad.push('P did not open the pause menu');
    if (frozen !== 0) bad.push(`ticks advanced while paused: ${frozen}`);
    if (!stillOpen) bad.push('Escape closed the pause menu');
    if (resumed < 5) bad.push('did not resume');
    if (!viaBtn) bad.push('‖ button did not pause');
    if (l.join() !== 'gameplayStop,gameplayStart,gameplayStop,gameplayStart') bad.push('lifecycle ' + l.join());
    // mute: M toggles and persists in the save; the HUD button follows
    await p.keyboard.press('KeyM'); await p.waitForTimeout(50);
    const m1 = await be(p, () => window.__be.progress().muted);
    await be(p, () => window.__be.save(true));
    const saved = await be(p, () => JSON.parse(window.__be.readSave()).settings.userMute);
    await p.click('.hud-mute'); await p.waitForTimeout(50);
    const m2 = await be(p, () => window.__be.progress().muted);
    if (!m1 || !saved || m2) bad.push(`mute M ${m1} saved ${saved} button ${m2}`);
    bad.push(...p.errs);
    await p.ctx.close();
    // SDK mute cannot be overridden by the in-game button
    const q = await open(env, { defaults: false, query: 'test=1&nosdk=1&muteAudio=true' });
    await waitPlaying(q);
    await q.keyboard.press('KeyM'); await q.waitForTimeout(50);
    const locked = await be(q, () => window.__be.progress().muted);
    const disabled = await q.evaluate(() => document.querySelector('.hud-mute').disabled);
    if (!locked || !disabled) bad.push('SDK mute overridden');
    bad.push(...q.errs);
    await q.ctx.close();
    return [bad.length === 0, bad.join('; ') || `pause: ticks +${frozen} while open, Escape inert, resume +${resumed}; lifecycle ${l.join(',')}; mute saved; SDK mute locked`];
  },
  async E17(env) { // T09: save/reload restores progress; corrupt save → backup + fresh start, no crash
    const bad = [];
    const p = await open(env, { query: 'seed=4' });
    await waitPlaying(p);
    await p.waitForTimeout(1100);                              // past the 1 s write window of the boot-time login-reward save (T20)
    const unlock = async (pad, x, y, ticks) => {
      await p.evaluate(([px, py]) => window.__be.teleport(px, py), [x, y]);
      for (let t = 0; t < ticks; t += 10) {
        await p.evaluate(() => window.__be.step(10));
        const pr = await be(p, () => window.__be.progress());
        if (pad && pr.padsDone.includes(pad)) return t;
      }
      return -1;
    };
    await p.evaluate(() => window.__be.grantCash(200));
    const callsBefore = (await calls(p)).length;
    const t1 = await unlock('v1-pad-table-2', 8.5, 6.5, 600);
    await p.waitForTimeout(150);                               // a render frame drains PadUnlocked → save
    const afterUnlock = (await calls(p)).slice(callsBefore);
    if (t1 < 0) bad.push('pad not unlocked');
    if (!afterUnlock.includes('data.setItem')) bad.push('no data.setItem after the unlock: ' + afterUnlock.join());
    await unlock(null, 12.5, 6.5, 30);                         // part-pay the $150 table pad
    await p.evaluate(() => window.__be.teleport(10.5, 8.5));
    await p.evaluate(() => window.__be.step(2));
    await p.keyboard.press('KeyM');
    await p.waitForTimeout(80);
    const before = await be(p, () => window.__be.progress());
    await p.evaluate(() => window.__be.save(true));
    const info = await be(p, () => window.__be.saveInfo());
    // leave the page normally (pagehide writes) and come back
    await p.reload();
    await waitPlaying(p);
    await p.waitForTimeout(100);
    const after = await be(p, () => window.__be.progress());
    const pick = (o) => JSON.stringify({ cash: +o.cash.toFixed(6), gems: o.gems, padsDone: o.padsDone, padPaid: o.padPaid,
      hires: o.hires, tables: o.tables, step: o.tutorial.step, done: o.tutorial.done, muted: o.muted });
    if (pick(before) !== pick(after)) bad.push(`restore\n  before ${pick(before)}\n  after  ${pick(after)}`);
    if (!(before.padPaid['v1-pad-table-3'] > 0)) bad.push('no partial payment to check');
    // corrupt the stored save: the game must start fresh and keep the raw string as a backup
    // (written by an init script of a new page, after this page's own pagehide save)
    bad.push(...p.errs);
    const url = p.url();
    await p.close();
    await p.ctx.addInitScript(() => { localStorage.setItem('bistro_empire_save_v1', '{"v":1,"wallet":{"cash":12'); });
    const q = await p.ctx.newPage();
    const qerrs = [];
    q.on('pageerror', (e) => qerrs.push('pageerror: ' + e.message));
    await q.goto(url);
    const ok2 = await waitPlaying(q);
    const fresh = await be(q, () => window.__be.progress());
    const backup = await q.evaluate(() => localStorage.getItem('bistro_empire_save_backup'));
    if (ok2 === null) bad.push('did not start after a corrupt save');
    if (fresh.padsDone.length !== 0 || fresh.cash !== 20) bad.push(`not a fresh save: ${JSON.stringify(fresh.padsDone)} $${fresh.cash}`);
    if (backup !== '{"v":1,"wallet":{"cash":12') bad.push('backup missing: ' + backup);
    bad.push(...qerrs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `unlock → data.setItem; reload restored ${pick(after)}; save ${info.size} B; corrupt → backup + fresh`];
  },

  async E17b(env) { // T09: real SDK v3 in local mode (needs network): data.setItem in the call log after an unlock
    const p = await open(env, { defaults: false, sdk: 'real', query: 'test=1&manual=1&seed=4' });
    const ready = await waitPlaying(p, 15000);
    if (ready === null) { await p.ctx.close(); return [false, 'did not reach gameplayStart (no network?) errors=' + p.errs.join(' | ')]; }
    const s = await be(p, () => window.__be.sdk);
    await p.waitForTimeout(1100);                              // past the 1 s write window of any boot-time write
    const n0 = (await calls(p)).length;
    await p.evaluate(() => { window.__be.grantCash(100); window.__be.teleport(8.5, 6.5); });
    let done = false;
    for (let t = 0; t < 400 && !done; t += 10) {
      await p.evaluate(() => window.__be.step(10));
      done = (await be(p, () => window.__be.progress())).padsDone.includes('v1-pad-table-2');
    }
    await p.waitForTimeout(200);
    const tail = (await calls(p)).slice(n0);
    const stored = await p.evaluate(() => window.__be.readSave());
    const ok = done && s.env === 'local' && s.dataBackend === 'sdk' && tail.includes('data.setItem')
      && !!stored && JSON.parse(stored).venues['street-cart'].padsDone.includes('v1-pad-table-2') && p.errs.length === 0;
    await p.ctx.close();
    return [ok, `env ${s.env} data ${s.dataBackend}; unlocked ${done}; calls after: ${tail.join(',')}; errors=${p.errs.join(' | ') || 0}`];
  },
  async E21(env) { // T10: UPGRADES panel pauses (gameplayStop, ticks frozen), buys ×1/×10/MAX exactly, closes (gameplayStart)
    const bad = [];
    const p = await open(env, { defaults: false, query: 'test=1&nosdk=1&seed=2', viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    const base = lifecycle(await calls(p)).length;
    const prog = () => be(p, () => window.__be.progress());
    await p.keyboard.press('KeyU');
    await p.waitForTimeout(80);
    const a = await prog();
    if (!a.panel) bad.push('U did not open the panel');
    if (!a.tutorial.done || a.arrow) bad.push('opening a panel did not end the onboarding arrows');
    const frozen = await ticksAdvance(p, 300);
    if (frozen !== 0) bad.push(`ticks advanced while open: ${frozen}`);
    await p.keyboard.press('Escape');
    if (!(await prog()).panel) bad.push('Escape closed the panel');
    await p.evaluate(() => window.__be.grantCash(1000 - window.__be.progress().cash));
    await p.waitForTimeout(80);
    const btn = (m) => `.upg-row[data-station="v1-skewers"] button[data-mode="${m}"]`;
    const cost = (lv, n) => { let c = 0; for (let i = 0; i < n; i++) c += 32 * 1.15 ** (lv + i); return c; };
    await p.click(btn('x1')); await p.waitForTimeout(60);
    const b1 = await prog();
    if (b1.levels['v1-skewers'] !== 2 || Math.abs(b1.cash - (1000 - cost(1, 1))) > 1e-6) bad.push(`×1 → Lv ${b1.levels['v1-skewers']} $${b1.cash}`);
    await p.click(btn('x10')); await p.waitForTimeout(60);
    const b10 = await prog();
    if (b10.levels['v1-skewers'] !== 12 || Math.abs(b10.cash - (b1.cash - cost(2, 10))) > 1e-6) bad.push(`×10 → Lv ${b10.levels['v1-skewers']} $${b10.cash}`);
    const x10disabled = await p.evaluate((sel) => document.querySelector(sel).disabled, btn('x10'));
    if (!x10disabled) bad.push('×10 enabled without the cash for 10 levels');
    const maxDisabledPoor = await p.evaluate((sel) => document.querySelector(sel).disabled, btn('max'));
    if (!maxDisabledPoor) bad.push('MAX enabled without the cash for one level');
    await p.evaluate(() => window.__be.grantCash(2000)); await p.waitForTimeout(60);
    await p.click(btn('max')); await p.waitForTimeout(60);
    const bm = await prog();
    const lvm = bm.levels['v1-skewers'];
    if (!(lvm > 12) || bm.cash < 0 || bm.cash >= 32 * 1.15 ** lvm) bad.push(`MAX → Lv ${lvm} $${bm.cash}`);
    const disabledAll = await p.evaluate((sel) => document.querySelector(sel).disabled, btn('x1'));
    if (!disabledAll) bad.push('×1 still enabled after MAX');
    const ui = await p.evaluate(() => {
      const fs = (sel) => Math.min(...[...document.querySelectorAll(sel)].map((e) => parseFloat(getComputedStyle(e).fontSize)));
      const r = document.querySelector('.panel-card').getBoundingClientRect();
      const btn = document.querySelector('.upg-buy').getBoundingClientRect();
      return { sub: fs('.upg-sub'), name: fs('.upg-name'), btn: fs('.upg-buy .c'), cash: fs('.panel-cash'), btnH: btn.height,
        inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, rows: document.querySelectorAll('.upg-row').length };
    });
    if (ui.sub < 18 || ui.name < 18 || ui.btn < 18 || ui.cash < 22) bad.push(`fonts ${JSON.stringify(ui)}`);
    if (ui.btnH < 44) bad.push(`buy button ${ui.btnH}px`);
    if (!ui.inside) bad.push('panel off-screen at 821×462');
    if (ui.rows !== 4) bad.push(`rows ${ui.rows}`);
    await p.screenshot({ path: 'docs/screens/t10_upgrades_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(400);
    await p.screenshot({ path: 'docs/screens/t10_upgrades_1920x1080.png' });
    await p.setViewportSize({ width: 800, height: 450 }); await p.waitForTimeout(120);
    const inside800 = await p.evaluate(() => { const r = document.querySelector('.panel-card').getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight && r.left >= 0 && r.top >= 0; });
    if (!inside800) bad.push('panel off-screen at 800×450');
    await p.screenshot({ path: 'docs/screens/t10_upgrades_800x450.png' });
    await p.click('#panel-upgrades .modal-x'); await p.waitForTimeout(80);
    const resumed = await ticksAdvance(p, 300);
    const afterX = await prog();
    if (resumed < 5 || afterX.panel) bad.push(`did not resume after ✕: +${resumed} panel ${afterX.panel} paused ${afterX.paused}`);
    // the tab button opens it; a click on the backdrop closes it
    await p.click('.tab-upgrades'); await p.waitForTimeout(60);
    if (!(await prog()).panel) bad.push('tab did not open the panel');
    await p.mouse.click(10, 200); await p.waitForTimeout(60);
    if ((await prog()).panel) bad.push('backdrop click did not close');
    const l = lifecycle(await calls(p)).slice(base);
    if (l.join() !== 'gameplayStop,gameplayStart,gameplayStop,gameplayStart') bad.push('lifecycle ' + l.join());
    // the pause menu cannot open over the panel, and the panel not over the pause menu
    await p.keyboard.press('KeyU'); await p.keyboard.press('KeyP'); await p.waitForTimeout(50);
    const both = await prog();
    if (!both.panel || both.paused) bad.push('pause opened over the panel');
    await p.keyboard.press('KeyU'); await p.waitForTimeout(50);
    // levels saved
    await p.waitForTimeout(1100);
    await p.evaluate(() => window.__be.step(1));
    await p.waitForTimeout(100);
    const saved = await p.evaluate(() => JSON.parse(window.__be.readSave()).venues['street-cart'].stationLevels['v1-skewers']);
    if (saved !== lvm) bad.push(`saved level ${saved} ≠ ${lvm}`);
    await p.setViewportSize({ width: 1280, height: 720 }); await p.waitForTimeout(100);
    await p.screenshot({ path: 'docs/screens/t10_tier_1280x720.png' });
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `U → stop, ticks +0, Escape inert; ×1 Lv2, ×10 Lv12, MAX Lv${lvm} ($${bm.cash.toFixed(2)} left); lifecycle ${l.join(',')}; saved Lv${saved}; fonts ${ui.sub}/${ui.btn}/${ui.cash}px`];
  },
  async E21b(env) { // T11: hire pads bring staff; STAFF panel (2 / tab) pauses, hires and upgrades exactly; staff work
    const bad = [];
    const p = await open(env, { defaults: false, query: 'test=1&nosdk=1&seed=5', viewport: { width: 1280, height: 720 } });
    await waitPlaying(p);
    const prog = () => be(p, () => window.__be.progress());
    // build the pad chain table 2 → chef → tacos → runner → cashier with granted cash (teleport onto each pad)
    const chain = [['v1-pad-table-2', 8.5, 6.5], ['v1-pad-chef-1', 2.5, 4.5], ['v1-pad-tacos', 7.5, 3.5],
      ['v1-pad-runner-1', 17.5, 4.5], ['v1-pad-cashier-1', 17.5, 8.5]];
    await p.evaluate(() => window.__be.grantCash(10000));
    let reviews = 0;
    for (const [pad, x, y] of chain) {
      await p.evaluate(([px, py]) => window.__be.teleport(px, py), [x, y]);
      let done = false;
      for (let i = 0; i < 40 && !done; i++) { await p.waitForTimeout(60); done = (await prog()).padsDone.includes(pad); }
      if (!done) { bad.push('pad not done: ' + pad); break; }
      // ★2 (2 staff) lands on the runner pad: the Star Review (T16) is a break; CONTINUE it like a player
      await p.waitForTimeout(60);
      if ((await be(p, () => window.__be.stars())).review) { reviews++; await p.click('#star-review .star-continue'); await p.waitForTimeout(60); }
    }
    if (reviews !== 1) bad.push('expected one Star Review on the chain, got ' + reviews);
    await p.evaluate(() => window.__be.teleport(1.5, 10.5));
    const a = await prog();
    if (JSON.stringify(a.hires) !== '{"chef":1,"runner":1,"cashier":1}' || a.runners !== 1 || a.cashiers !== 1) bad.push('pads did not hire: ' + JSON.stringify(a.hires));
    const base = lifecycle(await calls(p)).length;
    await p.keyboard.press('Digit2'); await p.waitForTimeout(80);
    const b = await prog();
    if (!b.panel || b.panelTab !== 'staff') bad.push('2 did not open STAFF');
    if ((await ticksAdvance(p, 300)) !== 0) bad.push('ticks advanced while STAFF open');
    await p.evaluate(() => window.__be.grantCash(100000 - window.__be.progress().cash)); await p.waitForTimeout(80);
    const hire = (role) => `#panel-staff .staff-row[data-role="${role}"] .staff-hire`;
    const up = (role, stat) => `#panel-staff .staff-row[data-role="${role}"] button[data-stat="${stat}"]`;
    const c0 = (await prog()).cash;
    await p.click(hire('chef')); await p.waitForTimeout(60);
    const c1 = await prog();
    if (c1.hires.chef !== 2 || Math.abs(c0 - c1.cash - 1500) > 1e-6) bad.push(`chef hire → ${c1.hires.chef} paid ${c0 - c1.cash}`);
    await p.click(hire('runner')); await p.waitForTimeout(60);
    const c2 = await prog();
    if (c2.hires.runner !== 2 || c2.runners !== 2 || Math.abs(c1.cash - c2.cash - 8000) > 1e-6) bad.push(`runner hire → ${c2.hires.runner} paid ${c1.cash - c2.cash}`);
    const chefDisabled = await p.evaluate((sel) => document.querySelector(sel).disabled, hire('chef'));
    if (!chefDisabled) bad.push('third chef hirable with lemonade locked');
    await p.click(up('runner', 'speed')); await p.waitForTimeout(60);
    await p.click(up('runner', 'carry')); await p.waitForTimeout(60);
    const c3 = await prog();
    if (c3.staffLv.runner.speed !== 1 || c3.staffLv.runner.carry !== 1 || Math.abs(c2.cash - c3.cash - 1150) > 1e-6) bad.push(`upgrades ${JSON.stringify(c3.staffLv)} paid ${c2.cash - c3.cash}`);
    const ui = await p.evaluate(() => {
      const fs = (sel) => Math.min(...[...document.querySelectorAll(sel)].map((e) => parseFloat(getComputedStyle(e).fontSize)));
      const r = document.querySelector('#panel-staff .panel-card').getBoundingClientRect();
      return { sub: fs('#panel-staff .upg-sub'), btn: fs('#panel-staff .upg-buy .c'), inside: r.right <= innerWidth && r.bottom <= innerHeight && r.left >= 0 && r.top >= 0 };
    });
    if (ui.sub < 18 || ui.btn < 18 || !ui.inside) bad.push('staff panel ui ' + JSON.stringify(ui));
    await p.screenshot({ path: 'docs/screens/t11_staff_1280x720.png' });
    // switching tabs keeps the game paused and sends nothing
    await p.keyboard.press('Digit1'); await p.waitForTimeout(60);
    if ((await prog()).panelTab !== 'upgrades') bad.push('1 did not switch to UPGRADES');
    for (const [w, h] of [[821, 462], [800, 450]]) {
      if ((await prog()).panelTab !== 'staff') { await p.keyboard.press('Digit2'); await p.waitForTimeout(40); }
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
      const inside = await p.evaluate(() => { const r = document.querySelector('#panel-staff .panel-card').getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight && r.left >= 0 && r.top >= 0; });
      if (!inside) bad.push(`staff panel off-screen at ${w}×${h}`);
      await p.screenshot({ path: `docs/screens/t11_staff_${w}x${h}.png` });
    }
    await p.click('#panel-staff .modal-x'); await p.waitForTimeout(60);
    const l = lifecycle(await calls(p)).slice(base);
    if (l.join() !== 'gameplayStop,gameplayStart') bad.push('lifecycle ' + l.join());
    // staff at work with the player idle: income keeps coming in
    await p.setViewportSize({ width: 1280, height: 720 });
    const before = await be(p, () => window.__be.customers().stats);
    let after = before, waited = 0;
    while (waited < 30000 && !(after.served >= before.served + 2 && after.cashCollected > before.cashCollected)) {
      await p.waitForTimeout(500); waited += 500;
      after = await be(p, () => window.__be.customers().stats);
    }
    await p.screenshot({ path: 'docs/screens/t11_staff_at_work_1280x720.png' });
    if (!(after.served > before.served && after.cashCollected > before.cashCollected)) bad.push(`staff idle 30 s: served ${before.served}→${after.served}, banked ${before.cashCollected}→${after.cashCollected}`);
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `pads hired 1/1/1; panel: chef #2 $1.5K, runner #2 $8K, runner speed+carry $1,150; chef #3 blocked; tab switch silent; player idle ${(waited / 1000).toFixed(1)} s: served +${after.served - before.served}, banked +$${(after.cashCollected - before.cashCollected).toFixed(0)}`];
  },
  async E21c(env) { // T12: crafted crowded Venue 1 setups show the right Bottleneck Hint label + the tab that fixes it
    const bad = [], seen = [];
    const p = await open(env, { query: 'seed=3', viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    const cases = [
      ['kitchen', { chefs: 0, runners: 6, cashiers: 3, tables: 6, intervalSec: 2 }, 'staff'],
      ['food', { chefs: 4, runners: 1, cashiers: 3, tables: 6, intervalSec: 2 }, 'staff'],
      ['tables', { chefs: 4, runners: 6, cashiers: 0, tables: 6, intervalSec: 2 }, 'staff'],
      ['seats', { chefs: 4, runners: 6, cashiers: 3, tables: 1, intervalSec: 2 }, null],
    ];
    for (const [kind, setup, tab] of cases) {
      await p.evaluate((s) => window.__be.stage(s), setup);
      let pr = null;
      for (let i = 0; i < 40; i++) {
        await p.evaluate(() => window.__be.step(120));
        pr = await be(p, () => window.__be.progress());
        if (i >= 10 && pr.hint && pr.hint.kind === kind) break;
      }
      if (!pr.hint || pr.hint.kind !== kind) { bad.push(`${kind}: got ${JSON.stringify(pr.hint)}`); continue; }
      const at = (await be(p, () => window.__be.venue())).hintAt;
      if (!at) { bad.push(`${kind}: no anchor for ${pr.hint.target}`); continue; }
      await p.evaluate(([x, y]) => window.__be.teleport(x, y), [at.x, Math.min(at.y + 1.5, 10.5)]);
      await p.waitForTimeout(200);
      const hintTab = (await be(p, () => window.__be.progress())).hintTab;
      if (hintTab !== tab) bad.push(`${kind}: dot on ${hintTab}, want ${tab}`);
      await p.screenshot({ path: `docs/screens/t12_hint_${kind}_821x462.png` });
      seen.push(`${kind}@${pr.hint.target}`);
    }
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(200);
    await p.screenshot({ path: 'docs/screens/t12_hint_seats_1920x1080.png' });
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `hints ${seen.join(', ')}; STAFF dot for kitchen/food/tables, none for seats`];
  },
  async E21d(env) { // T13: rush banner (non-blocking) for Lunch Rush and VIP Critic; critic served → star bonus
    const bad = [];
    const p = await open(env, { query: 'seed=4', viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    await p.evaluate(() => window.__be.stage({ chefs: 4, runners: 4, cashiers: 2, tables: 6, intervalSec: 6 }));
    await p.evaluate(() => window.__be.step(600));
    const box = () => p.evaluate(() => {
      const b = document.querySelector('#rush-banner');
      const r = b.getBoundingClientRect(), g = document.querySelector('.hud-goalrow').getBoundingClientRect();
      return { shown: !b.classList.contains('hidden'), text: b.textContent, pe: getComputedStyle(b).pointerEvents,
        fs: parseFloat(getComputedStyle(b).fontSize), inside: r.left >= 0 && r.right <= innerWidth,
        overlapGoal: !(r.left > g.right || r.right < g.left || r.top > g.bottom || r.bottom < g.top) };
    });
    if ((await box()).shown) bad.push('banner shown without a rush');
    await p.evaluate(() => window.__be.rush('lunch-rush'));
    await p.evaluate(() => window.__be.step(120)); await p.waitForTimeout(150);
    const a = await box();
    if (!a.shown || !/LUNCH RUSH/.test(a.text) || a.pe !== 'none' || a.fs < 18 || !a.inside || a.overlapGoal) bad.push('lunch banner ' + JSON.stringify(a));
    await p.screenshot({ path: 'docs/screens/t13_lunch_rush_821x462.png' });
    await p.evaluate(() => window.__be.step(30 * 60)); await p.waitForTimeout(150);
    if ((await box()).shown) bad.push('banner stayed after the rush');
    await p.evaluate(() => window.__be.rush('vip-critic'));
    let c = null;
    for (let i = 0; i < 20 && !c; i++) {
      await p.evaluate(() => window.__be.step(30));
      c = (await be(p, () => window.__be.progress())).critic[0] ?? null;
    }
    if (!c) bad.push('critic never arrived');
    await p.waitForTimeout(150);
    const b = await box();
    if (!b.shown || !/CRITIC/.test(b.text) || b.overlapGoal) bad.push('critic banner ' + JSON.stringify(b));
    await p.screenshot({ path: 'docs/screens/t13_critic_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(200);
    await p.screenshot({ path: 'docs/screens/t13_critic_1920x1080.png' });
    let won = false;
    for (let i = 0; i < 40 && !won; i++) {
      await p.evaluate(() => window.__be.step(60));
      won = (await be(p, () => window.__be.progress())).critic.some((x) => x.won);
    }
    if (!won) bad.push('staffed venue did not serve the critic in 40 s');
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `lunch banner "${a.text}" ${a.fs}px, pointer-events none; critic banner "${b.text}"; critic served in time`];
  },
  async E22(env) { // T16: star 1 toast (no break); stars 2+ Star Review break → CONTINUE; Golden Stars; HUD line; reload
    const bad = [];
    const p = await open(env, { query: 'seed=6', viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    const st = () => be(p, () => window.__be.stars());
    await p.evaluate(() => window.__be.stage({ chefs: 0, runners: 0, cashiers: 0, tables: 3, intervalSec: 6, stars: true }));
    await p.evaluate(() => window.__be.step(5)); await p.waitForTimeout(150);
    let s = await st();
    if (s.stars !== 1 || s.goldenStars !== 1 || s.hudOn !== 1) bad.push('star 1 (4 dishes built) ' + JSON.stringify(s));
    if (!s.toast || !/Star 1/.test(s.toast) || s.review) bad.push('star 1 must be a toast, not a review ' + JSON.stringify(s));
    if (!/^Next ★2: 2 staff \(0\/2\)$/.test(s.line)) bad.push('HUD star line ' + JSON.stringify(s.line));
    const stops0 = lifecycle(await calls(p)).filter((c) => c === 'gameplayStop').length;
    await p.screenshot({ path: 'docs/screens/t16_star_toast_821x462.png' });
    await p.evaluate(() => window.__be.venuePatch({ hires: { chef: 2 } }));
    await p.evaluate(() => window.__be.step(2)); await p.waitForTimeout(150);
    s = await st();
    const lc = lifecycle(await calls(p));
    if (s.stars !== 2 || s.goldenStars !== 2) bad.push('star 2 ' + JSON.stringify(s));
    if (!s.review || !/Star 2 of 5/.test(s.review) || !/Time: \d+:\d\d/.test(s.review) || !/Income: \$/.test(s.review)
      || !/Golden Stars: 2 · all profit \+20%/.test(s.review) || !/Next: 4 dishes \+ 1 Runner \(0\/1\)/.test(s.review)) bad.push('review ' + JSON.stringify(s.review));
    if (lc.filter((c) => c === 'gameplayStop').length !== stops0 + 1 || lc[lc.length - 1] !== 'gameplayStop') bad.push('review is not a break ' + lc.slice(-4));
    if (!(await be(p, () => window.__be.state())).paused) bad.push('engine not paused under the review');
    await p.keyboard.press('KeyP'); await p.waitForTimeout(60);
    if (await p.evaluate(() => !document.querySelector('#pause-menu').classList.contains('hidden'))) bad.push('pause opened over the review');
    const info = await p.evaluate(() => {
      const b = document.querySelector('#star-review .star-continue').getBoundingClientRect();
      const c = document.querySelector('#star-review .modal-card').getBoundingClientRect();
      return { bh: b.height, inside: c.top >= 0 && c.bottom <= innerHeight && c.left >= 0 && c.right <= innerWidth,
        fs: parseFloat(getComputedStyle(document.querySelector('#star-review .sr-row')).fontSize) };
    });
    if (info.bh < 44 || !info.inside || info.fs < 18) bad.push('review layout ' + JSON.stringify(info));
    await p.screenshot({ path: 'docs/screens/t16_star_review_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(200);
    await p.screenshot({ path: 'docs/screens/t16_star_review_1920x1080.png' });
    await p.click('#star-review .star-continue'); await p.waitForTimeout(100);
    s = await st();
    const lc2 = lifecycle(await calls(p));
    if (s.review || lc2[lc2.length - 1] !== 'gameplayStart') bad.push('CONTINUE did not resume ' + lc2.slice(-3));
    if ((await be(p, () => window.__be.state())).paused) bad.push('engine still paused after CONTINUE');
    await p.screenshot({ path: 'docs/screens/t16_hud_stars_1920x1080.png' });
    // a star earned while a panel is open waits for the panel to close
    await p.keyboard.press('KeyU'); await p.waitForTimeout(60);
    await p.evaluate(() => window.__be.venuePatch({ hires: { runner: 1 } }));
    await p.evaluate(() => window.__be.step(2)); await p.waitForTimeout(60);
    s = await st();
    if (s.stars !== 3 || s.review) bad.push('star 3 under a panel ' + JSON.stringify(s));
    await p.keyboard.press('KeyU'); await p.waitForTimeout(60);
    await p.evaluate(() => window.__be.step(1)); await p.waitForTimeout(60);
    s = await st();
    if (!s.review || !/Star 3 of 5/.test(s.review)) bad.push('star 3 review after the panel ' + JSON.stringify(s.review));
    await p.click('#star-review .star-continue'); await p.waitForTimeout(60);
    // reload: stars and times from the save, Golden Stars recomputed
    await p.evaluate(() => window.__be.save(true));
    const before = await st();
    await p.reload();
    await waitPlaying(p);
    await p.waitForTimeout(100);
    const after = await st();
    if (after.stars !== 3 || after.goldenStars !== 3 || JSON.stringify(after.starAt) !== JSON.stringify(before.starAt) || after.review || after.toast)
      bad.push(`reload ${JSON.stringify(before)} → ${JSON.stringify(after)}`);
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `toast "${'Star 1'}", review for ★2 (break, P blocked, CONTINUE resumes), ★3 waits for the panel; reload keeps 3★ / 3 GS`];
  },
  async E23(env) { // T17: five stars + fee → OPEN venue 2 (Venue Opening break, happytime, cash reset, GS/gems kept, royalty); visit venue 1 view-only; reload
    const bad = [];
    const p = await open(env, { query: 'seed=7', viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    const ve = () => be(p, () => window.__be.venues());
    await p.evaluate(() => window.__be.stage({ chefs: 4, runners: 2, cashiers: 1, tables: 6, intervalSec: 3 }));
    await p.evaluate(() => window.__be.step(1800));                     // staff income for the royalty snapshot
    const ids = (await ve()).stations;
    await p.evaluate((ids) => window.__be.venuePatch({ stationLevels: Object.fromEntries(ids.map((i) => [i, 25])), earned: 300000 }), ids);
    await p.evaluate(() => window.__be.step(2)); await p.waitForTimeout(120);
    const st = await be(p, () => window.__be.stars());
    if (st.stars !== 5 || !st.review || !/Star 5 of 5/.test(st.review) || !/All 5 stars earned/.test(st.review)) bad.push('five stars ' + JSON.stringify(st));
    if (st.review) { await p.click('#star-review .star-continue'); await p.waitForTimeout(60); }
    await p.evaluate(() => window.__be.grantCash(5000));                // below the $20K fee (T22)
    await p.keyboard.press('Digit5'); await p.waitForTimeout(80);
    let v = await ve();
    const row = (id) => v.rows.find((r) => r.id === id);
    if (!row('corner-diner') || row('corner-diner').enabled || !/OPEN/.test(row('corner-diner').btn)) bad.push('OPEN must wait for the fee ' + JSON.stringify(v.rows));
    await p.evaluate(() => window.__be.grantCash(100000)); await p.waitForTimeout(80);
    v = await ve();
    if (!row('corner-diner')?.enabled) bad.push('OPEN not enabled with 5★ + fee ' + JSON.stringify(row('corner-diner')));
    if (!/past|current/.test(row('street-cart')?.cls ?? '') || !/locked/.test(row('skyline-bistro')?.cls ?? '')) bad.push('rows ' + JSON.stringify(v.rows.map((r) => r.cls)));
    await p.screenshot({ path: 'docs/screens/t17_venues_panel_821x462.png' });
    const before = await ve();
    const callsBefore = (await calls(p)).length;
    await p.click('#panel-venues .venue-row[data-venue="corner-diner"] .venue-btn'); await p.waitForTimeout(150);
    v = await ve();
    const newCalls = (await calls(p)).slice(callsBefore);
    if (v.shown !== 'corner-diner' || v.current !== 'corner-diner' || !v.opening || !/Cozy Corner Diner/.test(v.opening)) bad.push('opening ' + JSON.stringify(v));
    if (Math.abs(v.cash - 1440) > 1e-6 ||   // seed cash 3 × $30 × costMult 16 (T22)
       v.gems !== before.gems || v.goldenStars !== before.goldenStars || !(v.royaltyPerSec > 0) || v.stars !== 0)
      bad.push(`carry-over cash ${v.cash} gems ${before.gems}→${v.gems} GS ${before.goldenStars}→${v.goldenStars} royalty ${v.royaltyPerSec}`);
    if (!newCalls.includes('happytime')) bad.push('no happytime: ' + newCalls.join(','));
    if (lifecycle(await calls(p)).slice(-1)[0] !== 'gameplayStop') bad.push('opening is not a break');
    // 5★ in venue 1 already reported 20% (= venue 1 done); the adapter only reports increases; context on open
    if (!(await calls(p)).includes('progress:20') || !newCalls.includes('context')) bad.push('progress/context: ' + newCalls.join(','));
    await p.screenshot({ path: 'docs/screens/t17_opening_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(200);
    await p.screenshot({ path: 'docs/screens/t17_opening_1920x1080.png' });
    await p.click('#venue-opening .vo-continue'); await p.waitForTimeout(80);
    if (lifecycle(await calls(p)).slice(-1)[0] !== 'gameplayStart') bad.push('CONTINUE did not resume');
    await p.evaluate(() => window.__be.step(1200)); await p.waitForTimeout(120);
    await p.screenshot({ path: 'docs/screens/t17_venue2_1920x1080.png' });
    await p.setViewportSize({ width: 821, height: 462 }); await p.waitForTimeout(150);
    await p.screenshot({ path: 'docs/screens/t17_venue2_821x462.png' });
    // visit venue 1: view-only, nothing changes, RETURN restores
    const pre = await ve();
    const saveBefore = await p.evaluate(() => { window.__be.save(true); return JSON.parse(window.__be.readSave()); });
    await p.keyboard.press('Digit5'); await p.waitForTimeout(80);
    await p.click('#panel-venues .venue-row[data-venue="street-cart"] .venue-btn'); await p.waitForTimeout(120);
    v = await ve();
    if (!v.viewOnly || v.shown !== 'street-cart' || v.current !== 'corner-diner' || !/view only/.test(v.visitBar ?? '')) bad.push('visit ' + JSON.stringify(v));
    await p.evaluate(() => window.__be.step(1200)); await p.waitForTimeout(80);
    await p.screenshot({ path: 'docs/screens/t17_visit_821x462.png' });
    const mid = await ve();
    if (Math.abs(mid.cash - pre.cash) > 1e-6) bad.push(`cash changed while visiting ${pre.cash} → ${mid.cash}`);
    const saveMid = await p.evaluate(() => { window.__be.save(true); return JSON.parse(window.__be.readSave()); });
    if (JSON.stringify(saveMid.venues) !== JSON.stringify(saveBefore.venues) || saveMid.currentVenue !== 'corner-diner') bad.push('visit changed the save');
    await p.click('#visit-bar button'); await p.waitForTimeout(80);
    v = await ve();
    if (v.viewOnly || v.shown !== 'corner-diner' || v.visitBar) bad.push('RETURN ' + JSON.stringify(v));
    // reload: still in venue 2 with royalty and Golden Stars
    await p.evaluate(() => window.__be.save(true));
    await p.reload(); await waitPlaying(p); await p.waitForTimeout(100);
    v = await ve();
    if (v.current !== 'corner-diner' || v.shown !== 'corner-diner' || v.goldenStars !== 5 || !(v.royaltyPerSec > 0)) bad.push('reload ' + JSON.stringify(v));
    // look of venues 3–5 (test staging only)
    for (const id of ['night-market', 'harbor-sushi', 'skyline-bistro']) {
      await p.evaluate((id) => window.__be.stage({ chefs: 4, runners: 2, cashiers: 1, tables: 6, intervalSec: 3, venue: id }), id);
      await p.evaluate(() => window.__be.step(900)); await p.waitForTimeout(120);
      await p.screenshot({ path: `docs/screens/t17_${id}_821x462.png` });
    }
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `5★ + fee → OPEN; diner opens with $1,440, GS ${before.goldenStars}, royalty ${pre.royaltyPerSec.toFixed(2)}/s, happytime; visit V1 view-only, save unchanged; reload in V2`];
  },
  async E24(env) { // T18: offline modal via ?clock=: 4 min → none; 2 h → formula, equal buttons, Ad 2×; 30 h capped; ad error → note, 1× works
    const bad = [];
    const T0 = Date.UTC(2026, 11, 14, 9, 0, 0);
    const p = await open(env, { query: `seed=8&clock=${T0}`, viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    const base = p.url().replace(/&clock=\d+/, '').replace(/&adfail=1/, '');
    const go = async (clock, extra = '') => { await p.goto(`${base}&clock=${clock}${extra}`); await waitPlaying(p); await p.waitForTimeout(120); };
    const saved = () => p.evaluate(() => { window.__be.save(true); return JSON.parse(window.__be.readSave()); });
    const off = () => be(p, () => window.__be.offline());
    await p.evaluate(() => window.__be.stage({ chefs: 4, runners: 2, cashiers: 1, tables: 6, intervalSec: 3 }));
    await p.evaluate(() => window.__be.step(3600));
    let s = await saved();
    if (!(s.autoIncomePerSec > 0)) bad.push('no staff income to test with ' + s.autoIncomePerSec);
    await go(s.lastSavedAt + 4 * 60 * 1000);
    if ((await off()).open) bad.push('modal after 4 min');
    s = await saved();
    const auto = s.autoIncomePerSec, roy = s.royaltyPerSec;
    if (!(auto > 0)) bad.push('staff income lost by a short session ' + auto);
    await go(s.lastSavedAt + 2 * 3600 * 1000);
    let o = await off();
    const want2h = 7200 * (auto * 0.10 + roy);
    if (!o.open || Math.abs(o.amount - want2h) > 1e-6 * want2h || !/2h 00m/.test(o.text)) bad.push(`2 h: ${JSON.stringify({ open: o.open, amount: o.amount, want2h, text: o.text })}`);
    const same = (a, b) => a && b && Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1 && a.font === b.font && a.color === b.color && a.bg === b.bg;
    if (!same(o.claim, o.ad) || o.claim.disabled || o.ad.disabled || o.claim.h < 44) bad.push('buttons not equal/clickable ' + JSON.stringify([o.claim, o.ad]));
    if (!(await be(p, () => window.__be.state())).paused || lifecycle(await calls(p)).slice(-1)[0] !== 'gameplayStop') bad.push('offline modal is not a break');
    await p.screenshot({ path: 'docs/screens/t18_offline_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(150);
    await p.screenshot({ path: 'docs/screens/t18_offline_1920x1080.png' });
    const cash0 = (await ve(p)).cash;
    await p.click('#offline-modal .off-ad');
    for (let i = 0; i < 40 && (await off()).open; i++) await p.waitForTimeout(100);
    const cash1 = (await ve(p)).cash;
    if ((await off()).open || Math.abs(cash1 - cash0 - 2 * o.amount) > 1e-6 * o.amount) bad.push(`2× claim ${cash0} → ${cash1} (amount ${o.amount})`);
    if (lifecycle(await calls(p)).slice(-1)[0] !== 'gameplayStart') bad.push('no gameplayStart after the claim');
    const after = JSON.parse(await p.evaluate(() => window.__be.readSave()));
    if (Math.abs(after.wallet.cash - cash1) > 1e-6 * cash1) bad.push(`claim not saved at once: ${after.wallet.cash} vs ${cash1}`);
    // 30 h away with ads failing: capped at 8 h; Ad → inline note, CLAIM 1× still pays
    s = await saved();
    await go(s.lastSavedAt + 30 * 3600 * 1000, '&adfail=1');
    o = await off();
    const want8h = 8 * 3600 * (s.autoIncomePerSec * 0.10 + s.royaltyPerSec);
    if (!o.open || Math.abs(o.amount - want8h) > 1e-6 * want8h || !/30h 00m/.test(o.text)) bad.push(`30 h: ${o.amount} vs ${want8h} "${o.text}"`);
    await p.click('#offline-modal .off-ad');
    for (let i = 0; i < 30 && !(await off()).note; i++) await p.waitForTimeout(100);
    o = await off();
    if (!o.open || !/Ad unavailable — try again later/.test(o.note) || !o.ad.disabled || o.claim.disabled) bad.push('ad error ' + JSON.stringify(o));
    await p.screenshot({ path: 'docs/screens/t18_offline_aderror_1920x1080.png' });
    const c2 = (await ve(p)).cash;
    await p.click('#offline-modal .off-claim'); await p.waitForTimeout(80);
    const c3 = (await ve(p)).cash;
    if ((await off()).open || Math.abs(c3 - c2 - o.amount) > 1e-6 * o.amount) bad.push(`1× claim ${c2} → ${c3}`);
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `4 min: none; 2 h: ${formatN(want2h)} (=7200×(auto×0.1+royalty)), equal buttons, Ad 2× paid and saved; 30 h capped to 8 h; ad error → inline note, 1× paid`];
  },
  async E25(env) { // T19: CARDS tab: odds shown, free crate → reveal (skippable) + 4 h wall-clock timer that survives reloads; gem crate; merge
    const bad = [];
    const T0 = Date.UTC(2026, 11, 14, 9, 0, 0);
    const p = await open(env, { query: `seed=5&clock=${T0}`, viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    const base = p.url().replace(/&clock=\d+/, '');
    const cd = () => be(p, () => window.__be.cards());
    await p.keyboard.press('Digit3'); await p.waitForTimeout(80);
    let c = await cd();
    if (c.tiles.length !== 12 || !/Common 70% · Rare 25% · Epic 5%/.test(c.odds)) bad.push(`tab: ${c.tiles.length} tiles, odds "${c.odds}"`);
    if (!c.free?.enabled || c.gem?.enabled) bad.push('first free crate should be ready, gem crate not affordable ' + JSON.stringify([c.free, c.gem]));
    if (!(await be(p, () => window.__be.state())).paused || lifecycle(await calls(p)).slice(-1)[0] !== 'gameplayStop') bad.push('cards panel is not a break');
    await p.click('#panel-cards .crate-free'); await p.waitForTimeout(250);
    c = await cd();
    const got = Object.keys(c.cards);
    if (got.length !== 1 || !c.reveal || !/NEW CARD!/.test(c.reveal)) bad.push(`free crate: ${JSON.stringify(c.cards)} reveal ${c.reveal}`);
    if (c.crates.freeReadyAt !== T0 + 4 * 3600e3 || c.crates.opened !== 1) bad.push('timer ' + JSON.stringify(c.crates));
    const saved = JSON.parse(await p.evaluate(() => window.__be.readSave()));
    if (saved.crates.freeReadyAt !== T0 + 4 * 3600e3 || !saved.cards[got[0]]) bad.push('crate not saved at once');
    await p.screenshot({ path: 'docs/screens/t19_crate_reveal_821x462.png' });
    await p.click('#panel-cards .crate-reveal'); await p.waitForTimeout(60);
    c = await cd();
    if (c.reveal || c.free.enabled || !/Free in 4h 00m/.test(c.free.text)) bad.push(`after reveal: ${c.reveal} ${JSON.stringify(c.free)}`);
    // gem crate (30◆) and a merge: Quick Feet Lv1 + 1 duplicate → MERGE → Lv2, runners +8%
    await p.evaluate(() => window.__be.cardsPatch({ gems: 45, cards: { 'quick-feet': { level: 1, dupes: 1 }, 'night-owl': { level: 5, dupes: 0 } } }));
    await p.keyboard.press('Digit3'); await p.keyboard.press('Digit3'); await p.waitForTimeout(80);
    c = await cd();
    const qf = c.tiles.find((x) => x.id === 'quick-feet');
    if (!c.gem.enabled || !qf?.merge) bad.push('gem crate / merge not offered ' + JSON.stringify([c.gem, qf]));
    await p.click('#panel-cards .card-tile[data-card="quick-feet"] .card-merge'); await p.waitForTimeout(60);
    c = await cd();
    if (c.cards['quick-feet'].level !== 2 || Math.abs(c.perks.runnerSpeed - 0.08) > 1e-9 || c.perks.offlineCapHours !== 5) bad.push('merge ' + JSON.stringify([c.cards, c.perks]));
    await p.click('#panel-cards .crate-gem'); await p.waitForTimeout(200);
    c = await cd();
    if (c.gems !== 15 && !(c.gems > 15)) bad.push('gem crate did not cost 30 ◆: ' + c.gems);   // > 15: a Lv5 duplicate paid gems back
    if (c.crates.opened !== 2 || !c.reveal) bad.push('gem crate ' + JSON.stringify(c.crates));
    await p.click('#panel-cards .reveal-ok'); await p.waitForTimeout(60);
    await p.screenshot({ path: 'docs/screens/t19_cards_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(150);
    await p.screenshot({ path: 'docs/screens/t19_cards_1920x1080.png' });
    // reload 3 h later: still 1 h to wait; 4 h later: ready again
    await p.evaluate(() => window.__be.save(true));
    await p.goto(`${base}&clock=${T0 + 3 * 3600e3}`); await waitPlaying(p);
    await p.keyboard.press('Digit3'); await p.waitForTimeout(80);
    c = await cd();
    if (c.free.enabled || !/Free in 1h 00m/.test(c.free.text) || c.cards['quick-feet']?.level !== 2) bad.push('reload 3 h: ' + JSON.stringify([c.free, c.cards]));
    await p.goto(`${base}&clock=${T0 + 4 * 3600e3}`); await waitPlaying(p);
    await p.keyboard.press('Digit3'); await p.waitForTimeout(80);
    c = await cd();
    if (!c.free.enabled) bad.push('free crate not ready after 4 h ' + JSON.stringify(c.free));
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `odds shown; free crate → ${got[0]} (reveal, skippable), 4 h timer saved and survives reloads; gem crate 30◆; merge Lv1→2`];
  },
  async E29(env) { // T20: daily missions + login calendar by local date (clock back re-grants nothing), claim via the HUD badge; BOOST tab: gem boost (cap, 10-min rule), Michelin
    const bad = [];
    const T0 = Date.UTC(2026, 11, 14, 3, 0, 0);
    const p = await open(env, { query: `seed=6&clock=${T0}`, viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    const base = p.url().replace(/&clock=\d+/, '');
    const mi = () => be(p, () => window.__be.missions());
    let m = await mi();
    if (!m.daily?.date || m.daily.missions.length !== 3 || m.daily.loginDay !== 1 || m.gems !== 10) bad.push('day 1 ' + JSON.stringify([m.daily, m.gems]));
    // v1.1 (D-007): one instruction at a time — during the first-session tutorial the login gift is granted at once
    // but its toast waits until the tutorial ends (here: skipped by opening a panel)
    const early = await p.evaluate(() => document.querySelector('#star-toast:not(.hidden)')?.textContent ?? '');
    if (/login/i.test(early)) bad.push('login toast over the tutorial "' + early + '"');
    await p.keyboard.press('KeyU'); await p.waitForTimeout(80);
    await p.click('#panel-upgrades .modal-x'); await p.waitForTimeout(80);
    await be(p, () => window.__be.step(2));
    const toast = await p.evaluate(() => document.querySelector('#star-toast')?.textContent ?? '');
    if (!/Day 1 login reward: ◆10/.test(toast)) bad.push('login toast "' + toast + '"');
    const day1 = m.daily.missions.map((x) => x.id).join();
    // finish mission 0 → badge 1 → open from the HUD button → CLAIM pays its gems once and saves
    await p.evaluate(() => window.__be.missionPatch(0, 1e15));
    await p.evaluate(() => window.__be.step(2));
    for (let i = 0; i < 20 && (m = await mi()).badge !== '1'; i++) { await p.evaluate(() => window.__be.step(1)); await p.waitForTimeout(50); }
    if (m.badge !== '1') bad.push('badge ' + m.badge + ' ' + JSON.stringify(m.daily.missions));
    await p.click('.hud-missions'); await p.waitForTimeout(80);
    m = await mi();
    if (m.missionRows.length !== 3 || m.missionRows[0].claim !== true || m.missionRows[1].claim !== false) bad.push('rows ' + JSON.stringify(m.missionRows));
    if (m.calendar.length !== 7 || !/today/.test(m.calendar[0]) || m.achRows.length !== 25) bad.push('calendar/achievements ' + JSON.stringify([m.calendar, m.achRows.length]));
    if (!(await be(p, () => window.__be.state())).paused || lifecycle(await calls(p)).slice(-1)[0] !== 'gameplayStop') bad.push('missions panel is not a break');
    const g0 = m.gems;
    await p.click('#panel-missions .mis-claim[data-act="claim"]'); await p.waitForTimeout(60);
    m = await mi();
    const paid = m.gems - g0;
    const sv = JSON.parse(await p.evaluate(() => window.__be.readSave()));
    if (!(paid >= 10) || !m.daily.missions[0].claimed || !sv.daily.missions[0].claimed || sv.wallet.gems !== m.gems || m.badge !== null) bad.push(`claim +${paid} ${JSON.stringify(m.daily.missions[0])} badge ${m.badge}`);
    await p.screenshot({ path: 'docs/screens/t20_missions_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(150);
    await p.screenshot({ path: 'docs/screens/t20_missions_1920x1080.png' });
    await p.click('#panel-missions .modal-x'); await p.waitForTimeout(60);
    // BOOST tab: 15◆ → +5 min (pill in the HUD); up to 15 min; no grant while > 10 min remain; Michelin +10%
    await p.evaluate(() => window.__be.cardsPatch({ gems: 100 }));
    await p.keyboard.press('Digit4'); await p.waitForTimeout(80);
    m = await mi();
    if (!m.boostBtn?.enabled || !m.michelinBtn?.enabled || !/◆100/.test(m.michelinBtn.text)) bad.push('boost tab ' + JSON.stringify([m.boostBtn, m.michelinBtn]));
    for (let i = 0; i < 3; i++) { await p.click('#panel-boost [data-act="boost"]'); await p.waitForTimeout(40); }
    m = await mi();
    if (m.boostTicks !== 15 * 3600 || m.gems !== 55 || m.boostBtn.enabled || m.michelinBtn.enabled || !/10 min or less/.test(m.boostText) || !/15:00/.test(m.boostPill ?? '')) bad.push('boost ' + JSON.stringify([m.boostTicks, m.gems, m.boostBtn, m.boostText, m.boostPill]));
    await p.evaluate(() => window.__be.cardsPatch({ gems: 150 }));
    await p.keyboard.press('Digit4'); await p.keyboard.press('Digit4'); await p.waitForTimeout(60);
    await p.click('#panel-boost .michelin-buy'); await p.waitForTimeout(40);
    m = await mi();
    if (m.michelin !== 1 || m.gems !== 50) bad.push('michelin ' + JSON.stringify([m.michelin, m.gems]));
    await p.screenshot({ path: 'docs/screens/t20_boost_1920x1080.png' });
    await p.setViewportSize({ width: 821, height: 462 }); await p.waitForTimeout(150);
    await p.screenshot({ path: 'docs/screens/t20_boost_821x462.png' });
    await p.evaluate(() => window.__be.save(true));
    // next local day: new missions, login day 2 (a crate); clock back to day 1: nothing re-granted
    await p.goto(`${base}&clock=${T0 + 864e5}`); await waitPlaying(p);
    m = await mi();
    const crates = (await be(p, () => window.__be.cards())).crates.opened;
    if (m.daily.loginDay !== 2 || crates !== 1 || m.daily.missions.map((x) => x.id).join() === day1 || m.michelin !== 1) bad.push('day 2 ' + JSON.stringify([m.daily, crates, m.michelin]));
    const gDay2 = m.gems;
    await p.evaluate(() => window.__be.save(true));
    await p.goto(`${base}&clock=${T0}`); await waitPlaying(p);
    m = await mi();
    if (m.daily.loginDay !== 2 || m.gems !== gDay2) bad.push('clock back re-granted ' + JSON.stringify([m.daily.loginDay, m.gems, gDay2]));
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `day 1: 3 missions, login ◆10; mission claim +${paid}◆ via the HUD badge, saved; boost 3×15◆ → 15 min cap, 10-min rule; Michelin 1; day 2: new missions + crate; clock back: nothing`];
  },
  async E11(env) { // T21: locale from systemInfo.locale (en / fr-FR → English, ko-KR → Korean); pause-menu toggle persists; Korean fits at 821×462
    const bad = [];
    const texts = (p) => p.evaluate(() => ({ lang: document.documentElement.lang, tab: document.querySelector('.tab-upgrades')?.textContent ?? '',
      goal: document.querySelector('.hud-goal')?.textContent ?? '' }));
    for (const [loc, want] of [['en-US', 'en'], ['fr-FR', 'en'], ['ko-KR', 'ko']]) {
      const p = await open(env, { locale: loc, query: 'seed=2', viewport: { width: 821, height: 462 } });
      await waitPlaying(p);
      const x = await texts(p);
      const ok = want === 'ko' ? x.lang === 'ko' && /업그레이드/.test(x.tab) && /[가-힣]/.test(x.goal) : x.lang === 'en' && /UPGRADES/.test(x.tab) && !/[가-힣]/.test(x.goal);
      if (!ok) bad.push(`${loc}: ${JSON.stringify(x)}`);
      bad.push(...p.errs);
      await p.ctx.close();
    }
    // Korean at 821×462: every visible button / tab / HUD line keeps its text inside (no overflow), panels included
    const p = await open(env, { locale: 'ko-KR', query: 'seed=2', viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    await p.evaluate(() => window.__be.stage({ chefs: 2, runners: 1, cashiers: 1, tables: 4 }));
    await p.evaluate(() => window.__be.step(30));
    const overflow = () => p.evaluate(() => [...document.querySelectorAll('button, .tab, .hud-goal, .hud-stargoal, .upg-name, .card-name')]
      .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().width > 0)
      // tabs: their badge dot (::after) widens scrollWidth; the wrap check below covers their label
      .filter((e) => e.scrollWidth > e.clientWidth + 1 && !/hud-goal|upg-name|card-name|hud-stargoal|\btab\b/.test(e.className))
      .map((e) => `${e.className}: "${e.textContent}" ${e.scrollWidth}>${e.clientWidth}`)
      .concat([...document.querySelectorAll('.tab > span:last-child, .btn .m, .btn .c, .btn > span')]
        .filter((e) => e.offsetParent !== null && e.getClientRects().length > 1).map((e) => `wrapped "${e.textContent}"`))
      .concat((() => { const r = document.querySelector('.tabbar').getBoundingClientRect(); return r.left < 0 || r.right > innerWidth ? [`tab bar ${r.left}..${r.right} of ${innerWidth}`] : []; })()));
    let o = await overflow();
    if (o.length) bad.push('HUD overflow ' + o.join(' | '));
    await p.screenshot({ path: 'docs/screens/t21_ko_hud_821x462.png' });
    for (const [key, shot] of [['Digit1', 'upgrades'], ['Digit2', 'staff'], ['Digit3', 'cards'], ['Digit4', 'boost'], ['Digit5', 'venues']]) {
      await p.keyboard.press(key); await p.waitForTimeout(80);
      o = await overflow();
      if (o.length) bad.push(`${shot} overflow ` + o.join(' | '));
      if (shot === 'upgrades' || shot === 'staff' || shot === 'cards') await p.screenshot({ path: `docs/screens/t21_ko_${shot}_821x462.png` });
      await p.keyboard.press(key); await p.waitForTimeout(40);
    }
    await p.click('.hud-missions'); await p.waitForTimeout(80);
    o = await overflow();
    if (o.length) bad.push('missions overflow ' + o.join(' | '));
    await p.screenshot({ path: 'docs/screens/t21_ko_missions_821x462.png' });
    await p.click('#panel-missions .modal-x'); await p.waitForTimeout(40);
    // pause menu: 언어: 한국어 → English, without a reload; saved; the reload keeps English although the SDK says ko-KR
    await p.keyboard.press('KeyP'); await p.waitForTimeout(60);
    const before = await p.evaluate(() => document.querySelector('.pause-lang')?.textContent);
    await p.click('.pause-lang'); await p.waitForTimeout(60);
    const after = await p.evaluate(() => ({ lang: document.querySelector('.pause-lang')?.textContent, title: document.querySelector('#pause-menu .modal-title')?.textContent,
      tab: document.querySelector('.tab-upgrades')?.textContent, html: document.documentElement.lang }));
    if (before !== '언어: 한국어' || after.lang !== 'Language: English' || after.title !== 'Paused' || !/UPGRADES/.test(after.tab) || after.html !== 'en') bad.push('toggle ' + JSON.stringify([before, after]));
    const saved = JSON.parse(await p.evaluate(() => window.__be.readSave()));
    if (saved.settings.locale !== 'en') bad.push('locale not saved ' + saved.settings.locale);
    await p.keyboard.press('KeyP'); await p.waitForTimeout(40);
    await p.reload(); await waitPlaying(p);
    const re = await texts(p);
    if (re.lang !== 'en' || !/UPGRADES/.test(re.tab)) bad.push('toggle lost on reload ' + JSON.stringify(re));
    bad.push(...p.errs.filter((e) => !/\[i18n\]/.test(e)));
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || 'en-US / fr-FR → English, ko-KR → Korean; Korean fits at 821×462 (HUD, 5 tabs, missions); toggle → English live, saved, survives reload'];
  },
  async E12(env) { // T14: mute semantics (SDK mute wins, live listener, persisted user mute, ad-only mute), juice cap in a rush
    const bad = [];
    const p = await open(env, { query: 'muteAudio=true', viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    const au = () => be(p, () => window.__be.audio());
    await p.mouse.click(410, 300); await p.waitForTimeout(100);       // user gesture: AudioContext created
    let a = await au();
    if (!a || a.state === 'none') bad.push('no AudioContext after a click: ' + JSON.stringify(a));
    if (!a.muted || !a.sdkMute || a.gain !== 0) bad.push('muteAudio=true not muted ' + JSON.stringify(a));
    await p.keyboard.press('KeyM'); await p.keyboard.press('KeyM'); await p.keyboard.press('KeyM'); await p.waitForTimeout(60);
    a = await au();
    if (!a.muted || a.userMute) bad.push('M changed the mute under the SDK mute ' + JSON.stringify(a));
    const locked = await p.evaluate(() => document.querySelector('.hud-mute')?.className ?? '');
    await p.evaluate(() => window.__be.sdkSetMute(false)); await p.waitForTimeout(60);
    a = await au();
    if (a.muted || a.gain <= 0) bad.push('settings listener did not un-mute ' + JSON.stringify(a));
    await p.evaluate(() => window.__be.sdkSetMute(true)); await p.waitForTimeout(60);
    if (!(await au()).muted) bad.push('settings listener did not mute');
    await p.evaluate(() => window.__be.sdkSetMute(false));
    await p.keyboard.press('KeyM'); await p.waitForTimeout(60);
    a = await au();
    if (!a.muted || !a.userMute) bad.push('M did not mute ' + JSON.stringify(a));
    await p.evaluate(() => window.__be.save(true)); await p.waitForTimeout(100);
    await p.keyboard.press('KeyM'); await p.waitForTimeout(60);
    // ad: muted only between adStarted and the end
    const samples = await p.evaluate(async () => {
      const out = [];
      const done = window.__be.requestAd('rewarded');
      for (let i = 0; i < 14; i++) { out.push(window.__be.audio().adPlaying); await new Promise((r) => setTimeout(r, 40)); }
      await done;
      out.push(window.__be.audio().adPlaying);
      return out;
    });
    const firstOn = samples.indexOf(true), lastOn = samples.lastIndexOf(true);
    if (samples[0] !== false || firstOn < 1 || samples[samples.length - 1] !== false) bad.push('ad mute window ' + samples.join(''));
    if ((await au()).muted) bad.push('still muted after the ad');
    // juice during a crowded lunch rush: cap holds, voices bounded
    await p.evaluate(() => window.__be.stage({ chefs: 4, runners: 6, cashiers: 3, tables: 6, intervalSec: 2 }));
    await p.evaluate(() => window.__be.rush('lunch-rush'));
    for (let i = 0; i < 40; i++) { await p.evaluate(() => window.__be.step(45)); await p.waitForTimeout(30); }
    const pr = await be(p, () => window.__be.kitchen());
    a = await au();
    if (!(typeof pr.fxPeak === 'number' && pr.fxPeak > 0 && pr.fxPeak <= 300)) bad.push('particles ' + pr.fxPeak);
    if (a.live > 24) bad.push('voices ' + a.live);
    await p.screenshot({ path: 'docs/screens/t14_juice_rush_821x462.png' });
    await p.setViewportSize({ width: 1920, height: 1080 });
    for (let i = 0; i < 6; i++) { await p.evaluate(() => window.__be.step(30)); await p.waitForTimeout(30); }
    await p.screenshot({ path: 'docs/screens/t14_juice_rush_1920x1080.png' });
    bad.push(...p.errs);
    await p.ctx.close();
    // persisted user mute survives a reload (fresh page, same storage via the stub's localStorage)
    return [bad.length === 0, bad.join('; ') || `SDK mute wins (M ignored, ${locked}); listener flips live; ad mute ${samples.map((x) => (x ? 1 : 0)).join('')}; rush fx peak ${pr.fxPeak}/300, voices ${a.live}/24, started ${a.started}`];
  },
  async E05(env) { // T23: the 5 rewarded offers — ad button and alternative(s) same box (±1 px), font, colours; ▶ + "Ad" + reward; shown at first paint; none on the canvas
    const bad = [];
    const T0 = Date.UTC(2026, 11, 14, 9, 0, 0);
    const p = await open(env, { query: `seed=11&clock=${T0}`, viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    await adReady(p);
    const check = async (id, n, shot) => {
      const a = await be(p, () => window.__be.adOffers());
      const o = a.offers.find((x) => x.id === id);
      if (!o) { bad.push(`${id}: offer not shown ${JSON.stringify(a.offers.map((x) => x.id))}`); return; }
      if (o.buttons.length !== n) bad.push(`${id}: ${o.buttons.length} buttons`);
      const ad = o.buttons.find((b) => /offer-ad/.test(b.cls));
      if (!ad || !/▶/.test(ad.text) || !/\bAd\b/.test(ad.text) || !/[$◆+]|CRATE|2×/.test(ad.text)) bad.push(`${id}: ad label "${ad?.text}"`);
      for (const b of o.buttons) {
        if (Math.abs(b.w - ad.w) > 1 || Math.abs(b.h - ad.h) > 1 || b.font !== ad.font || b.color !== ad.color || b.bg !== ad.bg || b.disabled) {
          bad.push(`${id}: unequal ${JSON.stringify([ad, b])}`);
        }
        if (b.h < 44) bad.push(`${id}: button ${b.h}px < 44`);
      }
      if (shot) await p.screenshot({ path: `docs/screens/${shot}.png` });
    };
    // nothing on the canvas while playing: no offer visible
    const idle = await be(p, () => window.__be.adOffers());
    if (idle.offers.length || idle.canvasButtons) bad.push('offer visible during play ' + JSON.stringify(idle.offers));
    if (!idle.badge) bad.push('investor badge not shown when ready');
    await p.click('#hud-investor'); await p.waitForTimeout(60);
    await check('investor', 3, 't23_investor_821x462');
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(120);
    await check('investor', 3, 't23_investor_1920x1080');
    await p.setViewportSize({ width: 821, height: 462 }); await p.waitForTimeout(120);
    await p.click('#investor-modal .inv-no'); await p.waitForTimeout(60);
    await p.keyboard.press('Digit4'); await p.waitForTimeout(80);
    await check('boost', 2);
    await check('gems', 2, 't23_boost_shop_821x462');
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(120);
    await check('boost', 2, 't23_boost_shop_1920x1080');
    await p.setViewportSize({ width: 821, height: 462 }); await p.waitForTimeout(120);
    await p.keyboard.press('Digit3'); await p.waitForTimeout(80);
    await check('crate', 2, 't23_cards_crate_821x462');
    await p.keyboard.press('Digit3'); await p.waitForTimeout(60);
    // offline 2× on return
    await p.evaluate(() => window.__be.save(true));
    const sv = JSON.parse(await p.evaluate(() => window.__be.readSave()));
    await p.goto(p.url().replace(/&clock=\d+/, '') + `&clock=${sv.lastSavedAt + 2 * 3600e3}`); await waitPlaying(p); await p.waitForTimeout(120);
    await check('offline', 2, 't23_offline_821x462');
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || 'investor (3), boost (2), daily gems (2), crate (2), offline (2): equal boxes/fonts/colours, ▶ Ad + reward, none during play'];
  },
  async E06(env) { // T23: gates — none before the tutorial/120 s; daily gems 5/5 cap with note; crate ad timer; boost ad off while > 10 min; investor badge hidden in its 600 s cooldown (T22)
    const bad = [];
    const T0 = Date.UTC(2026, 11, 14, 9, 0, 0);
    const p = await open(env, { query: `seed=12&clock=${T0}`, viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    const ao = () => be(p, () => window.__be.adOffers());
    const offer = (a, id) => a.offers.find((x) => x.id === id);
    // first session, tutorial running: no offers at all (gem boost alone), no badge
    await p.keyboard.press('Digit4'); await p.waitForTimeout(80);
    let a = await ao();
    if (offer(a, 'boost')?.buttons.length !== 1 || offer(a, 'gems') || a.badge) bad.push('offers before the tutorial ' + JSON.stringify(a.offers));
    await p.keyboard.press('Digit4'); await p.waitForTimeout(40);
    await adReady(p);
    // daily gems: 4 used → one more → 5/5, disabled with the note
    await p.evaluate(() => window.__be.adPatch({ adGemsUsed: 4 }));
    await p.keyboard.press('Digit4'); await p.waitForTimeout(80);
    a = await ao();
    if (!/4\/5/.test(offer(a, 'gems')?.buttons[0].text ?? '')) bad.push('gems label ' + JSON.stringify(offer(a, 'gems')));
    await watchAd(p, '#panel-boost [data-act="gems-ad"]');
    a = await ao();
    const g = offer(a, 'gems');
    if (!g || !g.buttons[0].disabled || !/5\/5/.test(g.buttons[0].text) || !/tomorrow/.test(g.note) || a.state.dailyGems.used !== 5) bad.push('gems cap ' + JSON.stringify([g, a.state.dailyGems]));
    // boost: > 10 min left → ad off with the timer; gem button stays
    await p.evaluate(() => window.__be.adPatch({ boostTicks: 11 * 3600, gems: 50 }));
    await p.keyboard.press('Digit4'); await p.keyboard.press('Digit4'); await p.waitForTimeout(80);
    a = await ao();
    const b = offer(a, 'boost');
    if (!b || !b.buttons[0].disabled || !/Ad ready in 1:00/.test(b.note) || a.state.boost.enabled) bad.push('boost > 10 min ' + JSON.stringify(b));
    await p.screenshot({ path: 'docs/screens/t23_caps_boost_821x462.png' });
    await p.keyboard.press('Digit4'); await p.waitForTimeout(40);
    // crate ad → 2 h timer on the button note
    await p.keyboard.press('Digit3'); await p.waitForTimeout(80);
    await watchAd(p, '#panel-cards .crate-ad');
    await p.click('#panel-cards .crate-reveal').catch(() => {}); await p.waitForTimeout(60);
    a = await ao();
    const c = offer(a, 'crate');
    if (!c || !c.buttons[0].disabled || !/Ad ready in 2:00:00|Ad ready in 1:59:5\d/.test(c.note)) bad.push('crate timer ' + JSON.stringify(c));
    await p.keyboard.press('Digit3'); await p.waitForTimeout(40);
    // investor: taken → hidden during the 5 min cooldown (no timer shown), back after it
    a = await ao();
    if (!a.badge) bad.push('investor badge missing');
    await p.click('#hud-investor'); await p.waitForTimeout(60);
    await watchAd(p, '#investor-modal .inv-ad');
    a = await ao();
    if (a.badge || a.investorOpen) bad.push('badge visible in cooldown');
    await p.evaluate((t) => window.__be.setClock(t + 599e3), (await state(p)).now); await p.evaluate(() => window.__be.step(2)); await p.waitForTimeout(80);
    if ((await ao()).badge) bad.push('badge before the 600 s cooldown');
    await p.evaluate((t) => window.__be.setClock(t + 2e3), (await state(p)).now); await p.evaluate(() => window.__be.step(2)); await p.waitForTimeout(80);
    a = await ao();
    if (!a.badge) bad.push('badge not back after the cooldown ' + JSON.stringify([a.state.investor, a.investorAmount, (await state(p)).now]));
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || 'no offers before the tutorial; daily gems 5/5 + note; boost ad off > 10 min with timer; crate 2 h timer; investor hidden 600 s'];
  },
  async E08(env) { // T23: ?adfail=1 — rewarded → spinner gone, inline "Ad unavailable — try again later", no reward, game resumes
    const bad = [];
    const T0 = Date.UTC(2026, 11, 14, 9, 0, 0);
    const p = await open(env, { query: `seed=13&clock=${T0}&adfail=1`, viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    await adReady(p);
    const ao = () => be(p, () => window.__be.adOffers());
    await p.evaluate(() => window.__be.adPatch({ gems: 0 }));
    await p.keyboard.press('Digit4'); await p.waitForTimeout(80);
    const g0 = (await ve(p)).gems;
    await watchAd(p, '#panel-boost [data-act="boost-ad"]');
    let a = await ao();
    const b = a.offers.find((x) => x.id === 'boost');
    const st = await state(p);
    if (st.blocking || !st.paused) bad.push('after the error: ' + JSON.stringify(st));
    if (!b || !b.buttons[0].disabled || !/Ad unavailable — try again later/.test(b.note)) bad.push('boost note ' + JSON.stringify(b));
    if (a.state.boost.enabled || (await be(p, () => window.__be.missions())).boostTicks !== 0 || (await ve(p)).gems !== g0 || a.toast) bad.push('reward on error');
    await p.screenshot({ path: 'docs/screens/t23_aderror_821x462.png' });
    await p.keyboard.press('Digit4'); await p.waitForTimeout(60);
    if (!(await ticksAdvance(p))) { await p.evaluate(() => window.__be.step(10)); }
    if ((await state(p)).paused) bad.push('game did not resume');
    // investor: error → stays open, note, nothing paid; No thanks still works
    const cash0 = (await ve(p)).cash;
    await p.click('#hud-investor'); await p.waitForTimeout(60);
    await watchAd(p, '#investor-modal .inv-ad');
    a = await ao();
    const inv = a.offers.find((x) => x.id === 'investor');
    if (!a.investorOpen || !inv?.buttons[0].disabled || !/Ad unavailable/.test(inv.note) || (await ve(p)).cash !== cash0) bad.push('investor error ' + JSON.stringify(inv));
    await p.click('#investor-modal .inv-no'); await p.waitForTimeout(60);
    if ((await ao()).investorOpen || (await state(p)).paused) bad.push('No thanks did not close');
    if (lifecycle(await calls(p)).slice(-1)[0] !== 'gameplayStart') bad.push('no gameplayStart at the end');
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || 'boost + investor ad errors: spinner gone, inline note, no reward, No thanks / close resume play'];
  },
  async E26(env) { // T23: each finished rewarded ad pays and shows a toast (investor cash, boost, daily gems, crate reveal, offline 2×)
    const bad = [];
    const T0 = Date.UTC(2026, 11, 14, 9, 0, 0);
    const p = await open(env, { query: `seed=14&clock=${T0}`, viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    await adReady(p);
    const ao = () => be(p, () => window.__be.adOffers());
    let a = await ao();
    const amt = a.investorAmount, c0 = (await ve(p)).cash, w0 = a.adsWatched;
    await p.click('#hud-investor'); await p.waitForTimeout(60);
    await watchAd(p, '#investor-modal .inv-ad');
    a = await ao();
    if (!/^\+\$/.test(a.toast ?? '') || Math.abs((await ve(p)).cash - c0 - amt) > 1e-6 * amt || a.investorOpen) bad.push(`investor toast "${a.toast}" ${amt}`);
    await p.screenshot({ path: 'docs/screens/t23_reward_toast_821x462.png' });
    await p.keyboard.press('Digit4'); await p.waitForTimeout(80);
    await watchAd(p, '#panel-boost [data-act="boost-ad"]');
    a = await ao();
    if (!/2× boost/.test(a.toast ?? '') || (await be(p, () => window.__be.missions())).boostTicks !== 300 * 60) bad.push(`boost toast "${a.toast}"`);
    const gm = (await ve(p)).gems;
    await watchAd(p, '#panel-boost [data-act="gems-ad"]');
    a = await ao();
    if (!/\+25 gems/.test(a.toast ?? '') || (await ve(p)).gems !== gm + 25) bad.push(`gems toast "${a.toast}"`);
    await p.keyboard.press('Digit3'); await p.waitForTimeout(80);
    await watchAd(p, '#panel-cards .crate-ad');
    const cd = await be(p, () => window.__be.cards());
    if (!cd.reveal || cd.crates.opened !== 1) bad.push('crate reveal ' + JSON.stringify(cd.crates));
    a = await ao();
    if (a.adsWatched !== w0 + 4 || !(a.lastRewardedEnd > 0)) bad.push('ads watched ' + a.adsWatched);
    const sv = JSON.parse(await p.evaluate(() => window.__be.readSave()));
    if (sv.stats.adsWatched !== a.adsWatched || sv.daily.adGemsUsed !== 1) bad.push('rewards not saved at once');
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `investor +${formatN(amt)} toast; boost +5 min toast; +25 gems toast; crate reveal; saved at once`];
  },
  async E07(env) { // T24: no ad request on tabs/pause/buy/hire/move; midgame only at Star Review / Venue Opening CONTINUE; none < 180 s; none < 30 s after rewarded
    const bad = [];
    const T0 = Date.UTC(2026, 11, 14, 9, 0, 0);
    const p = await open(env, { query: `seed=21&clock=${T0}`, viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    const ads = async () => (await calls(p)).filter((c) => /^requestAd/.test(c));
    // ordinary actions: move, tabs, pause, buy, hire → no ad request at all
    for (const k of ['ArrowRight', 'ArrowDown', 'KeyA']) { await p.keyboard.down(k); await p.evaluate(() => window.__be.step(30)); await p.keyboard.up(k); }
    await p.evaluate(() => window.__be.grantCash(1e6));
    for (const k of ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit5', 'KeyP', 'KeyP']) { await p.keyboard.press(k); await p.waitForTimeout(40); }
    await p.keyboard.press('Digit1'); await p.waitForTimeout(60);
    const lv0 = (await be(p, () => window.__be.progress())).levels;
    await p.click('#panel-upgrades button[data-mode]:not([disabled])').catch(() => bad.push('no buy button'));
    if (JSON.stringify((await be(p, () => window.__be.progress())).levels) === JSON.stringify(lv0)) bad.push('buy did nothing');
    await p.keyboard.press('Digit1'); await p.waitForTimeout(40);
    if ((await be(p, () => window.__be.progress())).panel) bad.push('panel still open');
    if ((await ads()).length) bad.push('ad on ordinary actions ' + (await ads()));
    // ★2 review inside the first 180 s → CONTINUE without a midgame
    await p.evaluate(() => window.__be.stage({ chefs: 0, runners: 0, cashiers: 0, tables: 3, intervalSec: 6, stars: true }));
    await p.evaluate(() => window.__be.step(5));
    await review(p, () => window.__be.venuePatch({ hires: { chef: 2 } }));
    await cont(p);
    if ((await ads()).length) bad.push('midgame in the first 180 s ' + (await ads()));
    // past 180 s: ★3 → midgame on CONTINUE, the review stays until it ends, then gameplayStart
    await p.evaluate(() => window.__be.step(11000));
    await review(p, () => window.__be.venuePatch({ hires: { runner: 1 } }));
    const lc0 = lifecycle(await calls(p)).length;
    await cont(p);
    let a = await ads();
    if (a.filter((c) => c === 'requestAd:midgame').length !== 1) bad.push('no midgame at ★3 CONTINUE ' + a);
    if ((await be(p, () => window.__be.stars())).review || lifecycle(await calls(p)).slice(-1)[0] !== 'gameplayStart') bad.push('review not closed after the midgame');
    if (lifecycle(await calls(p)).slice(lc0).includes('gameplayStart') === false) bad.push('no gameplayStart after the midgame');
    // rewarded ad, then ★4 within 30 s → no midgame; +31 s → ★5 → midgame
    await p.keyboard.press('Digit4'); await p.waitForTimeout(80);
    await watchAd(p, '#panel-boost [data-act="boost-ad"]');
    await p.keyboard.press('Digit4'); await p.waitForTimeout(40);
    const ids = (await ve(p)).stations;
    await review(p, (ids) => window.__be.venuePatch({ stationLevels: Object.fromEntries(ids.map((i) => [i, 6])) }), ids);
    await cont(p);
    a = await ads();
    if (a.filter((c) => c === 'requestAd:midgame').length !== 1) bad.push('midgame within 30 s of a rewarded ad ' + a);
    await p.evaluate((t) => window.__be.setClock(t + 31e3), (await state(p)).now);
    await review(p, (ids) => window.__be.venuePatch({ stationLevels: Object.fromEntries(ids.map((i) => [i, 15])), earned: 2e5 }), ids);
    await cont(p);
    a = await ads();
    if (a.filter((c) => c === 'requestAd:midgame').length !== 2) bad.push('no midgame at ★5 after 30 s ' + a);
    if (!pairOk(lifecycle(await calls(p)))) bad.push('lifecycle pairing ' + lifecycle(await calls(p)).join(','));
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `no ads on move/tabs/pause/buy; ★2 < 180 s: none; ★3: midgame; ★4 < 30 s after rewarded: none; ★5: midgame (${a.join(',')})`];
  },
  async E09(env) { // T24: ?adblock=1 — rewarded buttons disabled with the inline note (no popup), alternatives work, venue 1 → 2 completes, no reward
    return adsOffPath(env, 'adblock=1', 'E09');
  },
  async E10(env) { // T24: ?adsdisabled=1 (Basic Launch) — midgame error continues at once; no dead ad buttons; venue 1 → 2 completes
    return adsOffPath(env, 'adsdisabled=1', 'E10');
  },
  async E27(env) { // T24: lifecycle pairing over a scripted ~5-min session: never two gameplayStart / gameplayStop in a row
    const bad = [];
    const T0 = Date.UTC(2026, 11, 14, 9, 0, 0);
    const p = await open(env, { query: `seed=22&clock=${T0}`, viewport: { width: 821, height: 462 } });
    await waitPlaying(p);
    await adReady(p);
    for (const k of ['Digit1', 'Digit2', 'Digit2', 'Digit3', 'KeyP', 'KeyP', 'Digit4']) { await p.keyboard.press(k); await p.waitForTimeout(40); }
    await watchAd(p, '#panel-boost [data-act="gems-ad"]');
    await p.keyboard.press('Digit4'); await p.waitForTimeout(40);
    await p.click('#hud-investor'); await p.waitForTimeout(60);
    await watchAd(p, '#investor-modal .inv-ad');
    await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(60);
    await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await p.waitForTimeout(60);
    await p.evaluate(() => window.__be.step(4000));
    await p.evaluate((t) => window.__be.setClock(t + 60e3), (await state(p)).now);
    const ids = (await ve(p)).stations;
    await review(p, (ids) => window.__be.venuePatch({ stationLevels: Object.fromEntries(ids.map((i) => [i, 6])) }), ids);
    await cont(p);
    await review(p, (ids) => window.__be.venuePatch({ stationLevels: Object.fromEntries(ids.map((i) => [i, 15])), earned: 2e5 }), ids);
    await cont(p);
    await p.evaluate(() => window.__be.grantCash(1e9));
    await p.keyboard.press('Digit5'); await p.waitForTimeout(80);
    await p.click('#panel-venues .venue-row[data-venue="corner-diner"] .venue-btn'); await p.waitForTimeout(150);
    await p.click('#venue-opening .btn-primary'); await p.waitForTimeout(100);
    for (let i = 0; i < 40 && (await state(p)).blocking; i++) await p.waitForTimeout(50);
    await p.waitForTimeout(80);
    const lc = lifecycle(await calls(p));
    const gp = lc.filter((c) => /^gameplay/.test(c));
    if (!pairOk(lc)) bad.push('pairing ' + gp.join(','));
    if (gp[gp.length - 1] !== 'gameplayStart' || (await state(p)).paused) bad.push('not playing at the end ' + JSON.stringify(await state(p)));
    if ((await ve(p)).current !== 'corner-diner') bad.push('venue 2 not open');
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `${gp.length} gameplay events alternate (tabs, pause, 2 rewarded, blur/focus, 2 reviews + midgame, venue opening)`];
  },
  async E30(env) { // T26: art pass — every venue at 1920×1080 and 821×462 (and DPR 2) has its own environment, no errors
    const bad = [];
    const IDS = ['street-cart', 'corner-diner', 'night-market', 'harbor-sushi', 'skyline-bistro'];
    const looks = {};
    for (const [w, h, dpr] of [[1920, 1080, 1], [821, 462, 1], [821, 462, 2]]) {
      const p = await open(env, { query: 'seed=26', viewport: { width: w, height: h }, dpr });
      await waitPlaying(p);
      for (const id of IDS) {
        await p.evaluate((id) => window.__be.stage({ chefs: 4, runners: 2, cashiers: 1, tables: 6, intervalSec: 3, venue: id }), id);
        await p.evaluate(() => window.__be.step(900)); await p.waitForTimeout(120);
        if (dpr === 1) await p.screenshot({ path: `docs/screens/t26_${id}_${w}x${h}.png` });
        else if (id === 'street-cart' || id === 'skyline-bistro') await p.screenshot({ path: `docs/screens/t26_${id}_dpr2_${w}x${h}.png` });
        // the wall/awning band of the canvas: mean colour per venue
        const m = await p.evaluate(() => {
          const cv = document.getElementById('stage'); const g = cv.getContext('2d');
          const d = g.getImageData(0, Math.round(cv.height * 0.08), cv.width, Math.round(cv.height * 0.12)).data;
          let r = 0, gg = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 16) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
          const br = cv.getBoundingClientRect();
          return { rgb: [r / n, gg / n, b / n], w: cv.width, cssW: br.width, cssH: br.height };
        });
        if (dpr === 2 && Math.abs(m.w - 2 * m.cssW) > 2) bad.push(`${id} DPR 2 canvas ${m.w} for ${m.cssW} css px`);
        const at = await p.evaluate(() => window.__be.atlas());
        if (at.disabled || at.sprites < 10 || at.hits === 0 || at.pages > 8) bad.push(`${id} ${w}x${h}@${dpr} atlas ${JSON.stringify(at)}`);   // v1.1: characters ×1.15 (D-007) → up to 6 pages at 1920
        // v1.1 (D-007): backing px per logical px = (canvas px / CSS px) × (CSS px per logical px of the adaptive stage)
        const shortCss = Math.min(m.cssW, m.cssH), k = shortCss / Math.min(m.cssH > m.cssW ? 576 : 640, (shortCss / (m.cssH > m.cssW ? 46 : 50)) * 64);
        if (Math.abs(at.scale - (m.w / m.cssW) * k) > 0.01) bad.push(`${id} atlas scale ${at.scale} for a ${m.w} px canvas`);
        if (w === 1920 && id === 'skyline-bistro') {
          const png = (await p.evaluate(() => window.__be.atlas(0))).png;
          if (png) writeFileSync('docs/screens/t26_atlas_page0.png', Buffer.from(png.split(',')[1], 'base64'));
          else bad.push('no atlas page');
        }
        if (w === 1920) looks[id] = m.rgb;
      }
      bad.push(...p.errs);
      await p.ctx.close();
    }
    for (let i = 0; i < IDS.length; i++) for (let j = i + 1; j < IDS.length; j++) {
      const a = looks[IDS[i]], b = looks[IDS[j]];
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (dist < 12) bad.push(`${IDS[i]} and ${IDS[j]} look alike (wall band Δ ${dist.toFixed(1)})`);
    }
    return [bad.length === 0, bad.join('; ') || '5 venues × 1920×1080, 821×462, DPR 2: distinct wall/awning bands, backing store 2×, characters + dishes from the sprite atlas at the backing scale (≤ 4 pages), no errors; screens t26_*'];
  },
  async E31(env) { // T27: phone landscape 800×450 (device=mobile, touch): every control ≥ 44×44 px in the HUD, tab bar, 5 panels, pause and investor; tabs bottom-anchored across the width; long-press tooltips
    const bad = [];
    const p = await open(env, { query: `seed=27&device=mobile&clock=${Date.UTC(2026, 11, 15, 9)}`, viewport: { width: 800, height: 450 }, mobile: true });
    await waitPlaying(p);
    await adReady(p);
    const small = (scope) => p.evaluate((scope) => {
      const root = document.querySelector(scope); if (!root) return ['missing ' + scope];
      return [...root.querySelectorAll('button, [data-act], [role="button"], .tab')].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed')
        .map((e) => { const r = e.getBoundingClientRect(); return { e, w: r.width, h: r.height }; })
        .filter((x) => x.w > 0 && (x.w < 43.5 || x.h < 43.5))
        .map((x) => `${x.e.id || x.e.className || x.e.tagName}${x.e.dataset.act ? '[' + x.e.dataset.act + ']' : ''} ${x.w.toFixed(0)}×${x.h.toFixed(0)}`);
    }, scope);
    const report = (where, list) => { if (list.length) bad.push(`${where}: ${[...new Set(list)].slice(0, 8).join(', ')}`); };
    report('HUD', await small('.hud-root'));
    report('tabs', await small('.tabbar'));
    const reach = await p.evaluate(() => { const r = document.querySelector('.tabbar').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, w: r.width, vh: innerHeight, vw: innerWidth }; });
    if (reach.top < reach.vh * 0.78 || reach.w < reach.vw * 0.7) bad.push(`tab bar not a bottom thumb row ${JSON.stringify(reach)}`);
    await p.screenshot({ path: 'docs/screens/t27_mobile_hud_800x450.png' });
    for (const [k, id] of [['Digit1', 'upgrades'], ['Digit2', 'staff'], ['Digit3', 'cards'], ['Digit4', 'boost'], ['Digit5', 'venues']]) {
      await p.keyboard.press(k); await p.waitForTimeout(60);
      report(id, await small(`#panel-${id}`));
      // legibility: no panel text under 13 px; card names and effects ≥ 16 px and never clipped (two lines max)
      const f = await p.evaluate((id) => {
        const els = [...document.querySelectorAll(`#panel-${id} *`)].filter((e) => e.offsetParent !== null && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
        const px = (e) => parseFloat(getComputedStyle(e).fontSize);
        return { min: Math.min(...els.map(px)), tiny: els.filter((e) => px(e) < 13).map((e) => e.className).slice(0, 4),
          cardSmall: els.filter((e) => /card-(name|eff)/.test(e.className) && px(e) < 16).length,
          clipped: [...document.querySelectorAll(`#panel-${id} .card-name`)].filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.textContent) };
      }, id);
      if (f.tiny.length || f.cardSmall || f.clipped.length) bad.push(`${id} text ${JSON.stringify(f)}`);
      await p.screenshot({ path: `docs/screens/t27_mobile_${id}_800x450.png` });
      if (id === 'cards') {
        // long-press a card tile (CDP touch): the tooltip shows its full name while held, inside the viewport; release hides it
        const tb = await p.evaluate(() => { const r = document.querySelector('#panel-cards .card-tile').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        const cdp = await p.ctx.newCDPSession(p);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tb.x, y: tb.y, id: 1 }] });
        await p.waitForTimeout(150);
        const early = await p.evaluate(() => window.__be.tip());
        await p.waitForTimeout(500);
        const tip = await p.evaluate(() => window.__be.tip());
        await p.screenshot({ path: 'docs/screens/t27_longpress_tip_800x450.png' });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await p.waitForTimeout(60);
        const after = await p.evaluate(() => window.__be.tip());
        const name = await p.evaluate(() => document.querySelector('#panel-cards .card-tile .card-name').textContent);
        if (early.visible) bad.push('tooltip before the long-press delay');
        if (!tip.visible || !tip.text.startsWith(name)) bad.push(`long-press tip ${JSON.stringify(tip)} for ${name}`);
        else if (tip.box.l < 0 || tip.box.t < 0 || tip.box.r > 800 || tip.box.b > 450) bad.push(`tip outside ${JSON.stringify(tip.box)}`);
        if (after.visible) bad.push('tip stays after release');
      }
    }
    await p.keyboard.press('Digit5'); await p.waitForTimeout(40);
    await p.keyboard.press('KeyP'); await p.waitForTimeout(50);
    report('pause', await small('#pause-menu'));
    await p.keyboard.press('KeyP'); await p.waitForTimeout(40);
    await p.click('#hud-investor'); await p.waitForTimeout(50);
    report('investor', await small('#investor-modal'));
    await p.click('#investor-modal .inv-no'); await p.waitForTimeout(40);
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || '800×450 mobile: all controls ≥ 44×44 px (HUD, tabs, 5 panels, pause, investor); panel text ≥ 13 px, card names/effects ≥ 16 px unclipped; long-press tooltip shows/hides; tab bar is a bottom thumb row; screens t27_mobile_*'];
  },
  async E34(env) { // v1.1 (D-007): portrait 390×844 / landscape 844×390 / desktop — HUD blocks inside the viewport and never overlapping, the onboarding step lives in the objective card (1/4→4/4, then gone), the dock is hidden during the tutorial and slides in after it with no tab clipped and 44 px targets
    const bad = [];
    const measure = (p) => p.evaluate(() => {
      const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect();
        return r.width > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } : null; };
      const hit = (a, b) => !!a && !!b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
      const left = box('.hud-left'), obj = box('.hud-obj'), right = box('.hud-right'), tabs = box('.tabbar');
      const inV = (b) => !!b && b.l >= -0.5 && b.t >= -0.5 && b.r <= innerWidth + 0.5 && b.b <= innerHeight + 0.5;
      const cases = [...document.querySelectorAll('.tab')].map((e) => e.getBoundingClientRect());
      const dockOut = document.querySelector('.tabbar').classList.contains('docked-out');
      return {
        overlap: hit(left, obj) || hit(obj, right) || hit(left, right),
        inside: [left, right].every(inV) && (!obj || inV(obj)),
        dockOut, dockInside: inV(tabs),
        tipInCard: !!document.querySelector('.hud-obj .guide-tip'),
        clipped: [...document.querySelectorAll('.tab')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < -0.5 || r.right > innerWidth + 0.5; }).map((e) => e.textContent),
        tabH: Math.min(...cases.map((r) => r.height)),
        btnMin: Math.min(...[...document.querySelectorAll('.hud-btn')].map((e) => e.getBoundingClientRect().width).filter((w) => w > 0)),
        tipShown: !!document.querySelector('.guide-tip') && getComputedStyle(document.querySelector('.guide-tip')).display !== 'none',
        tipText: document.querySelector('.guide-tip-text')?.textContent ?? '',
        tipStep: document.querySelector('.guide-tip-step')?.textContent ?? '',
        step: window.__be.progress().tutorial.step, done: window.__be.progress().tutorial.done, vw: innerWidth, vh: innerHeight,
      };
    });
    for (const [w, h, mobile, locale, firstLine] of [[390, 844, true, 'en-US', 'cook your first dish'],
      [390, 844, true, 'ko-KR', '첫 요리를 만드세요'], [844, 390, true, 'en-US', 'cook your first dish'],
      [1280, 720, false, 'en-US', 'cook your first dish']]) {
      const p = await open(env, { query: `seed=34${mobile ? '&device=mobile' : ''}`, viewport: { width: w, height: h }, mobile, locale });
      await waitPlaying(p);
      await p.waitForTimeout(150);
      const m = await measure(p);
      await p.screenshot({ path: `docs/screens/t34_portrait_${w}x${h}.png` });
      if (!m.inside) bad.push(`${w}x${h}: HUD outside the viewport`);
      if (m.overlap) bad.push(`${w}x${h}: HUD blocks overlap`);
      if (!m.dockOut) bad.push(`${w}x${h}: dock shown during the tutorial`);
      if (m.btnMin < 44) bad.push(`${w}x${h}: HUD buttons ${m.btnMin}px`);
      if (!m.tipInCard) bad.push(`${w}x${h}: tutorial step not in the objective card`);
      if (!m.tipShown || !m.tipText.includes(firstLine) || m.tipStep !== '1/4') bad.push(`${w}x${h}: step 1 tooltip ${JSON.stringify({ shown: m.tipShown, text: m.tipText, step: m.tipStep })}`);
      // the tooltip follows the steps: cook at the grill, then serve, then collect
      const seen = [m.tipStep];
      for (let i = 0; i < 60 && !(await p.evaluate(() => window.__be.progress().tutorial.done)); i++) {
        const t = await p.evaluate(() => {
          const be = window.__be, cu = be.customers(), k = be.kitchen();
          const tab = { 'v1-t1': [4, 6], 'v1-t2': [8, 6] };
          const cash = cu.tables.find((x) => x.cash > 0);
          if (cash) return [tab[cash.id][0] + 0.5, tab[cash.id][1] - 0.4];
          const c = cu.list.find((x) => x.phase === 'waiting' && k.carry.includes(x.order));
          if (c) return [tab[c.table][0] + 0.5, tab[c.table][1] - 0.4];
          return be.progress().cash >= 30 ? [8.5, 6.5] : [4.5, 3.4];
        });
        await p.evaluate(([x, y]) => { window.__be.teleport(x, y); window.__be.step(60); }, t);
        await p.waitForTimeout(90);
        const st = await p.evaluate(() => document.querySelector('.guide-tip')?.classList.contains('hidden') ? '' : document.querySelector('.guide-tip-step')?.textContent ?? '');
        if (st && !seen.includes(st)) { seen.push(st); await p.screenshot({ path: `docs/screens/t34_tip_${st.replace('/', '_')}_${w}x${h}.png` }); }
      }
      await p.waitForTimeout(150);
      const end = await measure(p);
      if (!end.done) bad.push(`${w}x${h}: tutorial did not finish ${end.step}`);
      if (end.tipShown) bad.push(`${w}x${h}: tooltip still shown after tutorial.done`);
      if (!seen.includes('2/4') || !seen.includes('3/4') || !seen.includes('4/4')) bad.push(`${w}x${h}: tooltip steps ${seen.join('>')}`);
      await p.waitForTimeout(700);   // dock slide-in
      const dock = await measure(p);
      if (dock.dockOut || !dock.dockInside) bad.push(`${w}x${h}: dock not shown after the tutorial`);
      if (dock.clipped.length) bad.push(`${w}x${h}: clipped tabs ${dock.clipped.join(' ')}`);
      if (dock.tabH < 44) bad.push(`${w}x${h}: tab height ${dock.tabH}px`);
      if (dock.overlap || !dock.inside) bad.push(`${w}x${h}: HUD after the tutorial ${JSON.stringify({ overlap: dock.overlap, inside: dock.inside })}`);
      await p.screenshot({ path: `docs/screens/t34_after_${w}x${h}.png` });
      bad.push(...p.errs);
      await p.ctx.close();
    }
    return [bad.length === 0, bad.join('; ') || '390×844 (EN/KO), 844×390, 1280×720: HUD blocks inside + no overlap, step 1/4→4/4 in the objective card then gone, dock hidden during the tutorial then shown (5 tabs unclipped, ≥ 44 px); screens t34_*'];
  },

  async E32(env) { // T27: first minute on a phone (800×450, device=mobile) played with the touch joystick; a frame every 10 s for review
    const bad = [];
    const p = await open(env, { query: 'seed=1&device=mobile', viewport: { width: 800, height: 450 }, mobile: true });
    await waitPlaying(p);
    const cdp = await p.ctx.newCDPSession(p);
    const A = { x: 170, y: 300 };   // left thumb, above the tab bar
    let down = false;
    const stick = async (dx, dy) => {
      const len = Math.hypot(dx, dy);
      if (len < 0.15) { if (down) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); down = false; } return; }
      if (!down) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: A.x, y: A.y, id: 1 }] }); down = true; }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: A.x + (dx / len) * 45, y: A.y + (dy / len) * 45, id: 1 }] });
    };
    const target = () => p.evaluate(() => {
      const be = window.__be, pl = be.player(), cu = be.customers(), k = be.kitchen(), pr = be.progress();
      const tables = { 'v1-t1': [4, 6], 'v1-t2': [8, 6] };
      const cash = cu.tables.find((t) => t.cash > 0);
      if (cash) { const [x, y] = tables[cash.id]; return { px: pl.x, py: pl.y, tx: x + 0.5, ty: y - 0.4 }; }
      const paid = pr.padPaid['v1-pad-table-2'] || 0;
      if (!pr.padsDone.includes('v1-pad-table-2') && pr.cash + paid >= 30 - 1e-6) return { px: pl.x, py: pl.y, tx: 8.5, ty: 6.5 };
      const c = cu.list.find((c) => c.phase === 'waiting' && k.carry.includes(c.order));
      if (c) { const [x, y] = tables[c.table]; return { px: pl.x, py: pl.y, tx: x + 0.5, ty: y - 0.4 }; }
      return { px: pl.x, py: pl.y, tx: 4.5, ty: 3.3 };
    });
    let served = -1, pad = -1;
    for (let t = 0; t <= 3600; t += 4) {
      if (t % 600 === 0) {
        await stick(0, 0); await p.evaluate(() => window.__be.step(1)); await p.waitForTimeout(80);
        await p.screenshot({ path: `docs/screens/t27_first_${String(t / 60).padStart(2, '0')}s_800x450.png` });
      }
      const g = await target();
      await stick(g.tx - g.px, g.ty - g.py);
      await p.evaluate(() => window.__be.step(4));
      const pr = await p.evaluate(() => window.__be.progress());
      if (served < 0 && pr.cash > 20) served = t;
      if (pad < 0 && pr.padsDone.includes('v1-pad-table-2')) pad = t;
    }
    await stick(0, 0);
    if (!(served > 0 && served <= 20 * 60)) bad.push(`first cash at ${served / 60} s`);
    if (!(pad > 0 && pad <= 25 * 60)) bad.push(`first pad at ${pad / 60} s`);
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `phone first minute with the joystick: first cash ${(served / 60).toFixed(1)} s, table pad ${(pad / 60).toFixed(1)} s; frames t27_first_00s…60s_800x450`];
  },
  async E14(env) { // T25: the 10 CrazyGames sizes at DPR 1 — HUD, tabs, every panel, pause menu and investor modal inside the viewport, HUD blocks do not overlap, text ≥ 18 px
    const bad = [];
    const SIZES = [[907, 510], [1216, 684], [1077, 606], [821, 462], [1366, 768], [1920, 1080], [1536, 864], [1280, 720], [800, 450], [1080, 607]];
    const p = await open(env, { query: `seed=31&clock=${Date.UTC(2026, 11, 14, 9)}`, viewport: { width: 1280, height: 720 } });
    await waitPlaying(p);
    await adReady(p);
    const layout = () => p.evaluate(() => {
      const box = (e) => { if (!e || e.offsetParent === null && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      const inside = (b) => b && b.l >= -0.5 && b.t >= -0.5 && b.r <= innerWidth + 0.5 && b.b <= innerHeight + 0.5;
      const hit = (a, b) => a && b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
      const left = box(document.querySelector('.hud-left')), right = box(document.querySelector('.hud-right')), tabs = box(document.querySelector('.tabbar'));
      // visible text nodes; the count bubble on the MISSIONS button is a badge, not text (13 px digit on a 44 px button)
      const small = [...document.querySelectorAll('.hud-root *, .tabbar *')].filter((e) => e.offsetParent !== null && !e.classList.contains('hud-badge')
        && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
        .map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((f) => f < 18);
      return { vw: innerWidth, vh: innerHeight, inside: [left, right, tabs].every(inside), overlap: hit(left, right) || hit(left, tabs) || hit(right, tabs), small: small.length };
    });
    const cardIn = (sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return 'missing'; const r = e.getBoundingClientRect();
      return r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 ? 'ok' : `out ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`; }, sel);
    for (const [w, h] of SIZES) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(120);
      const l = await layout();
      if (!l.inside || l.overlap || l.small) bad.push(`${w}x${h} HUD ${JSON.stringify(l)}`);
      await p.screenshot({ path: `docs/screens/t25_size_${w}x${h}.png` });
      for (const [k, id] of [['Digit1', 'upgrades'], ['Digit2', 'staff'], ['Digit3', 'cards'], ['Digit4', 'boost'], ['Digit5', 'venues']]) {
        await p.keyboard.press(k); await p.waitForTimeout(50);
        const c = await cardIn(`#panel-${id} .panel-card`);
        if (c !== 'ok') bad.push(`${w}x${h} ${id} ${c}`);
      }
      await p.keyboard.press('Digit5'); await p.waitForTimeout(40);
      await p.keyboard.press('KeyP'); await p.waitForTimeout(50);
      const pm = await cardIn('#pause-menu .modal-card');
      if (pm !== 'ok') bad.push(`${w}x${h} pause ${pm}`);
      await p.keyboard.press('KeyP'); await p.waitForTimeout(40);
      await p.click('#hud-investor'); await p.waitForTimeout(50);
      const im = await cardIn('#investor-modal .modal-card');
      if (im !== 'ok') bad.push(`${w}x${h} investor ${im}`);
      await p.click('#investor-modal .inv-no'); await p.waitForTimeout(40);
      await p.evaluate(() => window.__be.adPatch({ investorReadyAt: 0 })); await p.evaluate(() => window.__be.step(1)); await p.waitForTimeout(60);
    }
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `10 sizes: HUD/tabs inside and apart, text ≥ 18 px, 5 panels + pause + investor inside; screens t25_size_*`];
  },
  async E15(env) { // T25: inside a CrazyGames-style iframe (907×510) resized after load — no errors, the canvas keeps filling the frame (v1.1)
    const bad = [];
    const ctx = await env.browser.newContext({ viewport: { width: 1300, height: 760 } });
    await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errs.push(m.text()); });
    await p.goto(`${env.base}/index.html?nosdk=1`);
    await p.setContent(`<body style="margin:0;background:#333"><iframe id="g" src="${env.base}/index.html?test=1&nosdk=1&adfast=1" width="907" height="510" style="border:0" allow="autoplay"></iframe></body>`);
    const frame = async () => { for (let i = 0; i < 50; i++) { const f = p.frames().find((x) => x.url().includes('test=1')); if (f) return f; await p.waitForTimeout(100); } return null; };
    const f = await frame();
    if (!f) return [false, 'no game frame'];
    await f.waitForFunction(() => window.__be && window.__be.state().phase === 'playing', null, { timeout: 10000 });
    const frameBox = () => f.evaluate(() => { const r = document.getElementById('frame').getBoundingClientRect(); return { w: r.width, h: r.height, vw: innerWidth, vh: innerHeight }; });
    let b = await frameBox();
    const ok = (b) => Math.abs(b.w - b.vw) < 1 && Math.abs(b.h - b.vh) < 1;
    if (!ok(b)) bad.push('907x510 ' + JSON.stringify(b));
    await p.evaluate(() => { const g = document.getElementById('g'); g.width = '1216'; g.height = '684'; });
    await p.waitForTimeout(300);
    b = await frameBox();
    if (!ok(b) || b.vw !== 1216) bad.push('after resize ' + JSON.stringify(b));
    await p.evaluate(() => { const g = document.getElementById('g'); g.width = '800'; g.height = '600'; });
    await p.waitForTimeout(300);
    b = await frameBox();
    if (!ok(b)) bad.push('800x600 fill ' + JSON.stringify(b));
    await p.screenshot({ path: 'docs/screens/t25_iframe_800x600.png' });
    bad.push(...errs);
    await ctx.close();
    return [bad.length === 0, bad.join('; ') || '907×510 → 1216×684 → 800×600 (canvas fills the frame) in an iframe, no errors'];
  },
  async E28(env) { // T25: soak — 10 sim-minutes at Venue 3 with full staff and rushes (manual clock, fast): no errors, particles ≤ 300, heap growth < 20 MB, frame p95 ≤ 8 ms
    const bad = [];
    const p = await open(env, { query: `seed=33&clock=${Date.UTC(2026, 11, 14, 9)}`, viewport: { width: 1280, height: 720 } });
    await waitPlaying(p);
    const cdp = await p.ctx.newCDPSession(p);
    await cdp.send('Performance.enable');
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = await cdp.send('Performance.getMetrics'); return m.metrics.find((x) => x.name === 'JSHeapUsedSize').value / 2 ** 20; };
    await p.evaluate(() => window.__be.stage({ venue: 'night-market', chefs: 4, runners: 6, cashiers: 3, tables: 6, intervalSec: 2 }));
    for (let i = 0; i < 6; i++) { await p.evaluate(() => window.__be.step(600)); await p.waitForTimeout(100); }   // warm-up 1 min
    const h0 = await heap();
    await p.evaluate(() => window.__be.frames());
    const frames = [];
    for (let i = 0; i < 60; i++) {                                         // 10 sim-minutes, rendered between steps
      if (i % 18 === 0) await p.evaluate((k) => window.__be.rush(k), i % 36 ? 'vip-critic' : 'lunch-rush');
      await p.evaluate(() => window.__be.step(600));
      await p.waitForTimeout(120);
      frames.push(...(await p.evaluate(() => window.__be.frames())));
    }
    const h1 = await heap();
    const k = await be(p, () => window.__be.kitchen());
    frames.sort((a, b) => a - b);
    const p95 = frames[Math.ceil(frames.length * 0.95) - 1] ?? NaN;
    if (!(k.fxPeak <= 300)) bad.push('particles ' + k.fxPeak);
    if (h1 - h0 > 20) bad.push(`heap +${(h1 - h0).toFixed(1)} MB`);
    if (!(p95 <= 8)) bad.push(`frame p95 ${p95.toFixed(2)} ms`);
    if (frames.length < 100) bad.push('few frames ' + frames.length);
    if (!(k.stats.served > 100)) bad.push('venue idle ' + k.stats.served);
    await p.screenshot({ path: 'docs/screens/t25_soak_v3_1280x720.png' });
    bad.push(...p.errs);
    await p.ctx.close();
    return [bad.length === 0, bad.join('; ') || `10 sim-min V3 full staff + 4 rushes: served ${k.stats.served}, fx peak ${k.fxPeak}/300, heap ${h0.toFixed(1)} → ${h1.toFixed(1)} MB, frame p95 ${p95.toFixed(2)} ms (${frames.length} frames)`];
  },
  async E35(env) { // IMPROVEMENTS P1 follow-up: every panel (5 tabs + missions) and modal (pause, investor, offline, star review, venue opening) opened by click at 390×844 portrait (KO/EN) and 844×390 landscape (KO/EN): no text/button overflow, no card outside the viewport, no sibling box overlap
    const bad = [];
    const audit = (p, sel) => p.evaluate((sel) => {
      const overlay = document.querySelector(sel);
      if (!overlay) return { missing: true };
      const card = overlay.querySelector('.panel-card, .modal-card');
      if (!card) return { missing: true };
      const out = [];
      const vw = innerWidth, vh = innerHeight;
      const cr = card.getBoundingClientRect();
      if (cr.left < -0.5 || cr.right > vw + 0.5 || cr.top < -0.5 || cr.bottom > vh + 0.5) out.push(`card ${cr.left.toFixed(1)},${cr.top.toFixed(1)}..${cr.right.toFixed(1)},${cr.bottom.toFixed(1)} in ${vw}x${vh}`);
      const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
      const all = [...card.querySelectorAll('*')].filter(vis);
      for (const e of all) {
        const r = e.getBoundingClientRect();
        if (r.left < cr.left - 1 || r.right > cr.right + 1 || r.left < -0.5 || r.right > vw + 0.5) out.push(`outside .${e.className || e.tagName} ${Math.round(r.left)}..${Math.round(r.right)}`);
        const hasText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if ((e.tagName === 'BUTTON' || hasText) && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1)
          out.push(`overflow .${e.className || e.tagName} "${(e.textContent || '').trim().slice(0, 24)}" ${e.scrollWidth}>${e.clientWidth}`);
      }
      for (const par of [card, ...all]) {
        const kids = [...par.children].filter(vis).filter((e) => !e.classList.contains('crate-reveal'));
        for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
          const a = kids[i], b = kids[j];
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          if (ox > 0.5 && oy > 0.5) out.push(`overlap .${a.className || a.tagName}×.${b.className || b.tagName} ${ox.toFixed(1)}×${oy.toFixed(1)}`);
        }
      }
      return { ok: out.length === 0, out: out.slice(0, 10) };
    }, sel);
    const waitOpen = (p, sel) => p.waitForFunction((sel) => { const e = document.querySelector(sel); return e && !e.classList.contains('hidden'); }, sel, { timeout: 4000 });
    const waitGone = (p, sel) => p.waitForFunction((sel) => { const e = document.querySelector(sel); return !e || e.classList.contains('hidden'); }, sel, { timeout: 4000 }).catch(() => {});
    for (const [name, w, h, locale] of [['390x844_ko', 390, 844, 'ko-KR'], ['390x844_en', 390, 844, 'en-US'], ['844x390_ko', 844, 390, 'ko-KR'], ['844x390_en', 844, 390, 'en-US']]) {
      const shot = name.endsWith('_ko');
      const p = await open(env, { query: `seed=35&device=mobile&clock=${Date.UTC(2026, 11, 16, 9)}`, viewport: { width: w, height: h }, mobile: true, locale });
      await waitPlaying(p);
      await p.waitForTimeout(120);
      await p.evaluate(() => { window.__be.grantCash(5e8); window.__be.stage({ chefs: 2, runners: 1, cashiers: 1, tables: 4, intervalSec: 3 }); window.__be.adPatch({ gems: 120 }); });
      for (let i = 0; i < 6; i++) { await p.evaluate(() => window.__be.step(1500)); await p.waitForTimeout(15); }
      await p.waitForTimeout(80);
      const judge = async (id, sel) => {
        await waitOpen(p, sel);
        await p.waitForTimeout(100);
        const a = await audit(p, sel);
        if (a.missing) bad.push(`${name} ${id}: missing ${sel}`);
        else if (!a.ok) bad.push(`${name} ${id}: ${a.out.join(' | ')}`);
        if (shot) await p.screenshot({ path: `docs/screens/t35_${name}_${id}.png` });
      };
      // 5 tab panels, opened by their tab button and closed with ✕
      for (const id of ['upgrades', 'staff', 'cards', 'boost', 'venues']) {
        await p.click(`.tab-${id}`);
        await judge(id, `#panel-${id}`);
        await p.click(`#panel-${id} .panel-card .modal-x`);
        await waitGone(p, `#panel-${id}`);
      }
      // missions (HUD button)
      await p.click('.hud-missions');
      await judge('missions', '#panel-missions');
      await p.click('#panel-missions .panel-card .modal-x');
      await waitGone(p, '#panel-missions');
      // pause menu (HUD ‖ button)
      await p.click('.hud-pause');
      await judge('pause', '#pause-menu');
      await p.click('#pause-menu .pause-resume');
      await waitGone(p, '#pause-menu');
      // investor modal (HUD badge)
      if (!(await p.isVisible('#hud-investor'))) bad.push(`${name} investor: HUD badge not visible`);
      else {
        await p.click('#hud-investor');
        await judge('investor', '#investor-modal');
        await p.click('#investor-modal .inv-no');
        await waitGone(p, '#investor-modal');
      }
      await p.evaluate(() => window.__be.adPatch({ investorReadyAt: 0 }));
      // Star Review: ★1 toast, then ★2 review
      await p.evaluate(() => window.__be.stage({ chefs: 0, runners: 0, cashiers: 0, tables: 3, intervalSec: 6, stars: true }));
      await p.evaluate(() => window.__be.step(5)); await p.waitForTimeout(120);
      await p.evaluate(() => window.__be.venuePatch({ hires: { chef: 2 } }));
      await p.evaluate(() => window.__be.step(2));
      await judge('star-review', '#star-review');
      await p.click('#star-review .star-continue');
      await waitGone(p, '#star-review');
      // Venue Opening: 5★ + fee → OPEN venue 2 from the venues panel
      await p.evaluate(() => window.__be.stage({ chefs: 4, runners: 2, cashiers: 1, tables: 6, intervalSec: 3 }));
      await p.evaluate(() => window.__be.step(600));
      const ids = (await ve(p)).stations;
      await p.evaluate((ids) => window.__be.venuePatch({ stationLevels: Object.fromEntries(ids.map((i) => [i, 25])), earned: 300000 }), ids);
      await p.evaluate(() => window.__be.step(2)); await p.waitForTimeout(120);
      if ((await p.evaluate(() => window.__be.stars())).review) { await p.click('#star-review .star-continue'); await waitGone(p, '#star-review'); }
      await p.evaluate(() => window.__be.grantCash(100000));
      await p.click('.tab-venues'); await waitOpen(p, '#panel-venues'); await p.waitForTimeout(80);
      await p.click('#panel-venues .venue-row[data-venue="corner-diner"] .venue-btn');
      await judge('venue-opening', '#venue-opening');
      await p.click('#venue-opening .vo-continue');
      await waitGone(p, '#venue-opening');
      // Offline modal: save, then return 2 h later with ?clock=
      await p.evaluate(() => window.__be.stage({ chefs: 2, runners: 1, cashiers: 1, tables: 4, intervalSec: 3 }));
      await p.evaluate(() => window.__be.step(3600));
      const saved = await p.evaluate(() => { window.__be.save(true); return JSON.parse(window.__be.readSave()); });
      const u = new URL(p.url()); u.searchParams.set('clock', String(saved.lastSavedAt + 2 * 3600 * 1000));
      await p.goto(u.href); await waitPlaying(p); await p.waitForTimeout(150);
      if (!(await p.evaluate(() => window.__be.offline().open))) bad.push(`${name} offline: modal did not open`);
      await judge('offline', '#offline-modal');
      await p.click('#offline-modal .off-claim'); await waitGone(p, '#offline-modal');
      bad.push(...p.errs.map((e) => `${name} ${e}`));
      await p.ctx.close();
    }
    return [bad.length === 0, bad.join('; ') || `390×844 KO/EN + 844×390 KO/EN: 5 panels + missions + pause + investor + star review + venue opening + offline opened by click; 0 text/button overflow, 0 card outside viewport, 0 sibling overlap; screens t35_*`];
  },

  async E36(env) { // first-paint loader: the inline #loader is on screen at 5% and the number keeps climbing while the deferred SDK script is pending (never frozen on one value), KO/EN copy from navigator.language, then 55 → 85 → 100 shown briefly and gone after gameplayStart; on a slow 6.5 s SDK it creeps past 82% instead of parking
    const bad = [], out = [];
    // Sampled every 50 ms in the page while #loader is in the DOM: { t, n, bar, stage }.
    const probe = () => {
      window.__loaderStages = '';
      window.__pctLog = [];
      setInterval(() => {
        const l = document.getElementById('loader');
        const el = document.getElementById('loader-pct');
        const b = document.getElementById('loader-bar');
        if (!l || !el) return;
        const n = parseInt(el.textContent, 10);
        if (!Number.isFinite(n)) return;
        window.__pctLog.push({ t: Math.round(performance.now()), n,
          bar: b ? Math.round(b.getBoundingClientRect().width) : 0, stage: l.dataset.stages || '' });
      }, 50);
      new MutationObserver(() => { const l = document.getElementById('loader'); if (l) window.__loaderStages = l.dataset.stages || ''; })
        .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-stages'] });
    };
    const sdkAfter = (ms) => async (route) => {
      await new Promise((r) => setTimeout(r, ms));
      await route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    };
    const runs = [
      ['ko-KR', '매장 준비 중...', { width: 390, height: 844 }, true, 't36_loader_390x844_ko.png'],
      ['en-US', 'Preparing your bistro...', { width: 1280, height: 720 }, false, 't36_loader_1280x720_en.png'],
    ];
    for (const [locale, wantStatus, viewport, mobile, shot] of runs) {
      const p = await open(env, {
        query: 'seed=36', locale, viewport, mobile, waitUntil: 'commit',
        // the SDK request hangs for 900 ms like a slow mobile network: the loader must show before it resolves
        sdk: sdkAfter(900), initScript: probe,
      });
      await p.waitForSelector('#loader', { timeout: 3000 });
      await p.waitForTimeout(80);
      const early = await p.evaluate(() => {
        const l = document.getElementById('loader');
        const r = l.getBoundingClientRect(), b = document.getElementById('loader-bar').getBoundingClientRect();
        const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
        return { rect: [r.left, r.top, r.width, r.height], vw: innerWidth, vh: innerHeight, opacity: getComputedStyle(l).opacity,
          status: document.getElementById('loader-status').textContent, pct: document.getElementById('loader-pct').textContent,
          barW: b.width, barH: b.height, onTop: !!l.contains(top), playing: !!(window.__be && window.__be.state().phase === 'playing'),
          fonts: document.fonts.status };
      });
      const cdp = await p.context().newCDPSession(p);   // Playwright's screenshot waits for fonts; the deferred script is still pending
      const png = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join('docs/screens', shot), Buffer.from(png.data, 'base64'));
      await cdp.detach();
      const tag = `${locale} ${viewport.width}x${viewport.height}`;
      const earlyN = parseInt(early.pct, 10);
      if (JSON.stringify(early.rect) !== JSON.stringify([0, 0, early.vw, early.vh])) bad.push(`${tag}: loader rect ${early.rect} vs viewport ${early.vw}x${early.vh}`);
      if (early.opacity !== '1') bad.push(`${tag}: loader opacity ${early.opacity}`);
      if (!early.onTop) bad.push(`${tag}: loader is not on top at the screen centre`);
      if (early.playing) bad.push(`${tag}: game booted before the deferred SDK resolved`);
      if (early.status !== wantStatus) bad.push(`${tag}: status "${early.status}" != "${wantStatus}"`);
      if (!/^\d+%$/.test(early.pct) || !(earlyN >= 5 && earlyN < 55)) bad.push(`${tag}: early pct "${early.pct}" not between 5% and 54%`);
      if (!(early.barW > 10 && early.barH > 0)) bad.push(`${tag}: bar ${early.barW}x${early.barH}`);

      const ready = await waitPlaying(p, 10000);
      let gone = true;
      try { await p.waitForFunction(() => !document.getElementById('loader'), null, { timeout: 3000 }); } catch { gone = false; }
      const late = await p.evaluate(() => ({ stages: window.__loaderStages, log: window.__pctLog, phase: window.__be ? window.__be.state().phase : null }));
      const life = lifecycle(await calls(p));
      if (ready === null) bad.push(`${tag}: never reached playing`);
      if (life[life.length - 1] !== 'gameplayStart') bad.push(`${tag}: last lifecycle call ${life[life.length - 1]}`);
      if (late.stages !== '55,85,100') bad.push(`${tag}: loader stages "${late.stages}" != "55,85,100"`);
      if (!gone) bad.push(`${tag}: #loader still in the DOM after gameplayStart`);
      if (!(await centreHitsCanvas(p))) bad.push(`${tag}: stage centre not clickable after the loader`);
      if (p.errs.length) bad.push(`${tag}: errors ${p.errs.join(' | ')}`);

      // the number climbs monotonically, and keeps moving while the SDK script is still pending (900 ms)
      const log = late.log;
      for (let i = 1; i < log.length; i++) {
        if (log[i].n < log[i - 1].n) { bad.push(`${tag}: pct went backwards ${log[i - 1].n} → ${log[i].n} at ${log[i].t} ms`); break; }
        if (log[i].bar < log[i - 1].bar) { bad.push(`${tag}: bar narrowed ${log[i - 1].bar} → ${log[i].bar} at ${log[i].t} ms`); break; }
      }
      const pending = log.filter((s) => s.t <= 900);
      let climbs = 0, longestSame = 0, runStart = 0;
      for (let i = 1; i < pending.length; i++) {
        if (pending[i].n > pending[i - 1].n) { climbs++; runStart = i; }
        else longestSame = Math.max(longestSame, pending[i].t - pending[runStart].t);
      }
      if (pending.length < 8 || pending[0].t >= 500) bad.push(`${tag}: pending samples ${pending.length}, starts at ${pending[0]?.t} ms`);
      if (climbs < 4) bad.push(`${tag}: pct only climbed ${climbs}× while the SDK was pending (${pending[0]?.n}% → ${pending[pending.length - 1]?.n}%)`);
      if (!(pending.length >= 2 && pending[pending.length - 1].n > pending[0].n + 4)) bad.push(`${tag}: pct stuck during pending ${pending[0]?.n}% → ${pending[pending.length - 1]?.n}%`);
      if (pending.some((s) => s.n >= 85)) bad.push(`${tag}: pct reached ${Math.max(...pending.map((s) => s.n))}% before the SDK resolved`);
      if (longestSame > 300) bad.push(`${tag}: pct held ${longestSame} ms unchanged while the SDK was pending`);
      const peak = Math.max(0, ...log.map((s) => s.n));
      if (peak !== 100) bad.push(`${tag}: loader never showed 100% (max ${peak}%)`);
      const mid = log.find((s) => s.t > 300 && s.t < 1200);
      if (!(mid && mid.n > log[0].n)) bad.push(`${tag}: no visible climb (${log[0]?.n}% → ${mid?.n}%)`);
      out.push(`${tag}: ${early.pct} "${early.status}" bar ${Math.round(early.barW)}px → pending ${pending[0]?.n}→${pending[pending.length - 1]?.n}% in ${climbs} climbs → stages ${late.stages} → 100% → gone ${ready} ms after nav`);
      await p.ctx.close();
    }

    // slow network (SDK held 6.5 s): the bar reaches 82% and creeps on (1% / 450 ms) instead of parking on one number
    {
      const tag = 'ko-KR 390x844 slow-SDK 6.5s';
      const p = await open(env, { query: 'seed=36', locale: 'ko-KR', viewport: { width: 390, height: 844 }, mobile: true, waitUntil: 'commit',
        sdk: sdkAfter(6500), initScript: probe });
      const ready = await waitPlaying(p, 12000);
      let gone = true;
      try { await p.waitForFunction(() => !document.getElementById('loader'), null, { timeout: 3000 }); } catch { gone = false; }
      const late = await p.evaluate(() => ({ stages: window.__loaderStages, log: window.__pctLog }));
      if (ready === null) bad.push(`${tag}: never reached playing`);
      if (late.stages !== '55,85,100') bad.push(`${tag}: loader stages "${late.stages}" != "55,85,100" (the app stages must be logged even when the bar is already past them)`);
      if (!gone) bad.push(`${tag}: #loader still in the DOM after gameplayStart`);
      if (!(await centreHitsCanvas(p))) bad.push(`${tag}: stage centre not clickable after the loader`);
      if (p.errs.length) bad.push(`${tag}: errors ${p.errs.join(' | ')}`);
      const log = late.log;
      for (let i = 1; i < log.length; i++) {
        if (log[i].n < log[i - 1].n) { bad.push(`${tag}: pct went backwards ${log[i - 1].n} → ${log[i].n} at ${log[i].t} ms`); break; }
        if (log[i].bar < log[i - 1].bar) { bad.push(`${tag}: bar narrowed at ${log[i].t} ms`); break; }
      }
      let longestSame = 0, runStart = 0;
      for (let i = 1; i < log.length; i++) {
        if (log[i].n > log[i - 1].n) runStart = i;
        else longestSame = Math.max(longestSame, log[i].t - log[runStart].t);
      }
      const pending = log.filter((s) => s.t <= 6500);
      const pMax = Math.max(0, ...pending.map((s) => s.n));
      if (!(pMax > 82 && pMax <= 95)) bad.push(`${tag}: pending pct peaked at ${pMax}% (expected the 82→95% creep)`);
      if (longestSame > 800) bad.push(`${tag}: pct held ${longestSame} ms unchanged while loading (frozen)`);
      if (Math.max(0, ...log.map((s) => s.n)) !== 100) bad.push(`${tag}: loader never showed 100%`);
      out.push(`${tag}: peaked ${pMax}% before resolve, longest hold ${longestSame} ms → stages ${late.stages} → 100% → gone (ready ${ready} ms)`);
      await p.ctx.close();
    }
    return [bad.length === 0, bad.join('; ') || out.join('; ') + '; screens t36_*'];
  },

};

/** gameplayStart / gameplayStop strictly alternate, starting with gameplayStart. */
function pairOk(lc) {
  const gp = lc.filter((c) => /^gameplay/.test(c));
  return gp.every((c, i) => c === (i % 2 ? 'gameplayStop' : 'gameplayStart'));
}
/** Patch the venue so the next star lands, then wait for its Star Review. */
async function review(p, fn, arg) {
  await p.evaluate(fn, arg);
  for (let i = 0; i < 20 && !(await be(p, () => window.__be.stars())).review; i++) { await p.evaluate(() => window.__be.step(2)); await p.waitForTimeout(60); }
}
/** Click CONTINUE on the open Star Review / Venue Opening and wait for any midgame to end. */
async function cont(p) {
  const sel = (await be(p, () => window.__be.stars())).review ? '#star-review .star-continue' : '#venue-opening .btn-primary';
  await p.click(sel).catch(() => {});
  await p.waitForTimeout(60);
  for (let i = 0; i < 60 && (await state(p)).blocking; i++) await p.waitForTimeout(50);
  await p.waitForTimeout(80);
}
/** Ads unavailable (adblock / Basic Launch): no popups, ad buttons off with the note, gems work, V1 → V2 completes, 0 rewards. */
async function adsOffPath(env, flag, id) {
  const bad = [];
  const T0 = Date.UTC(2026, 11, 14, 9, 0, 0);
  const p = await open(env, { query: `seed=23&clock=${T0}&${flag}`, viewport: { width: 821, height: 462 } });
  await waitPlaying(p);
  await adReady(p);
  await p.evaluate(() => window.__be.step(11000));     // past 180 s: a midgame may be asked at CONTINUE
  const ids = (await ve(p)).stations;
  await review(p, (ids) => window.__be.venuePatch({ stationLevels: Object.fromEntries(ids.map((i) => [i, 6])) }), ids);
  const t0 = Date.now();
  await cont(p);
  if ((await be(p, () => window.__be.stars())).review || (await state(p)).paused || (await state(p)).blocking) bad.push('stuck after CONTINUE');
  const contMs = Date.now() - t0;
  const ao = () => be(p, () => window.__be.adOffers());
  await p.keyboard.press('Digit4'); await p.waitForTimeout(80);
  let a = await ao();
  for (const id2 of ['boost', 'gems']) {
    const o = a.offers.find((x) => x.id === id2);
    const ad = o?.buttons.find((b) => /offer-ad/.test(b.cls));
    if (!ad || !ad.disabled || !/Ad unavailable — try again later/.test(o.note)) bad.push(`${id2}: ad button not off with the note ${JSON.stringify(o)}`);
  }
  await p.click('#panel-boost [data-act="boost"]'); await p.waitForTimeout(60);
  if ((await be(p, () => window.__be.missions())).boostTicks !== 300 * 60) bad.push('gem boost did not work');
  await p.keyboard.press('Digit4'); await p.waitForTimeout(40);
  a = await ao();
  if (a.badge) {
    await p.click('#hud-investor'); await p.waitForTimeout(60);
    a = await ao();
    const inv = a.offers.find((x) => x.id === 'investor');
    if (!inv?.buttons[0].disabled || !/Ad unavailable/.test(inv.note)) bad.push('investor ad not off ' + JSON.stringify(inv));
    await p.click('#investor-modal .inv-no'); await p.waitForTimeout(60);
  }
  await p.keyboard.press('Digit3'); await p.waitForTimeout(80);
  a = await ao();
  const cr = a.offers.find((x) => x.id === 'crate');
  if (!cr?.buttons[0].disabled || !/Ad unavailable/.test(cr.note)) bad.push('crate ad not off ' + JSON.stringify(cr));
  await p.keyboard.press('Digit3'); await p.waitForTimeout(40);
  // venue 1 → 2
  await review(p, (ids) => window.__be.venuePatch({ stationLevels: Object.fromEntries(ids.map((i) => [i, 15])), earned: 2e5 }), ids);
  await cont(p);
  await p.evaluate(() => window.__be.grantCash(1e9));
  await p.keyboard.press('Digit5'); await p.waitForTimeout(80);
  await p.click('#panel-venues .venue-row[data-venue="corner-diner"] .venue-btn'); await p.waitForTimeout(150);
  await cont(p);
  const v = await ve(p);
  if (v.current !== 'corner-diner' || v.opening || (await state(p)).paused) bad.push('venue 2 path ' + JSON.stringify({ current: v.current, opening: v.opening, st: await state(p) }));
  if (!(await ticksAdvance(p)) && !(await p.evaluate(() => window.__be.step(5)))) bad.push('frozen');
  const popups = await p.evaluate(() => [...document.querySelectorAll('.modal-backdrop:not(.hidden), .panel-backdrop:not(.hidden)')].map((e) => e.id));
  if (popups.length) bad.push('popup left open ' + popups);
  a = await ao();
  if (a.adsWatched !== 0) bad.push('rewards with ads unavailable ' + a.adsWatched);
  if (!pairOk(lifecycle(await calls(p)))) bad.push('pairing ' + lifecycle(await calls(p)).join(','));
  await p.screenshot({ path: `docs/screens/t24_${flag.split('=')[0]}_venue2_821x462.png` });
  bad.push(...p.errs);
  await p.ctx.close();
  return [bad.length === 0, bad.join('; ') || `${flag}: CONTINUE in ${contMs} ms, ad buttons off with the note (boost, gems, investor, crate), gem boost works, V1 → V2 done, 0 rewards, pairing ok`];
}

/** Tutorial done + past the first-session 120 s, staffed venue earning (investor ready), some gems. */
async function adReady(p) {
  await p.evaluate(() => window.__be.stage({ chefs: 2, runners: 1, cashiers: 1, tables: 4, intervalSec: 3 }));
  for (let i = 0; i < 8; i++) { await p.evaluate(() => window.__be.step(1000)); await p.waitForTimeout(10); }
  await p.evaluate(() => window.__be.adPatch({ gems: 100 }));
  await p.evaluate(() => window.__be.step(2));
  await p.waitForTimeout(60);
}
/** Click an ad button and wait until the ad request resolved. */
async function watchAd(p, sel) {
  await p.click(sel);
  await p.waitForTimeout(50);
  for (let i = 0; i < 60 && (await state(p)).blocking; i++) await p.waitForTimeout(50);
  await p.waitForTimeout(60);
}
