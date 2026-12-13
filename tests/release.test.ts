import { test, eq, assert } from './harness';
import { makeZip, readZip, crc32 } from '../scripts/zip_lib.mjs';
import { checkBundle, SDK_URL } from '../scripts/release_checks.mjs';

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const html = (body = '') => enc(`<!DOCTYPE html><head><script src="${SDK_URL}"></script><script type="module" src="./assets/a.js"></script></head>${body}`);

test('zip: round trip (stored and deflated entries), crc32 reference value', () => {
  eq(crc32(enc('123456789')), 0xcbf43926);
  const big = enc('bistro '.repeat(5000));
  const files = [{ name: 'index.html', data: html() }, { name: 'assets/a.js', data: big }, { name: 'x.bin', data: new Uint8Array([1, 2, 3]) }];
  const zip = makeZip(files);
  assert(zip.length < big.length, 'not compressed');
  const back = readZip(zip);
  eq(back.length, 3);
  eq(back[0]?.name, 'index.html');
  eq(dec(back[1]?.data ?? new Uint8Array()), dec(big));
  eq(back[2]?.data.length, 3);
});

test('release checks: a clean bundle passes; SDK-first, root index.html, relative paths enforced', () => {
  const ok = checkBundle([{ name: 'index.html', data: html() }, { name: 'assets/a.js', data: enc('const ns="http://www.w3.org/2000/svg"') }]);
  eq(ok.errors.join('; '), '');
  const bad = checkBundle([
    { name: 'game/index.html', data: html() },
    { name: 'assets/a.js', data: enc('fetch("https://evil.example.com/track")') },
    { name: 'assets/b.css', data: enc('body{background:url(/img/bg.png)}') },
  ]).errors.join('\n');
  assert(bad.includes('not at the zip root'), bad);
  assert(bad.includes('evil.example.com'), bad);
  assert(bad.includes('root-absolute path /img/bg.png'), bad);
  const order = checkBundle([{ name: 'index.html', data: enc(`<script src="./assets/a.js"></script><script src="${SDK_URL}"></script>`) }, { name: 'assets/a.js', data: enc('') }]).errors.join();
  assert(order.includes('not the first'), order);
  const missing = checkBundle([{ name: 'index.html', data: html() }]).errors.join();
  assert(missing.includes('missing file assets/a.js'), missing);
});

test('release checks: file count and size limits', () => {
  const many = Array.from({ length: 1501 }, (_, i) => ({ name: `f${i}.png`, data: new Uint8Array(1) }));
  assert(checkBundle([{ name: 'index.html', data: html() }, ...many]).errors.some((e) => e.includes('files >')), 'count');
  const huge = [{ name: 'index.html', data: html() }, { name: 'assets/a.js', data: new Uint8Array(21 * 1024 * 1024) }];
  assert(checkBundle(huge).errors.some((e) => e.includes('20 MB')), 'size');
  const warn = checkBundle([{ name: 'index.html', data: html() }, { name: 'assets/a.js', data: new Uint8Array(6 * 1024 * 1024) }]);
  eq(warn.errors.length, 0); assert(warn.warnings.some((w) => w.includes('5 MB')), 'size warning');
});
