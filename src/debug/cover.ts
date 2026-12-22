// Store covers (T29, STORE_ASSETS_PLAN §1; redrawn for v1.1, D-007), composed from the game's own vector art at full
// cover resolution in the v1.1 in-game look: the busy Street Cart (rugs, baked shade, warm lamp glows) drawn sharp,
// opening onto a dusk skyline (the "Street to Skyline" story), the owner-chef hero with a sizzling tray, two seated
// customers up close with order bubbles, coins and confetti flying, and the title wordmark on a soft glow.
// Only text: the title (CrazyGames cover rules). Test-only (`__be.cover`, ?test=1).
import { VENUES } from '../data/venues';
import { stationById } from '../data/stations';
import { drawCustomer, drawMenuIcon, drawOrderBubble, drawStaff, drawTableCash } from '../ui/agentArt';
import { T, drawStaticVenue, drawStation, drawTable } from '../ui/venueArt';
import { drawOwner } from '../ui/charArt';
import { drawWordmark } from '../ui/wordmark';
import { bakeShade, drawFloorDressing } from '../ui/ambience';

export type CoverKind = 'landscape' | 'portrait' | 'square';

interface Layout {
  w: number; h: number;
  scene: { s: number; x: number; y: number };   // world → cover transform for the background scene
  hero: { x: number; y: number; s: number };     // owner feet anchor and scale
  mark: { x: number; y: number; w: number };
  skyline: 'right' | 'top';
  guests: { x: number; y: number; s: number } | null;   // a close-up table with two customers (cover px, scale)
}

const LAYOUTS: Record<CoverKind, Layout> = {
  // mark.y is nudged down vs the ribboned wordmark so the title alone stays optically centred in the same space
  landscape: { w: 1920, h: 1080, scene: { s: 1.7, x: -90, y: -150 }, hero: { x: 520, y: 1040, s: 8.6 }, mark: { x: 1400, y: 380, w: 880 }, skyline: 'right', guests: { x: 1400, y: 905, s: 4.6 } },
  portrait: { w: 800, h: 1200, scene: { s: 1.35, x: -300, y: 300 }, hero: { x: 300, y: 1150, s: 6.8 }, mark: { x: 400, y: 270, w: 700 }, skyline: 'top', guests: { x: 640, y: 1010, s: 3.2 } },
  square: { w: 800, h: 800, scene: { s: 1.2, x: -200, y: -60 }, hero: { x: 240, y: 790, s: 4.8 }, mark: { x: 400, y: 210, w: 540 }, skyline: 'right', guests: { x: 610, y: 600, s: 2.7 } },
};

/** Deterministic pseudo-random in [0, 1) (art only). */
function rnd(i: number): number { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }

export function drawCover(c: CanvasRenderingContext2D, kind: CoverKind): void {
  const L = LAYOUTS[kind];
  const v = VENUES[0]!;
  // 1. dusk sky behind everything (shows where the scene ends and in the skyline band)
  const sky = c.createLinearGradient(0, 0, 0, L.h);
  sky.addColorStop(0, '#3b2a6b'); sky.addColorStop(0.5, '#c4527a'); sky.addColorStop(1, '#ffb36b');
  c.fillStyle = sky; c.fillRect(0, 0, L.w, L.h);
  // 2. the Street Cart in the v1.1 look, sharp (covers must not be blurry); depth comes from light, not blur
  c.save();
  c.translate(L.scene.x, L.scene.y); c.scale(L.scene.s, L.scene.s);
  const ft = c.fillText, st = c.strokeText;
  c.fillText = () => {}; c.strokeText = () => {};   // covers carry no text but the title
  drawScene(c);
  c.fillText = ft; c.strokeText = st;
  c.restore();
  // warm evening grade, then lamp-like pools of light on the scene
  c.save();
  c.globalCompositeOperation = 'multiply';
  const grade = c.createLinearGradient(0, 0, L.w, L.h);
  grade.addColorStop(0, '#f3d2b4'); grade.addColorStop(1, '#c79aa6');
  c.fillStyle = grade; c.fillRect(0, 0, L.w, L.h);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const x = L.w * (0.1 + 0.2 * i), y = L.h * (0.25 + 0.3 * rnd(i + 7)), r = Math.min(L.w, L.h) * (0.22 + 0.1 * rnd(i + 3));
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255, 190, 110, 0.22)'); g.addColorStop(1, 'rgba(255, 190, 110, 0)');
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  c.restore();
  // vignette keeps the eye on the hero and the title
  const vg = c.createRadialGradient(L.w / 2, L.h / 2, Math.min(L.w, L.h) * 0.4, L.w / 2, L.h / 2, Math.max(L.w, L.h) * 0.78);
  vg.addColorStop(0, 'rgba(0, 0, 0, 0)'); vg.addColorStop(1, 'rgba(35, 12, 30, 0.5)');
  c.fillStyle = vg; c.fillRect(0, 0, L.w, L.h);
  // 3. dusk skyline opening up (the "to Skyline" of the title)
  drawSkyline(c, L);
  // 4. close-up guests at a table, happy and ordering
  if (L.guests) drawGuests(c, L.guests);
  // 5. confetti + coins flying up from the tray
  drawConfetti(c, L);
  drawCoins(c, L);
  // 6. hero: the owner-chef with a tray of sizzling skewers, warm rim light
  c.save();
  c.translate(L.hero.x, L.hero.y); c.scale(L.hero.s, L.hero.s);
  const halo = c.createRadialGradient(0, -28, 4, 0, -28, 60);
  halo.addColorStop(0, 'rgba(255, 228, 160, 0.75)'); halo.addColorStop(0.6, 'rgba(255, 190, 110, 0.25)'); halo.addColorStop(1, 'rgba(255, 190, 110, 0)');
  c.fillStyle = halo; c.beginPath(); c.arc(0, -28, 60, 0, Math.PI * 2); c.fill();
  c.shadowColor = 'rgba(40, 10, 0, 0.45)'; c.shadowBlur = 6; c.shadowOffsetY = 2;
  drawOwner(c, 0, 0, v.palette.accent2, 1, 0);
  c.shadowColor = 'transparent';
  drawTray(c, 22, -6);
  c.restore();
  // 7. title wordmark on a soft dark glow so it reads at thumbnail size over any part of the scene
  c.save();
  const gr = L.mark.w * 0.62;
  const plate = c.createRadialGradient(L.mark.x, L.mark.y, gr * 0.2, L.mark.x, L.mark.y, gr);
  plate.addColorStop(0, 'rgba(30, 12, 40, 0.55)'); plate.addColorStop(1, 'rgba(30, 12, 40, 0)');
  c.fillStyle = plate; c.fillRect(L.mark.x - gr, L.mark.y - gr, 2 * gr, 2 * gr);
  c.shadowColor = 'rgba(40, 15, 5, 0.55)'; c.shadowBlur = 26; c.shadowOffsetY = 10;
  drawWordmark(c, L.mark.x, L.mark.y, L.mark.w, { tagline: false });
  c.restore();
  drawSparkles(c, L);
}

/** A table up close with two seated customers, an order bubble and a cash stack (cover px; world art scaled). */
function drawGuests(c: CanvasRenderingContext2D, g: { x: number; y: number; s: number }): void {
  c.save();
  c.translate(g.x, g.y); c.scale(g.s, g.s);
  const ft = c.fillText; c.fillText = () => {};
  const lg = c.createRadialGradient(0, 0, 4, 0, 0, 80);
  lg.addColorStop(0, 'rgba(255, 214, 150, 0.55)'); lg.addColorStop(1, 'rgba(255, 214, 150, 0)');
  c.fillStyle = lg; c.beginPath(); c.arc(0, 0, 80, 0, Math.PI * 2); c.fill();
  c.translate(-T / 2, -T / 2);
  drawTable(c, 0, 0, 'street-cart');
  drawCustomer(c, T / 2 - 0.53 * T, T / 2 - 4, 1, 1, 0, true);
  drawCustomer(c, T / 2 + 0.53 * T, T / 2 - 4, 4, -1, 0, true);
  drawOrderBubble(c, T / 2 - 0.53 * T, T / 2 - 4, 'tacos', null);
  drawOrderBubble(c, T / 2 + 0.53 * T, T / 2 - 4, 'lemonade', 0.4);
  c.fillText = ft;
  c.restore();
}

const CONF = ['#ff5d73', '#ffd23f', '#3ec1d3', '#7bd389', '#b388eb'];
function drawConfetti(c: CanvasRenderingContext2D, L: Layout): void {
  const span = Math.min(L.w, L.h);
  for (let i = 0; i < 46; i++) {
    const x = L.w * rnd(i + 200), y = L.h * rnd(i + 300) * 0.85;
    const w = span * 0.012, h = span * 0.022;
    c.save(); c.translate(x, y); c.rotate(rnd(i + 400) * Math.PI);
    c.globalAlpha = 0.85; c.fillStyle = CONF[i % CONF.length]!;
    c.fillRect(-w / 2, -h / 2 * (0.4 + rnd(i) * 0.6), w, h * (0.4 + rnd(i) * 0.6));
    c.restore();
  }
}

function drawSparkles(c: CanvasRenderingContext2D, L: Layout): void {
  // a few twinkles just outside the wordmark's corners, never over the letters
  const span = Math.min(L.w, L.h), hw = L.mark.w * 0.56, hh = L.mark.w * 0.24;
  const at: [number, number, number][] = [[-hw, -hh, 1], [hw, -hh * 0.7, 0.7], [hw * 0.96, hh, 1.1], [-hw * 0.92, hh * 1.05, 0.6], [hw * 1.12, 0, 0.5]];
  c.save(); c.fillStyle = '#fff6d0'; c.globalAlpha = 0.95;
  for (const [dx, dy, k] of at) {
    const x = L.mark.x + dx, y = L.mark.y + dy, r = span * 0.011 * k;
    c.beginPath();
    c.moveTo(x, y - r * 2.4); c.quadraticCurveTo(x, y, x + r * 2.4, y); c.quadraticCurveTo(x, y, x, y + r * 2.4);
    c.quadraticCurveTo(x, y, x - r * 2.4, y); c.quadraticCurveTo(x, y, x, y - r * 2.4); c.fill();
  }
  c.restore();
}

/** Venue 1 with its stations, chefs, tables, seated customers and cash (world px). */
function drawScene(c: CanvasRenderingContext2D): void {
  const v = VENUES[0]!;
  drawStaticVenue(c, v);
  drawFloorDressing(c, v);
  bakeShade(c, v);
  v.stations.forEach((id, i) => {
    const slot = v.layout.stationSlots[id], st = stationById(id);
    if (!slot || !st) return;
    drawStation(c, st.icon, 25, slot.pos.x, slot.pos.y, v.palette.accent, 1 + (i % 2));
    drawStaff(c, slot.pos.x * T + T / 2, slot.pos.y * T + 4, 'chef', 1, 4 + i * 3, true);
  });
  v.layout.tables.forEach((tb, i) => {
    drawTable(c, tb.pos.x, tb.pos.y, v.id);
    const face = i % 2 ? -1 : 1;
    const x = tb.pos.x * T + T / 2 - face * 0.53 * T, y = tb.pos.y * T + T / 2 - 4;
    drawCustomer(c, x, y, i, face as 1 | -1, 0, true);
    const st = stationById(v.stations[i % v.stations.length] ?? '');
    if (st && i % 3 !== 2) drawOrderBubble(c, x, y, st.icon, 0.8 - i * 0.1);
    if (i % 3 === 2) drawTableCash(c, tb.pos.x, tb.pos.y, 400, false, 3);   // its amount label is suppressed
  });
  drawStaff(c, 11.5 * T, 8.2 * T, 'runner', -1, 6, false);
  drawStaff(c, 16.5 * T, 4.2 * T, 'cashier', -1, 0, false);
}

function drawSkyline(c: CanvasRenderingContext2D, L: Layout): void {
  c.save();
  const right = L.skyline === 'right';
  const x0 = right ? L.w * 0.55 : 0, y0 = right ? 0 : 0, w = right ? L.w * 0.45 : L.w, h = right ? L.h : L.h * 0.42;
  const fade = right ? c.createLinearGradient(x0, 0, L.w, 0) : c.createLinearGradient(0, h, 0, 0);
  fade.addColorStop(0, 'rgba(58, 40, 92, 0)'); fade.addColorStop(0.45, 'rgba(58, 40, 92, 0.75)'); fade.addColorStop(1, 'rgba(40, 28, 70, 0.95)');
  c.fillStyle = fade; c.fillRect(x0, y0, w, h);
  // towers, tallest toward the outer edge; a hazy far row first for depth
  const base = right ? L.h * 0.72 : h;
  for (let i = 0; i < 18; i++) {
    const f = i / 17, bw = (right ? w : L.w) / 14;
    const bx = right ? x0 + w * 0.1 + f * w * 0.9 : f * L.w;
    const bh = base * (right ? 0.35 + f * 0.35 : 0.5) * (0.6 + rnd(i + 90) * 0.6);
    c.fillStyle = `rgba(92, 64, 130, ${right ? 0.2 + f * 0.45 : 0.6})`;
    c.fillRect(bx, base - bh, bw, bh + (right ? L.h : 0));
  }
  const n = right ? 14 : 12;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    const bw = (right ? w : L.w) / n * (0.75 + rnd(i) * 0.4);
    const bx = right ? x0 + f * w * 0.98 : f * L.w * 0.98;
    const bh = (right ? 0.25 + f * 0.5 : 0.35 + rnd(i + 9) * 0.5) * base * (0.7 + rnd(i + 3) * 0.4);
    const a = right ? 0.25 + f * 0.7 : 0.85;
    c.fillStyle = `rgba(34, 24, 58, ${a})`;
    c.fillRect(bx, base - bh, bw, bh + (right ? L.h : 0));
    c.fillStyle = `rgba(255, 221, 140, ${a * 0.9})`;
    for (let wy = base - bh + 14; wy < base - 8; wy += 22) for (let wx = bx + 8; wx < bx + bw - 10; wx += 18) {
      if (rnd(wx * 0.37 + wy * 0.11) > 0.45) c.fillRect(wx, wy, 7, 10);
    }
  }
  // champagne-gold spire with a beacon (Skyline Grand Bistro)
  const sx = right ? L.w * 0.93 : L.w * 0.86, sb = base - base * (right ? 0.78 : 0.82);
  c.fillStyle = 'rgba(34, 24, 58, 0.95)'; c.fillRect(sx - 38, sb, 76, right ? L.h : base - sb);
  c.fillStyle = '#e9c46a';
  c.beginPath(); c.moveTo(sx - 38, sb); c.lineTo(sx, sb - base * 0.12); c.lineTo(sx + 38, sb); c.closePath(); c.fill();
  const bc = c.createRadialGradient(sx, sb - base * 0.12, 0, sx, sb - base * 0.12, 60);
  bc.addColorStop(0, 'rgba(255, 240, 190, 0.9)'); bc.addColorStop(1, 'rgba(255, 240, 190, 0)');
  c.fillStyle = bc; c.fillRect(sx - 60, sb - base * 0.12 - 60, 120, 120);
  c.restore();
}

function drawCoins(c: CanvasRenderingContext2D, L: Layout): void {
  const hx = L.hero.x + 14 * L.hero.s, hy = L.hero.y - 34 * L.hero.s;
  const span = Math.min(L.w, L.h);
  for (let i = 0; i < 12; i++) {
    const ang = -Math.PI / 2 + (rnd(i) - 0.62) * 1.2;   // a fountain straight up from the tray, clear of the guests
    const d = span * (0.12 + rnd(i + 20) * 0.38);
    const x = hx + Math.cos(ang) * d, y = hy + Math.sin(ang) * d * 0.9;
    const r = span * (0.018 + rnd(i + 40) * 0.016);
    const squash = 0.35 + Math.abs(Math.sin(i * 1.7)) * 0.65;   // spinning
    c.save(); c.translate(x, y); c.rotate((rnd(i + 60) - 0.5) * 0.8);
    c.fillStyle = 'rgba(255, 220, 120, 0.35)'; c.beginPath(); c.ellipse(0, 0, r * 1.6 * squash, r * 1.6, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#c98a12'; c.beginPath(); c.ellipse(0, r * 0.12, r * squash, r, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffd23f'; c.beginPath(); c.ellipse(0, 0, r * squash, r, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff2b8'; c.beginPath(); c.ellipse(-r * 0.3 * squash, -r * 0.3, r * 0.25 * squash, r * 0.35, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  }
}

/** A round tray with three sizzling skewers, held at hand height (owner-local px). */
function drawTray(c: CanvasRenderingContext2D, x: number, y: number): void {
  c.fillStyle = 'rgba(0, 0, 0, 0.2)'; c.beginPath(); c.ellipse(x + 1, y + 3, 17, 6, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#c9d1d9'; c.beginPath(); c.ellipse(x, y, 17, 6, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#eef2f5'; c.beginPath(); c.ellipse(x, y - 1, 14, 4.5, 0, 0, Math.PI * 2); c.fill();
  for (const [ox, oy] of [[-6, -4], [0, -6], [6, -4]] as const) {
    c.save(); c.translate(x + ox, y + oy); c.scale(0.55, 0.55); drawMenuIcon(c, 'skewers', 0, 0); c.restore();
  }
  // steam
  c.strokeStyle = 'rgba(255, 255, 255, 0.7)'; c.lineWidth = 1.2; c.lineCap = 'round';
  for (const ox of [-5, 1, 7]) {
    c.beginPath(); c.moveTo(x + ox, y - 11); c.bezierCurveTo(x + ox - 3, y - 15, x + ox + 3, y - 18, x + ox, y - 22); c.stroke();
  }
}

/** Render a cover to a PNG data URL; `scale` renders it larger natively (the 2:3 video's first frame is 1080×1620). */
export function coverPng(kind: CoverKind, scale = 1): string {
  const L = LAYOUTS[kind];
  const cv = document.createElement('canvas');
  cv.width = Math.round(L.w * scale); cv.height = Math.round(L.h * scale);
  const c = cv.getContext('2d');
  if (!c) return '';
  c.scale(scale, scale);
  drawCover(c, kind);
  return cv.toDataURL('image/png');
}
