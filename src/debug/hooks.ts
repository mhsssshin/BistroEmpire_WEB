// window.__be test hooks, installed only with ?test=1 (AGENTS §6). Read-mostly; the few mutators exist for e2e.
import { atlas } from '../ui/atlas';
import { coverPng, type CoverKind } from './cover';
import type { Tooltip } from '../ui/Tooltip';
import { cardPassives } from '../sim/cards';
import { goldenStarsFrom, stepStars } from '../sim/systems/Stars';
import type { Clock } from '../core/Clock';
import { FakeClock } from '../core/Clock';
import type { Engine } from '../core/Engine';
import type { InputManager } from '../core/InputManager';
import type { SaveManager, SaveV1 } from '../core/SaveManager';
import type { AdRunner } from '../app/AdRunner';
import type { AdFlow, Placement } from '../app/AdFlow';
import type { AudioManager } from '../core/AudioManager';
import type { MuteSetting, PauseController } from '../app/PauseController';
import type { Autosave, Progress } from '../app/progress';
import { venueById } from '../data/venues';
import type { VenueId } from '../data/types';
import type { CrazyGamesAdapter } from '../sdk/CrazyGamesAdapter';
import type { AdKind, AdResult } from '../sdk/types';
import type { InputLog } from '../sim/input';
import type { World } from '../sim/World';
import { venueStateFromSave } from '../app/progress';
import { newVenueSave } from '../core/SaveManager';
import type { Renderer } from '../ui/Renderer';
import { hintAnchor } from '../ui/hintArt';
import type { Flags } from './flags';

/** Filled in as boot progresses; hooks read it lazily so they work at every boot stage. */
export interface AppRefs {
  flags: Flags;
  sdk: CrazyGamesAdapter;
  phase: 'init' | 'loading' | 'playing';
  bootMs: number | null;
  /** performance.now() (ms since navigation start) when gameplayStart was sent. */
  readyAt: number | null;
  engine?: Engine;
  world?: World;
  clock?: Clock;
  saves?: SaveManager;
  save?: SaveV1;
  ads?: AdRunner;
  audio?: AudioManager;
  renderer?: Renderer;
  input?: InputManager;
  inputLog?: InputLog | null;
  pause?: PauseController;
  mute?: MuteSetting;
  autosave?: Autosave;
  panel?: PauseController;
  review?: PauseController;
  opening?: PauseController;
  offline?: PauseController;
  offlineAmount?: number;
  flow?: AdFlow;
  frameLog?: number[] | null;
  tooltip?: Tooltip;
  investor?: PauseController;
  progress?: Progress;
}

export function installHooks(app: AppRefs): void {
  const api = {
    flags: app.flags,
    get sdk() {
      const s = app.sdk;
      return { calls: s.calls, env: s.env, adsAvailable: s.adsAvailable, adblock: s.adblock, dataBackend: s.dataBackend,
        playing: s.isPlaying, locale: s.locale, deviceType: s.deviceType, muteAudio: s.muteAudio };
    },
    state() {
      const e = app.engine, w = app.world;
      return {
        phase: app.phase, bootMs: app.bootMs, readyAt: app.readyAt,
        tick: w ? w.tickCount : 0, hash: w ? w.hash() : '', frames: e ? e.frames : 0,
        paused: e ? e.paused : false, suspended: e ? e.suspended : false, live: e ? e.live : false,
        blocking: app.ads ? app.ads.blocking : false,
        seed: w ? w.seed : null, now: app.clock ? app.clock.now() : null,
      };
    },
    step(n: number) { app.engine?.step(Math.max(0, Math.floor(n))); return app.world?.tickCount ?? 0; },
    setClock(ms: number) {
      if (app.clock instanceof FakeClock) { app.clock.set(ms); return true; }
      console.warn('__be.setClock needs ?clock=<epoch ms>');
      return false;
    },
    requestAd(kind: AdKind): Promise<AdResult> {
      return app.ads ? app.ads.run(kind) : Promise.resolve({ ok: false, code: 'other' });
    },
    /** Store cover (T29): PNG data URL of a cover composed from the game art. */
    cover(kind: CoverKind, scale = 1) { return coverPng(kind, scale); },
    /** Tooltip (T27): visible flag, text and bubble box. */
    tip() {
      const tp = app.tooltip; if (!tp) return null;
      const r = tp.el.getBoundingClientRect();
      return { visible: tp.visible, text: tp.lastText, box: { l: r.left, t: r.top, r: r.right, b: r.bottom } };
    },
    /** Sprite atlas (T26): pages, sprites, draws served, backing scale; `sheet` returns page `i` as a PNG data URL. */
    atlas(sheet?: number) {
      return { pages: atlas.pageCount, sprites: atlas.spriteCount, baked: atlas.baked, hits: atlas.hits, disabled: atlas.disabled, litN: atlas.litN, litMs: Math.round(atlas.litMs), unlit: atlas.unlit,
        scale: atlas.currentScale, png: sheet === undefined ? null : atlas.pageCanvas(sheet)?.toDataURL('image/png') ?? null };
    },
    /** Venue / grid / renderer facts for layout tests (T04). */
    venue() {
      const w = app.world, r = app.renderer;
      if (!w || !w.venueDef || !w.grid || !w.state.venue) return null;
      return {
        id: w.venueDef.id, size: w.venueDef.layout.size, gridVersion: w.grid.version,
        tables: w.state.venue.tables, stationLevels: w.state.venue.stationLevels,
        tablePos: w.venueDef.layout.tables.map((t) => ({ id: t.id, x: t.pos.x, y: t.pos.y })),
        pads: w.availablePads().map((p) => p.id),
        staticBuilds: r ? r.staticBuilds : 0, camera: r ? { x: r.camera.x, y: r.camera.y } : null,
        hintAt: w.state.hint ? hintAnchor(w.venueDef, w.state.hint.kind, w.state.hint.target) : null,
      };
    },
    /** Player position (tiles), current intent and joystick state (T05). */
    player() {
      const p = app.world?.state.player, i = app.input;
      if (!p || !i) return null;
      return { x: p.x, y: p.y, face: p.face, intent: i.intent(), joystickEnabled: i.joystickEnabled,
        joystick: { ...i.joystick }, inputLog: app.inputLog ? app.inputLog.entries.length : 0 };
    },
    /** Customer flow (T06): stats, queue and table states. */
    customers() {
      const w = app.world;
      if (!w || !w.state.venue) return null;
      return {
        stats: { ...w.state.stats },
        list: w.state.customers.map((c) => ({ id: c.id, phase: c.phase, table: c.table, slot: c.slot, order: c.order, x: c.x, y: c.y, sad: c.sad })),
        tables: w.state.venue.tables.map((t) => ({ ...t })),
      };
    },
    /** Kitchen and wallet (T07): cash, carried dishes, station pans, last auto-interaction. */
    kitchen() {
      const w = app.world;
      if (!w || !w.state.player) return null;
      return { cash: w.state.cash, carry: [...w.state.player.carry], dishes: { ...w.state.dishes },
        stations: w.state.stations.map((r) => ({ ...r })), lastAction: w.state.lastAction,
        stats: { ...w.state.stats }, fx: app.renderer ? app.renderer.fx.live : 0,
        fxPeak: app.renderer ? app.renderer.fx.peak : 0 };
    },
    /** Pads, tutorial, wallet and pause/mute (T08). */
    progress() {
      const w = app.world, v = w?.state.venue;
      if (!w || !v) return null;
      return { cash: w.state.cash, gems: w.state.gems, padsDone: [...v.padsDone], padPaid: { ...v.padPaid },
        hires: { ...v.hires }, tutorial: { ...w.state.tutorial }, arrow: app.renderer ? app.renderer.arrowShown : false,
        paused: app.pause ? app.pause.isOpen : false, panel: app.panel ? app.panel.isOpen : false, muted: app.mute ? app.mute.muted : false,
        tables: v.tables.filter((t) => t.unlocked).map((t) => t.id), levels: { ...v.stationLevels },
        staffLv: JSON.parse(JSON.stringify(v.staffLv)) as unknown, runners: w.state.staff.runners.length,
        cashiers: w.state.staff.cashiers.length, autoIncome: w.autoIncomePerSec(),
        hint: w.state.hint ? { ...w.state.hint } : null, rush: { ...w.state.rush },
        critic: w.state.customers.filter((c) => c.critic).map((c) => ({ id: c.id, phase: c.phase, sad: c.sad, ...c.critic })),
        hintTab: document.querySelector('.tab.has-hint')?.className.match(/tab-(\w+)/)?.[1] ?? null,
        panelTab: document.querySelector('#panel-staff:not(.hidden)') ? 'staff' : document.querySelector('#panel-upgrades:not(.hidden)') ? 'upgrades' : null };
    },
    /** Serve every waiting customer and collect every table (scripted stand-in for T07 in e2e). */
    serveAll() {
      const w = app.world;
      if (!w || !w.state.venue) return 0;
      let n = 0;
      for (const c of w.state.customers) if (c.phase === 'waiting' && c.order && w.serve(c.id, c.order)) n++;
      return n;
    },
    path(fx: number, fy: number, tx: number, ty: number) { return app.world?.grid?.findPath({ x: fx, y: fy }, { x: tx, y: ty }) ?? null; },
    /** Capture the world into the save and write it (force skips the 1 s coalescing window). */
    save(force = true) {
      if (!app.autosave || !app.saves) return false;
      if (force) { app.autosave.flushNow(); return true; }
      app.autosave.request();
      return false;
    },
    saveInfo() { return app.saves ? { writes: app.saves.writes, size: app.saves.lastSize } : null; },
    /** Test mutators (E17): give cash, move the owner to a tile centre. */
    grantCash(n: number) { const w = app.world; if (w) w.state.cash += n; return w ? w.state.cash : 0; },
    teleport(x: number, y: number) {
      const p = app.world?.state.player, w = app.world;
      if (!p || !w) return false;
      p.x = x; p.y = y; w.prev.x = x; w.prev.y = y;
      return true;
    },
    readSave() { return app.sdk.data.getItem('bistro_empire_save_v1'); },
    /** Audio state (E12): effective mute and its parts, master gain, live voices. */
    audio() {
      const a = app.audio;
      return a ? { muted: a.muted, ...a.flags, gain: a.gain, live: a.live, started: a.started, state: a.state } : null;
    },
    /** Test mutator (E12): flip the stub SDK's muteAudio setting (fires the settings listener). */
    sdkSetMute(v: boolean) { app.sdk.testSetMute(v); return app.sdk.muteAudio; },
    /** Test mutator (E21d): start a rush now (`vip-critic` sends the critic as soon as there is room). */
    rush(kind: 'lunch-rush' | 'vip-critic') {
      const w = app.world;
      if (!w) return false;
      const r = w.state.rush;
      r.kind = kind; r.endsAt = w.state.tick + 30 * 60; r.nextAt = w.state.tick + 180 * 60; r.criticDue = kind === 'vip-critic';
      return true;
    },
    /** Stars (E22): venue stars and times, Golden Stars, the HUD star line, toast and Star Review state. */
    stars() {
      const w = app.world, v = w?.state.venue;
      const txt = (sel: string) => document.querySelector(sel)?.textContent ?? '';
      return { stars: v?.stars ?? 0, starAt: v ? [...v.starAt] : [], goldenStars: w?.state.goldenStars ?? 0, earned: v?.earned ?? 0,
        line: txt('.hud-stargoal'), toast: document.querySelector('#star-toast:not(.hidden)') ? txt('#star-toast') : null,
        review: app.review?.isOpen ? txt('#star-review .modal-card') : null, hudOn: document.querySelectorAll('.hud-stars .star.on').length };
    },
    /** Venues (E23): where the player is, what is shown, wallet carry-over, royalty, Venue Opening / visit bar state. */
    venues() {
      const w = app.world, s = app.save;
      const vis = (sel: string) => { const e = document.querySelector(sel); return e && !e.classList.contains('hidden') ? e.textContent : null; };
      return { current: s?.currentVenue ?? null, shown: w?.venueDef?.id ?? null, viewOnly: w?.viewOnly ?? false,
        stations: w?.venueDef ? [...w.venueDef.stations] : [], cash: w?.state.cash ?? 0, gems: w?.state.gems ?? 0,
        goldenStars: w?.state.goldenStars ?? 0, royaltyPerSec: w?.state.royaltyPerSec ?? 0, stars: w?.state.venue?.stars ?? 0,
        opening: app.opening?.isOpen ? vis('#venue-opening') : null, visitBar: vis('#visit-bar'),
        rows: [...document.querySelectorAll('#panel-venues .venue-row')].map((r) => ({ id: (r as HTMLElement).dataset.venue,
          cls: r.className, btn: r.querySelector('button')?.textContent ?? '', enabled: !(r.querySelector('button') as HTMLButtonElement | null)?.disabled })) };
    },
    /** Offline return (E24): modal state, amount, the two buttons' boxes and fonts, the inline ad note. */
    offline() {
      const q = (sel: string) => document.querySelector(sel) as HTMLElement | null;
      const box = (sel: string) => {
        const e = q(sel);
        if (!e) return null;
        const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        return { w: r.width, h: r.height, font: `${cs.fontSize} ${cs.fontWeight} ${cs.fontFamily}`, color: cs.color, bg: cs.backgroundColor,
          disabled: (e as HTMLButtonElement).disabled };
      };
      return { open: app.offline?.isOpen ?? false, amount: app.offlineAmount ?? 0, text: q('#offline-modal')?.textContent ?? '',
        claim: box('#offline-modal .off-claim'), ad: box('#offline-modal .off-ad'), note: q('#offline-modal .ad-note')?.textContent ?? '' };
    },
    /**
     * Rewarded offers (E05/E06/E08/E26): AdFlow state of the five placements, every RewardOffer on screen (button
     * boxes, fonts, colours, labels, inline note), the investor badge / modal and the reward toast.
     */
    adOffers() {
      const f = app.flow;
      const places: Placement[] = ['boost', 'investor', 'offline', 'dailyGems', 'crate'];
      const visible = (e: Element | null) => !!e && (e as HTMLElement).offsetParent !== null;
      const offers = [...document.querySelectorAll('[data-offer]')].filter(visible).map((o) => ({
        id: (o as HTMLElement).dataset.offer,
        buttons: [...o.querySelectorAll('button')].map((b) => {
          const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
          return { cls: b.className, text: b.textContent ?? '', w: r.width, h: r.height, x: r.x, y: r.y,
            font: `${cs.fontSize} ${cs.fontWeight} ${cs.fontFamily}`, color: cs.color, bg: cs.backgroundColor, disabled: b.disabled };
        }),
        note: document.querySelector(`[data-offer-note="${(o as HTMLElement).dataset.offer}"]`)?.textContent ?? '',
      }));
      const toast = document.querySelector('#reward-toast:not(.hidden)');
      return { state: f ? Object.fromEntries(places.map((p) => [p, f.offer(p)])) : null, offers,
        badge: visible(document.querySelector('#hud-investor')), investorOpen: app.investor?.isOpen ?? false,
        investorAmount: f ? f.investorAmount() : 0, toast: toast ? toast.textContent : null,
        lastRewardedEnd: f ? f.lastRewardedEnd : null, adsWatched: app.save?.stats.adsWatched ?? 0,
        canvasButtons: document.querySelectorAll('#stage button, canvas button').length };
    },
    /** Frame cost (E28): ms of script + canvas work per frame since the last call (the log is then cleared). */
    frames() { const f = app.frameLog ?? []; const out = f.slice(); f.length = 0; return out; },
    /** Test mutator (E06): set the investor / crate ad timers, today's ad gems or the boost ticks. */
    adPatch(p: { investorReadyAt?: number; crateAdReadyAt?: number; adGemsUsed?: number; boostTicks?: number; gems?: number }) {
      const s = app.save, w = app.world;
      if (!s || !w) return false;
      if (p.investorReadyAt !== undefined) s.investor.readyAt = p.investorReadyAt;
      if (p.crateAdReadyAt !== undefined) s.crates.adReadyAt = p.crateAdReadyAt;
      if (p.adGemsUsed !== undefined) s.daily.adGemsUsed = p.adGemsUsed;
      if (p.boostTicks !== undefined) w.state.boostTicks = p.boostTicks;
      if (p.gems !== undefined) w.state.gems = p.gems;
      return true;
    },
    /** Cards (E25): collection, crate timers, perks, panel tiles and the crate reveal. */
    cards() {
      const s = app.save, w = app.world;
      const q = (sel: string) => document.querySelector(sel) as HTMLElement | null;
      const btn = (sel: string) => { const b = q(sel) as HTMLButtonElement | null; return b ? { text: b.textContent ?? '', enabled: !b.disabled } : null; };
      return { cards: s ? JSON.parse(JSON.stringify(s.cards)) as Record<string, { level: number; dupes: number }> : {},
        crates: s ? { ...s.crates } : null, gems: w?.state.gems ?? 0, perks: w ? { ...w.state.perks } : null,
        free: btn('#panel-cards .crate-free'), gem: btn('#panel-cards .crate-gem'), odds: q('#panel-cards .crate-odds')?.textContent ?? '',
        tiles: [...document.querySelectorAll('#panel-cards .card-grid .card-tile')].map((e) => ({ id: (e as HTMLElement).dataset.card,
          cls: e.className, text: e.textContent ?? '', merge: !!e.querySelector('.card-merge') })),
        reveal: (() => { const r = q('#panel-cards .crate-reveal'); return r && !r.classList.contains('hidden') ? r.textContent : null; })() };
    },
    /** Missions, calendar, achievements, boost and Michelin (E29): save records, HUD badge, panel rows. */
    missions() {
      const s = app.save, w = app.world;
      const q = (sel: string) => document.querySelector(sel) as HTMLElement | null;
      const badge = q('.hud-missions .hud-badge');
      const rows = (sel: string) => [...document.querySelectorAll(sel)].map((e) => {
        const b = e.querySelector('button') as HTMLButtonElement | null;
        return { key: (e as HTMLElement).dataset.key, cls: e.className, text: e.textContent ?? '', claim: b ? !b.disabled : null };
      });
      return { daily: s ? JSON.parse(JSON.stringify(s.daily)) as SaveV1['daily'] : null,
        achievements: s ? JSON.parse(JSON.stringify(s.achievements)) as SaveV1['achievements'] : {},
        gems: w?.state.gems ?? 0, boostTicks: w?.state.boostTicks ?? 0, michelin: w?.state.michelinLevel ?? 0,
        badge: badge && !badge.classList.contains('hidden') ? badge.textContent : null,
        boostPill: (() => { const e = q('.hud-boost'); return e && !e.classList.contains('hidden') ? e.textContent : null; })(),
        missionRows: rows('#panel-missions .mis-body > .upg-list:first-of-type .mis-row'),
        calendar: [...document.querySelectorAll('#panel-missions .cal-day')].map((e) => e.className),
        achRows: rows('#panel-missions .mis-body > .upg-list:last-of-type .mis-row'),
        boostBtn: (() => { const b = q('#panel-boost [data-act="boost"]') as HTMLButtonElement | null; return b ? { text: b.textContent, enabled: !b.disabled } : null; })(),
        michelinBtn: (() => { const b = q('#panel-boost .michelin-buy') as HTMLButtonElement | null; return b ? { text: b.textContent, enabled: !b.disabled } : null; })(),
        boostText: q('#panel-boost .boost-row')?.textContent ?? '' };
    },
    /** Test mutator (E29): set a daily mission's progress. */
    missionPatch(index: number, progress: number) {
      const m = app.save?.daily.missions[index];
      if (!m) return false;
      m.progress = progress;
      return true;
    },
    /** Test mutator (E25): set gems and/or the card collection (perks follow). */
    cardsPatch(p: { gems?: number; cards?: Record<string, { level: number; dupes: number }> }) {
      const s = app.save, w = app.world;
      if (!s || !w) return false;
      if (p.gems !== undefined) w.state.gems = p.gems;
      if (p.cards) { s.cards = p.cards; w.state.perks = cardPassives(s.cards); }
      return true;
    },
    /** Test mutator (E22): set station levels / hire counts / earned cash of the current venue (goals are re-checked next tick). */
    venuePatch(p: { stationLevels?: Record<string, number>; hires?: Partial<Record<'chef' | 'runner' | 'cashier', number>>; earned?: number }) {
      const v = app.world?.state.venue;
      if (!v) return false;
      Object.assign(v.stationLevels, p.stationLevels ?? {});
      Object.assign(v.hires, p.hires ?? {});
      if (p.earned !== undefined) v.earned = p.earned;
      return true;
    },
    /**
     * Test mutator (E21c): reload the current venue with every station built, `tables` tables, the given staff and an
     * arrival interval (a crowded venue), tutorial done. Same setup as tests/bots/staffed.ts. Star goals the setup
     * already meets count as earned silently (no toast/review over staged screens) unless `stars` is true (E22).
     */
    stage(s: { chefs: number; runners: number; cashiers: number; tables: number; intervalSec: number; stars?: boolean; venue?: VenueId }) {
      const w = app.world, base = s.venue ? venueById(s.venue) : w?.venueDef;
      if (!w || !base) return false;
      const vs = newVenueSave();
      const tableIds = base.layout.tables.slice(0, s.tables).map((t) => t.id);
      vs.padsDone = base.layout.pads.filter((p) => p.effect.kind !== 'unlock-table' || tableIds.includes(p.effect.tableId)).map((p) => p.id);
      for (const id of base.stations) vs.stationLevels[id] = 1;
      base.stations.slice(0, s.chefs).forEach((id) => { vs.staff.chef[id] = { speed: 0, cook: 0 }; });
      vs.staff.runner = Array.from({ length: s.runners }, () => ({ speed: 0, carry: 0 }));
      vs.staff.cashier = Array.from({ length: s.cashiers }, () => ({ speed: 0, settle: 0 }));
      const def = { ...base, spawn: { ...base.spawn, baseIntervalSec: s.intervalSec } };
      w.loadVenue(def, venueStateFromSave(def, vs));
      w.state.tutorial.done = true;
      // stars the setup meets count silently; Golden Stars follow the staged venue's stars (as on a load)
      if (!s.stars) { stepStars(w.state, def, () => {}); w.state.goldenStars = goldenStarsFrom([w.state.venue?.stars ?? 0]); }
      const p = w.state.player;
      if (p) { p.x = 1.5; p.y = 10.5; w.prev.x = p.x; w.prev.y = p.y; }
      return true;
    },
  };
  (window as unknown as { __be: typeof api }).__be = api;
}
