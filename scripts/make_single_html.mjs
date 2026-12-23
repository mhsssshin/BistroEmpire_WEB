// Single-file build (T30 + this review): the CrazyGames portal's HTML5 upload refuses .zip uploads on some
// accounts, so this inlines dist/assets/*.js and *.css into one index.html → release/single_ready/index.html.
// The CrazyGames SDK <script src> stays an absolute URL (the one allowed external file). Fails if a relative
// asset reference survives or the inline body would break out of its <script>/<style> element.
// Usage: npm run build && node scripts/make_single_html.mjs
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const LIMIT = 5 * 1024 * 1024;   // CrazyGames initial-load budget is 5 MB; the whole game is ~240 KB
const html = readFileSync('dist/index.html', 'utf8');

const js = [...html.matchAll(/<script[^>]*\ssrc="\.\/([^"]+)"[^>]*><\/script>/g)];
const css = [...html.matchAll(/<link[^>]*\shref="\.\/([^"]+\.css)"[^>]*>/g)];
if (js.length !== 1) throw new Error(`expected 1 bundled JS script, found ${js.length}`);
if (css.length !== 1) throw new Error(`expected 1 bundled CSS link, found ${css.length}`);

const jsBody = readFileSync(`dist/${js[0][1]}`, 'utf8');
const cssBody = readFileSync(`dist/${css[0][1]}`, 'utf8');
for (const [what, body, tag] of [['JS', jsBody, '</script'], ['CSS', cssBody, '</style']]) {
  if (body.toLowerCase().includes(tag)) throw new Error(`${what} contains "${tag}" and cannot be inlined safely`);
}

// function replacements: a string replacement would expand $` $' $& $1 found inside the bundle
let out = html
  .replace(js[0][0], () => `<script type="module">\n${jsBody}\n</script>`)
  .replace(css[0][0], () => `<style>\n${cssBody}\n</style>`);

// no relative asset references may survive (a lone absolute SDK URL is the only external file); `${…}` values are
// template expressions in code (Vite's preload helper builds a querySelector string), not references
const leftovers = [...out.matchAll(/(?:src|href)="(?!https:\/\/sdk\.crazygames\.com|data:|#|\$\{)([^"]*)"/g)].map((m) => m[1]);
if (leftovers.length) throw new Error(`relative references left in the bundle: ${leftovers.join(', ')}`);

mkdirSync('release/single_ready', { recursive: true });
writeFileSync('release/single_ready/index.html', out);
const b = statSync('release/single_ready/index.html').size;
if (b > LIMIT) throw new Error(`single index.html is ${(b / 1048576).toFixed(2)} MB, over the ${LIMIT / 1048576} MB budget`);
console.log(`wrote release/single_ready/index.html — ${(b / 1024).toFixed(1)} KB `
  + `(inlined ${js[0][1]} ${(jsBody.length / 1024).toFixed(1)} KB + ${css[0][1]} ${(cssBody.length / 1024).toFixed(1)} KB, `
  + `external: CrazyGames SDK v3 only)`);
