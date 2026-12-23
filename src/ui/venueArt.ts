// Vector placeholder art for venues (ARCHITECTURE §5, OPEN Q4 fallback: everything drawn in code until the atlas
// lands). All functions draw in world logical pixels (1 tile = 64). 2.5D: objects have a top face and a darker
// front face; their sort key is the tile row they stand on.
import { drawMenuIcon } from './menuArt';
import { drawAwning, drawCounterCell, drawEdge, drawFloorTile, drawLaneTile, drawSign, drawStreetEdge, drawWall, themeOf } from './venueEnv';
import { atlas } from './atlas';
import { draw3d } from './sprites3d';
import { drawPart, fillPart, hasEnv, hasPart } from './envArt';
import { awningFinish, awningShadow, counterFinish, floorFinish, laneFinish, lightPools } from './venueFinish';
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

/** Warm light colour per venue for the floor light pools (art pass). */
const WARM: Record<string, string> = {
  'street-cart': 'rgba(255, 226, 160, 0.10)', 'corner-diner': 'rgba(255, 236, 200, 0.10)',
  'night-market': 'rgba(255, 170, 80, 0.13)', 'harbor-sushi': 'rgba(255, 230, 190, 0.09)', 'skyline-bistro': 'rgba(255, 215, 140, 0.11)',
};

export const FONT = '"BEJua", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';   // v1.1: the UI's display font

// ---------------------------------------------------------------- static layer

export function drawStaticVenue(c: CanvasRenderingContext2D, v: VenueDef): void {
  const { w, h } = v.layout.size;
  const p = v.palette;
  const map = v.layout.map;
  const at = (x: number, y: number) => map[y]?.[x] ?? '#';

  const th = themeOf(v.id);
  const painted = hasEnv(v.id);   // D-008 painted textures, vector art as the fallback
  if (!painted || !fillPart(c, v.id, 'floor', 0, 0, w * T, h * T)) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { drawFloorTile(c, th, p, x, y); floorFinish(c, th, p, x, y); }
  }
  // service lane (the first walkable row, in front of the counter)
  const lane = 3;
  if (!painted || !fillPart(c, v.id, 'lane', T, lane * T, (w - 2) * T, T, 0, lane * T)) {
    for (let x = 1; x < w - 1; x++) { drawLaneTile(c, th, x, lane); laneFinish(c, th, x, lane); }
  }
  lightPools(c, w, h, WARM[v.id] ?? WARM['street-cart']!);
  const id = v.id;
  // back wall + windows (painted wall strip, windows placed like the vector art's)
  if (painted && fillPart(c, id, 'wall', 0, 0, w * T, 2 * T)) {
    for (const f of [0.06, 0.26, 0.68, 0.86]) drawPart(c, id, 'window', Math.round(f * w * 10) / 10 * T - 7, 10 - 7);
  } else drawWall(c, th, p, w);
  if (!(painted && fillPart(c, id, 'awning', 0, 62, w * T, 2 * T + 23 - 62, 0, 62))) { drawAwning(c, th, p, w); awningFinish(c, th, w); }
  // counter row: top face + front face; wall cells in the row are closed side cabinets
  for (let x = 0; x < w; x++) {
    const ch = at(x, 2), cab = ch === '#';
    const done = painted && (cab ? drawPart(c, id, 'cabinet', x * T, 2 * T) : fillPart(c, id, 'counter', x * T, 2 * T, T, T, 0, 2 * T));
    if (!done) { drawCounterCell(c, th, x, cab); counterFinish(c, th, x, cab); }
    if (ch === 'R' && !(painted && drawPart(c, id, 'register', x * T, 2 * T - 8))) drawRegister(c, x, 2, p.accent2);
  }
  awningShadow(c, w);
  // side edging and the street edge with the door
  for (let y = 3; y < h - 1; y++) for (const x of [0, w - 1]) {
    const part = (x + y) % 2 && painted && hasPart(id, 'edge2') ? 'edge2' : 'edge';   // alternate planter variants
    if (!(painted && drawPart(c, id, part, x * T, y * T))) drawEdge(c, th, p, x, y);
  }
  for (let x = 0; x < w; x++) {
    if (at(x, h - 1) === 'D') {
      c.fillStyle = p.accent2; rr(c, x * T + 4, (h - 1) * T + 6, T - 8, T - 12, 6); c.fill();
      c.fillStyle = shade(p.accent2, 0.3);
      for (let k = 0; k < 3; k++) c.fillRect(x * T + 10, (h - 1) * T + 16 + k * 12, T - 20, 4);
    } else if (!(painted && drawPart(c, id, 'street', x * T, (h - 1) * T))) drawStreetEdge(c, th, p, x, h - 1);
  }
  for (const d of v.layout.decor) {
    if (d.tierFromStar !== undefined) continue;
    const oy = d.kind === 'lamp' ? -34 : 0;
    if (!(painted && drawPart(c, id, d.kind, d.pos.x * T, d.pos.y * T + oy))) drawDecor(c, d.kind, d.pos.x, d.pos.y, p.accent);
  }
  // OPEN SHOP sign on the awning (decorative; the first input starts the game, PRD §2.2)
  drawSign(c, th, t('world.open-shop'), (w * T) / 2, 34, FONT);
}

function drawRegister(c: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  const px = x * T, py = y * T;
  c.fillStyle = '#3d3d46'; rr(c, px + 10, py - 6, 44, 34, 6); c.fill();
  c.fillStyle = '#7fd1b9'; c.fillRect(px + 16, py, 32, 12);
  c.fillStyle = color; rr(c, px + 8, py + 24, 48, 16, 4); c.fill();
  c.fillStyle = '#2b2b33';
  for (let k = 0; k < 3; k++) c.fillRect(px + 16 + k * 12, py + 16, 8, 4);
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
  // through the sprite atlas (D-008 paint pass); one sprite per icon × locked/unlocked × tier × accent
  const on = level > 0 ? 1 : 0;
  if (on && draw3d(c, `station-${icon}.still.0`, x * T + T / 2, y * T + 58, false, 0.82)) {   // D-009: rendered counter + dish
    if (tier > 0) drawTierStars(c, x * T, y * T, tier);
    return;
  }
  atlas.draw(c, `sn|${icon}|${on}|${tier}|${accent}`, x * T, y * T, -2, -20, T + 4, 70,
    (k) => paintStation(k, icon, on, 0, 0, accent, tier));
}

function paintStation(c: CanvasRenderingContext2D, icon: string, level: number, x: number, y: number, accent: string, tier = 0): void {
  const px = x * T, py = y * T;
  if (level <= 0) {
    // covered slot waiting for its pad: a striped canvas tarp over the appliance, tied with rope, with a lock tag
    c.fillStyle = 'rgba(40, 20, 10, 0.25)'; c.beginPath(); c.ellipse(px + T / 2, py + 44, 28, 6, 0, 0, Math.PI * 2); c.fill();
    c.beginPath();
    c.moveTo(px + 6, py + 44);
    c.quadraticCurveTo(px + 2, py + 10, px + 12, py - 2);
    c.quadraticCurveTo(px + T / 2, py - 10, px + T - 12, py - 2);
    c.quadraticCurveTo(px + T - 2, py + 10, px + T - 6, py + 44);
    for (let k = 0; k < 4; k++) {   // scalloped hem
      const x1 = px + T - 6 - (k + 1) * ((T - 12) / 4);
      c.quadraticCurveTo(x1 + (T - 12) / 8, py + 49, x1, py + 44);
    }
    c.closePath();
    c.fillStyle = '#efe2c8'; c.fill();
    c.save(); c.clip();
    c.fillStyle = 'rgba(217, 87, 43, 0.75)';
    for (let k = -1; k < 4; k++) c.fillRect(px + 8 + k * 14, py - 12, 6, 64);
    c.fillStyle = 'rgba(90, 50, 25, 0.18)';   // folds
    for (const fx of [18, 34, 48]) { c.beginPath(); c.ellipse(px + fx, py + 26, 3, 20, 0.12, 0, Math.PI * 2); c.fill(); }
    c.restore();
    c.strokeStyle = '#8a5a2b'; c.lineWidth = 3;   // rope
    c.beginPath(); c.moveTo(px + 5, py + 22); c.quadraticCurveTo(px + T / 2, py + 28, px + T - 5, py + 22); c.stroke();
    c.fillStyle = '#e0b04a'; rr(c, px + T / 2 - 9, py + 18, 18, 16, 4); c.fill();   // brass lock
    c.strokeStyle = '#e0b04a'; c.lineWidth = 3;
    c.beginPath(); c.arc(px + T / 2, py + 18, 6, Math.PI, 0); c.stroke();
    c.fillStyle = '#6b4518'; c.beginPath(); c.arc(px + T / 2, py + 25, 2.4, 0, Math.PI * 2); c.fill();
    c.fillRect(px + T / 2 - 1, py + 25, 2, 5);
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
  drawTierStars(c, px, py, tier);
}

/** One star per milestone along the appliance front. */
function drawTierStars(c: CanvasRenderingContext2D, px: number, py: number, tier: number): void {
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

/**
 * Table with two stools, in the venue's furniture colours (T26: venueEnv theme). Art pass: lit cushions and top, a
 * gloss arc, a folded napkin and a bud vase (a glowing candle in the night market and the skyline bistro). Drawn
 * through the sprite atlas (one sprite per venue).
 */
export function drawTable(c: CanvasRenderingContext2D, x: number, y: number, venueId = 'street-cart'): void {
  const cx = x * T + T / 2, cy = y * T + T / 2;
  if (draw3d(c, `table-${venueId}.still.0`, cx, cy + 16, false, 1.5)) return;   // D-009: rendered table + stools
  atlas.draw(c, `tb|${venueId}`, cx, cy, -44, -34, 88, 66, (k) => paintTable(k, venueId));
}

function paintTable(c: CanvasRenderingContext2D, venueId: string): void {
  const f = themeOf(venueId).table;
  shadow(c, 0, 18, 32, 10);
  for (const ox of [-30, 30]) {   // stools left and right
    const lg = c.createLinearGradient(ox - 3, 0, ox + 3, 0); lg.addColorStop(0, shade(f.leg, 0.2)); lg.addColorStop(1, shade(f.leg, -0.25));
    c.fillStyle = lg; c.fillRect(ox - 3, 2, 6, 16);
    c.fillStyle = shade(f.seat, -0.3); c.beginPath(); c.ellipse(ox, 4, 11, 7, 0, 0, Math.PI * 2); c.fill();
    const sg = c.createRadialGradient(ox - 4, -1, 1, ox, 2, 12); sg.addColorStop(0, shade(f.seat, 0.3)); sg.addColorStop(1, f.seat);
    c.fillStyle = sg; c.beginPath(); c.ellipse(ox, 2, 11, 6.5, 0, 0, Math.PI * 2); c.fill();
  }
  const pg = c.createLinearGradient(-4, 0, 4, 0); pg.addColorStop(0, shade(f.leg, 0.2)); pg.addColorStop(1, shade(f.leg, -0.25));
  c.fillStyle = pg; c.fillRect(-4, -4, 8, 22);
  c.fillStyle = shade(f.rim, -0.15); c.beginPath(); c.ellipse(0, -1, 26, 14, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = f.rim; c.beginPath(); c.ellipse(0, -3, 26, 13.5, 0, 0, Math.PI * 2); c.fill();
  const tg = c.createRadialGradient(-8, -12, 2, 0, -6, 27); tg.addColorStop(0, shade(f.top, 0.35)); tg.addColorStop(1, shade(f.top, -0.06));
  c.fillStyle = tg; c.beginPath(); c.ellipse(0, -6, 25, 13, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = f.line; c.lineWidth = 2;
  c.beginPath(); c.ellipse(0, -6, 18, 9, 0, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = 'rgba(255, 255, 255, 0.55)'; c.lineWidth = 1.5;
  c.beginPath(); c.ellipse(0, -6, 23, 11.5, 0, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
  // folded napkin, front left
  c.save(); c.translate(-17, -4); c.rotate(-0.35);
  c.fillStyle = 'rgba(40, 20, 5, 0.15)'; c.fillRect(-4, -2.5, 9, 7);
  c.fillStyle = '#ffffff'; c.fillRect(-4.5, -3.5, 9, 7);
  c.fillStyle = '#e6e1d8'; c.beginPath(); c.moveTo(-4.5, -3.5); c.lineTo(4.5, -3.5); c.lineTo(-4.5, 3.5); c.closePath(); c.fill();
  c.restore();
  const candle = venueId === 'night-market' || venueId === 'skyline-bistro';
  if (candle) {   // a small candle with a warm glow, back centre
    const gl = c.createRadialGradient(-2, -19, 1, -2, -19, 12); gl.addColorStop(0, 'rgba(255, 210, 120, 0.55)'); gl.addColorStop(1, 'rgba(255, 210, 120, 0)');
    c.fillStyle = gl; c.beginPath(); c.arc(-2, -19, 12, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f7efe0'; rr(c, -4, -17, 4, 7, 1); c.fill();
    c.fillStyle = '#ffd166'; c.beginPath(); c.ellipse(-2, -19.5, 1.5, 2.6, 0, 0, Math.PI * 2); c.fill();
  } else {        // bud vase with a flower in the seat colour
    c.fillStyle = 'rgba(190, 230, 245, 0.85)'; rr(c, -4, -17, 4.5, 7.5, 2); c.fill();
    c.strokeStyle = '#4f9a4a'; c.lineWidth = 1; c.beginPath(); c.moveTo(-1.8, -16); c.lineTo(-1, -22); c.stroke();
    c.fillStyle = f.seat; c.beginPath(); c.arc(-1, -23, 2.3, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffe066'; c.beginPath(); c.arc(-1, -23, 0.9, 0, Math.PI * 2); c.fill();
  }
}

/** Build pad: glowing tile with the effect icon and the price. pulse ∈ [0,1] (render time only). */
export function drawPad(c: CanvasRenderingContext2D, pad: PadDef, cost: number, pulse: number, accent: string): void {
  const px = pad.pos.x * T, py = pad.pos.y * T;
  // soft glow halo that breathes with the pulse
  c.globalAlpha = 0.55 + 0.45 * pulse;
  atlas.draw(c, 'padglow', px, py, -T * 0.25, -T * 0.25, T * 1.5, T * 1.5, (k) => {
    const gl = k.createRadialGradient(T / 2, T / 2, T * 0.3, T / 2, T / 2, T * 0.75);
    gl.addColorStop(0, 'rgba(255, 214, 102, 0.55)'); gl.addColorStop(1, 'rgba(255, 214, 102, 0)');
    k.fillStyle = gl; k.fillRect(-T * 0.25, -T * 0.25, T * 1.5, T * 1.5);
  });
  c.globalAlpha = 1;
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
