// Bottom tab bar (PRD §6). Tabs join with their cards: UPGRADES (T10), STAFF (T11); CARDS T19, BOOST T23,
// VENUES T17. A green dot marks a tab with something affordable; an orange dot marks the tab that fixes the
// Bottleneck Hint (T12).
import { t } from '../data/locales';

/** 'missions' opens from the HUD badge, not from the bar. */
export type TabId = 'upgrades' | 'staff' | 'cards' | 'boost' | 'venues' | 'missions';
const TABS: { id: TabId; icon: string; key: string }[] = [
  { id: 'upgrades', icon: '⬆', key: 'tab.upgrades' },
  { id: 'staff', icon: '☺', key: 'tab.staff' },
  { id: 'cards', icon: '🂠', key: 'tab.cards' },
  { id: 'boost', icon: '⚡', key: 'tab.boost' },
  { id: 'venues', icon: '⌂', key: 'tab.venues' },
];

export class TabBar {
  readonly el: HTMLDivElement;
  private buttons = new Map<TabId, HTMLButtonElement>();

  constructor(parent: HTMLElement, onTab: (id: TabId) => void) {
    this.el = document.createElement('div');
    this.el.className = 'tabbar';
    for (const tab of TABS) {
      const b = document.createElement('button');
      b.className = `tab tab-${tab.id}`;
      b.innerHTML = `<span class="tab-ic">${tab.icon}</span><span data-i18n="${tab.key}">${t(tab.key)}</span>`;
      b.addEventListener('click', () => onTab(tab.id));
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.el.appendChild(b);
      this.buttons.set(tab.id, b);
    }
    parent.appendChild(this.el);
  }

  setDot(id: TabId, on: boolean): void { this.buttons.get(id)?.classList.toggle('has-buy', on); }
  /** The tab that fixes the current Bottleneck Hint (null: none). */
  setHint(id: TabId | null): void { for (const [k, b] of this.buttons) b.classList.toggle('has-hint', k === id); }
}
