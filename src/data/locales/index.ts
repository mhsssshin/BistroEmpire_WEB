// t(key): string lookup with English fallback (AGENTS §2). The active locale is chosen by the app (T21 adds ko).
import { en } from './en';

const tables: Record<string, Record<string, string>> = { en };
let active = 'en';

export function setLocale(code: string): void { active = tables[code] ? code : 'en'; }
export function hasKey(key: string): boolean { return key in en; }

/** Translate; `{name}` placeholders are filled from vars. Unknown keys return the key itself (visible in QA). */
export function t(key: string, vars?: Record<string, string | number>): string {
  let s = tables[active]?.[key] ?? en[key] ?? key;
  if (vars) for (const k of Object.keys(vars)) s = s.split(`{${k}}`).join(String(vars[k]));
  return s;
}
