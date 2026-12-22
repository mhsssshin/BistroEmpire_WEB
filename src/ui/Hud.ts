// Core HUD (PRD §6, v1.1 UI overhaul). Three blocks in one top band that never overlap:
//   left   — Cash (big), Gems, $/s (+ the boost timer HudExtras adds);
//   centre — the objective card: star bar + next goal + "Next ★" line; during the first-session tutorial the
//            onboarding step (GuideTip) takes the card's place, so there is one instruction on screen, not three;
//   right  — missions / investor (HudExtras), mute, pause.
// On a portrait phone the objective card drops to its own full-width row under the currencies. The band is measured
// by main.ts so the camera keeps the counter row below it. Only changed values touch the DOM.
import { t } from '../data/locales';
import { formatCash, formatNumber } from './format';
import { tAria } from './i18nDom';
import { ICONS } from './icons';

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

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.appendChild(e);
  return e;
}

export class Hud {
  readonly root: HTMLDivElement;
  /** The objective card (GuideTip mounts inside it). */
  readonly obj: HTMLDivElement;
  private cash: HTMLSpanElement;
  private cashPill: HTMLDivElement;
  private gems: HTMLSpanElement;
  private rate: HTMLSpanElement;
  private stars: HTMLDivElement;
  private goal: HTMLDivElement;
  private starGoal: HTMLDivElement;
  private mute: HTMLButtonElement;
  private pause: HTMLButtonElement;
  private last: Partial<Record<string, string>> = {};
  private lastCash = -1;

  constructor(parent: HTMLElement, h: HudHandlers) {
    this.root = el('div', 'hud-root', parent);
    const left = el('div', 'hud-left', this.root);
    const row = el('div', 'hud-row', left);
    this.cashPill = el('div', 'hud-pill hud-cash', row);
    el('span', 'hud-icon coin', this.cashPill);
    this.cash = el('span', 'hud-val', this.cashPill);
    const gemPill = el('div', 'hud-pill hud-gems', row);
    el('span', 'hud-icon gem', gemPill);
    this.gems = el('span', 'hud-val', gemPill);
    this.rate = el('span', 'hud-pill hud-rate', row);
    // tooltips on hover / long-press (T27)
    this.cashPill.dataset.tipKey = 'tip.cash'; gemPill.dataset.tipKey = 'tip.gems'; this.rate.dataset.tipKey = 'tip.rate';
    this.obj = el('div', 'hud-obj', this.root);
    const goalRow = el('div', 'hud-goalrow', this.obj);
    this.stars = el('div', 'hud-stars', goalRow);
    this.stars.dataset.tipKey = 'tip.stars';
    this.goal = el('div', 'hud-goal', goalRow);
    this.starGoal = el('div', 'hud-stargoal', this.obj);
    const right = el('div', 'hud-right', this.root);
    this.mute = el('button', 'hud-btn hud-mute', right);
    this.pause = el('button', 'hud-btn hud-pause', right);
    this.pause.innerHTML = ICONS.pause;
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
    this.set('cash', formatCash(m.cash), (v) => {
      this.cash.textContent = v;
      // a quick bump when money comes in (CSS animation restarted by toggling the class)
      if (this.lastCash >= 0 && m.cash > this.lastCash) {
        this.cashPill.classList.remove('bump'); void this.cashPill.offsetWidth; this.cashPill.classList.add('bump');
      }
      this.lastCash = m.cash;
    });
    this.set('gems', formatNumber(m.gems), (v) => { this.gems.textContent = v; });
    this.set('rate', t('hud.perSec', { v: formatCash(m.perSec) }), (v) => { this.rate.textContent = v; });
    this.set('stars', String(m.stars), (v) => {
      const n = Number(v);
      this.stars.innerHTML = '';
      for (let i = 0; i < 5; i++) el('span', i < n ? 'star on' : 'star', this.stars).textContent = '★';
      this.stars.setAttribute('aria-label', t('hud.stars', { n }));
    });
    this.set('goal', m.goal, (v) => { this.goal.textContent = v; this.obj.classList.toggle('empty', !v); });
    this.set('starGoal', m.starGoal, (v) => { this.starGoal.textContent = v; });
    this.set('mute', `${m.muted}|${m.muteLocked}`, () => {
      this.mute.innerHTML = m.muted ? ICONS.soundOff : ICONS.soundOn;
      this.mute.classList.toggle('off', m.muted);
      this.mute.disabled = m.muteLocked;
      this.mute.setAttribute('aria-label', t(m.muted ? 'hud.unmute' : 'hud.mute'));
      this.mute.title = m.muteLocked ? t('hud.muteLocked') : '';
    });
  }
}
