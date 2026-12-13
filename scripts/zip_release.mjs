// npm run release → release/bistro-empire-web-v<version>.zip, index.html at the zip root (CrazyGames HTML5 upload).
// Fails on absolute asset paths/URLs (other than the SDK), > 1,500 files or > 20 MB; prints sizes.
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'fs';
import { join, relative, sep } from 'path';
import { makeZip, readZip } from './zip_lib.mjs';
import { checkBundle, LIMITS } from './release_checks.mjs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const walk = (d) => readdirSync(d).flatMap((e) => { const p = join(d, e); return statSync(p).isDirectory() ? walk(p) : [p]; });
let paths;
try { paths = walk('dist').sort(); } catch { console.error('dist/ missing: run `npm run build` first'); process.exit(1); }
const files = paths.map((p) => ({ name: relative('dist', p).split(sep).join('/'), data: readFileSync(p) }));
const kb = (n) => (n / 1024).toFixed(1) + ' KB';
for (const f of files) console.log(`  ${f.name.padEnd(40)} ${kb(f.data.length).padStart(10)}`);
const { errors, warnings, totalBytes } = checkBundle(files);
const zip = makeZip(files);
const check = readZip(zip); // round-trip: every entry decompresses with a matching CRC
if (check.length !== files.length) errors.push('zip round-trip lost entries');
for (const w of warnings) console.warn('WARN ' + w);
if (errors.length) { for (const e of errors) console.error('FAIL ' + e); process.exit(1); }
mkdirSync('release', { recursive: true });
const out = `release/bistro-empire-web-v${pkg.version}.zip`;
writeFileSync(out, zip);
console.log(`files ${files.length}/${LIMITS.maxFiles} · unpacked ${kb(totalBytes)} · zip ${kb(zip.length)} → ${out}`);
