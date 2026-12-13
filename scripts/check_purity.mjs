// npm run check:purity — fails the build when src/sim or src/data break the purity rules (AGENTS.md §2).
import { checkTree } from './purity_lib.mjs';
const problems = checkTree();
if (problems.length) {
  console.error(`check:purity FAILED (${problems.length})`);
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}
console.log('check:purity OK (src/sim, src/data)');
