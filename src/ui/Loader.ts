// First-paint boot loader (index.html #loader, inline CSS + inline timer). The overlay is on screen at 0 ms and the
// inline controller in index.html already climbs the bar (5 → 82 %, 80 ms ticks, 3 → 2 → 1 % decelerating) while the
// deferred CrazyGames SDK script and the module bundle arrive. main.ts reports the boot stages (55 → 85) and finishes
// it (100 %, short hold, fade) once the first frame is on the canvas. Every call is a safe no-op without #loader.

/** Handle the inline script in index.html exposes: the single owner of the shown percentage and the bar. */
interface InlineLoader {
  current(): number;
  set(percent: number): void;
  finish(): void;
}

export class BootLoader {
  private root: HTMLElement | null = document.getElementById('loader');
  private bar = document.getElementById('loader-bar');
  private pct = document.getElementById('loader-pct');
  private track = this.root?.querySelector<HTMLElement>('[role="progressbar"]') ?? null;
  private inline = (window as unknown as { __bistroLoader?: InlineLoader }).__bistroLoader;
  /** Highest stage requested; the shown value never goes below this or backwards. */
  private value = Number(this.root?.dataset.pct) || 0;
  private finished = false;

  get progress(): number { return this.inline ? this.inline.current() : this.value; }
  /** True until done(): once finishing the overlay no longer takes input (pointer-events: none). */
  get visible(): boolean { return !!this.root && !this.finished; }

  /** Advance the bar toward `percent` (clamped 0..100, never goes backwards from what is on screen). */
  set(percent: number): void {
    if (this.finished || !this.root) return;
    const p = Math.max(0, Math.min(100, Math.round(Number.isFinite(percent) ? percent : 0)));
    if (p <= this.value) return;
    this.value = Math.max(p, this.progress);
    if (this.inline) { this.inline.set(p); return; }
    this.render(this.value);
  }

  /** Fill to 100 % from wherever the bar is, hold it for a beat, fade the overlay out and drop it from the DOM. */
  done(): void {
    if (this.finished) return;
    this.finished = true;
    const root = this.root;
    if (!root) return;
    if (this.inline) { this.value = 100; this.inline.finish(); return; }
    // No inline controller (a page without the inline script): set 100 and fade right away.
    this.render(100);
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

  /** Fallback rendering when index.html has no inline controller (kept for a bare #loader DOM). */
  private render(p: number): void {
    if (this.bar) this.bar.style.width = p + '%';
    if (this.pct) this.pct.textContent = p + '%';
    if (this.track) this.track.setAttribute('aria-valuenow', String(p));
    if (!this.root) return;
    this.root.dataset.pct = String(p);
    const prev = this.root.dataset.stages ?? '';
    this.root.dataset.stages = prev ? `${prev},${p}` : String(p);   // stage history kept for e2e (E36)
  }
}
