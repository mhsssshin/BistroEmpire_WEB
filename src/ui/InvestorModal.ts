// Cash Investor modal (PRD v1.1 §4.1 #2, OPEN Q3 default: HUD badge → paused modal, T23). Three equal buttons in
// one RewardOffer: ▶ Ad · +$X, ◆20 · +$X and No thanks (same size, font and colour, all shown at once; AGENTS §5.4).
// A break while open (controller in main.ts). Ads unavailable / an ad error → the Ad button off with the inline note.
import type { OfferState } from '../app/AdFlow';
import { t } from '../data/locales';
import { adLabel, offerNote, rewardOffer } from './AdButtons';
import { formatCash } from './format';

export interface InvestorView { amount: number; gemCost: number; gems: number; ad: OfferState }
export interface InvestorHandlers { onAd(): void; onGems(): void; onNo(): void }

export class InvestorModal {
  readonly el: HTMLDivElement;
  private card: HTMLDivElement;
  private shown = false;
  private lastKey = '';

  constructor(parent: HTMLElement, h: InvestorHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    this.el.id = 'investor-modal';
    this.card = document.createElement('div');
    this.card.className = 'modal-card investor-card';
    this.card.setAttribute('role', 'dialog');
    this.el.appendChild(this.card);
    parent.appendChild(this.el);
    this.card.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button[data-act]') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      if (b.dataset.act === 'inv-ad') h.onAd(); else if (b.dataset.act === 'inv-gems') h.onGems(); else if (b.dataset.act === 'inv-no') h.onNo();
    });
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  get open(): boolean { return this.shown; }

  /** Re-rendered only when what it shows changed (a click must not land on a replaced button). */
  set(v: InvestorView): void {
    const cash = formatCash(v.amount);
    const key = JSON.stringify([cash, v.gems >= v.gemCost, v.ad.enabled, v.ad.note]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.card.innerHTML = `<h2 class="modal-title">💼 ${t('investor.title')}</h2>`
      + `<div class="sr-row">${t('investor.desc', { v: cash })}</div>`
      + `<div class="off-amount"><span class="hud-icon coin"></span>${cash}</div>`
      + rewardOffer('investor', [
        { act: 'inv-ad', ad: true, cls: 'inv-ad', enabled: v.ad.enabled, html: adLabel(`+${cash}`) },
        { act: 'inv-gems', cls: 'inv-gems', enabled: v.gems >= v.gemCost, html: `◆${v.gemCost} · +${cash}` },
        { act: 'inv-no', cls: 'inv-no', enabled: true, html: t('investor.no') },
      ], offerNote(v.ad));
  }

  show(): void { this.lastKey = ''; this.shown = true; this.el.className = 'modal-backdrop'; }
  hide(): void { this.shown = false; this.el.className = 'modal-backdrop hidden'; }
  setMute(): void {}
}
