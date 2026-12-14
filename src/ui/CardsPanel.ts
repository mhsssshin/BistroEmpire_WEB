// CARDS panel (tab 3 / `3`, PRD v1.1 §3.3 G11 + §4.1 #5, T19): the free crate (timer when not ready), the gem crate
// (◆30), the odds as shown in the PRD, and the 12 cards with level, duplicates and MERGE. Opening a crate shows a
// short reveal over the panel (tap or CONTINUE skips it). Same look and pause flow as the other panels. T23: the
// gem crate and the ▶ Ad crate (2 h timer) are one RewardOffer — equal buttons, inline note for timer / unavailable.
import { t } from '../data/locales';
import type { CrateOutcome } from '../app/cardFlow';
import type { OfferState } from '../app/AdFlow';
import { adLabel, offerNote, rewardOffer, type OfferOption } from './AdButtons';
import { CRATE } from '../data/cards';
import type { CardDef } from '../data/types';
import { effectText, type CardsModel } from './cardsModel';

export interface CardsHandlers { onFree(): void; onGem(): void; onAd(): void; onMerge(id: string): void; onClose(): void }

const PORTRAIT: Record<string, string> = {
  shoe: '👟', knife: '🔪', smile: '😊', tray: '🍽️', chef: '👩‍🍳', bowtie: '🤵', megaphone: '📣', ledger: '📒',
  coin: '🪙', 'star-chef': '🌟', owl: '🦉', tophat: '🎩',
};
export const portraitOf = (def: CardDef): string => PORTRAIT[def.portrait] ?? '🂠';

export class CardsPanel {
  readonly el: HTMLDivElement;
  private crates: HTMLDivElement;
  private grid: HTMLDivElement;
  private gems: HTMLSpanElement;
  private reveal: HTMLDivElement;
  private shown = false;
  private lastKey = '';

  constructor(parent: HTMLElement, h: CardsHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'panel-backdrop hidden';
    this.el.id = 'panel-cards';
    const card = document.createElement('div');
    card.className = 'panel-card';
    card.setAttribute('role', 'dialog');
    card.innerHTML = `<div class="panel-head"><h2 class="panel-title" data-i18n="cards.title">${t('cards.title')}</h2>`
      + '<span class="panel-cash"><span class="hud-icon gem"></span><span class="v"></span></span>'
      + `<button class="modal-x" aria-label="${t('ui.close')}" data-i18n-aria="ui.close">✕</button></div>`
      + '<div class="crate-row"></div><div class="card-grid"></div><div class="crate-reveal hidden"></div>';
    this.el.appendChild(card);
    parent.appendChild(this.el);
    this.crates = card.querySelector('.crate-row') as HTMLDivElement;
    this.grid = card.querySelector('.card-grid') as HTMLDivElement;
    this.gems = card.querySelector('.panel-cash .v') as HTMLSpanElement;
    this.reveal = card.querySelector('.crate-reveal') as HTMLDivElement;
    (card.querySelector('.modal-x') as HTMLButtonElement).addEventListener('click', () => h.onClose());
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) h.onClose(); });
    card.addEventListener('pointerdown', (e) => e.stopPropagation());
    card.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button[data-act]') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      if (b.dataset.act === 'free') h.onFree();
      else if (b.dataset.act === 'gem') h.onGem();
      else if (b.dataset.act === 'crate-ad') h.onAd();
      else if (b.dataset.act === 'merge') h.onMerge(b.dataset.card ?? '');
    });
    this.reveal.addEventListener('click', () => this.hideReveal());   // short and skippable
  }

  get open(): boolean { return this.shown; }
  get revealing(): boolean { return !this.reveal.classList.contains('hidden'); }
  show(): void { this.shown = true; this.el.className = 'panel-backdrop'; this.lastKey = ''; }
  hide(): void { this.shown = false; this.el.className = 'panel-backdrop hidden'; this.hideReveal(); }
  hideReveal(): void { this.reveal.className = 'crate-reveal hidden'; this.reveal.innerHTML = ''; }

  showReveal(o: CrateOutcome): void {
    const d = o.card, r = o.result;
    const need = CRATE.mergeCost[o.level - 1];
    const line = r.kind === 'new' ? t('cards.new') : r.kind === 'gems' ? t('cards.gems', { n: r.gems })
      : need !== undefined ? t('cards.dupe', { n: o.dupes, need }) : t('cards.dupeMax');
    this.reveal.className = `crate-reveal rar-${d.rarity}`;
    this.reveal.innerHTML = `<div class="reveal-card card-tile rar-${d.rarity}"><div class="card-rar">${t(`rarity.${d.rarity}`)}</div>`
      + `<div class="card-pic">${portraitOf(d)}</div><div class="card-name">${t(d.nameKey)}</div>`
      + `<div class="card-eff">${effectText(d, o.level)}</div></div><div class="reveal-line">${line}</div>`
      + `<button class="btn btn-primary reveal-ok" data-i18n="cards.continue">${t('cards.continue')}</button>`;
  }

  update(m: CardsModel, gems: number, ad: OfferState): void {
    if (!this.shown) return;
    const note = ad.visible ? offerNote(ad) : '';
    const key = JSON.stringify([m.rows.map((r) => [r.level, r.dupes, r.canMerge]), m.free, m.gem, gems, ad.visible, ad.enabled, note]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.gems.textContent = String(Math.floor(gems));
    const opts: OfferOption[] = [];
    if (ad.visible) opts.push({ act: 'crate-ad', ad: true, cls: 'crate-ad', enabled: ad.enabled, html: adLabel(`📦 ${t('cards.gem')}`) });
    opts.push({ act: 'gem', cls: 'crate-gem', enabled: m.gem.ok, html: `📦 ${t('cards.gem')} ◆${m.gem.cost}` });
    this.crates.innerHTML = `<button class="btn crate-btn crate-free" data-act="free"${m.free.ready ? '' : ' disabled'}>`
      + `<span class="crate-ic">📦</span><span>${m.free.ready ? t('cards.free') : t('cards.freeIn', { v: m.free.left })}</span></button>`
      + `<div class="crate-offer">${rewardOffer('crate', opts, note)}</div>`
      + `<div class="crate-odds">${m.odds}</div>`;
    this.grid.innerHTML = '';
    for (const r of m.rows) {
      const tile = document.createElement('div');
      tile.className = `card-tile rar-${r.def.rarity}${r.level ? '' : ' unowned'}`;
      tile.dataset.card = r.def.id;
      // long-press / hover (T27): the full name and effect, which the tile may wrap or clip on small screens
      const stars = r.level ? '★'.repeat(r.level) + '☆'.repeat(CRATE.maxLevel - r.level) : '';
      const prog = !r.level ? t('cards.notFound') : r.need === null ? t('cards.max') : t('cards.dupes', { n: r.dupes, need: r.need });
      tile.innerHTML = `<div class="card-rar">${t(`rarity.${r.def.rarity}`)}</div><div class="card-pic">${portraitOf(r.def)}</div>`
        + `<div class="card-name">${t(r.def.nameKey)}</div><div class="card-lv">${stars}</div>`
        + `<div class="card-eff">${r.effect}</div><div class="card-prog">${prog}</div>`
        + (r.canMerge ? `<button class="btn btn-primary card-merge" data-act="merge" data-card="${r.def.id}" data-i18n="cards.merge">${t('cards.merge')}</button>` : '');
      tile.dataset.tip = `${t(r.def.nameKey)}: ${r.effect} · ${prog}`;
      this.grid.appendChild(tile);
    }
  }
}
