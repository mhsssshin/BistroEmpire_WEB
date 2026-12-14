// BOOST tab (key 4, PRD v1.1 §4.1 #1 + #4 + §3.1, T20/T23): the 2× Profit & Speed Boost — ▶ Ad · +5 min beside
// ◆15 · +5 min, one RewardOffer (equal buttons; a new grant only while ≤ 10 min remain, the timer is shown when
// not allowed); the SHOP section with Daily Free Gems (▶ Ad · +25◆, n/5 today; the alternative is the missions
// list) and the Michelin upgrades (+10% all profit per level, 5 levels). Before the offers are allowed (first
// session's tutorial) only the gem button shows.
import { t } from '../data/locales';
import type { OfferState } from '../app/AdFlow';
import { adLabel, offerNote, rewardOffer, type OfferOption } from './AdButtons';
import { formatDuration } from './format';

export interface BoostView { remainingSec: number; canGrant: boolean; gemCost: number; michelin: number; michelinMax: number;
  michelinCost: number | null; gems: number; adBoost: OfferState; adGems: OfferState; gemsAmount: number }
export interface BoostHandlers { onBoost(): void; onBoostAd(): void; onGemsAd(): void; onMissions(): void; onMichelin(): void; onClose(): void }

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
      const act = b.dataset.act;
      if (act === 'boost') h.onBoost(); else if (act === 'boost-ad') h.onBoostAd(); else if (act === 'gems-ad') h.onGemsAd();
      else if (act === 'missions') h.onMissions(); else if (act === 'michelin') h.onMichelin();
    });
  }

  get open(): boolean { return this.shown; }
  show(): void { this.shown = true; this.el.className = 'panel-backdrop'; this.lastKey = ''; }
  hide(): void { this.shown = false; this.el.className = 'panel-backdrop hidden'; }
  /** While an ad request is open every button waits (one ad per reward). */
  setBusy(busy: boolean): void { for (const b of this.body.querySelectorAll('button')) (b as HTMLButtonElement).disabled = busy; if (!busy) this.lastKey = ''; }

  update(v: BoostView): void {
    if (!this.shown) return;
    const key = JSON.stringify(v);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.gems.textContent = String(Math.floor(v.gems));
    const status = v.remainingSec > 0 ? t('boost.active', { v: formatDuration(v.remainingSec) }) : t('boost.none');
    const note = v.canGrant ? t('boost.desc') : t('boost.wait');
    const boostOpts: OfferOption[] = [];
    if (v.adBoost.visible) boostOpts.push({ act: 'boost-ad', ad: true, enabled: v.adBoost.enabled, html: adLabel(t('boost.plus')) });
    boostOpts.push({ act: 'boost', enabled: v.canGrant && v.gems >= v.gemCost, html: `◆${v.gemCost} · ${t('boost.plus')}` });
    const mStars = '★'.repeat(v.michelin) + '☆'.repeat(v.michelinMax - v.michelin);
    let html = `<div class="shop-block boost-row"><div class="upg-name">⚡ ${t('boost.name')} <span class="upg-lv boost-status">${status}</span></div>`
      + `<div class="upg-sub">${note}</div>${rewardOffer('boost', boostOpts, v.adBoost.visible ? offerNote(v.adBoost) : '')}</div>`;
    if (v.adGems.visible) {
      html += `<div class="shop-block gems-row"><div class="shop-title">${t('shop.title')} · ${t('shop.gems')}</div>`
        + `<div class="upg-sub">${t('shop.gemsDesc', { n: v.gemsAmount, u: v.adGems.used, c: v.adGems.cap })}</div>`
        + rewardOffer('gems', [
          { act: 'gems-ad', ad: true, enabled: v.adGems.enabled, html: adLabel(`+${v.gemsAmount}◆ (${v.adGems.used}/${v.adGems.cap})`) },
          { act: 'missions', enabled: true, html: `📋 ${t('shop.missions')}` },
        ], offerNote(v.adGems)) + '</div>';
    }
    html += `<div class="upg-row michelin-row"><div class="upg-icon boost-ic">🏅</div><div class="upg-info">`
      + `<div class="upg-name">${t('michelin.name')} <span class="upg-tier">${mStars}</span></div>`
      + `<div class="upg-sub">${t('michelin.desc', { n: v.michelin * 10 })}</div></div>`
      + (v.michelinCost === null ? `<button class="btn upg-buy michelin-buy" disabled><span class="c" data-i18n="cards.max">${t('cards.max')}</span></button>`
        : `<button class="btn upg-buy michelin-buy" data-act="michelin"${v.gems >= v.michelinCost ? '' : ' disabled'}>`
        + `<span class="m">+10%</span><span class="c">◆${v.michelinCost}</span></button>`)
      + '</div>';
    this.body.innerHTML = html;
  }
}
