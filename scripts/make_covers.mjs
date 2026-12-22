// Store covers (T29, docs/STORE_ASSETS_PLAN.md §1): renders the three covers from the game's own art through the
// test hook `__be.cover` (src/debug/cover.ts) in the built game and writes them to store_assets/, plus a thumbnail
// sheet (each cover at ≈ 300 px wide) to docs/screens/t29_cover_thumbs.png for the readability check.
// Usage: npm run build && node scripts/make_covers.mjs
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from '../tests/serve.mjs';

const OUT = process.env.COVER_OUT || 'store_assets';
const COVERS = [['landscape', 'cover_landscape_1920x1080.png'], ['portrait', 'cover_portrait_800x1200.png'], ['square', 'cover_square_800x800.png']];

mkdirSync(OUT, { recursive: true });
const port = 4600 + Math.floor(Math.random() * 300);
const srv = await serve('dist', port);
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(`http://127.0.0.1:${port}/index.html?test=1&manual=1&nosdk=1&seed=29`);
  await p.waitForFunction(() => window.__be && window.__be.cover, null, { timeout: 15000 });
  await p.evaluate(() => document.fonts.load('900 64px "BEJua"'));   // the wordmark uses the inlined display font (v1.1)
  const urls = {};
  for (const [kind, file] of COVERS) {
    const url = await p.evaluate((k) => window.__be.cover(k), kind);
    if (!url) throw new Error(`no cover ${kind}`);
    writeFileSync(`${OUT}/${file}`, Buffer.from(url.split(',')[1], 'base64'));
    urls[kind] = url;
    console.log(`wrote ${OUT}/${file}`);
  }
  // thumbnail sheet: how the covers read on the site's grid (≈ 300 px wide)
  await p.setContent(`<body style="margin:0;background:#1b1b24;display:flex;gap:16px;padding:16px;align-items:flex-start">
    <img src="${urls.landscape}" style="width:300px"><img src="${urls.portrait}" style="width:200px"><img src="${urls.square}" style="width:200px">
    <img src="${urls.landscape}" style="width:150px"></body>`);
  await p.waitForTimeout(200);
  await p.screenshot({ path: 'docs/screens/t29_cover_thumbs.png', clip: { x: 0, y: 0, width: 920, height: 332 } });
  console.log('wrote docs/screens/t29_cover_thumbs.png');
} finally {
  await browser.close();
  srv.close();
}
