// npm run bench — bundles tests/bench/bench.ts for Node with esbuild and runs it (TEST_PLAN §5).
import { build } from 'esbuild';
import { mkdirSync } from 'fs';
import { pathToFileURL } from 'url';

mkdirSync('tests/.tmp', { recursive: true });
const outfile = 'tests/.tmp/bench.mjs';
await build({ entryPoints: ['tests/bench/bench.ts'], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error', target: 'node20' });
await import(pathToFileURL(outfile).href);
