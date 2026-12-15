// Store covers (T29, STORE_ASSETS_PLAN §1), composed from the game's own vector art at full cover resolution: the
// Street Cart scene (golden hour) fading into a skyline silhouette, the owner-chef hero holding a skewer tray, flying
// coins and the title wordmark. Only text: the title (CrazyGames cover rules). Test-only (`__be.cover`, ?test=1).
import { VENUES } from '../data/venues';
import { stationById } from '../data/stations';
import { drawCustomer, drawMenuIcon, drawOrderBubble, drawStaff, drawTableCash } from '../ui/agentArt';
import { T, drawStaticVenue, drawStation, drawTable } from '../ui/venueArt';
import { drawOwner } from '../ui/charArt';
import { drawWordmark } from '../ui/wordmark';

export type CoverKind = 'landscape' | 'portrait' | 'square';

interface Layout {
  w: number; h: number;
  scene: { s: number; x: number; y: number };   // world → cover transform for the background scene
  hero: { x: number; y: number; s: number };     // owner feet anchor and scale
  mark: { x: number; y: number; w: number };
  skyline: 'right' | 'top';
}

const LAYOUTS: Record<CoverKind, Layout> = {
  // mark.y is nudged down vs the ribboned wordmark so the title alone stays optically centred in the same space
  landscape: { w: 1920, h: 1080, scene: { s: 1.55, x: -60, y: -120 }, hero: { x: 560, y: 1010, s: 8.2 }, mark: { x: 1390, y: 517, w: 860 }, skyline: 'right' },
  portrait: { w: 800, h: 1200, scene: { s: 1.25, x: -260, y: 260 }, hero: { x: 400, y: 1130, s: 6.6 }, mark: { x: 400, y: 293, w: 700 }, skyline: 'top' },
  square: { w: 800, h: 800, scene: { s: 1.1, x: -180, y: -20 }, hero: { x: 380, y: 440, s: 4.8 }, mark: { x: 400, y: 668, w: 520 }, skyline: 'right' },
};

/** Deterministic pseudo-random in [0, 1) (art only). */
function rnd(i: number): number { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }

export function drawCover(c: CanvasRenderingContext2D, kind: CoverKind): void {
  const L = LAYOUTS[kind];
  const v = VENUES[0]!;
  // 1. warm sky behind everything
  const sky = c.createLinearGradient(0, 0, 0, L.h);
  sky.addColorStop(0, '#6a4c93'); sky.addColorStop(0.45, '#ff8c61'); sky.addColorStop(1, '#ffd27a');
  c.fillStyle = sky; c.fillRect(0, 0, L.w, L.h);
  // 2. the Street Cart scene, softly out of focus so the hero and title carry the cover
  // drawn sharp into its own layer, then blurred in one draw: a filter on the cover context would blur every one of
  // the scene's thousands of small draws (tile and grain detail) separately, which takes minutes
  const layer = document.createElement('canvas'); layer.width = c.canvas.width; layer.height = c.canvas.height;
  const k = layer.getContext('2d')!;
  k.setTransform(c.getTransform());
  k.translate(L.scene.x, L.scene.y); k.scale(L.scene.s, L.scene.s);
  // covers carry no text but the title: the scene's sign, prices and labels are not drawn
  k.fillText = () => {}; k.strokeText = () => {};
  drawScene(k);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.filter = 'blur(2.5px) saturate(1.15)';
  c.drawImage(layer, 0, 0);
  c.restore();
  // golden-hour light over the scene
  const glow = c.createRadialGradient(L.w * 0.3, L.h * 0.2, 10, L.w * 0.3, L.h * 0.2, L.w * 0.9);
  glow.addColorStop(0, 'rgba(255, 214, 140, 0.35)'); glow.addColorStop(1, 'rgba(120, 50, 20, 0.25)');
  c.fillStyle = glow; c.fillRect(0, 0, L.w, L.h);
  // soft vignette keeps the eye on the hero and the title
  const vg = c.createRadialGradient(L.w / 2, L.h / 2, Math.min(L.w, L.h) * 0.35, L.w / 2, L.h / 2, Math.max(L.w, L.h) * 0.75);
  vg.addColorStop(0, 'rgba(0, 0, 0, 0)'); vg.addColorStop(1, 'rgba(40, 15, 30, 0.45)');
  c.fillStyle = vg; c.fillRect(0, 0, L.w, L.h);
  // 3. skyline silhouette fading in (the "to Skyline" of the title)
  drawSkyline(c, L);
  // 4. coins flying up from the tray
  drawCoins(c, L);
  // 5. hero: the owner-chef with a tray of sizzling skewers
  c.save();
  c.translate(L.hero.x, L.hero.y); c.scale(L.hero.s, L.hero.s);
  const halo = c.createRadialGradient(0, -26, 4, 0, -26, 52);
  halo.addColorStop(0, 'rgba(255, 236, 180, 0.65)'); halo.addColorStop(1, 'rgba(255, 236, 180, 0)');
  c.fillStyle = halo; c.beginPath(); c.arc(0, -26, 52, 0, Math.PI * 2); c.fill();
  drawOwner(c, 0, 0, v.palette.accent2, 1, 0);
  drawTray(c, 22, -6);
  c.restore();
  // 6. title wordmark
  c.save();
  c.shadowColor = 'rgba(40, 15, 5, 0.45)'; c.shadowBlur = 24; c.shadowOffsetY = 8;
  drawWordmark(c, L.mark.x, L.mark.y, L.mark.w, { tagline: false });
  c.restore();
}

/** Venue 1 with its stations, chefs, tables, seated customers and cash (world px). */
function drawScene(c: CanvasRenderingContext2D): void {
  const v = VENUES[0]!;
  drawStaticVenue(c, v);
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
  // towers, tallest toward the outer edge
  const base = right ? L.h * 0.72 : h;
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
  // champagne-gold spire on the tallest tower (Skyline Grand Bistro)
  c.restore();
}

function drawCoins(c: CanvasRenderingContext2D, L: Layout): void {
  const hx = L.hero.x + 30 * L.hero.s, hy = L.hero.y - 30 * L.hero.s;
  const span = Math.min(L.w, L.h);
  for (let i = 0; i < 14; i++) {
    const ang = -Math.PI / 2 + (rnd(i) - 0.35) * 1.9;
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
