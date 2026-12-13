// E2E cases (TEST_PLAN §4). Each returns [pass, detail]. IDs match the test plan.
import { open } from './lib.mjs';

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
};
