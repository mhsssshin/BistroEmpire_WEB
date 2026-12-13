// t(key): string lookup with English fallback (AGENTS §2, PRD v1.1 §6: EN + KO, OPEN Q5). The app picks the locale
// from the save setting, else the SDK's systemInfo.locale (`ko-*` → Korean, anything else → English).
import { en } from './en';
import { ko } from './ko';

export type LocaleCode = 'en' | 'ko';
export const LOCALES: readonly LocaleCode[] = ['en', 'ko'];
const tables: Record<LocaleCode, Record<string, string>> = { en, ko };
let active: LocaleCode = 'en';
let onMissing: ((key: string, locale: string) => void) | null = null;
const reported = new Set<string>();

/** Setting ('auto' | 'en' | 'ko') wins; 'auto' follows the SDK locale; unsupported → English. */
export function pickLocale(setting: string, sdkLocale: string): LocaleCode {
  if (setting === 'en' || setting === 'ko') return setting;
  return /^ko(\b|[-_])/i.test(sdkLocale) ? 'ko' : 'en';
}
export function setLocale(code: string): void { active = code === 'ko' ? 'ko' : 'en'; }
export function getLocale(): LocaleCode { return active; }
export function hasKey(key: string): boolean { return key in en; }
/** Dev / test builds log each key missing from the active table once (English is used meanwhile). */
export function setMissingHandler(fn: ((key: string, locale: string) => void) | null): void { onMissing = fn; reported.clear(); }

/**
 * Translate; `{name}` placeholders are filled from vars. Plural: when vars.n is 1 and `<key>.one` exists, that form is
 * used (English; Korean has none). Unknown keys return the key itself (visible in QA).
 */
export function t(key: string, vars?: Record<string, string | number>): string {
  const table = tables[active];
  const k = vars && vars.n === 1 && `${key}.one` in table ? `${key}.one` : key;   // a locale without the form uses its one form
  let s = table[k];
  if (s === undefined) {
    s = en[k] ?? k;
    if (active !== 'en' && onMissing && !reported.has(k)) { reported.add(k); onMissing(k, active); }
  }
  if (vars) for (const v of Object.keys(vars)) s = s.split(`{${v}}`).join(String(vars[v]));
  return s;
}
