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
};
