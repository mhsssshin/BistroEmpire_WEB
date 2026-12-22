// Onboarding step card (IMPROVEMENTS P1, v1.1 UI overhaul): one clear line per tutorial step, shown only for a first
// playthrough until `tutorial.done`. It lives inside the HUD's objective card and replaces the goal line while it is
// shown (CSS: .hud-obj.guiding), so the player reads exactly one instruction — never a tooltip, a goal line and a toast
// stacked over the counter. The canvas arrow keeps pointing at the target. A small progress track shows the 4 steps.
import type { TutorialTip } from './guide';

export class GuideTip {
  readonly el: HTMLDivElement;
  private stepEl: HTMLSpanElement;
  private textEl: HTMLSpanElement;
  private hintEl: HTMLSpanElement;
  private dots: HTMLSpanElement;
  private lastKey = '';

  constructor(private host: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'guide-tip hidden';
    this.el.setAttribute('role', 'status');
    this.stepEl = document.createElement('span');
    this.stepEl.className = 'guide-tip-step';
    const body = document.createElement('div');
    body.className = 'guide-tip-body';
    this.textEl = document.createElement('span');
    this.textEl.className = 'guide-tip-text';
    this.hintEl = document.createElement('span');
    this.hintEl.className = 'guide-tip-hint hidden';
    this.dots = document.createElement('span');
    this.dots.className = 'guide-tip-dots';
    body.append(this.textEl, this.hintEl);
    this.el.append(this.stepEl, body, this.dots);
    host.appendChild(this.el);
  }

  /** Show the given step, or hide the tip when there is none. Only touched when the step or its text changes. */
  update(m: TutorialTip | null): void {
    const key = m ? `${m.step}/${m.total}|${m.text}|${m.hint}` : '';
    if (key === this.lastKey) return;
    this.lastKey = key;
    if (!m) { this.el.classList.add('hidden'); this.host.classList.remove('guiding'); return; }
    this.stepEl.textContent = `${m.step}/${m.total}`;
    this.textEl.textContent = m.text;
    this.hintEl.textContent = m.hint;
    this.hintEl.classList.toggle('hidden', !m.hint);
    this.dots.innerHTML = '';
    for (let i = 1; i <= m.total; i++) {
      const d = document.createElement('i');
      d.className = i < m.step ? 'done' : i === m.step ? 'now' : '';
      this.dots.appendChild(d);
    }
    this.el.classList.remove('hidden');
    // restart the entrance animation on every new step
    this.el.classList.remove('step-in'); void this.el.offsetWidth; this.el.classList.add('step-in');
    this.host.classList.add('guiding');
  }

  /** After a language switch: rebuild the text on the next update. */
  invalidate(): void { this.lastKey = ''; }

  /** Kept for callers from the letterbox era: the card is laid out by CSS now. */
  layout(): void {}
}
