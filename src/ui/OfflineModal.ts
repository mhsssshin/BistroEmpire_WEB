// Offline return modal (PRD v1.1 §3.4, AGENTS §5.4, T18): away time, what the staff earned, "N upgrades ready", and
// two equal buttons — CLAIM 1× and ▶ Ad · CLAIM 2× (same size, font, contrast, both clickable at once; the Offline 2×
// offer is allowed before the tutorial ends). Ads unavailable → the Ad button is disabled with an inline note, no
// popup. Closed only by claiming. A break while open (controller in main.ts).
import { t } from '../data/locales';
import { adLabel, rewardOffer } from './AdButtons';
import { formatCash } from './format';

export interface OfflineView { awayText: string; capped: boolean; capHours: number; amount: number; ready: number; adOk: boolean }
export interface OfflineHandlers { onClaim(): void; onClaim2x(): void }

export class OfflineModal {
  readonly el: HTMLDivElement;
  private card: HTMLDivElement;
  private shown = false;

  constructor(parent: HTMLElement, h: OfflineHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    this.el.id = 'offline-modal';
    this.card = document.createElement('div');
    this.card.className = 'modal-card offline-card';
    this.card.setAttribute('role', 'dialog');
    this.el.appendChild(this.card);
    parent.appendChild(this.el);
    this.card.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      if (b.classList.contains('off-claim')) h.onClaim();
      else if (b.classList.contains('off-ad')) h.onClaim2x();
    });
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  get open(): boolean { return this.shown; }

  set(v: OfflineView): void {
    this.card.innerHTML = `<h2 class="modal-title" data-i18n="offline.title">${t('offline.title')}</h2>`
      + `<div class="sr-row">${t(v.capped ? 'offline.awayCapped' : 'offline.away', { v: v.awayText, h: v.capHours })}</div>`
      + `<div class="off-amount"><span class="hud-icon coin"></span>${formatCash(v.amount)}</div>`
      + (v.ready > 0 ? `<div class="sr-row off-ready">${t('offline.ready', { n: v.ready })}</div>` : '')
      + rewardOffer('offline', [
        { act: 'claim', cls: 'off-btn off-claim', enabled: true, html: t('offline.claim') },
        { act: 'claim2x', cls: 'off-btn off-ad', ad: true, enabled: v.adOk, html: adLabel(`2× +${formatCash(v.amount * 2)}`) },
      ], v.adOk ? '' : t('ad.unavailable'));
  }

  /** While an ad runs both buttons wait; after an error the Ad button stays off with the inline note. */
  setBusy(busy: boolean): void { for (const b of this.card.querySelectorAll('button')) (b as HTMLButtonElement).disabled = busy; }
  adUnavailable(): void {
    (this.card.querySelector('.off-claim') as HTMLButtonElement).disabled = false;
    (this.card.querySelector('.off-ad') as HTMLButtonElement).disabled = true;
    (this.card.querySelector('.ad-note') as HTMLDivElement).textContent = t('ad.unavailable');
  }

  show(): void { this.shown = true; this.el.className = 'modal-backdrop'; }
  hide(): void { this.shown = false; this.el.className = 'modal-backdrop hidden'; }
  setMute(): void {}
}
