// VENUES panel (tab 5 / `5`, PRD v1.1 §3.2 + §6, T17): the five venues with stars and status. The next venue shows
// its fee and OPEN (five stars + fee); past venues can be visited view-only; locked venues show a preview (palette,
// menu). Same look and pause flow as the other panels.
import { t } from '../data/locales';
import { stationById } from '../data/stations';
import type { VenueId } from '../data/types';
import type { VenueRow } from '../app/venueFlow';
import { formatCash } from './format';

export interface VenuesHandlers { onOpen(): void; onVisit(id: VenueId): void; onReturn(): void; onClose(): void }

export class VenuesPanel {
  readonly el: HTMLDivElement;
  private list: HTMLDivElement;
  private cash: HTMLSpanElement;
  private shown = false;
  private lastKey = '';

  constructor(parent: HTMLElement, h: VenuesHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'panel-backdrop hidden';
    this.el.id = 'panel-venues';
    const card = document.createElement('div');
    card.className = 'panel-card';
    card.setAttribute('role', 'dialog');
    card.innerHTML = `<div class="panel-head"><h2 class="panel-title" data-i18n="venues.title">${t('venues.title')}</h2>`
      + '<span class="panel-cash"><span class="hud-icon coin"></span><span class="v"></span></span>'
      + `<button class="modal-x" aria-label="${t('ui.close')}" data-i18n-aria="ui.close">✕</button></div><div class="upg-list"></div>`;
    this.el.appendChild(card);
    parent.appendChild(this.el);
    this.list = card.querySelector('.upg-list') as HTMLDivElement;
    this.cash = card.querySelector('.panel-cash .v') as HTMLSpanElement;
    (card.querySelector('.modal-x') as HTMLButtonElement).addEventListener('click', () => h.onClose());
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) h.onClose(); });
    card.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.list.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button[data-act]') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      if (b.dataset.act === 'open') h.onOpen();
      else if (b.dataset.act === 'visit') h.onVisit(b.dataset.venue as VenueId);
      else if (b.dataset.act === 'return') h.onReturn();
    });
  }

  get open(): boolean { return this.shown; }
  show(): void { this.shown = true; this.el.className = 'panel-backdrop'; this.lastKey = ''; }
  hide(): void { this.shown = false; this.el.className = 'panel-backdrop hidden'; }

  update(rows: readonly VenueRow[], cash: number): void {
    if (!this.shown) return;
    const key = JSON.stringify([rows.map((r) => [r.def.id, r.status, r.stars, r.shown, r.open]), cash]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.cash.textContent = formatCash(cash);
    this.list.innerHTML = '';
    rows.forEach((r, i) => this.list.appendChild(this.row(r, rows[i - 1])));
  }

  private row(r: VenueRow, prev: VenueRow | undefined): HTMLDivElement {
    const d = r.def, p = d.palette;
    const row = document.createElement('div');
    row.className = `upg-row venue-row ${r.status}${r.shown ? ' shown' : ''}`;
    row.dataset.venue = d.id;
    const sw = document.createElement('div');
    sw.className = 'venue-swatch';
    sw.style.background = `linear-gradient(135deg, ${p.wall} 0 45%, ${p.floor} 45% 75%, ${p.accent} 75%)`;
    sw.textContent = String(d.index);
    row.appendChild(sw);
    const menu = d.stations.map((s) => t(stationById(s)?.menuKey ?? s)).join(' · ');
    let sub = menu;
    if (r.status === 'next' && r.open) {
      sub = r.open.needStars ? t('venues.needStars') : r.open.needCash ? t('venues.needCash', { v: formatCash(r.open.fee) }) : menu;
    } else if (r.status === 'locked') sub = `${t('venues.locked', { name: t(prev?.def.nameKey ?? '') })} · ${menu}`;
    const stars = '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars);
    const info = document.createElement('div');
    info.className = 'upg-info';
    info.innerHTML = `<div class="upg-name">${t(d.nameKey)} <span class="upg-tier">${r.status === 'locked' ? '' : stars}</span>`
      + `<span class="upg-lv">×${d.priceMult}</span></div><div class="upg-sub">${sub}</div>`;
    row.appendChild(info);
    const b = document.createElement('button');
    b.className = 'btn upg-buy venue-btn';
    b.dataset.venue = d.id;
    if (r.status === 'current') {
      b.dataset.act = r.shown ? '' : 'return';
      b.innerHTML = `<span class="c">${t(r.shown ? 'venues.here' : 'venues.return')}</span>`;
      b.disabled = r.shown;
    } else if (r.status === 'past') {
      b.dataset.act = 'visit';
      b.innerHTML = `<span class="c">${t(r.shown ? 'venues.visiting' : 'venues.visit')}</span>`;
      b.disabled = r.shown;
    } else if (r.status === 'next') {
      b.dataset.act = 'open';
      b.innerHTML = `<span class="m" data-i18n="venues.open">${t('venues.open')}</span><span class="c">${formatCash(d.franchiseFee)}</span>`;
      b.disabled = !r.open?.ok;
    } else {
      b.innerHTML = '<span class="c">🔒</span>';
      b.disabled = true;
    }
    row.appendChild(b);
    return row;
  }
}
