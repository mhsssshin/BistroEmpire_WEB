// Dish icons for every menu (PRD v1.1 §3.2; T07 venue 1, T17 venues 2–5): order bubbles, carried dishes, the
// UPGRADES panel and the station tops. Vector placeholders until the art pass (T26); ±12 px around (cx, cy).
import { rr } from './venueArt';

/** Small dish icon for order bubbles (matches the station art). */
export function drawMenuIcon(c: CanvasRenderingContext2D, icon: string, cx: number, cy: number): void {
  switch (icon) {
    case 'skewers':
      c.strokeStyle = '#e8d3a8'; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(cx - 10, cy + 8); c.lineTo(cx + 10, cy - 8); c.stroke();
      c.fillStyle = '#9c4a1c';
      for (const k of [-5, 0, 5]) { c.beginPath(); c.arc(cx + k, cy - k * 0.8, 4, 0, Math.PI * 2); c.fill(); }
      return;
    case 'tacos':
      c.fillStyle = '#f2c14e'; c.beginPath(); c.arc(cx, cy + 5, 11, Math.PI, 0); c.fill();
      c.fillStyle = '#5aa846'; c.fillRect(cx - 8, cy - 1, 16, 3);
      c.fillStyle = '#c0392b'; c.fillRect(cx - 4, cy - 3, 3, 3); c.fillRect(cx + 2, cy - 3, 3, 3);
      return;
    case 'lemonade':
      c.fillStyle = 'rgba(255, 236, 110, 0.95)'; rr(c, cx - 7, cy - 10, 14, 20, 3); c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; rr(c, cx - 7, cy - 10, 14, 20, 3); c.stroke();
      c.strokeStyle = '#e84f6b'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx + 2, cy - 8); c.lineTo(cx + 7, cy - 15); c.stroke();
      return;
    case 'churros':
      c.strokeStyle = '#8a4f1d'; c.lineWidth = 5; c.lineCap = 'round';
      for (const k of [-5, 1, 7]) { c.beginPath(); c.moveTo(cx + k - 3, cy + 9); c.lineTo(cx + k + 2, cy - 9); c.stroke(); }
      c.lineCap = 'butt';
      return;
    // venue 2 — diner
    case 'smash-burger':
      c.fillStyle = '#e0a04a'; c.beginPath(); c.arc(cx, cy - 2, 11, Math.PI, 0); c.fill();
      c.fillStyle = '#5b3316'; c.fillRect(cx - 11, cy - 2, 22, 5);
      c.fillStyle = '#f2c14e'; c.fillRect(cx - 12, cy - 3, 24, 2);
      c.fillStyle = '#e0a04a'; rr(c, cx - 11, cy + 3, 22, 6, 3); c.fill();
      return;
    case 'fries':
      c.fillStyle = '#ffd34d';
      for (const k of [-6, -2, 2, 6]) c.fillRect(cx + k - 1.5, cy - 12 + Math.abs(k) / 2, 3, 12);
      c.fillStyle = '#d7263d'; c.beginPath(); c.moveTo(cx - 9, cy - 2); c.lineTo(cx + 9, cy - 2); c.lineTo(cx + 7, cy + 11); c.lineTo(cx - 7, cy + 11); c.fill();
      return;
    case 'milkshake':
      c.fillStyle = '#ff9fc0'; c.beginPath(); c.moveTo(cx - 7, cy - 4); c.lineTo(cx + 7, cy - 4); c.lineTo(cx + 5, cy + 11); c.lineTo(cx - 5, cy + 11); c.fill();
      c.fillStyle = '#fff6f0'; c.beginPath(); c.arc(cx, cy - 5, 7, Math.PI, 0); c.fill();
      c.fillStyle = '#d7263d'; c.beginPath(); c.arc(cx + 1, cy - 12, 2.5, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#2e86ab'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx + 3, cy - 5); c.lineTo(cx + 8, cy - 14); c.stroke();
      return;
    case 'apple-pie':
      c.fillStyle = '#d9a15a'; c.beginPath(); c.moveTo(cx - 11, cy + 7); c.lineTo(cx + 11, cy + 7); c.lineTo(cx, cy - 10); c.fill();
      c.strokeStyle = '#a8662a'; c.lineWidth = 1.5;
      for (const k of [-4, 1]) { c.beginPath(); c.moveTo(cx - 7, cy + k); c.lineTo(cx + 7, cy + k); c.stroke(); }
      c.fillStyle = '#c0392b'; c.fillRect(cx - 11, cy + 6, 22, 3);
      return;
    // venue 3 — night market
    case 'ramen':
      c.fillStyle = '#f7e2a0'; for (const k of [-5, 0, 5]) { c.fillRect(cx + k - 1, cy - 8, 2, 8); }
      c.fillStyle = '#fff8e8'; c.beginPath(); c.arc(cx + 5, cy - 2, 3.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#d7263d'; c.beginPath(); c.arc(cx, cy, 12, 0, Math.PI); c.fill();
      c.fillStyle = '#1d1d2e'; c.fillRect(cx - 12, cy - 1, 24, 2);
      return;
    case 'dumplings':
      c.fillStyle = '#f6efe2'; c.strokeStyle = '#c9b89a'; c.lineWidth = 1;
      for (const k of [-7, 0, 7]) { c.beginPath(); c.arc(cx + k, cy + 4 - (k === 0 ? 4 : 0), 6, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); }
      return;
    case 'takoyaki':
      for (const [k, h] of [[-7, 3], [0, -3], [7, 3]] as const) {
        c.fillStyle = '#b8732f'; c.beginPath(); c.arc(cx + k, cy + h, 5.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#4a2410'; c.fillRect(cx + k - 4, cy + h - 2, 8, 2);
      }
      return;
    case 'matcha-boba':
      c.fillStyle = '#8fcf6a'; c.beginPath(); c.moveTo(cx - 7, cy - 8); c.lineTo(cx + 7, cy - 8); c.lineTo(cx + 5, cy + 11); c.lineTo(cx - 5, cy + 11); c.fill();
      c.fillStyle = '#2b1a0e'; for (const [x, y] of [[-3, 7], [1, 8], [3, 5], [-1, 4]] as const) { c.beginPath(); c.arc(cx + x, cy + y, 1.6, 0, Math.PI * 2); c.fill(); }
      c.strokeStyle = '#ff5d8f'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(cx + 2, cy - 8); c.lineTo(cx + 5, cy - 15); c.stroke();
      return;
    // venue 4 — harbor sushi
    case 'salmon-nigiri':
      c.fillStyle = '#fbf7ef'; rr(c, cx - 10, cy - 1, 20, 9, 4); c.fill();
      c.fillStyle = '#ff8a5c'; rr(c, cx - 11, cy - 7, 22, 8, 4); c.fill();
      c.strokeStyle = '#ffd3bf'; c.lineWidth = 1.5;
      for (const k of [-5, 0, 5]) { c.beginPath(); c.moveTo(cx + k - 2, cy - 6); c.lineTo(cx + k + 2, cy); c.stroke(); }
      return;
    case 'tempura':
      c.strokeStyle = '#e8b04a'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.arc(cx + 2, cy + 6, 10, Math.PI * 1.05, Math.PI * 1.75); c.stroke();
      c.lineCap = 'butt';
      c.fillStyle = '#e8553e'; c.beginPath(); c.moveTo(cx + 6, cy - 6); c.lineTo(cx + 12, cy - 10); c.lineTo(cx + 11, cy - 3); c.fill();
      return;
    case 'udon':
      c.strokeStyle = '#fffaf0'; c.lineWidth = 3;
      for (const k of [-5, 0, 5]) { c.beginPath(); c.moveTo(cx + k, cy - 9); c.quadraticCurveTo(cx + k + 3, cy - 4, cx + k, cy); c.stroke(); }
      c.fillStyle = '#2f6f8f'; c.beginPath(); c.arc(cx, cy, 12, 0, Math.PI); c.fill();
      c.fillStyle = '#9ad1d4'; c.fillRect(cx - 12, cy - 1, 24, 2);
      return;
    case 'mochi':
      for (const [k, col] of [[-7, '#ffc2d4'], [0, '#fffaf0'], [7, '#b5e3a1']] as const) {
        c.fillStyle = col; c.beginPath(); c.ellipse(cx + k, cy + 3, 5.5, 5, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(0, 0, 0, 0.12)'; c.lineWidth = 1; c.stroke();
      }
      return;
    // venue 5 — grand bistro
    case 'truffle-steak':
      c.fillStyle = '#7a3b1c'; c.beginPath(); c.ellipse(cx, cy + 2, 12, 8, -0.2, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#4a210e'; c.lineWidth = 1.5; for (const k of [-5, 0, 5]) { c.beginPath(); c.moveTo(cx + k - 3, cy - 3); c.lineTo(cx + k + 3, cy + 7); c.stroke(); }
      c.fillStyle = '#2b2118'; c.beginPath(); c.arc(cx + 6, cy - 4, 3.5, 0, Math.PI * 2); c.fill();
      return;
    case 'lobster':
      c.fillStyle = '#d7362b'; c.beginPath(); c.ellipse(cx, cy + 3, 5, 9, 0, 0, Math.PI * 2); c.fill();
      for (const s of [-1, 1]) { c.beginPath(); c.ellipse(cx + s * 8, cy - 7, 4, 5, s * 0.5, 0, Math.PI * 2); c.fill(); }
      c.strokeStyle = '#d7362b'; c.lineWidth = 2; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx + s * 3, cy - 3); c.lineTo(cx + s * 7, cy - 4); c.stroke(); }
      return;
    case 'vintage-mocktail':
      c.fillStyle = 'rgba(240, 160, 60, 0.9)'; c.beginPath(); c.moveTo(cx - 10, cy - 8); c.lineTo(cx + 10, cy - 8); c.lineTo(cx, cy + 1); c.fill();
      c.strokeStyle = '#d4af37'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy + 1); c.lineTo(cx, cy + 9); c.moveTo(cx - 5, cy + 10); c.lineTo(cx + 5, cy + 10); c.stroke();
      c.fillStyle = '#c0102b'; c.beginPath(); c.arc(cx + 4, cy - 9, 2.5, 0, Math.PI * 2); c.fill();
      return;
    case 'souffle':
      c.fillStyle = '#e8b45a'; c.beginPath(); c.arc(cx, cy - 2, 10, Math.PI, 0); c.fill();
      c.fillStyle = '#fffaf0'; rr(c, cx - 10, cy - 2, 20, 12, 2); c.fill();
      c.strokeStyle = '#d8d2c8'; c.lineWidth = 1; for (const k of [-6, -2, 2, 6]) { c.beginPath(); c.moveTo(cx + k, cy - 1); c.lineTo(cx + k, cy + 9); c.stroke(); }
      return;
    default:
      c.fillStyle = '#ffd166'; c.beginPath(); c.arc(cx, cy, 8, 0, Math.PI * 2); c.fill();
  }
}
