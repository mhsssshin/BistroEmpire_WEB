// Input-blocking spinner shown from an ad request until it resolves (AGENTS §5.3). Purely visual + pointer capture.
export class Blocker {
  constructor(private el: HTMLElement) {}
  show(): void { this.el.classList.remove('hidden'); this.el.setAttribute('aria-hidden', 'false'); }
  hide(): void { this.el.classList.add('hidden'); this.el.setAttribute('aria-hidden', 'true'); }
  get visible(): boolean { return !this.el.classList.contains('hidden'); }
}
