// npm run balance — bundles tests/balance/run.ts for Node with esbuild and runs it (BALANCE §4).
import { build } from 'esbuild';
import { mkdirSync } from 'fs';
import { pathToFileURL } from 'url';

mkdirSync('tests/.tmp', { recursive: true });
const outfile = 'tests/.tmp/balance.mjs';
await build({ entryPoints: ['tests/balance/run.ts'], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error', target: 'node20' });
await import(pathToFileURL(outfile).href);
