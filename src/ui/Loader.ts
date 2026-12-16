// First-paint boot loader (index.html #loader, inline CSS): on screen at 0 ms while the deferred CrazyGames SDK
// script and the module bundle arrive. main.ts steps it through the boot stages (20 → 55 → 85 → 100) and hides it
// once the first frame is on the canvas. Every call is a safe no-op when the page has no #loader.
export class BootLoader {
  private root: HTMLElement | null = document.getElementById('loader');
  private bar = document.getElementById('loader-bar');
  private pct = document.getElementById('loader-pct');
  private track = this.root?.querySelector<HTMLElement>('[role="progressbar"]') ?? null;
  /** The template starts at 20% (shown while the deferred SDK script is still loading); picks that up. */
  private value = Number(this.root?.dataset.stages?.split(',').pop()) || 0;
  private finished = false;

  get progress(): number { return this.value; }
  /** True until done(): once fading the overlay no longer takes input (pointer-events: none). */
  get visible(): boolean { return !!this.root && !this.finished; }

  /** Advance the bar to `percent` (clamped 0..100, never goes backwards). */
  set(percent: number): void {
    if (this.finished || !this.root) return;
    const p = Math.max(0, Math.min(100, Math.round(Number.isFinite(percent) ? percent : 0)));
    if (p <= this.value) return;
    this.value = p;
    if (this.bar) this.bar.style.width = p + '%';
    if (this.pct) this.pct.textContent = p + '%';
    this.track?.setAttribute('aria-valuenow', String(p));
    const prev = this.root.dataset.stages ?? '';
    this.root.dataset.stages = prev ? `${prev},${p}` : String(p);   // stage history kept for e2e (E36)
  }

  /** 100%, then fade the overlay out and drop it from the DOM (instant under prefers-reduced-motion). */
  done(): void {
    if (this.finished) return;
    this.set(100);
    const root = this.root;
    this.finished = true;
    if (!root) return;
    root.classList.add('done');
    root.setAttribute('aria-hidden', 'true');
    const remove = () => root.remove();
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.remove();
      return;
    }
    root.addEventListener('transitionend', remove, { once: true });
    window.setTimeout(remove, 400);   // transitionend can be missed (background tab): always clean up
  }
}
