// UPGRADES panel (tab 1 / `U`, PRD v1.1 §3.3 + §6): one row per station of the venue with level, price now → next,
// ×1 / ×10 / MAX buttons and the milestone bar. DOM only; opening/closing (game pause, gameplayStop/Start) is done by
// app/PauseController. Rows are rebuilt only when what they show changes.
import { t } from '../data/locales';
import type { BuyMode } from '../sim/systems/Upgrades';
import { drawMenuIcon } from './agentArt';
import { formatCash } from './format';
import type { StationRow } from './upgradesModel';

export interface UpgradesHandlers { onBuy(station: string, mode: BuyMode): void; onClose(): void }

const MODES: BuyMode[] = ['x1', 'x10', 'max'];

export class UpgradesPanel {
  readonly el: HTMLDivElement;
  private list: HTMLDivElement;
  private cash: HTMLSpanElement;
  private shown = false;
  private lastKey = '';

  constructor(parent: HTMLElement, h: UpgradesHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'panel-backdrop hidden';
    this.el.id = 'panel-upgrades';
    const card = document.createElement('div');
    card.className = 'panel-card';
    card.setAttribute('role', 'dialog');
    card.innerHTML = `<div class="panel-head"><h2 class="panel-title">${t('upg.title')}</h2>`
      + '<span class="panel-cash"><span class="hud-icon coin"></span><span class="v"></span></span>'
      + `<button class="modal-x" aria-label="${t('ui.close')}">✕</button></div><div class="upg-list"></div>`;
    this.el.appendChild(card);
    parent.appendChild(this.el);
    this.list = card.querySelector('.upg-list') as HTMLDivElement;
    this.cash = card.querySelector('.panel-cash .v') as HTMLSpanElement;
    (card.querySelector('.modal-x') as HTMLButtonElement).addEventListener('click', () => h.onClose());
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) h.onClose(); });
    card.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.list.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button[data-mode]') as HTMLButtonElement | null;
      if (b && !b.disabled && b.dataset.station && b.dataset.mode) h.onBuy(b.dataset.station, b.dataset.mode as BuyMode);
    });
  }

  get open(): boolean { return this.shown; }
  show(): void { this.shown = true; this.el.className = 'panel-backdrop'; this.lastKey = ''; }
  hide(): void { this.shown = false; this.el.className = 'panel-backdrop hidden'; }
  /** PauseView compatibility (the panel has no mute control). */
  setMute(): void {}

  update(rows: readonly StationRow[], cash: number): void {
    if (!this.shown) return;
    const key = JSON.stringify([rows, cash]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.cash.textContent = formatCash(cash);
    this.list.innerHTML = '';
    for (const r of rows) this.list.appendChild(this.row(r));
  }

  private row(r: StationRow): HTMLDivElement {
    const row = document.createElement('div');
    row.className = r.locked ? 'upg-row locked' : 'upg-row';
    row.dataset.station = r.id;
    const icon = document.createElement('canvas');
    icon.className = 'upg-icon';
    icon.width = 64; icon.height = 64;
    const c = icon.getContext('2d');
    if (c) { c.scale(2.2, 2.2); drawMenuIcon(c, r.icon, 14.5, 14.5); }
    row.appendChild(icon);
    const info = document.createElement('div');
    info.className = 'upg-info';
    const name = `<div class="upg-name">${t(r.nameKey)} ${r.locked ? '' : `<span class="upg-lv">${t('upg.level', { n: r.level })}</span>`}`
      + `${r.tier > 0 ? `<span class="upg-tier t${r.tier}">${'★'.repeat(r.tier)}</span>` : ''}</div>`;
    if (r.locked) {
      info.innerHTML = name + `<div class="upg-sub">${r.unlockPad ? t('upg.unlockPad', { price: formatCash(r.unlockPad.cost) }) : t('upg.locked')}</div>`;
      row.appendChild(info);
      return row;
    }
    const price = r.nextPrice === null ? t('upg.priceMax', { price: formatCash(r.price) })
      : t('upg.price', { now: formatCash(r.price), next: formatCash(r.nextPrice) });
    const ms = r.milestone
      ? `<div class="upg-ms"><div class="upg-bar"><div style="width:${(r.milestone.frac * 100).toFixed(1)}%"></div></div>`
        + `<span>${t('upg.milestone', { lv: r.milestone.at })}</span></div>`
      : `<div class="upg-ms"><span>${t('upg.allMilestones')}</span></div>`;
    info.innerHTML = name + `<div class="upg-sub">${price}</div>` + ms;
    row.appendChild(info);
    const btns = document.createElement('div');
    btns.className = 'upg-btns';
    for (const m of MODES) {
      const plan = r.buy[m];
      const b = document.createElement('button');
      b.className = 'btn upg-buy';
      b.dataset.station = r.id; b.dataset.mode = m;
      const label = m === 'max' ? (plan.count > 0 ? t('upg.max', { n: plan.count }) : t('upg.maxed')) : m === 'x10' ? t('upg.x10', { n: plan.wanted }) : t('upg.x1');
      const cost = plan.count > 0 || m !== 'max' ? formatCash(plan.cost) : '—';
      b.innerHTML = `<span class="m">${label}</span><span class="c">${r.level >= r.maxLevel ? t('upg.maxed') : cost}</span>`;
      b.disabled = plan.count <= 0;
      btns.appendChild(b);
    }
    row.appendChild(btns);
    return row;
  }
}

/** Bottom tab bar (PRD §6). Tabs join with their cards: UPGRADES now; STAFF T11, CARDS T19, BOOST T23, VENUES T17. */
export class TabBar {
  readonly el: HTMLDivElement;
  constructor(parent: HTMLElement, onUpgrades: () => void) {
    this.el = document.createElement('div');
    this.el.className = 'tabbar';
    const b = document.createElement('button');
    b.className = 'tab tab-upgrades';
    b.innerHTML = `<span class="tab-ic">⬆</span><span>${t('tab.upgrades')}</span>`;
    b.addEventListener('click', onUpgrades);
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.appendChild(b);
    parent.appendChild(this.el);
  }
  setAffordable(n: number): void { this.el.classList.toggle('has-buy', n > 0); }
}
