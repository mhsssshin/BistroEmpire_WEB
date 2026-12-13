// Merge chunked e2e reports: node tests/e2e/merge.mjs out.json a.json b.json ...
import { readFileSync, writeFileSync } from 'fs';
const [out, ...ins] = process.argv.slice(2);
const merged = {};
for (const f of ins) Object.assign(merged, JSON.parse(readFileSync(f, 'utf8')));
writeFileSync(out, JSON.stringify(merged, null, 1) + '\n');
const fails = Object.entries(merged).filter(([, v]) => !v.pass).map(([k]) => k);
console.log(`${Object.keys(merged).length} cases, ${fails.length} failing${fails.length ? ': ' + fails.join(', ') : ''}`);
