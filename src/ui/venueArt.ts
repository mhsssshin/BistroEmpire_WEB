// Vector placeholder art for venues (ARCHITECTURE §5, OPEN Q4 fallback: everything drawn in code until the atlas
// lands). All functions draw in world logical pixels (1 tile = 64). 2.5D: objects have a top face and a darker
// front face; their sort key is the tile row they stand on.
import { drawMenuIcon } from './menuArt';
import { t } from '../data/locales';
import type { DecorKind, PadDef, VenueDef } from '../data/types';
import { formatCash } from './format';

export const T = 64;

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour. */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

export function shadow(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  c.fillStyle = 'rgba(40, 20, 5, 0.22)';
  c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); c.fill();
}

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// ---------------------------------------------------------------- static layer

export function drawStaticVenue(c: CanvasRenderingContext2D, v: VenueDef): void {
  const { w, h } = v.layout.size;
  const p = v.palette;
  const map = v.layout.map;
  const at = (x: number, y: number) => map[y]?.[x] ?? '#';

  // plaza paving
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    c.fillStyle = shade(p.floor, (x + y) % 2 ? -0.04 : 0.03);
    c.fillRect(x * T, y * T, T, T);
    c.fillStyle = shade(p.floor, -0.12);
    c.fillRect(x * T, y * T + T - 2, T, 2);
    c.fillRect(x * T + T - 2, y * T, 2, T);
  }
  // service lane boards (row behind the counter is the cart; the lane is the first walkable row)
  const lane = 3;
  for (let x = 1; x < w - 1; x++) {
    c.fillStyle = shade('#b07a45', x % 2 ? -0.05 : 0.02);
    c.fillRect(x * T, lane * T, T, T);
    c.fillStyle = shade('#b07a45', -0.25);
    for (let k = 1; k < 4; k++) c.fillRect(x * T, lane * T + k * 16, T, 1.5);
  }
  // back wall: shop front with windows
  c.fillStyle = p.wall;
  c.fillRect(0, 0, w * T, 2 * T);
  c.fillStyle = shade(p.wall, -0.18);
  for (let y = 8; y < 2 * T; y += 16) for (let x = (y / 16) % 2 ? 0 : 24; x < w * T; x += 48) c.fillRect(x, y, 2, 14);
  for (let y = 16; y < 2 * T; y += 16) c.fillRect(0, y, w * T, 1.5);
  c.fillStyle = '#ffe9b3';
  for (const wx of [1.2, 5.2, 13.6, 17.2]) { rr(c, wx * T, 10, 1.6 * T, 44, 6); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,0.35)';
  for (const wx of [1.2, 5.2, 13.6, 17.2]) c.fillRect(wx * T + 10, 16, 18, 32);
  // awning stripes with a scalloped edge
  const aTop = 62, aBot = 2 * T + 6;
  for (let i = 0; i * 32 < w * T; i++) {
    c.fillStyle = i % 2 ? '#fff4dc' : p.accent;
    c.fillRect(i * 32, aTop, 32, aBot - aTop);
    c.beginPath(); c.arc(i * 32 + 16, aBot, 16, 0, Math.PI); c.fill();
  }
  c.fillStyle = 'rgba(0,0,0,0.12)';
  c.fillRect(0, aTop, w * T, 6);
  // counter row (cart body): top face + front face
  const cy = 2 * T;
  for (let x = 0; x < w; x++) {
    const ch = at(x, 2);
    // wall cells in the cart row are its closed side cabinets: same body, no work surface
    c.fillStyle = ch === '#' ? '#b98552' : '#e0b07a'; c.fillRect(x * T, cy + 10, T, 34);
    c.fillStyle = '#8a5530'; c.fillRect(x * T, cy + 44, T, 20);
    c.fillStyle = '#6d4123'; c.fillRect(x * T, cy + 44, T, 3);
    if (ch === 'R') drawRegister(c, x, 2, p.accent2);
  }
  // side planters and the street fence
  for (let y = 3; y < h - 1; y++) for (const x of [0, w - 1]) drawPlanter(c, x, y);
  for (let x = 0; x < w; x++) {
    if (at(x, h - 1) === 'D') {
      c.fillStyle = p.accent2; rr(c, x * T + 4, (h - 1) * T + 6, T - 8, T - 12, 6); c.fill();
      c.fillStyle = shade(p.accent2, 0.3);
      for (let k = 0; k < 3; k++) c.fillRect(x * T + 10, (h - 1) * T + 16 + k * 12, T - 20, 4);
    } else drawFence(c, x, h - 1);
  }
  for (const d of v.layout.decor) if (d.tierFromStar === undefined) drawDecor(c, d.kind, d.pos.x, d.pos.y, p.accent);
  // OPEN SHOP sign on the awning (decorative; the first input starts the game, PRD §2.2)
  const sx = (w * T) / 2, sy = 34;
  c.fillStyle = '#5a3418'; rr(c, sx - 120, sy - 22, 240, 46, 10); c.fill();
  c.fillStyle = '#fff4dc'; rr(c, sx - 112, sy - 16, 224, 34, 8); c.fill();
  c.fillStyle = '#5a3418';
  c.font = `800 24px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(t('world.open-shop'), sx, sy + 2);
}

function drawRegister(c: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  const px = x * T, py = y * T;
  c.fillStyle = '#3d3d46'; rr(c, px + 10, py - 6, 44, 34, 6); c.fill();
  c.fillStyle = '#7fd1b9'; c.fillRect(px + 16, py, 32, 12);
  c.fillStyle = color; rr(c, px + 8, py + 24, 48, 16, 4); c.fill();
  c.fillStyle = '#2b2b33';
  for (let k = 0; k < 3; k++) c.fillRect(px + 16 + k * 12, py + 16, 8, 4);
}

function drawPlanter(c: CanvasRenderingContext2D, x: number, y: number): void {
  const px = x * T, py = y * T;
  c.fillStyle = '#7a4a26'; c.fillRect(px + 4, py + 30, T - 8, 30);
  c.fillStyle = '#5e3818'; c.fillRect(px + 4, py + 54, T - 8, 6);
  c.fillStyle = '#4f9a4a';
  for (const [ox, oy, r] of [[18, 26, 14], [36, 20, 16], [48, 30, 12], [28, 36, 12]] as const) {
    c.beginPath(); c.arc(px + ox, py + oy, r, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = '#6fbf5f';
  c.beginPath(); c.arc(px + 32, py + 16, 8, 0, Math.PI * 2); c.fill();
}

function drawFence(c: CanvasRenderingContext2D, x: number, y: number): void {
  const px = x * T, py = y * T;
  c.fillStyle = '#9b6a3c';
  c.fillRect(px, py + 18, T, 8); c.fillRect(px, py + 38, T, 8);
  c.fillStyle = '#7d5330';
  for (const ox of [6, 30, 54]) c.fillRect(px + ox - 3, py + 8, 6, 48);
}

function drawDecor(c: CanvasRenderingContext2D, kind: DecorKind, x: number, y: number, accent: string): void {
  const px = x * T, py = y * T;
  switch (kind) {
    case 'crate':
      c.fillStyle = '#a86f3a'; c.fillRect(px + 10, py + 14, 44, 40);
      c.strokeStyle = '#6d4123'; c.lineWidth = 3; c.strokeRect(px + 10, py + 14, 44, 40);
      c.beginPath(); c.moveTo(px + 10, py + 14); c.lineTo(px + 54, py + 54); c.stroke();
      c.fillStyle = '#f2b632'; c.beginPath(); c.arc(px + 24, py + 12, 7, 0, Math.PI * 2); c.arc(px + 38, py + 10, 7, 0, Math.PI * 2); c.fill();
      break;
    case 'menu-board':
      c.fillStyle = '#5a3418'; c.fillRect(px + 6, py + 4, 52, 44);
      c.fillStyle = '#2f3b34'; c.fillRect(px + 10, py + 8, 44, 36);
      c.fillStyle = '#fff4dc';
      for (let k = 0; k < 4; k++) c.fillRect(px + 15, py + 13 + k * 8, k % 2 ? 26 : 34, 3);
      break;
    case 'plant':
      c.fillStyle = '#c0603a'; c.fillRect(px + 18, py + 34, 28, 24);
      c.fillStyle = '#4f9a4a';
      for (const [ox, oy, r] of [[24, 26, 12], [40, 24, 12], [32, 14, 12]] as const) { c.beginPath(); c.arc(px + ox, py + oy, r, 0, Math.PI * 2); c.fill(); }
      break;
    case 'lamp':
      c.fillStyle = '#2f2f36'; c.fillRect(px + 29, py - 20, 6, 70);
      c.fillStyle = accent; c.beginPath(); c.arc(px + 32, py - 22, 11, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255, 230, 150, 0.35)'; c.beginPath(); c.arc(px + 32, py - 22, 20, 0, Math.PI * 2); c.fill();
      break;
    case 'umbrella': case 'bench':
      break; // star-tier decor (T16)
  }
}

// ---------------------------------------------------------------- dynamic objects

export function drawStation(c: CanvasRenderingContext2D, icon: string, level: number, x: number, y: number, accent: string, tier = 0): void {
  const px = x * T, py = y * T;
  if (level <= 0) {
    // covered slot waiting for its pad
    c.fillStyle = '#9a8f84'; rr(c, px + 6, py + 2, T - 12, 42, 8); c.fill();
    c.fillStyle = '#857a70'; c.fillRect(px + 6, py + 30, T - 12, 14);
    c.fillStyle = '#4a433d'; rr(c, px + 24, py + 12, 16, 14, 3); c.fill();
    c.strokeStyle = '#4a433d'; c.lineWidth = 3;
    c.beginPath(); c.arc(px + 32, py + 12, 6, Math.PI, 0); c.stroke();
    return;
  }
  // appliance body
  c.fillStyle = '#3f4650'; rr(c, px + 4, py - 4, T - 8, 48, 8); c.fill();
  c.fillStyle = '#2b3038'; c.fillRect(px + 4, py + 30, T - 8, 14);
  c.fillStyle = accent; c.fillRect(px + 4, py + 30, T - 8, 3);
  switch (icon) {
    case 'skewers':
      c.fillStyle = '#ff7b39'; c.fillRect(px + 10, py + 4, T - 20, 22);
      c.strokeStyle = '#1e1e22'; c.lineWidth = 2;
      for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(px + 12, py + 7 + k * 4.5); c.lineTo(px + T - 12, py + 7 + k * 4.5); c.stroke(); }
      for (const ox of [20, 32, 44]) {
        c.strokeStyle = '#e8d3a8'; c.beginPath(); c.moveTo(px + ox - 6, py + 22); c.lineTo(px + ox + 6, py + 4); c.stroke();
        c.fillStyle = '#9c4a1c'; c.beginPath(); c.arc(px + ox, py + 13, 4.5, 0, Math.PI * 2); c.fill();
      }
      break;
    case 'tacos':
      c.fillStyle = '#5a5f68'; c.fillRect(px + 10, py + 4, T - 20, 22);
      for (const ox of [22, 42]) {
        c.fillStyle = '#f2c14e'; c.beginPath(); c.arc(px + ox, py + 19, 10, Math.PI, 0); c.fill();
        c.fillStyle = '#5aa846'; c.fillRect(px + ox - 7, py + 14, 14, 3);
      }
      break;
    case 'lemonade':
      c.fillStyle = 'rgba(255, 240, 120, 0.9)'; rr(c, px + 16, py - 14, 32, 38, 8); c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = 2; rr(c, px + 16, py - 14, 32, 38, 8); c.stroke();
      c.fillStyle = '#f7e35b'; c.beginPath(); c.arc(px + 32, py - 2, 6, 0, Math.PI * 2); c.fill();
      break;
    case 'churros':
      c.fillStyle = '#c9a227'; c.fillRect(px + 10, py + 4, T - 20, 22);
      c.strokeStyle = '#8a4f1d'; c.lineWidth = 5; c.lineCap = 'round';
      for (const ox of [20, 32, 44]) { c.beginPath(); c.moveTo(px + ox - 4, py + 22); c.lineTo(px + ox + 4, py + 6); c.stroke(); }
      c.lineCap = 'butt';
      break;
    default:
      // venues 2–5 (T17): a lit work top with three of the dish on it
      c.fillStyle = shade(accent, 0.55); c.fillRect(px + 10, py + 4, T - 20, 22);
      for (const [ox, s] of [[20, 0.6], [44, 0.6], [32, 0.8]] as const) {
        c.save(); c.translate(px + ox, py + 15); c.scale(s, s); drawMenuIcon(c, icon, 0, 0); c.restore();
      }
  }
  if (tier > 0) drawStationTier(c, px, py, tier);
}

/** Milestone look (placeholder deco until the art pass, T10): metal trim by tier and one star per milestone. */
const TIER_TRIM = ['', '#cd7f32', '#d8dde3', '#ffd166', '#7fe3ff'];
function drawStationTier(c: CanvasRenderingContext2D, px: number, py: number, tier: number): void {
  const trim = TIER_TRIM[Math.min(4, tier)] ?? '#ffd166';
  c.strokeStyle = trim; c.lineWidth = 3;
  rr(c, px + 5.5, py - 2.5, T - 11, 45, 7); c.stroke();
  c.fillStyle = trim; c.fillRect(px + 4, py + 38, T - 8, 5);
  for (let i = 0; i < tier; i++) {
    const sx = px + T / 2 + (i - (tier - 1) / 2) * 12, sy = py + 35;
    c.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? 5 : 2.2, a = -Math.PI / 2 + (k * Math.PI) / 5;
      if (k === 0) c.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); else c.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
    }
    c.closePath(); c.fillStyle = '#fff3b0'; c.fill(); c.strokeStyle = '#7a4a10'; c.lineWidth = 1; c.stroke();
  }
}

export function drawTable(c: CanvasRenderingContext2D, x: number, y: number): void {
  const cx = x * T + T / 2, cy = y * T + T / 2;
  shadow(c, cx, cy + 18, 30, 10);
  // stools left and right
  for (const ox of [-30, 30]) {
    c.fillStyle = '#7d5330'; c.fillRect(cx + ox - 3, cy + 2, 6, 16);
    c.fillStyle = '#d9572b'; c.beginPath(); c.ellipse(cx + ox, cy + 2, 11, 7, 0, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = '#6d4123'; c.fillRect(cx - 4, cy - 4, 8, 22);
  c.fillStyle = '#b98a5a'; c.beginPath(); c.ellipse(cx, cy - 2, 26, 14, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f5ead6'; c.beginPath(); c.ellipse(cx, cy - 6, 25, 13, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(217, 87, 43, 0.55)'; c.lineWidth = 2;
  c.beginPath(); c.ellipse(cx, cy - 6, 18, 9, 0, 0, Math.PI * 2); c.stroke();
}

/** Build pad: glowing tile with the effect icon and the price. pulse ∈ [0,1] (render time only). */
export function drawPad(c: CanvasRenderingContext2D, pad: PadDef, cost: number, pulse: number, accent: string): void {
  const px = pad.pos.x * T, py = pad.pos.y * T;
  c.fillStyle = `rgba(255, 214, 102, ${0.25 + 0.2 * pulse})`;
  rr(c, px + 2, py + 2, T - 4, T - 4, 10); c.fill();
  c.strokeStyle = accent; c.lineWidth = 3; c.setLineDash([8, 6]); c.lineDashOffset = -pulse * 14;
  rr(c, px + 4, py + 4, T - 8, T - 8, 9); c.stroke();
  c.setLineDash([]);
  c.fillStyle = '#5a3418';
  const e = pad.effect;
  c.save(); c.translate(px + T / 2, py + 22);
  if (e.kind === 'unlock-table') { c.beginPath(); c.ellipse(0, 0, 13, 7, 0, 0, Math.PI * 2); c.fill(); c.fillRect(-2, 0, 4, 10); }
  else if (e.kind === 'hire') { c.beginPath(); c.arc(0, -2, 7, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(0, 14, 11, Math.PI, 0); c.fill(); }
  else { c.fillRect(-11, -6, 22, 14); c.fillRect(-7, -11, 14, 5); }
  c.restore();
  const label = formatCash(cost);
  c.font = `800 21px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const tw = c.measureText(label).width + 14;
  c.fillStyle = '#5a3418'; rr(c, px + T / 2 - tw / 2, py + 36, tw, 26, 8); c.fill();
  c.fillStyle = '#fff4dc'; c.fillText(label, px + T / 2, py + 50);
}

/** Owner placeholder (T05 replaces with the animated Player). */
export function drawOwner(c: CanvasRenderingContext2D, wx: number, wy: number, accent: string, face: 1 | -1 = 1, walk = 0): void {
  // walk cycle: a small hop and leg swing every 10 ticks while moving
  const ph = walk > 0 ? Math.sin((walk / 10) * Math.PI) : 0;
  const hop = -Math.abs(ph) * 3;
  shadow(c, wx, wy + 18, 16, 6);
  c.fillStyle = '#3b2a1e';
  c.fillRect(wx - 9 + ph * 3, wy + 10, 7, 10); c.fillRect(wx + 2 - ph * 3, wy + 10, 7, 10);
  wy += hop;
  c.fillStyle = accent; rr(c, wx - 13, wy - 6, 26, 24, 9); c.fill();
  c.fillStyle = '#ffffff'; rr(c, wx - 9, wy - 2, 18, 16, 4); c.fill(); // apron
  c.fillStyle = '#f5d2b0'; c.beginPath(); c.arc(wx, wy - 14, 11, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffffff'; rr(c, wx - 10, wy - 34, 20, 14, 5); c.fill();
  c.beginPath(); c.arc(wx - 6, wy - 34, 6, 0, Math.PI * 2); c.arc(wx + 6, wy - 34, 6, 0, Math.PI * 2); c.arc(wx, wy - 37, 6, 0, Math.PI * 2); c.fill();
  const ex = face * 2;
  c.fillStyle = '#2b1a0e'; c.fillRect(wx - 5 + ex, wy - 16, 3, 3); c.fillRect(wx + 2 + ex, wy - 16, 3, 3);
}
