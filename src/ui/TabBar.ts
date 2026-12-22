// Bottom dock (PRD §6, v1.1 UI overhaul): five chunky icon buttons with a label — UPGRADES, STAFF, CARDS, BOOST,
// VENUES (keys 1–5 / U). The dock stays out of the way during the first-session tutorial (one instruction at a time;
// opening a panel there would skip the tutorial) and slides in when it ends; buttons the player has not used yet bob
// once. A red "!" badge marks a tab with something affordable; an orange pulsing ring marks the tab that fixes the
// Bottleneck Hint (T12).
import { t } from '../data/locales';
import { ICONS, type IconId } from './icons';

/** 'missions' opens from the HUD badge, not from the bar. */
export type TabId = 'upgrades' | 'staff' | 'cards' | 'boost' | 'venues' | 'missions';
const TABS: { id: TabId; icon: IconId; key: string }[] = [
  { id: 'upgrades', icon: 'upgrades', key: 'tab.upgrades' },
  { id: 'staff', icon: 'staff', key: 'tab.staff' },
  { id: 'cards', icon: 'cards', key: 'tab.cards' },
  { id: 'boost', icon: 'boost', key: 'tab.boost' },
  { id: 'venues', icon: 'venues', key: 'tab.venues' },
];

export class TabBar {
  readonly el: HTMLDivElement;
  private buttons = new Map<TabId, HTMLButtonElement>();
  private shown = true;

  constructor(parent: HTMLElement, onTab: (id: TabId) => void) {
    this.el = document.createElement('div');
    this.el.className = 'tabbar';
    for (const tab of TABS) {
      const b = document.createElement('button');
      b.className = `tab tab-${tab.id}`;
      b.innerHTML = `<span class="tab-ic">${ICONS[tab.icon]}</span><span class="tab-lb" data-i18n="${tab.key}">${t(tab.key)}</span>`
        + '<span class="tab-badge" aria-hidden="true">!</span>';
      b.addEventListener('click', () => onTab(tab.id));
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.el.appendChild(b);
      this.buttons.set(tab.id, b);
    }
    parent.appendChild(this.el);
  }

  /** Dock visibility: hidden while the first-session tutorial runs, slides in afterwards. */
  setVisible(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.el.classList.toggle('docked-out', !on);
    if (on) { this.el.classList.add('dock-in'); setTimeout(() => this.el.classList.remove('dock-in'), 900); }
  }

  get visible(): boolean { return this.shown; }

  setDot(id: TabId, on: boolean): void { this.buttons.get(id)?.classList.toggle('has-buy', on); }
  /** The tab that fixes the current Bottleneck Hint (null: none). */
  setHint(id: TabId | null): void { for (const [k, b] of this.buttons) b.classList.toggle('has-hint', k === id); }
}
