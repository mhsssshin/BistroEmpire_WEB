// BOOST tab (key 4, PRD v1.1 §4.1 #1 + §3.1, T20): the 2× Profit & Speed Boost for 15◆ (+5 min, cap 15 min, a new
// grant only while ≤ 10 min remain — the timer is shown when it is not allowed) and the Michelin upgrades (+10% all
// profit per level, 5 levels). The rewarded "Ad · +5 min" button joins beside the gem button in T23, same size.
import { t } from '../data/locales';
import { formatDuration } from './format';

export interface BoostView { remainingSec: number; canGrant: boolean; gemCost: number; michelin: number; michelinMax: number;
  michelinCost: number | null; gems: number }
export interface BoostHandlers { onBoost(): void; onMichelin(): void; onClose(): void }

export class BoostPanel {
  readonly el: HTMLDivElement;
  private body: HTMLDivElement;
  private gems: HTMLSpanElement;
  private shown = false;
  private lastKey = '';

  constructor(parent: HTMLElement, h: BoostHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'panel-backdrop hidden';
    this.el.id = 'panel-boost';
    const card = document.createElement('div');
    card.className = 'panel-card';
    card.setAttribute('role', 'dialog');
    card.innerHTML = `<div class="panel-head"><h2 class="panel-title" data-i18n="boost.title">${t('boost.title')}</h2>`
      + '<span class="panel-cash"><span class="hud-icon gem"></span><span class="v"></span></span>'
      + `<button class="modal-x" aria-label="${t('ui.close')}" data-i18n-aria="ui.close">✕</button></div><div class="upg-list"></div>`;
    this.el.appendChild(card);
    parent.appendChild(this.el);
    this.body = card.querySelector('.upg-list') as HTMLDivElement;
    this.gems = card.querySelector('.panel-cash .v') as HTMLSpanElement;
    (card.querySelector('.modal-x') as HTMLButtonElement).addEventListener('click', () => h.onClose());
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) h.onClose(); });
    card.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.body.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button[data-act]') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      if (b.dataset.act === 'boost') h.onBoost(); else if (b.dataset.act === 'michelin') h.onMichelin();
    });
  }

  get open(): boolean { return this.shown; }
  show(): void { this.shown = true; this.el.className = 'panel-backdrop'; this.lastKey = ''; }
  hide(): void { this.shown = false; this.el.className = 'panel-backdrop hidden'; }

  update(v: BoostView): void {
    if (!this.shown) return;
    const key = JSON.stringify(v);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.gems.textContent = String(Math.floor(v.gems));
    const status = v.remainingSec > 0 ? t('boost.active', { v: formatDuration(v.remainingSec) }) : t('boost.none');
    const note = v.canGrant ? t('boost.desc') : t('boost.wait');
    const mStars = '★'.repeat(v.michelin) + '☆'.repeat(v.michelinMax - v.michelin);
    this.body.innerHTML = `<div class="upg-row boost-row"><div class="upg-icon boost-ic">⚡</div><div class="upg-info">`
      + `<div class="upg-name">${t('boost.name')} <span class="upg-lv boost-status">${status}</span></div><div class="upg-sub">${note}</div></div>`
      + `<button class="btn upg-buy boost-gem" data-act="boost"${v.canGrant && v.gems >= v.gemCost ? '' : ' disabled'}>`
      + `<span class="m" data-i18n="boost.plus">${t('boost.plus')}</span><span class="c">◆${v.gemCost}</span></button></div>`
      + `<div class="upg-row michelin-row"><div class="upg-icon boost-ic">🏅</div><div class="upg-info">`
      + `<div class="upg-name">${t('michelin.name')} <span class="upg-tier">${mStars}</span></div>`
      + `<div class="upg-sub">${t('michelin.desc', { n: v.michelin * 10 })}</div></div>`
      + (v.michelinCost === null ? `<button class="btn upg-buy michelin-buy" disabled><span class="c" data-i18n="cards.max">${t('cards.max')}</span></button>`
        : `<button class="btn upg-buy michelin-buy" data-act="michelin"${v.gems >= v.michelinCost ? '' : ' disabled'}>`
        + `<span class="m">+10%</span><span class="c">◆${v.michelinCost}</span></button>`)
      + '</div>';
  }
}
