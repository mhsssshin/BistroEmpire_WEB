// T21: EN/KO key parity and placeholders, locale picking (setting > SDK locale > English), plural forms, English
// fallback logged once, and a lint over the UI code for player-visible text that bypasses t().
import { readFileSync, readdirSync } from 'node:fs';
import { test, eq, assert, deepEq } from './harness';
import { en } from '../src/data/locales/en';
import { ko } from '../src/data/locales/ko';
import { pickLocale, setLocale, setMissingHandler, t } from '../src/data/locales';

const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('i18n: Korean has every English key (plural .one forms are English-only) and no extra keys', () => {
  const missing = Object.keys(en).filter((k) => !k.endsWith('.one') && !(k in ko));
  const extra = Object.keys(ko).filter((k) => !(k in en));
  deepEq(missing, []); deepEq(extra, []);
  const bad = Object.keys(ko).filter((k) => vars(ko[k]!).join() !== vars(en[k]!).join());
  deepEq(bad, [], 'same placeholders');
  assert(Object.values(ko).every((s) => s.trim().length > 0));
});

test('i18n: locale = setting, else SDK locale: en / fr-FR / missing → English, ko-KR / ko → Korean', () => {
  eq(pickLocale('auto', 'en'), 'en'); eq(pickLocale('auto', 'en-US'), 'en'); eq(pickLocale('auto', 'fr-FR'), 'en');
  eq(pickLocale('auto', ''), 'en'); eq(pickLocale('auto', 'ko-KR'), 'ko'); eq(pickLocale('auto', 'ko'), 'ko');
  eq(pickLocale('auto', 'kok-IN'), 'en', 'Konkani is not Korean');
  eq(pickLocale('en', 'ko-KR'), 'en'); eq(pickLocale('ko', 'en-US'), 'ko');
});

test('i18n: interpolation, plural one-form, English fallback logged once', () => {
  setLocale('en');
  eq(t('mission.openCrate', { n: 1 }), 'Open a crate'); eq(t('mission.openCrate', { n: 3 }), 'Open 3 crates');
  eq(t('goal.pad', { name: 'Tacos', price: '$5' }), 'Next: Tacos · $5');
  setLocale('ko');
  eq(t('mission.openCrate', { n: 1 }), '상자 1개 열기');
  eq(t('tab.upgrades'), '업그레이드');
  const log: string[] = [];
  setMissingHandler((k, l) => log.push(`${l}:${k}`));
  (en as Record<string, string>)['test.only-en'] = 'Only English';
  eq(t('test.only-en'), 'Only English'); eq(t('test.only-en'), 'Only English');
  deepEq(log, ['ko:test.only-en']);
  delete (en as Record<string, string>)['test.only-en'];
  eq(t('no.such.key'), 'no.such.key');
  setMissingHandler(null);
  setLocale('xx'); eq(t('tab.staff'), 'STAFF', 'unknown code → English');
  setLocale('en');
});

test('i18n: no player-visible text in UI code outside the locale tables', () => {
  const files = [...readdirSync('src/ui').map((f) => `src/ui/${f}`), ...readdirSync('src/app').map((f) => `src/app/${f}`), 'src/main.ts']
    .filter((f) => f.endsWith('.ts'));
  const rules: [RegExp, string][] = [
    [/(?:textContent|innerText|title|placeholder)\s*=\s*['"`][A-Za-z가-힣]{2}/, 'text assigned from a literal'],
    [/>\s*[A-Za-z가-힣][A-Za-z가-힣 ,.!?']{2,}\s*<\//, 'text inside an HTML literal'],
    [/aria-label="[A-Za-z가-힣]/, 'aria-label literal'],
    [/fillText\(\s*['"`][A-Za-z가-힣]{2}/, 'canvas text literal'],
  ];
  const hits: string[] = [];
  for (const f of files) {
    readFileSync(f, 'utf8').split('\n').forEach((line: string, i: number) => {
      if (/^\s*(\/\/|\*)/.test(line)) return;                      // comments
      for (const [re, why] of rules) if (re.test(line)) hits.push(`${f}:${i + 1} ${why}: ${line.trim().slice(0, 90)}`);
    });
  }
  deepEq(hits, []);
});
