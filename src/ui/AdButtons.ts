// RewardOffer (ARCHITECTURE §1 ui/AdButtons, PRD v1.1 §4.1 common rules, AGENTS §5.4, T23): the rewarded ad button
// and its alternative(s) rendered by one function with one size class, so they are equal by construction — same
// box (a grid of equal columns), font and colour; the ad button is never bigger or brighter, and every option is
// shown at once. The ad button says ▶ + "Ad" + the concrete reward. Below the buttons one inline note line: ads
// unavailable, a timer or today's cap (never a popup).
import { t } from '../data/locales';
import type { OfferState } from '../app/AdFlow';
import { formatDuration } from './format';

export interface OfferOption {
  /** data-act value the panel's click handler dispatches on. */
  act: string;
  /** Inner HTML (already translated / escaped by the caller). */
  html: string;
  enabled: boolean;
  /** The rewarded-ad option (gets ▶ Ad and the offer-ad class). */
  ad?: boolean;
  /** Extra class names (stable hooks for the panel / tests). */
  cls?: string;
}

/** `▶ Ad · <reward>` label for the ad option. */
export const adLabel = (reward: string): string => `<span class="ad-ic">▶</span> ${t('ad.label')} · ${reward}`;

/** The inline note under an offer: ads unavailable, a timer or today's cap (empty when the ad button is usable). */
export function offerNote(s: OfferState): string {
  if (s.note === 'unavailable') return t('ad.unavailable');
  if (s.note === 'wait') return t('ad.wait', { v: formatDuration(Math.ceil(s.waitMs / 1000)) });
  if (s.note === 'cap') return t('ad.cap');
  return '';
}

export function rewardOffer(id: string, options: readonly OfferOption[], note: string): string {
  const btns = options.map((o) => `<button class="btn offer-btn${o.ad ? ' offer-ad' : ' offer-alt'}${o.cls ? ' ' + o.cls : ''}" data-act="${o.act}"`
    + `${o.enabled ? '' : ' disabled'}>${o.html}</button>`).join('');
  return `<div class="offer" data-offer="${id}" style="--n:${options.length}">${btns}</div>`
    + `<div class="ad-note" data-offer-note="${id}">${note}</div>`;
}
