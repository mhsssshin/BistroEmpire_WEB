// Minimal static file server for dist/ (e2e, preview tools). Never left running in the foreground by agents.
// Usage: import { serve } from './serve.mjs'; const srv = await serve('dist', port); ... srv.close();
// CLI:   node tests/serve.mjs [dir=dist] [port=4173]
import { createServer } from 'http';
import { readFile, stat } from 'fs/promises';
import { join, normalize, extname, resolve } from 'path';
import { fileURLToPath } from 'url';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wasm': 'application/wasm',
};

export function serve(dir = 'dist', port = 4173, extra = {}) {
  const root = resolve(dir);
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://x');
      if (extra[url.pathname]) { const [type, body] = extra[url.pathname]; res.writeHead(200, { 'content-type': type }); res.end(body); return; }
      let p = normalize(join(root, decodeURIComponent(url.pathname)));
      if (!p.startsWith(root)) { res.writeHead(403); res.end(); return; }
      if ((await stat(p).catch(() => null))?.isDirectory()) p = join(p, 'index.html');
      const body = await readFile(p);
      res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404); res.end('not found'); }
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir = 'dist', port = '4173'] = process.argv.slice(2);
  await serve(dir, Number(port));
  console.log(`serving ${dir} on http://127.0.0.1:${port}/`);
}
