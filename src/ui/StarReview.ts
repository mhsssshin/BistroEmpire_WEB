// Star Review (PRD v1.1 §4.2, T16): the results card for stars 2–5 — time taken, income, Golden Stars, next goal,
// CONTINUE. It is a break (gameplayStop through the controller in main.ts); T24 adds the midgame ad on CONTINUE.
// No rewarded offer here (AGENTS §5.4). Closed only with CONTINUE (no Escape, no backdrop click: it is a results
// screen, not a menu). Star 1 is a toast instead (StarToast), which never pauses.
import { t } from '../data/locales';
import type { StarReviewModel } from './starsModel';

export class StarReview {
  readonly el: HTMLDivElement;
  private card: HTMLDivElement;
  private shown = false;

  constructor(parent: HTMLElement, onContinue: () => void) {
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    this.el.id = 'star-review';
    this.card = document.createElement('div');
    this.card.className = 'modal-card star-review';
    this.card.setAttribute('role', 'dialog');
    this.el.appendChild(this.card);
    parent.appendChild(this.el);
    this.card.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.star-continue')) onContinue();
    });
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  get open(): boolean { return this.shown; }

  set(m: StarReviewModel): void {
    let stars = '';
    for (let i = 1; i <= 5; i++) stars += `<span class="${i <= m.star ? 'star on' : 'star'}${i === m.star ? ' new' : ''}">★</span>`;
    this.card.innerHTML = `<div class="sr-stars" aria-label="${t('hud.stars', { n: m.star })}">${stars}</div>`
      + `<h2 class="modal-title">${t('star.review.title', { n: m.star })}</h2>`
      + `<div class="sr-row sr-time">${m.timeText}</div><div class="sr-row sr-income">${m.incomeText}</div>`
      + `<div class="sr-row sr-golden">${m.goldenText}</div><div class="sr-row sr-next">${m.nextText}</div>`
      + `<button class="btn btn-primary star-continue" data-i18n="star.review.continue">${t('star.review.continue')}</button>`;
  }

  show(): void { this.shown = true; this.el.className = 'modal-backdrop'; }
  hide(): void { this.shown = false; this.el.className = 'modal-backdrop hidden'; }
  setMute(): void {}
}

/** Star 1 (and any star while a review cannot open): a short non-blocking toast under the HUD goal lines. */
export class StarToast {
  readonly el: HTMLDivElement;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement, id = 'star-toast') {
    this.el = document.createElement('div');
    this.el.className = 'star-toast hidden';
    this.el.id = id;
    parent.appendChild(this.el);
  }

  /** A toast is on screen: lower-priority messages (the login gift) wait for it instead of replacing it. */
  get busy(): boolean { return this.timer !== null; }

  show(text: string, ms = 3000): void {
    this.el.textContent = text;
    this.el.className = 'star-toast';
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.el.className = 'star-toast hidden'; this.timer = null; }, ms);   // DOM cleanup only
  }
}
