// Venue Opening (ARCHITECTURE §4.8, T17): the welcome card after OPEN — the new venue's name, colours and menu, what
// carried over (gems, Golden Stars) and the royalty from the venues left. A break; CONTINUE resumes (T24 adds the
// midgame ad there). happytime() is sent by the caller when it opens (AGENTS §5.13). No rewarded offer here.
import { t } from '../data/locales';
import { stationById } from '../data/stations';
import type { VenueDef } from '../data/types';
import { formatCash } from './format';

export class VenueOpening {
  readonly el: HTMLDivElement;
  private card: HTMLDivElement;
  private shown = false;

  constructor(parent: HTMLElement, onContinue: () => void) {
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    this.el.id = 'venue-opening';
    this.card = document.createElement('div');
    this.card.className = 'modal-card venue-opening';
    this.card.setAttribute('role', 'dialog');
    this.el.appendChild(this.card);
    parent.appendChild(this.el);
    this.card.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.vo-continue')) onContinue(); });
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  get open(): boolean { return this.shown; }

  set(def: VenueDef, gems: number, goldenStars: number, royaltyPerSec: number): void {
    const p = def.palette;
    const menu = def.stations.map((s) => `<span class="vo-dish">${t(stationById(s)?.menuKey ?? s)}</span>`).join('');
    this.card.style.setProperty('--vo-accent', p.accent);
    this.card.innerHTML = `<div class="vo-band" style="background: linear-gradient(90deg, ${p.wall}, ${p.accent}, ${p.accent2})"></div>`
      + `<div class="vo-kicker">${t('opening.kicker', { n: def.index })}</div>`
      + `<h2 class="modal-title">${t(def.nameKey)}</h2><div class="vo-menu">${menu}</div>`
      + `<div class="sr-row">${t('opening.kept', { gems, gs: goldenStars })}</div>`
      + (royaltyPerSec > 0 ? `<div class="sr-row vo-royalty">${t('opening.royalty', { v: formatCash(royaltyPerSec) })}</div>` : '')
      + `<button class="btn btn-primary vo-continue" data-i18n="opening.continue">${t('opening.continue')}</button>`;
  }

  show(): void { this.shown = true; this.el.className = 'modal-backdrop'; }
  hide(): void { this.shown = false; this.el.className = 'modal-backdrop hidden'; }
  setMute(): void {}
}
