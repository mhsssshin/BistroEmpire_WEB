// World renderer (ARCHITECTURE §5). Layers: (1) static cache of floor/walls/counter/decor, an offscreen canvas at
// backing resolution rebuilt on resize, DPR change, context restore or venue/layout change; (2) dynamic objects
// sorted by tile row (stations, tables, pads, agents); (3) FX and (4) world labels arrive with T07/T14.
import type { Stage } from '../core/Stage';
import { stationById } from '../data/stations';
import type { World } from '../sim/World';
import { Camera } from './Camera';
import { T, drawOwner, drawPad, drawStaticVenue, drawStation, drawTable } from './venueArt';

interface Drawable { sortY: number; sortX: number; draw(c: CanvasRenderingContext2D): void }

export class Renderer {
  readonly camera = new Camera();
  private staticCanvas: HTMLCanvasElement | null = null;
  private staticKey = '';
  /** Number of static-layer rebuilds (tests check that resize/DPR changes rebuild it). */
  staticBuilds = 0;
  /** The camera snaps to the player on the first frame, then follows with a dead zone. */
  private followed = false;

  constructor(private stage: Stage) {}

  /** alpha in [0,1] blends the previous and current tick for moving agents (ARCHITECTURE §5). */
  render(world: World, alpha: number, timeSec: number, clear: string): void {
    const c = this.stage.begin(clear);
    const def = world.venueDef, v = world.state.venue;
    if (!def || !v) return;
    const worldW = def.layout.size.w * T, worldH = def.layout.size.h * T;
    this.camera.setWorld(worldW, worldH);
    const pl = world.state.player;
    const px = pl ? (world.prev.x + (pl.x - world.prev.x) * alpha) * T : 0;
    const py = pl ? (world.prev.y + (pl.y - world.prev.y) * alpha) * T : 0;
    if (pl) {
      if (this.followed) this.camera.follow(px, py); else this.camera.centerOn(px, py);
      this.followed = true;
    }

    this.ensureStatic(world);
    const s = this.stage.scale;
    const camX = Math.round(this.camera.x * s) / s, camY = Math.round(this.camera.y * s) / s;
    if (this.staticCanvas) c.drawImage(this.staticCanvas, -camX, -camY, worldW, worldH);

    c.save();
    c.translate(-camX, -camY);
    const items: Drawable[] = [];
    const accent = def.palette.accent;
    for (const id of def.stations) {
      const slot = def.layout.stationSlots[id];
      const st = stationById(id);
      if (!slot || !st) continue;
      const level = v.stationLevels[id] ?? 0;
      items.push({ sortY: slot.pos.y, sortX: slot.pos.x, draw: (k) => drawStation(k, st.icon, level, slot.pos.x, slot.pos.y, accent) });
    }
    for (const tb of def.layout.tables) {
      if (!v.tables.find((x) => x.id === tb.id)?.unlocked) continue;
      items.push({ sortY: tb.pos.y, sortX: tb.pos.x, draw: (k) => drawTable(k, tb.pos.x, tb.pos.y) });
    }
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4);
    for (const pad of world.availablePads()) {
      // pads lie on the floor: draw before anything standing on the same row
      items.push({ sortY: pad.pos.y - 0.5, sortX: pad.pos.x, draw: (k) => drawPad(k, pad, pad.cost * def.costMult, pulse, accent) });
    }
    // agents stand on their tile row: sort by feet (y in tiles, minus the half tile tables/stations are drawn from)
    if (pl) items.push({ sortY: py / T - 0.5, sortX: px / T, draw: (k) => drawOwner(k, px, py, def.palette.accent2, pl.face, pl.walk) });
    items.sort((a, b) => a.sortY - b.sortY || a.sortX - b.sortX);
    for (const it of items) it.draw(c);
    c.restore();
  }

  private ensureStatic(world: World): void {
    const def = world.venueDef, v = world.state.venue;
    if (!def || !v) return;
    const key = `${this.stage.layoutVersion}|${def.id}|${v.layoutVersion}|${this.stage.scale}`;
    if (key === this.staticKey && this.staticCanvas) return;
    const s = this.stage.scale;
    const cv = this.staticCanvas ?? document.createElement('canvas');
    cv.width = Math.ceil(def.layout.size.w * T * s);
    cv.height = Math.ceil(def.layout.size.h * T * s);
    const c = cv.getContext('2d');
    if (!c) return;
    c.setTransform(s, 0, 0, s, 0, 0);
    drawStaticVenue(c, def);
    this.staticCanvas = cv;
    this.staticKey = key;
    this.staticBuilds++;
  }
}
