// Purity rules for src/sim and src/data (AGENTS.md §2, ARCHITECTURE §1 dependency direction).
// sim/data must run unchanged in Node (tests, balance bots, preview recording), so they may not touch the
// browser, the wall clock or unseeded randomness, and may only import each other plus core/Rng and core/Clock.
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, dirname, resolve, relative, sep } from 'path';

export const PURE_DIRS = ['src/sim', 'src/data'];
// core/Rng and core/Clock (types + seeded PRNG) next to the pure roots, e.g. src/core/Rng
const allowedOutside = (roots) => roots.flatMap((r) => { const base = r.slice(0, r.lastIndexOf('/')); return [base + '/core/Rng', base + '/core/Clock']; });
const FORBIDDEN = [
  [/\bwindow\b/, 'window'], [/\bdocument\b/, 'document'], [/\bglobalThis\b/, 'globalThis'],
  [/\bDate\s*\.\s*now\b/, 'Date.now'], [/\bnew\s+Date\s*\(/, 'new Date('],
  [/\bMath\s*\.\s*random\b/, 'Math.random'], [/\bperformance\s*\.\s*now\b/, 'performance.now'],
  [/\blocalStorage\b/, 'localStorage'], [/\bsessionStorage\b/, 'sessionStorage'],
  [/\bsetTimeout\b|\bsetInterval\b|\brequestAnimationFrame\b/, 'timer/rAF'],
];

/** Remove comments (keeping line numbers) so doc comments may mention forbidden names. */
export function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, (m, p) => p + ' '.repeat(m.length - p.length));
}

const norm = (p) => p.split(sep).join('/').replace(/\.(ts|mts|js|mjs)$/, '');

/**
 * Check one file. `file` is a repo-relative path inside a pure dir; `pureRoots` lists the pure dirs
 * (repo-relative) the file may import from. Returns a list of human-readable violations.
 */
export function checkSource(file, text, pureRoots = PURE_DIRS) {
  const out = [];
  const code = stripComments(text);
  const lines = code.split('\n');
  lines.forEach((line, i) => {
    for (const [re, name] of FORBIDDEN) if (re.test(line)) out.push(`${file}:${i + 1} uses ${name}`);
  });
  const importRe = /(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const m of code.matchAll(importRe)) {
    const spec = m[1] || m[2];
    const lineNo = code.slice(0, m.index).split('\n').length;
    if (!spec.startsWith('.')) { out.push(`${file}:${lineNo} imports package '${spec}'`); continue; }
    const target = norm(relative('.', resolve(dirname(file), spec)));
    const ok = pureRoots.some((d) => target === d || target.startsWith(d + '/')) || allowedOutside(pureRoots).includes(target);
    if (!ok) out.push(`${file}:${lineNo} imports '${spec}' (-> ${target}) outside sim/data`);
  }
  return out;
}

function walk(dir) {
  let files = [];
  let entries = [];
  try { entries = readdirSync(dir); } catch { return files; }
  for (const e of entries) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) files = files.concat(walk(p));
    else if (/\.(ts|mts|js|mjs)$/.test(e)) files.push(p);
  }
  return files;
}

/** Check every file under the given repo-relative dirs (defaults to the real pure dirs). */
export function checkTree(dirs = PURE_DIRS) {
  const out = [];
  for (const d of dirs) for (const f of walk(d)) out.push(...checkSource(norm(f) + f.slice(f.lastIndexOf('.')), readFileSync(f, 'utf8'), dirs));
  return out;
}
