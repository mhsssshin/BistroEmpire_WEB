// HUD additions (T20): the MISSIONS button with a badge counting rewards ready to claim, and a boost timer pill
// beside $/s while the 2× boost runs. T23: the Cash Investor badge (💼, no video icon — it is not an ad button, PRD
// v1.1 §4.3 #3) shown only when the investor is ready; no countdown (hidden during the cooldown).
import { tAria } from './i18nDom';
import { formatDuration } from './format';
import { ICONS } from './icons';

export class HudExtras {
  private btn: HTMLButtonElement;
  private badge: HTMLSpanElement;
  private boost: HTMLSpanElement;
  private investor: HTMLButtonElement;
  private last = '';

  constructor(hud: HTMLElement, onMissions: () => void, onInvestor: () => void) {
    const right = hud.querySelector('.hud-right') as HTMLElement;
    this.investor = document.createElement('button');
    this.investor.className = 'hud-btn hud-investor hidden';
    this.investor.id = 'hud-investor';
    tAria(this.investor, 'investor.badge');
    this.investor.innerHTML = ICONS.investor;
    this.investor.addEventListener('click', onInvestor);
    this.investor.addEventListener('pointerdown', (e) => e.stopPropagation());
    right.insertBefore(this.investor, right.firstChild);
    this.btn = document.createElement('button');
    this.btn.className = 'hud-btn hud-missions';
    tAria(this.btn, 'missions.title');
    this.btn.innerHTML = `<span class="mis-ic">${ICONS.missions}</span><span class="hud-badge hidden"></span>`;
    this.badge = this.btn.querySelector('.hud-badge') as HTMLSpanElement;
    this.btn.addEventListener('click', onMissions);
    this.btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    right.insertBefore(this.btn, right.firstChild);
    this.boost = document.createElement('span');
    this.boost.className = 'hud-pill hud-boost hidden';
    (hud.querySelector('.hud-row') as HTMLElement).appendChild(this.boost);
  }

  update(claimable: number, boostSec: number, investor: boolean): void {
    const key = `${claimable}|${Math.ceil(boostSec)}|${investor}`;
    if (key === this.last) return;
    this.last = key;
    this.badge.textContent = String(claimable);
    this.badge.className = `hud-badge${claimable > 0 ? '' : ' hidden'}`;
    this.boost.textContent = boostSec > 0 ? `⚡2× ${formatDuration(Math.ceil(boostSec))}` : '';
    this.boost.className = `hud-pill hud-boost${boostSec > 0 ? '' : ' hidden'}`;
    this.investor.className = `hud-btn hud-investor${investor ? '' : ' hidden'}`;
  }
}
