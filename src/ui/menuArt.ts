// Dish icons for every menu (PRD v1.1 §3.2; T07 venue 1, T17 venues 2–5): order bubbles, carried dishes, the
// UPGRADES panel and the station tops. Illustrated (IMPROVEMENTS P1 art pass): every dish is gradient-lit from the
// upper left, outlined in a darker tone of its own colour, glazed with a gloss highlight, and hot dishes carry a
// baked steam curl (the world adds rising steam particles on top, Renderer + Juice). ±13 px around (cx, cy); the
// sprite atlas bakes them once per size, so the gradients cost nothing per frame.
import { rr, shade } from './venueArt';

/** Dishes served hot: a steam curl in the icon, steam wisps over them on the counter. */
export const HOT_DISHES: ReadonlySet<string> = new Set([
  'skewers', 'tacos', 'churros', 'smash-burger', 'fries', 'apple-pie', 'ramen', 'dumplings', 'takoyaki', 'tempura', 'udon',
  'truffle-steak', 'lobster', 'souffle',
]);

type C = CanvasRenderingContext2D;

/** Linear light from the upper left: light → base → dark. */
function lit(c: C, base: string, x0: number, y0: number, x1: number, y1: number, k = 0.28): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, shade(base, k)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, -k));
  return g;
}

/** Fill the current path with a lit gradient over its box and outline it in a darker tone. */
function body(c: C, base: string, x0: number, y0: number, x1: number, y1: number, line = 1): void {
  c.fillStyle = lit(c, base, x0, y0, x1, y1); c.fill();
  if (line > 0) { c.strokeStyle = shade(base, -0.45); c.lineWidth = line; c.stroke(); }
}

/** Glossy highlight: a soft white ellipse. */
function gloss(c: C, x: number, y: number, rx: number, ry: number, rot = -0.5, a = 0.6): void {
  c.fillStyle = `rgba(255, 255, 255, ${a})`;
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill();
}

function circle(c: C, x: number, y: number, r: number): void { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); }

/** Baked steam curl rising from (x, y). */
function steamCurl(c: C, x: number, y: number): void {
  c.strokeStyle = 'rgba(255, 255, 255, 0.75)'; c.lineWidth = 1.6; c.lineCap = 'round';
  for (const [dx, h] of [[-3, 7], [3, 8.5]] as const) {
    c.beginPath(); c.moveTo(x + dx, y);
    c.bezierCurveTo(x + dx - 3, y - h * 0.35, x + dx + 3, y - h * 0.65, x + dx, y - h); c.stroke();
  }
  c.lineCap = 'butt';
}

/** A glass: tapered body with a liquid gradient, a rim ellipse and a vertical glint. */
function glass(c: C, cx: number, top: number, bottom: number, wTop: number, wBot: number, liquid: string): void {
  c.beginPath();
  c.moveTo(cx - wTop, top); c.lineTo(cx + wTop, top); c.lineTo(cx + wBot, bottom - 2);
  c.quadraticCurveTo(cx, bottom + 1, cx - wBot, bottom - 2); c.closePath();
  const g = c.createLinearGradient(cx - wTop, 0, cx + wTop, 0);
  g.addColorStop(0, shade(liquid, 0.25)); g.addColorStop(0.6, liquid); g.addColorStop(1, shade(liquid, -0.25));
  c.fillStyle = g; c.fill();
  c.strokeStyle = 'rgba(255, 255, 255, 0.9)'; c.lineWidth = 1.3; c.stroke();
  c.fillStyle = 'rgba(255, 255, 255, 0.55)'; c.beginPath(); c.ellipse(cx, top, wTop, 1.6, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255, 255, 255, 0.5)'; rr(c, cx - wTop + 2, top + 2.5, 1.8, (bottom - top) * 0.65, 1); c.fill();
}

/** A bowl seen from the front: lit body, rim band and a lip highlight. */
function bowl(c: C, cx: number, cy: number, r: number, color: string, rim: string): void {
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI); c.closePath();
  body(c, color, cx - r, cy, cx + r, cy + r);
  c.fillStyle = rim; rr(c, cx - r - 0.5, cy - 1.6, r * 2 + 1, 3, 1.5); c.fill();
  gloss(c, cx - r * 0.45, cy + r * 0.35, r * 0.28, r * 0.14, 0.4, 0.45);
}

/**
 * A plate with a shaded rim (counter dishes and carried dishes): floor shadow, lit outer ring, darker well and a
 * rim highlight. (cx, cy) = plate centre, rx × ry = outer radii.
 */
export function drawPlate(c: C, cx: number, cy: number, rx: number, ry: number): void {
  c.fillStyle = 'rgba(40, 20, 5, 0.22)'; c.beginPath(); c.ellipse(cx + 1, cy + ry * 0.7, rx, ry * 0.8, 0, 0, Math.PI * 2); c.fill();
  const g = c.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d8d4cc');
  c.fillStyle = g; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(90, 70, 50, 0.35)'; c.lineWidth = 0.9; c.stroke();
  c.fillStyle = '#ece8e0'; c.beginPath(); c.ellipse(cx, cy + ry * 0.08, rx * 0.66, ry * 0.6, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255, 255, 255, 0.95)'; c.lineWidth = 1;
  c.beginPath(); c.ellipse(cx, cy, rx - 1.2, ry - 0.8, 0, Math.PI * 1.05, Math.PI * 1.7); c.stroke();
}

/** Small dish icon for order bubbles (matches the station art). */
export function drawMenuIcon(c: C, icon: string, cx: number, cy: number): void {
  drawDish(c, icon, cx, cy);
  if (HOT_DISHES.has(icon)) steamCurl(c, cx - 7, cy - 8);
}

function drawDish(c: C, icon: string, cx: number, cy: number): void {
  switch (icon) {
    case 'skewers': {
      c.strokeStyle = '#d9bf8c'; c.lineWidth = 2.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(cx - 11, cy + 9); c.lineTo(cx + 11, cy - 9); c.stroke(); c.lineCap = 'butt';
      for (const k of [-6, 0, 6]) {
        const x = cx + k, y = cy - k * 0.8;
        circle(c, x, y, 4.6); body(c, k === 0 ? '#c0632a' : '#9c4a1c', x - 4, y - 4, x + 4, y + 4);
        c.strokeStyle = 'rgba(60, 25, 5, 0.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 2.5, y + 1); c.lineTo(x + 1, y - 2.5); c.stroke();
        gloss(c, x - 1.6, y - 1.8, 1.6, 0.9);
      }
      c.fillStyle = '#5aa846'; circle(c, cx + 9, cy - 3, 1.4); c.fill();
      return;
    }
    case 'tacos': {
      c.beginPath(); c.arc(cx, cy + 5, 12, Math.PI, 0); c.closePath(); body(c, '#f2c14e', cx - 12, cy - 7, cx + 12, cy + 5);
      c.fillStyle = '#6cc04a'; for (const k of [-8, -3, 2, 7]) { circle(c, cx + k, cy - 1.5 + Math.abs(k) * 0.12, 3); c.fill(); }
      c.fillStyle = '#d63a2b'; for (const k of [-5, 1, 6]) { rr(c, cx + k - 1.6, cy - 4.2, 3.2, 3.2, 1); c.fill(); }
      c.fillStyle = '#fff3c4'; for (const k of [-2, 4]) { rr(c, cx + k, cy - 5.5, 2.6, 1.6, 0.8); c.fill(); }
      gloss(c, cx - 6, cy - 0.5, 3.5, 1.4, -0.3, 0.5);
      c.strokeStyle = 'rgba(160, 100, 20, 0.6)'; c.lineWidth = 0.9; for (const k of [-6, 0, 6]) { circle(c, cx + k, cy + 2.5, 0.6); c.stroke(); }
      return;
    }
    case 'lemonade':
      glass(c, cx, cy - 10, cy + 11, 8, 6, '#ffe46b');
      c.fillStyle = '#fff8c8'; for (const [x, y] of [[-2, -2], [2, 3], [-1, 6]] as const) { circle(c, cx + x, cy + y, 0.9); c.fill(); }
      c.strokeStyle = '#e84f6b'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx + 2, cy - 7); c.lineTo(cx + 7, cy - 15); c.stroke(); c.lineCap = 'butt';
      c.beginPath(); c.arc(cx - 7, cy - 10, 4.5, Math.PI * 0.75, Math.PI * 1.85); c.closePath(); body(c, '#ffd23f', cx - 11, cy - 14, cx - 3, cy - 6);
      c.strokeStyle = '#fff6b0'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx - 7, cy - 10); c.lineTo(cx - 10, cy - 12); c.stroke();
      return;
    case 'churros':
      for (const k of [-6, 0, 6]) {
        c.strokeStyle = '#7a4214'; c.lineWidth = 6.5; c.lineCap = 'round';
        c.beginPath(); c.moveTo(cx + k - 3, cy + 10); c.lineTo(cx + k + 2, cy - 9); c.stroke();
        c.strokeStyle = '#b8732f'; c.lineWidth = 4.6; c.stroke();
        c.strokeStyle = 'rgba(255, 230, 170, 0.75)'; c.lineWidth = 1.2; c.stroke();
      }
      c.lineCap = 'butt';
      c.fillStyle = '#fff6e6'; for (const [x, y] of [[-5, -4], [1, 2], [6, -6], [-2, 6], [4, 5]] as const) { circle(c, cx + x, cy + y, 0.8); c.fill(); }
      c.beginPath(); rr(c, cx - 9, cy + 4, 18, 8, 2); body(c, '#e84f6b', cx - 9, cy + 4, cx + 9, cy + 12);
      c.fillStyle = '#ffffff'; c.fillRect(cx - 9, cy + 6.5, 18, 1.6);
      return;
    // venue 2 — diner
    case 'smash-burger': {
      c.beginPath(); c.moveTo(cx - 12, cy + 4); c.lineTo(cx + 12, cy + 4); c.quadraticCurveTo(cx + 12, cy + 11, cx, cy + 11); c.quadraticCurveTo(cx - 12, cy + 11, cx - 12, cy + 4); c.closePath();
      body(c, '#e0a04a', cx - 12, cy + 4, cx + 12, cy + 11);
      c.beginPath(); rr(c, cx - 12.5, cy - 1, 25, 5.5, 2.5); body(c, '#5b3316', cx - 12, cy - 1, cx + 12, cy + 4.5, 0.8);
      c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(cx - 12, cy - 1.5); c.lineTo(cx + 12, cy - 1.5); c.lineTo(cx + 9, cy + 2.5); c.lineTo(cx + 5, cy - 0.5); c.lineTo(cx - 3, cy + 2.8); c.lineTo(cx - 8, cy - 0.5); c.closePath(); c.fill();
      c.fillStyle = '#6cc04a'; c.beginPath(); for (let k = -11; k <= 11; k += 4) c.arc(cx + k, cy - 2.4, 2.4, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(cx, cy - 2.5, 12, Math.PI, 0); c.closePath(); body(c, '#e7a752', cx - 12, cy - 14, cx + 12, cy - 2);
      c.fillStyle = '#fff3d6'; for (const [x, y] of [[-6, -8], [-1, -11], [4, -9], [7, -5], [-3, -5]] as const) { c.beginPath(); c.ellipse(cx + x, cy + y, 1.2, 0.7, 0.4, 0, Math.PI * 2); c.fill(); }
      gloss(c, cx - 5, cy - 9, 4, 1.8);
      return;
    }
    case 'fries': {
      const cols = ['#f7c63c', '#ffd85e', '#f0b52d', '#ffd85e', '#f7c63c'];
      [-7, -3.5, 0, 3.5, 7].forEach((k, i) => {
        const h = 13 - Math.abs(k) * 0.4, x = cx + k - 1.6;
        c.beginPath(); rr(c, x, cy - h + 1, 3.3, h, 1); body(c, cols[i]!, x, cy - h, x + 3.3, cy, 0.7);
      });
      c.beginPath(); c.moveTo(cx - 10, cy - 2); c.lineTo(cx + 10, cy - 2); c.lineTo(cx + 7.5, cy + 12); c.lineTo(cx - 7.5, cy + 12); c.closePath();
      body(c, '#d7263d', cx - 10, cy - 2, cx + 10, cy + 12);
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(cx - 3, cy + 3); c.lineTo(cx + 3, cy + 3); c.lineTo(cx + 2.4, cy + 7); c.lineTo(cx - 2.4, cy + 7); c.closePath(); c.fill();
      gloss(c, cx - 6, cy + 2, 1.2, 3.5, 0.1, 0.45);
      return;
    }
    case 'milkshake':
      glass(c, cx, cy - 4, cy + 12, 7.5, 5, '#ff9fc0');
      c.fillStyle = '#ff7aa8'; rr(c, cx - 6.5, cy + 2, 13, 1.6, 0.8); c.fill();
      c.beginPath(); c.arc(cx - 3, cy - 5, 5, Math.PI, 0); c.arc(cx + 3, cy - 5.5, 5.5, Math.PI, 0); c.arc(cx, cy - 9, 5, Math.PI, 0); c.closePath();
      body(c, '#fff6f0', cx - 8, cy - 14, cx + 8, cy - 4, 0.8);
      c.strokeStyle = '#2e86ab'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx + 3, cy - 7); c.lineTo(cx + 8, cy - 16); c.stroke(); c.lineCap = 'butt';
      circle(c, cx + 1, cy - 14, 2.8); body(c, '#d7263d', cx - 2, cy - 17, cx + 4, cy - 11, 0.6);
      gloss(c, cx, cy - 15, 0.9, 0.6, 0, 0.9);
      return;
    case 'apple-pie': {
      c.beginPath(); c.moveTo(cx - 12, cy + 7); c.lineTo(cx + 12, cy + 7); c.lineTo(cx + 1, cy - 11); c.closePath();
      body(c, '#e3ac62', cx - 12, cy - 11, cx + 12, cy + 7);
      c.strokeStyle = '#b8742f'; c.lineWidth = 1.6;
      for (const k of [-4, 1]) { c.beginPath(); c.moveTo(cx - 8 + (k + 4) * 0.3, cy + k); c.lineTo(cx + 8 - (k + 4) * 0.2, cy + k); c.stroke(); }
      c.beginPath(); c.moveTo(cx - 2, cy - 6); c.lineTo(cx + 4, cy + 6); c.moveTo(cx + 3, cy - 4); c.lineTo(cx - 4, cy + 6); c.stroke();
      c.beginPath(); rr(c, cx - 12.5, cy + 5.5, 25, 4.5, 2); body(c, '#c0392b', cx - 12, cy + 5, cx + 12, cy + 10, 0.8);
      gloss(c, cx - 3, cy - 3, 2.4, 1.2, -1);
      return;
    }
    // venue 3 — night market
    case 'ramen':
      c.strokeStyle = '#f7e2a0'; c.lineWidth = 1.8;
      for (const k of [-6, -2, 2]) { c.beginPath(); c.moveTo(cx + k, cy - 1); c.bezierCurveTo(cx + k - 2, cy - 4, cx + k + 2, cy - 6, cx + k, cy - 9); c.stroke(); }
      c.strokeStyle = '#8a5a2b'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(cx + 2, cy - 13); c.lineTo(cx + 11, cy - 2); c.moveTo(cx + 5, cy - 14); c.lineTo(cx + 13, cy - 4); c.stroke();
      circle(c, cx + 6, cy - 2.5, 3.6); c.fillStyle = '#fff8e8'; c.fill();
      circle(c, cx + 6, cy - 2.2, 1.8); c.fillStyle = '#ffb627'; c.fill();
      c.fillStyle = '#3c8a4f'; rr(c, cx - 9, cy - 4, 4, 3, 1); c.fill();
      bowl(c, cx, cy, 12.5, '#d7263d', '#1d1d2e');
      c.strokeStyle = '#ffd3c4'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - 6, cy + 6); c.lineTo(cx - 2, cy + 3); c.lineTo(cx + 2, cy + 6); c.lineTo(cx + 6, cy + 3); c.stroke();
      return;
    case 'dumplings':
      for (const k of [-7, 7, 0]) {
        const y = cy + 5 - (k === 0 ? 4 : 0);
        c.beginPath(); c.moveTo(cx + k - 7, y + 1); c.quadraticCurveTo(cx + k - 6, y - 8, cx + k, y - 8); c.quadraticCurveTo(cx + k + 6, y - 8, cx + k + 7, y + 1); c.closePath();
        body(c, '#f6efe2', cx + k - 7, y - 8, cx + k + 7, y + 1, 0.9);
        c.strokeStyle = 'rgba(150, 125, 90, 0.7)'; c.lineWidth = 0.8;
        for (const d of [-2.5, 0, 2.5]) { c.beginPath(); c.moveTo(cx + k + d, y - 7.5); c.lineTo(cx + k + d * 0.6, y - 4.5); c.stroke(); }
        gloss(c, cx + k - 3, y - 3, 1.6, 1, -0.6, 0.7);
      }
      c.fillStyle = '#c0632a'; c.beginPath(); c.ellipse(cx, cy + 9, 7, 1.6, 0, 0, Math.PI * 2); c.fill();
      return;
    case 'takoyaki':
      c.beginPath(); c.ellipse(cx, cy + 6, 13, 4, 0, 0, Math.PI * 2); body(c, '#c9a777', cx - 13, cy + 2, cx + 13, cy + 10, 0.8);
      for (const [k, h] of [[-7, 2], [7, 2], [0, -3]] as const) {
        circle(c, cx + k, cy + h, 5.8); body(c, '#c07a35', cx + k - 6, cy + h - 6, cx + k + 6, cy + h + 6);
        c.strokeStyle = '#4a2410'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(cx + k - 4, cy + h - 1); c.quadraticCurveTo(cx + k, cy + h - 3, cx + k + 4, cy + h - 1); c.stroke();
        c.strokeStyle = '#fff6e0'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(cx + k - 3, cy + h + 1); c.lineTo(cx + k + 3, cy + h + 0.5); c.stroke();
        c.fillStyle = '#6cc04a'; circle(c, cx + k + 1.5, cy + h - 3.5, 0.9); c.fill();
        gloss(c, cx + k - 2.2, cy + h - 2.6, 1.6, 1);
      }
      return;
    case 'matcha-boba':
      glass(c, cx, cy - 8, cy + 12, 7.5, 5.5, '#8fcf6a');
      c.fillStyle = 'rgba(255, 255, 255, 0.35)'; rr(c, cx - 7, cy - 8, 14, 4, 2); c.fill();
      for (const [x, y] of [[-3, 8], [1, 9], [3.5, 6], [-1, 5.5], [-4, 4]] as const) {
        circle(c, cx + x, cy + y, 1.8); c.fillStyle = '#2b1a0e'; c.fill(); gloss(c, cx + x - 0.5, cy + y - 0.6, 0.6, 0.4, 0, 0.8);
      }
      c.strokeStyle = '#ff5d8f'; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx + 2, cy - 6); c.lineTo(cx + 5, cy - 16); c.stroke(); c.lineCap = 'butt';
      return;
    // venue 4 — harbor sushi
    case 'salmon-nigiri':
      c.beginPath(); rr(c, cx - 10.5, cy - 1, 21, 10, 4.5); body(c, '#fbf7ef', cx - 10, cy - 1, cx + 10, cy + 9, 0.8);
      c.fillStyle = 'rgba(200, 190, 170, 0.6)'; for (const x of [-6, -1, 4, 7]) { c.beginPath(); c.ellipse(cx + x, cy + 4, 1.4, 0.8, 0, 0, Math.PI * 2); c.fill(); }
      c.beginPath(); c.moveTo(cx - 12, cy - 2); c.quadraticCurveTo(cx - 11, cy - 9, cx, cy - 8.5); c.quadraticCurveTo(cx + 11, cy - 9, cx + 12, cy - 2); c.quadraticCurveTo(cx, cy + 1, cx - 12, cy - 2); c.closePath();
      body(c, '#ff8a5c', cx - 12, cy - 9, cx + 12, cy + 1);
      c.strokeStyle = '#ffd3bf'; c.lineWidth = 1.5;
      for (const k of [-6, -1, 4]) { c.beginPath(); c.moveTo(cx + k - 2, cy - 7.5); c.quadraticCurveTo(cx + k + 1, cy - 4, cx + k + 3, cy - 1); c.stroke(); }
      gloss(c, cx - 5, cy - 6.5, 3.4, 1.1, -0.15, 0.6);
      c.fillStyle = '#1f3d2a'; c.fillRect(cx - 2, cy - 4, 4, 12);
      return;
    case 'tempura':
      for (const [dx, rot] of [[-3, -0.15], [3, 0.12]] as const) {
        c.save(); c.translate(cx + dx, cy + 2); c.rotate(rot);
        c.beginPath(); c.ellipse(0, 0, 4.2, 10, 0, 0, Math.PI * 2); body(c, '#e8b04a', -4, -10, 4, 10, 0.9);
        c.fillStyle = '#f6d37a'; for (const [x, y] of [[-2, -5], [2, -2], [-1.5, 3], [2, 6], [0, -8]] as const) { circle(c, x, y, 1.3); c.fill(); }
        c.fillStyle = '#e8553e'; c.beginPath(); c.moveTo(-1.5, -9.5); c.lineTo(0, -15); c.lineTo(2.5, -9.5); c.closePath(); c.fill();
        gloss(c, -1.6, -2, 1, 3.5, 0, 0.45);
        c.restore();
      }
      return;
    case 'udon':
      c.strokeStyle = '#fffaf0'; c.lineWidth = 2.8;
      for (const k of [-6, -1, 4]) { c.beginPath(); c.moveTo(cx + k, cy - 10); c.bezierCurveTo(cx + k + 4, cy - 7, cx + k - 2, cy - 4, cx + k + 1, cy - 1); c.stroke(); }
      c.strokeStyle = 'rgba(200, 180, 140, 0.6)'; c.lineWidth = 0.8;
      for (const k of [-6, -1, 4]) { c.beginPath(); c.moveTo(cx + k + 0.8, cy - 9); c.bezierCurveTo(cx + k + 4.8, cy - 6, cx + k - 1.2, cy - 3, cx + k + 1.8, cy - 1); c.stroke(); }
      c.fillStyle = '#f4f0e8'; c.beginPath(); c.ellipse(cx + 7, cy - 2.5, 3.6, 2, 0.3, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ff7aa8'; c.beginPath(); c.ellipse(cx + 7, cy - 2.5, 1.4, 0.8, 0.3, 0, Math.PI * 2); c.fill();
      bowl(c, cx, cy, 12.5, '#2f6f8f', '#9ad1d4');
      return;
    case 'mochi':
      c.beginPath(); c.ellipse(cx, cy + 8, 13, 3, 0, 0, Math.PI * 2); c.fillStyle = 'rgba(120, 90, 60, 0.35)'; c.fill();
      for (const [k, col] of [[-7, '#ffc2d4'], [7, '#b5e3a1'], [0, '#fffaf0']] as const) {
        const y = cy + (k === 0 ? 1 : 3.5);
        c.beginPath(); c.ellipse(cx + k, y, 6, 5.4, 0, 0, Math.PI * 2); body(c, col, cx + k - 6, y - 5, cx + k + 6, y + 5, 0.9);
        gloss(c, cx + k - 2, y - 2.2, 2, 1.1, -0.5, 0.75);
        c.fillStyle = 'rgba(255, 255, 255, 0.6)'; for (const d of [-2, 2]) { circle(c, cx + k + d, y + 2, 0.5); c.fill(); }
      }
      return;
    // venue 5 — grand bistro
    case 'truffle-steak':
      c.beginPath(); c.ellipse(cx, cy + 2, 12.5, 8.5, -0.2, 0, Math.PI * 2); body(c, '#8a4320', cx - 12, cy - 6, cx + 12, cy + 10);
      c.strokeStyle = '#4a210e'; c.lineWidth = 1.8; for (const k of [-6, 0, 6]) { c.beginPath(); c.moveTo(cx + k - 3, cy - 4); c.lineTo(cx + k + 3, cy + 7); c.stroke(); }
      c.strokeStyle = '#f0d9c0'; c.lineWidth = 1; c.beginPath(); c.ellipse(cx, cy + 2, 10.5, 6.8, -0.2, Math.PI * 0.1, Math.PI * 0.6); c.stroke();
      gloss(c, cx - 5, cy - 2, 3.2, 1.2, -0.3, 0.45);
      circle(c, cx + 6.5, cy - 4.5, 3.6); body(c, '#3a2c20', cx + 3, cy - 8, cx + 10, cy - 1, 0.8);
      c.fillStyle = 'rgba(255, 255, 255, 0.3)'; for (const [x, y] of [[5.5, -6], [7.5, -4]] as const) { circle(c, cx + x, cy + y, 0.6); c.fill(); }
      c.fillStyle = '#6cc04a'; c.beginPath(); c.ellipse(cx - 7, cy - 5, 2.6, 1.2, -0.6, 0, Math.PI * 2); c.fill();
      return;
    case 'lobster':
      c.strokeStyle = '#a8231b'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - 2, cy - 8); c.quadraticCurveTo(cx - 8, cy - 14, cx - 12, cy - 12); c.moveTo(cx + 2, cy - 8); c.quadraticCurveTo(cx + 8, cy - 14, cx + 12, cy - 12); c.stroke();
      c.strokeStyle = '#d7362b'; c.lineWidth = 2.4; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx + s * 3, cy - 2); c.lineTo(cx + s * 7.5, cy - 4.5); c.stroke(); }
      for (const s of [-1, 1]) { c.beginPath(); c.ellipse(cx + s * 8.5, cy - 7.5, 4.2, 5.4, s * 0.5, 0, Math.PI * 2); body(c, '#e0453a', cx + s * 8.5 - 4, cy - 13, cx + s * 8.5 + 4, cy - 2, 0.9); }
      c.beginPath(); c.ellipse(cx, cy + 3, 5.4, 9.5, 0, 0, Math.PI * 2); body(c, '#e0453a', cx - 5, cy - 6, cx + 5, cy + 12);
      c.strokeStyle = 'rgba(120, 20, 10, 0.55)'; c.lineWidth = 1; for (const y of [1, 5, 9]) { c.beginPath(); c.moveTo(cx - 4.6, cy + y); c.quadraticCurveTo(cx, cy + y + 1.6, cx + 4.6, cy + y); c.stroke(); }
      gloss(c, cx - 2, cy - 1.5, 1.4, 3, 0, 0.55);
      c.fillStyle = '#1d1d1d'; circle(c, cx - 2, cy - 4.5, 0.9); c.fill(); circle(c, cx + 2, cy - 4.5, 0.9); c.fill();
      return;
    case 'vintage-mocktail':
      c.beginPath(); c.moveTo(cx - 11, cy - 9); c.lineTo(cx + 11, cy - 9); c.lineTo(cx, cy + 1); c.closePath();
      { const g = c.createLinearGradient(cx, cy - 9, cx, cy + 1); g.addColorStop(0, '#ffc46b'); g.addColorStop(1, '#e0703a'); c.fillStyle = g; c.fill(); }
      c.strokeStyle = 'rgba(255, 255, 255, 0.9)'; c.lineWidth = 1.2; c.stroke();
      gloss(c, cx - 4.5, cy - 6, 1, 2.6, -0.6, 0.6);
      c.strokeStyle = '#d4af37'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy + 1); c.lineTo(cx, cy + 9); c.stroke();
      c.beginPath(); c.ellipse(cx, cy + 10, 6, 1.8, 0, 0, Math.PI * 2); body(c, '#d4af37', cx - 6, cy + 8, cx + 6, cy + 12, 0.7);
      circle(c, cx + 5, cy - 10, 2.8); body(c, '#c0102b', cx + 2, cy - 13, cx + 8, cy - 7, 0.6);
      c.strokeStyle = '#3c6b2a'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(cx + 5, cy - 12.5); c.quadraticCurveTo(cx + 7, cy - 16, cx + 9, cy - 15); c.stroke();
      gloss(c, cx + 4, cy - 11, 0.9, 0.6, 0, 0.9);
      return;
    case 'souffle':
      c.beginPath(); c.moveTo(cx - 11, cy - 1); c.bezierCurveTo(cx - 12, cy - 13, cx + 12, cy - 13, cx + 11, cy - 1); c.closePath();
      body(c, '#eab860', cx - 11, cy - 12, cx + 11, cy - 1);
      c.fillStyle = '#fff6e6'; for (const [x, y] of [[-4, -7], [1, -9], [5, -6], [-1, -4]] as const) { circle(c, cx + x, cy + y, 0.8); c.fill(); }
      gloss(c, cx - 4, cy - 8, 3, 1.4, -0.3, 0.55);
      c.beginPath(); rr(c, cx - 10.5, cy - 2, 21, 12.5, 2); body(c, '#fffaf0', cx - 10, cy - 2, cx + 10, cy + 10, 0.9);
      c.strokeStyle = '#d8d2c8'; c.lineWidth = 1.1; for (const k of [-6, -2, 2, 6]) { c.beginPath(); c.moveTo(cx + k, cy - 1); c.lineTo(cx + k, cy + 9.5); c.stroke(); }
      return;
    default:
      circle(c, cx, cy, 8); body(c, '#ffd166', cx - 8, cy - 8, cx + 8, cy + 8);
  }
}
