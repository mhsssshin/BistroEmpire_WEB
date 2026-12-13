// Vector placeholder art for customers, order bubbles and table cash (T06; OPEN Q4 fallback, atlas in T26).
// World logical pixels, 1 tile = 64. (wx, wy) is the agent's feet-centre anchor at the middle of its tile.
import { FONT, rr, shadow } from './venueArt';
import { formatCash } from './format';

/** Outfit variants: shirt, trousers, hair. */
const LOOKS: [string, string, string][] = [
  ['#3d8bd9', '#2f3b52', '#3b2414'], ['#5aa846', '#4b3a2a', '#d9a441'], ['#9b59b6', '#30303a', '#1d1d1d'],
  ['#e67e22', '#2c3e50', '#6b3e1f'], ['#16a085', '#3b2f2f', '#b5651d'], ['#e84f6b', '#2d2d44', '#222222'],
];

export function drawCustomer(c: CanvasRenderingContext2D, wx: number, wy: number, look: number, face: 1 | -1, walkPhase: number,
  seated: boolean): void {
  const [shirt, legs, hair] = LOOKS[look % LOOKS.length] ?? LOOKS[0]!;
  const ph = walkPhase > 0 ? Math.sin((walkPhase / 9) * Math.PI) : 0;
  shadow(c, wx, wy + 16, 14, 5);
  c.fillStyle = legs;
  if (seated) c.fillRect(wx - 9, wy + 8, 18, 7);
  else { c.fillRect(wx - 8 + ph * 3, wy + 8, 6, 10); c.fillRect(wx + 2 - ph * 3, wy + 8, 6, 10); }
  const y = wy - Math.abs(ph) * 2;
  c.fillStyle = shirt; rr(c, wx - 11, y - 8, 22, 20, 8); c.fill();
  c.fillStyle = '#f1c9a5'; c.beginPath(); c.arc(wx, y - 16, 9.5, 0, Math.PI * 2); c.fill();
  c.fillStyle = hair; c.beginPath(); c.arc(wx - face * 1, y - 19, 9.5, Math.PI * 1.05, Math.PI * 1.95); c.fill();
  c.fillStyle = '#2b1a0e'; c.fillRect(wx - 4 + face * 2, y - 17, 2.5, 2.5); c.fillRect(wx + 2 + face * 2, y - 17, 2.5, 2.5);
}

/**
 * Staff (T11 placeholder art): Chef in whites with a blue neckerchief (stands behind the counter), Runner in a white
 * shirt with a red bow tie, Cashier in a green vest with a visor. (wx, wy) = feet centre, world px.
 */
export function drawStaff(c: CanvasRenderingContext2D, wx: number, wy: number, role: 'chef' | 'runner' | 'cashier',
  face: 1 | -1, walkPhase: number, busy = false): void {
  const ph = walkPhase > 0 ? Math.sin((walkPhase / 8) * Math.PI) : 0;
  const bob = busy ? Math.abs(Math.sin(walkPhase / 6)) * 2 : 0;
  if (role !== 'chef') {
    shadow(c, wx, wy + 16, 14, 5);
    c.fillStyle = '#2f3440';
    c.fillRect(wx - 8 + ph * 3, wy + 8, 6, 10); c.fillRect(wx + 2 - ph * 3, wy + 8, 6, 10);
  }
  const y = wy - Math.abs(ph) * 2 - bob;
  const body = role === 'cashier' ? '#3c9a4f' : '#ffffff';
  c.fillStyle = body; rr(c, wx - 11, y - 8, 22, 20, 8); c.fill();
  if (role === 'runner') {
    c.fillStyle = '#d94b3d'; c.beginPath(); c.moveTo(wx - 5, y - 6); c.lineTo(wx, y - 3); c.lineTo(wx - 5, y); c.fill();
    c.beginPath(); c.moveTo(wx + 5, y - 6); c.lineTo(wx, y - 3); c.lineTo(wx + 5, y); c.fill();
  } else if (role === 'chef') {
    c.fillStyle = '#3d7bd9'; c.beginPath(); c.moveTo(wx - 8, y - 7); c.lineTo(wx + 8, y - 7); c.lineTo(wx, y + 1); c.fill();
  } else {
    c.fillStyle = '#ffffff'; c.fillRect(wx - 3, y - 7, 6, 16);
  }
  c.fillStyle = '#f1c9a5'; c.beginPath(); c.arc(wx, y - 16, 9.5, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#2b1a0e'; c.fillRect(wx - 4 + face * 2, y - 17, 2.5, 2.5); c.fillRect(wx + 2 + face * 2, y - 17, 2.5, 2.5);
  if (role === 'chef') {
    c.fillStyle = '#ffffff'; c.strokeStyle = 'rgba(0, 0, 0, 0.18)'; c.lineWidth = 1;
    rr(c, wx - 8, y - 33, 16, 12, 4); c.fill(); c.stroke();
    c.beginPath(); c.arc(wx - 4, y - 33, 5, 0, Math.PI * 2); c.arc(wx + 4, y - 33, 5, 0, Math.PI * 2); c.fill();
  } else if (role === 'cashier') {
    c.fillStyle = '#2d7a3d'; c.beginPath(); c.arc(wx, y - 20, 9.5, Math.PI, 0); c.fill();
    c.fillRect(wx + face * 2 - 2 + face * 4, y - 22, 10 * face, 3);
  } else {
    c.fillStyle = '#3b2414'; c.beginPath(); c.arc(wx, y - 19, 9.5, Math.PI * 1.05, Math.PI * 1.95); c.fill();
  }
}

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
    default:
      c.fillStyle = '#ffd166'; c.beginPath(); c.arc(cx, cy, 8, 0, Math.PI * 2); c.fill();
  }
}

/**
 * Order bubble above a customer: the dish icon, and while waiting a patience ring that drains clockwise
 * (green → amber → red). `frac` ∈ [0,1] is patience left; null hides the ring (still ordering).
 */
export function drawOrderBubble(c: CanvasRenderingContext2D, wx: number, wy: number, icon: string, frac: number | null): void {
  const bx = wx, by = wy - 52, r = 17;
  c.fillStyle = 'rgba(40, 20, 5, 0.25)'; c.beginPath(); c.arc(bx + 1, by + 2, r + 1, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(bx, by, r, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(bx - 5, by + r - 2); c.lineTo(bx, by + r + 7); c.lineTo(bx + 5, by + r - 2); c.fill();
  if (frac !== null) {
    const f = Math.max(0, Math.min(1, frac));
    c.strokeStyle = 'rgba(0, 0, 0, 0.12)'; c.lineWidth = 4;
    c.beginPath(); c.arc(bx, by, r - 1, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = f > 0.5 ? '#3fb950' : f > 0.25 ? '#f2b632' : '#e5484d';
    c.beginPath(); c.arc(bx, by, r - 1, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); c.stroke();
  }
  drawMenuIcon(c, icon, bx, by);
}

/** Station cooking progress: a ring that fills clockwise over the appliance. */
export function drawCookRing(c: CanvasRenderingContext2D, x: number, y: number, frac: number): void {
  const cx = x * 64 + 52, cy = y * 64 - 2, r = 11;
  c.fillStyle = 'rgba(20, 12, 6, 0.7)'; c.beginPath(); c.arc(cx, cy, r + 3, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#ffd166'; c.lineWidth = 4;
  c.beginPath(); c.arc(cx, cy, r - 1, -Math.PI / 2, -Math.PI / 2 + Math.max(0, Math.min(1, frac)) * Math.PI * 2); c.stroke();
}

/** Ready dishes waiting on the counter front of a station (x, y = station tile). */
export function drawReadyDishes(c: CanvasRenderingContext2D, x: number, y: number, icon: string, n: number): void {
  for (let k = 0; k < n; k++) {
    const cx = x * 64 + 14 + k * 18, cy = y * 64 + 54;
    c.fillStyle = 'rgba(40, 20, 5, 0.25)'; c.beginPath(); c.ellipse(cx, cy + 5, 10, 3.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(cx, cy + 2, 10, 5, 0, 0, Math.PI * 2); c.fill();
    c.save(); c.translate(cx, cy - 3); c.scale(0.7, 0.7); drawMenuIcon(c, icon, 0, 0); c.restore();
  }
}

/** Dishes the owner carries: a little tower of plates over the hands. (wx, wy) = owner anchor. */
export function drawCarry(c: CanvasRenderingContext2D, wx: number, wy: number, icons: readonly string[]): void {
  icons.forEach((icon, k) => {
    const cy = wy - 4 - k * 12, cx = wx + 16;
    c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(cx, cy + 4, 11, 4.5, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(0, 0, 0, 0.15)'; c.lineWidth = 1; c.stroke();
    c.save(); c.translate(cx, cy - 1); c.scale(0.6, 0.6); drawMenuIcon(c, icon, 0, 0); c.restore();
  });
}

/**
 * Onboarding arrow (PRD §2.2): a bouncing yellow arrow over the target with a pulsing floor ring, and chevrons on the
 * floor leading from the owner toward it. Tile coordinates in, time in seconds for the bounce.
 */
export function drawGuideArrow(c: CanvasRenderingContext2D, tx: number, ty: number, fromX: number, fromY: number, time: number): void {
  const x = tx * 64, y = ty * 64;
  const pulse = 0.5 + 0.5 * Math.sin(time * 5);
  c.strokeStyle = `rgba(255, 209, 102, ${0.55 + 0.35 * pulse})`; c.lineWidth = 4;
  c.beginPath(); c.ellipse(x, y + 10, 22 + pulse * 6, 9 + pulse * 2.5, 0, 0, Math.PI * 2); c.stroke();
  // floor chevrons from the owner toward the target (only when it is more than ~2 tiles away)
  const dx = tx - fromX, dy = ty - fromY, d = Math.hypot(dx, dy);
  if (d > 2) {
    const ux = dx / d, uy = dy / d, ang = Math.atan2(uy, ux);
    for (let k = 0; k < 3; k++) {
      const along = 0.9 + k * 0.6 + ((time * 1.2) % 0.6);
      if (along > d - 0.8) break;
      c.save(); c.translate((fromX + ux * along) * 64, (fromY + uy * along) * 64 + 14); c.rotate(ang);
      c.fillStyle = `rgba(255, 209, 102, ${0.85 - k * 0.2})`;
      c.beginPath(); c.moveTo(9, 0); c.lineTo(-5, -9); c.lineTo(-1, 0); c.lineTo(-5, 9); c.closePath(); c.fill();
      c.restore();
    }
  }
  const by = y - 46 - Math.abs(Math.sin(time * 4)) * 12;
  c.fillStyle = '#ffd166'; c.strokeStyle = '#7a4a10'; c.lineWidth = 3; c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x, by + 22); c.lineTo(x - 16, by + 4); c.lineTo(x - 7, by + 4); c.lineTo(x - 7, by - 14);
  c.lineTo(x + 7, by - 14); c.lineTo(x + 7, by + 4); c.lineTo(x + 16, by + 4); c.closePath();
  c.fill(); c.stroke();
  c.lineJoin = 'miter';
}

/** Patience bar over a queued customer, shown once half of the patience is gone. */
export function drawPatienceBar(c: CanvasRenderingContext2D, wx: number, wy: number, frac: number): void {
  const f = Math.max(0, Math.min(1, frac)), w = 26, x = wx - w / 2, y = wy - 40;
  c.fillStyle = 'rgba(30, 15, 5, 0.55)'; rr(c, x - 1, y - 1, w + 2, 7, 3); c.fill();
  c.fillStyle = f > 0.25 ? '#f2b632' : '#e5484d'; rr(c, x, y, Math.max(2, w * f), 5, 2.5); c.fill();
}

/**
 * VIP Critic (T13): a purple beret and a gold star badge; while the window runs, a gold ring over the head drains
 * (frac = time left). `won`: served in time, the ring becomes a full star.
 */
export function drawCriticMark(c: CanvasRenderingContext2D, wx: number, wy: number, frac: number | null, won: boolean): void {
  c.fillStyle = '#7b4bc9'; c.beginPath(); c.ellipse(wx, wy - 27, 11, 5, -0.15, 0, Math.PI * 2); c.fill();
  c.fillRect(wx - 1, wy - 35, 3, 5);
  const sx = wx, sy = wy - 52;
  c.fillStyle = 'rgba(30, 18, 8, 0.75)'; c.beginPath(); c.arc(sx, sy, 14, 0, Math.PI * 2); c.fill();
  if (frac !== null && !won) {
    c.strokeStyle = frac > 0.33 ? '#ffd23f' : '#ff5a3c'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.arc(sx, sy, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, frac)); c.stroke();
  }
  c.fillStyle = '#ffd23f'; c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 4 : 9, a = -Math.PI / 2 + (i * Math.PI) / 5;
    c.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
  }
  c.closePath(); c.fill();
}

/** Sad emote over a customer leaving without being served (PRD G9: no other penalty). */
export function drawSadEmote(c: CanvasRenderingContext2D, wx: number, wy: number): void {
  const bx = wx + 10, by = wy - 44;
  c.fillStyle = '#8fb3ff'; c.beginPath(); c.arc(bx, by, 9, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#1d2b4f'; c.fillRect(bx - 4, by - 3, 2, 2); c.fillRect(bx + 2, by - 3, 2, 2);
  c.strokeStyle = '#1d2b4f'; c.lineWidth = 1.6; c.beginPath(); c.arc(bx, by + 5, 3.5, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
}

/** Stack tier 1..5 from the amount (balance.cashTiers × venue priceMult): taller stacks for bigger tables. */
export function cashTier(cash: number, priceMult: number, tiers: readonly number[]): number {
  let n = 0;
  for (const t of tiers) if (cash >= t * priceMult) n++;
  return Math.max(1, Math.min(5, n));
}

/** Dirty plate and the CashStack on a table; `tier` 1..5 = number of bill bundles. (x, y) is the table tile. */
export function drawTableCash(c: CanvasRenderingContext2D, x: number, y: number, cash: number, dirty: boolean, tier = 1): void {
  const cx = x * 64 + 32, cy = y * 64 + 32;
  if (dirty) {
    c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(cx - 8, cy - 7, 9, 5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(140, 80, 30, 0.6)'; c.beginPath(); c.ellipse(cx - 9, cy - 7, 4, 2, 0, 0, Math.PI * 2); c.fill();
  }
  if (cash <= 0) return;
  // bundles side by side (tier 1–3), then stacked higher (4–5)
  const bundles = Math.min(tier, 3), height = 2 + Math.max(0, tier - 3) * 2;
  for (let b = 0; b < bundles; b++) {
    const bx = cx + 2 + b * 7 - (bundles - 1) * 3, by = cy - 10 - (b % 2) * 2;
    for (let k = 0; k < height; k++) {
      c.fillStyle = k % 2 ? '#4f9d52' : '#62b866'; rr(c, bx - k * 0.5, by - k * 3, 16, 9, 2); c.fill();
    }
    c.fillStyle = '#e9f7e5'; c.beginPath(); c.arc(bx + 8, by - (height - 1) * 3 + 4, 2.2, 0, Math.PI * 2); c.fill();
  }
  const label = formatCash(cash);
  c.font = `800 15px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const tw = c.measureText(label).width + 10;
  c.fillStyle = 'rgba(30, 60, 30, 0.85)'; rr(c, cx + 11 - tw / 2, cy - 38, tw, 18, 6); c.fill();
  c.fillStyle = '#eaffea'; c.fillText(label, cx + 11, cy - 29);
}
