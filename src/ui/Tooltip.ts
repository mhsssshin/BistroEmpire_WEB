// Tooltips (T27, PRD v1.1 §6): any element with `data-tip-key` (a locale key) or `data-tip` (text already translated)
// explains itself on mouse hover (after 300 ms) or on a touch long-press (450 ms, shown while the finger stays down).
// No haptics. One bubble for the whole page, kept inside the viewport; it never blocks input (pointer-events: none).
// DOM timers are allowed in ui/ (AGENTS §3): this is presentation only and never touches the sim.
import { t } from '../data/locales';

const HOVER_MS = 300;
const PRESS_MS = 450;
const MOVE_PX = 10;

export class Tooltip {
  readonly el: HTMLDivElement;
  private timer = 0;
  private target: HTMLElement | null = null;
  private start = { x: 0, y: 0 };
  /** The last shown text (tests). */
  lastText = '';

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'tip hidden';
    this.el.id = 'tooltip';
    this.el.setAttribute('role', 'tooltip');
    parent.appendChild(this.el);
    const doc = parent.ownerDocument;
    doc.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const tg = tipTarget(e.target);
      if (tg === this.target) return;
      this.hide();
      if (tg) this.arm(tg, HOVER_MS);
    });
    doc.addEventListener('pointerout', (e) => {
      if (e.pointerType !== 'mouse' || !this.target) return;
      const to = e.relatedTarget instanceof Node ? e.relatedTarget : null;
      if (!to || !this.target.contains(to)) this.hide();
    });
    doc.addEventListener('pointerdown', (e) => {
      this.hide();
      if (e.pointerType === 'mouse') return;
      const tg = tipTarget(e.target);
      if (!tg) return;
      this.start = { x: e.clientX, y: e.clientY };
      this.arm(tg, PRESS_MS);
    }, true);
    doc.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' || !this.target) return;
      if (Math.hypot(e.clientX - this.start.x, e.clientY - this.start.y) > MOVE_PX && this.el.classList.contains('hidden')) this.hide();
    }, true);
    for (const type of ['pointerup', 'pointercancel'] as const) {
      doc.addEventListener(type, (e) => { if (e.pointerType !== 'mouse') this.hide(); }, true);
    }
    // a long-press on a tip target must not open the browser's context menu / text selection callout
    doc.addEventListener('contextmenu', (e) => { if (tipTarget(e.target)) e.preventDefault(); });
  }

  get visible(): boolean { return !this.el.classList.contains('hidden'); }

  /** Show the tip of `tg` now (tests and the timers). */
  show(tg: HTMLElement): void {
    const text = tipText(tg);
    if (!text) return;
    this.target = tg;
    this.lastText = text;
    this.el.textContent = text;
    this.el.classList.remove('hidden');
    const r = tg.getBoundingClientRect(), b = this.el.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight, gap = 8;
    let x = r.left + r.width / 2 - b.width / 2;
    x = Math.max(4, Math.min(vw - b.width - 4, x));
    // below the element when there is room (HUD at the top), else above
    let y = r.bottom + gap;
    if (y + b.height > vh - 4) y = Math.max(4, r.top - gap - b.height);
    this.el.style.left = `${Math.round(x)}px`;
    this.el.style.top = `${Math.round(y)}px`;
  }

  hide(): void {
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.target = null;
    this.el.classList.add('hidden');
  }

  private arm(tg: HTMLElement, ms: number): void {
    window.clearTimeout(this.timer);
    this.target = tg;
    this.timer = window.setTimeout(() => { if (this.target === tg && tg.isConnected) this.show(tg); }, ms);
  }
}

function tipTarget(n: EventTarget | null): HTMLElement | null {
  return n instanceof Element ? n.closest<HTMLElement>('[data-tip], [data-tip-key]') : null;
}

function tipText(el: HTMLElement): string {
  const key = el.dataset.tipKey;
  return key ? t(key) : (el.dataset.tip ?? '');
}
