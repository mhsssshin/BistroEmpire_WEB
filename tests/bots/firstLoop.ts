// A scripted "good path" manager for the first loop (PRD v2): the truck cooks and serves by itself; the bot taps the
// first affordable pad, exactly like a person tapping what glows, and FLEE! when the police show up. Mirrored by e2e E02.
import { NO_INTENT, type MoveIntent } from '../../src/sim/input';
import { padCost } from '../../src/sim/systems/Pads';
import type { World } from '../../src/sim/World';

/** Run this tick's taps (pad / FLEE!) and return the (empty) move intent. */
export function firstLoopIntent(w: World): MoveIntent {
  if (w.state.police.phase === 'warning') w.execute({ kind: 'flee' });
  const def = w.venueDef!, v = w.state.venue!;
  const pad = w.availablePads().find((p) => w.state.cash + (v.padPaid[p.id] ?? 0) >= padCost(p, def) - 1e-6);
  if (pad) w.execute({ kind: 'buyPad', pad: pad.id });
  return NO_INTENT;
}
