// npm run test:e2e — Playwright Chromium against dist/ (run `npm run build` first).
// ONLY=<regex> selects case ids (e.g. ONLY='^E0[01]'), REPORT=<path> writes the report there (default
// tests/e2e-report.json; existing entries are kept so chunked runs accumulate). Screenshots go to docs/screens/.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import { startEnv } from './lib.mjs';
import { cases } from './cases.mjs';

if (!existsSync('dist/index.html')) { console.error('dist/ missing: run `npm run build` first'); process.exit(1); }
mkdirSync('docs/screens', { recursive: true });
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const REPORT = process.env.REPORT || 'tests/e2e-report.json';
const report = existsSync(REPORT) ? JSON.parse(readFileSync(REPORT, 'utf8')) : {};
const env = await startEnv();
let fail = 0;
const t0 = Date.now();
for (const [id, fn] of Object.entries(cases)) {
  if (ONLY && !ONLY.test(id)) continue;
  const s = Date.now();
  let r;
  try { r = await fn(env); } catch (e) { r = [false, 'EXCEPTION ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' ')]; }
  if (!r[0]) fail++;
  report[id] = { pass: !!r[0], detail: r[1], ms: Date.now() - s, at: new Date().toISOString() };
  console.log(`${r[0] ? 'PASS' : 'FAIL'} ${id} (${Date.now() - s} ms) ${r[1]}`);
}
mkdirSync(dirname(REPORT), { recursive: true });
writeFileSync(REPORT, JSON.stringify(report, null, 1) + '\n');
await env.browser.close(); env.srv.close();
console.log(`${fail ? 'FAILED' : 'ALL PASSED'} in ${Date.now() - t0} ms -> ${REPORT}`);
process.exit(fail ? 1 : 0);
