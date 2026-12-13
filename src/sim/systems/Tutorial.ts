// First-session onboarding arrows (PRD §2.2): grill → customer table → cash → table-2 pad ($30). No text popups.
// Steps 1–3 are fixed (balance.tutorial.fixedSteps); later steps are pads with `tutorialStep`, up to arrowSteps.
// A step completes when its milestone happens (first dish picked up, first serve, first cash collected, the step's pad
// unlocked). Auto-skip: opening any panel (skip()), or 3 milestones reached out of the guided order.
// The state is saved (T09) and gates rewarded offers (AGENTS §5.4).
import { balance } from '../../data/balance';
import type { VenueDef } from '../../data/types';
import type { SimEvent } from '../events';

export interface TutorialState {
  /** Current arrow step, 1-based; > arrowSteps when finished. */
  step: number;
  done: boolean;
  skipped: boolean;
  /** Milestones reached ahead of the arrow (auto-skip at 3). */
  offGuide: number;
  /** Milestone steps already reached (so each counts once). */
  reached: number[];
}

export const OFF_GUIDE_SKIP = 3;

export function freshTutorial(): TutorialState {
  return { step: 1, done: false, skipped: false, offGuide: 0, reached: [] };
}

/** Which tutorial step an event fulfils, if any. */
export function milestoneOf(e: SimEvent, def: VenueDef): number | null {
  switch (e.type) {
    case 'DishPickedUp': return 1;
    case 'CustomerServed': return 2;
    case 'CashCollected': return 3;
    case 'PadUnlocked': {
      const pad = def.layout.pads.find((p) => p.id === e.pad);
      return pad?.tutorialStep ?? null;
    }
    default: return null;
  }
}

export function onTutorialEvent(t: TutorialState, e: SimEvent, def: VenueDef): void {
  if (t.done) return;
  const m = milestoneOf(e, def);
  if (m === null || t.reached.includes(m)) return;
  t.reached.push(m);
  if (m !== t.step) {
    if (m > t.step && ++t.offGuide >= OFF_GUIDE_SKIP) { t.done = true; t.skipped = true; }
    return;
  }
  // advance past every step already reached out of order
  while (t.reached.includes(t.step)) t.step++;
  if (t.step > balance.tutorial.arrowSteps) t.done = true;
}

/** Opening any panel ends the guide (PRD §2.2). */
export function skipTutorial(t: TutorialState): void {
  if (t.done) return;
  t.done = true;
  t.skipped = true;
}
