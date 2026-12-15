// World juice driven by sim events (PRD v1.1 §5): cash bills fly in a magnet arc from the table to the owner, floating
// "+$" labels, steam over cooking stations, hearts on tips, stars on unlocks / star bonus, and overshoot-spring pop-ups
// when a pad completes. Render-time only (never affects the sim). Everything shares one pool capped at
// balance.perf.maxParticles (AGENTS §4: ≤ 300 live); spawns past the cap are dropped, never queued.
import { balance } from '../data/balance';
import type { SimEvent } from '../sim/events';
import { FONT, rr } from './venueArt';
import { formatCash } from './format';

interface Bill { x0: number; y0: number; age: number; life: number; delay: number; seed: number }
interface Label { x: number; y: number; text: string; age: number; life: number; color?: string; pop?: boolean; gold?: boolean }
type PartKind = 'steam' | 'heart' | 'star' | 'sparkle';
interface Part { kind: PartKind; x: number; y: number; vx: number; vy: number; age: number; life: number; size: number }

const T = 64;

/** Overshoot spring 0 → 1 (easeOutBack): pops past full size, then settles (PRD §5.2). */
export function overshoot(t: number, s = 1.70158): number {
  const u = Math.min(1, Math.max(0, t)) - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
}

export class Juice {
  private bills: Bill[] = [];
  private labels: Label[] = [];
  private parts: Part[] = [];
  private seq = 0;
  /** Highest live count seen (e2e/soak check of the cap). */
  peak = 0;

  get live(): number { return this.bills.length + this.labels.length + this.parts.length; }
  private room(): boolean { return this.live < balance.perf.maxParticles; }
  private noteLive(): void { if (this.live > this.peak) this.peak = this.live; }
  /** Cheap deterministic jitter (render only). */
  private j(): number { this.seq = (this.seq * 1103515245 + 12345) & 0x7fffffff; return this.seq / 0x7fffffff - 0.5; }

  /** Feed the events of the last ticks. `at(table)` gives a table centre in world px (hearts). */
  onEvents(events: readonly SimEvent[], tableAt?: (id: string) => { x: number; y: number } | null): void {
    for (const e of events) {
      if (e.type === 'CashCollected') {
        for (let i = 0; i < 5 && this.room(); i++) {
          this.bills.push({ x0: e.x * T, y0: e.y * T - 12, age: 0, life: 0.38, delay: i * 0.045, seed: i });
        }
        if (this.room()) this.labels.push({ x: e.x * T, y: e.y * T - 40, text: `+${formatCash(e.amount)}`, age: 0, life: 1, pop: true, gold: true });
        this.burst('sparkle', e.x * T, e.y * T - 18, 6);
      } else if (e.type === 'CustomerPaid' && e.tip > 0) {
        const p = tableAt?.(e.table);
        if (p) this.burst('heart', p.x, p.y - 30, 3);
      }
    }
    this.noteLive();
  }

  /** A floating world label (milestone fanfare, rush, star bonus). `pop`: overshoot-spring scale-in. */
  label(x: number, y: number, text: string, color: string, pop = false): void {
    if (this.room()) this.labels.push({ x, y, text, age: 0, life: pop ? 1.4 : 1.6, color, pop });
    this.noteLive();
  }

  /** n particles of a kind around (x, y) world px. */
  burst(kind: PartKind, x: number, y: number, n: number): void {
    for (let i = 0; i < n && this.room(); i++) {
      const a = -Math.PI / 2 + this.j() * 2.2, sp = kind === 'star' ? 90 + this.j() * 60 : kind === 'sparkle' ? 30 + this.j() * 30 : 40 + this.j() * 20;
      this.parts.push({ kind, x: x + this.j() * (kind === 'sparkle' ? 34 : 20), y: y + (kind === 'sparkle' ? this.j() * 16 : 0), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0,
        life: kind === 'star' ? 0.8 : kind === 'sparkle' ? 0.55 + this.j() * 0.2 : 1.1, size: kind === 'star' ? 7 : kind === 'sparkle' ? 5 + this.j() * 3 : 6 });
    }
    this.noteLive();
  }

  /** A wisp of steam from a cooking station or a hot dish (per frame; rate-limited by `chance`; `scale` sizes it). */
  steam(x: number, y: number, chance: number, scale = 1): void {
    if (this.j() + 0.5 > chance || !this.room()) return;
    this.parts.push({ kind: 'steam', x: x + this.j() * 26 * scale, y, vx: this.j() * 10 * scale, vy: (-26 - this.j() * 8) * Math.sqrt(scale), age: 0,
      life: 1.2, size: (5 + this.j() * 3) * scale });
    this.noteLive();
  }

  /** Age everything by dt seconds (also used headless by tests). */
  step(dt: number): void {
    const s = Math.min(dt, 0.1);
    this.bills = this.bills.filter((b) => (b.age += s) < b.delay + b.life);
    this.labels = this.labels.filter((l) => (l.age += s) < l.life);
    this.parts = this.parts.filter((p) => {
      p.age += s; p.x += p.vx * s; p.y += p.vy * s;
      if (p.kind === 'star') p.vy += 160 * s;
      else if (p.kind === 'sparkle') { p.vx *= 0.92; p.vy *= 0.92; }
      return p.age < p.life;
    });
  }

  /** Age and draw. (px, py) = owner position in world px (magnet target). */
  draw(c: CanvasRenderingContext2D, dt: number, px: number, py: number): void {
    this.step(dt);
    for (const p of this.parts) this.drawPart(c, p);
    for (const b of this.bills) {
      const t = Math.max(0, (b.age - b.delay) / b.life);
      if (t <= 0) continue;
      const e = t * t;                                   // accelerate into the owner (magnet)
      const x = b.x0 + (px - b.x0) * e, y = b.y0 + (py - 20 - b.y0) * e - Math.sin(t * Math.PI) * (36 + b.seed * 4);
      c.save(); c.translate(x, y);
      if (b.seed % 2) {   // gold coin, spinning on its axis
        const sx = Math.max(0.25, Math.abs(Math.cos(t * 9 + b.seed)));
        c.scale(sx, 1);
        c.fillStyle = '#b07d12'; c.beginPath(); c.arc(0, 1, 7, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(0, 0, 7, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#f5a623'; c.lineWidth = 1.4; c.beginPath(); c.arc(0, 0, 4.6, 0, Math.PI * 2); c.stroke();
        c.fillStyle = 'rgba(255, 255, 255, 0.85)'; c.beginPath(); c.ellipse(-2.4, -2.6, 1.8, 1, -0.6, 0, Math.PI * 2); c.fill();
      } else {            // banknote
        c.rotate((t * 4 + b.seed) % (Math.PI * 2));
        c.fillStyle = '#3f8f45'; rr(c, -8, -4, 16, 10, 2); c.fill();
        c.fillStyle = '#62b866'; rr(c, -8, -5, 16, 10, 2); c.fill();
        c.strokeStyle = 'rgba(233, 247, 229, 0.7)'; c.lineWidth = 0.8; rr(c, -6.5, -3.5, 13, 7, 1.5); c.stroke();
        c.fillStyle = '#e9f7e5'; c.beginPath(); c.arc(0, 0, 2.2, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
    for (const l of this.labels) {
      const t = l.age / l.life;
      const y = l.pop ? l.y - Math.min(t, 0.3) * 30 : l.y - t * 34;
      const k = l.pop ? overshoot(t / 0.25) : 1;
      c.save(); c.translate(l.x, y); c.scale(k, k);
      c.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      c.font = `900 ${l.pop ? 26 : 22}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.lineWidth = 7; c.strokeStyle = 'rgba(30, 15, 5, 0.35)'; c.strokeText(l.text, 1.5, 2.5);
      c.lineWidth = 5; c.strokeStyle = l.gold ? '#6b3b00' : '#1f3d1f'; c.strokeText(l.text, 0, 0);
      if (l.gold) c.fillStyle = this.goldFill(c);
      else c.fillStyle = l.color ?? '#b8ffb0';
      c.fillText(l.text, 0, 0);
      c.lineJoin = 'miter';
      c.restore();
    }
  }

  private gold: CanvasGradient | null = null;
  private goldCtx: CanvasRenderingContext2D | null = null;
  /** Vertical gold gradient for cash labels (label-local coordinates), made once per context. */
  private goldFill(c: CanvasRenderingContext2D): CanvasGradient {
    if (!this.gold || this.goldCtx !== c) {
      const g = c.createLinearGradient(0, -13, 0, 13); g.addColorStop(0, '#fff6b0'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(1, '#f39c12');
      this.gold = g; this.goldCtx = c;
    }
    return this.gold;
  }

  private drawPart(c: CanvasRenderingContext2D, p: Part): void {
    const t = p.age / p.life;
    c.globalAlpha = p.kind === 'steam' ? 0.45 * (1 - t) : t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
    if (p.kind === 'steam') {
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p.x, p.y, p.size * (1 + t), 0, Math.PI * 2); c.fill();
    } else if (p.kind === 'sparkle') {   // four-point gold twinkle that swells and fades
      const s = p.size * Math.sin(Math.min(1, t) * Math.PI), w = s * 0.28;
      c.globalAlpha = 1 - t * 0.6;
      c.fillStyle = 'rgba(255, 236, 140, 0.35)'; c.beginPath(); c.arc(p.x, p.y, s * 0.9, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffe680'; c.beginPath();
      c.moveTo(p.x, p.y - s); c.quadraticCurveTo(p.x + w, p.y - w, p.x + s, p.y); c.quadraticCurveTo(p.x + w, p.y + w, p.x, p.y + s);
      c.quadraticCurveTo(p.x - w, p.y + w, p.x - s, p.y); c.quadraticCurveTo(p.x - w, p.y - w, p.x, p.y - s); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p.x, p.y, w * 0.9, 0, Math.PI * 2); c.fill();
    } else if (p.kind === 'heart') {
      const s = p.size;
      c.fillStyle = '#ff5a7a'; c.beginPath();
      c.moveTo(p.x, p.y + s * 0.9);
      c.bezierCurveTo(p.x - s * 1.6, p.y - s * 0.2, p.x - s * 0.6, p.y - s * 1.3, p.x, p.y - s * 0.4);
      c.bezierCurveTo(p.x + s * 0.6, p.y - s * 1.3, p.x + s * 1.6, p.y - s * 0.2, p.x, p.y + s * 0.9);
      c.fill();
    } else {
      c.fillStyle = '#ffd23f'; c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? p.size * 0.45 : p.size, a = -Math.PI / 2 + (i * Math.PI) / 5 + t * 3;
        c.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
      }
      c.closePath(); c.fill();
    }
    c.globalAlpha = 1;
  }
}
