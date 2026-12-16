// Shared Playwright helpers for tests/e2e/*.mjs. Defaults per TEST_PLAN §4: ?test=1&manual=1&nosdk=1&adfast=1.
import { chromium } from 'playwright';
import { serve } from '../serve.mjs';

export const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

export async function startEnv() {
  const port = 4800 + Math.floor(Math.random() * 400);
  const srv = await serve('dist', port);
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  return { srv, browser, base: `http://127.0.0.1:${port}` };
}

/**
 * Open the game. opts: query (string, appended), defaults (bool, default true), viewport, sdk ('block' | 'real' | fn route),
 * initScript (fn), mobile (bool), touch (bool: touch input without mobile emulation), waitUntil (goto option, e.g.
 * 'commit' to inspect the page while a deferred script is still loading). Collects console errors in page.errs
 * (resource load failures of the blocked SDK ignored).
 */
export async function open(env, opts = {}) {
  const ctx = await env.browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 720 }, deviceScaleFactor: opts.dpr || 1,
    hasTouch: !!(opts.mobile || opts.touch), isMobile: !!opts.mobile, locale: opts.locale || 'en-US',
  });
  if (opts.sdk === 'real') { /* let the real SDK script load */ }
  else if (typeof opts.sdk === 'function') await ctx.route(SDK_URL, opts.sdk);
  else await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
  if (opts.initScript) await ctx.addInitScript(opts.initScript, opts.initArg);
  const page = await ctx.newPage();
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) page.errs.push(m.text()); });
  const q = (opts.defaults === false ? '' : 'test=1&manual=1&nosdk=1&adfast=1') + (opts.query ? '&' + opts.query : '');
  const t0 = Date.now();
  await page.goto(`${env.base}/index.html?${q.replace(/^&/, '')}`, opts.waitUntil ? { waitUntil: opts.waitUntil } : undefined);
  page.openedAt = t0;
  page.ctx = ctx;
  return page;
}
