// World FX driven by sim events (PRD §5.1): collected cash flies in an arc from the table to the owner, with a floating
// "+$" label. Render-time only (never affects the sim); capped by balance.perf.maxParticles. Fuller juice: T14.
import { balance } from '../data/balance';
import type { SimEvent } from '../sim/events';
import { FONT, rr } from './venueArt';
import { formatCash } from './format';

interface Bill { x0: number; y0: number; age: number; life: number; delay: number; seed: number }
interface Label { x: number; y: number; text: string; age: number; life: number; color?: string }

const T = 64;

export class Fx {
  private bills: Bill[] = [];
  private labels: Label[] = [];

  get live(): number { return this.bills.length + this.labels.length; }

  /** Feed the events of the last ticks. */
  onEvents(events: readonly SimEvent[]): void {
    for (const e of events) {
      if (e.type !== 'CashCollected') continue;
      for (let i = 0; i < 5 && this.live < balance.perf.maxParticles; i++) {
        this.bills.push({ x0: e.x * T, y0: e.y * T - 12, age: 0, life: 0.38, delay: i * 0.045, seed: i });
      }
      this.labels.push({ x: e.x * T, y: e.y * T - 40, text: `+${formatCash(e.amount)}`, age: 0, life: 0.9 });
    }
  }

  /** A floating world label (milestone fanfare, T10; more juice in T14). */
  label(x: number, y: number, text: string, color: string): void {
    if (this.live < balance.perf.maxParticles) this.labels.push({ x, y, text, age: 0, life: 1.6, color });
  }

  /** Draw and age. (px, py) = owner position in world px (magnet target). */
  draw(c: CanvasRenderingContext2D, dt: number, px: number, py: number): void {
    const step = Math.min(dt, 0.1);
    this.bills = this.bills.filter((b) => (b.age += step) < b.delay + b.life);
    for (const b of this.bills) {
      const t = Math.max(0, (b.age - b.delay) / b.life);
      if (t <= 0) continue;
      const e = t * t;                                   // accelerate into the owner (magnet)
      const x = b.x0 + (px - b.x0) * e, y = b.y0 + (py - 20 - b.y0) * e - Math.sin(t * Math.PI) * (36 + b.seed * 4);
      c.save(); c.translate(x, y); c.rotate((t * 4 + b.seed) % (Math.PI * 2));
      c.fillStyle = '#62b866'; rr(c, -8, -5, 16, 10, 2); c.fill();
      c.fillStyle = '#e9f7e5'; c.beginPath(); c.arc(0, 0, 2.2, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    this.labels = this.labels.filter((l) => (l.age += step) < l.life);
    for (const l of this.labels) {
      const t = l.age / l.life;
      c.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      c.font = `900 22px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 5; c.strokeStyle = '#1f3d1f'; c.strokeText(l.text, l.x, l.y - t * 34);
      c.fillStyle = l.color ?? '#b8ffb0'; c.fillText(l.text, l.x, l.y - t * 34);
      c.globalAlpha = 1;
    }
  }
}
