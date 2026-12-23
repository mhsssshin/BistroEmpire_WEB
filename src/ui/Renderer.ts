// World renderer (ARCHITECTURE §5). Layers: (1) static cache of floor/walls/counter/decor, an offscreen canvas at
// backing resolution rebuilt on resize, DPR change, context restore or venue/layout change; (2) dynamic objects
// sorted by tile row (stations, tables, pads, agents); (3) FX and (4) world labels arrive with T07/T14.
import type { Stage } from '../core/Stage';
import { stationById } from '../data/stations';
import type { World } from '../sim/World';
import { balance } from '../data/balance';
import type { SimEvent } from '../sim/events';
import { progressOf } from '../sim/systems/Stations';
import { chefStations } from '../sim/systems/Staff';
import {
  cashTier, drawCarry, drawGuideArrow, drawCookRing, drawCriticMark, drawOrderBubble, drawPatienceBar, drawReadyDishes, drawSadEmote, drawTableCash,
} from './agentArt';
import { Juice } from './Juice';
import { arrowTarget } from './guide';
import { milestonesReached } from '../sim/economy';
import { getLocale, t } from '../data/locales';
import { formatCash } from './format';
import { drawHintLabel, hintAnchor } from './hintArt';
import { HOT_DISHES } from './menuArt';
import { Camera } from './Camera';
import { Ambience, bakeShade, drawFloorDressing } from './ambience';
import { has3d, loadSprites3d } from './sprites3d';
import { envVersion, loadEnv } from './envArt';
import { atlas, spriteCustomer, spriteOwner, spriteStaff, warmJobs } from './atlas';
import { T, drawPad, drawStaticVenue, drawStation, drawTable } from './venueArt';

interface Drawable { sortY: number; sortX: number; draw(c: CanvasRenderingContext2D): void }

export class Renderer {
  readonly camera = new Camera();
  readonly fx = new Juice();
  /** v1.1 art: lighting, blueprints, surroundings, coins to the HUD, confetti. */
  readonly amb = new Ambience();
  /** Where coins fly to: the HUD cash icon in logical screen px (set by main), or null. */
  cashTarget: (() => { x: number; y: number } | null) | null = null;
  private lastCam = { x: 0, y: 0 };
  /** The onboarding arrow was drawn on the last frame (tests). */
  arrowShown = false;
  private staticCanvas: HTMLCanvasElement | null = null;
  private staticKey = '';
  /** Number of static-layer rebuilds (tests check that resize/DPR changes rebuild it). */
  staticBuilds = 0;
  /** The camera snaps to the player on the first frame, then follows with a dead zone. */
  private followed = false;
  private followVenue = '';
  private warmKey = '';

  constructor(private stage: Stage) {}

  /** alpha in [0,1] blends the previous and current tick for moving agents (ARCHITECTURE §5). */
  /** Sim events since the last frame (FX). */
  consume(events: readonly SimEvent[], world?: World): void {
    const def = world?.venueDef;
    this.fx.onEvents(events, (id) => {
      const tb = def?.layout.tables.find((x) => x.id === id);
      return tb ? { x: (tb.pos.x + 0.5) * T, y: (tb.pos.y + 0.5) * T } : null;
    });
    for (const e of events) {
      if (e.type === 'StarEarned') {
        const pl = this.focusOf(world);
        if (pl) { this.fx.label(pl.x * T, pl.y * T - 80, t('fx.star', { n: e.star }), '#ffd23f', true); this.fx.burst('star', pl.x * T, pl.y * T - 40, 16); }
        continue;
      }
      if (e.type === 'StarBonus') {
        const pl = this.focusOf(world);
        if (pl) { this.fx.label(pl.x * T, pl.y * T - 70, t('rush.starBonus'), '#ffd23f', true); this.fx.burst('star', pl.x * T, pl.y * T - 40, 10); }
        continue;
      }
      if (e.type === 'CashCollected') { this.amb.spawnCoins(e.x * T - this.lastCam.x, e.y * T - 20 - this.lastCam.y, 6); continue; }
      if (e.type === 'PadUnlocked' && def) {
        const pad = def.layout.pads.find((x) => x.id === e.pad);
        if (pad) {
          const x = (pad.pos.x + 0.5) * T, y = (pad.pos.y + 0.5) * T;
          this.amb.spawnConfetti(x - this.lastCam.x, y - this.lastCam.y);
          this.fx.burst('star', x, y, 12);
          this.fx.label(x, y - 50, t(`fx.unlock.${e.effect}`), '#ffe066', true);
        }
        continue;
      }
      const focus = this.focusOf(world);
      if (e.type === 'RushStarted' && focus) {
        const pl = focus;
        this.fx.label(pl.x * T, pl.y * T - 90, t(e.kind === 'lunch-rush' ? 'fx.rush' : 'fx.critic'), '#ffb347', true);
        continue;
      }
      if (e.type === 'CashBanked') { this.fx.label(e.x * T, e.y * T - 40, `+${formatCash(e.amount)}`, '#b8ffb0'); continue; }
      if (e.type === 'CustomerServed') {   // a gold twinkle where the dish lands
        const cu = world?.state.customers.find((x) => x.id === e.id);
        if (cu) this.fx.burst('sparkle', cu.x * T, cu.y * T - 30, 5);
        continue;
      }
      if (e.type !== 'MilestoneReached' || !def) continue;
      const slot = def.layout.stationSlots[e.station];
      if (slot) {
        this.fx.label((slot.pos.x + 0.5) * T, (slot.pos.y + 1.6) * T, t('fx.milestone', { lv: e.level }), '#ffe066', true);
        this.fx.burst('star', (slot.pos.x + 0.5) * T, (slot.pos.y + 1.2) * T, 10);
      }
    }
  }

  /** The point the camera and world FX use (tiles): the truck's order window (PRD v2: no player character). */
  private focusOf(world?: World): { x: number; y: number } | null {
    const def = world?.venueDef;
    return def ? { x: def.layout.register.x + 0.5, y: def.layout.register.y + 2 } : null;
  }

  render(world: World, alpha: number, timeSec: number, clear: string, dt = 0): void {
    const c = this.stage.begin(clear);
    const def = world.venueDef, v = world.state.venue;
    if (!def || !v) return;
    const worldW = def.layout.size.w * T, worldH = def.layout.size.h * T;
    this.camera.setView(this.stage.logicalW, this.stage.logicalH);
    this.camera.setWorld(worldW, worldH);
    // PRD v2: no character to follow — the camera frames the truck's order window (the busiest spot)
    const pl = this.focusOf(world);
    const px = pl ? pl.x * T : 0, py = pl ? pl.y * T : 0;
    if (pl) {
      if (this.followVenue !== def.id + world.viewOnly) { this.followVenue = def.id + world.viewOnly; this.followed = false; }
      const focus = 1.55 * T;   // just above the counter row: stations and the service lane stay in view
      if (this.followed) this.camera.track(px, py, focus, dt); else this.camera.snap(px, py, focus);
      this.followed = true;
    }
    void alpha;

    this.ensureStatic(world);
    atlas.setScale(this.stage.scale, this.stage.layoutVersion);
    // pre-bake this venue's poses and dishes in the first frames (≤ 2 ms a frame) instead of on first use
    const warm = `${def.id}|${this.stage.scale}|${this.stage.layoutVersion}`;
    if (warm !== this.warmKey) {
      // a new venue starts a fresh atlas: the last venue's dishes, stations and tables would only hold pages (D-008)
      if (this.warmKey && !this.warmKey.startsWith(def.id + '|')) atlas.reset();
      this.warmKey = warm;
      if (!has3d()) atlas.prewarm(warmJobs(def.palette.accent2, def.stations.map((id) => stationById(id)?.icon ?? '').filter(Boolean)));
    }
    atlas.pump(2, () => performance.now());
    const s = this.stage.scale;
    const camX = Math.round(this.camera.x * s) / s, camY = Math.round(this.camera.y * s) / s;
    this.lastCam = { x: camX, y: camY };
    c.save();
    c.translate(-camX, -camY);
    this.amb.drawSurroundings(c, def, camX, camY, this.camera.viewW, this.camera.viewH, timeSec, s);
    if (this.staticCanvas) c.drawImage(this.staticCanvas, 0, 0, worldW, worldH);
    this.amb.drawBlueprints(c, world, timeSec);
    const items: Drawable[] = [];
    const labels: Drawable[] = [];
    const accent = def.palette.accent;
    const chefs = chefStations(def, v.hires.chef, v.stationLevels);
    for (const id of def.stations) {
      const slot = def.layout.stationSlots[id];
      const st = stationById(id);
      if (!slot || !st) continue;
      const level = v.stationLevels[id] ?? 0;
      const run = world.state.stations.find((r) => r.id === id);
      if (chefs.includes(id)) {
        // the chef stands behind the counter: drawn just before the station so the appliance hides the body
        const cx = (slot.pos.x + 0.5) * T, cy = slot.pos.y * T + 4, busy = !!run && run.cooked > 0;
        items.push({ sortY: slot.pos.y - 0.01, sortX: slot.pos.x, draw: (k) => spriteStaff(k, cx, cy, 'chef', 1, busy ? world.tickCount : 0, busy) });
      }
      items.push({ sortY: slot.pos.y, sortX: slot.pos.x, draw: (k) => {
        drawStation(k, st.icon, level, slot.pos.x, slot.pos.y, accent, milestonesReached(level, st.milestones));
        if (run && run.ready > 0) drawReadyDishes(k, slot.pos.x, slot.pos.y, st.icon, run.ready);
      } });
      if (run && run.cooked > 0) this.fx.steam((slot.pos.x + 0.5) * T, slot.pos.y * T + 8, 0.12);
      // hot dishes waiting on the counter front keep steaming (small wisps over the plates)
      if (run && run.ready > 0 && HOT_DISHES.has(st.icon)) {
        this.fx.steam(slot.pos.x * T + 14 + Math.min(run.ready - 1, 2) * 9, slot.pos.y * T + 46, 0.06, 0.45);
      }
      if (run && run.cooked > 0) labels.push({ sortY: 0, sortX: 0, draw: (k) => drawCookRing(k, slot.pos.x, slot.pos.y, progressOf(run)) });
    }
    for (const tb of def.layout.tables) {
      const ts = v.tables.find((x) => x.id === tb.id);
      if (!ts?.unlocked) continue;
      items.push({ sortY: tb.pos.y, sortX: tb.pos.x, draw: (k) => { drawTable(k, tb.pos.x, tb.pos.y, def.id); drawTableCash(k, tb.pos.x, tb.pos.y, ts.cash, !ts.clean, cashTier(ts.cash, def.priceMult, balance.cashTiers)); } });
    }
    this.pushCustomers(world, alpha, items, labels);
    this.pushStaff(world, alpha, items);
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4);
    for (const pad of world.availablePads()) {
      // pads lie on the floor: draw before anything standing on the same row
      items.push({ sortY: pad.pos.y - 0.5, sortX: pad.pos.x, draw: (k) => drawPad(k, pad, pad.cost * def.costMult, pulse, accent) });
    }
    // agents stand on their tile row: sort by feet (y in tiles, minus the half tile tables/stations are drawn from)
    const own = world.state.ownerAt ? def.layout.stationSlots[world.state.ownerAt] : undefined;
    if (own) {
      // the owner cooks behind the counter like a chef (PRD v2), drawn just before the station
      const ox = (own.pos.x + 0.5) * T, oy = own.pos.y * T + 4;
      items.push({ sortY: own.pos.y - 0.02, sortX: own.pos.x, draw: (k) => spriteOwner(k, ox, oy, def.palette.accent2, 1, world.tickCount) });
    }
    items.sort((a, b) => a.sortY - b.sortY || a.sortX - b.sortX);
    for (const it of items) it.draw(c);
    this.amb.drawLight(c, world, camX, camY, this.camera.viewW, this.camera.viewH, timeSec);
    // world labels (order bubbles, emotes) above every body so a table in front never hides them
    for (const it of labels) it.draw(c);
    const hint = world.state.hint;
    const at = hint ? hintAnchor(def, hint.kind, hint.target) : null;
    if (hint && at) drawHintLabel(c, hint.kind, at.x, at.y, timeSec);
    const arrow = arrowTarget(world);
    this.arrowShown = arrow !== null;
    if (arrow) drawGuideArrow(c, arrow.x, arrow.y, px / T, py / T, timeSec);
    this.fx.draw(c, dt, px, py);
    c.restore();
    this.amb.drawMotes(c, this.camera.viewW, this.camera.viewH, timeSec);
    const tgt = this.cashTarget ? this.cashTarget() : null;
    this.amb.drawScreen(c, dt, tgt ? tgt.x : null, tgt ? tgt.y : null);
  }

  /** Runners and cashiers: interpolated walk; runners show the dishes they carry. */
  private pushStaff(world: World, alpha: number, items: Drawable[]): void {
    const tick = world.tickCount;
    const add = (a: { id: number; x: number; y: number; face: 1 | -1; path: unknown[] }, role: 'runner' | 'cashier', icons: string[], busy: boolean) => {
      const pv = world.prevStaff.get(a.id);
      const x = (pv ? pv.x + (a.x - pv.x) * alpha : a.x) * T, y = (pv ? pv.y + (a.y - pv.y) * alpha : a.y) * T;
      const moving = a.path.length > 0;
      items.push({ sortY: y / T - 0.5, sortX: x / T, draw: (k) => {
        spriteStaff(k, x, y, role, a.face, moving ? tick + a.id * 3 : busy ? tick : 0, busy && !moving);
        if (icons.length) drawCarry(k, x, y, icons);
      } });
    };
    for (const r of world.state.staff.runners) add(r, 'runner', r.carry.map((d) => stationById(d.station)?.icon ?? ''), false);
    for (const k of world.state.staff.cashiers) add(k, 'cashier', [], k.phase === 'settling');
  }

  /** Customers: interpolated walk; seated ones are drawn on the stool, facing the table, with their order bubble. */
  private pushCustomers(world: World, alpha: number, items: Drawable[], labels: Drawable[]): void {
    const def = world.venueDef;
    if (!def) return;
    const tick = world.tickCount;
    for (const cu of world.state.customers) {
      const pv = world.prevAgents.get(cu.id);
      let x = (pv ? pv.x + (cu.x - pv.x) * alpha : cu.x) * T, y = (pv ? pv.y + (cu.y - pv.y) * alpha : cu.y) * T;
      const seated = cu.table !== null && (cu.phase === 'ordering' || cu.phase === 'waiting' || cu.phase === 'eating');
      let face = cu.face;
      if (seated) {
        const td = def.layout.tables.find((t) => t.id === cu.table);
        if (td) {
          const tcx = td.pos.x * T + T / 2, dir = tcx > x ? 1 : -1;
          face = dir;
          if (has3d()) { x = tcx - dir * 0.94 * T; y = td.pos.y * T + T / 2 + 15; }   // on the rendered stool (D-009)
          else { x += dir * 0.53 * T; y = td.pos.y * T + T / 2 - 4; }
        }
      }
      const moving = cu.path.length > 0;
      const st = cu.order ? stationById(cu.order) : undefined;
      const showBubble = st && (cu.phase === 'ordering' || cu.phase === 'waiting');
      const frac = cu.phase === 'waiting' ? cu.patience / cu.patienceMax : null;
      items.push({
        sortY: y / T - 0.5, sortX: x / T,
        draw: (k) => spriteCustomer(k, x, y, cu.look + 6 * (cu.id % 2), face, moving ? tick + cu.id * 5 : 0, seated),
      });
      const cr = cu.critic;
      if (cr && !cu.sad) {
        const cf = cr.won ? null : cr.left / cr.max;
        labels.push({ sortY: 0, sortX: 0, draw: (k) => drawCriticMark(k, x, y, cf, cr.won) });
      }
      const qFrac = cu.phase === 'queueing' ? cu.patience / cu.patienceMax : 1;
      if ((showBubble && st && !cr) || cu.sad || (qFrac < 0.5 && !cr)) {
        labels.push({ sortY: 0, sortX: 0, draw: (k) => {
          if (showBubble && st) drawOrderBubble(k, x, y, st.icon, frac);
          if (cu.sad) drawSadEmote(k, x, y);
          if (qFrac < 0.5) drawPatienceBar(k, x, y, qFrac);
        } });
      }
    }
  }

  private ensureStatic(world: World): void {
    const def = world.venueDef, v = world.state.venue;
    if (!def || !v) return;
    void loadEnv(def.id);   // painted art (D-008): no-op once loaded; the key below picks it up when it arrives
    void loadSprites3d();   // rendered sprites (D-009): drawn per frame, so no key change needed
    const key = `${this.stage.layoutVersion}|${def.id}|${v.layoutVersion}|${this.stage.scale}|${getLocale()}|${envVersion()}`;   // sign text
    if (key === this.staticKey && this.staticCanvas) return;
    const s = this.stage.scale;
    const cv = this.staticCanvas ?? document.createElement('canvas');
    cv.width = Math.ceil(def.layout.size.w * T * s);
    cv.height = Math.ceil(def.layout.size.h * T * s);
    const c = cv.getContext('2d');
    if (!c) return;
    c.setTransform(s, 0, 0, s, 0, 0);
    drawStaticVenue(c, def);
    drawFloorDressing(c, def);
    bakeShade(c, def);
    this.staticCanvas = cv;
    this.staticKey = key;
    this.staticBuilds++;
  }
}
