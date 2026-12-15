// Vector source art for customers, staff, order bubbles and table cash (T06/T11). The renderer draws characters and
// dish icons through the sprite atlas (atlas.ts, T26), which bakes these functions at the backing-store scale.
// World logical pixels, 1 tile = 64. (wx, wy) is the agent's feet-centre anchor at the middle of its tile.
import { FONT, rr, shade, shadow } from './venueArt';
import { arms, buttons, head, legs, toque, torso, type HairStyle } from './charArt';
import { formatCash } from './format';
import { drawMenuIcon, drawPlate } from './menuArt';
import { atlas, spriteDish } from './atlas';

export { drawMenuIcon };

/** Customer looks: skin, hair (colour + style), top (colour + cut), trousers, shoes, accessories. */
interface Look { skin: string; hair: string; style: HairStyle; top: string; cut: 'hoodie' | 'collar' | 'jacket' | 'stripes' | 'tee' | 'dress'; legs: string; shoe: string; glasses?: boolean }
const LOOKS: Look[] = [
  { skin: '#f6d3b3', hair: '#4a2c17', style: 'short', top: '#3d8bd9', cut: 'hoodie', legs: '#2f3b52', shoe: '#1f2533' },
  { skin: '#e9b98f', hair: '#e0b04a', style: 'bob', top: '#5aa846', cut: 'collar', legs: '#5a4632', shoe: '#3a2a1c' },
  { skin: '#f1c9a5', hair: '#1d1d1d', style: 'bun', top: '#9b59b6', cut: 'jacket', legs: '#30303a', shoe: '#1b1b22', glasses: true },
  { skin: '#c98b5e', hair: '#7a3b1d', style: 'curly', top: '#e67e22', cut: 'stripes', legs: '#2c3e50', shoe: '#202a36' },
  { skin: '#8d5a3b', hair: '#2a1a10', style: 'spiky', top: '#16a085', cut: 'tee', legs: '#3b2f2f', shoe: '#eeeeee' },
  { skin: '#ffdcc0', hair: '#222222', style: 'ponytail', top: '#e84f6b', cut: 'dress', legs: '#2d2d44', shoe: '#7a1e33' },
];

/** Outfit detail over a customer's torso (x, y = torso top-left, 22 × 19). */
function outfit(c: CanvasRenderingContext2D, lk: Look, x: number, y: number): void {
  const cx = x + 11, dark = shade(lk.top, -0.3), light = shade(lk.top, 0.35);
  switch (lk.cut) {
    case 'hoodie':
      c.strokeStyle = '#f4f4f4'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - 2.5, y + 2); c.lineTo(cx - 2.5, y + 7); c.moveTo(cx + 2.5, y + 2); c.lineTo(cx + 2.5, y + 7); c.stroke();
      c.fillStyle = dark; rr(c, cx - 6, y + 11, 12, 5, 2); c.fill();
      break;
    case 'collar':
      c.fillStyle = '#ffffff';
      c.beginPath(); c.moveTo(cx - 6, y + 0.5); c.lineTo(cx, y + 3.5); c.lineTo(cx - 3, y + 6); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(cx + 6, y + 0.5); c.lineTo(cx, y + 3.5); c.lineTo(cx + 3, y + 6); c.closePath(); c.fill();
      buttons(c, cx, y + 7, 3, 3.5, dark);
      break;
    case 'jacket':
      c.fillStyle = '#f7f3ea'; rr(c, cx - 3.5, y + 0.5, 7, 17.5, 2); c.fill();
      c.fillStyle = dark; c.beginPath(); c.moveTo(cx - 3.5, y + 1); c.lineTo(cx - 1, y + 7); c.lineTo(cx - 5, y + 4); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(cx + 3.5, y + 1); c.lineTo(cx + 1, y + 7); c.lineTo(cx + 5, y + 4); c.closePath(); c.fill();
      break;
    case 'stripes':
      c.save(); rr(c, x, y, 22, 19, 8); c.clip(); c.fillStyle = light;
      for (let k = 0; k < 4; k++) c.fillRect(x, y + 3 + k * 4.6, 22, 1.9);
      c.restore();
      break;
    case 'tee':
      c.strokeStyle = dark; c.lineWidth = 1.2; c.beginPath(); c.arc(cx, y - 0.5, 4, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      c.fillStyle = light; c.beginPath(); c.arc(cx + 1, y + 9.5, 3.2, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(cx + 1, y + 9.5, 1.3, 0, Math.PI * 2); c.fill();
      break;
    case 'dress':
      c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(cx, y + 1, 5, 2.4, 0, 0, Math.PI); c.fill();
      c.fillStyle = dark; c.fillRect(x + 1, y + 10, 20, 2.2);
      break;
  }
}

export function drawCustomer(c: CanvasRenderingContext2D, wx: number, wy: number, look: number, face: 1 | -1, walkPhase: number,
  seated: boolean): void {
  const lk = LOOKS[look % LOOKS.length] ?? LOOKS[0]!;
  const ph = walkPhase > 0 ? Math.sin((walkPhase / 9) * Math.PI) : 0;
  shadow(c, wx, wy + 17, 14, 5);
  legs(c, wx, { color: lk.legs, shoe: lk.shoe, seated, ph, y: seated ? wy + 7 : wy + 6.5 });
  const y = wy - Math.abs(ph) * 2;
  if (lk.cut === 'hoodie') { c.fillStyle = shade(lk.top, -0.25); c.beginPath(); c.ellipse(wx - face, y - 7.5, 9.5, 4, 0, 0, Math.PI * 2); c.fill(); }
  if (lk.cut === 'dress') {   // flared skirt under the bodice
    c.fillStyle = shade(lk.top, -0.1);
    c.beginPath(); c.moveTo(wx - 10, y + 4); c.lineTo(wx + 10, y + 4); c.lineTo(wx + 13.5, y + 14.5); c.quadraticCurveTo(wx, y + 17, wx - 13.5, y + 14.5); c.closePath(); c.fill();
  }
  torso(c, { color: lk.top, x: wx - 11, y: y - 8, w: 22, h: 19, r: 8 });
  outfit(c, lk, wx - 11, y - 8);
  arms(c, wx, y - 6, lk.top, lk.skin, 11, seated ? 0 : ph);
  head(c, { x: wx, y: y - 17, r: 10, face, skin: lk.skin, hair: lk.hair, style: lk.style, mood: 'happy', glasses: lk.glasses });
}

/**
 * Staff: the Chef in a double-breasted white jacket, blue neckerchief and a pleated toque (stands behind the
 * counter, so no legs; arms work and the face concentrates while cooking), the Runner (waiter) in a black vest
 * with a red bow tie and slicked hair, the Cashier in a green vest with a visor and a gold name badge.
 * (wx, wy) = feet centre, world px.
 */
export function drawStaff(c: CanvasRenderingContext2D, wx: number, wy: number, role: 'chef' | 'runner' | 'cashier',
  face: 1 | -1, walkPhase: number, busy = false, bobPhase = walkPhase): void {
  const ph = walkPhase > 0 ? Math.sin((walkPhase / 8) * Math.PI) : 0;
  const bob = busy ? Math.abs(Math.sin(bobPhase / 6)) * 2 : 0;
  if (role !== 'chef') {
    shadow(c, wx, wy + 17, 14, 5);
    legs(c, wx, { color: '#2f3440', shoe: '#15181f', seated: false, ph, y: wy + 6.5 });
  }
  const y = wy - Math.abs(ph) * 2 - bob;
  const skin = role === 'chef' ? '#f1c9a5' : role === 'runner' ? '#e2ae86' : '#f6d3b3';
  if (role === 'chef') {
    torso(c, { color: '#fbfaf6', x: wx - 11, y: y - 8, w: 22, h: 20, r: 8 });
    buttons(c, wx - 3.5, y - 2, 3, 4.5, '#9aa3b5'); buttons(c, wx + 3.5, y - 2, 3, 4.5, '#9aa3b5');
    c.fillStyle = '#3d7bd9'; c.beginPath(); c.moveTo(wx - 7.5, y - 7.5); c.lineTo(wx + 7.5, y - 7.5); c.lineTo(wx, y - 1); c.closePath(); c.fill();
    c.fillStyle = '#2c5fae'; c.beginPath(); c.arc(wx, y - 6.5, 2, 0, Math.PI * 2); c.fill();
    const work = busy ? Math.abs(Math.sin(bobPhase / 3)) * 4 : 0;
    arms(c, wx, y - 6, '#f1efe9', skin, 11, 0, work, Math.sin(bobPhase / 3) > 0 ? 1 : -1);
    head(c, { x: wx, y: y - 17, r: 10, face, skin, hair: '#3b2414', style: 'short', mood: busy ? 'focused' : 'happy' });
    toque(c, wx, y - 17, 10);
    return;
  }
  if (role === 'runner') {
    torso(c, { color: '#fbfaf6', x: wx - 11, y: y - 8, w: 22, h: 19, r: 8 });
    c.fillStyle = '#2a2d38';
    c.save(); rr(c, wx - 11, y - 8, 22, 19, 8); c.clip();
    c.beginPath(); c.moveTo(wx - 11, y - 8); c.lineTo(wx - 3, y - 8); c.lineTo(wx - 1.5, y + 11); c.lineTo(wx - 11, y + 11); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(wx + 11, y - 8); c.lineTo(wx + 3, y - 8); c.lineTo(wx + 1.5, y + 11); c.lineTo(wx + 11, y + 11); c.closePath(); c.fill();
    c.restore();
    buttons(c, wx - 3.2, y + 1, 2, 4, '#c9a54a');
    c.fillStyle = '#d94b3d';
    c.beginPath(); c.moveTo(wx - 5, y - 7); c.lineTo(wx, y - 4.5); c.lineTo(wx - 5, y - 2); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(wx + 5, y - 7); c.lineTo(wx, y - 4.5); c.lineTo(wx + 5, y - 2); c.closePath(); c.fill();
    c.fillStyle = '#a8352a'; c.beginPath(); c.arc(wx, y - 4.5, 1.5, 0, Math.PI * 2); c.fill();
    arms(c, wx, y - 6, '#f1efe9', skin, 11, ph);
    head(c, { x: wx, y: y - 17, r: 10, face, skin, hair: '#3b2414', style: 'slick', mood: 'happy' });
    return;
  }
  // cashier
  torso(c, { color: '#fbfaf6', x: wx - 11, y: y - 8, w: 22, h: 19, r: 8 });
  c.save(); rr(c, wx - 11, y - 8, 22, 19, 8); c.clip();
  c.fillStyle = '#3c9a4f'; c.fillRect(wx - 11, y - 8, 8, 19); c.fillRect(wx + 3, y - 8, 8, 19);
  c.fillStyle = 'rgba(0, 0, 0, 0.15)'; c.fillRect(wx + 3, y - 8, 1.2, 19); c.fillRect(wx - 4.2, y - 8, 1.2, 19);
  c.restore();
  c.fillStyle = '#ffd166'; rr(c, wx + 4.5, y - 3, 5, 3.2, 1); c.fill();
  arms(c, wx, y - 6, '#3c9a4f', skin, 11, ph);
  head(c, { x: wx, y: y - 17, r: 10, face, skin, hair: '#6b3e1f', style: 'ponytail', mood: 'happy' });
  // visor: band over the forehead and a brim toward the facing side
  c.fillStyle = '#2d7a3d';
  c.save(); c.beginPath(); c.arc(wx, y - 17, 10.6, 0, Math.PI * 2); c.clip(); c.fillRect(wx - 12, y - 25.5, 24, 4.2); c.restore();
  c.fillStyle = '#3aa352'; c.beginPath(); c.ellipse(wx + face * 6, y - 21.5, 8, 2.6, face * 0.12, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#1f5a2c'; c.lineWidth = 0.8; c.stroke();
}

/**
 * Order bubble above a customer: the dish icon, and while waiting a patience ring that drains clockwise
 * (green → amber → red). `frac` ∈ [0,1] is patience left; null hides the ring (still ordering).
 */
export function drawOrderBubble(c: CanvasRenderingContext2D, wx: number, wy: number, icon: string, frac: number | null): void {
  const bx = wx, by = wy - 52, r = 17;
  atlas.draw(c, 'bubble', bx, by, -20, -20, 42, 48, (k) => {   // baked: the lit bubble and its shadow
    k.fillStyle = 'rgba(40, 20, 5, 0.25)'; k.beginPath(); k.arc(1.5, 2.5, r + 1, 0, Math.PI * 2); k.fill();
    const bg = k.createRadialGradient(-5, -6, 2, 0, 0, r + 2);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#f3e6cf');
    k.fillStyle = bg; k.strokeStyle = 'rgba(120, 80, 40, 0.45)'; k.lineWidth = 1.2;
    k.beginPath(); k.arc(0, 0, r, Math.PI * 0.62, Math.PI * 2.38); k.lineTo(0, r + 7); k.closePath(); k.fill(); k.stroke();
  });
  if (frac !== null) {
    const f = Math.max(0, Math.min(1, frac));
    c.strokeStyle = 'rgba(0, 0, 0, 0.12)'; c.lineWidth = 4;
    c.beginPath(); c.arc(bx, by, r - 1, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = f > 0.5 ? '#3fb950' : f > 0.25 ? '#f2b632' : '#e5484d';
    c.beginPath(); c.arc(bx, by, r - 1, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); c.stroke();
  }
  spriteDish(c, icon, bx, by);
}

/** A shaded plate from the atlas (baked once per size). */
function spritePlate(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  atlas.draw(c, `pl|${rx}|${ry}`, cx, cy, -rx - 2, -ry - 2, rx * 2 + 5, ry * 2.6 + 4, (k) => drawPlate(k, 0, 0, rx, ry));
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
    spritePlate(c, cx, cy + 2, 10.5, 5);
    spriteDish(c, icon, cx, cy - 3, 0.7);
  }
}

/** Dishes the owner carries: a little tower of plates over the hands. (wx, wy) = owner anchor. */
export function drawCarry(c: CanvasRenderingContext2D, wx: number, wy: number, icons: readonly string[]): void {
  if (icons.length === 0) return;
  // a round silver serving tray with a soft drop shadow on the floor and a rim highlight
  atlas.draw(c, 'tray', wx + 16, wy + 3, -16, -7, 34, 27, (k) => {   // baked: silver tray + floor shadow
    k.fillStyle = 'rgba(40, 20, 5, 0.18)'; k.beginPath(); k.ellipse(2, 14, 12, 3.5, 0, 0, Math.PI * 2); k.fill();
    const tg = k.createLinearGradient(-14, -4, 14, 4);
    tg.addColorStop(0, '#f2f4f7'); tg.addColorStop(0.5, '#c4cad3'); tg.addColorStop(1, '#8e97a5');
    k.fillStyle = '#6f7785'; k.beginPath(); k.ellipse(0, 1.6, 14, 5, 0, 0, Math.PI * 2); k.fill();
    k.fillStyle = tg; k.beginPath(); k.ellipse(0, 0, 14, 5, 0, 0, Math.PI * 2); k.fill();
    k.strokeStyle = 'rgba(255, 255, 255, 0.8)'; k.lineWidth = 1; k.beginPath(); k.ellipse(0, 0, 11.5, 3.6, 0, Math.PI * 1.1, Math.PI * 1.75); k.stroke();
  });
  icons.forEach((icon, k) => {
    const cy = wy - 4 - k * 12, cx = wx + 16;
    spritePlate(c, cx, cy + 4, 11, 4.5);
    spriteDish(c, icon, cx, cy - 1, 0.6);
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
  // VIP: a shaded beret with a stalk and a monocle glint
  const bg = c.createLinearGradient(wx - 11, wy - 32, wx + 11, wy - 22);
  bg.addColorStop(0, '#9b6be0'); bg.addColorStop(1, '#5a2f9e');
  c.fillStyle = bg; c.beginPath(); c.ellipse(wx, wy - 27, 12, 5.5, -0.15, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#3f1f73'; c.lineWidth = 1; c.stroke();
  c.fillStyle = 'rgba(255, 255, 255, 0.35)'; c.beginPath(); c.ellipse(wx - 4, wy - 29, 4, 1.6, -0.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#5a2f9e'; rr(c, wx - 1, wy - 36, 3, 6, 1.5); c.fill();
  c.strokeStyle = '#ffd23f'; c.lineWidth = 1.1; c.beginPath(); c.arc(wx + 5.5, wy - 17, 3.1, 0, Math.PI * 2); c.stroke();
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
  const bx = wx + 10, by = wy - 46;
  c.fillStyle = 'rgba(30, 40, 80, 0.25)'; c.beginPath(); c.arc(bx + 1, by + 2, 11, 0, Math.PI * 2); c.fill();
  const g = c.createRadialGradient(bx - 3, by - 4, 1, bx, by, 11);
  g.addColorStop(0, '#d6e4ff'); g.addColorStop(1, '#7fa2f0');
  c.fillStyle = g; c.beginPath(); c.arc(bx, by, 10, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#3d5aa8'; c.lineWidth = 1.2; c.stroke();
  c.fillStyle = '#1d2b4f';
  c.beginPath(); c.ellipse(bx - 3.4, by - 1.5, 1.4, 1.9, 0, 0, Math.PI * 2); c.ellipse(bx + 3.4, by - 1.5, 1.4, 1.9, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#1d2b4f'; c.lineWidth = 1.5; c.lineCap = 'round';
  c.beginPath(); c.arc(bx, by + 6, 3.6, Math.PI * 1.2, Math.PI * 1.8); c.stroke(); c.lineCap = 'butt';
  c.fillStyle = '#4fb3ff'; c.beginPath(); c.moveTo(bx + 6.5, by - 1); c.quadraticCurveTo(bx + 9, by + 3, bx + 6.5, by + 4); c.quadraticCurveTo(bx + 4, by + 3, bx + 6.5, by - 1); c.fill();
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
