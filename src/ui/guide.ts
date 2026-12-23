// What the HUD's "next goal" line says and where the onboarding arrow points (PRD v2 §2.2, P3). Pure functions of the
// world state, so they are unit-tested without a DOM.
import { t } from '../data/locales';
import { balance } from '../data/balance';
import { stationById } from '../data/stations';
import type { PadDef, VenueDef } from '../data/types';
import { padCost } from '../sim/systems/Pads';
import type { World } from '../sim/World';
import { formatCash } from './format';

/** Tile-space point the arrow points at, or null when there is no arrow (tutorial over). */
export function arrowTarget(w: World): { x: number; y: number } | null {
  const tu = w.state.tutorial, def = w.venueDef, v = w.state.venue;
  if (tu.done || !def || !v) return null;
  // PRD v2: every tutorial step is a pad to tap
  const pad = def.layout.pads.find((x) => x.tutorialStep === tu.step);
  return pad ? { x: pad.pos.x + 0.5, y: pad.pos.y + 0.5 } : null;
}

export function padLabel(pad: PadDef): string {
  const e = pad.effect;
  if (e.kind === 'unlock-table') return t('pad.table');
  if (e.kind === 'unlock-station') { const st = stationById(e.stationId); return st ? t(st.menuKey) : e.stationId; }
  if (e.kind === 'hire') return t(`staff.${e.role}`);
  return t('pad.decor');
}

/**
 * The onboarding tooltip (IMPROVEMENTS P1, PRD v2): what the player must do right now, in plain words (tap the pad).
 * Pure: no DOM, so it is unit-tested against the sim. Null when the guide is over, skipped, or a past venue is shown.
 */
export interface TutorialTip {
  /** Current tutorial step (1-based) and how many steps the guide has. */
  step: number;
  total: number;
  text: string;
  /** A smaller second line (the crew works by itself), only on the first step. */
  hint: string;
}

export function tutorialTip(w: World): TutorialTip | null {
  const tu = w.state.tutorial;
  if (tu.done || tu.skipped || w.viewOnly || !w.venueDef) return null;
  const total = balance.tutorial.arrowSteps;
  if (tu.step < 1 || tu.step > total) return null;
  return { step: tu.step, total, text: t('guide.tap'), hint: tu.step === 1 ? t('guide.auto') : '' };
}

/** The one-line next goal under the star bar (always present, P3). */
export function nextGoal(w: World): string {
  const tu = w.state.tutorial, def = w.venueDef;
  if (!def) return '';
  const pads = w.availablePads();
  const tutorialPad = !tu.done ? pads.find((p) => p.tutorialStep === tu.step) : undefined;
  const pad = tutorialPad ?? cheapest(pads, def);
  if (!pad) return t('goal.none');
  const paid = w.state.venue?.padPaid[pad.id] ?? 0;
  return t('goal.pad', { name: padLabel(pad), price: formatCash(padCost(pad, def) - paid) });
}

function cheapest(pads: readonly PadDef[], def: VenueDef): PadDef | undefined {
  let best: PadDef | undefined;
  for (const p of pads) if (!best || padCost(p, def) < padCost(best, def)) best = p;
  return best;
}

/**
 * Cash per second for the HUD: banked cash over the last `windowSec` sim-seconds (measured, not modelled; T10 adds
 * the economy's income/s breakdown). Sampled once per frame with the tick count.
 */
export class RateMeter {
  private samples: [number, number][] = [];
  constructor(private windowSec = 30, private hz = 60) {}

  sample(tick: number, collected: number): void {
    const last = this.samples[this.samples.length - 1];
    if (last && last[0] === tick) return;
    if (last && tick < last[0]) this.samples = [];          // new world / venue
    this.samples.push([tick, collected]);
    const minTick = tick - this.windowSec * this.hz;
    while (this.samples.length > 2 && (this.samples[1] as [number, number])[0] <= minTick) this.samples.shift();
  }

  get perSec(): number {
    const a = this.samples[0], b = this.samples[this.samples.length - 1];
    if (!a || !b || b[0] <= a[0]) return 0;
    const v = ((b[1] - a[1]) * this.hz) / (b[0] - a[0]);
    return Number.isFinite(v) && v > 0 ? v : 0;
  }
}
