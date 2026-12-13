// HUD additions (T20): the MISSIONS button with a badge counting rewards ready to claim, and a boost timer pill
// beside $/s while the 2× boost runs.
import { t } from '../data/locales';
import { formatDuration } from './format';

export class HudExtras {
  private btn: HTMLButtonElement;
  private badge: HTMLSpanElement;
  private boost: HTMLSpanElement;
  private last = '';

  constructor(hud: HTMLElement, onMissions: () => void) {
    const right = hud.querySelector('.hud-right') as HTMLElement;
    this.btn = document.createElement('button');
    this.btn.className = 'hud-btn hud-missions';
    this.btn.setAttribute('aria-label', t('missions.title'));
    this.btn.innerHTML = '<span class="mis-ic">📋</span><span class="hud-badge hidden"></span>';
    this.badge = this.btn.querySelector('.hud-badge') as HTMLSpanElement;
    this.btn.addEventListener('click', onMissions);
    this.btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    right.insertBefore(this.btn, right.firstChild);
    this.boost = document.createElement('span');
    this.boost.className = 'hud-pill hud-boost hidden';
    (hud.querySelector('.hud-row') as HTMLElement).appendChild(this.boost);
  }

  update(claimable: number, boostSec: number): void {
    const key = `${claimable}|${Math.ceil(boostSec)}`;
    if (key === this.last) return;
    this.last = key;
    this.badge.textContent = String(claimable);
    this.badge.className = `hud-badge${claimable > 0 ? '' : ' hidden'}`;
    this.boost.textContent = boostSec > 0 ? `⚡2× ${formatDuration(Math.ceil(boostSec))}` : '';
    this.boost.className = `hud-pill hud-boost${boostSec > 0 ? '' : ' hidden'}`;
  }
}
