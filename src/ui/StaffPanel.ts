// STAFF panel (tab 2 / `2`, PRD v1.1 §3.3 + §6): Chef / Runner / Cashier rows with count and cap, the next hire and
// the role's upgrades. Same look and pause flow as the UPGRADES panel.
import { t } from '../data/locales';
import type { StaffRole, StaffStat } from '../data/types';
import { formatCash } from './format';
import type { StaffRow, StaffUpgradeRow } from './staffModel';

export interface StaffHandlers {
  onHire(role: StaffRole): void;
  onUpgrade(role: StaffRole, stat: StaffStat): void;
  onClose(): void;
}

const ROLE_COLOR: Record<StaffRole, string> = { chef: '#3d7bd9', runner: '#d94b3d', cashier: '#3c9a4f' };

export class StaffPanel {
  readonly el: HTMLDivElement;
  private list: HTMLDivElement;
  private cash: HTMLSpanElement;
  private shown = false;
  private lastKey = '';

  constructor(parent: HTMLElement, h: StaffHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'panel-backdrop hidden';
    this.el.id = 'panel-staff';
    const card = document.createElement('div');
    card.className = 'panel-card';
    card.setAttribute('role', 'dialog');
    card.innerHTML = `<div class="panel-head"><h2 class="panel-title" data-i18n="staff.title">${t('staff.title')}</h2>`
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
      const b = (e.target as HTMLElement).closest('button[data-role]') as HTMLButtonElement | null;
      if (!b || b.disabled) return;
      const role = b.dataset.role as StaffRole;
      if (b.dataset.stat) h.onUpgrade(role, b.dataset.stat as StaffStat);
      else h.onHire(role);
    });
  }

  get open(): boolean { return this.shown; }
  show(): void { this.shown = true; this.el.className = 'panel-backdrop'; this.lastKey = ''; }
  hide(): void { this.shown = false; this.el.className = 'panel-backdrop hidden'; }

  update(rows: readonly StaffRow[], cash: number): void {
    if (!this.shown) return;
    const key = JSON.stringify([rows, cash]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.cash.textContent = formatCash(cash);
    this.list.innerHTML = '';
    for (const r of rows) this.list.appendChild(this.row(r));
  }

  private row(r: StaffRow): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'upg-row staff-row';
    row.dataset.role = r.role;
    const badge = document.createElement('div');
    badge.className = 'staff-badge';
    badge.style.background = ROLE_COLOR[r.role];
    badge.textContent = t(`role.${r.role}.short`);
    row.appendChild(badge);
    const info = document.createElement('div');
    info.className = 'upg-info';
    let sub: string;
    if (r.pad) sub = t('staff.viaPad', { price: formatCash(r.pad.cost) });
    else if (r.needStation) sub = t('staff.needStation', { name: t(r.needStation) });
    else if (r.hire.reason === 'cap') sub = t('staff.full');
    else sub = t(`role.${r.role}.desc`);
    info.innerHTML = `<div class="upg-name">${t(`role.${r.role}`)} <span class="upg-lv">${r.count}/${r.cap}</span></div>`
      + `<div class="upg-sub">${sub}</div>`;
    row.appendChild(info);
    const btns = document.createElement('div');
    btns.className = 'upg-btns';
    const hire = document.createElement('button');
    hire.className = 'btn upg-buy staff-hire';
    hire.dataset.role = r.role;
    const canShowCost = r.hire.reason === 'ok' || r.hire.reason === 'cash';
    hire.innerHTML = `<span class="m" data-i18n="staff.hire">${t('staff.hire')}</span><span class="c">${canShowCost ? formatCash(r.hire.cost) : '—'}</span>`;
    hire.disabled = !r.hire.ok;
    btns.appendChild(hire);
    for (const u of r.upgrades) btns.appendChild(this.upgradeButton(r.role, u));
    row.appendChild(btns);
    return row;
  }

  private upgradeButton(role: StaffRole, u: StaffUpgradeRow): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = 'btn upg-buy staff-up';
    b.dataset.role = role; b.dataset.stat = u.stat;
    const p = u.plan;
    const cost = p.reason === 'max' ? t('upg.maxed') : p.reason === 'none' ? '—' : formatCash(p.cost);
    b.innerHTML = `<span class="m">${t(`stat.${u.stat}`)} ${p.level}/${p.maxLevel}</span><span class="c">${cost}</span>`;
    b.disabled = !p.ok;
    return b;
  }
}
