// Venue environments (T26 art pass, PRD v1.1 §3.2 palettes): each venue draws its own floor, service lane, back wall,
// windows, awning, counter, side edging, street edge and shop sign in code (OPEN Q4: code for environment). Everything
// here is drawn once into the static layer (Renderer.ensureStatic), so detail costs nothing per frame.
// World logical pixels, 1 tile = 64.
import type { VenuePalette } from '../data/types';
import { T, rr, shade } from './venueArt';

type Floor = 'paving' | 'checker' | 'grid' | 'deck' | 'marble';
type Lane = 'planks' | 'chequer' | 'boards' | 'tatami' | 'parquet';
type Wall = 'bricks' | 'panels' | 'neon' | 'siding' | 'stone';
type Awning = 'stripes' | 'canopy' | 'lanterns' | 'noren' | 'marquee';
type Edge = 'planter' | 'booth' | 'lantern-post' | 'bollard' | 'topiary';
type Street = 'picket' | 'chrome' | 'string-lights' | 'rope' | 'gold-rail';

export interface VenueTheme {
  floor: Floor; lane: Lane; wall: Wall; awning: Awning; edge: Edge; street: Street;
  /** Counter: work surface, side cabinet, front face, trim strip. */
  counter: { top: string; side: string; front: string; trim: string };
  sign: { bg: string; fg: string; border: string; glow?: string };
  /** Tables: cloth/top, rim, inner line, stool seat, legs. */
  table: { top: string; rim: string; line: string; seat: string; leg: string };
}

const THEMES: Record<string, VenueTheme> = {
  // warm wood + mustard yellow: a street cart on stone paving
  'street-cart': { floor: 'paving', lane: 'planks', wall: 'bricks', awning: 'stripes', edge: 'planter', street: 'picket',
    counter: { top: '#e0b07a', side: '#b98552', front: '#8a5530', trim: '#6d4123' },
    sign: { bg: '#fff4dc', fg: '#5a3418', border: '#5a3418' },
    table: { top: '#f5ead6', rim: '#b98a5a', line: 'rgba(217, 87, 43, 0.55)', seat: '#d9572b', leg: '#7d5330' } },
  // cream tile + cherry red: chrome-trimmed diner
  'corner-diner': { floor: 'checker', lane: 'chequer', wall: 'panels', awning: 'canopy', edge: 'booth', street: 'chrome',
    counter: { top: '#f7f2e8', side: '#b81f33', front: '#d7263d', trim: '#c9d1d9' },
    sign: { bg: '#d7263d', fg: '#ffffff', border: '#c9d1d9' },
    table: { top: '#ffffff', rim: '#c9d1d9', line: 'rgba(215, 38, 61, 0.6)', seat: '#d7263d', leg: '#8f9aa5' } },
  // deep indigo + amber lanterns: a night market stall row
  'night-market': { floor: 'grid', lane: 'boards', wall: 'neon', awning: 'lanterns', edge: 'lantern-post', street: 'string-lights',
    counter: { top: '#8b5a3c', side: '#5a3626', front: '#4a2c20', trim: '#ffb347' },
    sign: { bg: '#1b1c45', fg: '#ffd27a', border: '#ff5d8f', glow: '#ffb347' },
    table: { top: '#a0704c', rim: '#5a3626', line: 'rgba(255, 179, 71, 0.6)', seat: '#ffb347', leg: '#2a1c16' } },
  // aqua slate + coral: a harbour sushi bar on a timber deck
  'harbor-sushi': { floor: 'deck', lane: 'tatami', wall: 'siding', awning: 'noren', edge: 'bollard', street: 'rope',
    counter: { top: '#ead5ab', side: '#a98256', front: '#8c6844', trim: '#5c4128' },
    sign: { bg: '#f4eadb', fg: '#2f4a52', border: '#ff7f6b' },
    table: { top: '#ead5ab', rim: '#8c6844', line: 'rgba(47, 74, 82, 0.5)', seat: '#ff7f6b', leg: '#5c4128' } },
  // marble white + champagne gold: the skyline bistro
  'skyline-bistro': { floor: 'marble', lane: 'parquet', wall: 'stone', awning: 'marquee', edge: 'topiary', street: 'gold-rail',
    counter: { top: '#f6f4ef', side: '#3a393f', front: '#2d2c31', trim: '#d4af37' },
    sign: { bg: '#1d1c20', fg: '#e9cf7a', border: '#d4af37' },
    table: { top: '#ffffff', rim: '#d4af37', line: 'rgba(212, 175, 55, 0.7)', seat: '#3a393f', leg: '#b8962e' } },
};

/** Venue ids with their own environment theme (tests: every venue has one). */
export const THEMED_VENUES: readonly string[] = Object.keys(THEMES);

export function themeOf(venueId: string): VenueTheme {
  return THEMES[venueId] ?? THEMES['street-cart']!;
}

/** Deterministic per-tile noise (art only; never used by the sim). */
export function hash(x: number, y: number, k = 0): number {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function disc(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
}

// ---------------------------------------------------------------- floor and lane

export function drawFloorTile(c: CanvasRenderingContext2D, th: VenueTheme, p: VenuePalette, x: number, y: number): void {
  const px = x * T, py = y * T;
  switch (th.floor) {
    case 'paving':
      c.fillStyle = shade(p.floor, (x + y) % 2 ? -0.04 : 0.03); c.fillRect(px, py, T, T);
      c.fillStyle = shade(p.floor, -0.12); c.fillRect(px, py + T - 2, T, 2); c.fillRect(px + T - 2, py, 2, T);
      return;
    case 'checker': {
      // diner floor: big cream / cherry-tinted checks, each split into four small tiles
      for (let k = 0; k < 4; k++) {
        const qx = px + (k % 2) * 32, qy = py + (k >> 1) * 32;
        c.fillStyle = (x * 2 + (k % 2) + y * 2 + (k >> 1)) % 2 ? shade(p.floor, -0.02) : '#ecc6bf';
        c.fillRect(qx, qy, 32, 32);
      }
      c.fillStyle = 'rgba(120, 40, 40, 0.10)'; c.fillRect(px, py + T - 1, T, 1); c.fillRect(px + T - 1, py, 1, T);
      return;
    }
    case 'grid':
      c.fillStyle = shade(p.floor, (x + y) % 2 ? -0.05 : 0.02); c.fillRect(px, py, T, T);
      c.fillStyle = 'rgba(255, 179, 71, 0.14)'; c.fillRect(px, py, T, 1.5); c.fillRect(px, py, 1.5, T);
      if (hash(x, y) > 0.82) { c.fillStyle = 'rgba(255, 93, 143, 0.12)'; disc(c, px + 20 + hash(x, y, 1) * 24, py + 20 + hash(x, y, 2) * 24, 9); }
      return;
    case 'deck':
      // timber deck: three planks a tile, staggered seams and nail heads
      for (let k = 0; k < 3; k++) {
        const ry = py + k * (T / 3);
        c.fillStyle = shade(p.floor, (y * 3 + k) % 2 ? -0.03 : 0.04); c.fillRect(px, ry, T, T / 3);
        c.fillStyle = shade(p.floor, -0.25); c.fillRect(px, ry + T / 3 - 1.5, T, 1.5);
        if ((x + k + y) % 3 === 0) { c.fillRect(px + 30, ry, 1.5, T / 3); }
        c.fillStyle = shade(p.floor, 0.25); c.fillRect(px + 4, ry + 9, 2, 2); c.fillRect(px + T - 6, ry + 9, 2, 2);
      }
      return;
    case 'marble': {
      c.fillStyle = shade(p.floor, (x + y) % 2 ? -0.03 : 0.02); c.fillRect(px, py, T, T);
      c.strokeStyle = 'rgba(120, 112, 100, 0.22)'; c.lineWidth = 1.2;
      c.beginPath();
      const a = hash(x, y), b = hash(x, y, 3);
      c.moveTo(px, py + a * T); c.bezierCurveTo(px + 20, py + b * T, px + 40, py + a * T * 0.6, px + T, py + b * T);
      c.stroke();
      c.fillStyle = 'rgba(212, 175, 55, 0.35)'; c.fillRect(px, py + T - 1.5, T, 1.5); c.fillRect(px + T - 1.5, py, 1.5, T);
      return;
    }
  }
}

export function drawLaneTile(c: CanvasRenderingContext2D, th: VenueTheme, x: number, y: number): void {
  const px = x * T, py = y * T;
  switch (th.lane) {
    case 'planks':
      c.fillStyle = shade('#b07a45', x % 2 ? -0.05 : 0.02); c.fillRect(px, py, T, T);
      c.fillStyle = shade('#b07a45', -0.25);
      for (let k = 1; k < 4; k++) c.fillRect(px, py + k * 16, T, 1.5);
      return;
    case 'chequer':
      for (let k = 0; k < 16; k++) {
        c.fillStyle = ((k % 4) + (k >> 2) + x) % 2 ? '#2a2a30' : '#f4f1ea';
        c.fillRect(px + (k % 4) * 16, py + (k >> 2) * 16, 16, 16);
      }
      return;
    case 'boards':
      c.fillStyle = shade('#5b3a2a', x % 2 ? -0.06 : 0.03); c.fillRect(px, py, T, T);
      c.fillStyle = 'rgba(0, 0, 0, 0.35)'; for (let k = 1; k < 4; k++) c.fillRect(px, py + k * 16, T, 1.5);
      c.fillStyle = 'rgba(255, 179, 71, 0.16)'; c.fillRect(px + 8, py + 4, T - 16, 4);
      return;
    case 'tatami':
      c.fillStyle = shade('#cdb98a', x % 2 ? -0.04 : 0.02); c.fillRect(px, py, T, T);
      c.fillStyle = 'rgba(90, 70, 30, 0.18)'; for (let k = 4; k < T; k += 6) c.fillRect(px + k, py + 4, 1, T - 8);
      c.fillStyle = '#2f4a52'; c.fillRect(px, py, T, 4); c.fillRect(px, py + T - 4, T, 4);
      return;
    case 'parquet':
      // herringbone walnut with a gold inlay along the counter
      c.fillStyle = '#6b4a2e'; c.fillRect(px, py, T, T);
      for (let k = 0; k < 4; k++) for (let j = 0; j < 2; j++) {
        c.fillStyle = shade('#6b4a2e', (k + j + x) % 2 ? 0.08 : -0.06);
        if ((k + j) % 2) c.fillRect(px + j * 32 + 2, py + k * 16 + 2, 28, 12); else c.fillRect(px + j * 32 + 9, py + k * 16 + 1, 14, 14);
      }
      c.fillStyle = '#d4af37'; c.fillRect(px, py + 2, T, 2);
      return;
  }
}

// ---------------------------------------------------------------- back wall, windows, awning

export function drawWall(c: CanvasRenderingContext2D, th: VenueTheme, p: VenuePalette, w: number): void {
  const W = w * T, H = 2 * T;
  c.fillStyle = p.wall; c.fillRect(0, 0, W, H);
  const xs = [0.06, 0.26, 0.68, 0.86].map((f) => Math.round(f * w * 10) / 10);
  switch (th.wall) {
    case 'bricks':
      c.fillStyle = shade(p.wall, -0.18);
      for (let y = 8; y < H; y += 16) for (let x = (y / 16) % 2 ? 0 : 24; x < W; x += 48) c.fillRect(x, y, 2, 14);
      for (let y = 16; y < H; y += 16) c.fillRect(0, y, W, 1.5);
      c.fillStyle = '#ffe9b3';
      for (const wx of xs) { rr(c, wx * T, 10, 1.6 * T, 44, 6); c.fill(); }
      c.fillStyle = 'rgba(255,255,255,0.35)';
      for (const wx of xs) c.fillRect(wx * T + 10, 16, 18, 32);
      return;
    case 'panels':
      // cherry wall, cream wainscot band, wide diner windows with blinds
      c.fillStyle = shade(p.wall, 0.08); for (let x = 0; x < W; x += 48) c.fillRect(x, 0, 2, H);
      c.fillStyle = '#c9d1d9'; c.fillRect(0, 56, W, 4);
      for (const wx of xs) {
        c.fillStyle = '#c9d1d9'; rr(c, wx * T - 3, 5, 1.9 * T + 6, 50, 6); c.fill();
        c.fillStyle = '#bfe3f2'; c.fillRect(wx * T, 8, 1.9 * T, 44);
        c.fillStyle = 'rgba(255, 255, 255, 0.55)'; for (let k = 12; k < 50; k += 7) c.fillRect(wx * T, k, 1.9 * T, 2.5);
      }
      return;
    case 'neon':
      // dark stalls with glowing signs (abstract shapes, no text)
      c.fillStyle = shade(p.wall, 0.1); for (let x = 0; x < W; x += 96) c.fillRect(x, 0, 4, H);
      xs.forEach((wx, i) => {
        const col = i % 2 ? p.accent2 : p.accent;
        c.save(); c.shadowColor = col; c.shadowBlur = 14; c.strokeStyle = col; c.lineWidth = 4;
        rr(c, wx * T, 12, 1.6 * T, 36, 10); c.stroke();
        c.fillStyle = col;
        if (i % 2) { disc(c, wx * T + 0.8 * T, 30, 9); } else { c.fillRect(wx * T + 18, 26, 1.6 * T - 36, 8); }
        c.restore();
      });
      return;
    case 'siding':
      c.fillStyle = shade(p.wall, -0.15); for (let y = 10; y < H; y += 12) c.fillRect(0, y, W, 2);
      for (const wx of xs) {
        const cx = wx * T + 0.8 * T;
        c.fillStyle = '#c7b28a'; disc(c, cx, 30, 24);
        c.fillStyle = '#9ad1d4'; disc(c, cx, 30, 18);
        c.fillStyle = 'rgba(255, 255, 255, 0.5)'; disc(c, cx - 6, 24, 5);
        c.fillStyle = '#ff7f6b'; c.fillRect(cx - 18, 30, 36, 2); // a horizon line
      }
      return;
    case 'stone':
      c.fillStyle = shade(p.wall, 0.08);
      for (let y = 0; y < H; y += 32) for (let x = (y / 32) % 2 ? 0 : 40; x < W; x += 80) c.fillRect(x, y, 2, 32);
      for (let y = 32; y < H; y += 32) c.fillRect(0, y, W, 1.5);
      // tall arched windows onto the skyline at dusk
      for (const wx of xs) {
        const x0 = wx * T, ww = 1.6 * T;
        c.fillStyle = '#d4af37'; c.beginPath(); c.moveTo(x0 - 3, 58); c.lineTo(x0 - 3, 26); c.arc(x0 + ww / 2, 26, ww / 2 + 3, Math.PI, 0); c.lineTo(x0 + ww + 3, 58); c.fill();
        const g = c.createLinearGradient(0, 0, 0, 56); g.addColorStop(0, '#3a2f5c'); g.addColorStop(1, '#f2a65a');
        c.fillStyle = g; c.beginPath(); c.moveTo(x0, 56); c.lineTo(x0, 26); c.arc(x0 + ww / 2, 26, ww / 2, Math.PI, 0); c.lineTo(x0 + ww, 56); c.fill();
        c.fillStyle = '#26243a';
        for (let k = 0; k < 6; k++) { const bh = 10 + hash(k, Math.round(wx * 10)) * 22; c.fillRect(x0 + k * (ww / 6), 56 - bh, ww / 6 - 1, bh); }
        c.fillStyle = '#ffe9a8';
        for (let k = 0; k < 6; k++) if (hash(k, 7, Math.round(wx * 10)) > 0.4) c.fillRect(x0 + k * (ww / 6) + 4, 48, 2, 2);
      }
      return;
  }
}

export function drawAwning(c: CanvasRenderingContext2D, th: VenueTheme, p: VenuePalette, w: number): void {
  const W = w * T, aTop = 62, aBot = 2 * T + 6;
  switch (th.awning) {
    case 'stripes':
      for (let i = 0; i * 32 < W; i++) {
        c.fillStyle = i % 2 ? '#fff4dc' : p.accent;
        c.fillRect(i * 32, aTop, 32, aBot - aTop);
        c.beginPath(); c.arc(i * 32 + 16, aBot, 16, 0, Math.PI); c.fill();
      }
      c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, aTop, W, 6);
      return;
    case 'canopy':
      c.fillStyle = p.accent; c.fillRect(0, aTop, W, aBot - aTop - 4);
      c.fillStyle = shade(p.accent, -0.2); c.fillRect(0, aBot - 10, W, 6);
      c.fillStyle = '#ffffff'; c.fillRect(0, aTop + 8, W, 3); c.fillRect(0, aBot - 16, W, 3);
      c.fillStyle = '#c9d1d9'; c.fillRect(0, aBot - 4, W, 5);
      c.fillStyle = 'rgba(0,0,0,0.15)'; c.fillRect(0, aTop, W, 5);
      return;
    case 'lanterns':
      c.fillStyle = '#3a2418'; c.fillRect(0, aTop + 4, W, 12);
      c.strokeStyle = 'rgba(30, 20, 10, 0.9)'; c.lineWidth = 2;
      c.beginPath();
      for (let x = 0; x <= W; x += 64) { c.moveTo(x, aTop + 16); c.quadraticCurveTo(x + 32, aTop + 40, x + 64, aTop + 16); }
      c.stroke();
      for (let x = 32, i = 0; x < W; x += 64, i++) {
        const col = i % 2 ? p.accent2 : p.accent, ly = aTop + 44;
        c.fillStyle = 'rgba(255, 190, 90, 0.22)'; disc(c, x, ly, 24);
        c.fillStyle = col; c.beginPath(); c.ellipse(x, ly, 13, 16, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(0, 0, 0, 0.25)'; c.fillRect(x - 13, ly - 1, 26, 2);
        c.fillStyle = '#2b1a10'; c.fillRect(x - 6, ly - 19, 12, 4); c.fillRect(x - 6, ly + 15, 12, 4);
      }
      return;
    case 'noren':
      c.fillStyle = '#6b4a2e'; c.fillRect(0, aTop, W, 10);
      for (let x = 0, i = 0; x < W; x += 48, i++) {
        c.fillStyle = i % 2 ? '#2f4a52' : '#3b5d66'; c.fillRect(x + 2, aTop + 10, 44, aBot - aTop - 14);
        c.fillStyle = 'rgba(255, 255, 255, 0.10)'; c.fillRect(x + 2, aTop + 10, 44, 4);
        if (i % 3 === 1) { c.fillStyle = p.accent; disc(c, x + 24, aTop + 38, 9); c.fillStyle = '#3b5d66'; disc(c, x + 27, aTop + 36, 5); }
      }
      return;
    case 'marquee':
      c.fillStyle = '#1d1c20'; c.fillRect(0, aTop, W, aBot - aTop - 10);
      c.fillStyle = p.accent;
      for (let i = 0; i * 24 < W; i++) { c.beginPath(); c.arc(i * 24 + 12, aBot - 10, 12, 0, Math.PI); c.fill(); }
      c.fillStyle = '#1d1c20';
      for (let i = 0; i * 24 < W; i++) { c.beginPath(); c.arc(i * 24 + 12, aBot - 10, 8, 0, Math.PI); c.fill(); }
      c.fillStyle = p.accent; c.fillRect(0, aTop + 4, W, 3);
      for (let x = 12; x < W; x += 24) {
        c.fillStyle = 'rgba(255, 233, 160, 0.3)'; disc(c, x, aTop + 26, 7);
        c.fillStyle = '#fff3c4'; disc(c, x, aTop + 26, 3.5);
      }
      return;
  }
}

/** One cell of the counter row: work surface + front face; side cabinets (walls in the row) have no surface. */
export function drawCounterCell(c: CanvasRenderingContext2D, th: VenueTheme, x: number, cabinet: boolean): void {
  const px = x * T, cy = 2 * T, k = th.counter;
  c.fillStyle = cabinet ? k.side : k.top; c.fillRect(px, cy + 10, T, 34);
  if (th.counter.top === '#f6f4ef' && !cabinet) {   // marble top: a vein per cell
    c.strokeStyle = 'rgba(120, 112, 100, 0.25)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(px, cy + 18 + hash(x, 2) * 16); c.quadraticCurveTo(px + 32, cy + 14, px + T, cy + 20 + hash(x, 5) * 16); c.stroke();
  }
  c.fillStyle = k.front; c.fillRect(px, cy + 44, T, 20);
  c.fillStyle = k.trim; c.fillRect(px, cy + 44, T, 3);
  if (th.awning === 'canopy') { c.fillStyle = 'rgba(255, 255, 255, 0.25)'; c.fillRect(px, cy + 52, T, 2); }
}

// ---------------------------------------------------------------- side edging and the street edge

export function drawEdge(c: CanvasRenderingContext2D, th: VenueTheme, p: VenuePalette, x: number, y: number): void {
  const px = x * T, py = y * T;
  switch (th.edge) {
    case 'planter':
      c.fillStyle = '#7a4a26'; c.fillRect(px + 4, py + 30, T - 8, 30);
      c.fillStyle = '#5e3818'; c.fillRect(px + 4, py + 54, T - 8, 6);
      c.fillStyle = '#4f9a4a';
      for (const [ox, oy, r] of [[18, 26, 14], [36, 20, 16], [48, 30, 12], [28, 36, 12]] as const) disc(c, px + ox, py + oy, r);
      c.fillStyle = '#6fbf5f'; disc(c, px + 32, py + 16, 8);
      return;
    case 'booth':
      // red vinyl booth backs with chrome caps along the side walls
      c.fillStyle = shade(p.accent, -0.35); rr(c, px + 16, py + 6, T - 32, T - 12, 8); c.fill();
      c.fillStyle = shade(p.accent, -0.1); rr(c, px + 19, py + 9, T - 38, T - 18, 6); c.fill();
      c.fillStyle = 'rgba(255, 255, 255, 0.22)'; c.fillRect(px + 22, py + 12, 3, T - 24);
      c.fillStyle = '#c9d1d9'; c.fillRect(px + 16, py + 4, T - 32, 3);
      return;
    case 'lantern-post':
      c.fillStyle = '#2a1c16'; c.fillRect(px + 28, py + 4, 8, T - 8);
      c.fillStyle = '#1a1112'; c.fillRect(px + 22, py + T - 10, 20, 6);
      if (y % 2 === 0) {
        c.fillStyle = 'rgba(255, 179, 71, 0.22)'; disc(c, px + 32, py + 24, 22);
        c.fillStyle = (y >> 1) % 2 ? p.accent2 : p.accent; c.beginPath(); c.ellipse(px + 32, py + 24, 11, 14, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#2a1c16'; c.fillRect(px + 27, py + 8, 10, 3); c.fillRect(px + 27, py + 37, 10, 3);
      }
      return;
    case 'bollard':
      c.fillStyle = 'rgba(0, 0, 0, 0.2)'; c.beginPath(); c.ellipse(px + 32, py + 50, 16, 6, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#39474d'; rr(c, px + 20, py + 18, 24, 32, 6); c.fill();
      c.fillStyle = '#4f6168'; c.beginPath(); c.ellipse(px + 32, py + 18, 15, 7, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#d9c39a'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(px + 32, py - 4); c.quadraticCurveTo(px + 40, py + 10, px + 32, py + 26); c.quadraticCurveTo(px + 24, py + 44, px + 32, py + T + 4); c.stroke();
      return;
    case 'topiary':
      c.fillStyle = '#f3f0ea'; rr(c, px + 16, py + 34, 32, 24, 4); c.fill();
      c.fillStyle = '#d4af37'; c.fillRect(px + 16, py + 34, 32, 3);
      c.fillStyle = '#3e7d4a'; disc(c, px + 32, py + 22, 17);
      c.fillStyle = '#56a063'; disc(c, px + 27, py + 17, 7);
      return;
  }
}

export function drawStreetEdge(c: CanvasRenderingContext2D, th: VenueTheme, p: VenuePalette, x: number, y: number): void {
  const px = x * T, py = y * T;
  switch (th.street) {
    case 'picket':
      c.fillStyle = '#9b6a3c'; c.fillRect(px, py + 18, T, 8); c.fillRect(px, py + 38, T, 8);
      c.fillStyle = '#7d5330'; for (const ox of [6, 30, 54]) c.fillRect(px + ox - 3, py + 8, 6, 48);
      return;
    case 'chrome':
      c.fillStyle = shade(p.floor, -0.08); c.fillRect(px, py + 30, T, 34);
      c.fillStyle = '#c9d1d9'; c.fillRect(px, py + 14, T, 6); c.fillRect(px, py + 34, T, 4);
      c.fillStyle = '#8f9aa5'; for (const ox of [8, 40]) c.fillRect(px + ox, py + 14, 4, 40);
      return;
    case 'string-lights':
      c.fillStyle = '#20214a'; c.fillRect(px, py + 30, T, 34);
      c.fillStyle = '#3a2418'; c.fillRect(px, py + 26, T, 6);
      c.strokeStyle = 'rgba(30, 20, 10, 0.9)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(px, py + 10); c.quadraticCurveTo(px + 32, py + 24, px + T, py + 10); c.stroke();
      for (const [ox, oy, i] of [[12, 15, 0], [32, 17, 1], [52, 15, 2]] as const) {
        const col = (x + i) % 2 ? p.accent2 : p.accent;
        c.fillStyle = 'rgba(255, 200, 120, 0.25)'; disc(c, px + ox, py + oy + 4, 7);
        c.fillStyle = col; disc(c, px + ox, py + oy + 4, 3.5);
      }
      return;
    case 'rope':
      // dock edge: a strip of harbour water under a rope rail
      c.fillStyle = '#3c7f8c'; c.fillRect(px, py + 34, T, 30);
      c.fillStyle = 'rgba(255, 255, 255, 0.35)'; c.fillRect(px + 8 + (x % 3) * 10, py + 44, 14, 2); c.fillRect(px + 30 - (x % 2) * 12, py + 54, 16, 2);
      c.fillStyle = '#6b4a2e'; c.fillRect(px + 26, py + 6, 12, 32);
      c.fillStyle = '#7d5a3a'; c.fillRect(px + 26, py + 6, 12, 4);
      c.strokeStyle = '#d9c39a'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(px - 32, py + 14); c.quadraticCurveTo(px, py + 30, px + 32, py + 14); c.quadraticCurveTo(px + 64, py + 30, px + 96, py + 14); c.stroke();
      return;
    case 'gold-rail':
      c.fillStyle = 'rgba(190, 220, 235, 0.35)'; c.fillRect(px, py + 14, T, 36);
      c.fillStyle = 'rgba(255, 255, 255, 0.4)'; c.fillRect(px + 10, py + 18, 3, 28);
      c.fillStyle = p.accent; c.fillRect(px, py + 10, T, 5); c.fillRect(px, py + 48, T, 4);
      c.fillStyle = shade(p.accent, -0.25); c.fillRect(px + T - 4, py + 10, 4, 42);
      return;
  }
}

/** The OPEN SHOP sign on the awning, in the venue's style. */
export function drawSign(c: CanvasRenderingContext2D, th: VenueTheme, text: string, sx: number, sy: number, font: string): void {
  const s = th.sign;
  c.fillStyle = s.border; rr(c, sx - 120, sy - 22, 240, 46, 10); c.fill();
  c.fillStyle = s.bg; rr(c, sx - 112, sy - 16, 224, 34, 8); c.fill();
  c.save();
  if (s.glow) { c.shadowColor = s.glow; c.shadowBlur = 12; }
  c.fillStyle = s.fg;
  c.font = `800 24px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, sx, sy + 2);
  c.restore();
}
