// npm test — bundles every tests/**/*.test.ts with esbuild for Node and runs it with tests/harness.ts.
// ONLY=<regex> filters by file name or test name. Exit code 1 on any failure.
import { build } from 'esbuild';

/** Vite `?inline` asset imports (painted art, D-008) are browser-only: Node tests get an empty data URI. */
const inlineStub = {
  name: 'inline-stub',
  setup(b) {
    b.onResolve({ filter: /\?(inline|worker&inline)$/ }, (a) => ({ path: a.path, namespace: 'inline-stub' }));
    b.onLoad({ filter: /.*/, namespace: 'inline-stub' }, (a) => ({ contents: /worker/.test(a.path) ? "export default class { postMessage() {} terminate() {} };" : "export default '';", loader: 'js' }));
  },
};
import { readdirSync, statSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const files = [];
const walk = (d) => { for (const e of readdirSync(d)) { const p = join(d, e); if (statSync(p).isDirectory()) { if (!['e2e', 'fixtures', '.tmp', '.cache'].includes(e)) walk(p); } else if (e.endsWith('.test.ts')) files.push(p); } };
walk('tests');
files.sort();
const out = 'tests/.tmp/unit';
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const t0 = Date.now();
for (const f of files) {
  const fileMatch = !ONLY || ONLY.test(f);
  const outfile = join(out, f.replace(/[\\/]/g, '_').replace(/\.ts$/, '.mjs'));
  await build({ entryPoints: [f], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error', target: 'node20', plugins: [inlineStub] });
  globalThis.__beTests = { tests: [] };
  await import(pathToFileURL(outfile).href);
  const tests = globalThis.__beTests.tests.filter((t) => fileMatch || ONLY.test(t.name));
  if (!tests.length) continue;
  console.log(`── ${f}`);
  for (const t of tests) {
    try { await t.fn(); pass++; console.log(`  PASS ${t.name}`); }
    catch (e) { fail++; console.log(`  FAIL ${t.name}\n       ${(e && e.stack || String(e)).split('\n').slice(0, 3).join('\n       ')}`); }
  }
}
console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'}: ${pass} passed, ${fail} failed (${files.length} files, ${Date.now() - t0} ms)`);
process.exit(fail ? 1 : 0);
