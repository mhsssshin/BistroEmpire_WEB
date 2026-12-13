// Language switch without a reload (T21): static DOM text built with t() carries data-i18n / data-i18n-aria and is
// re-translated here; dynamic text (HUD values, panel bodies) is rebuilt by its owner on the next update.
import { t } from '../data/locales';

export function relabel(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n ?? ''); });
  root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((e) => { e.setAttribute('aria-label', t(e.dataset.i18nAria ?? '')); });
}

/** Set a translated text and remember its key for relabel(). */
export function tText(el: HTMLElement, key: string): void { el.dataset.i18n = key; el.textContent = t(key); }
/** Set a translated aria-label and remember its key for relabel(). */
export function tAria(el: HTMLElement, key: string): void { el.dataset.i18nAria = key; el.setAttribute('aria-label', t(key)); }
