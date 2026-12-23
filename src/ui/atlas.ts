// Sprite atlas (T26, OPEN Q4 default: atlas for characters and food). Sprites are baked at runtime from the vector
// art in agentArt/menuArt/venueArt at the stage's backing-store scale (CSS size × DPR, DPR capped at 2), so they are
// pixel-sharp at DPR 1 and 2 and cost 0 bytes of download. Baking happens once per sprite and scale, into 1024² pages
// with shelf packing; a scale change (resize, DPR change) or a lost context drops every page.
// Walk/bob cycles are quantized to 8 frames per cycle (a frame lasts 2 ticks at 60 Hz).
import { drawCustomer, drawMenuIcon, drawStaff } from './agentArt';
import { drawOwner } from './charArt';
import { paintSprite } from './spritePaint';
import { draw3d, footShadow, has3d } from './sprites3d';
import PaintWorker from './spritePaint.worker?worker&inline';

const PAGE = 1024;
const PAD = 2;

interface Sprite { page: number; sx: number; sy: number; sw: number; sh: number; x0: number; y0: number; w: number; h: number }
/** One sprite to bake: key, box around the anchor (world px) and the vector paint. */
export interface BakeJob { key: string; x0: number; y0: number; w: number; h: number; paint: (k: CanvasRenderingContext2D) => void }

export class SpriteAtlas {
  private pages: HTMLCanvasElement[] = [];
  private sprites = new Map<string, Sprite>();
  private scale = 0;
  private shelfX = 0;
  private shelfY = 0;
  private shelfH = 0;
  /** Sprites baked since the last scale change (tests). */
  baked = 0;
  /** Draws served from the atlas (tests). */
  hits = 0;
  /** Set when a 2D context could not be made: callers fall back to direct vector drawing. */
  disabled = false;

  private version = -1;
  /** Paint-pass work so far (tests): count and wall ms. */
  litN = 0;
  litMs = 0;
  /** Paint pass on baked sprites (D-008); tests may switch it off to compare. */
  lit = true;
  private scratch: CanvasRenderingContext2D | null = null;

  private scratchCtx(w: number, h: number): CanvasRenderingContext2D | null {
    if (!this.scratch) {
      const cv = document.createElement('canvas');
      this.scratch = cv.getContext('2d', { willReadFrequently: true });
      if (!this.scratch) return null;
    }
    const cv = this.scratch.canvas;
    if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    return this.scratch;
  }

  /** Called every frame: a new backing scale or stage layout (resize, DPR, restored context) drops every page. */
  setScale(s: number, layoutVersion = 0): void {
    if (s === this.scale && layoutVersion === this.version) return;
    this.scale = s; this.version = layoutVersion;
    this.reset();
  }

  private queue: BakeJob[] = [];
  /** Queue sprites to bake ahead of use (pump() bakes them within a per-frame time budget). */
  prewarm(jobs: readonly BakeJob[]): void { this.queue.push(...jobs); }
  /** Sprites still waiting to be pre-baked (tests). */
  get pending(): number { return this.queue.length; }
  /**
   * Bake queued sprites until `budgetMs` of wall time is spent (art pass: illustrated sprites cost more to bake, so
   * baking them on first use made frame-time spikes; the queue spreads that work over the first frames of a venue).
   */
  pump(budgetMs: number, now: () => number): void {
    if (this.disabled || this.scale <= 0) return;
    const t0 = now();
    while (this.queue.length > 0 && now() - t0 < budgetMs) {
      const j = this.queue.shift()!;
      if (!this.sprites.has(j.key) && this.bake(j.key, j.x0, j.y0, j.w, j.h, j.paint, false) && this.lit) this.relight.push(j);
    }
    // sprites baked on demand were drawn unlit (no frame spike): light them here, inside the same budget
    while (this.relight.length > 0 && now() - t0 < budgetMs) this.light(this.relight.shift()!);
  }

  /** Sprites baked on first use without the paint pass, waiting for pump() to light them (D-008). */
  private relight: BakeJob[] = [];
  /** Sprites still waiting for their paint pass (tests). */
  get unlit(): number { return this.relight.length; }

  private worker: Worker | null | undefined;
  private inflight = new Map<number, { key: string; gen: number; w: number; h: number }>();
  private nextId = 1;
  private gen = 0;

  /** The paint-pass worker, or null where workers are unavailable (then the pass runs here, inside pump's budget). */
  private paintWorker(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const w: Worker = new (PaintWorker as unknown as { new(): Worker })();
      w.onmessage = (e: MessageEvent<{ id: number; buf: ArrayBuffer }>) => this.landed(e.data.id, e.data.buf);
      w.onerror = () => { this.worker = null; };
      this.worker = w;
    } catch { this.worker = null; }
    return this.worker;
  }

  /** A lit sprite came back from the worker: put it on its page unless the atlas was reset meanwhile. */
  private landed(id: number, buf: ArrayBuffer): void {
    const job = this.inflight.get(id);
    this.inflight.delete(id);
    if (!job || job.gen !== this.gen) return;
    const sp = this.sprites.get(job.key), g = sp ? this.pages[sp.page]?.getContext('2d') : null;
    if (!sp || !g) return;
    g.putImageData(new ImageData(new Uint8ClampedArray(buf), job.w, job.h), sp.sx, sp.sy);
    this.litN++;
  }

  /** Re-render a sprite into the CPU scratch canvas and light it (worker when available; no GPU readback). */
  private light(j: BakeJob): void {
    const sp = this.sprites.get(j.key), page = sp ? this.pages[sp.page] : undefined;
    if (!sp || !page) return;
    const k = this.scratchCtx(sp.sw, sp.sh), g = page.getContext('2d');
    if (!k || !g) return;
    const s = this.scale;
    k.setTransform(1, 0, 0, 1, 0, 0);
    k.clearRect(0, 0, sp.sw, sp.sh);
    k.setTransform(s, 0, 0, s, PAD - j.x0 * s, PAD - j.y0 * s);
    j.paint(k);
    k.setTransform(1, 0, 0, 1, 0, 0);
    const t0 = performance.now();
    const img = k.getImageData(0, 0, sp.sw, sp.sh);
    const wk = this.paintWorker();
    if (wk) {
      const id = this.nextId++;
      this.inflight.set(id, { key: j.key, gen: this.gen, w: sp.sw, h: sp.sh });
      wk.postMessage({ id, w: sp.sw, h: sp.sh, s, buf: img.data.buffer }, [img.data.buffer]);
    } else {
      paintSprite(img, s);
      g.putImageData(img, sp.sx, sp.sy);
      this.litN++;
    }
    this.litMs += performance.now() - t0;
  }

  reset(): void {
    this.pages = []; this.sprites.clear(); this.queue = []; this.relight = []; this.gen++; this.inflight.clear();
    this.shelfX = 0; this.shelfY = 0; this.shelfH = 0; this.baked = 0;
  }

  get pageCount(): number { return this.pages.length; }
  get currentScale(): number { return this.scale; }
  get spriteCount(): number { return this.sprites.size; }
  /** Page canvases (tests and the atlas review sheet). */
  pageCanvas(i: number): HTMLCanvasElement | undefined { return this.pages[i]; }

  /**
   * Draw sprite `key` with its anchor at world (wx, wy). The box (x0, y0, w, h) is in world px relative to the anchor
   * and must contain everything `paint` draws around (0, 0).
   */
  draw(c: CanvasRenderingContext2D, key: string, wx: number, wy: number, x0: number, y0: number, w: number, h: number,
    paint: (k: CanvasRenderingContext2D) => void): void {
    const s = this.scale;
    let sp = this.sprites.get(key);
    if (!sp && !this.disabled && s > 0) {
      sp = this.bake(key, x0, y0, w, h, paint, false) ?? undefined;
      // rendered 3D frames (D-009) are already lit: no paint pass
      if (sp && this.lit && !key.startsWith('3d|')) this.relight.push({ key, x0, y0, w, h, paint });
    }
    const page = sp ? this.pages[sp.page] : undefined;
    if (!sp || !page) {   // fallback: vector draw
      c.save(); c.translate(wx, wy); paint(c); c.restore();
      return;
    }
    this.hits++;
    // snap to backing-store pixels so the baked texels map 1:1 (no resampling blur)
    const dx = Math.round((wx + sp.x0) * s) / s - PAD / s, dy = Math.round((wy + sp.y0) * s) / s - PAD / s;
    c.drawImage(page, sp.sx, sp.sy, sp.sw, sp.sh, dx, dy, sp.sw / s, sp.sh / s);
  }

  private bake(key: string, x0: number, y0: number, w: number, h: number, paint: (k: CanvasRenderingContext2D) => void,
    lit = this.lit): Sprite | null {
    const s = this.scale;
    const sw = Math.ceil(w * s) + PAD * 2, sh = Math.ceil(h * s) + PAD * 2;
    if (sw > PAGE || sh > PAGE) return null;
    if (this.pages.length === 0 || this.shelfX + sw > PAGE) { this.shelfX = 0; this.shelfY += this.shelfH; this.shelfH = 0; }
    if (this.pages.length === 0 || this.shelfY + sh > PAGE) {
      const cv = document.createElement('canvas');
      cv.width = PAGE; cv.height = PAGE;
      if (!cv.getContext('2d')) { this.disabled = true; return null; }
      this.pages.push(cv);
      this.shelfX = 0; this.shelfY = 0; this.shelfH = 0;
    }
    const pi = this.pages.length - 1;
    const g = this.pages[pi]!.getContext('2d')!;
    const sx = this.shelfX, sy = this.shelfY;
    // draw into a CPU-readable scratch canvas, run the paint pass (D-008), then copy onto the page
    const k = this.scratchCtx(sw, sh);
    if (k) {
      k.setTransform(1, 0, 0, 1, 0, 0);
      k.clearRect(0, 0, sw, sh);
      k.setTransform(s, 0, 0, s, PAD - x0 * s, PAD - y0 * s);
      paint(k);
      k.setTransform(1, 0, 0, 1, 0, 0);
      if (lit) {
        const t0 = performance.now();
        const img = k.getImageData(0, 0, sw, sh);
        paintSprite(img, s);
        g.putImageData(img, sx, sy);
        this.litN++; this.litMs += performance.now() - t0;
      } else {
        g.clearRect(sx, sy, sw, sh);
        g.drawImage(k.canvas, 0, 0, sw, sh, sx, sy, sw, sh);
      }   // replaces the slot's pixels outright (sprites never overlap)
    } else {
      g.save();
      g.beginPath(); g.rect(sx, sy, sw, sh); g.clip();
      g.setTransform(s, 0, 0, s, sx + PAD - x0 * s, sy + PAD - y0 * s);
      paint(g);
      g.restore();
    }
    this.shelfX += sw; this.shelfH = Math.max(this.shelfH, sh);
    const sp: Sprite = { page: pi, sx, sy, sw, sh, x0, y0, w, h };
    this.sprites.set(key, sp);
    this.baked++;
    return sp;
  }
}

export const atlas = new SpriteAtlas();

const FRAMES = 8;
/** D-009: ticks per walk cycle of the rendered characters, and how many guest models the sheet has. */
const WALK3D = 34;
const GUESTS3D = 8;
/** Rendered characters' size relative to their 150 world px per metre render scale (fits the 64 px tile grid). */
const CHAR3D = 0.72;
/** Quantize a cycle phase `t` of period `period` to one of 8 frames: returns [frame, phase at that frame]. */
function frame(t: number, period: number): [number, number] {
  const f = Math.floor((((t % period) + period) % period) / period * FRAMES) % FRAMES;
  return [f, (f * period) / FRAMES];
}

// Pose jobs: one function per sprite family gives the atlas key, box and paint for a quantized pose, so drawing and
// pre-warming (warmJobs) can never disagree on a key.
type Role = 'chef' | 'runner' | 'cashier';
const LOOK_COUNT = 6;
/** v1.1: characters are drawn 25 % larger than their source art (feet anchor unchanged) so they read as heroes. */
export const CHAR_SCALE = 1.25;
function big(x0: number, y0: number, w: number, h: number, paint: (k: CanvasRenderingContext2D) => void) {
  const S = CHAR_SCALE;
  return { x0: x0 * S, y0: y0 * S, w: w * S, h: h * S, paint: (k: CanvasRenderingContext2D) => { k.scale(S, S); paint(k); } };
}

function customerJob(look: number, face: 1 | -1, f: number, seated: boolean): BakeJob {
  const qp = f < 0 ? 0 : f === 0 ? 18 : (f * 18) / FRAMES;   // phase 0 means idle to drawCustomer; a full cycle is the same pose
  return { key: `cu|${look}|${face}|${seated ? 1 : 0}|${f}`, ...big(-22, -40, 44, 66, (k) => drawCustomer(k, 0, 0, look, face, qp, seated)) };
}
function staffJob(role: Role, face: 1 | -1, fw: number, fb: number, busy: boolean): BakeJob {
  // drawStaff: legs swing with sin(walk/8·π) (period 16), a busy body bobs with |sin(walk/6)| (period 6π)
  const wp = fw < 0 ? 0 : fw === 0 ? 16 : (fw * 16) / FRAMES, pb = fb < 0 ? 0 : (fb * 6 * Math.PI) / FRAMES;
  return { key: `st|${role}|${face}|${fw}|${fb}|${busy ? 1 : 0}`, ...big(-24, -58, 48, 84, (k) => drawStaff(k, 0, 0, role, face, wp, busy, pb)) };
}
function ownerJob(accent: string, face: 1 | -1, f: number): BakeJob {
  const qp = f < 0 ? 0 : f === 0 ? 20 : (f * 20) / FRAMES;
  return { key: `ow|${accent}|${face}|${f}`, ...big(-26, -60, 52, 88, (k) => drawOwner(k, 0, 0, accent, face, qp)) };
}
function dishJob(icon: string, size: number): BakeJob {
  return { key: `di|${icon}|${size}`, x0: -16 * size, y0: -16 * size, w: 32 * size, h: 32 * size, paint: (k) => {
    if (size !== 1) k.scale(size, size);
    drawMenuIcon(k, icon, 0, 0);
  } };
}
function drawJob(c: CanvasRenderingContext2D, j: BakeJob, wx: number, wy: number): void {
  atlas.draw(c, j.key, wx, wy, j.x0, j.y0, j.w, j.h, j.paint);
}

/** Customer sprite (look × facing × seated × 8 walk frames + idle). */
export function spriteCustomer(c: CanvasRenderingContext2D, wx: number, wy: number, look: number, face: 1 | -1,
  walkPhase: number, seated: boolean): void {
  if (has3d()) {   // D-009: rendered Kenney characters (8 guests), mirrored for facing left
    const pose = seated ? 'sit.0' : walkPhase > 0 ? `walk.${frame(walkPhase, WALK3D)[0]}` : 'idle.0';
    if (!seated) footShadow(c, wx, wy, 12, 4.5);
    if (draw3d(c, `cu${((look % GUESTS3D) + GUESTS3D) % GUESTS3D}.${pose}`, wx, wy, face < 0, CHAR3D)) return;
  }
  drawJob(c, customerJob(look % LOOK_COUNT, face, walkPhase > 0 ? frame(walkPhase, 18)[0] : -1, seated), wx, wy);
}

/** Staff sprite (role × facing × walk frame × busy-bob frame). */
export function spriteStaff(c: CanvasRenderingContext2D, wx: number, wy: number, role: Role,
  face: 1 | -1, walkPhase: number, busy: boolean): void {
  if (has3d()) {
    const work = busy && role !== 'runner';
    const pose = work ? `work.${Math.floor(walkPhase / 6) % 6}` : walkPhase > 0 ? `walk.${frame(walkPhase, WALK3D)[0]}` : 'idle.0';
    footShadow(c, wx, wy, 12, 4.5);
    if (draw3d(c, `${role}.${pose}`, wx, wy, face < 0, CHAR3D)) return;
  }
  const fw = walkPhase > 0 ? frame(walkPhase, 16)[0] : -1;
  const fb = busy && walkPhase > 0 ? frame(walkPhase, 6 * Math.PI)[0] : -1;
  drawJob(c, staffJob(role, face, fw, fb, busy), wx, wy);
}

/** Owner sprite (accent × facing × 8 walk frames + idle). */
export function spriteOwner(c: CanvasRenderingContext2D, wx: number, wy: number, accent: string, face: 1 | -1, walk: number): void {
  if (has3d()) {
    footShadow(c, wx, wy, 13, 5);
    if (draw3d(c, `owner.${walk > 0 ? `walk.${frame(walk, WALK3D)[0]}` : 'idle.0'}`, wx, wy, face < 0, CHAR3D * 1.08)) return;
  }
  drawJob(c, ownerJob(accent, face, walk > 0 ? frame(walk, 20)[0] : -1), wx, wy);
}

/** Dish icon sprite at a given size factor (bubbles 1, ready dishes 0.7, carried 0.6). */
export function spriteDish(c: CanvasRenderingContext2D, icon: string, cx: number, cy: number, size = 1): void {
  if (draw3d(c, `dish-${icon}.still.0`, cx, cy, false, size)) return;
  drawJob(c, dishJob(icon, size), cx, cy);
}

/**
 * Every character pose and dish sprite a venue can show, most common first (seated and walking customers, working
 * chefs, runners, the owner, the venue's dishes), for SpriteAtlas.prewarm on venue entry.
 */
export function warmJobs(accent: string, icons: readonly string[]): BakeJob[] {
  const jobs: BakeJob[] = [];
  const faces = [1, -1] as const, frames = [-1, 0, 1, 2, 3, 4, 5, 6, 7];
  for (const icon of icons) for (const s of [1, 0.7, 0.6]) jobs.push(dishJob(icon, s));
  for (const face of faces) for (const f of frames) jobs.push(ownerJob(accent, face, f));
  for (let look = 0; look < LOOK_COUNT; look++) for (const face of faces) jobs.push(customerJob(look, face, -1, true));
  for (let look = 0; look < LOOK_COUNT; look++) for (const face of faces) for (const f of frames) jobs.push(customerJob(look, face, f, false));
  for (const fw of frames.slice(1)) for (const fb of frames) jobs.push(staffJob('chef', 1, fw, fb, fb >= 0));
  for (const role of ['runner', 'cashier'] as const) for (const face of faces) for (const f of frames) jobs.push(staffJob(role, face, f, -1, false));
  return jobs;
}
