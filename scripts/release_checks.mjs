// Release hygiene rules (AGENTS §4, §5.14, QA_CHECKLIST A1/A2). Shared by zip_release.mjs and its unit test.
export const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
export const LIMITS = { maxFiles: 1500, targetFiles: 50, maxBytes: 20 * 1024 * 1024, targetBytes: 5 * 1024 * 1024 };
// XML namespace identifiers are not fetched; they may appear inside bundled code.
const ALLOWED_URLS = [SDK_URL, 'http://www.w3.org/'];

/** files: [{ name, data: Buffer }] → { errors: string[], warnings: string[], totalBytes } */
export function checkBundle(files) {
  const errors = [], warnings = [];
  const names = files.map((f) => f.name);
  if (!names.includes('index.html')) errors.push('index.html is not at the zip root');
  const totalBytes = files.reduce((s, f) => s + f.data.length, 0);
  if (files.length > LIMITS.maxFiles) errors.push(`${files.length} files > ${LIMITS.maxFiles}`);
  else if (files.length > LIMITS.targetFiles) warnings.push(`${files.length} files > target ${LIMITS.targetFiles}`);
  if (totalBytes > LIMITS.maxBytes) errors.push(`${totalBytes} bytes > 20 MB`);
  else if (totalBytes > LIMITS.targetBytes) warnings.push(`${totalBytes} bytes > 5 MB target`);
  for (const f of files) {
    if (!/\.(html|js|mjs|css|json|svg|txt)$/.test(f.name)) continue;
    const text = new TextDecoder().decode(f.data);
    for (const m of text.matchAll(/(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}[^\s"'`)<>]*/gi)) {
      const url = m[0];
      if (!/^https?:/i.test(url) && !/^\/\/[a-z0-9-]+\.[a-z]/i.test(url)) continue;
      if (/^\/\//.test(url) && !/(src|href|url)\s*[=(]\s*["']?$/i.test(text.slice(Math.max(0, m.index - 12), m.index))) continue;
      if (ALLOWED_URLS.some((a) => url.startsWith(a))) continue;
      errors.push(`${f.name}: absolute URL ${url.slice(0, 80)}`);
    }
    if (/\.(html|css)$/.test(f.name)) {
      for (const m of text.matchAll(/(?:src|href)\s*=\s*["']\/(?!\/)([^"']*)["']|url\(\s*["']?\/(?!\/)([^"')]*)/gi)) {
        errors.push(`${f.name}: root-absolute path /${m[1] ?? m[2]}`);
      }
    }
    if (f.name === 'index.html') {
      const firstScript = text.match(/<script\b[^>]*>/i);
      if (!firstScript || !firstScript[0].includes(SDK_URL)) errors.push('index.html: the CrazyGames SDK is not the first <script>');
      for (const m of text.matchAll(/(?:src|href)\s*=\s*["'](\.\/)?([^"':]+)["']/gi)) {
        const ref = m[2].split(/[?#]/)[0];
        if (ref && !names.includes(ref)) errors.push(`index.html references missing file ${ref}`);
      }
    }
  }
  return { errors, warnings, totalBytes };
}
