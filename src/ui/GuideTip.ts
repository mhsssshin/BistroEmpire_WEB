// Onboarding tooltip (IMPROVEMENTS P1): one clear line per tutorial step, shown only for a first playthrough until
// `tutorial.done`. DOM over the canvas so it costs no draw calls and e2e can read its box.
//
// Where it goes: the DOM UI layer covers the whole viewport, not only the 16:9 stage, so on a phone the tip takes the
// empty band under the stage (above the tab bar) — away from the counter and the customers. Where there is no such band
// (desktop, phone landscape) it sits top centre between the HUD's two blocks: the camera's TOP_INSET keeps the counter
// row below that band, so nothing important is covered either way. The canvas arrow keeps pointing at the target.
import type { TutorialTip } from './guide';

export class GuideTip {
  readonly el: HTMLDivElement;
  private stepEl: HTMLSpanElement;
  private textEl: HTMLSpanElement;
  private hintEl: HTMLSpanElement;
  private lastKey = '';
  private shown = false;

  constructor(parent: HTMLElement) {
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
    body.append(this.textEl, this.hintEl);
    this.el.append(this.stepEl, body);
    parent.appendChild(this.el);
  }

  /** Show the given step, or hide the tip when there is none. Only touched when the step or its text changes. */
  update(m: TutorialTip | null): void {
    const key = m ? `${m.step}/${m.total}|${m.text}|${m.hint}` : '';
    if (key === this.lastKey) return;
    this.lastKey = key;
    if (!m) { this.el.classList.add('hidden'); this.shown = false; return; }
    this.stepEl.textContent = `${m.step}/${m.total}`;
    this.textEl.textContent = m.text;
    this.hintEl.textContent = m.hint;
    this.hintEl.classList.toggle('hidden', !m.hint);
    this.el.classList.remove('hidden');
    this.shown = true;
    this.place();
  }

  /** After a language switch: rebuild the text on the next update. */
  invalidate(): void { this.lastKey = ''; }

  /** Re-place after the stage was resized or the window changed. */
  layout(): void { if (this.shown) this.place(); }

  private place(): void {
    const stage = document.getElementById('stage');
    if (!stage) return;
    const cv = stage.getBoundingClientRect();
    const hud = (sel: string) => document.querySelector(sel)?.getBoundingClientRect() ?? null;
    const left = hud('.hud-left'), right = hud('.hud-right'), tabs = hud('.tabbar');
    const vw = innerWidth, vh = innerHeight;
    const style = this.el.style;
    // 1) Top centre between the two HUD blocks: the widest free band, and the band the camera keeps clear.
    const gap = left && right ? (right.left - left.right) - 16 : 0;
    // 2) The letterbox under the stage (a phone in portrait): the whole line sits off the play area.
    const band = Math.min(cv.width - 20, 560);
    if (gap >= 200) {
      const w = Math.min(560, gap);
      style.maxWidth = `${Math.round(w)}px`;
      style.top = `${Math.round(cv.top + 8)}px`;
    } else {
      style.maxWidth = `${Math.round(Math.max(180, band))}px`;
      const h = this.el.getBoundingClientRect().height;
      const room = (tabs ? tabs.top : vh) - cv.bottom;
      style.top = `${Math.round(room >= h + 14 ? cv.bottom + 10 : cv.top + 8)}px`;
    }
    // Centre on the free band (between the HUD blocks, or on the stage when it sits in the letterbox), never off screen.
    const anchor = gap >= 200 && left && right ? (left.right + right.left) / 2 : cv.left + cv.width / 2;
    const half = Math.min(this.el.getBoundingClientRect().width, vw - 16) / 2;
    const cx = Math.min(Math.max(anchor, half + 8), vw - half - 8);
    style.left = `${Math.round(cx)}px`;
  }
}
