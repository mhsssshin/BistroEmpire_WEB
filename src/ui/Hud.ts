// Core HUD (PRD §6): top-left Cash, Gems, $/s, star bar + one-line next goal; top-right mute and pause. DOM over the
// canvas (T16: plus a "Next ★" line under the goal row), sized in CSS with max(min px, logical px × --ui-scale) so text stays ≥ 18 px and currencies ≥ 22 px at every
// CrazyGames size (T08 acceptance). Only changed values touch the DOM. Missions/investor badges and bottom tabs come
// with their cards (T10+, T20, T23).
import { t } from '../data/locales';
import { formatCash, formatNumber } from './format';
import { tAria } from './i18nDom';

export interface HudModel {
  cash: number;
  gems: number;
  perSec: number;
  /** Venue stars earned (0..5) and the next star goal line (T16). */
  stars: number;
  starGoal: string;
  goal: string;
  muted: boolean;
  /** SDK mute is on: the in-game button cannot un-mute (AGENTS §5.7). */
  muteLocked: boolean;
}

export interface HudHandlers { onPause(): void; onMute(): void }

const SVG_SOUND_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>'
  + '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
const SVG_SOUND_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>'
  + '<path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const SVG_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/>'
  + '<rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.appendChild(e);
  return e;
}

export class Hud {
  readonly root: HTMLDivElement;
  private cash: HTMLSpanElement;
  private gems: HTMLSpanElement;
  private rate: HTMLSpanElement;
  private stars: HTMLDivElement;
  private goal: HTMLDivElement;
  private starGoal: HTMLDivElement;
  private mute: HTMLButtonElement;
  private pause: HTMLButtonElement;
  private last: Partial<Record<string, string>> = {};

  constructor(parent: HTMLElement, h: HudHandlers) {
    this.root = el('div', 'hud-root', parent);
    const left = el('div', 'hud-left', this.root);
    const row = el('div', 'hud-row', left);
    const cashPill = el('div', 'hud-pill hud-cash', row);
    el('span', 'hud-icon coin', cashPill);
    this.cash = el('span', 'hud-val', cashPill);
    const gemPill = el('div', 'hud-pill hud-gems', row);
    el('span', 'hud-icon gem', gemPill);
    this.gems = el('span', 'hud-val', gemPill);
    this.rate = el('span', 'hud-pill hud-rate', row);
    // tooltips on hover / long-press (T27)
    cashPill.dataset.tipKey = 'tip.cash'; gemPill.dataset.tipKey = 'tip.gems'; this.rate.dataset.tipKey = 'tip.rate';
    const goalRow = el('div', 'hud-goalrow', left);
    this.stars = el('div', 'hud-stars', goalRow);
    this.stars.dataset.tipKey = 'tip.stars';
    this.goal = el('div', 'hud-goal', goalRow);
    this.starGoal = el('div', 'hud-stargoal', left);
    const right = el('div', 'hud-right', this.root);
    this.mute = el('button', 'hud-btn hud-mute', right);
    this.pause = el('button', 'hud-btn hud-pause', right);
    this.pause.innerHTML = SVG_PAUSE;
    tAria(this.pause, 'hud.pause');
    this.mute.addEventListener('click', () => h.onMute());
    this.pause.addEventListener('click', () => h.onPause());
    // keep clicks on HUD buttons from also starting a drag on the canvas underneath
    for (const b of [this.mute, this.pause]) b.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  private set(key: string, value: string, apply: (v: string) => void): void {
    if (this.last[key] === value) return;
    this.last[key] = value;
    apply(value);
  }

  /** After a language switch: rebuild every cached text on the next update. */
  invalidate(): void { this.last = {}; }

  update(m: HudModel): void {
    this.set('cash', formatCash(m.cash), (v) => { this.cash.textContent = v; });
    this.set('gems', formatNumber(m.gems), (v) => { this.gems.textContent = v; });
    this.set('rate', t('hud.perSec', { v: formatCash(m.perSec) }), (v) => { this.rate.textContent = v; });
    this.set('stars', String(m.stars), (v) => {
      const n = Number(v);
      this.stars.innerHTML = '';
      for (let i = 0; i < 5; i++) el('span', i < n ? 'star on' : 'star', this.stars).textContent = '★';
      this.stars.setAttribute('aria-label', t('hud.stars', { n }));
    });
    this.set('goal', m.goal, (v) => { this.goal.textContent = v; });
    this.set('starGoal', m.starGoal, (v) => { this.starGoal.textContent = v; });
    this.set('mute', `${m.muted}|${m.muteLocked}`, () => {
      this.mute.innerHTML = m.muted ? SVG_SOUND_OFF : SVG_SOUND_ON;
      this.mute.classList.toggle('off', m.muted);
      this.mute.disabled = m.muteLocked;
      this.mute.setAttribute('aria-label', t(m.muted ? 'hud.unmute' : 'hud.mute'));
      this.mute.title = m.muteLocked ? t('hud.muteLocked') : '';
    });
  }
}
