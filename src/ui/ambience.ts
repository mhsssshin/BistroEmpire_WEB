// v1.1 art pass: the "alive" layer around the venue. Render-time only (never touches the sim):
//  - floor dressing baked into the static layer: a patterned rug under every table spot (unlocked or not);
//  - blueprint ghosts of tables not bought yet, so a player sees at a glance how big the bistro will grow;
//  - lighting: a soft shade map (darker corners, multiply) and flickering warm glows at lamps, active stations and the
//    register (additive), both cached per venue at half resolution;
//  - drifting dust motes in the light;
//  - the surroundings outside the venue: building facade with lit windows above, sidewalk + road with passing cars
//    below, neighbouring walls left/right — a phone in portrait sees a street scene, not black bands;
//  - screen-space flyers: coins that arc from a collected table to the HUD cash counter, and confetti on unlocks.
import type { VenueDef } from '../data/types';
import type { World } from '../sim/World';
import { T, rr, shade } from './venueArt';
import { themeOf } from './venueEnv';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Deterministic hash → [0, 1) (art only). */
function h1(i: number): number { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

// ------------------------------------------------------------------------------------------------ static dressing
/** Rugs under the table spots, drawn into the static floor layer (after the floor, before tables). */
export function drawFloorDressing(c: C, def: VenueDef): void {
  const p = def.palette, th = themeOf(def.id);
  const dark = th.floor === 'grid' || th.floor === 'deck';
  for (const tb of def.layout.tables) {
    const cx = (tb.pos.x + 0.5) * T, cy = (tb.pos.y + 0.6) * T, rx = 1.22 * T, ry = 0.8 * T;
    c.save();
    // a woven rug in the floor's own tone with a thin accent border: it marks the seating spot without shouting
    c.fillStyle = 'rgba(0, 0, 0, 0.1)'; c.beginPath(); c.ellipse(cx, cy + 3, rx + 2, ry + 2, 0, 0, TAU); c.fill();
    c.fillStyle = shade(p.floor, dark ? 0.12 : -0.1); c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.fill();
    c.strokeStyle = shade(th.table.seat, dark ? 0 : -0.05); c.globalAlpha = 0.55; c.lineWidth = 4;
    c.beginPath(); c.ellipse(cx, cy, rx - 6, ry - 5, 0, 0, TAU); c.stroke();
    c.globalAlpha = 0.3; c.lineWidth = 2; c.setLineDash([3, 5]);
    c.beginPath(); c.ellipse(cx, cy, rx - 14, ry - 11, 0, 0, TAU); c.stroke();
    c.restore();
  }
}

/** Soft vignette and a darker back wall, multiplied into the static layer once (no per-frame lighting pass). */
export function bakeShade(c: C, def: VenueDef): void {
  const W = def.layout.size.w * T, H = def.layout.size.h * T;
  c.save(); c.globalCompositeOperation = 'multiply';
  const g = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.3, W / 2, H * 0.55, Math.max(W, H) * 0.72);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)'); g.addColorStop(1, 'rgba(196, 170, 150, 1)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const top = c.createLinearGradient(0, 0, 0, 2 * T);
  top.addColorStop(0, 'rgba(184, 160, 140, 1)'); top.addColorStop(1, 'rgba(255, 255, 255, 1)');
  c.fillStyle = top; c.fillRect(0, 0, W, 2 * T);
  c.restore();
}

// ------------------------------------------------------------------------------------------------ the class
interface Flyer { sx: number; sy: number; cx: number; cy: number; age: number; delay: number; life: number }
interface Confetti { x: number; y: number; vx: number; vy: number; rot: number; vr: number; age: number; life: number; col: string; w: number }
const CONFETTI = ['#ff5f4f', '#ffc53d', '#5fd16a', '#4fc3f7', '#c38bff', '#ffffff'];

export class Ambience {
  private key = '';
  private flyers: Flyer[] = [];
  private confetti: Confetti[] = [];
  /** Coins that reached the HUD since the last read (main pulses the cash pill). */
  arrived = 0;

  /** Light sources for this venue (lamps, unlocked stations, register, windows), cached per venue + unlocked stations. */
  private lights(def: VenueDef, w: World): { x: number; y: number; r: number; a: number }[] {
    const v = w.state.venue;
    const lit = def.stations.filter((id) => (v?.stationLevels[id] ?? 0) > 0);
    const key = `${def.id}|${lit.join(',')}`;
    if (key === this.key) return this.lightList;
    this.key = key;
    const out: { x: number; y: number; r: number; a: number }[] = [];
    for (const d of def.layout.decor) if (d.kind === 'lamp') out.push({ x: (d.pos.x + 0.5) * T, y: d.pos.y * T - 20, r: 1.9 * T, a: 0.32 });
    for (const id of lit) {
      const slot = def.layout.stationSlots[id];
      if (slot) out.push({ x: (slot.pos.x + 0.5) * T, y: (slot.pos.y + 0.9) * T, r: 1.8 * T, a: 0.42 });
    }
    const r = def.layout.register; out.push({ x: (r.x + 0.5) * T, y: (r.y + 0.8) * T, r: 1.4 * T, a: 0.32 });
    this.lightList = out;
    return out;
  }
  private lightList: { x: number; y: number; r: number; a: number }[] = [];

  /** One soft warm radial sprite (64 px), scaled per light: a handful of small additive draws, never a full-screen pass. */
  private blobSprite(def: VenueDef): HTMLCanvasElement | null {
    const warm = themeOf(def.id).awning === 'lanterns' ? '255, 170, 90' : '255, 205, 130';
    if (this.blob && this.blobWarm === warm) return this.blob;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'); if (!g) return null;
    const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, `rgba(${warm}, 1)`); rg.addColorStop(0.45, `rgba(${warm}, 0.45)`); rg.addColorStop(1, `rgba(${warm}, 0)`);
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
    this.blob = cv; this.blobWarm = warm;
    return cv;
  }
  private blob: HTMLCanvasElement | null = null;
  private blobWarm = '';

  // ---------------------------------------------------------------------------------------------- world space
  /** Ghost outlines of tables not bought yet (drawn before the sorted objects). */
  drawBlueprints(c: C, w: World, time: number): void {
    const def = w.venueDef, v = w.state.venue;
    if (!def || !v || w.viewOnly) return;
    const a = 0.62 + 0.14 * Math.sin(time * 2.2);
    c.save();
    for (const tb of def.layout.tables) {
      if (v.tables.find((x) => x.id === tb.id)?.unlocked) continue;
      const cx = (tb.pos.x + 0.5) * T, cy = (tb.pos.y + 0.5) * T;
      c.globalAlpha = a;
      c.setLineDash([8, 6]); c.lineWidth = 3.5; c.strokeStyle = 'rgba(255, 255, 255, 0.95)'; c.fillStyle = 'rgba(110, 190, 255, 0.28)';
      c.beginPath(); c.ellipse(cx, cy + 2, 25, 17, 0, 0, TAU); c.fill(); c.stroke();
      for (const sx of [-1, 1]) { c.beginPath(); c.arc(cx + sx * 34, cy + 8, 9, 0, TAU); c.fill(); c.stroke(); }
      c.setLineDash([]);
    }
    c.restore();
  }

  /** Flickering warm glows over the world (after the objects, before labels), inside the camera transform. */
  drawLight(c: C, w: World, camX: number, camY: number, viewW: number, viewH: number, time: number): void {
    const def = w.venueDef;
    if (!def) return;
    const spr = this.blobSprite(def);
    if (!spr) return;
    c.save(); c.globalCompositeOperation = 'lighter';
    const flick = 1 + 0.08 * Math.sin(time * 3.1) + 0.04 * Math.sin(time * 7.7);
    for (const [i, l] of this.lights(def, w).entries()) {
      if (l.x + l.r < camX || l.x - l.r > camX + viewW || l.y + l.r < camY || l.y - l.r > camY + viewH) continue;
      c.globalAlpha = Math.min(1, l.a * (flick + 0.05 * Math.sin(time * 2 + i)));
      c.drawImage(spr, l.x - l.r, l.y - l.r, 2 * l.r, 2 * l.r);
    }
    c.restore();
  }

  /** Dust motes drifting in the light (screen space, deterministic from time). */
  drawMotes(c: C, viewW: number, viewH: number, time: number): void {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 18; i++) {
      const sp = 6 + h1(i) * 10, life = viewH + 80;
      const y = viewH + 40 - ((time * sp + h1(i + 50) * life) % life);
      const x = h1(i + 9) * viewW + Math.sin(time * 0.6 + i) * 18;
      const al = 0.16 + 0.14 * Math.sin(time * 1.3 + i * 2.1);
      c.fillStyle = `rgba(255, 228, 170, ${Math.max(0, al)})`;
      c.beginPath(); c.arc(x, y, 1.4 + h1(i + 3) * 2.2, 0, TAU); c.fill();
    }
    c.restore();
  }

  // ---------------------------------------------------------------------------------------------- surroundings
  /** Pre-rendered repeating pieces of the street scene at the backing scale (rebuilt per venue / scale). */
  private tiles: { key: string; bay: HTMLCanvasElement[]; street: HTMLCanvasElement | null } = { key: '', bay: [], street: null };

  private ensureTiles(def: VenueDef, scale: number): void {
    const key = `${def.id}|${scale}`;
    if (this.tiles.key === key) return;
    const p = def.palette, night = isNight(def);
    const mk = (w: number, h: number, paint: (k: C) => void) => {
      const cv = document.createElement('canvas'); cv.width = Math.ceil(w * scale); cv.height = Math.ceil(h * scale);
      const k = cv.getContext('2d'); if (k) { k.setTransform(scale, 0, 0, scale, 0, 0); paint(k); }
      return cv;
    };
    // a facade bay (3 × 3 tiles): brick courses + one window, lit or dark, with sill and mullions
    const bay = (lit: boolean, curtain: boolean) => mk(3 * T, 3 * T, (k) => {
      k.fillStyle = shade(p.wall, -0.18); k.fillRect(0, 0, 3 * T, 3 * T);
      k.fillStyle = shade(p.wall, -0.3);
      for (let y = 0; y < 3 * T; y += 12) {
        k.fillRect(0, y, 3 * T, 2);
        for (let x = ((y / 12) & 1) * 16; x < 3 * T; x += 32) k.fillRect(x, y + 2, 2, 10);
      }
      const wx = 0.8 * T, wy = 0.7 * T, ww = 1.4 * T, wh = 1.3 * T;
      k.fillStyle = shade(p.wall, -0.45); rr(k, wx - 6, wy - 6, ww + 12, wh + 12, 6); k.fill();
      const g = k.createLinearGradient(0, wy, 0, wy + wh);
      g.addColorStop(0, lit ? '#ffe7a8' : night ? '#27324f' : '#3a4a66'); g.addColorStop(1, lit ? '#f2a94a' : '#1c2740');
      k.fillStyle = g; k.fillRect(wx, wy, ww, wh);
      if (curtain) { k.fillStyle = 'rgba(217, 87, 43, 0.6)'; k.fillRect(wx, wy, 0.32 * T, wh); k.fillRect(wx + ww - 0.32 * T, wy, 0.32 * T, wh); }
      k.fillStyle = shade(p.wall, -0.45); k.fillRect(wx + ww / 2 - 3, wy, 6, wh); k.fillRect(wx, wy + wh * 0.48, ww, 5);
      k.fillStyle = shade(p.wall, 0.15); k.fillRect(wx - 8, wy + wh + 4, ww + 16, 7);
    });
    // sidewalk, curb and the near half of the road with a lane mark (3 tiles wide, repeats)
    const street = mk(3 * T, 4.6 * T, (k) => {
      k.fillStyle = '#b9b0a4'; k.fillRect(0, 0, 3 * T, 0.9 * T);
      k.fillStyle = '#a39a8e'; for (let x = 0; x < 3 * T; x += T) k.fillRect(x, 0, 2, 0.9 * T);
      k.fillStyle = '#8d857a'; k.fillRect(0, 0.9 * T, 3 * T, 10);
      k.fillStyle = night ? '#23242c' : '#4a4a52'; k.fillRect(0, 0.9 * T + 10, 3 * T, 4.6 * T);
      k.fillStyle = '#f4d35e'; const mid = 0.9 * T + 10 + 1.5 * T;
      k.fillRect(0, mid - 3, 0.8 * T, 6); k.fillRect(1.5 * T, mid - 3, 0.8 * T, 6);
    });
    this.tiles = { key, bay: [bay(true, false), bay(true, true), bay(false, false)], street };
  }

  /**
   * Everything outside the venue rectangle, in world px (inside the camera transform, before the static layer). Built
   * from cached tiles: a few drawImage calls a frame plus the passing cars.
   */
  drawSurroundings(c: C, def: VenueDef, camX: number, camY: number, viewW: number, viewH: number, time: number, scale: number): void {
    const W = def.layout.size.w * T, H = def.layout.size.h * T, p = def.palette;
    const x0 = camX - 2, x1 = camX + viewW + 2, y0 = camY - 2, y1 = camY + viewH + 2;
    if (x0 >= 0 && x1 <= W && y0 >= 0 && y1 <= H) return;
    this.ensureTiles(def, scale);
    const B = 3 * T;
    if (y0 < 0) {
      for (let sy = -B; sy + B > y0; sy -= B) {
        for (let k = Math.floor(x0 / B); k * B < x1; k++) {
          const v = h1(k * 7 + sy * 0.13);
          const img = this.tiles.bay[v > 0.72 ? 2 : v > 0.42 ? 1 : 0];
          if (img) c.drawImage(img, k * B, sy, B, B);
        }
      }
    }
    if (y1 > H) {
      const st = this.tiles.street, sh = 4.6 * T;
      if (st) for (let k = Math.floor(x0 / B); k * B < x1; k++) c.drawImage(st, k * B, H, B, sh);
      if (y1 > H + sh) { c.fillStyle = isNight(def) ? '#23242c' : '#4a4a52'; c.fillRect(x0, H + sh - 1, x1 - x0, y1 - H - sh + 1); }
      const mid = H + 0.9 * T + 10 + 1.5 * T, span = W + 8 * T;
      for (let i = 0; i < 4; i++) {
        const dir = i % 2 ? -1 : 1, speed = 70 + h1(i) * 50;
        const lane = dir > 0 ? mid - 0.85 * T : mid + 0.85 * T;
        let x = ((time * speed + h1(i + 4) * span) % span) - 4 * T;
        if (dir < 0) x = W - x;
        if (lane - 40 > y1 || lane + 30 < y0 || x + 70 < x0 || x - 70 > x1) continue;
        drawCar(c, x, lane, dir, CONFETTI[i % 5]!, isNight(def));
      }
    }
    // left / right: neighbouring walls
    c.fillStyle = shade(p.wall, -0.38);
    const ya = Math.max(y0, 0), yb = Math.min(y1, H);
    if (x0 < 0 && yb > ya) c.fillRect(x0, ya, -x0, yb - ya);
    if (x1 > W && yb > ya) c.fillRect(W, ya, x1 - W, yb - ya);
  }

  // ---------------------------------------------------------------------------------------------- screen space
  /** Coins from a screen point (logical px) to the HUD cash counter. */
  spawnCoins(sx: number, sy: number, n: number): void {
    for (let i = 0; i < n && this.flyers.length < 48; i++) {
      this.flyers.push({ sx: sx + (h1(i + sx) - 0.5) * 30, sy: sy + (h1(i + sy) - 0.5) * 20,
        cx: (h1(i * 3 + sy) - 0.5) * 160, cy: -80 - h1(i * 5 + sx) * 90, age: 0, delay: i * 0.05, life: 0.62 });
    }
  }

  /** A burst of confetti at a screen point (logical px). */
  spawnConfetti(sx: number, sy: number, n = 42): void {
    for (let i = 0; i < n && this.confetti.length < 160; i++) {
      const a = -Math.PI / 2 + (h1(i + sx * 0.1) - 0.5) * 2.2, v = 260 + h1(i * 7 + sy) * 320;
      this.confetti.push({ x: sx, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: h1(i) * TAU, vr: (h1(i + 2) - 0.5) * 18,
        age: 0, life: 1.3 + h1(i + 5) * 0.6, col: CONFETTI[i % CONFETTI.length]!, w: 6 + h1(i + 8) * 6 });
    }
  }

  get liveFx(): number { return this.flyers.length + this.confetti.length; }

  /** Screen-space FX (identity camera). tx/ty: the HUD coin in logical px, or null (coins fade where they are). */
  drawScreen(c: C, dt: number, tx: number | null, ty: number | null): void {
    const d = Math.min(dt, 0.05);
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i]!;
      f.age += d;
      const u = (f.age - f.delay) / f.life;
      if (u < 0) continue;
      if (u >= 1 || tx === null || ty === null) { this.flyers.splice(i, 1); if (u >= 1) this.arrived++; continue; }
      const e = u * u * (3 - 2 * u);
      const mx = (f.sx + tx) / 2 + f.cx, my = Math.min(f.sy, ty) + f.cy;
      const x = (1 - e) * (1 - e) * f.sx + 2 * (1 - e) * e * mx + e * e * tx;
      const y = (1 - e) * (1 - e) * f.sy + 2 * (1 - e) * e * my + e * e * ty;
      const r = 11 * (1 - 0.45 * e);
      c.fillStyle = '#2b160a'; c.beginPath(); c.arc(x, y, r + 2.5, 0, TAU); c.fill();
      c.fillStyle = '#ffc53d'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      c.fillStyle = '#ffe48a'; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.25, r * 0.5, 0, TAU); c.fill();
    }
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const p = this.confetti[i]!;
      p.age += d;
      if (p.age >= p.life) { this.confetti.splice(i, 1); continue; }
      p.vy += 700 * d; p.vx *= 1 - 1.6 * d; p.vy *= 1 - 0.9 * d; p.x += p.vx * d; p.y += p.vy * d; p.rot += p.vr * d;
      c.save(); c.globalAlpha = Math.min(1, (p.life - p.age) * 2.5);
      c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.abs(Math.cos(p.rot * 1.7)) * 0.8 + 0.2);
      c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.w * 0.3, p.w, p.w * 0.6);
      c.restore();
    }
  }
}

function isNight(def: VenueDef): boolean { return def.id === 'night-market' || def.id === 'skyline-bistro'; }

function drawCar(c: C, x: number, y: number, dir: number, body: string, night: boolean): void {
  c.save(); c.translate(x, y); c.scale(dir, 1);
  c.fillStyle = 'rgba(0, 0, 0, 0.25)'; c.beginPath(); c.ellipse(0, 22, 62, 9, 0, 0, TAU); c.fill();
  c.fillStyle = '#2b160a'; rr(c, -60, -14, 120, 36, 14); c.fill();
  c.fillStyle = body; rr(c, -57, -11, 114, 30, 12); c.fill();
  c.fillStyle = '#2b160a'; rr(c, -32, -34, 60, 26, 10); c.fill();
  c.fillStyle = body; rr(c, -29, -31, 54, 22, 8); c.fill();
  c.fillStyle = '#bfe6ff'; rr(c, -25, -28, 21, 16, 4); c.fill(); rr(c, 0, -28, 21, 16, 4); c.fill();
  c.fillStyle = 'rgba(255, 255, 255, 0.35)'; c.fillRect(-50, -6, 96, 4);
  for (const wx of [-34, 34]) { c.fillStyle = '#2b160a'; c.beginPath(); c.arc(wx, 20, 11, 0, TAU); c.fill(); c.fillStyle = '#9aa0a8'; c.beginPath(); c.arc(wx, 20, 5, 0, TAU); c.fill(); }
  c.fillStyle = night ? '#fff2a8' : '#fff7d6'; c.beginPath(); c.arc(55, 0, 5, 0, TAU); c.fill();
  if (night) {
    const g = c.createRadialGradient(70, 4, 2, 90, 6, 70); g.addColorStop(0, 'rgba(255, 240, 170, 0.5)'); g.addColorStop(1, 'rgba(255, 240, 170, 0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(58, -6); c.lineTo(150, -30); c.lineTo(150, 40); c.lineTo(58, 8); c.fill();
  }
  c.fillStyle = '#ff6b5a'; c.fillRect(-58, -4, 4, 8);
  c.restore();
}
