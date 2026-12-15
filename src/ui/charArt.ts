// Character illustration kit (IMPROVEMENTS P1 art pass): shaded chibi bodies with outlined, gradient-lit heads,
// highlighted eyes, blush, eyebrows and a mouth that carries the mood, six hairstyles, outfit details per role, and
// walk / work bounce. The sprite atlas (atlas.ts) bakes these once per pose at the backing-store scale, so the extra
// gradients cost nothing per frame. World px, (wx, wy) = the agent's anchor (feet centre ≈ wy + 18).
import { rr, shade, shadow } from './venueArt';

export type HairStyle = 'short' | 'bob' | 'bun' | 'curly' | 'spiky' | 'ponytail' | 'slick';
export type Mood = 'happy' | 'calm' | 'focused';

const INK = '#2b1a0e';

/** Rounded capsule between two points (limbs). */
function capsule(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, w: number): void {
  c.lineCap = 'round'; c.lineWidth = w;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  c.lineCap = 'butt';
}

/** Soft vertical light: lighter at the top-left, darker at the bottom-right. */
function lit(c: CanvasRenderingContext2D, base: string, x: number, y: number, w: number, h: number): CanvasGradient {
  const g = c.createLinearGradient(x, y, x + w * 0.6, y + h);
  g.addColorStop(0, shade(base, 0.22)); g.addColorStop(0.55, base); g.addColorStop(1, shade(base, -0.22));
  return g;
}

export interface LegSpec { color: string; shoe: string; seated: boolean; ph: number; y: number }

/** Trousers with rounded shoes; a walk swings them by ph ∈ [-1, 1]. y = top of the legs. */
export function legs(c: CanvasRenderingContext2D, wx: number, s: LegSpec): void {
  const { color, shoe, seated, ph, y } = s;
  if (seated) {
    c.fillStyle = lit(c, color, wx - 10, y, 20, 8); rr(c, wx - 10, y, 20, 8, 4); c.fill();
    c.fillStyle = shoe; c.beginPath(); c.ellipse(wx - 7, y + 8.5, 4, 2.4, 0, 0, Math.PI * 2); c.ellipse(wx + 7, y + 8.5, 4, 2.4, 0, 0, Math.PI * 2); c.fill();
    return;
  }
  for (const side of [-1, 1] as const) {
    const sw = side * -ph * 3, lx = wx + side * 4.2 + sw;
    c.strokeStyle = shade(color, side < 0 ? -0.08 : 0.04); capsule(c, lx, y + 1, lx, y + 8.5, 6.4);
    c.fillStyle = shoe; c.beginPath(); c.ellipse(lx + side * 0.6, y + 10.3, 4.1, 2.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.28)'; c.beginPath(); c.ellipse(lx - 1, y + 9.4, 1.6, 0.8, 0, 0, Math.PI * 2); c.fill();
  }
}

export interface TorsoSpec { color: string; x: number; y: number; w: number; h: number; r: number }

/** The torso: gradient-lit rounded body with a darker outline and a soft belly highlight. */
export function torso(c: CanvasRenderingContext2D, t: TorsoSpec): void {
  c.fillStyle = lit(c, t.color, t.x, t.y, t.w, t.h);
  rr(c, t.x, t.y, t.w, t.h, t.r); c.fill();
  c.strokeStyle = shade(t.color, -0.38); c.lineWidth = 1.2; c.stroke();
  c.fillStyle = 'rgba(255, 255, 255, 0.16)';
  c.beginPath(); c.ellipse(t.x + t.w * 0.33, t.y + t.h * 0.3, t.w * 0.18, t.h * 0.22, -0.4, 0, Math.PI * 2); c.fill();
}

/** Arms with hands; `swing` moves them opposite to the legs, `lift` raises the hand on side `liftSide`. */
export function arms(c: CanvasRenderingContext2D, wx: number, y: number, sleeve: string, skin: string, halfW: number,
  swing: number, lift = 0, liftSide: 1 | -1 = 1): void {
  for (const side of [-1, 1] as const) {
    const up = side === liftSide ? lift : 0;
    const sx = wx + side * (halfW - 0.5), sy = y + 1;
    const hx = wx + side * (halfW + 1.6 + up * 0.25), hy = y + 9 + side * swing * 1.8 - up;
    c.strokeStyle = shade(sleeve, -0.12); capsule(c, sx, sy, hx, hy - 1.5, 5.2);
    c.fillStyle = skin; c.beginPath(); c.arc(hx, hy, 2.7, 0, Math.PI * 2); c.fill();
    c.strokeStyle = shade(skin, -0.3); c.lineWidth = 0.8; c.stroke();
  }
}

export interface HeadSpec {
  x: number; y: number; r: number; face: 1 | -1; skin: string; hair: string; style: HairStyle; mood: Mood;
  /** draw hair (false under a toque / visor that covers it) */
  bare?: boolean; glasses?: boolean;
}

/** Back hair (behind the head): bob sides, ponytail, bun shadow. */
function hairBack(c: CanvasRenderingContext2D, h: HeadSpec): void {
  const { x, y, r, face, hair, style } = h;
  c.fillStyle = shade(hair, -0.12);
  if (style === 'bob') { rr(c, x - r - 1.6, y - r * 0.6, r * 2 + 3.2, r * 1.45, r * 0.6); c.fill(); }
  if (style === 'ponytail') {
    c.beginPath(); c.ellipse(x - face * (r + 2.5), y - 1, 3.6, 6.5, face * 0.5, 0, Math.PI * 2); c.fill();
  }
}

/** Front hair: the head clipped above a wavy fringe, plus per-style extras and a sheen. */
function hairFront(c: CanvasRenderingContext2D, h: HeadSpec): void {
  const { x, y, r, face, hair, style } = h;
  const part = face * 1.4;
  c.save();
  c.beginPath(); c.arc(x, y, r + 1.4, 0, Math.PI * 2); c.clip();
  c.fillStyle = lit(c, hair, x - r, y - r, r * 2, r);
  c.beginPath();
  const fy = y - r * 0.28;
  c.moveTo(x - r - 2, y + (style === 'bob' ? r * 0.35 : -r * 0.05));
  if (style === 'spiky') {
    for (let i = 0; i <= 6; i++) c.lineTo(x - r + (i * 2 * r) / 6 + part, fy - (i % 2 ? 3.2 : 0.4));
  } else if (style === 'slick') {
    c.quadraticCurveTo(x - r * 0.2 + part, fy - 4, x + r + 2, fy + 1);
  } else {
    for (let i = 0; i <= 4; i++) {
      const fx = x - r * 0.85 + (i * r * 1.7) / 4 + part;
      c.quadraticCurveTo(fx - r * 0.2, fy + (i % 2 ? 2.4 : -0.4), fx, fy + (i % 2 ? 0.6 : 1.6));
    }
  }
  c.lineTo(x + r + 2, y + (style === 'bob' ? r * 0.35 : -r * 0.05));
  c.lineTo(x + r + 2, y - r - 3); c.lineTo(x - r - 2, y - r - 3); c.closePath(); c.fill();
  c.restore();
  c.fillStyle = hair;
  if (style === 'bun') {
    c.beginPath(); c.arc(x - face * 1, y - r - 2.6, 4.2, 0, Math.PI * 2); c.fill();
    c.strokeStyle = shade(hair, -0.35); c.lineWidth = 0.9; c.stroke();
  } else if (style === 'curly') {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (1.02 + (i / 6) * 0.96);
      c.beginPath(); c.arc(x + Math.cos(a) * (r + 0.3), y + Math.sin(a) * (r + 0.3), 2.9, 0, Math.PI * 2); c.fill();
    }
  }
  // sheen
  c.strokeStyle = 'rgba(255, 255, 255, 0.38)'; c.lineWidth = 1.3; c.lineCap = 'round';
  c.beginPath(); c.arc(x, y, r - 2.2, Math.PI * 1.22, Math.PI * 1.42); c.stroke();
  c.lineCap = 'butt';
}

/** Face: eyes with highlights, brows, blush and a mood mouth. Features shift toward the facing side. */
function faceFeatures(c: CanvasRenderingContext2D, h: HeadSpec): void {
  const { x, y, r, face, hair, mood } = h;
  const fx = x + face * r * 0.2, ey = y + r * 0.02, dx = r * 0.36;
  for (const s of [-1, 1]) {
    const ex = fx + s * dx;
    if (mood === 'focused') {   // looking down at the work: soft closed arcs
      c.strokeStyle = INK; c.lineWidth = 1.3; c.lineCap = 'round';
      c.beginPath(); c.arc(ex, ey - 0.4, 1.8, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); c.lineCap = 'butt';
    } else {
      c.fillStyle = INK; c.beginPath(); c.ellipse(ex, ey, 1.75, 2.35, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(ex + 0.6, ey - 0.9, 0.75, 0, Math.PI * 2); c.fill();
    }
    c.strokeStyle = shade(hair, -0.2); c.lineWidth = 1; c.lineCap = 'round';
    c.beginPath(); c.moveTo(ex - 1.6, ey - 3.6 - (mood === 'happy' ? 0.3 : 0)); c.lineTo(ex + 1.6, ey - 3.9); c.stroke(); c.lineCap = 'butt';
    c.fillStyle = 'rgba(255, 110, 110, 0.32)'; c.beginPath(); c.ellipse(ex + s * 1.4, ey + 3.1, 2.1, 1.3, 0, 0, Math.PI * 2); c.fill();
  }
  const my = y + r * 0.48;
  c.strokeStyle = '#8a3b2a'; c.lineWidth = 1.2; c.lineCap = 'round';
  if (mood === 'happy') {
    c.fillStyle = '#a8433a'; c.beginPath(); c.arc(fx, my - 0.6, 2.3, 0.08 * Math.PI, 0.92 * Math.PI); c.closePath(); c.fill();
  } else if (mood === 'calm') {
    c.beginPath(); c.arc(fx, my - 1.4, 2.2, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke();
  } else {
    c.beginPath(); c.moveTo(fx - 1.4, my); c.lineTo(fx + 1.4, my); c.stroke();
  }
  c.lineCap = 'butt';
}

/** The whole head: ears, gradient skin with outline, hair, features, optional glasses. */
export function head(c: CanvasRenderingContext2D, h: HeadSpec): void {
  const { x, y, r, skin } = h;
  if (!h.bare) hairBack(c, h);
  c.fillStyle = shade(skin, -0.08);
  c.beginPath(); c.arc(x - r * 0.95, y + 1, 2.6, 0, Math.PI * 2); c.arc(x + r * 0.95, y + 1, 2.6, 0, Math.PI * 2); c.fill();
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r * 1.05);
  g.addColorStop(0, shade(skin, 0.18)); g.addColorStop(0.7, skin); g.addColorStop(1, shade(skin, -0.12));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = shade(skin, -0.35); c.lineWidth = 1.1; c.stroke();
  if (!h.bare) hairFront(c, h);
  faceFeatures(c, h);
  if (h.glasses) {
    const fx = x + h.face * r * 0.2, dx = r * 0.36;
    c.strokeStyle = '#3a2b4a'; c.lineWidth = 1.1;
    c.beginPath(); c.arc(fx - dx, y, 2.9, 0, Math.PI * 2); c.moveTo(fx + dx + 2.9, y); c.arc(fx + dx, y, 2.9, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(fx - dx + 2.9, y - 0.5); c.lineTo(fx + dx - 2.9, y - 0.5); c.stroke();
  }
}

/**
 * Tall pleated toque: a band with vertical pleat shading and a puffed top lit from the upper left.
 * (x, y) = head centre, r = head radius.
 */
export function toque(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const bandY = y - r - 5.5, bandH = 7.5, bw = r * 1.75;
  // puff: four lobes behind a dome
  const top = bandY - 9;
  const g = c.createRadialGradient(x - 5, top - 5, 1, x, top, 16);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.75, '#f2f0ec'); g.addColorStop(1, '#d9d4cc');
  c.fillStyle = g; c.strokeStyle = 'rgba(80, 60, 40, 0.35)'; c.lineWidth = 1;
  c.beginPath();
  c.arc(x - bw * 0.42, top + 2, 6.2, 0, Math.PI * 2); c.moveTo(x + bw * 0.42 + 6.2, top + 2); c.arc(x + bw * 0.42, top + 2, 6.2, 0, Math.PI * 2);
  c.moveTo(x + 7.5, top - 2.5); c.arc(x, top - 2.5, 7.5, 0, Math.PI * 2);
  c.fill(); c.stroke();
  c.fillStyle = g; c.fillRect(x - bw / 2 + 0.5, top + 2, bw - 1, bandY - top);
  // band
  c.fillStyle = '#fbfaf7'; rr(c, x - bw / 2, bandY, bw, bandH, 2.5); c.fill();
  c.strokeStyle = 'rgba(80, 60, 40, 0.35)'; c.stroke();
  c.strokeStyle = 'rgba(120, 100, 80, 0.28)'; c.lineWidth = 1;
  for (let i = 1; i < 5; i++) { const px = x - bw / 2 + (i * bw) / 5; c.beginPath(); c.moveTo(px, bandY - 6); c.lineTo(px, bandY + bandH - 1); c.stroke(); }
  c.fillStyle = 'rgba(255, 255, 255, 0.9)'; c.beginPath(); c.ellipse(x - 4, top - 5, 2.6, 1.6, -0.5, 0, Math.PI * 2); c.fill();
}

/** Small round buttons down a jacket. */
export function buttons(c: CanvasRenderingContext2D, x: number, y0: number, n: number, gap: number, color: string): void {
  c.fillStyle = color;
  for (let i = 0; i < n; i++) { c.beginPath(); c.arc(x, y0 + i * gap, 1.1, 0, Math.PI * 2); c.fill(); }
}

/**
 * The chef-owner (player): accent jacket, a white apron with neck straps and a bow tied at the back, a gold
 * neckerchief, a pleated toque. A walk hops 3 px and swings legs and arms every 10 ticks.
 */
export function drawOwner(c: CanvasRenderingContext2D, wx: number, wy: number, accent: string, face: 1 | -1 = 1, walk = 0): void {
  const ph = walk > 0 ? Math.sin((walk / 10) * Math.PI) : 0;
  shadow(c, wx, wy + 19, 16, 6);
  legs(c, wx, { color: '#3b2a1e', shoe: '#1f140c', seated: false, ph, y: wy + 8.5 });
  const y = wy - Math.abs(ph) * 3;
  // apron bow behind the waist, on the side away from the facing direction
  const bx = wx - face * 12.5, by = y + 6;
  c.fillStyle = '#ecebe6'; c.strokeStyle = 'rgba(80, 60, 40, 0.4)'; c.lineWidth = 0.9;
  c.beginPath(); c.ellipse(bx - face * 2.5, by - 2, 3.4, 2.2, -0.5 * face, 0, Math.PI * 2); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(bx - face * 2.5, by + 2.2, 3.2, 2, 0.5 * face, 0, Math.PI * 2); c.fill(); c.stroke();
  torso(c, { color: accent, x: wx - 13, y: y - 6, w: 26, h: 23, r: 9 });
  // apron: gradient bib + skirt, neck straps, waist band and a front pocket
  const ag = c.createLinearGradient(wx - 9, y - 1, wx + 9, y + 16);
  ag.addColorStop(0, '#ffffff'); ag.addColorStop(1, '#e4e1da');
  c.fillStyle = ag; rr(c, wx - 9, y - 1, 18, 17, 4); c.fill();
  c.strokeStyle = 'rgba(80, 60, 40, 0.35)'; c.lineWidth = 1; c.stroke();
  c.strokeStyle = '#f4f2ec'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(wx - 7, y - 0.5); c.lineTo(wx - 4.5, y - 6); c.moveTo(wx + 7, y - 0.5); c.lineTo(wx + 4.5, y - 6); c.stroke();
  c.fillStyle = '#d9d5cc'; c.fillRect(wx - 12.5, y + 4.5, 25, 2.4);
  c.strokeStyle = 'rgba(80, 60, 40, 0.3)'; c.lineWidth = 1; rr(c, wx - 4, y + 9, 8, 5, 1.5); c.stroke();
  c.fillStyle = '#ffd166'; c.beginPath(); c.moveTo(wx - 6, y - 6); c.lineTo(wx + 6, y - 6); c.lineTo(wx, y - 1); c.closePath(); c.fill();
  arms(c, wx, y - 3, accent, '#f5d2b0', 13, ph);
  head(c, { x: wx, y: y - 15, r: 11, face, skin: '#f5d2b0', hair: '#5a3418', style: 'short', mood: 'happy' });
  toque(c, wx, y - 15, 11);
}

export { shadow };
