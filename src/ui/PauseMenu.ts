// Pause menu (PRD §2.3: `P` or the top ‖ button): Resume, sound on/off, language EN ⇄ 한국어 (T21, saved). Closed with
// Resume, ✕, `P` again or a click outside the card — never with Escape (AGENTS §5.10). DOM only; the controller in
// app/PauseController.ts does the engine/SDK side.
import { getLocale, t } from '../data/locales';
import { paintWordmark } from './wordmark';

export interface PauseHandlers { onResume(): void; onMute(): void; onLang(): void }

export class PauseMenu {
  readonly el: HTMLDivElement;
  private muteBtn: HTMLButtonElement;
  private langBtn: HTMLButtonElement;
  private shown = false;
  private mark: HTMLCanvasElement;

  constructor(parent: HTMLElement, h: PauseHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    this.el.id = 'pause-menu';
    const card = document.createElement('div');
    card.className = 'modal-card';
    card.setAttribute('role', 'dialog');
    card.innerHTML = `<button class="modal-x" aria-label="${t('ui.close')}" data-i18n-aria="ui.close">✕</button>`
      + '<canvas class="wordmark" aria-hidden="true"></canvas>'
      + `<h2 class="modal-title" data-i18n="pause.title">${t('pause.title')}</h2>`
      + `<button class="btn btn-primary pause-resume" data-i18n="pause.resume">${t('pause.resume')}</button>`
      + '<button class="btn pause-mute"></button>'
      + '<button class="btn pause-lang"></button>';
    this.el.appendChild(card);
    parent.appendChild(this.el);
    this.muteBtn = card.querySelector('.pause-mute') as HTMLButtonElement;
    (card.querySelector('.pause-resume') as HTMLButtonElement).addEventListener('click', () => h.onResume());
    (card.querySelector('.modal-x') as HTMLButtonElement).addEventListener('click', () => h.onResume());
    this.muteBtn.addEventListener('click', () => h.onMute());
    this.mark = card.querySelector('.wordmark') as HTMLCanvasElement;
    paintWordmark(this.mark);
    this.langBtn = card.querySelector('.pause-lang') as HTMLButtonElement;
    this.langBtn.addEventListener('click', () => h.onLang());
    this.setLang(getLocale());
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) h.onResume(); });
    card.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  get open(): boolean { return this.shown; }

  show(): void { this.shown = true; this.el.className = 'modal-backdrop'; }
  hide(): void { this.shown = false; this.el.className = 'modal-backdrop hidden'; }

  /** The language button names the active language (in that language: "English" / "한국어"). */
  setLang(code: string): void {
    this.langBtn.textContent = t('pause.language', { lang: t(`lang.${code}`) });
    paintWordmark(this.mark);   // the tagline is translated
  }

  setMute(muted: boolean, locked: boolean): void {
    this.muteBtn.textContent = t(muted ? 'pause.soundOff' : 'pause.soundOn');
    this.muteBtn.disabled = locked;
  }
}
