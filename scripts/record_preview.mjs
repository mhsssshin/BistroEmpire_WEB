// Preview video frames (T29, docs/STORE_ASSETS_PLAN.md §2). Plays the built game headless at 1920×1080 with a scripted
// autopilot and a virtual 30 fps clock (2 sim ticks per frame, ?manual=1), and writes one JPEG per frame:
//   <outDir>/<segment>/f0000.jpg …   (deterministic: same seed + script ⇒ same frames; no cursor in headless Chromium)
// Segments: cart (first serve → cash → $30 table pad), staffed (Venue 1 with full staff and a Lunch Rush),
// night (Neon Night Market with a VIP critic), skyline (Skyline Grand Bistro, full staff); `covers` writes the first
// frames (cover_1920x1080.png, cover_1080x1620.png).
// Usage: npm run build && node scripts/record_preview.mjs [outDir=tests/.tmp/preview] [segment …]
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { serve } from '../tests/serve.mjs';

const OUT = process.argv[2] || 'tests/.tmp/preview';
const ONLY = process.argv.slice(3);
const W = 1920, H = 1080;

/** Page-side autopilot target (tiles): cash on a table first, then serving a carried dish, then pads/grill (Venue 1). */
const TARGET = () => {
  const be = window.__be, pl = be.player(), cu = be.customers(), k = be.kitchen(), v = be.venue(), pr = be.progress();
  const pos = Object.fromEntries(v.tablePos.map((t) => [t.id, t]));
  const near = (list) => list.sort((a, b) => Math.hypot(a.x - pl.x, a.y - pl.y) - Math.hypot(b.x - pl.x, b.y - pl.y))[0];
  const cash = near(cu.tables.filter((t) => t.cash > 0 && pos[t.id]).map((t) => ({ x: pos[t.id].x + 0.5, y: pos[t.id].y - 0.4 })));
  if (cash) return { px: pl.x, py: pl.y, tx: cash.x, ty: cash.y };
  if (v.id === 'street-cart' && !pr.padsDone.includes('v1-pad-table-2') && pr.cash + (pr.padPaid['v1-pad-table-2'] || 0) >= 30) return { px: pl.x, py: pl.y, tx: 8.5, ty: 6.5 };
  const c = cu.list.find((c) => c.phase === 'waiting' && k.carry.includes(c.order) && pos[c.table]);
  if (c) return { px: pl.x, py: pl.y, tx: pos[c.table].x + 0.5, ty: pos[c.table].y - 0.4 };
  if (v.id === 'street-cart' && !pr.tutorial.done) return { px: pl.x, py: pl.y, tx: 4.5, ty: 3.3 };
  return { px: pl.x, py: pl.y, tx: v.size.w / 2, ty: 5.5 };   // staffed venues: stroll the dining room
};

// Staged venues start from a fresh venue save (seed cash, no income history): give them a believable balance for that
// stage of the game and 30 s of play before the first frame, so the HUD's cash and $/s (a 30 s average) look lived-in.
const WARM = 1800;

const SEGMENTS = {
  cart: { frames: 150, setup: async (p, play) => { await play(420); } },
  staffed: { frames: 120, setup: async (p, play) => {
    await p.evaluate(() => { window.__be.stage({ chefs: 4, runners: 2, cashiers: 1, tables: 6, intervalSec: 2 }); window.__be.teleport(9.5, 5.5); window.__be.grantCash(1250); });
    await play(WARM); await p.evaluate(() => window.__be.rush('lunch-rush')); await play(30);
  } },
  night: { frames: 120, setup: async (p, play) => {
    await p.evaluate(() => { window.__be.stage({ chefs: 4, runners: 2, cashiers: 1, tables: 6, intervalSec: 2, venue: 'night-market' }); window.__be.teleport(9.5, 5.5); window.__be.grantCash(86400); });
    await play(WARM); await p.evaluate(() => window.__be.rush('vip-critic')); await play(60);
  } },
  skyline: { frames: 150, setup: async (p, play) => {
    await p.evaluate(() => { window.__be.stage({ chefs: 4, runners: 3, cashiers: 2, tables: 6, intervalSec: 1.5, venue: 'skyline-bistro' }); window.__be.teleport(9.5, 5.5); window.__be.grantCash(2.4e6); });
    await play(WARM);
  } },
};

const port = 4300 + Math.floor(Math.random() * 300);
const srv = await serve('dist', port);
const browser = await chromium.launch();
try {
  for (const [name, seg] of Object.entries(SEGMENTS)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    const dir = `${OUT}/${name}`;
    rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, locale: 'en-US' });
    await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
    const p = await ctx.newPage();
    // a fixed wall clock and a finished first session: no day-1 login toast or first-session gating in the footage
    await p.goto(`http://127.0.0.1:${port}/index.html?test=1&manual=1&nosdk=1&seed=1&clock=${Date.UTC(2026, 11, 15, 12)}`);
    await p.waitForFunction(() => window.__be?.sdk?.calls?.some((c) => (c.name ?? c) === 'gameplayStart'), null, { timeout: 15000 });
    const held = new Set();
    const steer = async () => {
      const g = await p.evaluate(TARGET);
      const want = new Set(), dx = g.tx - g.px, dy = g.ty - g.py;
      if (dx > 0.2) want.add('KeyD'); if (dx < -0.2) want.add('KeyA');
      if (dy > 0.2) want.add('KeyS'); if (dy < -0.2) want.add('KeyW');
      for (const k of [...held]) if (!want.has(k)) { await p.keyboard.up(k); held.delete(k); }
      for (const k of want) if (!held.has(k)) { await p.keyboard.down(k); held.add(k); }
    };
    const play = async (ticks) => { for (let t = 0; t < ticks; t += 4) { await steer(); await p.evaluate(() => window.__be.step(4)); } };
    await seg.setup(p, play);
    await p.waitForTimeout(4500);   // let any boot toast (4 s, DOM timer) finish before the first frame
    for (let f = 0; f < seg.frames; f++) {
      if (f % 2 === 0) await steer();
      await p.evaluate(() => window.__be.step(2));   // 60 Hz sim, 30 fps video
      await p.screenshot({ path: `${dir}/f${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
    }
    for (const k of held) await p.keyboard.up(k);
    console.log(`${name}: ${seg.frames} frames → ${dir}`);
    await ctx.close();
  }
  // first frames of the videos: the landscape cover and the portrait cover rendered natively at 1080×1620
  if (!ONLY.length || ONLY.includes('covers')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
    await ctx.route('https://sdk.crazygames.com/**', (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(`http://127.0.0.1:${port}/index.html?test=1&manual=1&nosdk=1&seed=1`);
    await p.waitForFunction(() => window.__be && window.__be.cover, null, { timeout: 15000 });
    mkdirSync(OUT, { recursive: true });
    for (const [kind, scale, file] of [['landscape', 1, 'cover_1920x1080.png'], ['portrait', 1.35, 'cover_1080x1620.png']]) {
      const url = await p.evaluate(([k, s]) => window.__be.cover(k, s), [kind, scale]);
      writeFileSync(`${OUT}/${file}`, Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(`covers → ${OUT}/cover_1920x1080.png, cover_1080x1620.png`);
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.close();
}
