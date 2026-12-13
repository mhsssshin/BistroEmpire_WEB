// MISSIONS panel (HUD badge button, PRD v1.1 §3.5, T20): today's three missions with CLAIM, the 7-day login
// calendar (rewards are granted when the day rolls) and the 25 achievements. Same look and pause flow as the tabs.
import { t } from '../data/locales';
import type { GoalRow, MissionsModel } from './missionsModel';

export interface MissionsHandlers { onClaim(index: number): void; onClaimAch(id: string): void; onClose(): void }

export class MissionsPanel {
  readonly el: HTMLDivElement;
  private body: HTMLDivElement;
  private gems: HTMLSpanElement;
  private shown = false;
  private lastKey = '';

  constructor(parent: HTMLElement, h: MissionsHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'panel-backdrop hidden';
    this.el.id = 'panel-missions';
    const card = document.createElement('div');
    card.className = 'panel-card';
    card.setAttribute('role', 'dialog');
    card.innerHTML = `<div class="panel-head"><h2 class="panel-title" data-i18n="missions.title">${t('missions.title')}</h2>`
      + '<span class="panel-cash"><span class="hud-icon gem"></span><span class="v"></span></span>'
      + `<button class="modal-x" aria-label="${t('ui.close')}" data-i18n-aria="ui.close">✕</button></div><div class="mis-body"></div>`;
    this.el.appendChild(card);
    parent.appendChild(this.el);
    this.body = card.querySelector('.mis-body') as HTMLDivElement;
    this.gems = card.querySelector('.panel-cash .v') as HTMLSpanElement;
    (card.querySelector('.modal-x') as HTMLButtonElement).addEventListener('click', () => h.onClose());
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) h.onClose(); });
    card.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.body.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button[data-act]') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      if (b.dataset.act === 'claim') h.onClaim(Number(b.dataset.key));
      else if (b.dataset.act === 'claimAch') h.onClaimAch(b.dataset.key ?? '');
    });
  }

  get open(): boolean { return this.shown; }
  show(): void { this.shown = true; this.el.className = 'panel-backdrop'; this.lastKey = ''; }
  hide(): void { this.shown = false; this.el.className = 'panel-backdrop hidden'; }

  update(m: MissionsModel, gems: number): void {
    if (!this.shown) return;
    const key = JSON.stringify([m, gems]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.gems.textContent = String(Math.floor(gems));
    const goal = (r: GoalRow, act: string) => `<div class="upg-row mis-row${r.claimed ? ' claimed' : r.done ? ' done' : ''}" data-key="${r.key}">`
      + `<div class="upg-info"><div class="upg-name">${r.text}</div><div class="upg-ms"><div class="upg-bar"><div style="width:${Math.round(r.frac * 100)}%"></div></div>`
      + `<span>${r.prog}</span></div></div>`
      + (r.claimed ? '<span class="mis-ok">✓</span>'
        : `<button class="btn upg-buy mis-claim" data-act="${act}" data-key="${r.key}"${r.done ? '' : ' disabled'}><span class="m" data-i18n="missions.claim">${t('missions.claim')}</span><span class="c">◆${r.gems}</span></button>`)
      + '</div>';
    this.body.innerHTML = `<h3 class="mis-h" data-i18n="missions.daily">${t('missions.daily')}</h3><div class="upg-list">${m.missions.map((r) => goal(r, 'claim')).join('')}</div>`
      + `<h3 class="mis-h" data-i18n="missions.login">${t('missions.login')}</h3><div class="cal-row">`
      + m.calendar.map((d) => `<div class="cal-day ${d.state}"><div class="cal-n">${t('login.day', { n: d.day })}</div><div class="cal-r">${d.text}</div>`
        + `${d.state === 'past' || d.state === 'today' ? '<div class="cal-ok">✓</div>' : ''}</div>`).join('') + '</div>'
      + `<h3 class="mis-h" data-i18n="missions.achievements">${t('missions.achievements')}</h3><div class="upg-list">${m.achievements.map((r) => goal(r, 'claimAch')).join('')}</div>`;
  }
}
