// Surface finish for the venue environments (IMPROVEMENTS P1 art pass): bevelled floor tiles with grain and speckle,
// wood grain on planks, decks and wooden counters, a lit counter edge with a cast shadow on the service lane, awning
// fold shading with a rim light and a shadow on the counter, and warm light pools on the floor. Everything is drawn
// once into the static layer (Renderer.ensureStatic). The screen-space lighting vignette is a CSS overlay over the
// canvas (#vignette in style.css): composited by the browser, it costs no canvas time. World logical pixels, 1 tile = 64.
import type { VenuePalette } from '../data/types';
import { T, shade } from './venueArt';
import { hash, type VenueTheme } from './venueEnv';

type C = CanvasRenderingContext2D;

/** Thin wavy grain lines with an occasional knot over a w × h board at (x, y). */
export function woodGrain(c: C, x: number, y: number, w: number, h: number, base: string, lines: number, seed: number): void {
  c.strokeStyle = shade(base, -0.22); c.globalAlpha = 0.55; c.lineWidth = 0.8;
  for (let k = 0; k < lines; k++) {
    const gy = y + ((k + 0.5) * h) / lines + (hash(seed, k) - 0.5) * 2, amp = 0.8 + hash(seed, k, 1) * 1.6, ph = hash(seed, k, 2) * 6;
    c.beginPath(); c.moveTo(x, gy);
    for (let sx = 8; sx <= w; sx += 8) c.lineTo(x + sx, gy + Math.sin(ph + sx / 11) * amp);
    c.stroke();
  }
  if (hash(seed, 99) > 0.7) {
    const kx = x + 8 + hash(seed, 98) * (w - 16), ky = y + h / 2;
    c.fillStyle = shade(base, -0.3); c.beginPath(); c.ellipse(kx, ky, 3.2, 1.6, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = shade(base, -0.18); c.beginPath(); c.ellipse(kx, ky, 5.5, 2.8, 0, 0, Math.PI * 2); c.stroke();
  }
  c.globalAlpha = 1;
}

/** Bevel + material detail on one floor tile (after venueEnv.drawFloorTile). */
export function floorFinish(c: C, th: VenueTheme, p: VenuePalette, x: number, y: number): void {
  const px = x * T, py = y * T;
  switch (th.floor) {
    case 'paving':
      for (let k = 0; k < 7; k++) {
        c.fillStyle = shade(p.floor, hash(x, y, k) > 0.5 ? 0.14 : -0.16);
        c.beginPath(); c.arc(px + 4 + hash(x, y, k + 10) * (T - 8), py + 4 + hash(x, y, k + 20) * (T - 8), 0.8 + hash(x, y, k + 30) * 1.1, 0, Math.PI * 2); c.fill();
      }
      break;
    case 'checker': case 'marble': {
      const g = c.createLinearGradient(px, py, px + T, py + T);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.16)'); g.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
      c.fillStyle = g; c.fillRect(px, py, T, T);
      break;
    }
    case 'deck':
      for (let k = 0; k < 3; k++) woodGrain(c, px, py + k * (T / 3) + 2, T, T / 3 - 4, p.floor, 2, x * 31 + y * 7 + k);
      break;
    case 'grid':
      break;
  }
  c.fillStyle = 'rgba(255, 255, 255, 0.10)'; c.fillRect(px, py, T, 1.5); c.fillRect(px, py, 1.5, T);
  c.fillStyle = 'rgba(0, 0, 0, 0.07)'; c.fillRect(px, py + T - 1.5, T, 1.5); c.fillRect(px + T - 1.5, py, 1.5, T);
}

/** Grain and sheen on the service lane (after venueEnv.drawLaneTile). */
export function laneFinish(c: C, th: VenueTheme, x: number, y: number): void {
  const px = x * T, py = y * T;
  if (th.lane === 'planks') for (let k = 0; k < 4; k++) woodGrain(c, px, py + k * 16 + 2, T, 12, '#b07a45', 2, x * 13 + k);
  else if (th.lane === 'boards') for (let k = 0; k < 4; k++) woodGrain(c, px, py + k * 16 + 2, T, 12, '#5b3a2a', 1, x * 17 + k);
  else if (th.lane === 'parquet') { c.fillStyle = 'rgba(255, 240, 210, 0.08)'; c.fillRect(px, py + 4, T, 20); }
  else if (th.lane === 'chequer' || th.lane === 'tatami') {
    const g = c.createLinearGradient(px, py, px, py + T);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.14)'); g.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    c.fillStyle = g; c.fillRect(px, py, T, T);
  }
}

/** Counter cell finish: wood grain on wooden counters, a lit top edge, a shaded front and a cast shadow on the lane. */
export function counterFinish(c: C, th: VenueTheme, x: number, cabinet: boolean): void {
  const px = x * T, cy = 2 * T, k = th.counter;
  const wood = th.lane === 'planks' || th.lane === 'boards' || th.lane === 'tatami';
  if (wood) {
    if (!cabinet) woodGrain(c, px, cy + 13, T, 28, k.top, 3, x * 5 + 1);
    woodGrain(c, px, cy + 48, T, 14, k.front, 2, x * 5 + 2);
  }
  if (!cabinet) {
    c.fillStyle = 'rgba(255, 255, 255, 0.4)'; c.fillRect(px, cy + 10, T, 2);
    c.fillStyle = 'rgba(0, 0, 0, 0.12)'; c.fillRect(px, cy + 41, T, 3);
  }
  const g = c.createLinearGradient(0, cy + 47, 0, cy + 64);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.12)'); g.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
  c.fillStyle = g; c.fillRect(px, cy + 47, T, 17);
  if (th.lane === 'chequer') { c.fillStyle = 'rgba(255, 255, 255, 0.35)'; c.fillRect(px + 6, cy + 50, T - 12, 2); }
  const s = c.createLinearGradient(0, cy + 64, 0, cy + 80);
  s.addColorStop(0, 'rgba(30, 15, 5, 0.28)'); s.addColorStop(1, 'rgba(30, 15, 5, 0)');
  c.fillStyle = s; c.fillRect(px, cy + 64, T, 16);
}

/** The awning's shadow on the counter top (drawn after the counter row). */
export function awningShadow(c: C, w: number): void {
  const y = 2 * T + 10, sh = c.createLinearGradient(0, y, 0, y + 14);
  sh.addColorStop(0, 'rgba(30, 15, 5, 0.3)'); sh.addColorStop(1, 'rgba(30, 15, 5, 0)');
  c.fillStyle = sh; c.fillRect(0, y, w * T, 14);
}

/** Awning finish: fold shading per stripe/panel and a rim light along the lower edge. */
export function awningFinish(c: C, th: VenueTheme, w: number): void {
  const W = w * T, aTop = 62, aBot = 2 * T + 6;
  if (th.awning === 'stripes') {
    for (let i = 0; i * 32 < W; i++) {
      const g = c.createLinearGradient(i * 32, 0, i * 32 + 32, 0);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.18)'); g.addColorStop(0.6, 'rgba(255, 255, 255, 0)'); g.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
      c.fillStyle = g; c.fillRect(i * 32, aTop, 32, aBot - aTop);
      c.beginPath(); c.arc(i * 32 + 16, aBot, 16, 0, Math.PI); c.fill();
    }
    c.strokeStyle = 'rgba(255, 244, 214, 0.85)'; c.lineWidth = 2;
    for (let i = 0; i * 32 < W; i++) { c.beginPath(); c.arc(i * 32 + 16, aBot, 15, Math.PI * 0.12, Math.PI * 0.88); c.stroke(); }
  } else {
    const g = c.createLinearGradient(0, aTop, 0, aBot);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.14)'); g.addColorStop(0.5, 'rgba(255, 255, 255, 0.06)'); g.addColorStop(1, 'rgba(0, 0, 0, 0.1)');
    c.fillStyle = g; c.fillRect(0, aTop, W, aBot - aTop - 4);
    c.fillStyle = th.awning === 'lanterns' ? 'rgba(255, 200, 120, 0.5)' : 'rgba(255, 244, 214, 0.55)';
    c.fillRect(0, aBot - 6, W, 1.5);
  }
}

/** Warm pools of light on the floor (pendant lights over the room) and a soft glow along the counter. */
export function lightPools(c: C, w: number, h: number, warm: string): void {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let x = 2; x < w - 1; x += 4) for (let y = 5; y < h - 1; y += 4) {
    const cx = (x + 0.5) * T, cy = (y + 0.5) * T, g = c.createRadialGradient(cx, cy, 8, cx, cy, 2.6 * T);
    g.addColorStop(0, warm); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = g; c.fillRect(cx - 2.6 * T, cy - 2.6 * T, 5.2 * T, 5.2 * T);
  }
  const g = c.createLinearGradient(0, 4 * T, 0, 5.5 * T);
  g.addColorStop(0, warm); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = g; c.fillRect(T, 4 * T, (w - 2) * T, 1.5 * T);
  c.restore();
}
